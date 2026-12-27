# PokerTracker Active Context

## Current Focus
Fix registration confirmation emails that currently open localhost, and replace user-facing bot names with the live bot username.

## What changed
- `signUp` sends `emailRedirectTo` to the production `/auth/callback` URL.
- Settings, `docs/NEW_USER_GUIDE.md`, and the friends PDF source name the live bot.
- Tests cover the production redirect, callback routing, and guide bot names.

## Next step
Run tests, regenerate the PDF, open a pull request, and do not merge.
