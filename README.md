# GTP: The Return

Games site — no build step. Every game is a single HTML file in `games/` that loads its assets from jsDelivr.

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
The site is a Cloudflare **Worker**: it serves the files in this folder and runs the accounts API. `wrangler.jsonc` holds all of its setup.
1. Cloudflare dashboard → **Workers & Pages** → **Create** → import the GitHub repo as a **Worker** (not Pages).
2. Leave the build command empty and the deploy command as `npx wrangler deploy`.
3. Do the accounts step below. Every push to `main` redeploys automatically.

Files listed in `.assetsignore` (this README, the backup folder, the API's source) aren't served to visitors. Add to it anything else that should stay private.

## Turn on accounts (one-time setup)
Players sign up in ⚙ Settings → Account. You don't add a binding in the dashboard: `wrangler.jsonc` connects a database named `gtp-accounts`,
and Cloudflare creates it on the first deploy if it doesn't exist. The deploy just needs permission to do that:
1. In the Worker, open **Settings** → **Build** and note the name of the **API token** it uses.
2. Click your profile icon → **My Profile** → **API Tokens** → edit that token → add **Account / D1 / Edit** → save.
3. Push, or retry the last deployment. The tables are created on first use.

If a deploy fails, the previous version of the site stays up. If you'd rather not change the token, create the `gtp-accounts` database yourself
(**Storage & Databases** → **D1**) and add its ID to `wrangler.jsonc`: `"database_name": "gtp-accounts", "database_id": "…"`.

The API is `worker/api.js`; the site side is `js/account.js`.

### Using the same accounts on a clone of the site
Copy the repo and import it as a new Worker, then:
- **Shared accounts** (same Cloudflare account): change nothing. Both sites use the `gtp-accounts` database, so logins and stats are shared live.
- **Separate copy**: give the clone its own `database_name` in `wrangler.jsonc` (e.g. `gtp-accounts-2`), and copy the players over before its first deploy:
  ```
  npx wrangler login
  npx wrangler d1 export gtp-accounts --remote --output=gtp-accounts.sql
  npx wrangler d1 create gtp-accounts-2
  npx wrangler d1 execute gtp-accounts-2 --remote --file=gtp-accounts.sql
  ```
  For a different Cloudflare account, run `npx wrangler logout` and `login` to the other account after the export. If `wrangler.jsonc` has a `database_id`, replace it too.
  Keep `gtp-accounts.sql` private and never commit it: it holds every account.
- **Start fresh**: just change the `database_name`.

Usernames, passwords and recovery codes keep working either way; players just log in once on the new address.
Don't change the `gtp-accounts-v1` text or the `600000` in `js/account.js`, on any copy: every existing password would stop working.

### Test accounts on your computer
`npx wrangler dev`, then open http://localhost:8787. It uses a throwaway database in `.wrangler/`.

## Turn on Local News (one-time setup)
The Local News page needs a free key from Currents, kept as a secret on Cloudflare. Never put it in the site's files: anyone could read it there.
1. Sign up at https://currentsapi.services (free plan, no card) and copy your API key.
2. Cloudflare dashboard → your Worker → **Settings** → **Variables and Secrets** → **Add** → type **Secret**, name `NEWS_KEY`, value = your key → **Deploy**.

Until then the page says local news isn't set up. A clone of the site needs its own `NEWS_KEY` secret. To test on your computer, put `NEWS_KEY=your-key` in a file named `.dev.vars` (ignored by git and never served).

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
  `WINTER27` → **Winter 2027** theme (icy blues, falling snow, mountains, icicles, a knit hat on the logo).
  Easter egg: the snow gets deeper the longer someone stays (`pileUp` in `js/common.js`); it carries on between pages and starts over in a new tab.
  `RETRO` → **Retro** theme (the site as an old console game: pixel lettering, chunky buttons, a side-scroller header, TV lines).
  `WORLDJUNIOR27` → **World Juniors 2027** theme (a hockey rink with nets, boards and jersey stripes). Once it's on, Settings shows a flag picker for the 10 teams
  in the tournament; the flag, team colors, confetti and cheer change with it. Teams are `COUNTRIES` in `js/common.js`, flags are in `assets/flags/`.
  `WEATHERCHANNEL` → the **Weather Channel** page (below) instead of a theme.
  `LOCALNEWS` → the **Local News** page (below).
  `CALCULATOR` → the **Calculator** page (below).
  Codes are visible to anyone who reads the site's source.
- **Weather Channel** (`weather.html`, logic in `js/weather.js`): unlocked by code; a link then shows in the top bar and All Games. Players type a city or ZIP or use
  their device location (saved in that browser as `gtp-weather`, never sent to the account), then switch between GTP WXCAST (the retro channel) and a normal weather view
  (alerts, current conditions, 24 hours, 7 days, radar) that is styled to match the channel. Uses free services with no keys: the National Weather Service API (US conditions and forecast), Open-Meteo (place search,
  forecast elsewhere and as a backup), BigDataCloud (names a GPS position), NASA and USGS map pictures, borders from us-atlas / world-atlas (jsDelivr) and Leaflet from unpkg.
  The weather view uses the channel's icons and city list (`wxcast/js/gfx.js`, `wxcast/js/cities.js`); its pixel map is `js/radar-map.js`. The lettering, `assets/fonts/gtp-pixel.ttf`, was made from the channel's own bitmap font.
  The radar in the US is worked out by `wxcast/js/ptype.js`, shared by the weather view (`js/radar.js`) and the channel. It downloads NOAA's raw files from its public buckets and decodes them in
  the browser, in a background worker: MRMS radar says where it's falling and how hard, and the HRRR weather model says whether it's rain, snow or ice (freezing rain or sleet). Types are settled
  once on the full 1 km grid, so they don't change with zoom, and moving the map downloads nothing new. A moment is about 0.7 MB for the whole country, plus 75 KB of model data per hour. If the model can't be loaded, MRMS's own
  rain/snow type is used and the legend says ice is unavailable. Other countries, and the US if NOAA is down, use RainViewer.
  The channel's music keeps playing in the weather view, which has its own music and next track buttons. It's one setting for both, and the channel is loaded out of sight if only its music is needed.
  `wxcast/` is a copy of the separate retro weather channel project. To update it, copy that project's files over, then put back the small GTP changes: the `GTP` name in the header (`js/screens.js`), `js/embed.js` (and its
  script tag in `index.html`), the `.embed` rules in `style.css`, and the lines in `js/main.js` that mention `EMBED` or `tellPage`.
  The announcer, alert tone and radar warnings were also added here, so copy them to that project before replacing files: `js/voice.js` (all new), `js/ptype.js` (the radar engine, all new), and changes in `index.html`, `js/audio.js` (`ready`), `js/data.js` (`alertKey`), `js/main.js` (`voice`, `spotNew`), `js/radar.js` and `js/screens.js` (`WARN`, `warningLayer`).
  The voice is experimental: it uses meSpeak/eSpeak (GPL, from jsDelivr) and follows the music unless someone presses the voice button. Lines per screen are `LINES` in `js/voice.js`. Alerts are checked every minute; a new one plays three tones and is read out. It's US-only, so other countries embed
  `ws4kp-international` from its own site. Pages a code can unlock are `PAGES` in `js/common.js`.
