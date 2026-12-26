# Promoted leaderboard setup

GitHub Pages can't store scores, so the leaderboard uses a free [Supabase](https://supabase.com) project.

1. Create a Supabase project.
2. Open **SQL Editor**, paste all of [`promoted.sql`](promoted.sql) and press **Run**.
3. Copy the **project URL** and the **publishable key** from the project's API settings. Never use the secret or `service_role` key.
4. Put both in [`../promoted/config.js`](../promoted/config.js) and push to `main`.

The game shows the leaderboard and company features as soon as both values are filled in.

**What is stored:** a random player ID, the display name and company the player types in, and the floors and times of their daily runs. Names and companies are public.

**Moderation:** to remove someone from the boards, set `hidden` to `true` on their row in `promo_players`.

**Limits:** the server recalculates every score and allows three attempts a day, but a determined person can still automate the game or clear their browser for more attempts. Company names aren't verified. Don't use the board to award prizes.
