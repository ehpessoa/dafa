// WhatsApp Cloud API oficial da Meta (substitui a Evolution API). Sem dependências do Vercel, para testar em Node.
//
// Toda mensagem do DAFA é iniciada pelo sistema (o aluno ainda não escreveu para o número), ou seja, FORA da janela de
// atendimento de 24 h. Nessa situação a Cloud API só aceita TEMPLATE aprovado; texto livre é recusado. Por isso cada
// mensagem do app é um template do catálogo abaixo: texto fixo + variáveis curtas e de uma linha.
// Os templates têm de existir e estar APPROVED na WABA: `npm run sync:whatsapp` lista e (com --submit) cria os que faltam.

export const DEFAULT_GRAPH_VERSION = 'v20.0';

export interface TemplateParam { name: string; maxLength: number; example: string }
export interface TemplateSpec {
  /** Nome na WABA (minúsculas e _). */
  name: string;
  category: 'UTILITY' | 'AUTHENTICATION';
  language: 'pt_BR';
  /** Corpo com {{1}}..{{n}}. Ausente em AUTHENTICATION: a Meta usa um corpo fixo próprio com o código. */
  body?: string;
  params: TemplateParam[];
}

const p = (name: string, maxLength: number, example: string): TemplateParam => ({ name, maxLength, example });

export const TEMPLATES = {
  // Verificação do número no cadastro, redefinição de senha e troca de número: o mesmo template de autenticação.
  codigo_verificacao: {
    name: 'dafa_codigo_verificacao', category: 'AUTHENTICATION', language: 'pt_BR',
    params: [p('codigo', 8, '482913')],
  },
  boas_vindas: {
    name: 'dafa_boas_vindas', category: 'UTILITY', language: 'pt_BR',
    body: 'Olá, {{1}}! 🎉 Seu cadastro na DAFA foi criado com sucesso. Acesso: {{2}}. Comece pelo Dia 1 do programa. Bons estudos! 📊',
    params: [p('nome', 30, 'Ana'), p('email', 80, 'ana@exemplo.com')],
  },
  convite_aluno: {
    name: 'dafa_convite_aluno', category: 'UTILITY', language: 'pt_BR',
    body: 'Olá, {{1}}! 👋 Você foi convidado(a) para o treinamento de Análise de Dados da DAFA 📊 Abra o link para escolher sua senha e criar sua conta: {{2}} O convite é pessoal e vale por 7 dias.',
    params: [p('nome', 30, 'Ana'), p('link', 200, 'https://dafa.exemplo.com/?convite=abc123')],
  },
  convite_tutor: {
    name: 'dafa_convite_tutor', category: 'UTILITY', language: 'pt_BR',
    body: 'Olá, {{1}}! 👋 Você foi convidado(a) para ser tutor(a) no treinamento de Análise de Dados da DAFA 🎓 Abra o link para escolher sua senha e criar sua conta: {{2}} O convite é pessoal e vale por 7 dias.',
    params: [p('nome', 30, 'Ana'), p('link', 200, 'https://dafa.exemplo.com/?convite=abc123')],
  },
  atraso_aluno: {
    name: 'dafa_atraso_aluno', category: 'UTILITY', language: 'pt_BR',
    body: 'Olá, {{1}}! ⏰ Você tem {{2}} entrega(s) semanal(is) em atraso: {{3}}. Envie pelo app: {{4}} Se precisar de mais tempo, fale com o tutor.',
    params: [p('nome', 30, 'Ana'), p('quantidade', 3, '2'), p('entregas', 700, 'Semana 1 - Painel de vendas (venceu em 13/11 - 3 dias de atraso)'), p('link', 200, 'https://dafa.exemplo.com/sessao/5?tab=exercicios')],
  },
  atraso_tutor: {
    name: 'dafa_atraso_tutor', category: 'UTILITY', language: 'pt_BR',
    body: 'DAFA 📋 Entregas semanais em atraso. Avisamos hoje {{1}} aluno(s): {{2}}. Alunos com alertas pausados: {{3}}. Detalhes no app: {{4}} Bom trabalho!',
    params: [p('quantidade', 4, '2'), p('alunos', 700, 'Ana Souza - Semana 1 (3 dias); Bia Lima - Semana 1 (3 dias)'), p('pausados', 4, '0'), p('link', 200, 'https://dafa.exemplo.com/tutor/alunos')],
  },
} as const satisfies Record<string, TemplateSpec>;

export type TemplateKey = keyof typeof TEMPLATES;

/**
 * Variáveis de template não aceitam quebra de linha, tab nem 4+ espaços seguidos (a Meta recusa o envio): colapsa os espaços,
 * recusa vazio (a Meta também recusa) e corta no limite do parâmetro.
 */
export function buildTemplateParams(key: TemplateKey, values: readonly string[]): string[] {
  const spec: TemplateSpec = TEMPLATES[key];
  if (values.length !== spec.params.length) throw new Error(`Template ${spec.name} espera ${spec.params.length} parâmetro(s), recebeu ${values.length}.`);
  return spec.params.map((param, i) => {
    const clean = String(values[i] ?? '').replace(/\s+/g, ' ').trim();
    if (!clean || clean === 'undefined' || clean === 'null') throw new Error(`Template ${spec.name}: parâmetro "${param.name}" vazio.`);
    return clean.length > param.maxLength ? `${clean.slice(0, param.maxLength - 1)}…` : clean;
  });
}

