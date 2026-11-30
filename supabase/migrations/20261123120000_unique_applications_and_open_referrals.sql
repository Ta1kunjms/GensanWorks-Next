-- Migration: one application per job seeker per job; one open referral per job seeker per job
-- Date: 2026-11-23 (adviser review Round 2, item F2)
-- Status: REVIEW-ONLY, NOT APPLIED. The owner applies it (PROJECT_STATE.md §9, M26).
--
-- Why: two simultaneous submissions created two application rows (evidence B11),
-- because the live tables have only a primary key.
--
-- Affected tables:
--   public.applications  UNIQUE (jobseeker_id, job_id)                    -> constraint
--   public.referrals     UNIQUE (jobseeker_id, job_id) WHERE not withdrawn  -> partial unique index
-- Referrals use a partial index (not a constraint) because the code already
-- allows a new referral after an earlier one was withdrawn
-- (app/lib/supabase-admin-data.ts: "One open referral per jobseeker per job").
--
-- Data impact: none if there are no duplicates. Pre-check run 2026-11-23 on
-- production dkpzieytlqkbhhpqpvyr (read-only, counts only): applications 1 row,
-- 0 duplicate groups; referrals 0 rows, 0 duplicate groups. If duplicates exist
-- when you apply this, the statements fail and nothing changes (no row is
-- deleted by this migration).
--
-- Pre-check (read-only), run first; both counts must be 0:
--   select count(*) from (select jobseeker_id, job_id from public.applications
--     group by 1,2 having count(*) > 1) d;
--   select count(*) from (select jobseeker_id, job_id from public.referrals
--     where lower(coalesce(status, '')) <> 'withdrawn' group by 1,2 having count(*) > 1) d;
--
-- Validation after applying:
--   select conname from pg_constraint where conname = 'applications_jobseeker_job_unique';   -- 1 row
--   select indexname from pg_indexes where indexname = 'referrals_open_jobseeker_job_unique'; -- 1 row
--
-- Rollback:
--   ALTER TABLE public.applications DROP CONSTRAINT IF EXISTS applications_jobseeker_job_unique;
--   DROP INDEX IF EXISTS public.referrals_open_jobseeker_job_unique;

BEGIN;

ALTER TABLE public.applications
  ADD CONSTRAINT applications_jobseeker_job_unique UNIQUE (jobseeker_id, job_id);

CREATE UNIQUE INDEX IF NOT EXISTS referrals_open_jobseeker_job_unique
  ON public.referrals (jobseeker_id, job_id)
  WHERE lower(coalesce(status, '')) <> 'withdrawn';

COMMIT;