- **Local News** (`news.html`, logic in `js/news.js`): unlocked by code like the Weather Channel. Players pick a city or ZIP (it starts with their Weather Channel place if they have one; saved in that
  browser as `gtp-news`) and see the past week's stories, newest first. With fewer than 8, stories from the whole state are added below. Stories open on the news outlet's own site.
  The server (`news` in `worker/api.js`) asks Currents and saves each area's stories for 2 hours in the accounts database, so everyone in the same area shares one search. The free plan allows 250 searches a day;
  the server stops at 240 (`NEWS_PER_DAY`) and shows saved stories after that. The location box is shared with the Weather Channel (`js/place.js`).
- **Calculator** (`calculator.html`): unlocked by code like the pages above. Calculate (fractions, trig, units, saved letters), Graph (curves, circles, inequalities, crossing points, a table of values),
  Algebra (solve with steps, systems, simplify, expand, factor, derivatives, integrals) and More Tools (statistics, factors, unit converter). The math is in `js/calc-core.js` and the page in `js/calculator.js`.
  It loads math.js from jsDelivr; if you change its version, update `MATHJS_HASH` too or the browser will refuse it. History and graphs are saved in that browser as `gtp-calculator`.
- **Leaderboard themes**: **Top 5** (top 5 on any board), **Champion** (#1 on any board) and **Grand Champion** (#1 on all five boards at the same time).
  They only work while the player holds the place. The server checks on every sync (`placesOf` in `worker/api.js`), and someone who drops falls back to the best
  leaderboard theme they still have. A lost place can take a few minutes to show. Ties go to whoever has more play time, so each place has one player. The rules are `RANK_THEMES` in `js/common.js`.
- **Theme animations** (⚙ Settings → Color scheme): on by default, even when the device has system animations turned off. Off shows a still picture instead.
- **Accounts** (⚙ Settings → Account): username + password, no email. Stats, achievements, favorites, claimed themes and redeemed codes sync across devices and add up
  instead of overwriting each other. Syncs on page load, every 3 minutes, and when the tab is hidden or closed. Saves inside games, tab cloak, panic links and the
  chosen color scheme stay in the browser. Logging out clears the account's stats from that browser. A forgotten password needs the recovery code shown at sign-up.
- **Leaderboard** (`leaderboard.html`): top 50 players with accounts by play time, games played, different games, achievements or best streak, plus your own
  place. Each player gets a permanent random name like "Speedy Turquoise Otter"; usernames are never shown or sent to other players. Your row says YOU, and
  ⚙ Settings → Account shows your name. The word lists are in `worker/names.js`; keep new words harmless in any combination.
  Stats are reported by the player's browser, so the server limits how fast they can count on the boards (`confirmed` in `worker/api.js`): play time can't grow faster
  than the real clock, and plays, games, achievements and streaks are held to a normal pace. A new account can bring in at most 1 hour, 20 plays, 10 games,
  12 achievements and a 2-day streak from before it signed up. The stats page always shows the player's own full numbers. Someone could still fake play by leaving
  a script or an open tab running in real time, so keep rewards to fun things like the leaderboard themes, not real prizes.
- **Stats & achievements** (`stats.html`, logic in `js/stats.js`, saved in this browser, plus the player's account if logged in): total play time, time on site, games played, different games tried, most played (by plays or time),
  streaks, longest sitting, play time per category, the achievements you're closest to, and every achievement with progress bars.
  Time ladders start at 10 minutes and double each tier (10m, 20m, 40m, 1h 20m…) for both play time and time on site. Others cover games played, trying games, favorites,
  tab cloaks, themes, panic, about:blank, fullscreen, visit streaks, night owl/early bird and the Christmas theme. A pop-up appears when one unlocks.
  Time only counts while the tab is visible, and only once if GTP is open in two tabs.

## Muting games
MUTE GAME under a game silences only the game, not the rest of the browser. It's remembered for every game (`gtp-mute`).
It works because every game file loads `js/game-mute.js` before anything else. If you add a new game, put this line at the top of its `<head>`, before any `<base>` or other script:
`<script src="../js/game-mute.js"></script>`

## Gamepad error fix
Some game engines check for controllers every frame, and Chrome throws
"Access to the feature gamepad is disallowed by permissions policy" when a frame isn't allowed to.
Every game file has a small `gtp-gamepad-guard` script at the top that turns that error into "no controllers",
the iframes grant `gamepad *`, and `_headers` sets the Permissions-Policy on Cloudflare. If you add a new game,
copy that guard script from any file in `games/` into the new file's `<head>`.

Game files come from the Ultimate Game Stash collection; all games belong to their creators.
