-- Fix infinite recursion in profiles RLS after enable-multiuser-rls.sql.
-- Run in the Supabase SQL Editor. Safe to re-run.
-- Does not delete player rows. Service role still bypasses RLS.
--
-- Cause:
-- enable-multiuser-rls.sql dropped only the new *_own policy names.
-- Older policies with other names stayed in place. PostgreSQL evaluates every
-- permissive policy on a table. A leftover policy that reads public.profiles
-- re-enters profiles RLS. A leftover profiles policy that reads profiles again
-- (admin checks are the usual case) raises:
--   42P17 infinite recursion detected in policy for relation "profiles"
-- The new profiles_*_own policies use auth.uid() = id and do not recurse.
--
-- Live REST cannot list pg_policies. Before or after this script, inspect with:
--   SELECT tablename, policyname, roles, cmd, qual, with_check
--   FROM pg_policies
--   WHERE schemaname = 'public'
--     AND tablename IN (
--       'profiles', 'tournaments', 'tournament_results', 'tournament_photos',
--       'bankroll_transactions', 'user_settings', 'bot_sessions',
--       'telegram_linking_codes', 'bot_settings'
--     )
--   ORDER BY tablename, policyname;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bankroll_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_linking_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;

-- Drop every policy on these tables, including leftover names.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'profiles',
        'tournaments',
        'tournament_results',
        'tournament_photos',
        'bankroll_transactions',
        'user_settings',
        'bot_sessions',
        'telegram_linking_codes',
        'bot_settings'
      )
  LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS %I ON public.%I',
      pol.policyname,
      pol.tablename
    );
  END LOOP;
END $$;

-- Profiles: a signed-in player sees and edits only their own row.
-- Do not SELECT from public.profiles inside a profiles policy.
-- role and telegram_id stay privileged: admin checks and Telegram linking
-- use those columns. Authenticated clients may still write username,
-- avatar_url, preferences, and updated_at. Insert may send role = player.
CREATE OR REPLACE FUNCTION public.protect_profiles_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  jwt_role text := COALESCE(auth.role(), '');
BEGIN
  -- service_role, SQL editor, and SECURITY DEFINER helpers such as
  -- handle_new_user must keep writing role and telegram_id.
  IF jwt_role = 'service_role'
     OR current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.telegram_id IS NOT NULL THEN
      RAISE EXCEPTION 'authenticated users cannot set profiles.telegram_id';
    END IF;
    IF NEW.role IS NOT NULL AND NEW.role <> 'player' THEN
      RAISE EXCEPTION 'authenticated users cannot set profiles.role';
    END IF;
    NEW.role := 'player';
    NEW.telegram_id := NULL;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'authenticated users cannot change profiles.id';
  END IF;
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'authenticated users cannot change profiles.role';
  END IF;
  IF NEW.telegram_id IS DISTINCT FROM OLD.telegram_id THEN
    RAISE EXCEPTION 'authenticated users cannot change profiles.telegram_id';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profiles_privileged_columns ON public.profiles;
CREATE TRIGGER protect_profiles_privileged_columns
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profiles_privileged_columns();

CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = id
    AND COALESCE(role, 'player') = 'player'
    AND telegram_id IS NULL
  );

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- Tournaments belong to one profile. Do not look up profiles here.
CREATE POLICY "tournaments_select_own" ON public.tournaments
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "tournaments_insert_own" ON public.tournaments
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "tournaments_update_own" ON public.tournaments
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "tournaments_delete_own" ON public.tournaments
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Results and photos inherit isolation from the parent tournament.
CREATE POLICY "tournament_results_select_own" ON public.tournament_results
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_results.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_results_insert_own" ON public.tournament_results
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_results.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_results_update_own" ON public.tournament_results
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_results.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_results.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_results_delete_own" ON public.tournament_results
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_results.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_photos_select_own" ON public.tournament_photos
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_photos.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_photos_insert_own" ON public.tournament_photos
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_photos.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_photos_update_own" ON public.tournament_photos
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_photos.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_photos.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "tournament_photos_delete_own" ON public.tournament_photos
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments
      WHERE tournaments.id = tournament_photos.tournament_id
        AND tournaments.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "bankroll_select_own" ON public.bankroll_transactions
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "bankroll_insert_own" ON public.bankroll_transactions
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "bankroll_update_own" ON public.bankroll_transactions
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "bankroll_delete_own" ON public.bankroll_transactions
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- user_settings, bot_sessions, telegram_linking_codes, bot_settings:
-- no anon/authenticated policies. The app and bot use the service role.
-- user_settings.user_id is mixed TEXT (profile UUID and Telegram id), so a
-- policy that casts user_id to uuid is unsafe.

SELECT tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'profiles',
    'tournaments',
    'tournament_results',
    'tournament_photos',
    'bankroll_transactions',
    'user_settings',
    'bot_sessions',
    'telegram_linking_codes',
    'bot_settings'
  )
ORDER BY tablename, policyname;
