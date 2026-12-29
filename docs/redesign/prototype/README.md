# Redesign prototype (29 Dec 2026)

Clickable, all 9 screens, real data from the 28 Dec 2026 capture. Not wired to the app yet: waiting for approval.

Run it: `python3 -m http.server 4173 --directory docs/redesign/prototype`

- **Core idea:** every screen is split into Working (green) and Not working (red). Click a finding to open the real ad, post or listing, what it means and what to do.
- **Built on concept C ("Today").** Changes: real "since 21 Dec" deltas, no "Ask Schbang", no fake owners or controls.
- **References seen on Pinterest and X:** a "decision dashboard" pin with What's working / What needs attention columns; an AI share-of-voice bento dashboard; "Competitor analytics: know where you stand, and what to do about it". Product reference: Peec AI (a one-line verdict above one quiet number strip).
- **Bug on the live app this fixes:** at about 1,200px wide the Overview's big numbers overlap.
- Task status is saved in one browser only. The real build needs it in Supabase.
