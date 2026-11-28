// Alertas de atraso da entrega semanal: monta as mensagens de WhatsApp e coordena a rodada diária.
// O banco decide QUEM é avisado (regras, pausa por aluno, intervalo entre avisos, notificações no app);
// aqui só se envia o WhatsApp (template da Cloud API, ver ./whatsapp.ts) e se registra o resultado. Sem dependências do Vercel, para testar em Node.
import type { TemplateKey } from './whatsapp.js';

export interface OverdueItem { week: number; title: string; due_date: string; days_late: number; session_day: number }
export interface ClaimStudent { alert_id: string; student_id: string; name: string; phone: string | null; n: number; worst_days: number; first_day: number; items: OverdueItem[] }
export interface ClaimTutor { id: string; name: string; phone: string | null }
export interface Claim { skipped?: string; run_date?: string; students?: ClaimStudent[]; tutors?: ClaimTutor[]; paused_count?: number }

export interface Deps {
  rpc: <T>(fn: string, args: Record<string, unknown>) => Promise<T>;
  send: (phone: string, key: TemplateKey, values: string[]) => Promise<void>;
  sleep: (ms: number) => Promise<void>;
  appUrl: string;
  /** pausa entre mensagens, para não parecer disparo em massa no WhatsApp */
  gapMs?: number;
}

export interface Summary {
  skipped?: string;
  students_alerted: number;
  whatsapp_sent: number;
  whatsapp_failed: number;
  whatsapp_skipped: number;
  tutors_notified: number;
  paused_count: number;
}

const first = (full: string) => full.trim().split(/\s+/)[0] || 'aluno';
export const dateBR = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
const base = (u: string) => u.replace(/\/$/, '');

export interface TemplateMessage { key: TemplateKey; values: string[] }

/** Variáveis de template ficam em UMA linha (a Meta recusa quebra de linha): as entregas viram uma lista separada por "; ". */
export function studentMessage(s: ClaimStudent, appUrl: string): TemplateMessage {
  const shown = s.items.slice(0, 3);
  const more = s.items.length - shown.length;
  const list = [
    ...shown.map((i) => `Semana ${i.week} - ${i.title} (venceu em ${dateBR(i.due_date)} - ${days(i.days_late)} de atraso)`),
    ...(more > 0 ? [`e mais ${more}`] : []),
  ].join('; ');
  return { key: 'atraso_aluno', values: [first(s.name), String(s.items.length), list, `${base(appUrl)}/sessao/${s.first_day}?tab=exercicios`] };
}

export function tutorMessage(students: ClaimStudent[], paused: number, appUrl: string): TemplateMessage {
  const shown = students.slice(0, 15);
  const list = [
    ...shown.map((s) => `${s.name} - Semana ${s.items[0]?.week} (${days(s.worst_days)})`),
    ...(students.length > shown.length ? [`e mais ${students.length - shown.length}`] : []),
  ].join('; ');
  return { key: 'atraso_tutor', values: [String(students.length), list, String(paused), `${base(appUrl)}/tutor/alunos`] };
}

export async function runOverdueAlerts(deps: Deps, force = false): Promise<Summary> {
  const gap = deps.gapMs ?? 800;
  const claim = await deps.rpc<Claim>('alerts_overdue_claim', { p_force: force });
  const out: Summary = { students_alerted: 0, whatsapp_sent: 0, whatsapp_failed: 0, whatsapp_skipped: 0, tutors_notified: 0, paused_count: claim.paused_count ?? 0 };
  if (claim.skipped) return { ...out, skipped: claim.skipped };
  const students = claim.students ?? [];
  out.students_alerted = students.length;

  let sentAny = false;
  const pause = async () => { if (sentAny) await deps.sleep(gap); sentAny = true; };
  const record = (id: string, status: 'sent' | 'failed' | 'skipped', error?: string) =>
    deps.rpc('alerts_overdue_result', { p_alert_id: id, p_status: status, p_error: error ?? null }).catch(() => undefined);

  for (const s of students) {
    if (!s.phone) { out.whatsapp_skipped += 1; await record(s.alert_id, 'skipped'); continue; }
    await pause();
    try { const m = studentMessage(s, deps.appUrl); await deps.send(s.phone, m.key, m.values); out.whatsapp_sent += 1; await record(s.alert_id, 'sent'); }
    catch (e) { out.whatsapp_failed += 1; await record(s.alert_id, 'failed', e instanceof Error ? e.message : String(e)); }
  }

  if (students.length > 0) {
    const msg = tutorMessage(students, claim.paused_count ?? 0, deps.appUrl);
    for (const t of claim.tutors ?? []) {
      out.tutors_notified += 1;                       // a notificação no app já foi criada pelo banco
      if (!t.phone) continue;
      await pause();
      try { await deps.send(t.phone, msg.key, msg.values); } catch { /* o resumo no app já existe; o erro de WhatsApp do tutor não bloqueia a rodada */ }
    }
  }
  return out;
}
