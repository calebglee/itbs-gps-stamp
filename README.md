# ITBS GPS Stamp (first version)

Phone web app: take or upload a photo, fill in the banner details, save the stamped photo.

## Files
- `index.html` – the screen layout
- `style.css` – colours and spacing of the app screens
- `app.js` – all the logic (banner drawing is in `renderStamp`)
- `sw.js` + `manifest.webmanifest` + `icons/` – let it install to the home screen and open offline

## How it works
1. Take photo / Upload photo.
2. Pick a saved location (fills city line, address, lat/long) or tap "Use my current GPS".
3. Set date and time. Choose IN or OUT (file name only, e.g. `11-10-26 IN.jpg`).
4. Preview updates live. Tap Save / Share, then Save Image on iPhone.

Saved locations live on each phone. Settings › Copy locations / Paste locations moves the list between phones.

## Hosting
Needs an https address (phones block GPS on plain http). Any static host works: GitHub Pages, Netlify, Cloudflare Pages.
When you change files, bump `VERSION` in `sw.js` so phones pick up the update.
