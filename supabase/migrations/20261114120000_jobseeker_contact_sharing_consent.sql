-- Migration: job seeker consent to share contact details with matched employers
-- Date: 2026-11-14 (adviser review item A2)
-- Status: REVIEW-ONLY, NOT APPLIED. The owner applies it (PROJECT_STATE.md §9).
--
-- Affected table: public.jobseekers (two additive columns; no existing data changed).
--   share_contact_with_matched_employers  boolean NOT NULL DEFAULT false
--   share_contact_consent_at              timestamptz NULL
-- Every existing row gets false / NULL, so nobody is opted in by the migration.
--
-- Access: public.jobseekers has no table-level privileges for anon/authenticated
-- (the 2026-10-20 profile-access migration revoked them and grants only
-- id, is_active, consent_given_at).
-- New columns are therefore readable/writable only by server routes using the
-- service role. No GRANT is added on purpose.
--
-- App behaviour before this is applied: the code treats a missing column as
-- "consent = false" (contact withheld) and the profile checkbox save returns a
-- clear "not available yet" error. Nothing else breaks.
--
-- Validation after applying (read-only):
--   select column_name, data_type, is_nullable, column_default
--   from information_schema.columns
--   where table_schema = 'public' and table_name = 'jobseekers'
--     and column_name in ('share_contact_with_matched_employers', 'share_contact_consent_at');
--   -- expect 2 rows: boolean / NO / false, and timestamp with time zone / YES / NULL
--   select count(*) filter (where share_contact_with_matched_employers) as opted_in from public.jobseekers;
--   -- expect 0 immediately after applying
--
-- Rollback (drops only these two columns; any consent choices recorded since are lost):
--   ALTER TABLE public.jobseekers
--     DROP COLUMN IF EXISTS share_contact_consent_at,
--     DROP COLUMN IF EXISTS share_contact_with_matched_employers;

BEGIN;

ALTER TABLE public.jobseekers
  ADD COLUMN IF NOT EXISTS share_contact_with_matched_employers boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS share_contact_consent_at timestamptz;

COMMENT ON COLUMN public.jobseekers.share_contact_with_matched_employers IS
  'Job seeker allows PESO to share name, email and phone with employers whose vacancies they match (after PESO sends the match report). Default false.';
COMMENT ON COLUMN public.jobseekers.share_contact_consent_at IS
  'When share_contact_with_matched_employers was last turned on. Kept when turned off, as a record of the earlier consent.';

COMMIT;
