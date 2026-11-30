-- Remove o trigger legado do modelo Supabase Auth (auth.uid()).
-- Com auth próprio (app_users + token), auth.uid() é NULL e o trigger
-- sobrescrevia student_id, violando o NOT NULL ao enviar um exercício.
-- app_submit já valida desbloqueio, tentativas e status por conta própria.
drop trigger if exists trg_before_submission_insert on public.submissions;
drop trigger if exists trg_before_review_write on public.reviews;
drop trigger if exists trg_after_review_write on public.reviews;
drop function if exists public.before_submission_insert();
drop function if exists public.before_review_write();
drop function if exists public.after_review_write();
