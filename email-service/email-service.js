const nodemailer = require('nodemailer')
const fs = require('fs')
const path = require('path')

const DATA_DIR = path.join(__dirname, '..', 'data')
const CONFIG_FILE = path.join(DATA_DIR, 'email-config.json')
const BROADCASTS_FILE = path.join(DATA_DIR, 'email-broadcasts.json')
const HISTORY_FILE = path.join(DATA_DIR, 'email-history.json')
const CONVERSATIONS_FILE = path.join(DATA_DIR, 'email-conversations.json')

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  try { fs.mkdirSync(DATA_DIR, { recursive: true }) } catch (e) {}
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
  }

  loadCustomConfig() {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) || {}
      }
    } catch (e) {
      console.warn('[EmailService] Error loading email-config.json:', e.message)
    }
    return {}
  }

  saveCustomConfig(newConfig) {
    try {
      const existing = this.loadCustomConfig()
      const merged = { ...existing, ...newConfig, updatedAt: new Date().toISOString() }
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf8')
      console.log('[EmailService] Custom email config saved successfully.')
      return merged
    } catch (e) {
      console.error('[EmailService] Error saving email-config.json:', e.message)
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

    // Build RFC 2822 email message
    const messageLines = [
      `To: ${to}`,
      `Subject: =?utf-8?B?${Buffer.from(subject).toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      'Content-Transfer-Encoding: base64'
    ]
    if (replyTo) messageLines.push(`Reply-To: ${replyTo}`)
    if (inReplyTo) messageLines.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`)
    messageLines.push('', Buffer.from(html || text || '').toString('base64'))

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
  async sendBulkPersonalizedEmail({ campaignName, subject, bodyTemplate, recipients = [], from = null }) {
    if (!recipients || recipients.length === 0) {
      throw new Error('No recipients provided for broadcast.')
    }
    if (!subject || !bodyTemplate) {
      throw new Error('Subject and bodyTemplate are required.')
    }

    const campaignId = 'email_camp_' + Date.now()
    const broadcastRecord = {
      id: campaignId,
      name: campaignName || 'Email Broadcast ' + new Date().toLocaleDateString(),
      subject,
      bodyTemplate,
      totalCount: recipients.length,
      sentCount: 0,
      failedCount: 0,
      status: 'sending',
      createdAt: new Date().toISOString(),
      recipients: [],
      errors: []
    }

    const config = this.getConfig()

    // Execute sending
    for (let i = 0; i < recipients.length; i++) {
      const r = recipients[i]
      const toEmail = r.email ? r.email.trim() : ''
      if (!toEmail) {
        broadcastRecord.failedCount++
        broadcastRecord.errors.push({ email: 'empty', error: 'No email address provided' })
        continue
      }

      const fullName = r.name || r.full_name || 'Customer'
      const firstName = fullName.split(' ')[0] || fullName
      const company = r.company || ''
      const phone = r.phone || ''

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
        await this.sendEmail({
          to: toEmail,
          subject: personalizedSubject,
          text: personalizedBody,
          html: `<div style="font-family: Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #1e293b;">${personalizedBody.replace(/\n/g, '<br/>')}</div>`,
          replyTo: from || config.smtpFrom
        })

        broadcastRecord.sentCount++
        broadcastRecord.recipients.push({ email: toEmail, name: fullName, status: 'sent', sentAt: new Date().toISOString() })
      } catch (err) {
        console.error(`[EmailBroadcast] Failed to send to ${toEmail}:`, err.message)
        broadcastRecord.failedCount++
        broadcastRecord.errors.push({ email: toEmail, error: err.message })
        broadcastRecord.recipients.push({ email: toEmail, name: fullName, status: 'failed', error: err.message })
      }
    }

    broadcastRecord.status = broadcastRecord.failedCount === 0 ? 'completed' : (broadcastRecord.sentCount > 0 ? 'partial' : 'failed')
    broadcastRecord.completedAt = new Date().toISOString()

    // Save to broadcasts log
    this.saveBroadcastRecord(broadcastRecord)

    return broadcastRecord
  }

  saveBroadcastRecord(record) {
    try {
      let broadcasts = []
      if (fs.existsSync(BROADCASTS_FILE)) {
        broadcasts = JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8')) || []
      }
      broadcasts.unshift(record)
      if (broadcasts.length > 50) broadcasts.pop()
      fs.writeFileSync(BROADCASTS_FILE, JSON.stringify(broadcasts, null, 2), 'utf8')
    } catch (e) {
      console.warn('[EmailService] Error saving broadcast record:', e.message)
    }
  }

  getBroadcasts() {
    try {
      if (fs.existsSync(BROADCASTS_FILE)) {
        return JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8')) || []
      }
    } catch (e) {}
    return []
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
        if (Array.isArray(data) && data.length > 0) return data
      }
    } catch (e) {
      console.warn('[EmailService] Error loading conversations:', e.message)
    }

    const defaultSeed = [
      {
        id: 'conv_sarah_jenkins',
        contact: {
          name: 'Sarah Jenkins',
          email: 'sarah.jenkins@acmecorp.com',
          company: 'Acme Corporation',
          avatar: 'SJ'
        },
        subject: 'Inquiry about Vio Enterprise Pricing & Integrations',
        channel: 'email',
        status: 'open',
        aiAutoReplyDisabled: false,
        assignedAgent: null,
        unread: false,
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
        lastMessageAt: new Date(Date.now() - 3600000 * 1.8).toISOString(),
        summary: {
          summary: 'Sarah is inquiring about enterprise pricing tiers, WhatsApp API message limits, and CRM webhook integrations for Acme Corp.',
          intent: 'Pricing & Enterprise Sales',
          sentiment: 'High Intent / Positive',
          actionItems: [
            'Send custom enterprise quote for 50+ seats',
            'Provide WhatsApp Cloud API integration documentation',
            'Offer scheduled product demo call with sales engineer'
          ],
          suggestedReply: 'Thank you for reaching out, Sarah! Our enterprise tier starts at $499/mo for up to 50 seats with full webhook automation.'
        },
        messages: [
          {
            id: 'msg_sj_1',
            sender_type: 'customer',
            from: 'Sarah Jenkins <sarah.jenkins@acmecorp.com>',
            to: 'support@vio.aivry.in',
            subject: 'Inquiry about Vio Enterprise Pricing & Integrations',
            body: 'Hello Vio Team,\n\nWe are looking to migrate our customer communications to Vio CRM. Could you share your enterprise pricing plans for a team of 45 agents, and confirm if your WhatsApp and Email multi-channel broadcasts support custom webhooks?\n\nLooking forward to hearing from you,\nSarah Jenkins\nDirector of Operations, Acme Corp',
            sentAt: new Date(Date.now() - 3600000 * 2).toISOString(),
            status: 'received'
          },
          {
            id: 'msg_sj_2',
            sender_type: 'ai',
            from: 'Vio AI Assistant <support@vio.aivry.in>',
            to: 'sarah.jenkins@acmecorp.com',
            subject: 'Re: Inquiry about Vio Enterprise Pricing & Integrations',
            body: 'Hi Sarah,\n\nThank you for reaching out to Vio CRM! We would love to support Acme Corp\'s multi-channel communications.\n\nOur Enterprise tier supports unlimited agent seats, high-throughput WhatsApp Cloud API messaging, and native transactional email with full webhook delivery.\n\nCould you let us know your estimated monthly message volume so we can prepare a tailored proposal for your team?\n\nWarm regards,\nVio AI Support Assistant',
            sentAt: new Date(Date.now() - 3600000 * 1.8).toISOString(),
            status: 'sent'
          }
        ]
      },
      {
        id: 'conv_michael_chang',
        contact: {
          name: 'Michael Chang',
          email: 'm.chang@techflow.io',
          company: 'TechFlow Systems',
          avatar: 'MC'
        },
        subject: 'Urgent: Webhook delivery failure on endpoint',
        channel: 'email',
        status: 'open',
        aiAutoReplyDisabled: true,
        assignedAgent: 'Support Lead',
        takenOverAt: new Date(Date.now() - 1800000).toISOString(),
        unread: false,
        createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
        lastMessageAt: new Date(Date.now() - 1200000).toISOString(),
        summary: {
          summary: 'Michael reported webhook 500 errors on their production endpoint. A human agent took over to debug server payloads.',
          intent: 'Technical Support & Incident',
          sentiment: 'Urgent',
          actionItems: [
            'Inspect webhook payload logs for techflow.io endpoint',
            'Verify SSL handshake and timeout configuration',
            'Send curl reproduction command'
          ],
          suggestedReply: 'We have updated your webhook timeout to 15s and verified retry delivery.'
        },
        messages: [
          {
            id: 'msg_mc_1',
            sender_type: 'customer',
            from: 'Michael Chang <m.chang@techflow.io>',
            to: 'support@vio.aivry.in',
            subject: 'Urgent: Webhook delivery failure on endpoint',
            body: 'Hi support,\n\nOur server started receiving 500 responses on our incoming webhook endpoint about 30 minutes ago. Can someone please look into this right away?',
            sentAt: new Date(Date.now() - 3600000 * 5).toISOString(),
            status: 'received'
          },
          {
            id: 'msg_mc_2',
            sender_type: 'agent',
            from: 'Support Lead <support@vio.aivry.in>',
            to: 'm.chang@techflow.io',
            subject: 'Re: Urgent: Webhook delivery failure on endpoint',
            body: 'Hi Michael,\n\nI have taken over this ticket directly. I inspected the delivery logs and found that the endpoint was returning a 301 redirect before erroring. We updated the destination URL without trailing slash and confirmed successful delivery on the last 4 retries.\n\nPlease check your server logs and let me know if everything is running smoothly.',
            sentAt: new Date(Date.now() - 1200000).toISOString(),
            status: 'sent'
          }
        ]
      },
      {
        id: 'conv_elena_rostova',
        contact: {
          name: 'Elena Rostova',
          email: 'elena@designhub.co',
          company: 'DesignHub Studio',
          avatar: 'ER'
        },
        subject: 'Scheduling a product demo for next Tuesday',
        channel: 'email',
        status: 'open',
        aiAutoReplyDisabled: false,
        assignedAgent: null,
        unread: true,
        createdAt: new Date(Date.now() - 3600000 * 1).toISOString(),
        lastMessageAt: new Date(Date.now() - 3600000 * 0.9).toISOString(),
        summary: {
          summary: 'Elena requested a 30-minute demonstration of Vio CRM for her design agency.',
          intent: 'Product Demo Scheduling',
          sentiment: 'Enthusiastic',
          actionItems: [
            'Send calendar booking link for Tuesday 2 PM',
            'Prepare demo highlights: templates, AI auto-replies, and broadcasts'
          ],
          suggestedReply: 'We would love to show you around! How about Tuesday at 2:00 PM EST?'
        },
        messages: [
          {
            id: 'msg_er_1',
            sender_type: 'customer',
            from: 'Elena Rostova <elena@designhub.co>',
            to: 'support@vio.aivry.in',
            subject: 'Scheduling a product demo for next Tuesday',
            body: 'Good morning,\n\nOur team is interested in testing Vio CRM for both client newsletters and automated support replies. Is someone available next Tuesday afternoon for a quick 30-minute demo?\n\nThank you,\nElena',
            sentAt: new Date(Date.now() - 3600000 * 1).toISOString(),
            status: 'received'
          },
          {
            id: 'msg_er_2',
            sender_type: 'ai',
            from: 'Vio AI Assistant <support@vio.aivry.in>',
            to: 'elena@designhub.co',
            subject: 'Re: Scheduling a product demo for next Tuesday',
            body: 'Hello Elena,\n\nWe would be thrilled to show you and the DesignHub team around Vio CRM!\n\nTuesday afternoon works great for us. Would 2:00 PM or 3:30 PM EST work better for your schedule? Alternatively, feel free to pick any slot that fits your team.\n\nBest regards,\nVio AI Assistant',
            sentAt: new Date(Date.now() - 3600000 * 0.9).toISOString(),
            status: 'sent'
          }
        ]
      }
    ]

    try {
      fs.writeFileSync(CONVERSATIONS_FILE, JSON.stringify(defaultSeed, null, 2), 'utf8')
    } catch (e) {}

    return defaultSeed
  }

  saveConversations() {
    try {
      fs.writeFileSync(CONVERSATIONS_FILE, JSON.stringify(this.conversations, null, 2), 'utf8')
    } catch (e) {
      console.warn('[EmailService] Error saving conversations:', e.message)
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
      return true
    }
    return false
  }


  /**
   * Main processor for incoming emails from webhooks or simulation
   * Fully integrates into Conversations thread and respects Agent Takeover!
   */
  async processIncomingEmail({ from, to, subject, text, html, messageId, provider = 'webhook' }) {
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

    // 5. If AI Auto-Reply is enabled and NOT taken over:
    let aiReplyText = null
    let autoReplyResult = null

    if (config.aiEnabled) {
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
          html: `<p>${aiReplyText.replace(/\n/g, '<br/>')}</p>`,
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
