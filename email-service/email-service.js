const nodemailer = require('nodemailer')
const fs = require('fs')
const path = require('path')
const { createClient } = require('@supabase/supabase-js')

const DATA_DIR = path.join(__dirname, '..', 'data')
const CONFIG_FILE = path.join(DATA_DIR, 'email-config.json')
const BROADCASTS_FILE = path.join(DATA_DIR, 'email-broadcasts.json')
const HISTORY_FILE = path.join(DATA_DIR, 'email-history.json')
const CONVERSATIONS_FILE = path.join(DATA_DIR, 'email-conversations.json')

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }) } catch (e) {}
}

let _supabaseAdmin = null
function getSupabaseAdmin() {
  if (_supabaseAdmin) return _supabaseAdmin
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  _supabaseAdmin = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return _supabaseAdmin
}

/**
 * Vio CRM - Multi-Provider Email Service
 * Supports:
 * - Hostinger / Custom SMTP (Host, Port, SSL/TLS, Auth)
 * - Gmail API (OAuth2)
 * - Resend API
 * - SendGrid API
 * - Postmark API
 * Includes:
 * - Bulk Personalized Email Broadcasts engine
 * - AI Auto-Reply engine
 * - AI Email Communication Summary generator
 */

class EmailService {
  constructor() {
    this.history = this.loadHistory()
    this.conversations = this.loadConversations()
    this.broadcasts = this.loadBroadcastsLocal()
    this.customConfig = this.loadCustomConfigLocal()
    this._hydrated = false
    this._hydratingPromise = null
    this._lastGmailSyncAt = 0
    this._gmailSyncing = false
  }

  loadBroadcastsLocal() {
    try {
      if (fs.existsSync(BROADCASTS_FILE)) {
        const data = JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8'))
        if (Array.isArray(data)) return data
      }
    } catch (e) {}
    return []
  }

  async ensureHydrated() {
    if (this._hydrated) return
    if (this._hydratingPromise) return this._hydratingPromise

    this._hydratingPromise = (async () => {
      const db = getSupabaseAdmin()
      if (!db) {
        this._hydrated = true
        return
      }
      try {
        const [cfgRes, convRes, bcRes, histRes] = await Promise.all([
          db.from('email_config').select('config').eq('id', 'default').maybeSingle(),
          db.from('email_conversations').select('*').order('last_message_at', { ascending: false }).limit(200),
          db.from('email_broadcasts').select('*').order('created_at', { ascending: false }).limit(50),
          db.from('email_history').select('*').order('received_at', { ascending: false }).limit(100),
        ])

        if (cfgRes.data && cfgRes.data.config && Object.keys(cfgRes.data.config).length > 0) {
          this.customConfig = { ...this.customConfig, ...cfgRes.data.config }
        }

        if (Array.isArray(convRes.data) && convRes.data.length > 0) {
          this.conversations = convRes.data.map((row) => ({
            id: row.id,
            contact: {
              name: row.contact_name || row.contact_email,
              email: row.contact_email,
              avatar: (row.contact_name || row.contact_email || 'C').slice(0, 2).toUpperCase(),
            },
            subject: row.subject || '(No Subject)',
            channel: 'email',
            status: row.status || 'open',
            aiAutoReplyDisabled: !!row.ai_auto_reply_disabled,
            assignedAgent: row.assigned_agent || null,
            unread: !!row.unread,
            summary: row.summary || null,
            messages: Array.isArray(row.messages) ? row.messages : [],
            createdAt: row.created_at,
            lastMessageAt: row.last_message_at,
          }))
        }

        if (Array.isArray(bcRes.data) && bcRes.data.length > 0) {
          this.broadcasts = bcRes.data.map((row) => ({
            id: row.id,
            name: row.name,
            subject: row.subject,
            bodyTemplate: row.body_template,
            totalCount: row.total_count,
            sentCount: row.sent_count,
            failedCount: row.failed_count,
            status: row.status,
            recipients: row.recipients || [],
            errors: row.errors || [],
            createdAt: row.created_at,
            completedAt: row.completed_at,
          }))
        }

        if (Array.isArray(histRes.data) && histRes.data.length > 0) {
          this.history = histRes.data.map((row) => ({
            id: row.id,
            from: row.from_addr,
            to: row.to_addr,
            subject: row.subject,
            body: row.body,
            provider: row.provider,
            messageId: row.provider_message_id,
            summary: row.summary || null,
            aiReplySent: !!row.ai_reply_sent,
            receivedAt: row.received_at,
          }))
        }
      } catch (e) {
        console.warn('[EmailService] Supabase hydrate warning:', e.message)
      } finally {
        this._hydrated = true
      }
    })()

    return this._hydratingPromise
  }

