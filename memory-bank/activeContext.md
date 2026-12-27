# PokerTracker Active Context

## Current Focus
Fix the Telegram bot so a ticket photo sent during `/register` manual entry leaves that mode and is processed as a ticket.

## What changed
- `PhotoHandler.handlePhoto` and `handleDocumentAsPhoto` clear `register_tournament` when a ticket image arrives.
- The next free text is no longer treated as manual tournament data after a photo.
- Tests cover successful OCR, failed OCR, image documents, and non-image documents.

## Next step
Open a pull request and wait for review. Do not merge unless asked.
