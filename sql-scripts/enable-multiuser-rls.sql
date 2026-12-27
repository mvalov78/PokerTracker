-- Multi-user isolation for the live PokerTracker schema.
-- Run in the Supabase SQL Editor. Safe to re-run.
-- Service role still bypasses RLS; application routes must keep filtering by user_id.

-- Profiles are created for every new auth user.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    'player'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Backfill missing profile rows for existing auth users.
INSERT INTO public.profiles (id, username, role)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data->>'username', split_part(u.email, '@', 1)),
  'player'
FROM auth.users u
LEFT JOIN public.profiles p ON p.id = u.id
WHERE p.id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_telegram_id_unique
  ON public.profiles (telegram_id)
  WHERE telegram_id IS NOT NULL;

-- Enable RLS on every player-data table.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bankroll_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_linking_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;

-- Drop old policies so the script can be re-run.
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
DROP POLICY IF EXISTS "tournaments_select_own" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_insert_own" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_update_own" ON public.tournaments;
DROP POLICY IF EXISTS "tournaments_delete_own" ON public.tournaments;
DROP POLICY IF EXISTS "tournament_results_select_own" ON public.tournament_results;
DROP POLICY IF EXISTS "tournament_results_insert_own" ON public.tournament_results;
DROP POLICY IF EXISTS "tournament_results_update_own" ON public.tournament_results;
DROP POLICY IF EXISTS "tournament_results_delete_own" ON public.tournament_results;
DROP POLICY IF EXISTS "tournament_photos_select_own" ON public.tournament_photos;
DROP POLICY IF EXISTS "tournament_photos_insert_own" ON public.tournament_photos;
DROP POLICY IF EXISTS "tournament_photos_update_own" ON public.tournament_photos;
DROP POLICY IF EXISTS "tournament_photos_delete_own" ON public.tournament_photos;
DROP POLICY IF EXISTS "bankroll_select_own" ON public.bankroll_transactions;
DROP POLICY IF EXISTS "bankroll_insert_own" ON public.bankroll_transactions;
DROP POLICY IF EXISTS "bankroll_update_own" ON public.bankroll_transactions;
DROP POLICY IF EXISTS "bankroll_delete_own" ON public.bankroll_transactions;

-- Profiles: a signed-in player sees and edits only their own row.
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- Tournaments belong to one profile.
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

-- Bot-only tables: no anon/authenticated policies.
-- The server uses the service role, which bypasses RLS.
