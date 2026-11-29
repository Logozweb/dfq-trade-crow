const nodemailer = require('nodemailer');

function htmlToPlainText(html = '') {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildOtpEmailText(name, code, purpose = 'registration') {
  const isReset = purpose === 'password_reset';
  const heading = isReset ? 'Reset Your Trade Escrow Password' : 'Verify Your Email Address';
  const actionDesc = isReset
    ? 'We received a request to reset your DFQ Trade Escrow password. Use the verification code below to authorize this change:'
    : 'Welcome to DFQ Trade Escrow! To activate your peer-to-peer trading account and safeguard our community against impersonation, please verify your email with the one-time code below:';

  return `DFQ TRADE ESCROW
${heading}

Hello ${name || 'Trader'},

${actionDesc}

=======================================
ONE-TIME SECURITY CODE: ${code}
=======================================

This code expires in 15 minutes. If you did not initiate this request, please disregard this email or report suspicious activity to our security desk.

--
DFQ Trade Escrow • Peer-to-Peer Barter, Digital Pawn & Escrow Marketplace
Lagos & Abuja, Nigeria • Verified P2P Trading Hub
`;
}

function buildOtpEmailHtml(name, code, purpose = 'registration') {
  const isReset = purpose === 'password_reset';
  const heading = isReset ? 'Reset Your Trade Escrow Password' : 'Verify Your Email Address';
  const subtitle = isReset ? 'Account Password Reset Code' : 'Trader Identity & Email Verification';

  return `
    <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px;">
      <div style="background: linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%); color: #ffffff; padding: 24px; text-align: center; border-radius: 12px; box-shadow: 0 4px 12px rgba(14, 165, 233, 0.25);">
        <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; color: #e0f2fe; margin-bottom: 4px;">DFQ TRADE ESCROW</div>
        <h2 style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff;">${heading}</h2>
        <p style="margin: 6px 0 0; font-size: 12px; color: #bae6fd;">${subtitle}</p>
      </div>

      <div style="background-color: #ffffff; border-radius: 12px; margin-top: 16px; border: 1px solid #e2e8f0; padding: 24px;">
        <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">
          Hello <strong>${name || 'Trader'}</strong>,
        </p>
        <p style="margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.6;">
          ${isReset
            ? 'We received a request to reset your DFQ Trade Escrow password. Use the verification code below to authorize this change:'
            : 'Welcome to DFQ Trade Escrow! To activate your peer-to-peer trading account and safeguard our community against impersonation, please verify your email with the one-time code below:'}
        </p>

        <div style="background: #f0f9ff; border: 2px dashed #0ea5e9; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
          <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 1.5px; color: #0284c7; margin-bottom: 6px;">One-Time Security Code</div>
          <span style="font-size: 34px; font-weight: 800; font-family: 'Courier New', Courier, monospace; letter-spacing: 8px; color: #0369a1;">
            ${code}
          </span>
        </div>

        <p style="margin: 12px 0 0; font-size: 12px; color: #64748b; line-height: 1.5;">
          This code expires in <strong>15 minutes</strong>. If you did not initiate this request, please disregard this email or report suspicious activity to our security desk.
        </p>
      </div>

      <div style="text-align: center; margin-top: 20px; font-size: 11px; color: #94a3b8; line-height: 1.5;">
        DFQ Trade Escrow • Peer-to-Peer Barter, Digital Pawn & Escrow Marketplace<br/>
        Lagos & Abuja, Nigeria • Verified P2P Trading Hub
      </div>
    </div>
  `;
}

function buildStatusNotificationText(name, title, message, actionText, actionUrl) {
  const cleanMessage = htmlToPlainText(message);
  return `DFQ TRADE ESCROW NOTIFICATION
${title}

Hello ${name || 'Trader'},

${cleanMessage}
${actionText && actionUrl ? `\nAction: ${actionText} -> ${actionUrl}\n` : ''}

--
DFQ Trade Escrow • Verified Escrow & Barter Network
`;
}

function buildStatusNotificationHtml(name, title, message, actionText, actionUrl) {
  return `
    <div style="font-family: 'Inter', -apple-system, BlinkMacSystemFont, Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px;">
      <div style="background: linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%); color: #ffffff; padding: 20px; text-align: center; border-radius: 12px;">
        <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; color: #e0f2fe;">DFQ TRADE ESCROW NOTIFICATION</div>
        <h2 style="margin: 4px 0 0; font-size: 18px; font-weight: 700; color: #ffffff;">${title}</h2>
      </div>

      <div style="background-color: #ffffff; border-radius: 12px; margin-top: 16px; border: 1px solid #e2e8f0; padding: 24px;">
        <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">Hello <strong>${name || 'Trader'}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.6;">${message}</p>
        ${actionText && actionUrl ? `
          <div style="text-align: center; margin: 24px 0;">
            <a href="${actionUrl}" style="background-color: #0284c7; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; font-size: 13px; display: inline-block;">${actionText}</a>
          </div>
        ` : ''}
      </div>

      <div style="text-align: center; margin-top: 20px; font-size: 11px; color: #94a3b8;">
        DFQ Trade Escrow • Verified Escrow & Barter Network
      </div>
    </div>
  `;
}

const db = require('./db');

async function dispatchEmail({ to, recipientName = 'Trader', otpCode = '', subject, html, text, purpose = 'registration' }) {
  const cleanTo = (to || '').trim().toLowerCase();
  if (!cleanTo || !cleanTo.includes('@')) {
    return { success: false, error: 'Recipient email address is invalid.' };
  }

  // Load configured settings from database
  let settings;
  try {
    settings = db.getEmailSettingsFromDb();
  } catch (_) {
    settings = { provider: 'smtp', smtp: {} };
  }

  const senderName = settings.senderName || 'DFQ Trade Escrow';
  const senderEmail = settings.senderEmail || (settings.smtp && settings.smtp.user) || 'admin@dfqtradescrow.com';
  const mailSubject = subject || (otpCode ? `${settings.subjectLine || 'DFQ Trade Escrow - Your Verification Code'}: ${otpCode}` : 'DFQ Trade Escrow Notification');
  const mailHtml = html || buildOtpEmailHtml(recipientName, otpCode, purpose);
  const mailText = text || (html ? htmlToPlainText(html) : buildOtpEmailText(recipientName, otpCode, purpose));

  // Determine sender domain & address for strict alignment
  const smtpHost = (settings.smtp && settings.smtp.host) || process.env.SMTP_HOST;
  const smtpPort = (settings.smtp && settings.smtp.port) || process.env.SMTP_PORT || 587;
  const smtpUser = (settings.smtp && settings.smtp.user) || process.env.SMTP_USER;
  const smtpPass = (settings.smtp && settings.smtp.pass) || process.env.SMTP_PASS;
  const smtpSecure = (settings.smtp && typeof settings.smtp.secure === 'boolean') ? settings.smtp.secure : Number(smtpPort) === 465;
  const rejectUnauthorized = (settings.smtp && typeof settings.smtp.rejectUnauthorized === 'boolean') ? settings.smtp.rejectUnauthorized : false;

  const fromAddress = (settings.provider === 'smtp' && smtpUser && smtpUser.includes('@'))
    ? smtpUser
    : (senderEmail || 'admin@dfqtradescrow.com');
  const senderDomain = fromAddress.includes('@') ? fromAddress.split('@')[1] : 'dfqtradescrow.com';
  const customMessageId = `<dfq-${Date.now()}.${Math.random().toString(36).slice(2, 10)}@${senderDomain}>`;

  // Standard transactional anti-spam headers
  const deliverabilityHeaders = {
    'X-Auto-Response-Suppress': 'All',
    'Auto-Submitted': 'auto-generated',
    'X-Report-Abuse-To': `abuse@${senderDomain}`,
    'X-Priority': '3',
    'Importance': 'Normal'
  };

  // 1. SMTP Provider
  if (settings.provider === 'smtp') {
    if (!smtpHost || !smtpUser || !smtpPass) {
      if (process.env.NODE_ENV === 'test') {
        return {
          success: true,
          provider: 'dev_mock',
          delivered: true,
          devOtpCode: otpCode,
          message: `Verification code generated for ${cleanTo}`
        };
      }
      return {
        success: false,
        delivered: false,
        provider: 'smtp',
        error: 'SMTP credentials missing. Please configure your SMTP Host, Username, and Password in the Admin Panel.'
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number(smtpPort),
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass
        },
        tls: {
          rejectUnauthorized: false,
          checkServerIdentity: () => undefined
        },
        connectionTimeout: 10000,
        greetingTimeout: 8000
      });

      const info = await transporter.sendMail({
        from: `"${senderName}" <${fromAddress}>`,
        replyTo: `"${senderName}" <${fromAddress}>`,
        to: cleanTo,
        subject: mailSubject,
        text: mailText,
        html: mailHtml,
        messageId: customMessageId,
        headers: deliverabilityHeaders
      });

      db.saveEmailOutboxLog({
        recipientEmail: cleanTo,
        recipientName,
        otpCode,
        subject: mailSubject,
        status: 'delivered',
        provider: 'smtp',
        details: `MessageId: ${info.messageId || customMessageId}`
      });

      return {
        success: true,
        provider: 'smtp',
        delivered: true,
        message: `Verification email dispatched to ${cleanTo}`
      };
    } catch (err) {
      console.error('[EmailDispatcher] SMTP dispatch error:', err.message);
      db.saveEmailOutboxLog({
        recipientEmail: cleanTo,
        recipientName,
        otpCode,
        subject: mailSubject,
        status: 'failed',
        provider: 'smtp',
        details: err.message
      });

      if (process.env.NODE_ENV === 'test') {
        return {
          success: true,
          provider: 'dev_mock',
          delivered: true,
          devOtpCode: otpCode,
          message: `Verification code generated for ${cleanTo} (test fallback)`
        };
      }

      return {
        success: false,
        delivered: false,
        provider: 'smtp',
        error: `SMTP dispatch error: ${err.message}`
      };
    }
  }

  // 2. Resend API Provider
  if (settings.provider === 'resend') {
    if (!settings.resendApiKey) {
      return {
        success: false,
        delivered: false,
        provider: 'resend',
        error: 'Resend API key is missing. Please configure it in the Admin Panel.'
      };
    }

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${settings.resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: `${senderName} <${senderEmail}>`,
          reply_to: senderEmail,
          to: [cleanTo],
          subject: mailSubject,
          text: mailText,
          html: mailHtml,
          headers: deliverabilityHeaders
        })
      });
      const data = await res.json();
      if (res.ok) {
        db.saveEmailOutboxLog({
          recipientEmail: cleanTo,
          recipientName,
          otpCode,
          subject: mailSubject,
          status: 'delivered',
          provider: 'resend',
          details: `Resend ID: ${data.id}`
        });
        return {
          success: true,
          provider: 'resend',
          delivered: true,
          message: `Verification email delivered via Resend to ${cleanTo}`
        };
      } else {
        const errorMsg = data.message || 'Resend API rejected the request';
        db.saveEmailOutboxLog({
          recipientEmail: cleanTo,
          recipientName,
          otpCode,
          subject: mailSubject,
          status: 'failed',
          provider: 'resend',
          details: JSON.stringify(data)
        });
        return {
          success: false,
          delivered: false,
          provider: 'resend',
          error: `Resend error: ${errorMsg}`
        };
      }
    } catch (rErr) {
      console.error('[EmailDispatcher] Resend error:', rErr.message);
      return {
        success: false,
        delivered: false,
        provider: 'resend',
        error: `Resend connection error: ${rErr.message}`
      };
    }
  }

  // 3. Explicit Test / Mock Mode (Only if explicitly enabled or in test environment)
  if (settings.provider === 'dev_mock' || process.env.NODE_ENV === 'test') {
    console.log(`[EmailDispatcher DEV] To: ${cleanTo} | Subject: ${mailSubject} | OTP Code: ${otpCode}`);
    db.saveEmailOutboxLog({
      recipientEmail: cleanTo,
      recipientName,
      otpCode,
      subject: mailSubject,
      status: 'simulated',
      provider: 'dev_mock',
      details: 'Simulated dispatch (test mode)'
    });

    return {
      success: true,
      provider: 'dev_mock',
      delivered: true,
      devOtpCode: otpCode,
      message: `Verification code generated for ${cleanTo}`
    };
  }

  return {
    success: false,
    delivered: false,
    error: 'No active email dispatcher configured. Please configure SMTP or Resend in the Admin Panel.'
  };
}

