-- Planejador de Conteúdo KF (01/01/2027). Tabelas novas, prefixo plan_. Aplicada no projeto em 01/01/2027.
-- Só a Edge Function kf-planejador lê e grava (chave de serviço). Sem políticas: anon e authenticated não acessam.
create table public.plan_pessoas (id text primary key, nome text not null unique, email text, papel text not null default 'equipe' check (papel in ('gestor','dra','equipe')), chave_hash text unique, ativo boolean not null default true, criado_em timestamptz not null default now(), visto_em timestamptz);
create table public.plan_posts (id text primary key, dados jsonb not null, apagado_em timestamptz, por text, criado_em timestamptz not null default now(), mudou_em timestamptz not null default clock_timestamp());
create table public.plan_comentarios (id text primary key, post text not null references public.plan_posts(id) on delete cascade, pessoa text references public.plan_pessoas(id) on delete set null, autor text not null, texto text not null, apagado_em timestamptz, criado_em timestamptz not null default now(), mudou_em timestamptz not null default clock_timestamp());
create index plan_comentarios_post on public.plan_comentarios(post);
create table public.plan_extras (id text primary key, dados jsonb not null, mudou_em timestamptz not null default now());
create table public.plan_push (endpoint text primary key, sub jsonb not null, pessoa text not null references public.plan_pessoas(id) on delete cascade, criado_em timestamptz not null default now());
create index plan_push_pessoa on public.plan_push(pessoa);
alter table public.plan_pessoas enable row level security;
alter table public.plan_posts enable row level security;
alter table public.plan_comentarios enable row level security;
alter table public.plan_extras enable row level security;
alter table public.plan_push enable row level security;
revoke all on public.plan_pessoas, public.plan_posts, public.plan_comentarios, public.plan_extras, public.plan_push from anon, authenticated;
grant select, insert, update, delete on public.plan_pessoas, public.plan_posts, public.plan_comentarios, public.plan_extras, public.plan_push to service_role;
-- segredo do resumo diário e agendamento (seg a sex, 8h de Salvador)
insert into public.plan_extras (id, dados) values ('segredos', jsonb_build_object('resumo', encode(extensions.gen_random_bytes(24),'hex')));
select cron.schedule('plan-resumo-diario', '0 11 * * 1-5', $$ select net.http_post(url := 'https://jmaghjeoucunvidtqeke.supabase.co/functions/v1/kf-planejador', headers := '{"Content-Type":"application/json"}'::jsonb, body := jsonb_build_object('acao','resumo','segredo',(select dados->>'resumo' from public.plan_extras where id='segredos'))) $$);
