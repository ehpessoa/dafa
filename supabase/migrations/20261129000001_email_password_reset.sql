-- Recuperação de senha por e-mail: gera o mesmo código de 6 dígitos (15 min) de app_wa_reset_issue,
-- mas vale para qualquer conta (não exige WhatsApp verificado). A confirmação segue em app_wa_reset_confirm.
create or replace function public.app_email_reset_issue(p_email text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  u public.app_users;
  r public.whatsapp_resets;
  v_code text;
begin
  select * into u from public.app_users where email = lower(trim(coalesce(p_email, '')));
  if not found then return null; end if;
  select * into r from public.whatsapp_resets where user_id = u.id;
  if found and r.created_at > now() - interval '60 seconds' then return json_build_object('throttled', true); end if;

  v_code := public._code6();
  insert into public.whatsapp_resets (user_id, code_hash, attempts, created_at, expires_at)
  values (u.id, public._code_hash(u.id, v_code), 0, now(), now() + interval '15 minutes')
  on conflict (user_id) do update
     set code_hash = excluded.code_hash, attempts = 0, created_at = excluded.created_at, expires_at = excluded.expires_at;
  return json_build_object('name', u.full_name, 'email', u.email, 'code', v_code);
end;
$$;
revoke all on function public.app_email_reset_issue(text) from public, anon, authenticated;
grant execute on function public.app_email_reset_issue(text) to service_role;
