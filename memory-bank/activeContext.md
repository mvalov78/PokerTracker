# PokerTracker Active Context

## Current Focus
Prepare the app and Telegram bot for multi-user testing. Each player must see only their own tournaments, including isolation at the database level.

## What changed
- Live database currently allows the public anon key to read all tournaments, results, profiles, and linking codes.
- Application routes now require a web session or a trusted bot token. A Telegram ID alone is no longer enough.
- Linking, unlinking, and Telegram status now use the signed-in user.
- `/link` can merge an auto-created Telegram profile into the web account.
- SQL for RLS: `sql-scripts/enable-multiuser-rls.sql`.
- New player instructions: `docs/NEW_USER_GUIDE.md`.

## Next step
Run `sql-scripts/enable-multiuser-rls.sql` in the Supabase SQL Editor, then deploy the application so friends can register and test.
