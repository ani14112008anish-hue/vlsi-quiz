-- ============================================================
-- VLSI Using Verilog — Class Test backend (Supabase / Postgres)
--
-- HOW TO USE
--   1. Create a free project at https://supabase.com
--   2. Open SQL Editor -> New query -> paste this whole file -> Run
--   3. Run supabase/seed.sql the same way (it loads the questions,
--      answer key and teacher password — keep that file private).
--
-- This script is safe to run more than once.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Private schema (never exposed through the public API)
-- ------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public;
revoke all on schema private from anon;
revoke all on schema private from authenticated;

-- ------------------------------------------------------------
-- 2. Tables
-- ------------------------------------------------------------
create table if not exists private.settings (
  key   text primary key,
  value text not null
);

create table if not exists private.questions (
  id       integer primary key,
  question text not null,
  code     text,
  options  jsonb not null,
  answer   integer not null check (answer between 0 and 3)
);

create table if not exists private.results (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  register_number  text not null unique,
  answers          jsonb not null,
  score            integer not null,
  total            integer not null,
  percentage       numeric(5,1) not null,
  correct          integer not null,
  incorrect        integer not null,
  unanswered       integer not null,
  passed           boolean not null,
  pass_mark        integer not null,
  started_at       timestamptz not null,
  submitted_at     timestamptz not null default now(),
  duration_seconds integer not null
);

alter table private.settings  enable row level security;
alter table private.questions enable row level security;
alter table private.results   enable row level security;

revoke all on all tables in schema private from public, anon, authenticated;

-- ------------------------------------------------------------
-- 3. Internal helpers
-- ------------------------------------------------------------
create or replace function private.assert_teacher(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expected text;
begin
  select s.value into v_expected
  from private.settings s
  where s.key = 'teacher_password';

  if v_expected is null or p_key is null or p_key <> v_expected then
    raise exception using errcode = 'insufficient_privilege',
      message = 'Incorrect teacher password.';
  end if;
end;
$$;

revoke all on function private.assert_teacher(text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- 4. Public API (called from the static website)
-- ------------------------------------------------------------

-- Public exam settings (never includes answers)
create or replace function public.get_exam_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title',            'VLSI Using Verilog',
    'subtitle',         'MCQ Class Test',
    'testType',         'Multiple Choice (MCQ)',
    'totalQuestions',   count(*),
    'maxScore',         count(*),
    'marksPerQuestion', 1,
    'passMark',         ceil(count(*) / 2.0)::integer,
    'passPercentage',   50
  )
  from private.questions;
$$;

-- Questions WITHOUT the correct answers
create or replace function public.get_exam_questions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'questions',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id',       q.id,
          'question', q.question,
          'code',     q.code,
          'options',  q.options
        )
        order by q.id
      ),
      '[]'::jsonb
    )
  )
  from private.questions q;
$$;

