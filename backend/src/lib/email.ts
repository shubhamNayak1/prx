// Email sender — Resend over HTTPS when RESEND_API_KEY is set, otherwise
// logs to stdout. Keeping this as a thin wrapper means a dev can swap to AWS
// SES or SMTP by replacing this file, no route changes.

const RESEND_URL = 'https://api.resend.com/emails';

export type EmailArgs = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export async function sendEmail(args: EmailArgs): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'Baserastech <no-reply@baserastech.local>';

  if (!key) {
    // Dev / unconfigured: print so a developer or admin can copy the link
    // out of logs during trial launches. Never log the body in production.
    console.log('\n──── EMAIL (stubbed) ────');
    console.log(`To:      ${args.to}`);
    console.log(`Subject: ${args.subject}`);
    console.log(`Body:    ${args.text}`);
    console.log('─────────────────────────\n');
    return;
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: args.to,
        subject: args.subject,
        text: args.text,
        ...(args.html ? { html: args.html } : {}),
      }),
    });
    if (!res.ok) {
      // Don't throw — the signup/reset path should not fail because email
      // failed. The admin sees it in logs and can retry out-of-band.
      const body = await res.text().catch(() => '');
      console.error('[email] send failed', res.status, body);
    }
  } catch (e) {
    console.error('[email] transport error', e);
  }
}

export function resetEmailBody(name: string, link: string): { subject: string; text: string } {
  return {
    subject: 'Reset your Baserastech Field Pharma password',
    text:
      `Hi ${name},\n\n` +
      `You asked to reset your password. Open this link within 60 minutes:\n\n${link}\n\n` +
      `If you didn't ask for this, you can ignore this email — your password hasn't changed.\n\n` +
      `— Baserastech Field Pharma`,
  };
}
