const emailService = require('./email-service')

/**
 * HTTP Router for Email Webhooks and APIs
 */
class EmailRouter {
  async handle(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`)
    const pathname = url.pathname

    res.setHeader('Content-Type', 'application/json')

    try {
      // 1. Status / Health Endpoint
      if (req.method === 'GET' && pathname === '/api/email/status') {
        const config = emailService.getConfig()
        return res.end(JSON.stringify({
          status: 'online',
          activeProvider: config.provider,
          providersSupported: ['smtp', 'resend', 'sendgrid', 'postmark', 'gmail'],
          aiAutoReplyEnabled: config.aiEnabled,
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

      // 2. Email History Endpoint
      if (req.method === 'GET' && pathname === '/api/email/history') {
        return res.end(JSON.stringify({ history: emailService.history }))
      }

      // 3. Outbound Email Sending Endpoint
      if (req.method === 'POST' && pathname === '/api/email/send') {
        const body = await this.parseBody(req)
        if (!body.to || !body.subject || (!body.text && !body.html)) {
          res.statusCode = 400
          return res.end(JSON.stringify({ error: 'Missing required fields: to, subject, and text/html' }))
        }
        const result = await emailService.sendEmail(body)
        return res.end(JSON.stringify(result))
      }

      // 4. Webhook: Resend Inbound
      if (req.method === 'POST' && pathname === '/api/email/webhook/resend') {
        const body = await this.parseBody(req)
        // Resend sends { type: "email.received", data: { from, to, subject, text, html, email_id } }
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

      // 5. Webhook: SendGrid Inbound Parse
      if (req.method === 'POST' && pathname === '/api/email/webhook/sendgrid') {
        const body = await this.parseBody(req)
        // SendGrid inbound sends form fields: from, to, subject, text, html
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

      // 6. Webhook: Postmark Inbound
      if (req.method === 'POST' && pathname === '/api/email/webhook/postmark') {
        const body = await this.parseBody(req)
        // Postmark sends JSON with From, To, Subject, TextBody, HtmlBody, MessageID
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

      // 7. Generic Inbound Webhook (cPanel, Zapier, Webhook Relay, Custom scripts)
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
