import type { Language } from '../../packages/shared/model.ts';
import { Problem } from './rules.ts';

export type CodeEmail = { to: string; code: string; purpose: 'signup'|'reset'; language: Language };

/** Anything except a localhost address counts as deployed. */
export function deployed() {
  const origin = process.env.APP_ORIGIN ?? process.env.RENDER_EXTERNAL_URL;
  return process.env.RENDER === 'true' || process.env.NODE_ENV === 'production' || (!!origin && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
}
/** `console` prints codes in the server window. It is for local testing and is ignored on a deployed site. */
export function emailMode(): 'brevo'|'console'|'off' {
  if (process.env.EMAIL_MODE === 'console' && !deployed()) return 'console';
  return process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL ? 'brevo' : 'off';
}

const texts = {
  signup: {
    en: ['Confirm your email for Womenova', 'Enter it on the Womenova page to finish creating your account.', 'If you did not ask for this, ignore this email. No account is created without the code.'],
    hi: ['Womenova के लिए अपना ईमेल पक्का करें', 'खाता बनाने के लिए इसे Womenova के पेज पर लिखें।', 'अगर आपने यह नहीं माँगा, तो इस ईमेल को छोड़ दें। कोड के बिना खाता नहीं बनता।'],
  },
  reset: {
    en: ['Reset your Womenova password', 'Enter it on the Womenova page to choose a new password.', 'If you did not ask for this, ignore this email. Your password has not changed.'],
    hi: ['अपना Womenova पासवर्ड बदलें', 'नया पासवर्ड चुनने के लिए इसे Womenova के पेज पर लिखें।', 'अगर आपने यह नहीं माँगा, तो इस ईमेल को छोड़ दें। आपका पासवर्ड नहीं बदला है।'],
  },
};
export function codeEmail({ code, purpose, language }: Omit<CodeEmail, 'to'>) {
  const [subject, use, ignore] = texts[purpose][language];
  const [first, once] = language === 'hi' ? ['आपका Womenova कोड ' + code + ' है।', 'यह एक ही बार और 10 मिनट तक काम करता है। इसे किसी को न बताएँ।']
    : ['Your Womenova code is ' + code + '.', 'It works once, for 10 minutes. Do not share it with anyone.'];
  return { subject, textContent: [first, use + ' ' + once, ignore].join('\n\n') };
}

/** Uses Brevo's HTTP API, because Render's free plan blocks the SMTP ports. Log messages never contain the key, the code or an address. */
export async function sendCode(mail: CodeEmail) {
  const mode = emailMode(), failed = new Problem(502, 'The code could not be sent. Try again in a few minutes.');
  if (mode === 'console') { console.log('Code for ' + mail.to + ': ' + mail.code + ' (EMAIL_MODE=console, no email was sent)'); return; }
  if (mode === 'off') throw failed;
  let response: Response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST', signal: AbortSignal.timeout(9000), headers: { 'api-key': process.env.BREVO_API_KEY!, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: { name: 'Womenova', email: process.env.BREVO_SENDER_EMAIL }, to: [{ email: mail.to }], ...codeEmail(mail) }),
    });
  } catch { console.error('Brevo could not be reached.'); throw failed; }
  if (response.ok) return;
  const { code, message } = await response.json().catch(() => ({})) as { code?: unknown; message?: unknown };
  console.error('Brevo refused an email: ' + [response.status, code, message].filter(Boolean).join(' ').replace(/\S+@\S+/g, '[address]').slice(0, 300));
  throw failed;
}
