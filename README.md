# King Cat

A no-build focus companion: earn gold while you focus, fend off stray cats, and eventually build your castle.

## Run

```sh
python -m http.server 8000
```

Open http://localhost:8000. The app works in modern browsers and falls back to device-only saves when Supabase is unavailable. Drag the King anywhere in the tab. Use HTTPS (or localhost) for the deployed app.

## Desktop companion

On macOS Terminal or Windows Command Prompt with Node.js 22+ installed, run this from the project root:

```sh
cd desktop && npm install && npm start
```

Start your focus session in the dashboard this opens. The dashboard and overlays share the desktop app's browser profile, separate from your regular browser. Drag the King's crown to move him, click his sticker to bring the dashboard forward, or right-click him to quit. Strays fly across the display without intercepting clicks.

## Save to Supabase

1. Create a Supabase project. In **Authentication → Sign In / Providers**, enable anonymous sign-ins. For a broadly distributed production deployment, enable CAPTCHA and wire its token into the sign-in flow first.
2. Run `schema.sql` in the project's SQL Editor. The tables use row-level security, so an authenticated anonymous identity can see only its own records.
3. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the public anon or publishable key, **never** the service-role key) and run `python serve.py`. This serves the same static app with an environment-generated `config.js`; optional `PORT` defaults to 8000. For a purely static host, set `window.KC_CONFIG = { url: "…", anonKey: "…" };` in the deployed copy of `config.js`.
4. Confirm the **Focus history** panel says **Saved to Supabase**. The anonymous identity is retained in the browser, so use the same browser and origin after refreshing.

## Demo

Start a session with 5 gold and focus for 10 seconds to earn your first coin and unlock the Tent. Switch tabs for 11 seconds and come back; a stray is already in the kingdom. Choose Instagram, then repeat the switch and plead that you were just thinking. Open **Focus history** to see both breaks, including the forgiven one. Only uninterrupted focus earns progress toward expelling a stray; time away and time answering the King do not count.

```sh
node --test game.test.mjs
```

Cat artwork is cropped from the supplied hand-drawn sprout cat sticker sheet.
