const nodemailer = require('nodemailer')
const fs = require('fs')
const path = require('path')

const DATA_DIR = path.join(__dirname, '..', 'data')
const CONFIG_FILE = path.join(DATA_DIR, 'email-config.json')
const BROADCASTS_FILE = path.join(DATA_DIR, 'email-broadcasts.json')
const HISTORY_FILE = path.join(DATA_DIR, 'email-history.json')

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
      geminiKey: custom.geminiKey || process.env.GEMINI_API_KEY || ''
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
      hasGeminiKey: !!config.geminiKey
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

  /**
   * Main processor for incoming emails from webhooks
   */
  async processIncomingEmail({ from, to, subject, text, html, messageId, provider = 'webhook' }) {
    console.log(`\n========================================`)
    console.log(`[EmailService] Incoming Email from: ${from}`)
    console.log(`Subject: ${subject}`)
    console.log(`Source: ${provider}`)
    console.log(`========================================\n`)

    const config = this.getConfig()
    const emailRecord = {
      id: 'email_' + Date.now(),
      from,
      to,
      subject,
      body: text || html || '',
      receivedAt: new Date().toISOString(),
      provider,
      messageId
    }

    // Generate Communication Summary
    let summaryData = null
    try {
      summaryData = await this.generateCommunicationSummary({
        emailText: emailRecord.body,
        from,
        subject,
        history: this.history.filter(h => h.from === from).slice(0, 3)
      })
      emailRecord.summary = summaryData
    } catch (e) {
      console.warn('[EmailService] Could not generate summary:', e.message)
    }

    this.history.unshift(emailRecord)
    if (this.history.length > 100) this.history.pop()
    this.saveHistory()

    let aiReplyText = null
    let autoReplyResult = null

    if (config.aiEnabled) {
      console.log('[EmailService] Triggering AI Auto-Reply generator...')
      aiReplyText = await this.generateAIReply({
        from,
        subject,
        body: text || html || '',
        config
      })

      try {
        const replySubject = subject.toLowerCase().startsWith('re:') ? subject : `Re: ${subject}`
        autoReplyResult = await this.sendEmail({
          to: from,
          subject: replySubject,
          text: aiReplyText,
          html: `<p>${aiReplyText.replace(/\n/g, '<br/>')}</p>`,
          inReplyTo: messageId
        })
        emailRecord.aiReplySent = true
        emailRecord.aiReplyText = aiReplyText
        console.log('[EmailService] Auto-Reply successfully dispatched!')
      } catch (err) {
        console.error('[EmailService] Failed to dispatch auto-reply:', err.message)
        autoReplyResult = { error: err.message }
      }
    }

    return {
      status: 'success',
      emailId: emailRecord.id,
      autoReplySent: !!autoReplyResult && !autoReplyResult.error,
      aiReply: aiReplyText,
      summary: summaryData,
      autoReplyResult
    }
  }
}

module.exports = new EmailService()
