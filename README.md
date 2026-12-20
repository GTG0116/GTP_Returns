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
- Home page: one panic button, about:blank, random game, a **Recently played** row (last 12 games opened, with a clear link), a **★ Favorites** row, and a single row of featured games (`featured` in `js/config.js`). The first two only appear once they have something in them and scroll sideways if they get long.
- Favorites: click the ☆ on any game tile, on any row in the ☰ menu, or the ☆ FAVORITE button above a game. Favorites get their own section at the top of the ☰ menu and always come first in search results.
- ☰ menu (top left): every game, grouped by category, with search. Search shows one ranked list (favorites first, then name matches); Enter opens the top result.
- ⚙ Settings (top right):
  - Color scheme: Default (blue), Light, Dark, Red & Black, Forest, Sunset, or Custom (pick background, header, text, and button colors).
  - Tab cloak: 50+ presets grouped as Google (Classroom, Docs, Slides, Sheets, Forms, Gmail, Drive, Calendar, Meet, Search), School portals (Canvas, Schoology, Clever, ClassLink, PowerSchool, Blackboard, Seesaw), Classwork sites (Khan, IXL, Quizlet, Edpuzzle, Desmos, DeltaMath, i-Ready, CommonLit, Newsela…), Microsoft (Teams, Outlook, OneDrive, 365), Review games (Kahoot, Blooket, Gimkit, Wayground, Prodigy) and Other — plus a 🎲 random button, a live preview, and a custom title/icon. Add new presets to the END of `cloaks` in `js/config.js` (saved settings point at them by position).
  - Panic button: pick where it goes, change any class's link, or add your own named options.
  - All settings are saved per browser.
- ABOUT:BLANK is in the top bar on every page and on each game page. It opens a new about:blank tab running the site; your saves carry over and the original tab is left alone.
- Fullscreen (under the game) fullscreens the running game, so it keeps going instead of reloading.
- Panic button + the ` (backtick) key jump to the option picked in Settings. Built-in options live in `panic` in `js/config.js`.
- **Limited-edition Christmas theme**: red & green, falling snow, Christmas trees, candy-cane bands, lights under the top bar and a Santa hat on the logo.
  While it's claimable (`christmas.claimFrom` / `claimUntil` in `js/config.js`) a popup offers it on the home and stats pages ("Maybe later" hides it for 6 hours) and Settings shows a claim banner.
  Once someone claims it, it stays in their Color scheme list forever, even after the window closes. People who never claimed it can't pick it.
- **Redeem codes** (⚙ Settings → Color scheme → Redeem a code): codes live in `codes` in `js/config.js`, are case-insensitive, and unlock a reward
  that stays forever in that browser (saved with the Christmas claim in `gtp-unlocks`). Current codes: `LEGACY27` → **Legacy** theme (the old
  Google Sites colors: lighter blue header, darker blue sections, light-blue buttons, and the old rounded "Play in Fullscreen" button).
  `NEWYEARS2027` → **New Year's 2027** theme (midnight navy + gold, fireworks bursting across the page, a city skyline with lit
  windows along the bottom of the home header, gold glitter section edges with twinkling sparkles, a shimmering streamer under the
  top bar and a party hat on the logo). Redeeming it also unlocks the "Happy New Year!" achievement; "Fresh Start" is for visiting on Jan 1.
  Codes are visible to anyone who reads the site's source.
- **Stats & achievements** (`stats.html`, logic in `js/stats.js`, saved in this browser): total play time, time on site, games played, different games tried, most played (by plays or time),
  streaks, longest sitting, play time per category, the achievements you're closest to, and every achievement with progress bars.
  Time ladders start at 10 minutes and double each tier (10m, 20m, 40m, 1h 20m…) for both play time and time on site. Others cover games played, trying games, favorites,
  tab cloaks, themes, panic, about:blank, fullscreen, visit streaks, night owl/early bird and the Christmas theme. A pop-up appears when one unlocks.
  Time only counts while the tab is visible, and only once if GTP is open in two tabs.

## Gamepad error fix
Some game engines check for controllers every frame, and Chrome throws
"Access to the feature gamepad is disallowed by permissions policy" when a frame isn't allowed to.
Every game file has a small `gtp-gamepad-guard` script at the top that turns that error into "no controllers",
the iframes grant `gamepad *`, and `_headers` sets the Permissions-Policy on Cloudflare. If you add a new game,
copy that guard script from any file in `games/` into the new file's `<head>`.

Game files come from the Ultimate Game Stash collection; all games belong to their creators.
