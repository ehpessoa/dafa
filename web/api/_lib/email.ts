// Envio de e-mail transacional via Resend (https://resend.com). Variáveis só do servidor (sem prefixo VITE_):
//   RESEND_API_KEY  → chave da API do Resend
//   MAIL_FROM       → remetente de um domínio verificado no Resend, ex.: "DAFA <no-reply@seudominio.com>"
const env = (k: string) => (process.env[k] ?? '').trim();

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<void> {
  const key = env('RESEND_API_KEY');
  const from = env('MAIL_FROM');
  if (!key || !from) throw new Error('Servidor sem RESEND_API_KEY / MAIL_FROM.');
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });
  if (!res.ok) throw new Error(`Resend HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
}

export function sendResetCode(to: string, name: string, code: string): Promise<void> {
  const first = name.trim().split(/\s+/)[0] || 'aluno';
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
<h2>Redefinição de senha — DAFA</h2>
<p>Olá, ${esc(first)}! Use o código abaixo para criar uma nova senha. Ele vale por 15 minutos.</p>
<p style="font-size:32px;letter-spacing:8px;font-weight:bold;margin:24px 0">${esc(code)}</p>
<p style="color:#666;font-size:13px">Se você não pediu a redefinição, ignore este e-mail: sua senha continua a mesma.</p></div>`;
  const text = `Olá, ${first}! Seu código para redefinir a senha do DAFA é ${code}. Ele vale por 15 minutos. Se não foi você, ignore este e-mail.`;
  return sendEmail(to, `${code} é seu código de redefinição de senha`, html, text);
}
