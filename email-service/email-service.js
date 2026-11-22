const nodemailer = require('nodemailer')

/**
 * Vio CRM - Multi-Provider Email Service
 * Supports:
 * - Resend API
 * - SendGrid API
 * - Postmark API
 * - Custom SMTP (Hostinger, cPanel, Gmail App Password, Outlook, etc.)
 * - Gmail API (OAuth2)
 * Includes AI Auto-Reply engine for incoming emails.
 */

class EmailService {
  constructor() {
    this.history = []
  }

  getConfig() {
    return {
      provider: (process.env.EMAIL_PROVIDER || 'smtp').toLowerCase(),
      // SMTP
      smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
      smtpPort: parseInt(process.env.SMTP_PORT, 10) || 465,
      smtpSecure: process.env.SMTP_SECURE === 'true' || parseInt(process.env.SMTP_PORT, 10) === 465,
      smtpUser: process.env.SMTP_USER || '',
      smtpPass: process.env.SMTP_PASS || '',
      smtpFrom: process.env.SMTP_FROM || process.env.SMTP_USER || 'Vio CRM <noreply@example.com>',
      // Resend
      resendApiKey: process.env.RESEND_API_KEY || '',
      resendFrom: process.env.RESEND_FROM || 'Vio CRM <onboarding@resend.dev>',
      // SendGrid
      sendgridApiKey: process.env.SENDGRID_API_KEY || '',
      sendgridFrom: process.env.SENDGRID_FROM || 'Vio CRM <support@example.com>',
      // Postmark
      postmarkToken: process.env.POSTMARK_SERVER_TOKEN || '',
      postmarkFrom: process.env.POSTMARK_FROM || 'support@example.com',
      // Gmail API
      gmailClientId: process.env.GMAIL_CLIENT_ID || '',
      gmailClientSecret: process.env.GMAIL_CLIENT_SECRET || '',
      gmailRefreshToken: process.env.GMAIL_REFRESH_TOKEN || '',
      gmailUser: process.env.GMAIL_USER || 'me',
      // AI Auto-Reply
      aiEnabled: process.env.EMAIL_AI_AUTOREPLY_ENABLED !== 'false',
      aiProvider: (process.env.EMAIL_AI_PROVIDER || 'openai').toLowerCase(),
      aiModel: process.env.EMAIL_AI_MODEL || 'gpt-4o-mini',
      aiSystemPrompt: process.env.EMAIL_AI_SYSTEM_PROMPT || 
        'You are a professional, helpful customer support representative for Vio CRM. Answer the customer email warmly, concisely, and accurately.',
      openaiKey: process.env.OPENAI_API_KEY || '',
      anthropicKey: process.env.ANTHROPIC_API_KEY || '',
      geminiKey: process.env.GEMINI_API_KEY || ''
    }
  }

  /**
   * Send an outgoing email using the configured provider
   */
  async sendEmail({ to, subject, text, html, replyTo, inReplyTo, headers = {} }) {
    const config = this.getConfig()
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
    if (!config.smtpUser || !config.smtpPass) {
      console.warn('[EmailService:SMTP] Warning: SMTP_USER or SMTP_PASS is missing in .env.local')
    }

    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      auth: config.smtpUser ? {
        user: config.smtpUser,
        pass: config.smtpPass
      } : undefined
    })

    const mailOptions = {
      from: config.smtpFrom,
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
      throw new Error('RESEND_API_KEY is not configured in .env.local')
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: config.resendFrom,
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
      throw new Error('SENDGRID_API_KEY is not configured in .env.local')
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
        from: { email: config.sendgridFrom.replace(/^.*<([^>]+)>.*$/, '$1') },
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
      throw new Error('POSTMARK_SERVER_TOKEN is not configured in .env.local')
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
      throw new Error('GMAIL_CLIENT_ID and GMAIL_REFRESH_TOKEN are required in .env.local for Gmail API')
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

    const sendRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/${config.gmailUser}/messages/send`, {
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
   * Generate AI response using OpenAI, Anthropic, or Gemini
   */
  async generateAIReply({ from, subject, body, config }) {
    const prompt = `You received an email from "${from}" with Subject: "${subject}".
Email Body:
${body}

Please draft a helpful, professional, and friendly response. Provide ONLY the final email body text.`

    // 1. Try Gemini if configured or API key present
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

    // 2. Try OpenAI if configured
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

    // Default intelligent template fallback if no AI API key is configured
    return `Hello,\n\nThank you for reaching out to Vio! We have received your inquiry regarding "${subject}".\n\nOur team is reviewing your message and will follow up with you shortly.\n\nBest regards,\nVio Support Team`
  }

  /**
   * Main processor for incoming emails from webhooks
   */
  async processIncomingEmail({ from, to, subject, text, html, messageId, provider = 'webhook' }) {
    console.log(`\n========================================`)
    console.log(`[EmailService] Incoming Email from: ${from}`)
    console.log(`Subject: ${subject}`)
    console.log(`Source: ${provider}`)
    console.log(`Body preview: ${(text || html || '').substring(0, 150)}...`)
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
    this.history.unshift(emailRecord)
    if (this.history.length > 50) this.history.pop()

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

      console.log(`[EmailService] Generated AI Reply:\n${aiReplyText}\n`)

      try {
        const replySubject = subject.toLowerCase().startsWith('re:') ? subject : `Re: ${subject}`
        autoReplyResult = await this.sendEmail({
          to: from,
          subject: replySubject,
          text: aiReplyText,
          html: `<p>${aiReplyText.replace(/\n/g, '<br/>')}</p>`,
          inReplyTo: messageId
        })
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
      autoReplyResult
    }
  }
}

module.exports = new EmailService()
