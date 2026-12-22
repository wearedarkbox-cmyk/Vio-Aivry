const { createServerClient } = require('@supabase/ssr')
const emailService = require('./email-service')

function parseCookies(cookieHeader) {
  const list = []
  if (!cookieHeader) return list
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=')
    if (idx === -1) continue
    const name = pair.slice(0, idx).trim()
    const value = pair.slice(idx + 1).trim()
    if (name) list.push({ name, value })
  }
  return list
}

async function requireEmailAuth(req) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) return { error: 'Auth not configured', status: 500 }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return parseCookies(req.headers.cookie)
      },
      setAll() {},
    },
  })
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return { error: 'Unauthorized', status: 401 }
  return { user }
}

/**
 * HTTP Router for Email Webhooks and APIs
 */
class EmailRouter {
  async handle(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`)
    const pathname = url.pathname

    res.setHeader('Content-Type', 'application/json')

    try {
      await emailService.ensureHydrated()

      // Enforce Supabase authentication on all non-webhook /api/email/* endpoints
      if (!pathname.startsWith('/api/email/webhook/')) {
        const auth = await requireEmailAuth(req)
        if (auth.error) {
          res.statusCode = auth.status
          return res.end(JSON.stringify({ error: auth.error }))
        }
      }

      // 1. Status / Health Endpoint
      if (req.method === 'GET' && pathname === '/api/email/status') {
        const config = emailService.getConfig()
        return res.end(JSON.stringify({
          status: 'online',
          activeProvider: config.provider,
          providersSupported: ['smtp', 'resend', 'sendgrid', 'postmark', 'gmail'],
          aiAutoReplyEnabled: config.aiEnabled,
          aiSummariesEnabled: config.aiSummariesEnabled,
          aiProvider: config.aiProvider,
          webhooks: {
            resend: '/api/email/webhook/resend',
            sendgrid: '/api/email/webhook/sendgrid',
            postmark: '/api/email/webhook/postmark',
            generic: '/api/email/webhook/generic'
          },
          recentCount: emailService.history.length
        }, null, 2))
      }

      // 2. Email Config Get & Update Endpoints
      if (req.method === 'GET' && pathname === '/api/email/config') {
        return res.end(JSON.stringify({ config: emailService.getMaskedConfig() }))
      }

      if (req.method === 'POST' && pathname === '/api/email/config') {
        const body = await this.parseBody(req)
        const updated = emailService.saveCustomConfig(body)
        return res.end(JSON.stringify({ success: true, message: 'Settings saved successfully', config: emailService.getMaskedConfig() }))
      }

      // 3. Test Mail Connection Endpoint
      if (req.method === 'POST' && pathname === '/api/email/test-connection') {
        const body = await this.parseBody(req)
        const result = await emailService.testConnection(body.targetEmail, body.config)
        res.statusCode = result.success ? 200 : 400
        return res.end(JSON.stringify(result))
      }

      // 4. Bulk Email Broadcasts Endpoints
      if (req.method === 'GET' && pathname === '/api/email/broadcasts') {
        return res.end(JSON.stringify({ broadcasts: emailService.getBroadcasts() }))
      }

      if (req.method === 'POST' && pathname === '/api/email/broadcasts') {
        const body = await this.parseBody(req)
        if (!body.subject || !body.bodyTemplate || !Array.isArray(body.recipients) || body.recipients.length === 0) {
          res.statusCode = 400
          return res.end(JSON.stringify({ error: 'Missing subject, bodyTemplate, or recipients' }))
        }
        const result = await emailService.sendBulkPersonalizedEmail(body)
        return res.end(JSON.stringify({ success: true, broadcast: result }))
      }

      // 5. Email Conversations & AI Chat Endpoints
      if (req.method === 'GET' && pathname === '/api/email/conversations') {
        await emailService.syncGmailInbox().catch(() => {})
        return res.end(JSON.stringify({ conversations: emailService.getConversations() }))
      }

      if (req.method === 'DELETE' && pathname === '/api/email/conversations') {
        emailService.clearAllConversations()
        return res.end(JSON.stringify({ success: true, message: 'All conversations and history cleared' }))
      }

      const convMatch = pathname.match(/^\/api\/email\/conversations\/([a-zA-Z0-9_\-]+)$/)
      if (req.method === 'GET' && convMatch) {
        const conv = emailService.getConversation(convMatch[1])
        if (!conv) {
          res.statusCode = 404
          return res.end(JSON.stringify({ error: 'Conversation not found' }))
        }
        return res.end(JSON.stringify({ conversation: conv }))
      }

      const takeoverMatch = pathname.match(/^\/api\/email\/conversations\/([a-zA-Z0-9_\-]+)\/takeover$/)
      if (req.method === 'POST' && takeoverMatch) {
        const body = await this.parseBody(req)
        const conv = emailService.takeoverConversation(takeoverMatch[1], {
          paused: !!body.paused,
          agentName: body.agentName || 'Support Agent'
        })
        return res.end(JSON.stringify({ success: true, conversation: conv }))
      }

      const replyMatch = pathname.match(/^\/api\/email\/conversations\/([a-zA-Z0-9_\-]+)\/reply$/)
      if (req.method === 'POST' && replyMatch) {
        const body = await this.parseBody(req)
        const result = await emailService.replyToConversation(replyMatch[1], {
          text: body.text || '',
          html: body.html || '',
          agentName: body.agentName || 'Support Agent'
        })
        return res.end(JSON.stringify(result))
      }

      const draftMatch = pathname.match(/^\/api\/email\/conversations\/([a-zA-Z0-9_\-]+)\/draft$/)
      if (req.method === 'POST' && draftMatch) {
        const body = await this.parseBody(req)
        const result = await emailService.generateDraftReply(draftMatch[1], body.prompt)
        return res.end(JSON.stringify({ success: true, draft: result.draft }))
      }

      if (req.method === 'POST' && pathname === '/api/email/conversations/simulate') {
        const body = await this.parseBody(req)
        const result = await emailService.simulateInboundEmail(body)
        return res.end(JSON.stringify(result))
      }

      if (req.method === 'DELETE' && convMatch) {
        const ok = emailService.deleteConversation(convMatch[1])
        return res.end(JSON.stringify({ success: ok }))
      }

      // 6. Email Threads / History Endpoint
      if (req.method === 'GET' && (pathname === '/api/email/history' || pathname === '/api/email/threads')) {
        await emailService.syncGmailInbox().catch(() => {})
        return res.end(JSON.stringify({ threads: emailService.history, history: emailService.history }))
      }

      // 6. AI Email Communication Summary Endpoint
      if (req.method === 'POST' && pathname === '/api/email/summary') {
        const body = await this.parseBody(req)
        const summary = await emailService.generateCommunicationSummary({
          emailText: body.emailText || body.text || '',
          from: body.from || 'Customer',
          subject: body.subject || '',
          history: body.history || []
        })
        return res.end(JSON.stringify({ success: true, summary }))
      }

      // 7. Outbound Single Email Sending Endpoint
      if (req.method === 'POST' && pathname === '/api/email/send') {
        const body = await this.parseBody(req)
        if (!body.to || !body.subject || (!body.text && !body.html)) {
          res.statusCode = 400
          return res.end(JSON.stringify({ error: 'Missing required fields: to, subject, and text/html' }))
        }
        const result = await emailService.sendEmail(body)
        return res.end(JSON.stringify(result))
      }

      // 8. Webhook: Resend Inbound
      if (req.method === 'POST' && pathname === '/api/email/webhook/resend') {
        const body = await this.parseBody(req)
        const data = body.data || body
        const result = await emailService.processIncomingEmail({
          from: data.from,
          to: data.to,
          subject: data.subject || '(No Subject)',
          text: data.text || '',
          html: data.html || '',
          messageId: data.email_id || data.id,
          provider: 'resend'
        })
        return res.end(JSON.stringify(result))
      }

      // 9. Webhook: SendGrid Inbound Parse
      if (req.method === 'POST' && pathname === '/api/email/webhook/sendgrid') {
        const body = await this.parseBody(req)
        const result = await emailService.processIncomingEmail({
          from: body.from || '',
          to: body.to || '',
          subject: body.subject || '(No Subject)',
          text: body.text || '',
          html: body.html || '',
          messageId: body.messageId || body['message-id'],
          provider: 'sendgrid'
        })
        return res.end(JSON.stringify(result))
      }

      // 10. Webhook: Postmark Inbound
      if (req.method === 'POST' && pathname === '/api/email/webhook/postmark') {
        const body = await this.parseBody(req)
        const result = await emailService.processIncomingEmail({
          from: body.From || body.from || '',
          to: body.To || body.to || '',
          subject: body.Subject || body.subject || '(No Subject)',
          text: body.TextBody || body.text || '',
          html: body.HtmlBody || body.html || '',
          messageId: body.MessageID || body.messageId,
          provider: 'postmark'
        })
        return res.end(JSON.stringify(result))
      }

      // 11. Generic Inbound Webhook
      if (req.method === 'POST' && pathname === '/api/email/webhook/generic') {
        const body = await this.parseBody(req)
        const result = await emailService.processIncomingEmail({
          from: body.from || body.sender || 'unknown@example.com',
          to: body.to || body.recipient || '',
          subject: body.subject || '(No Subject)',
          text: body.text || body.body || body.message || '',
          html: body.html || '',
          messageId: body.messageId || body.id,
          provider: 'generic-webhook'
        })
        return res.end(JSON.stringify(result))
      }

      // 404 for unknown email sub-route
      res.statusCode = 404
      return res.end(JSON.stringify({ error: `Not found: ${pathname}` }))

    } catch (err) {
      console.error('[EmailRouter] Handler error:', err)
      res.statusCode = 500
      return res.end(JSON.stringify({ error: err.message }))
    }
  }

  parseBody(req) {
    return new Promise((resolve, reject) => {
      let data = ''
      req.on('data', chunk => { data += chunk })
      req.on('end', () => {
        const contentType = req.headers['content-type'] || ''
        if (contentType.includes('application/json')) {
          try {
            resolve(JSON.parse(data || '{}'))
          } catch (e) {
            resolve({})
          }
        } else if (contentType.includes('application/x-www-form-urlencoded')) {
          const params = new URLSearchParams(data)
          const obj = {}
          for (const [k, v] of params.entries()) obj[k] = v
          resolve(obj)
        } else {
          try {
            resolve(JSON.parse(data || '{}'))
          } catch (e) {
            resolve({ raw: data })
          }
        }
      })
      req.on('error', reject)
    })
  }
}

module.exports = new EmailRouter()
