export interface SendEmailResult {
  sent: boolean;
  provider: 'resend' | 'console';
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<SendEmailResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.FROM_EMAIL || '').trim() || 'StreamWilly <onboarding@resend.dev>';

  if (!apiKey) {
    console.log(
      `[StreamWilly Email Fallback - No RESEND_API_KEY configured]\nTo: ${params.to}\nSubject: ${params.subject}\n${params.text}`
    );
    return { sent: true, provider: 'console' };
  }

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [params.to],
      subject: params.subject,
      text: params.text,
      html: params.html,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    console.error(`[StreamWilly Email Error ${resp.status}]: ${errText}`);
    throw new Error('Could not deliver email right now. Please try again shortly.');
  }

  return { sent: true, provider: 'resend' };
}

export async function sendVerificationCode(email: string, code: string): Promise<SendEmailResult> {
  const subject = 'Your StreamWilly Verification Code';
  const text = `Your code is: ${code}. Expires in 10 mins.`;
  const html = `
    <div style="font-family:Arial,sans-serif;background:#0a0a0a;color:#ffffff;padding:24px;border-radius:12px;">
      <h2 style="color:#E50914;margin:0 0 12px 0;">StreamWilly</h2>
      <p style="font-size:15px;margin:0 0 16px 0;">Use this 6-digit verification code to activate your free StreamWilly account:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#141414;padding:16px 20px;border-radius:8px;display:inline-block;border:1px solid #2a2a2a;">
        ${code}
      </div>
      <p style="font-size:13px;color:#b3b3b3;margin:16px 0 0 0;">Expires in 10 mins. If you didn't sign up, ignore this message.</p>
    </div>
  `;
  return sendViaResend({ to: email, subject, text, html });
}

export async function sendResetCode(email: string, code: string): Promise<SendEmailResult> {
  const subject = 'Your StreamWilly Password Reset Code';
  const text = `Your password reset code is: ${code}. Expires in 10 mins.`;
  const html = `
    <div style="font-family:Arial,sans-serif;background:#0a0a0a;color:#ffffff;padding:24px;border-radius:12px;">
      <h2 style="color:#E50914;margin:0 0 12px 0;">StreamWilly Password Reset</h2>
      <p style="font-size:15px;margin:0 0 16px 0;">Enter this 6-digit code to reset your StreamWilly password:</p>
      <div style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#141414;padding:16px 20px;border-radius:8px;display:inline-block;border:1px solid #2a2a2a;">
        ${code}
      </div>
      <p style="font-size:13px;color:#b3b3b3;margin:16px 0 0 0;">Expires in 10 mins. If you didn't request this, ignore this email.</p>
    </div>
  `;
  return sendViaResend({ to: email, subject, text, html });
}
