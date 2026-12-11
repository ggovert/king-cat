# King Cat

A hand-drawn focus companion: earn gold, build a kingdom, and answer to a very dramatic cat when you get distracted.

[![Try it live](https://img.shields.io/badge/Try%20it%20live-436445?style=for-the-badge&logo=vercel&logoColor=white)](https://king-cat-alpha.vercel.app/)
[![Download](https://img.shields.io/badge/Download-496a43?style=for-the-badge&logo=github&logoColor=white)](https://github.com/ggovert/king-cat/archive/refs/heads/main.zip)
[![Chrome extension](https://img.shields.io/badge/Chrome%20extension-496a43?style=for-the-badge&logo=googlechrome&logoColor=white)](#2-chrome-extension)
[![Desktop app](https://img.shields.io/badge/Desktop%20app-496a43?style=for-the-badge&logo=electron&logoColor=white)](#3-desktop-companion)

[GitHub Pages mirror](https://ggovert.github.io/king-cat/)

## How it works

Start a focus session with 5 gold and earn your first coin after 10 focused seconds. Leave the web dashboard for less than 10 seconds and the King lets it slide. Stay away longer and strays start multiplying every 3 seconds, up to 20. Each stray can steal 1 gold per minute.

When you return, the King demands to know where you went. Work and apps you marked as allowed are forgiven, as are accepted “I was just thinking” pleas. A pardon sends away only the strays from that break; the rest stay until you focus long enough to drive them out.

## Screenshots

![The hand-painted royal garden and the focus session setup](docs/screenshots/web-focus.webp)

| Face the Royal Tribunal | Play on your phone |
| :---: | :---: |
| <img src="docs/screenshots/royal-tribunal.webp" width="500" alt="The crying King asking where you went, with answers and a plea button"> | <img src="docs/screenshots/web-phone.webp" width="220" alt="The redesigned King Cat dashboard and royal garden on a phone"> |

![The frameless King and five flying strays float over a Chrome window on the desktop](docs/screenshots/desktop-companion.webp)

## Three ways to play

### 1. Web app

Open the [live app](https://king-cat-alpha.vercel.app/) or its [GitHub Pages mirror](https://ggovert.github.io/king-cat/), or run this from the project root:

```sh
python -m http.server 8000
```

Open http://localhost:8000. The app works in modern browsers and falls back to device-only saves when Supabase is unavailable. Drag the King anywhere in the tab. Use HTTPS (or localhost) for the deployed app.

### 2. Chrome extension

1. Clone this repo or download and unpack its ZIP.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the repo's [`extension/`](extension/) folder.
4. Open King Cat from the Chrome toolbar and press **Start focus**. Visit YouTube or TikTok to see strays multiply and fly across the page.

The extension follows you across ordinary web pages and has its own distracting-site list. See the [extension guide](extension/README.md) for controls.

### 3. Desktop companion

- **[Windows (64-bit)](https://github.com/ggovert/king-cat/releases/latest/download/KingCat-Setup.exe):** Open the one-click installer.
- **[macOS (Apple silicon and Intel)](https://github.com/ggovert/king-cat/releases/latest/download/KingCat.dmg):** Open the disk image and drag King Cat to Applications.
- **[Linux (x86-64)](https://github.com/ggovert/king-cat/releases/latest/download/KingCat.AppImage):** Make the downloaded AppImage executable in its file properties, then open it.

The installers do not require Node.js. They are unsigned, so Windows or macOS may display a security warning or block the app.

For developers running from source, install Node.js 22+ and run this from the project root:

```sh
cd desktop && npm install && npm start
```

Start your focus session in the dashboard this opens. The dashboard and overlays share the desktop app's browser profile, separate from your regular browser. Drag the King's crown to move him, click his sticker to bring the dashboard forward, or right-click him to quit. Strays fly across the display without intercepting clicks.

## Save to Supabase

1. Create a Supabase project. In **Authentication → Sign In / Providers**, enable anonymous sign-ins. For a broadly distributed production deployment, enable CAPTCHA and wire its token into the sign-in flow first.
2. Run `schema.sql` in the project's SQL Editor. The tables use row-level security, so an authenticated anonymous identity can see only its own records.
3. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the public anon or publishable key, **never** the service-role key) and run `python serve.py`. This serves the same static app with an environment-generated `config.js`; optional `PORT` defaults to 8000. For a purely static host, set `window.KC_CONFIG = { url: "…", anonKey: "…" };` in the deployed copy of `config.js`.
4. Confirm the **Focus history** panel says **Saved to Supabase**. The anonymous identity is retained in the browser, so use the same browser and origin after refreshing.

## Tech stack

Vanilla HTML, CSS, and JavaScript on Vercel and GitHub Pages with no build step; Chrome Manifest V3 for the extension; Electron for the desktop overlays; and Supabase Auth and Postgres for cloud saves. The web app falls back to local storage.

Run the game tests with Node.js:

```sh
node --test
```

Cat artwork is cropped from the supplied hand-drawn sprout cat sticker sheet.
