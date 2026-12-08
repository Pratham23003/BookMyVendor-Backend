import fs from 'node:fs/promises';
import path from 'node:path';
import nodemailer from 'nodemailer';
import type Mail from 'nodemailer/lib/mailer/index.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export interface TransactionalEmailPayload {
  to: string;
  subject: string;
  text: string;
  actionUrl: string;
  purpose: 'email-verification' | 'password-reset' | 'notification';
}

const DEV_EMAIL_LOG_PATH = path.resolve(process.cwd(), 'logs', 'dev-emails.jsonl');

let smtpTransporter: Mail | undefined;

function getSmtpTransporter(): Mail {
  if (smtpTransporter) {
    return smtpTransporter;
  }

  smtpTransporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 10_000,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });

  return smtpTransporter;
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildEmailHtml(payload: TransactionalEmailPayload): string {
  const safeUrl = escapeHtml(payload.actionUrl);
  const heading =
    payload.purpose === 'email-verification'
      ? 'Verify your BookMyVendor email'
      : 'Reset your BookMyVendor password';
  const buttonLabel =
    payload.purpose === 'email-verification'
      ? 'Verify Email'
      : 'Reset Password';

  return `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #542814; background: #FBFAF5; padding: 24px; border-radius: 8px;">
      <h2 style="margin-top: 0;">${heading}</h2>
      <p>${escapeHtml(payload.text)}</p>
      <p style="margin: 24px 0;">
        <a href="${safeUrl}" style="background: #A84B37; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 6px; display: inline-block; font-weight: bold;">
          ${buttonLabel}
        </a>
      </p>
      <p style="font-size: 12px; color: #666;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `.trim();
}

/**
 * Sends transactional auth emails via Nodemailer SMTP when `MAIL_PROVIDER=smtp`,
 * or captures them locally in `logs/dev-emails.jsonl` when `MAIL_PROVIDER=dev-file` (non-production only).
 */
export async function sendTransactionalEmail(
  payload: TransactionalEmailPayload
): Promise<void> {
  if (env.MAIL_PROVIDER === 'brevo') {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY!,
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: 'BookMyVendor',
          email: env.SMTP_USER ?? '160860031@ggi.ac.in',
        },
        to: [{ email: payload.to }],
        subject: payload.subject,
        textContent: payload.text,
        htmlContent: buildEmailHtml(payload),
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Brevo API error (${response.status}): ${errText}`);
    }

    const data = (await response.json()) as { messageId?: string };
    logger.info('Transactional email sent via Brevo', {
      purpose: payload.purpose,
      recipient: payload.to,
      messageId: data.messageId,
    });
    return;
  }

  if (env.MAIL_PROVIDER === 'resend') {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.MAIL_FROM ?? 'BookMyVendor <onboarding@resend.dev>',
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
        html: buildEmailHtml(payload),
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`Resend API error (${response.status}): ${errText}`);
    }

    const data = (await response.json()) as { id?: string };
    logger.info('Transactional email sent via Resend', {
      purpose: payload.purpose,
      recipient: payload.to,
      messageId: data.id,
    });
    return;
  }

  if (env.MAIL_PROVIDER === 'smtp') {

  const transporter = getSmtpTransporter();
    const info = await transporter.sendMail({
      from: env.MAIL_FROM ?? env.SMTP_USER,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: buildEmailHtml(payload),
    });

    logger.info('Transactional email sent via SMTP', {
      purpose: payload.purpose,
      recipient: payload.to,
      messageId: info.messageId,
    });
    return;
  }

  if (env.NODE_ENV === 'production') {
    throw new Error(
      'MAIL_PROVIDER must be set to "smtp" in production.'
    );
  }

  await fs.mkdir(path.dirname(DEV_EMAIL_LOG_PATH), { recursive: true });
  const record = {
    timestamp: new Date().toISOString(),
    to: payload.to,
    subject: payload.subject,
    purpose: payload.purpose,
    actionUrl: payload.actionUrl,
  };
  await fs.appendFile(DEV_EMAIL_LOG_PATH, `${JSON.stringify(record)}\n`, 'utf8');

  logger.info('Development auth email captured locally', {
    purpose: payload.purpose,
    recipient: payload.to,
    sink: 'logs/dev-emails.jsonl',
  });
}
