let Resend;
try {
  Resend = require('resend').Resend;
} catch {
  Resend = null;
}

const env = require('../config/env');
const logger = require('../utils/logger');

const apiKey = env.RESEND_API_KEY;
const defaultFromEmail = env.RESEND_FROM_EMAIL || 'support@manadrivers.com';

// Initialize Resend SDK instance if valid API key is present
// A real key looks like re_<22+ alphanumeric chars>; dummy/placeholder keys are excluded
const isValidResendKey = Boolean(
  apiKey &&
  Resend &&
  apiKey.startsWith('re_') &&
  !apiKey.startsWith('re_xxx') &&
  !apiKey.startsWith('re_dummy') &&
  apiKey.length > 15
);
const resendClient = isValidResendKey ? new Resend(apiKey) : null;

/**
 * Send a general email via Resend
 * @param {Object} options
 * @param {string|string[]} options.to - Recipient email(s)
 * @param {string} options.subject - Email subject
 * @param {string} [options.html] - HTML content
 * @param {string} [options.text] - Plain text content
 * @param {string} [options.from] - Sender email address
 */
const sendEmail = async ({ to, subject, html, text, from = defaultFromEmail }) => {
  const recipients = Array.isArray(to) ? to : [to];

  if (!resendClient || (env.isTest && process.env.RESEND_TEST_LIVE !== 'true')) {
    logger.info(`[Resend Service - Sandbox Simulation] To: ${recipients.map((r) => r.replace(/(?<=.{2}).(?=[^@]*?@)/g, '*')).join(', ')} | Subject: ${subject}`);

    return {
      success: true,
      id: `sim_resend_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      simulated: true,
      message: 'Email logged (sandbox simulation mode)',
      details: { subject, from },
    };
  }

  try {
    const { data, error } = await resendClient.emails.send({
      from,
      to: recipients,
      subject,
      html,
      text,
    });

    if (error) {
      throw new Error(error.message || 'Failed to send email via Resend');
    }

    return {
      success: true,
      id: data?.id,
      simulated: false,
      message: 'Email sent successfully via Resend',
      details: data,
    };
  } catch (error) {
    logger.error('[Resend Service Error]:', error);
    throw error;
  }
};

/**
 * Send a welcome email template
 */
const sendWelcomeEmail = async ({ to, name = 'User', appName = 'Mana Drivers' }) => {
  const subject = `Welcome to ${appName}! 🚗`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h1 style="color: #0f172a; font-size: 22px; font-weight: 700; margin-bottom: 12px;">Welcome, ${name}! 👋</h1>
      <p style="color: #475569; font-size: 15px; line-height: 1.6; margin-bottom: 20px;">
        We're thrilled to have you onboard at <strong>${appName}</strong>. Your account has been initialized and you're ready to get started.
      </p>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
        <p style="color: #64748b; font-size: 13px; margin: 0;">Need any assistance? Reply directly to this email anytime.</p>
      </div>
      <p style="color: #94a3b8; font-size: 12px; margin: 0;">© ${new Date().getFullYear()} ${appName}. All rights reserved.</p>
    </div>
  `;
  const text = `Welcome to ${appName}, ${name}! Your account has been initialized.`;

  return sendEmail({ to, subject, html, text });
};

/**
 * Send OTP Verification email
 */
const sendOtpEmail = async ({ to, otp, expiresInMinutes = 10, appName = 'Mana Drivers' }) => {
  const subject = `Your ${appName} Verification Code`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 12px;">Verification Code</h2>
      <p style="color: #475569; font-size: 14px; margin-bottom: 20px;">Use the following one-time passcode to complete your verification in ${appName}:</p>
      <div style="background: #0071e3; color: #ffffff; letter-spacing: 6px; font-size: 28px; font-weight: 700; text-align: center; padding: 16px; border-radius: 8px; margin-bottom: 20px;">
        ${otp}
      </div>
      <p style="color: #64748b; font-size: 13px; margin: 0 0 8px 0;">This code will expire in ${expiresInMinutes} minutes. If you did not request this code, please ignore this email.</p>
    </div>
  `;
  const text = `Your verification code for ${appName} is ${otp}. Valid for ${expiresInMinutes} minutes.`;

  return sendEmail({ to, subject, html, text });
};

/**
 * Send Password Reset email
 */
const sendPasswordResetEmail = async ({ to, resetUrl, name = 'User', appName = 'Mana Drivers' }) => {
  const subject = `Reset Your ${appName} Password`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 12px;">Password Reset Request</h2>
      <p style="color: #475569; font-size: 14px; margin-bottom: 20px;">Hello ${name}, we received a request to reset your password. Click the button below to set a new password:</p>
      <div style="text-align: center; margin: 24px 0;">
        <a href="${resetUrl}" style="background: #0071e3; color: #ffffff; text-decoration: none; padding: 12px 24px; font-weight: 600; border-radius: 6px; display: inline-block;">Reset Password</a>
      </div>
      <p style="color: #94a3b8; font-size: 12px; word-break: break-all;">Or copy and paste this URL into your browser: <br/>${resetUrl}</p>
    </div>
  `;
  const text = `Reset your password by visiting: ${resetUrl}`;

  return sendEmail({ to, subject, html, text });
};

/**
 * Send Account Password Setup Code email (discreet, professional)
 */
const sendAdminPasswordSetupEmail = async ({ to, code, expiresInMinutes = 15, appName = 'Mana Drivers' }) => {
  const subject = `Your Account Verification Code`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="color: #0f172a; font-size: 20px; font-weight: 700; margin-bottom: 12px;">Account Password Setup</h2>
      <p style="color: #475569; font-size: 14px; margin-bottom: 20px;">Use the following verification code to configure or reset your access password:</p>
      <div style="background: #0f172a; color: #ffffff; letter-spacing: 6px; font-size: 28px; font-weight: 700; text-align: center; padding: 18px; border-radius: 8px; margin-bottom: 20px;">
        ${code}
      </div>
      <p style="color: #64748b; font-size: 13px; margin: 0 0 8px 0;">This code expires in ${expiresInMinutes} minutes. If you did not request this verification code, please ignore this email.</p>
      <p style="color: #94a3b8; font-size: 12px; margin: 24px 0 0 0;">© ${new Date().getFullYear()} ${appName}. All rights reserved.</p>
    </div>
  `;
  const text = `Your account verification code is: ${code}. It expires in ${expiresInMinutes} minutes.`;

  return sendEmail({ to, subject, html, text });
};

/**
 * Send Admin 2FA Login OTP email
 */
const sendAdminOtpEmail = async ({ to, otp, expiresInMinutes = 10, appName = 'Mana Drivers' }) => {
  const subject = `${otp} is your Admin Portal Verification Code - ${appName}`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 32px 24px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff;">
      <div style="margin-bottom: 24px; text-align: center;">
        <span style="display: inline-block; padding: 6px 14px; background: #fff5f0; color: #ff5500; font-weight: 700; font-size: 13px; border-radius: 20px; border: 1px solid #ffe2d4;">
          🛡️ Admin Two-Factor Security
        </span>
      </div>
      <h2 style="color: #0f172a; font-size: 22px; font-weight: 700; text-align: center; margin: 0 0 12px 0;">Admin Portal Verification</h2>
      <p style="color: #475569; font-size: 14px; line-height: 1.6; text-align: center; margin: 0 0 24px 0;">
        A sign-in attempt was initiated for the <strong>Mana Drivers Administration Dashboard</strong>. Enter the following 6-digit verification code to complete authentication:
      </p>
      <div style="background: #0f172a; color: #ffffff; letter-spacing: 8px; font-size: 32px; font-weight: 800; text-align: center; padding: 18px; border-radius: 12px; margin: 0 auto 24px auto; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">
        ${otp}
      </div>
      <p style="color: #64748b; font-size: 13px; text-align: center; margin: 0 0 8px 0;">
        ⏱️ This code expires in <strong>${expiresInMinutes} minutes</strong>. Max 5 verification attempts allowed.
      </p>
      <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 20px 0 0 0; border-top: 1px solid #f1f5f9; padding-top: 16px;">
        If you did not attempt to sign in to Mana Drivers, please check your credentials immediately.<br/>
        © ${new Date().getFullYear()} ${appName}. All rights reserved.
      </p>
    </div>
  `;
  const text = `Your Admin verification code for ${appName} is: ${otp}. It expires in ${expiresInMinutes} minutes.`;

  return sendEmail({ to, subject, html, text });
};

module.exports = {
  resendClient,
  sendEmail,
  sendWelcomeEmail,
  sendOtpEmail,
  sendAdminOtpEmail,
  sendPasswordResetEmail,
  sendAdminPasswordSetupEmail,
};
