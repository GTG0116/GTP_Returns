# GTP: The Return

Static games site — no build step. Every game is a single HTML file in `games/` that loads its assets from jsDelivr.

## Put it on GitHub
1. Create a new repository on github.com (public or private both work with Cloudflare).
2. Upload everything in this folder (drag the files/folders into "Add file → Upload files"), or with git:
   ```
   git init
   git add .
   git commit -m "GTP site"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
   git push -u origin main
   ```

## Deploy on Cloudflare (from GitHub)
1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Pick the repo.
3. Build settings: **Framework preset: None**, **Build command: (leave empty)**, **Build output directory: `/`**.
4. Save and Deploy. Every push to `main` redeploys automatically.

## Editing
- `js/config.js` — site title, welcome text, email, panic-button sites, tab-cloak presets, header image.
- `js/games.js` — the game list and categories.
- Add a game: copy its `.html` into `games/` as `games/<id>.html`, then add `{"id":"<id>","name":"Name","cat":"popular"}` to `js/games.js`.
- Custom thumbnail: put an image at `thumbs/<id>.png` and add `"img":"thumbs/<id>.png"` to that game's entry. Without one, a colored title tile is generated.
- Header picture: put it at `assets/hero.jpg` and set `heroImage: "assets/hero.jpg"` in `js/config.js`.

## Features
- Home page: one panic button, about:blank, random game, and a single row of featured games (`featured` in `js/config.js`).
- ☰ menu (top left): every game, grouped by category, with search.
- ⚙ Settings (top right):
  - Color scheme: Default (blue), Light, Dark, Red & Black, Forest, Sunset, or Custom (pick background, header, text, and button colors).
  - Tab cloak: Google Classroom, Docs, Drive, Canvas, Khan Academy, IXL, or a custom title/icon.
  - Panic button: pick where it goes, change any class's link, or add your own named options.
  - All settings are saved per browser.
- ABOUT:BLANK is in the top bar on every page and on each game page. It opens a new about:blank tab running the site; your saves carry over and the original tab is left alone.
- Fullscreen (under the game) fullscreens the running game, so it keeps going instead of reloading.
- Panic button + the ` (backtick) key jump to the option picked in Settings. Built-in options live in `panic` in `js/config.js`.

## Gamepad error fix
Some game engines check for controllers every frame, and Chrome throws
"Access to the feature gamepad is disallowed by permissions policy" when a frame isn't allowed to.
Every game file has a small `gtp-gamepad-guard` script at the top that turns that error into "no controllers",
the iframes grant `gamepad *`, and `_headers` sets the Permissions-Policy on Cloudflare. If you add a new game,
copy that guard script from any file in `games/` into the new file's `<head>`.

Game files come from the Ultimate Game Stash collection; all games belong to their creators.
