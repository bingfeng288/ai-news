-- ============================================================
-- AI News · 评论 / 点赞 / 转发 数据表与权限策略
-- 运行方式：Supabase Dashboard → SQL Editor → New Query → 粘贴全选 → Run
-- 幂等：可重复执行（create table if not exists / drop policy if exists）
-- ============================================================

-- 文章唯一键约定：'<date>/<id>'，例如 '2026-12-29/0'
-- SPA 路由 #/article/<id> 与静态页 /articles/<date>/<id>.html 共用此键。

-- ---------- 1. 评论 ----------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  article_key text not null check (article_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9]+$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  language text not null default 'en' check (language in ('en', 'zh')),
  created_at timestamptz not null default now()
);

create index if not exists comments_article_created_idx
  on public.comments (article_key, created_at desc);
create index if not exists comments_user_idx
  on public.comments (user_id);

alter table public.comments enable row level security;

-- 所有人可读评论（含未登录访客）
drop policy if exists "Comments are publicly readable" on public.comments;
create policy "Comments are publicly readable"
  on public.comments for select
  to anon, authenticated
  using (true);

-- 仅登录用户可发表自己的评论
drop policy if exists "Authenticated users insert own comments" on public.comments;
create policy "Authenticated users insert own comments"
  on public.comments for insert
  to authenticated
  with check (auth.uid() = user_id);

-- 仅作者可删除自己的评论
drop policy if exists "Authors delete own comments" on public.comments;
create policy "Authors delete own comments"
  on public.comments for delete
  to authenticated
  using (auth.uid() = user_id);

-- ---------- 2. 点赞（一人一赞，主键去重） ----------
create table if not exists public.article_likes (
  article_key text not null check (article_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9]+$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (article_key, user_id)
);

create index if not exists article_likes_article_idx
  on public.article_likes (article_key);

alter table public.article_likes enable row level security;

drop policy if exists "Likes are publicly countable" on public.article_likes;
create policy "Likes are publicly countable"
  on public.article_likes for select
  to anon, authenticated
  using (true);

drop policy if exists "Authenticated users insert own likes" on public.article_likes;
create policy "Authenticated users insert own likes"
  on public.article_likes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Authenticated users remove own likes" on public.article_likes;
create policy "Authenticated users remove own likes"
  on public.article_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- ---------- 3. 转发计数（不存身份，保护隐私） ----------
create table if not exists public.article_shares (
  id uuid primary key default gen_random_uuid(),
  article_key text not null check (article_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}/[0-9]+$'),
  channel text not null check (channel in ('copy', 'native', 'x', 'weibo', 'linkedin', 'email')),
  created_at timestamptz not null default now()
);

create index if not exists article_shares_article_idx
  on public.article_shares (article_key);

alter table public.article_shares enable row level security;

drop policy if exists "Share counts are publicly readable" on public.article_shares;
create policy "Share counts are publicly readable"
  on public.article_shares for select
  to anon, authenticated
  using (true);

-- 允许未登录访客转发计数：表内不含 user_id / IP / UA 等个人信息
drop policy if exists "Anyone can record a share" on public.article_shares;
create policy "Anyone can record a share"
  on public.article_shares for insert
  to anon, authenticated
  with check (channel in ('copy', 'native', 'x', 'weibo', 'linkedin', 'email'));

-- ---------- 4. 聚合统计 RPC（只返回数字，不暴露用户/正文） ----------
create or replace function public.article_social_stats(p_keys text[])
returns table (
  article_key text,
  likes bigint,
  comments bigint,
  shares bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select k.article_key,
    (select count(*) from public.article_likes l where l.article_key = k.article_key),
    (select count(*) from public.comments c where c.article_key = k.article_key),
    (select count(*) from public.article_shares s where s.article_key = k.article_key)
  from unnest(p_keys) as k(article_key);
$$;

revoke all on function public.article_social_stats(text[]) from public;
grant execute on function public.article_social_stats(text[]) to anon, authenticated;
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;
grant select on public.article_likes to anon, authenticated;
grant insert, delete on public.article_likes to authenticated;
grant select, insert on public.article_shares to anon, authenticated;

-- ---------- 5. 自检（执行后应返回 3 行 enabled / 1 行 function） ----------
select 'comments' as object, relrowsecurity as rls_enabled from pg_class where relname = 'comments'
union all select 'article_likes', relrowsecurity from pg_class where relname = 'article_likes'
union all select 'article_shares', relrowsecurity from pg_class where relname = 'article_shares'
union all select 'article_social_stats', true from pg_proc where proname = 'article_social_stats';
