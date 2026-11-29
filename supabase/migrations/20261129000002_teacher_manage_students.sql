-- Painel do tutor: criar aluno diretamente (com senha inicial definida pelo tutor) e excluir aluno.
-- (Para convidar por WhatsApp, o app usa /api/invite-send → app_invite_issue.)

-- Cria a conta de um ALUNO. O WhatsApp fica não verificado: o aluno confirma o número no primeiro acesso.
create or replace function public.app_teacher_create_student(p_token text, p_name text, p_email text, p_phone text, p_password text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.app_users := public._app_active_user(p_token);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_phone text := public._normalize_phone(p_phone);
  u public.app_users;
begin
  if me.role <> 'teacher' then raise exception 'Apenas tutores podem criar alunos.' using errcode = '42501'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then raise exception 'Informe um e-mail válido.'; end if;
  if length(v_name) < 2 or length(v_name) > 100 then raise exception 'Informe o nome do aluno (2 a 100 caracteres).'; end if;
  if v_phone is null then raise exception 'Informe um WhatsApp válido no formato (99) 99999-9999.'; end if;
  if p_password is null or length(p_password) < 8 then raise exception 'A senha deve ter pelo menos 8 caracteres.'; end if;
  if octet_length(p_password) > 72 then raise exception 'A senha deve ter no máximo 72 caracteres.'; end if;
  if exists (select 1 from public.app_users where email = v_email) then raise exception 'Este e-mail já tem conta no app.'; end if;

  begin
    insert into public.app_users (email, full_name, password_hash, role, phone)
    values (v_email, v_name, crypt(p_password, gen_salt('bf', 10)), 'student', v_phone)
    returning * into u;
  exception when unique_violation then
    raise exception 'Este e-mail já tem conta no app.';
  end;
  delete from public.student_invites where email = v_email and used_at is null;   -- convite pendente do mesmo e-mail perde o sentido
  return json_build_object('id', u.id, 'full_name', u.full_name, 'email', u.email);
end;
$$;

-- Exclui um ALUNO e tudo o que é dele (entregas, avaliações, arquivos, notificações, sessões…) por cascata.
-- Não exclui tutores nem a si mesmo.
create or replace function public.app_teacher_delete_student(p_token text, p_student_id uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  me public.app_users := public._app_active_user(p_token);
  s public.app_users;
begin
  if me.role <> 'teacher' then raise exception 'Apenas tutores podem excluir alunos.' using errcode = '42501'; end if;
  select * into s from public.app_users where id = p_student_id;
  if not found then raise exception 'Aluno não encontrado.'; end if;
  if s.role <> 'student' then raise exception 'Só é possível excluir alunos. Para um tutor, use "Tornar aluno" antes.'; end if;
  delete from public.student_invites where email = s.email;   -- libera o e-mail para um novo convite
  delete from public.app_users where id = s.id;
  return json_build_object('deleted', true, 'full_name', s.full_name);
end;
$$;

revoke all on function public.app_teacher_create_student(text, text, text, text, text), public.app_teacher_delete_student(text, uuid) from public;
grant execute on function public.app_teacher_create_student(text, text, text, text, text), public.app_teacher_delete_student(text, uuid) to anon;   -- o app usa a chave anon; as funções validam o token e o perfil
