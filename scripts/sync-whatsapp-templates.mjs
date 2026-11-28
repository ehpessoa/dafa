// Lista (ou, com --submit, cria) na WABA os templates de WhatsApp do DAFA (web/api/_lib/whatsapp.ts).
// Uso:  node scripts/sync-whatsapp-templates.mjs            # só lista (dry-run: nada é criado)
//       node scripts/sync-whatsapp-templates.mjs --submit   # cria os que faltam e os envia para aprovação da Meta
// Env:  WHATSAPP_WABA_ID, WHATSAPP_ACCESS_TOKEN (permissão whatsapp_business_management); opcional WHATSAPP_GRAPH_VERSION.
// A aprovação leva de minutos a horas: rode de novo para ver o status. O envio só funciona com o template APPROVED.
import { compileApi } from './_compile-api.mjs';

const submit = process.argv.includes('--submit');
const wabaId = (process.env.WHATSAPP_WABA_ID ?? '').trim(), accessToken = (process.env.WHATSAPP_ACCESS_TOKEN ?? '').trim();
if (!wabaId || !accessToken) { console.error('❌ Defina WHATSAPP_WABA_ID e WHATSAPP_ACCESS_TOKEN.'); process.exit(1); }

const lib = compileApi(['web/api/_lib/whatsapp.ts'], 'whatsapp-sync');
try {
  const { syncTemplates } = await import(lib.url('whatsapp.js'));
  const entries = await syncTemplates({ wabaId, accessToken, submit, graphVersion: process.env.WHATSAPP_GRAPH_VERSION || undefined });
  for (const e of entries) console.log(`${e.action === 'error' ? '❌' : e.status === 'APPROVED' ? '✅' : '•'} ${e.name}: ${e.status} (${e.action}${e.error ? `: ${e.error}` : ''})`);
  if (!submit) console.log('\n(dry-run: nada foi criado; use --submit)');
  if (entries.some((e) => e.action === 'error')) process.exitCode = 1;
} catch (e) { console.error('❌', e instanceof Error ? e.message : e); process.exitCode = 1; }
finally { lib.clean(); }
