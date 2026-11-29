import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { fmtDate } from '../../lib/progress';
import { useOverdue } from '../../lib/overdue';
import { isValidPhone, maskPhone } from '../../lib/phone';
import { Avatar, Empty, Progress } from '../../components/ui';

export default function Students() {
  const { data, progress, reload } = useData();
  const { token, profile } = useAuth();
  const { overdue } = useOverdue();
  const [err, setErr] = useState('');
  const tutors = data.profiles.filter((p) => p.role === 'teacher');
  const demote = async (id: string, name: string | null) => {
    if (!window.confirm(`Tornar ${name ?? 'este usuário'} aluno(a)? Ele(a) perde o acesso às áreas de tutor.`)) return;
    setErr('');
    try { await api('app_set_role', { p_token: token, p_user_id: id, p_role: 'student' }); await reload(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const nav = useNavigate();

  // ── Novo aluno: convite por WhatsApp (o aluno escolhe a senha) ou criação direta (o tutor define a senha inicial) ──
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [invite, setInvite] = useState(true);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState('');
  const addStudent = async (ev: FormEvent) => {
    ev.preventDefault();
    setErr(''); setOk('');
    if (!isValidPhone(phone)) { setErr('Informe o WhatsApp no formato (99) 99999-9999.'); return; }
    setBusy(true);
    try {
      if (invite) {
        const res = await fetch('/api/invite-send', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, name: name.trim(), email: email.trim(), phone, role: 'student' }) });
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(d.error ?? 'Não foi possível enviar o convite.');
        setOk(`Convite enviado por WhatsApp para ${name.trim()}. A conta é criada quando o aluno abrir o link e escolher a senha (veja em Convites).`);
      } else {
        await api('app_teacher_create_student', { p_token: token, p_name: name.trim(), p_email: email.trim(), p_phone: phone, p_password: password });
        setOk(`Aluno ${name.trim()} criado. Repasse a senha inicial; no primeiro acesso ele confirma o WhatsApp.`);
        await reload();
      }
      setName(''); setEmail(''); setPhone(''); setPassword(''); setAdding(false);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const removeStudent = async (id: string, nm: string | null) => {
    if (!window.confirm(`Excluir ${nm ?? 'este aluno'}? Isso apaga a conta e TODAS as entregas, notas e arquivos dele(a). Não dá para desfazer.`)) return;
    setErr(''); setOk('');
    try { await api('app_teacher_delete_student', { p_token: token, p_student_id: id }); setOk(`${nm ?? 'Aluno'} foi excluído(a).`); await reload(); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  const students = data.profiles.filter((p) => p.role === 'student');
  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0 }}>👥 Alunos</h1>
        <button className="btn primary" type="button" onClick={() => { setAdding(!adding); setErr(''); setOk(''); }}>{adding ? 'Fechar' : '➕ Novo aluno'}</button>
      </div>
      {adding && (
        <form className="card stack" onSubmit={addStudent}>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
            <div><label htmlFor="sn">Nome completo</label><input id="sn" required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div><label htmlFor="se">E-mail</label><input id="se" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div><label htmlFor="sp">WhatsApp</label><input id="sp" type="tel" inputMode="numeric" required maxLength={15} pattern="\(\d{2}\) 9\d{4}-\d{4}" title="Use o formato (99) 99999-9999" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} placeholder="(99) 99999-9999" /></div>
            {!invite && <div><label htmlFor="sw">Senha inicial <span className="muted small">(mín. 8)</span></label><input id="sw" type="text" required minLength={8} maxLength={72} autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
          </div>
          <label className="row" style={{ gap: 8, flexWrap: 'nowrap', alignItems: 'center' }}>
            <input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} style={{ width: 'auto' }} />
            <span>Enviar convite por WhatsApp <span className="muted small">(o aluno abre o link e escolhe a própria senha; vale 7 dias)</span></span>
          </label>
          <div><button className="btn primary" disabled={busy} type="submit">{busy ? 'Aguarde…' : invite ? '📲 Enviar convite' : '✅ Criar aluno'}</button></div>
        </form>
      )}
      {ok && <div className="alert ok" role="status">{ok}</div>}
      {err && <div className="alert err" role="alert">{err}</div>}
      {students.length === 0 ? <Empty>Nenhum aluno ainda. Use “Novo aluno” para convidar ou criar, ou espere o cadastro.</Empty> : (
        <div className="card scroll-x"><table><thead><tr><th>Aluno</th><th style={{ minWidth: 160 }}>Progresso</th><th>Sessões</th><th>Nota média</th><th>Pendentes</th><th>Ajustes</th><th>Atraso</th><th>Última entrega</th><th></th></tr></thead><tbody>
          {students.map((s) => { const x = progress.summary(s.id); return (
            <tr key={s.id} className="click" onClick={() => nav(`/tutor/alunos/${s.id}`)}>
              <td><div className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={s.full_name} url={s.avatar_url} size={30} /><div><b>{s.full_name}</b><div className="small muted">{s.email}</div></div></div></td>
              <td><Progress pct={x.pct} /><span className="small muted">{x.pct}%</span></td><td>{x.doneSessions}/{x.totalSessions}</td><td>{x.avgScore?.toFixed(1) ?? '—'}</td><td>{x.pending}</td><td>{x.revisions}</td><td>{(overdue.get(s.id)?.length ?? 0) > 0 ? <span className="badge amber" title="Entrega semanal vencida e não enviada">⏰ {overdue.get(s.id)!.length}</span> : <span className="muted">—</span>}{s.alerts_paused && <span className="badge" style={{ marginLeft: 6 }} title="Alertas pausados">🔕</span>}</td><td>{x.last ? fmtDate(x.last) : '—'}</td>
              <td onClick={(e) => e.stopPropagation()}><button className="btn sm" type="button" title="Excluir aluno" onClick={() => void removeStudent(s.id, s.full_name)}>🗑️ Excluir</button></td>
            </tr>); })}
        </tbody></table></div>
      )}
      <h2>🎓 Tutores</h2>
      <div className="card scroll-x"><table><thead><tr><th>Tutor</th><th></th></tr></thead><tbody>
        {tutors.map((t) => (
          <tr key={t.id}>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={t.full_name} url={t.avatar_url} size={30} /><div><b>{t.full_name}</b>{t.id === profile?.id && ' (você)'}<div className="small muted">{t.email}</div></div></div></td>
            <td style={{ textAlign: 'right' }}>{t.id !== profile?.id && <button className="btn sm" type="button" onClick={() => void demote(t.id, t.full_name)}>Tornar aluno</button>}</td>
          </tr>))}
      </tbody></table></div>
      <p className="small muted" style={{ margin: 0 }}>Para adicionar um tutor: convide-o em <Link to="/tutor/convites">Convites</Link> (perfil Tutor) ou abra um aluno e use "Promover a tutor".</p>
      <Link to="/tutor">← Visão da turma</Link>
    </div>
  );
}
