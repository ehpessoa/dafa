// Testa o envio pela WhatsApp Cloud API (web/api/_lib/whatsapp.ts) com a Meta simulada: nada sai de verdade.
// Uso: node scripts/test-whatsapp.mjs   (precisa de `npm ci` em web/ para o compilador TypeScript)
import assert from 'node:assert/strict';
import { compileApi } from './_compile-api.mjs';

const lib = compileApi(['web/api/_lib/whatsapp.ts'], 'whatsapp-test');
const { TEMPLATES, buildTemplateParams, buildTemplateMessage, sendTemplate, buildTemplateCreatePayload, syncTemplates } = await import(lib.url('whatsapp.js'));
const cfg = { phoneNumberId: '1234567890', accessToken: 'tok-secreto-123', graphVersion: 'v20.0' };
const ok = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

// ── catálogo: nomes únicos com prefixo dafa_, variáveis {{n}} sequenciais e iguais ao nº de parâmetros, exemplo em todas ──
const names = Object.values(TEMPLATES).map((t) => t.name);
assert.equal(new Set(names).size, names.length); assert.ok(names.every((n) => /^dafa_[a-z_]+$/.test(n)));
for (const [k, t] of Object.entries(TEMPLATES)) {
  assert.ok(t.params.every((x) => x.example && x.maxLength > 0), k);
  if (t.category === 'AUTHENTICATION') { assert.equal(t.params.length, 1); assert.equal(t.body, undefined); continue; }
  const vars = [...t.body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  assert.deepEqual(vars, t.params.map((_, i) => i + 1), `${k}: variáveis em ordem`);
  assert.ok(!/^\{\{|\}\}$/.test(t.body.trim()), `${k}: a Meta recusa corpo que começa/termina em variável`);
  assert.ok(!/[\n\t]/.test(t.body), `${k}: corpo em uma linha`);
  assert.ok(t.body.replace(/\{\{\d+\}\}/g, '').length > t.params.length * 15, `${k}: texto fixo suficiente em relação às variáveis`);
}

// ── parâmetros: uma linha, sem vazio, limite por parâmetro, quantidade exata ──
assert.deepEqual(buildTemplateParams('atraso_aluno', ['Ana', '2', 'Semana 1\n  - X\t(y)', 'https://x']), ['Ana', '2', 'Semana 1 - X (y)', 'https://x']);
assert.throws(() => buildTemplateParams('boas_vindas', ['Ana']), /espera 2/);
assert.throws(() => buildTemplateParams('boas_vindas', ['Ana', '  ']), /vazio/);
assert.throws(() => buildTemplateParams('codigo_verificacao', [String(undefined)]), /vazio/, 'código ausente não é enviado como "undefined"');
const long = buildTemplateParams('boas_vindas', ['A'.repeat(100), 'a@b.com'])[0]; assert.equal(long.length, 30); assert.ok(long.endsWith('…'));

// ── corpo do envio ──
const m = buildTemplateMessage('+55 (11) 91234-5678', 'boas_vindas', ['Ana', 'ana@x.com']);
assert.deepEqual(m, { messaging_product: 'whatsapp', to: '5511912345678', type: 'template', template: { name: 'dafa_boas_vindas', language: { code: 'pt_BR' },
  components: [{ type: 'body', parameters: [{ type: 'text', text: 'Ana' }, { type: 'text', text: 'ana@x.com' }] }] } });
const otp = buildTemplateMessage('5511912345678', 'codigo_verificacao', ['482913']).template.components;
assert.deepEqual(otp, [{ type: 'body', parameters: [{ type: 'text', text: '482913' }] }, { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '482913' }] }], 'autenticação: código no corpo e no botão');
assert.throws(() => buildTemplateMessage('1199', 'boas_vindas', ['Ana', 'a@b.c']), /inválido/);

// ── envio: URL, cabeçalhos, id da mensagem; erro da Meta sem vazar o token ──
let call;
const f1 = async (url, init) => { call = { url, init }; return ok({ messages: [{ id: 'wamid.X' }] }); };
assert.deepEqual(await sendTemplate(cfg, '5511912345678', 'convite_aluno', ['Ana', 'https://x/?convite=1'], f1), { messageId: 'wamid.X' });
assert.equal(call.url, 'https://graph.facebook.com/v20.0/1234567890/messages'); assert.equal(call.init.method, 'POST'); assert.equal(call.init.headers.authorization, 'Bearer tok-secreto-123');
assert.equal(JSON.parse(call.init.body).template.name, 'dafa_convite_aluno');
const f2 = async () => ok({ error: { message: '(#132001) Template name does not exist in the translation', code: 132001 } }, 400);
await assert.rejects(() => sendTemplate(cfg, '5511912345678', 'boas_vindas', ['Ana', 'a@b.c'], f2), (e) => /132001/.test(e.message) && !e.message.includes('tok-secreto'));
await assert.rejects(() => sendTemplate(cfg, '5511912345678', 'boas_vindas', ['Ana', 'a@b.c'], async () => ok(null, 502)), /HTTP 502/);
await assert.rejects(() => sendTemplate({ ...cfg, accessToken: '' }, '5511912345678', 'boas_vindas', ['Ana', 'a@b.c'], f1), /WHATSAPP_ACCESS_TOKEN/);
let never = 0; await assert.rejects(() => sendTemplate(cfg, '5511912345678', 'boas_vindas', ['Ana', ''], async () => { never++; return ok({}); }), /vazio/); assert.equal(never, 0, 'parâmetro inválido nem chega à Meta');

// ── cadastro dos templates ──
const auth = buildTemplateCreatePayload(TEMPLATES.codigo_verificacao);
assert.deepEqual(auth.components.map((c) => c.type), ['BODY', 'FOOTER', 'BUTTONS']); assert.equal(auth.components[1].code_expiration_minutes, 15);
const util = buildTemplateCreatePayload(TEMPLATES.atraso_aluno);
assert.deepEqual(util.components[0].example.body_text[0], TEMPLATES.atraso_aluno.params.map((p) => p.example)); assert.equal(util.category, 'UTILITY');
const posts = [];
const fs = async (url, init = {}) => {
  if (!init.method) return ok({ data: [{ name: 'dafa_boas_vindas', language: 'pt_BR', status: 'APPROVED' }, { name: 'dafa_convite_aluno', language: 'en_US', status: 'APPROVED' }] });
  posts.push(JSON.parse(init.body).name); return ok({ id: '1', status: 'PENDING' });
};
const dry = await syncTemplates({ wabaId: '99', accessToken: 't', submit: false, fetch: fs });
assert.equal(posts.length, 0, 'dry-run não cria nada'); assert.equal(dry.find((e) => e.key === 'boas_vindas').action, 'exists'); assert.equal(dry.filter((e) => e.action === 'would_create').length, Object.keys(TEMPLATES).length - 1);
const real = await syncTemplates({ wabaId: '99', accessToken: 't', submit: true, fetch: fs });
assert.ok(!posts.includes('dafa_boas_vindas')); assert.ok(posts.includes('dafa_convite_aluno'), 'mesmo nome em outro idioma não conta como existente'); assert.equal(real.filter((e) => e.action === 'created').length, Object.keys(TEMPLATES).length - 1);

lib.clean();
console.log('✅ WhatsApp Cloud API: catálogo, parâmetros, envio, erros e cadastro de templates — todos os testes passaram');