/** Corpo do POST /{phone-number-id}/messages. */
export function buildTemplateMessage(phone: string, key: TemplateKey, values: readonly string[]): Record<string, unknown> {
  const spec: TemplateSpec = TEMPLATES[key];
  const params = buildTemplateParams(key, values);
  const number = phone.replace(/\D/g, '');
  if (number.length < 12) throw new Error('Número de WhatsApp inválido.');
  const components: unknown[] = [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }];
  // Template de autenticação: o código também vai no botão "copiar código" (senão a Meta recusa o envio).
  if (spec.category === 'AUTHENTICATION') components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: params[0] }] });
  return { messaging_product: 'whatsapp', to: number, type: 'template', template: { name: spec.name, language: { code: spec.language }, components } };
}

export interface CloudConfig { phoneNumberId: string; accessToken: string; graphVersion?: string }
export type FetchLike = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;
const defaultFetch: FetchLike = (url, init) => fetch(url, init as RequestInit) as unknown as ReturnType<FetchLike>;

/** Envia um template pela Cloud API. Lança com a mensagem da Meta (nunca com o token) se o envio falhar. */
export async function sendTemplate(cfg: CloudConfig, phone: string, key: TemplateKey, values: readonly string[], fetchImpl: FetchLike = defaultFetch): Promise<{ messageId?: string }> {
  if (!cfg.phoneNumberId || !cfg.accessToken) throw new Error('Servidor sem WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN.');
  const body = buildTemplateMessage(phone, key, values);
  const res = await fetchImpl(`https://graph.facebook.com/${cfg.graphVersion || DEFAULT_GRAPH_VERSION}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.accessToken}` },
    body: JSON.stringify(body),
  });
  const data = ((await res.json().catch(() => null)) ?? {}) as { error?: { message?: unknown; code?: unknown }; messages?: { id?: string }[] };
  if (!res.ok) {
    const msg = data.error?.message;
    throw new Error(typeof msg === 'string' ? `WhatsApp Cloud API: ${msg}` : `WhatsApp Cloud API HTTP ${res.status}`);
  }
  return { messageId: data.messages?.[0]?.id };
}

// ── Cadastro dos templates na WABA (usado por scripts/sync-whatsapp-templates.mjs) ──

export function buildTemplateCreatePayload(spec: TemplateSpec): Record<string, unknown> {
  if (spec.category === 'AUTHENTICATION') {
    // Corpo fixo da Meta + botão de copiar código; "vale 15 minutos" é o prazo real do código (app_verify_issue / app_wa_reset_issue).
    return { name: spec.name, category: spec.category, language: spec.language, components: [
      { type: 'BODY', add_security_recommendation: true },
      { type: 'FOOTER', code_expiration_minutes: 15 },
      { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE' }] },
    ] };
  }
  // A Meta exige exemplo de cada variável para aprovar.
  return { name: spec.name, category: spec.category, language: spec.language, components: [
    { type: 'BODY', text: spec.body, example: { body_text: [spec.params.map((x) => x.example)] } },
  ] };
}

export interface SyncEntry { key: TemplateKey; name: string; status: string; action: 'exists' | 'created' | 'would_create' | 'error'; error?: string }

export async function syncTemplates(opts: { wabaId: string; accessToken: string; submit: boolean; graphVersion?: string; fetch?: FetchLike }): Promise<SyncEntry[]> {
  const f = opts.fetch ?? defaultFetch;
  const base = `https://graph.facebook.com/${opts.graphVersion || DEFAULT_GRAPH_VERSION}/${encodeURIComponent(opts.wabaId)}/message_templates`;
  const headers = { authorization: `Bearer ${opts.accessToken}`, 'content-type': 'application/json' };
  const remote = new Map<string, string>();
  let url: string | null = `${base}?fields=name,status,language&limit=200`;
  while (url) {
    const res = await f(url, { headers });
    const body = ((await res.json().catch(() => null)) ?? {}) as { data?: { name: string; language: string; status: string }[]; paging?: { next?: string }; error?: { message?: string } };
    if (!res.ok) throw new Error(`A Meta recusou a listagem de templates (${res.status}): ${body.error?.message ?? 'erro'}`);
    for (const t of body.data ?? []) remote.set(`${t.name}:${t.language}`, String(t.status));
    url = body.paging?.next ?? null;
  }
  const out: SyncEntry[] = [];
  for (const key of Object.keys(TEMPLATES) as TemplateKey[]) {
    const spec: TemplateSpec = TEMPLATES[key];
    const existing = remote.get(`${spec.name}:${spec.language}`);
    if (existing) { out.push({ key, name: spec.name, status: existing, action: 'exists' }); continue; }
    if (!opts.submit) { out.push({ key, name: spec.name, status: 'MISSING', action: 'would_create' }); continue; }
    const res = await f(base, { method: 'POST', headers, body: JSON.stringify(buildTemplateCreatePayload(spec)) });
    const body = ((await res.json().catch(() => null)) ?? {}) as { status?: string; error?: { message?: string } };
    if (!res.ok) out.push({ key, name: spec.name, status: 'MISSING', action: 'error', error: body.error?.message ?? `HTTP ${res.status}` });
    else out.push({ key, name: spec.name, status: String(body.status ?? 'PENDING'), action: 'created' });
  }
  return out;
}
