# Morning Brief Journal (home-screen PWA)

Warm paper notebook of James's daily morning briefs. Open in Safari, then Share → Add to Home Screen.

- Live: https://jkit123.github.io/morning-brief-journal/
- Pages repo: https://github.com/jkit123/jkit123.github.io
- Source repo: https://github.com/jkit123/morning-brief-journal

The site is public (required for free GitHub Pages) but unlisted: `<meta name="robots" content="noindex, nofollow">` and `robots.txt` `Disallow: /`. There is no passcode gate — opening the URL goes straight to the two-page journal.

## Layout

- Two-page spread: previous day on the left, current day on the right
- Center spine and a 3D page turn on swipe, drag, Older/Newer, or arrow keys
- iPhone standalone mode: `apple-mobile-web-app-capable`, `viewport-fit=cover`, safe-area padding, and swipe page-turns that do not fight Safari's back gesture
- Asset paths are relative (`./entries.json`, `./manifest.webmanifest`, `start_url`/`scope` `./`) so the app works under the `/morning-brief-journal/` subpath

## Daily routine (add a brief and republish)

```bash
node /workspace/morning-brief-dashboard/add-entry.mjs --deploy --file /path/to/entry.json
```

`entry.json` shape:

```json
{
  "date": "2026-11-30",
  "label": "Monday, November 30, 2026",
  "parts": [
    { "h": "Today", "items": ["Calendar is clear."] },
    { "h": "Next few days", "items": ["…"] },
    { "h": "Open loops", "items": ["…"] },
    { "h": "Key emails", "items": ["…"] }
  ]
}
```

Same date replaces the existing day; otherwise the entry is appended and kept in date order. `deploy.mjs` copies `public/` into the `morning-brief-journal/` folder of `jkit123.github.io`, commits, and pushes to `main`. GitHub Pages updates automatically. The box needs a one-time GitHub login for those pushes (`gh auth login`, or a `GH_TOKEN` in the environment). Do not paste a token in chat.

Without deploying:

```bash
node /workspace/morning-brief-dashboard/add-entry.mjs --file /path/to/entry.json
node /workspace/morning-brief-dashboard/deploy.mjs
```

## Files

- `entries.json` — source of truth for every day's brief (also copied to `public/entries.json`)
- `public/` — static PWA shell (HTML, CSS, JS, icons, manifest, service worker, entries, robots.txt)
- `add-entry.mjs` / `deploy.mjs` — upsert + publish to GitHub Pages
- `make_icons.py` — regenerates PNG icons (`python3 make_icons.py public`)