async function sendTestEmail({ to, smtpConfig, senderName, senderEmail }) {
  const cleanTo = (to || '').trim().toLowerCase();
  if (!cleanTo || !cleanTo.includes('@')) {
    return { success: false, error: 'Target test email address is invalid.' };
  }

  const host = smtpConfig.host;
  const port = Number(smtpConfig.port || 587);
  const secure = smtpConfig.secure === true || port === 465;
  const user = smtpConfig.user;
  const pass = smtpConfig.pass;

  if (!host || !user || !pass) {
    return { success: false, error: 'SMTP Host, Username, and Password are required for verification test.' };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false,
        checkServerIdentity: () => undefined
      },
      connectionTimeout: 10000,
      greetingTimeout: 8000
    });

    // Verify SMTP handshake
    await transporter.verify();

    const fromName = senderName || 'DFQ Trade Escrow';
    const fromAddress = user.includes('@') ? user : (senderEmail || 'admin@dfqtradescrow.com');
    const senderDomain = fromAddress.includes('@') ? fromAddress.split('@')[1] : 'dfqtradescrow.com';
    const testCode = Math.floor(100000 + Math.random() * 900000).toString();
    const testHtml = buildOtpEmailHtml('Administrator', testCode, 'test');
    const testText = buildOtpEmailText('Administrator', testCode, 'test');
    const testMessageId = `<dfq-test-${Date.now()}.${Math.random().toString(36).slice(2, 10)}@${senderDomain}>`;

    const info = await transporter.sendMail({
      from: `"${fromName}" <${fromAddress}>`,
      replyTo: `"${fromName}" <${fromAddress}>`,
      to: cleanTo,
      subject: `DFQ Trade Escrow - Dispatcher Test Email [${testCode}]`,
      text: testText,
      html: testHtml,
      messageId: testMessageId,
      headers: {
        'X-Auto-Response-Suppress': 'All',
        'Auto-Submitted': 'auto-generated',
        'X-Report-Abuse-To': `abuse@${senderDomain}`
      }
    });

    db.saveEmailOutboxLog({
      recipientEmail: cleanTo,
      recipientName: 'Administrator',
      otpCode: testCode,
      subject: 'Dispatcher Test Email',
      status: 'delivered',
      provider: 'smtp',
      details: `Test verified. MessageId: ${info.messageId || testMessageId}`
    });

    return {
      success: true,
      message: `Test email sent successfully to ${cleanTo}! SMTP handshake verified.`,
      messageId: info.messageId || testMessageId
    };
  } catch (err) {
    console.error('[EmailDispatcher Test Error]', err);
    return {
      success: false,
      error: `SMTP Verification Failed: ${err.message}`
    };
  }
}

module.exports = {
  dispatchEmail,
  sendTestEmail,
  buildOtpEmailHtml,
  buildOtpEmailText,
  buildStatusNotificationHtml,
  buildStatusNotificationText,
  htmlToPlainText
};
