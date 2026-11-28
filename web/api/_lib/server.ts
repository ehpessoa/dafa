// Utilitários das funções serverless (Vercel). Rodam só no servidor: as chaves abaixo NÃO têm prefixo
// VITE_ e nunca chegam ao navegador.
//   WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN (opcional: WHATSAPP_GRAPH_VERSION) → WhatsApp Cloud API oficial da Meta
//   SUPABASE_URL (ou VITE_SUPABASE_URL) / SUPABASE_SERVICE_ROLE_KEY → chama as RPCs restritas

import { sendTemplate, type TemplateKey } from './whatsapp.js';

const env = (k: string) => (process.env[k] ?? '').trim();

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/** Chama uma função RPC do Supabase com a service_role. */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const url = env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Servidor sem SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.');
  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: key, authorization: `Bearer ${key}` },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data as { message?: string } | null)?.message ?? `Supabase HTTP ${res.status}`);
  return data as T;
}

/** Envia um template aprovado pelo WhatsApp (Cloud API). `phone` já vem com DDI. Catálogo e regras: ./whatsapp.ts. */
export async function sendWhatsApp(phone: string, key: TemplateKey, values: readonly string[]): Promise<void> {
  await sendTemplate({ phoneNumberId: env('WHATSAPP_PHONE_NUMBER_ID'), accessToken: env('WHATSAPP_ACCESS_TOKEN'), graphVersion: env('WHATSAPP_GRAPH_VERSION') }, phone, key, values);
}

export const firstName = (full: string) => full.trim().split(/\s+/)[0] || 'aluno';