  loadCustomConfigLocal() {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) || {}
      }
    } catch (e) {
      console.warn('[EmailService] Error loading email-config.json:', e.message)
    }
    return {}
  }

  loadCustomConfig() {
    return this.customConfig || this.loadCustomConfigLocal()
  }

  saveCustomConfig(newConfig) {
    try {
      const existing = this.loadCustomConfig()
      const merged = { ...existing, ...newConfig, updatedAt: new Date().toISOString() }
      this.customConfig = merged
      try {
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8')
      } catch {}
      const db = getSupabaseAdmin()
      if (db) {
        db.from('email_config')
          .upsert({ id: 'default', config: merged, updated_at: merged.updatedAt }, { onConflict: 'id' })
          .then(({ error }) => {
            if (error) console.warn('[EmailService] Supabase config save error:', error.message)
          })
      }
      console.log('[EmailService] Custom email config saved successfully.')
      return merged
    } catch (e) {
      console.error('[EmailService] Error saving email config:', e.message)
      throw e
    }
  }

  loadHistory() {
    try {
      if (fs.existsSync(HISTORY_FILE)) {
        const data = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'))
        if (Array.isArray(data)) return data
      }
    } catch (e) {}
    return []
  }

  saveHistory() {
    try {
      fs.writeFileSync(HISTORY_FILE, JSON.stringify(this.history.slice(0, 100), null, 2), 'utf8')
    } catch (e) {}
    const db = getSupabaseAdmin()
    const latest = this.history[0]
    if (db && latest) {
      db.from('email_history')
        .upsert(
          {
            id: latest.id,
            from_addr: latest.from,
            to_addr: latest.to,
            subject: latest.subject,
            body: latest.body,
            provider: latest.provider,
            provider_message_id: latest.messageId || null,
            summary: latest.summary || null,
            ai_reply_sent: !!latest.aiReplySent,
            received_at: latest.receivedAt || new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .then(({ error }) => {
          if (error) console.warn('[EmailService] Supabase history save error:', error.message)
        })
    }
  }

  getConfig() {
    const custom = this.loadCustomConfig()

    return {
      provider: (custom.provider || process.env.EMAIL_PROVIDER || 'smtp').toLowerCase(),
      // SMTP
      smtpHost: custom.smtpHost || process.env.SMTP_HOST || 'smtp.hostinger.com',
      smtpPort: parseInt(custom.smtpPort || process.env.SMTP_PORT || '465', 10),
      smtpSecure: custom.smtpSecure !== undefined ? custom.smtpSecure : (process.env.SMTP_SECURE === 'true' || parseInt(process.env.SMTP_PORT, 10) === 465),
      smtpUser: custom.smtpUser || process.env.SMTP_USER || '',
      smtpPass: custom.smtpPass || process.env.SMTP_PASS || '',
      smtpFrom: custom.smtpFrom || process.env.SMTP_FROM || custom.smtpUser || process.env.SMTP_USER || 'Vio CRM <noreply@vio.aivry.in>',
      // Resend
      resendApiKey: custom.resendApiKey || process.env.RESEND_API_KEY || '',
      resendFrom: custom.resendFrom || process.env.RESEND_FROM || 'Vio CRM <onboarding@resend.dev>',
      // SendGrid
      sendgridApiKey: custom.sendgridApiKey || process.env.SENDGRID_API_KEY || '',
      sendgridFrom: custom.sendgridFrom || process.env.SENDGRID_FROM || 'Vio CRM <support@vio.aivry.in>',
      // Postmark
      postmarkToken: custom.postmarkToken || process.env.POSTMARK_SERVER_TOKEN || '',
      postmarkFrom: custom.postmarkFrom || process.env.POSTMARK_FROM || 'support@vio.aivry.in',
      // Gmail API
      gmailClientId: custom.gmailClientId || process.env.GMAIL_CLIENT_ID || '',
      gmailClientSecret: custom.gmailClientSecret || process.env.GMAIL_CLIENT_SECRET || '',
      gmailRefreshToken: custom.gmailRefreshToken || process.env.GMAIL_REFRESH_TOKEN || '',
      gmailUser: custom.gmailUser || process.env.GMAIL_USER || 'me',
      // AI Auto-Reply & Summaries
      aiEnabled: custom.aiEnabled !== undefined ? custom.aiEnabled : (process.env.EMAIL_AI_AUTOREPLY_ENABLED !== 'false'),
      aiSummariesEnabled: custom.aiSummariesEnabled !== undefined ? custom.aiSummariesEnabled : true,
      aiProvider: (custom.aiProvider || process.env.EMAIL_AI_PROVIDER || 'gemini').toLowerCase(),
      aiModel: custom.aiModel || process.env.EMAIL_AI_MODEL || 'gemini-1.5-flash',
      aiSystemPrompt: custom.aiSystemPrompt || process.env.EMAIL_AI_SYSTEM_PROMPT || 
        'You are a professional, helpful customer support representative for Vio CRM. Answer the customer email warmly, concisely, and accurately.',
      openaiKey: custom.openaiKey || process.env.OPENAI_API_KEY || '',
      anthropicKey: custom.anthropicKey || process.env.ANTHROPIC_API_KEY || '',
      geminiKey: custom.geminiKey || process.env.GEMINI_API_KEY || '',
      openrouterKey: custom.openrouterKey || process.env.OPENROUTER_API_KEY || ''
    }
  }

  getMaskedConfig() {
    const config = this.getConfig()
    return {
      provider: config.provider,
      smtpHost: config.smtpHost,
      smtpPort: config.smtpPort,
      smtpSecure: config.smtpSecure,
      smtpUser: config.smtpUser,
      smtpPass: config.smtpPass ? '••••••••' : '',
      smtpFrom: config.smtpFrom,
      resendApiKey: config.resendApiKey ? config.resendApiKey.slice(0, 5) + '••••••••' : '',
      resendFrom: config.resendFrom,
      sendgridApiKey: config.sendgridApiKey ? config.sendgridApiKey.slice(0, 5) + '••••••••' : '',
      sendgridFrom: config.sendgridFrom,
      postmarkToken: config.postmarkToken ? config.postmarkToken.slice(0, 5) + '••••••••' : '',
      postmarkFrom: config.postmarkFrom,
      gmailClientId: config.gmailClientId,
      gmailClientSecret: config.gmailClientSecret ? '••••••••' : '',
      gmailRefreshToken: config.gmailRefreshToken ? '••••••••' : '',
      gmailUser: config.gmailUser,
      aiEnabled: config.aiEnabled,
      aiSummariesEnabled: config.aiSummariesEnabled,
      aiProvider: config.aiProvider,
      aiModel: config.aiModel,
      aiSystemPrompt: config.aiSystemPrompt,
      hasOpenaiKey: !!config.openaiKey,
      hasAnthropicKey: !!config.anthropicKey,
      hasGeminiKey: !!config.geminiKey,
      hasOpenrouterKey: !!config.openrouterKey,
      openrouterKey: config.openrouterKey ? config.openrouterKey.slice(0, 10) + '••••••••' : ''
    }
  }

  /**
   * Send an outgoing email using the configured provider
   */
  async sendEmail({ to, subject, text, html, replyTo, inReplyTo, headers = {}, customConfig = null }) {
    const config = customConfig || this.getConfig()
    console.log(`[EmailService] Sending email to "${to}" with subject "${subject}" via provider: ${config.provider}`)

    switch (config.provider) {
      case 'resend':
        return await this.sendViaResend({ to, subject, text, html, replyTo, config })
      case 'sendgrid':
        return await this.sendViaSendGrid({ to, subject, text, html, replyTo, config })
      case 'postmark':
        return await this.sendViaPostmark({ to, subject, text, html, replyTo, config })
      case 'gmail':
        return await this.sendViaGmailAPI({ to, subject, text, html, replyTo, inReplyTo, config })
      case 'smtp':
      default:
        return await this.sendViaSMTP({ to, subject, text, html, replyTo, inReplyTo, headers, config })
    }
  }

  async sendViaSMTP({ to, subject, text, html, replyTo, inReplyTo, headers, config }) {
    if (!config.smtpHost) {
      throw new Error('SMTP Host is required.')
    }

    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort || 465,
      secure: config.smtpSecure,
      auth: config.smtpUser ? {
        user: config.smtpUser,
        pass: config.smtpPass
      } : undefined,
      tls: {
        rejectUnauthorized: false
      }
    })

    const mailOptions = {
      from: config.smtpFrom || config.smtpUser,
      to,
      subject,
      text,
      html: html || `<p>${text ? text.replace(/\n/g, '<br/>') : ''}</p>`,
      replyTo,
      inReplyTo,
      headers
    }

    const info = await transporter.sendMail(mailOptions)
    console.log('[EmailService:SMTP] Sent successfully:', info.messageId)
    return { success: true, messageId: info.messageId, provider: 'smtp' }
  }

  async sendViaResend({ to, subject, text, html, replyTo, config }) {
    if (!config.resendApiKey) {
      throw new Error('RESEND_API_KEY is not configured.')
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: config.resendFrom || 'Vio CRM <onboarding@resend.dev>',
        to: Array.isArray(to) ? to : [to],
        subject,
        text,
        html: html || `<p>${text ? text.replace(/\n/g, '<br/>') : ''}</p>`,
        reply_to: replyTo
      })
    })

    const data = await res.json()
    if (!res.ok) {
      throw new Error(`Resend API Error: ${data.message || JSON.stringify(data)}`)
    }

    console.log('[EmailService:Resend] Sent successfully:', data.id)
    return { success: true, messageId: data.id, provider: 'resend' }
  }

  async sendViaSendGrid({ to, subject, text, html, replyTo, config }) {
    if (!config.sendgridApiKey) {
      throw new Error('SENDGRID_API_KEY is not configured.')
    }

    const toAddresses = Array.isArray(to) ? to.map(email => ({ email })) : [{ email: to }]

    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.sendgridApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        personalizations: [{ to: toAddresses }],
        from: { email: config.sendgridFrom ? config.sendgridFrom.replace(/^.*<([^>]+)>.*$/, '$1') : 'support@vio.aivry.in' },
        subject,
        content: [
          { type: 'text/plain', value: text || '' },
          ...(html ? [{ type: 'text/html', value: html }] : [])
        ],
        ...(replyTo ? { reply_to: { email: replyTo } } : {})
      })
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`SendGrid API Error: ${errText}`)
    }

    console.log('[EmailService:SendGrid] Sent successfully')
    return { success: true, provider: 'sendgrid' }
  }

  async sendViaPostmark({ to, subject, text, html, replyTo, config }) {
    if (!config.postmarkToken) {
      throw new Error('POSTMARK_SERVER_TOKEN is not configured.')
    }

    const res = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'X-Postmark-Server-Token': config.postmarkToken,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        From: config.postmarkFrom,
        To: Array.isArray(to) ? to.join(',') : to,
        Subject: subject,
        TextBody: text,
        HtmlBody: html,
        ReplyTo: replyTo
      })
    })

    const data = await res.json()
    if (!res.ok || data.ErrorCode) {
      throw new Error(`Postmark API Error: ${data.Message || JSON.stringify(data)}`)
    }

    console.log('[EmailService:Postmark] Sent successfully:', data.MessageID)
    return { success: true, messageId: data.MessageID, provider: 'postmark' }
  }

  async sendViaGmailAPI({ to, subject, text, html, replyTo, inReplyTo, config }) {
    if (!config.gmailClientId || !config.gmailRefreshToken) {
      throw new Error('GMAIL_CLIENT_ID and GMAIL_REFRESH_TOKEN are required for Gmail API')
    }

    // Refresh OAuth token
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.gmailClientId,
        client_secret: config.gmailClientSecret,
        refresh_token: config.gmailRefreshToken,
        grant_type: 'refresh_token'
      })
    })
    const tokenData = await tokenRes.json()
    if (!tokenData.access_token) {
      throw new Error(`Failed to refresh Gmail access token: ${JSON.stringify(tokenData)}`)
    }

    // Build RFC 2822 multipart/alternative email (plain text + HTML) for better deliverability
    const plainText = text || (html ? html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : '')
    const htmlBody = html || `<p>${plainText.replace(/\n/g, '<br/>')}</p>`
    const boundary = `vio_alt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

    const messageLines = [
      `To: ${to}`,
      `Subject: =?utf-8?B?${Buffer.from(subject).toString('base64')}?=`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ]
    if (replyTo) messageLines.push(`Reply-To: ${replyTo}`)
    if (inReplyTo) messageLines.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`)

    messageLines.push(
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="utf-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(plainText, 'utf8').toString('base64'),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset="utf-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(htmlBody, 'utf8').toString('base64'),
      '',
      `--${boundary}--`
    )

    const rawMessage = messageLines.join('\r\n')
    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    const sendRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/${config.gmailUser || 'me'}/messages/send`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ raw: encodedMessage })
    })

    const sendData = await sendRes.json()
    if (!sendRes.ok) {
      throw new Error(`Gmail API send failed: ${JSON.stringify(sendData)}`)
    }

    console.log('[EmailService:Gmail] Sent successfully:', sendData.id)
    return { success: true, messageId: sendData.id, provider: 'gmail' }
  }

  /**
   * Test current or custom configuration by attempting verification and sending test mail
   */
  async testConnection(targetEmail, customSettings = null) {
    const config = customSettings ? { ...this.getConfig(), ...customSettings } : this.getConfig()
    const testTo = targetEmail || config.smtpUser || 'test@vio.aivry.in'

    try {
      const result = await this.sendEmail({
        to: testTo,
        subject: `[Vio CRM] Mail Connection Test — ${new Date().toLocaleTimeString()}`,
        text: `Hello!\n\nThis is a test email sent from Vio CRM to verify your Mail Connection settings (${config.provider.toUpperCase()}).\n\nEverything is properly configured and operational!\n\n— Vio CRM Team`,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 500px; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="color: #10b981; margin-top: 0;">✓ Mail Connection Active</h2>
            <p>This is a verification test email from <strong>Vio CRM</strong>.</p>
            <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
              <tr><td style="padding: 6px 0; color: #64748b;">Provider:</td><td style="font-weight: bold;">${config.provider.toUpperCase()}</td></tr>
              <tr><td style="padding: 6px 0; color: #64748b;">Timestamp:</td><td>${new Date().toISOString()}</td></tr>
            </table>
            <p style="color: #64748b; font-size: 13px;">Your bulk email campaigns and AI auto-reply system are ready to send emails through this connection.</p>
          </div>
        `,
        customConfig: config
      })

      return {
        success: true,
        provider: config.provider,
        recipient: testTo,
        messageId: result.messageId || 'ok',
        message: `Successfully connected and sent test email via ${config.provider.toUpperCase()}!`
      }
    } catch (err) {
      console.error('[EmailService] Test Connection Failed:', err)
      return {
        success: false,
        provider: config.provider,
        error: err.message || 'Connection failed'
      }
    }
  }

  /**
   * Bulk Personalized Email Broadcast
   * Replaces variables: {{name}}, {{first_name}}, {{company}}, {{email}}, {{phone}}
   */
  async sendBulkPersonalizedEmail({ campaignName, subject, bodyTemplate, recipients = [], from = null, delayMs = 0 }) {
    if (!recipients || recipients.length === 0) {
      throw new Error('No recipients provided for broadcast.')
    }
    if (!subject || !bodyTemplate) {
      throw new Error('Subject and bodyTemplate are required.')
    }

    // Deduplicate recipients by normalized email while preserving order
    const seenEmails = new Set()
    const uniqueRecipients = []
    for (const r of recipients) {
      const email = r?.email ? String(r.email).trim() : ''
      const key = email.toLowerCase()
      if (!email || seenEmails.has(key)) continue
      seenEmails.add(key)
      uniqueRecipients.push({ ...r, email })
    }

    if (uniqueRecipients.length === 0) {
      throw new Error('No valid email addresses provided for broadcast.')
    }

    const paceMs = Math.max(0, Math.min(Number(delayMs) || 0, 10000))
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    const campaignId = 'email_camp_' + Date.now()
    const broadcastRecord = {
      id: campaignId,
      name: campaignName || 'Email Broadcast ' + new Date().toLocaleDateString(),
      subject,
      bodyTemplate,
      totalCount: uniqueRecipients.length,
      sentCount: 0,
      failedCount: 0,
      status: 'sending',
      createdAt: new Date().toISOString(),
      recipients: [],
      errors: []
    }

    const config = this.getConfig()

    // Execute sending
    for (let i = 0; i < uniqueRecipients.length; i++) {
      const r = uniqueRecipients[i]
      const toEmail = r.email

      const rawName = (r.name || r.full_name || '').trim()
      const hasRealName = rawName && rawName.toLowerCase() !== toEmail.toLowerCase()
      const fullName = hasRealName ? rawName : 'there'
      const firstName = hasRealName ? (rawName.split(/\s+/)[0] || rawName) : 'there'
      const company = (r.company || '').trim()
      const phone = (r.phone || '').trim()

      // Replace variables in subject and body
      const personalizedSubject = subject
        .replace(/\{\{name\}\}/gi, fullName)
        .replace(/\{\{first_name\}\}/gi, firstName)
        .replace(/\{\{company\}\}/gi, company)
        .replace(/\{\{email\}\}/gi, toEmail)
        .replace(/\{\{phone\}\}/gi, phone)

      const personalizedBody = bodyTemplate
        .replace(/\{\{name\}\}/gi, fullName)
        .replace(/\{\{first_name\}\}/gi, firstName)
        .replace(/\{\{company\}\}/gi, company)
        .replace(/\{\{email\}\}/gi, toEmail)
        .replace(/\{\{phone\}\}/gi, phone)

      try {
        const sendRes = await this.sendEmail({
          to: toEmail,
          subject: personalizedSubject,
          text: personalizedBody,
          html: `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #1e293b;">${personalizedBody.replace(/\n/g, '<br/>')}</div>`,
          replyTo: from || (config.provider === 'gmail' ? undefined : config.smtpFrom)
        })

        const sentAt = new Date().toISOString()
        broadcastRecord.sentCount++
        broadcastRecord.recipients.push({ email: toEmail, name: fullName, status: 'sent', sentAt })

        // Record outbound campaign email in Email Chat conversations so it's visible and persisted
        const lowerEmail = toEmail.toLowerCase()
        let conv = this.conversations.find((c) => c.contact && c.contact.email.toLowerCase() === lowerEmail)
        if (!conv) {
          conv = {
            id: 'conv_' + Date.now() + '_' + i,
            contact: {
              name: hasRealName ? rawName : toEmail,
              email: lowerEmail,
              avatar: (hasRealName ? rawName : lowerEmail).slice(0, 2).toUpperCase(),
            },
            subject: personalizedSubject,
            channel: 'email',
            status: 'open',
            aiAutoReplyDisabled: false,
            assignedAgent: null,
            unread: false,
            createdAt: sentAt,
            lastMessageAt: sentAt,
            messages: [],
          }
          this.conversations.unshift(conv)
        }
        conv.messages.push({
          id: 'msg_out_' + Date.now() + '_' + i,
          sender_type: 'agent',
          from: config.provider === 'gmail' ? 'Vio CRM (Gmail)' : (config.smtpFrom || 'Vio CRM'),
          to: lowerEmail,
          subject: personalizedSubject,
          body: personalizedBody,
          sentAt,
          status: 'sent',
          providerResult: sendRes,
        })
        conv.lastMessageAt = sentAt
        this.saveConversationToSupabase(conv)
      } catch (err) {
        console.error(`[EmailBroadcast] Failed to send to ${toEmail}:`, err.message)
        broadcastRecord.failedCount++
        broadcastRecord.errors.push({ email: toEmail, error: err.message })
        broadcastRecord.recipients.push({ email: toEmail, name: fullName, status: 'failed', error: err.message })
      }

      if (paceMs > 0 && i < uniqueRecipients.length - 1) {
        await sleep(paceMs)
      }
    }

    broadcastRecord.status = broadcastRecord.failedCount === 0 ? 'completed' : (broadcastRecord.sentCount > 0 ? 'partial' : 'failed')
    broadcastRecord.completedAt = new Date().toISOString()

    // Save to broadcasts log
    this.saveBroadcastRecord(broadcastRecord)
    this.saveConversations()

    return broadcastRecord
  }

  saveBroadcastRecord(record) {
    if (!this.broadcasts) this.broadcasts = []
    this.broadcasts.unshift(record)
    if (this.broadcasts.length > 50) this.broadcasts.pop()
    try {
      fs.writeFileSync(BROADCASTS_FILE, JSON.stringify(this.broadcasts, null, 2), 'utf8')
    } catch (e) {
      console.warn('[EmailService] Error saving broadcast record:', e.message)
    }
    const db = getSupabaseAdmin()
    if (db) {
      db.from('email_broadcasts')
        .upsert(
          {
            id: record.id,
            name: record.name,
            subject: record.subject,
            body_template: record.bodyTemplate,
            total_count: record.totalCount || 0,
            sent_count: record.sentCount || 0,
            failed_count: record.failedCount || 0,
            status: record.status || 'completed',
            recipients: record.recipients || [],
            errors: record.errors || [],
            created_at: record.createdAt || new Date().toISOString(),
            completed_at: record.completedAt || new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .then(({ error }) => {
          if (error) console.warn('[EmailService] Supabase broadcast save error:', error.message)
        })
    }
  }

  getBroadcasts() {
    if (Array.isArray(this.broadcasts) && this.broadcasts.length > 0) {
      return this.broadcasts
    }
    return this.loadBroadcastsLocal()
  }

  /**
   * Generate AI response using OpenAI, Anthropic, or Gemini
   */
  async generateAIReply({ from, subject, body, config }) {
    const prompt = `You received an email from "${from}" with Subject: "${subject}".
Email Body:
${body}

Please draft a helpful, professional, and friendly response. Provide ONLY the final email body text.`

    // 0. Try OpenRouter
    if (config.openrouterKey || config.aiProvider === 'openrouter') {
      try {
        const model = config.aiModel || 'meta-llama/llama-3.3-70b-instruct'
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${config.openrouterKey}`,
            'HTTP-Referer': 'https://vio.aivry.in',
            'X-Title': 'Vio CRM',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: model,
            messages: [
              { role: 'system', content: config.aiSystemPrompt },
              { role: 'user', content: prompt }
            ]
          })
        })
        const data = await r.json()
        const text = data.choices?.[0]?.message?.content
        if (text) return text.trim()
        if (data.error) console.error('[EmailService:AI] OpenRouter error:', data.error)
      } catch (err) {
        console.error('[EmailService:AI] OpenRouter exception:', err.message)
      }
    }

    // 1. Try Gemini
    if (config.geminiKey || config.aiProvider === 'gemini') {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${config.geminiKey}`
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${config.aiSystemPrompt}\n\n${prompt}` }] }]
          })
        })
        const data = await r.json()
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text
        if (text) return text.trim()
      } catch (err) {
        console.error('[EmailService:AI] Gemini error:', err.message)
      }
    }

    // 2. Try OpenAI
    if (config.openaiKey || config.aiProvider === 'openai') {
      try {
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${config.openaiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: config.aiModel || 'gpt-4o-mini',
            messages: [
              { role: 'system', content: config.aiSystemPrompt },
              { role: 'user', content: prompt }
            ]
          })
        })
        const data = await r.json()
        const text = data.choices?.[0]?.message?.content
        if (text) return text.trim()
      } catch (err) {
        console.error('[EmailService:AI] OpenAI error:', err.message)
      }
    }

    // 3. Try Anthropic
    if (config.anthropicKey || config.aiProvider === 'anthropic') {
      try {
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': config.anthropicKey,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: config.aiModel.includes('claude') ? config.aiModel : 'claude-3-haiku-20240307',
            max_tokens: 1024,
            system: config.aiSystemPrompt,
            messages: [{ role: 'user', content: prompt }]
          })
        })
        const data = await r.json()
        const text = data.content?.[0]?.text
        if (text) return text.trim()
      } catch (err) {
        console.error('[EmailService:AI] Anthropic error:', err.message)
      }
    }

    // Built-in intelligent template fallback
    return `Hello,\n\nThank you for reaching out to Vio! We have received your inquiry regarding "${subject}".\n\nOur team is reviewing your message and will follow up with you shortly.\n\nBest regards,\nVio Support Team`
  }

  /**
   * Generate an AI Communication Summary for an email or communication thread
   */
  async generateCommunicationSummary({ emailText, from, subject, history = [] }) {
    const config = this.getConfig()

    const prompt = `Analyze this customer email communication:
Customer: ${from}
Subject: ${subject}
Message Body:
${emailText}

${history.length > 0 ? `Previous Context:\n${history.map(h => `${h.from}: ${h.body}`).join('\n---\n')}` : ''}

Provide a structured JSON output with:
1. "summary": A concise 2-3 sentence overview of the conversation and customer inquiry.
2. "intent": The primary purpose/goal of the customer (e.g., Pricing Inquiry, Support Request, Feature Request, Complaint).
3. "sentiment": One of "Positive", "Neutral", "Urgent", or "Frustrated".
4. "actionItems": An array of 1-3 concrete next steps for the agent.
5. "suggestedReply": A quick recommended response outline.

Respond ONLY with valid JSON.`

    if (config.openrouterKey || config.aiProvider === 'openrouter') {
      try {
        const model = config.aiModel || 'meta-llama/llama-3.3-70b-instruct'
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${config.openrouterKey}`,
            'HTTP-Referer': 'https://vio.aivry.in',
            'X-Title': 'Vio CRM',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: model,
            response_format: { type: "json_object" },
            messages: [
              { role: 'system', content: 'You are an AI assistant analyzing CRM customer communications. Return strictly valid JSON.' },
              { role: 'user', content: prompt }
            ]
          })
        })
        const data = await r.json()
        const text = data.choices?.[0]?.message?.content
        if (text) {
          const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim()
          return JSON.parse(cleanJson)
        }
      } catch (e) {
        console.warn('[EmailService:Summary] OpenRouter summary error:', e.message)
      }
    }

    if (config.geminiKey || config.aiProvider === 'gemini') {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${config.geminiKey}`
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" }
          })
        })
        const data = await r.json()
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text
        if (text) return JSON.parse(text)
      } catch (e) {
        console.warn('[EmailService:Summary] Gemini summary error:', e.message)
      }
    }

    if (config.openaiKey || config.aiProvider === 'openai') {
      try {
        const r = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${config.openaiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: config.aiModel || 'gpt-4o-mini',
            response_format: { type: "json_object" },
            messages: [{ role: 'user', content: prompt }]
          })
        })
        const data = await r.json()
        const text = data.choices?.[0]?.message?.content
        if (text) return JSON.parse(text)
      } catch (e) {
        console.warn('[EmailService:Summary] OpenAI summary error:', e.message)
      }
    }

    // Default heuristic summary fallback
    const isUrgent = /urgent|asap|broken|error|fail|immediately/i.test(emailText)
    const isPricing = /price|pricing|quote|cost|plan|buy|discount/i.test(emailText)
    return {
      summary: `Inquiry from ${from} regarding "${subject}". The customer is discussing: ${(emailText || '').slice(0, 120)}...`,
      intent: isPricing ? 'Pricing & Sales Inquiry' : (isUrgent ? 'Urgent Technical Support' : 'General Inquiry'),
      sentiment: isUrgent ? 'Urgent' : 'Neutral',
      actionItems: [
        'Review customer message and specific requirements',
        'Verify customer account details in Vio CRM',
        'Follow up with tailored answer or schedule a call'
      ],
      suggestedReply: `Thank you for reaching out regarding ${subject}. We have noted your request and are reviewing it immediately.`
    }
  }

  
  loadConversations() {
    try {
      if (fs.existsSync(CONVERSATIONS_FILE)) {
        const data = JSON.parse(fs.readFileSync(CONVERSATIONS_FILE, 'utf8'))
        if (Array.isArray(data)) return data
      }
    } catch (e) {
      console.warn('[EmailService] Error loading conversations:', e.message)
    }
    return []
  }

  saveConversationToSupabase(conv) {
    const db = getSupabaseAdmin()
    if (!db || !conv) return
    db.from('email_conversations')
      .upsert(
        {
          id: conv.id,
          contact_email: conv.contact?.email || '',
          contact_name: conv.contact?.name || null,
          subject: conv.subject || '(No Subject)',
          status: conv.status || 'open',
          unread: !!conv.unread,
          ai_auto_reply_disabled: !!conv.aiAutoReplyDisabled,
          assigned_agent: conv.assignedAgent || null,
          summary: conv.summary || null,
          messages: conv.messages || [],
          last_message_at: conv.lastMessageAt || new Date().toISOString(),
          created_at: conv.createdAt || new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .then(({ error }) => {
        if (error) console.warn('[EmailService] Supabase conv save error:', error.message)
      })
  }

  saveConversations() {
    try {
      fs.writeFileSync(CONVERSATIONS_FILE, JSON.stringify(this.conversations, null, 2), 'utf8')
    } catch (e) {
      console.warn('[EmailService] Error saving conversations:', e.message)
    }
    for (const conv of this.conversations.slice(0, 30)) {
      this.saveConversationToSupabase(conv)
    }
  }

  getConversations() {
    return [...this.conversations].sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0))
  }

  getConversation(id) {
    return this.conversations.find(c => c.id === id) || null
  }

  takeoverConversation(id, { paused, agentName }) {
    const conv = this.getConversation(id)
    if (!conv) throw new Error(`Conversation not found: ${id}`)

    conv.aiAutoReplyDisabled = !!paused
    if (paused) {
      conv.assignedAgent = agentName || 'Human Agent'
      conv.takenOverAt = new Date().toISOString()
      console.log(`[EmailService] Conversation ${id} TAKEN OVER by ${conv.assignedAgent}. AI auto-reply is PAUSED.`)
    } else {
      conv.assignedAgent = null
      conv.takenOverAt = null
      console.log(`[EmailService] Conversation ${id} HANDED BACK to AI.`)
    }

    this.saveConversations()
    return conv
  }

  async replyToConversation(id, { text, html, agentName }) {
    const conv = this.getConversation(id)
    if (!conv) throw new Error(`Conversation not found: ${id}`)

    if (!text && !html) throw new Error('Message text or html is required')

    const toEmail = conv.contact.email
    const subject = conv.subject.toLowerCase().startsWith('re:') ? conv.subject : `Re: ${conv.subject}`
    const sender = agentName || conv.assignedAgent || 'Support Agent'

    console.log(`[EmailService] Agent ${sender} replying to ${toEmail} in thread ${id}`)

    let sendResult = { messageId: 'simulated_' + Date.now() }
    try {
      sendResult = await this.sendEmail({
        to: toEmail,
        subject,
        text: text || '',
        html: html || `<p>${(text || '').replace(/\n/g, '<br/>')}</p>`
      })
    } catch (err) {
      console.warn('[EmailService] Provider dispatch warning (proceeding to log message):', err.message)
    }

    const newMsg = {
      id: 'msg_agent_' + Date.now(),
      sender_type: 'agent',
      from: `${sender} <${this.getConfig().smtpFrom}>`,
      to: toEmail,
      subject,
      body: text || '',
      html: html || null,
      sentAt: new Date().toISOString(),
      status: 'sent',
      providerResult: sendResult
    }

    conv.messages.push(newMsg)
    conv.lastMessageAt = newMsg.sentAt
    conv.unread = false
    conv.aiAutoReplyDisabled = true // Keep in agent control
    conv.assignedAgent = sender

    this.saveConversations()

    return {
      success: true,
      message: newMsg,
      conversation: conv
    }
  }

  async generateDraftReply(id, customPrompt = '') {
    const conv = this.getConversation(id)
    if (!conv) throw new Error(`Conversation not found: ${id}`)

    const lastCustomerMsg = [...conv.messages].reverse().find(m => m.sender_type === 'customer')
    const customerText = lastCustomerMsg ? lastCustomerMsg.body : (conv.messages[0]?.body || '')

    const draft = await this.generateAIReply({
      from: conv.contact.email,
      subject: conv.subject,
      body: customerText,
      config: this.getConfig()
    })

    return { draft }
  }

  async simulateInboundEmail({ from, name, subject, body }) {
    const fromAddr = from || 'customer@example.com'
    const fullFrom = name ? `${name} <${fromAddr}>` : fromAddr
    return await this.processIncomingEmail({
      from: fullFrom,
      to: 'support@vio.aivry.in',
      subject: subject || 'Test Inbound Inquiry',
      text: body || 'Hi, I am testing the email AI conversation system!',
      provider: 'simulation'
    })
  }

  deleteConversation(id) {
    const idx = this.conversations.findIndex(c => c.id === id)
    if (idx !== -1) {
      this.conversations.splice(idx, 1)
      this.saveConversations()
      const db = getSupabaseAdmin()
      if (db) db.from('email_conversations').delete().eq('id', id).then(() => {})
      return true
    }
    return false
  }

  clearAllConversations() {
    this.conversations = []
    this.history = []
    this.saveConversations()
    this.saveHistory()
    const db = getSupabaseAdmin()
    if (db) {
      db.from('email_conversations').delete().neq('id', '').then(() => {})
      db.from('email_history').delete().neq('id', '').then(() => {})
    }
    return true
  }

  decodeGmailBody(payload) {
    if (!payload) return { text: '', html: '' }
    let text = ''
    let html = ''
    const walk = (part) => {
      if (!part) return
      if (part.mimeType === 'text/plain' && part.body?.data && !text) {
        text = Buffer.from(part.body.data, 'base64url').toString('utf8')
      } else if (part.mimeType === 'text/html' && part.body?.data && !html) {
        html = Buffer.from(part.body.data, 'base64url').toString('utf8')
      }
      if (Array.isArray(part.parts)) part.parts.forEach(walk)
    }
    walk(payload)
    if (!text && html) {
      text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    }
    return { text, html }
  }

  async syncGmailInbox({ force = false } = {}) {
    await this.ensureHydrated()
    const config = this.getConfig()
    if (config.provider !== 'gmail' || !config.gmailClientId || !config.gmailRefreshToken) {
      return { synced: 0, skipped: 'not_gmail' }
    }
    const now = Date.now()
    if (!force && (this._gmailSyncing || now - this._lastGmailSyncAt < 15000)) {
      return { synced: 0, skipped: 'throttled' }
    }
    this._gmailSyncing = true
    this._lastGmailSyncAt = now

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: config.gmailClientId,
          client_secret: config.gmailClientSecret || '',
          refresh_token: config.gmailRefreshToken,
          grant_type: 'refresh_token',
        }),
      })
      const tokenData = await tokenRes.json()
      if (!tokenData.access_token) {
        return { synced: 0, error: 'token_refresh_failed' }
      }

      const headers = { Authorization: `Bearer ${tokenData.access_token}` }
      const user = config.gmailUser || 'me'

      // Get the connected account's email address so we don't ingest our own sent mails
      let selfEmail = ''
      try {
        const profRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/${user}/profile`, { headers })
        if (profRes.ok) {
          const prof = await profRes.json()
          selfEmail = (prof.emailAddress || '').toLowerCase()
        }
      } catch {}

      const listRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/${user}/messages?q=${encodeURIComponent('in:inbox newer_than:7d')}&maxResults=15`,
        { headers }
      )
      if (!listRes.ok) return { synced: 0, error: 'list_failed' }
      const listData = await listRes.json()
      const msgRefs = Array.isArray(listData.messages) ? listData.messages : []

      const knownIds = new Set()
      for (const h of this.history) {
        if (h.messageId) knownIds.add(h.messageId)
      }
      for (const c of this.conversations) {
        for (const m of c.messages || []) {
          if (m.providerMessageId) knownIds.add(m.providerMessageId)
        }
      }

      let synced = 0
      // Process oldest-first so thread order is chronological
      for (const ref of [...msgRefs].reverse()) {
        if (!ref.id || knownIds.has(ref.id)) continue
        const detailRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/${user}/messages/${ref.id}?format=full`,
          { headers }
        )
        if (!detailRes.ok) continue
        const detail = await detailRes.json()
        const hdrs = (detail.payload && Array.isArray(detail.payload.headers)) ? detail.payload.headers : []
        const getHdr = (n) => (hdrs.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value || '')
        const from = getHdr('From')
        const to = getHdr('To')
        const subject = getHdr('Subject') || '(No Subject)'
        const autoSubmitted = getHdr('Auto-Submitted').toLowerCase()
        const precedence = getHdr('Precedence').toLowerCase()
        const fromEmailMatch = from.match(/<([^>]+)>/)
        const cleanFrom = (fromEmailMatch ? fromEmailMatch[1] : from).trim().toLowerCase()

        if (!cleanFrom || (selfEmail && cleanFrom === selfEmail)) continue

        const isAutomatedSender =
          /^(no-?reply|noreply|mailer-daemon|postmaster|bounce|notifications?)@/i.test(cleanFrom) ||
          (autoSubmitted && autoSubmitted !== 'no') ||
          ['bulk', 'list', 'junk'].includes(precedence)

        const internalMs = Number(detail.internalDate || 0)
        const isUnread = Array.isArray(detail.labelIds) && detail.labelIds.includes('UNREAD')
        const isRecent = internalMs > 0 && Date.now() - internalMs <= 30 * 60 * 1000
        const skipAutoReply = isAutomatedSender || !isUnread || !isRecent

        const { text, html } = this.decodeGmailBody(detail.payload)
        await this.processIncomingEmail({
          from,
          to: to || selfEmail,
          subject,
          text,
          html,
          messageId: ref.id,
          provider: 'gmail',
          skipAutoReply,
        })
        knownIds.add(ref.id)
        synced++
      }

      return { synced }
    } catch (e) {
      console.warn('[EmailService] Gmail inbox sync error:', e.message)
      return { synced: 0, error: e.message }
    } finally {
      this._gmailSyncing = false
    }
  }


  /**
   * Main processor for incoming emails from webhooks or simulation
   * Fully integrates into Conversations thread and respects Agent Takeover!
   */
  async processIncomingEmail({ from, to, subject, text, html, messageId, provider = 'webhook', skipAutoReply = false }) {
    console.log(`\n========================================`)
    console.log(`[EmailService] Incoming Email from: ${from}`)
    console.log(`Subject: ${subject}`)
    console.log(`Source: ${provider}`)
    console.log(`========================================\n`)

    const config = this.getConfig()
    const emailBody = text || html || ''

    // Clean sender email and name
    const emailMatch = from.match(/<([^>]+)>/)
    const cleanEmail = (emailMatch ? emailMatch[1] : from).trim().toLowerCase()
    const senderName = from.includes('<') ? from.split('<')[0].replace(/"/g, '').trim() : from.split('@')[0]

    // 1. Find or create conversation thread
    let conv = this.conversations.find(c => c.contact && c.contact.email.toLowerCase() === cleanEmail)
    const isNewThread = !conv

    if (!conv) {
      conv = {
        id: 'conv_' + Date.now(),
        contact: {
          name: senderName || 'Customer',
          email: cleanEmail,
          avatar: (senderName || cleanEmail).slice(0, 2).toUpperCase()
        },
        subject: subject || '(No Subject)',
        channel: 'email',
        status: 'open',
        aiAutoReplyDisabled: false,
        assignedAgent: null,
        unread: true,
        createdAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
        messages: []
      }
      this.conversations.unshift(conv)
    }

    // 2. Append Customer Message
    const customerMsg = {
      id: 'msg_in_' + Date.now(),
      sender_type: 'customer',
      from,
      to: to || 'support@vio.aivry.in',
      subject: subject || conv.subject,
      body: emailBody,
      sentAt: new Date().toISOString(),
      status: 'received',
      providerMessageId: messageId
    }

    conv.messages.push(customerMsg)
    conv.lastMessageAt = customerMsg.sentAt
    conv.unread = true

    // 3. Generate Communication Summary
    let summaryData = null
    try {
      summaryData = await this.generateCommunicationSummary({
        emailText: emailBody,
        from,
        subject: subject || conv.subject,
        history: conv.messages.slice(-4)
      })
      conv.summary = summaryData
    } catch (e) {
      console.warn('[EmailService] Could not generate summary:', e.message)
    }

    // Also update history list
    const historyRecord = {
      id: customerMsg.id,
      from,
      to,
      subject,
      body: emailBody,
      receivedAt: customerMsg.sentAt,
      provider,
      messageId,
      summary: summaryData
    }
    this.history.unshift(historyRecord)
    if (this.history.length > 100) this.history.pop()
    this.saveHistory()

    // 4. CHECK TAKEOVER: If human agent has taken over, DO NOT AUTO-REPLY!
    if (conv.aiAutoReplyDisabled) {
      console.log(`[EmailService] AI Auto-Reply SKIPPED: Conversation "${conv.id}" is taken over by ${conv.assignedAgent || 'human agent'}.`)
      this.saveConversations()
      return {
        status: 'success',
        conversation: conv,
        autoReplySent: false,
        reason: 'taken_over_by_agent',
        summary: summaryData,
        message: 'Message delivered to thread. AI Auto-Reply skipped because conversation is taken over by an agent.'
      }
    }

    // 5. If AI Auto-Reply is enabled and NOT taken over (and not skipped for old/automated mail):
    let aiReplyText = null
    let autoReplyResult = null

    if (config.aiEnabled && !skipAutoReply) {
      console.log('[EmailService] AI Auto-Reply active: generating response...')
      aiReplyText = await this.generateAIReply({
        from: cleanEmail,
        subject: subject || conv.subject,
        body: emailBody,
        config
      })

      try {
        const replySubject = (subject || conv.subject).toLowerCase().startsWith('re:') ? (subject || conv.subject) : `Re: ${subject || conv.subject}`
        autoReplyResult = await this.sendEmail({
          to: cleanEmail,
          subject: replySubject,
          text: aiReplyText,
          html: `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #1e293b;">${aiReplyText.replace(/\n/g, '<br/>')}</div>`,
          inReplyTo: messageId
        })

        const aiMsg = {
          id: 'msg_ai_' + (Date.now() + 1),
          sender_type: 'ai',
          from: config.smtpFrom || 'Vio AI Assistant <support@vio.aivry.in>',
          to: cleanEmail,
          subject: replySubject,
          body: aiReplyText,
          sentAt: new Date().toISOString(),
          status: 'sent',
          providerResult: autoReplyResult
        }

        conv.messages.push(aiMsg)
        conv.lastMessageAt = aiMsg.sentAt
        historyRecord.aiReplySent = true
        historyRecord.aiReplyText = aiReplyText
        console.log('[EmailService] Auto-Reply successfully dispatched and saved to conversation!')
      } catch (err) {
        console.error('[EmailService] Failed to dispatch auto-reply:', err.message)
        autoReplyResult = { error: err.message }
      }
    }

    this.saveConversations()

    return {
      status: 'success',
      conversation: conv,
      autoReplySent: !!autoReplyResult && !autoReplyResult.error,
      aiReply: aiReplyText,
      summary: summaryData,
      autoReplyResult
    }
  }

}

module.exports = new EmailService()