-- Is this register number still allowed to take the test?
create or replace function public.check_register(p_register text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_register text := upper(btrim(coalesce(p_register, '')));
begin
  if v_register !~ '^[A-Z0-9][A-Z0-9._/-]{1,19}$' then
    raise exception using errcode = '22023',
      message = 'Please enter a valid register number.';
  end if;

  return jsonb_build_object(
    'available',
    not exists (select 1 from private.results r where r.register_number = v_register)
  );
end;
$$;

-- Grade the answers on the server (answer key never leaves the database) and save the result.
-- One submission per register number is enforced by the unique index on register_number.
create or replace function public.submit_quiz(
  p_name       text,
  p_register   text,
  p_answers    jsonb,
  p_started_at timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name       text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_register   text := upper(btrim(coalesce(p_register, '')));
  v_total      integer;
  v_pass_mark  integer;
  v_correct    integer := 0;
  v_incorrect  integer := 0;
  v_unanswered integer := 0;
  v_now        timestamptz := now();
  v_started    timestamptz;
  v_duration   integer;
  v_percentage numeric(5,1);
  v_passed     boolean;
  v_row        private.results%rowtype;
  v_q          record;
  v_elem       jsonb;
  v_num        numeric;
  v_index      integer := 0;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 60 then
    raise exception using errcode = '22023',
      message = 'Please enter a valid student name.';
  end if;

  if v_register !~ '^[A-Z0-9][A-Z0-9._/-]{1,19}$' then
    raise exception using errcode = '22023',
      message = 'Please enter a valid register number.';
  end if;

  select count(*)::integer into v_total from private.questions;
  if v_total = 0 then
    raise exception using errcode = 'P0001',
      message = 'The quiz is not configured yet. Please contact your teacher.';
  end if;
  v_pass_mark := ceil(v_total / 2.0)::integer;

  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception using errcode = '22023',
      message = 'Answer data is missing. Please reload the page and try again.';
  end if;
  if jsonb_array_length(p_answers) <> v_total then
    raise exception using errcode = '22023',
      message = format('Expected %s answers, received %s.', v_total, jsonb_array_length(p_answers));
  end if;

  -- Grade each answer
  for v_q in select q.id, q.answer from private.questions q order by q.id loop
    v_elem := p_answers -> v_index;
    if v_elem is null or jsonb_typeof(v_elem) = 'null' then
      v_unanswered := v_unanswered + 1;
    elsif jsonb_typeof(v_elem) = 'number' then
      v_num := (v_elem #>> '{}')::numeric;
      if v_num <> trunc(v_num) or v_num < 0 or v_num > 3 then
        raise exception using errcode = '22023',
          message = 'Answer data contains an invalid option. Please reload the page and try again.';
      end if;
      if v_num::integer = v_q.answer then
        v_correct := v_correct + 1;
      else
        v_incorrect := v_incorrect + 1;
      end if;
    else
      raise exception using errcode = '22023',
        message = 'Answer data contains an invalid value. Please reload the page and try again.';
    end if;
    v_index := v_index + 1;
  end loop;

  v_percentage := round((v_correct::numeric / v_total) * 100.0, 1);
  v_passed := v_correct >= v_pass_mark;

  if p_started_at is null then
    v_started := v_now;
  else
    v_started := p_started_at;
  end if;
  v_duration := greatest(0, least(43200, round(extract(epoch from (v_now - v_started)))::integer));

  begin
    insert into private.results as r (
      name, register_number, answers, score, total, percentage,
      correct, incorrect, unanswered, passed, pass_mark,
      started_at, submitted_at, duration_seconds
    ) values (
      v_name, v_register, p_answers, v_correct, v_total, v_percentage,
      v_correct, v_incorrect, v_unanswered, v_passed, v_pass_mark,
      v_started, v_now, v_duration
    )
    returning r.* into v_row;
  exception when unique_violation then
    raise exception using errcode = '23505',
      message = 'This register number has already submitted the test. Please contact your teacher if you need to reattempt.';
  end;

  return jsonb_build_object(
    'ok', true,
    'result', jsonb_build_object(
      'id',              v_row.id,
      'name',            v_row.name,
      'registerNumber',  v_row.register_number,
      'answers',         v_row.answers,
      'score',           v_row.score,
      'total',           v_row.total,
      'percentage',      v_row.percentage,
      'correct',         v_row.correct,
      'incorrect',       v_row.incorrect,
      'unanswered',      v_row.unanswered,
      'passed',          v_row.passed,
      'passMark',        v_row.pass_mark,
      'startedAt',       v_row.started_at,
      'submittedAt',     v_row.submitted_at,
      'durationSeconds', v_row.duration_seconds
    )
  );
end;
$$;

-- Teacher dashboard: all results + answer key (password protected)
create or replace function public.teacher_results(p_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_results    jsonb;
  v_answer_key jsonb;
begin
  perform private.assert_teacher(p_key);

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',              r.id,
      'name',            r.name,
      'registerNumber',  r.register_number,
      'answers',         r.answers,
      'score',           r.score,
      'total',           r.total,
      'percentage',      r.percentage,
      'correct',         r.correct,
      'incorrect',       r.incorrect,
      'unanswered',      r.unanswered,
      'passed',          r.passed,
      'passMark',        r.pass_mark,
      'startedAt',       r.started_at,
      'submittedAt',     r.submitted_at,
      'durationSeconds', r.duration_seconds
    ) order by r.submitted_at desc), '[]'::jsonb)
  into v_results
  from private.results r;

  select coalesce(jsonb_agg(q.answer order by q.id), '[]'::jsonb)
  into v_answer_key
  from private.questions q;

  return jsonb_build_object(
    'ok',          true,
    'generatedAt', now(),
    'config',      public.get_exam_config(),
    'answerKey',   v_answer_key,
    'results',     v_results
  );
end;
$$;

-- Teacher dashboard: delete one result (so that register number can reattempt)
create or replace function public.teacher_delete_result(p_key text, p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted uuid;
begin
  perform private.assert_teacher(p_key);

  delete from private.results r where r.id = p_id returning r.id into v_deleted;
  if v_deleted is null then
    raise exception using errcode = 'P0002', message = 'Result not found.';
  end if;

  return jsonb_build_object('ok', true, 'deleted', v_deleted);
end;
$$;

-- Teacher dashboard: clear every result
create or replace function public.teacher_clear_results(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.assert_teacher(p_key);

  delete from private.results;
  get diagnostics v_count = row_count;

  return jsonb_build_object('ok', true, 'deleted', v_count);
end;
$$;

-- ------------------------------------------------------------
-- 5. Permissions: only the public API functions are callable by the website
-- ------------------------------------------------------------
revoke all on function public.get_exam_config() from public, anon, authenticated;
revoke all on function public.get_exam_questions() from public, anon, authenticated;
revoke all on function public.check_register(text) from public, anon, authenticated;
revoke all on function public.submit_quiz(text, text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.teacher_results(text) from public, anon, authenticated;
revoke all on function public.teacher_delete_result(text, uuid) from public, anon, authenticated;
revoke all on function public.teacher_clear_results(text) from public, anon, authenticated;

grant execute on function public.get_exam_config() to anon;
grant execute on function public.get_exam_questions() to anon;
grant execute on function public.check_register(text) to anon;
grant execute on function public.submit_quiz(text, text, jsonb, timestamptz) to anon;
grant execute on function public.teacher_results(text) to anon;
grant execute on function public.teacher_delete_result(text, uuid) to anon;
grant execute on function public.teacher_clear_results(text) to anon;

-- Ask the API layer to pick up the new functions immediately
notify pgrst, 'reload schema';
