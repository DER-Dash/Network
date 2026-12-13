# Losing Control: source

The game (control room and generation shifts, on one page) is built from the files in this folder.
**Edit these, not the built pages** — `control-room/index.html`, `generation/index.html` and the other
built pages are overwritten by every build.

| File | What it is |
|---|---|
| `game.js` | All game code: network, load flow, faults, switching, crews, scoring, career, tutorial, music. `GAME` is `'cr'` (control room shifts) or `'fc'` (generation shifts), picked when the page loads: `?mode=gen` gives the generation shifts. |
| `body.html` | Page layout: header, panels, dock, feedback form. |
| `game.css` | Styles added on top of the base styles. |
| `base-head.html` | Base `<head>`: fonts, colour tokens (light and dark) and core styles. |
| `pwa.html` | Install-as-an-app button and service worker registration. |
| `gen/` | The generation shifts at `/generation/`: `gen.html` (one file: page and code), built by `gen/build.py` with the Storm Day styles and fonts from `storm/`, so the two always look the same. |
| `storm/` | Storm Day, the exhibition edition at `/storm/`. |
| `powercut/` | Power Cut, the switching exhibition edition at `/powercut/`: `powercut.html` (the page) and `sim.js` (the switching engine and network drawing, also built into the live wall for Power Cut tiles and team games). See below. |
| `wattplan/` | Watt Plan, the outage planning game at `/wattplan/`: `engine.js` (the game), `wp.js` (the page). See `wattplan/README.md`. |
| `build.py` | Builds everything. |
| `tests/` | Headless checks (jsdom). |

## Build

```
python3 src/build.py
```

This writes the GitHub Pages files and standalone copies in `build/`
(ignored by git) that keep the `window.__fc` test hook.

## Domain lock

The published pages live at `www.wattsupelectricity.co.uk` (the `CNAME` file) and only run
there and on `der-dash.github.io`
(and `localhost` for testing).
Anywhere else they show a "play the original" screen. `build.py` switches this on
(`SITE_LOCK`) for the GitHub Pages files only, so the copies in `build/` open anywhere,
including straight from disk. Links inside the published pages are relative, so the
same files work at `der-dash.github.io/Network/` and at the root of the custom domain. Scores carry the site name and the scoreboard rejects
other sites (see `scoreboard/README.md`, version 12).

## Generation shifts (`gen/`)

The eighteen days are data in `DAYS` in `gen/gen.html` (career order in `ORDER`; `ORIG` keeps older careers'
unlocks). Each has demand, sun, wind, faults, risk windows, planned work and curtailment allowances, plus optional
mechanics: `derate` (Heatwave), `surge` (EV evening: the forecast only partly sees it), `spikes` (TV pickups,
King's Speech), `eclipse`, `slow`/`failMul` (Christmas skeleton crews), `flaky` (No-show: a provider that fails
on any call), `market` (Price spike: the battery goes to the market unless armed or called by a deadline, then costs
spike prices), `budget` (Budget day: everything stands down when it's spent), the data centre's flexible connection
(provider `dc`, Data centre day only), the two-day storm (`corrie1` leaves its damage and battery in `fcg-corrie`
for `corrie2`) and Mystery day (`build` returns `over`: random weather, demand and work). They run 05:00–23:00
at 4 game minutes a second (2× and pause in the header). Faults never overlap each other or planned work, and are
moved or cut short if the gas engine and demand response couldn't win them (as in Storm Day); most give a
protection alarm a few minutes before.

**Armed flexibility**: each provider can be armed for an hourly fee (`arm`, £/MW/h). When a transformer trips,
everything armed that helps switches in by itself. While what's armed would keep the remaining transformers inside
their protection limits after a trip, the line is 'covered' (teal): secure, scoring like the firm zone.

Also here: a guided tutorial (`TUT`, Sunny Sunday with no faults), achievements (`ACH`), a daily streak, the
whole-shift debrief chart on the results screen, and career sync by name and PIN (shared `fc-sync` link, game `fc`
careers). Career stars are in `fcg-career`. Scores go to the scoreboard as game `gn` (version 27).
`node tests/gen-shifts.test.js` plays each day with the demo bot and runs the tutorial;
`node tests/gen-scoreboard.test.js` checks the scoreboard. The old diagram version of the generation shifts is
still in `game.js` (`GAME==='fc'`) for the test copy `build/generation.html`, but the published page redirects
`?mode=gen` to `/generation/`.

## Adding a shift

Shifts are data in `SCENARIOS` in `game.js`. `demand` is the curve; an optional
`surge:{start,peak,end,mw,seen}` adds a late peak on top that the look-ahead only sees
the fraction `seen` of (EV evening). `tips:{reason:text}` overrides the shift debrief's
tips for that shift. Add the key to `CR_DAYS` in `scoreboard/Code.gs` so its scores save,
and if it goes in the middle of `CAREER`, also add it to `CAREER_ADDED` so existing
careers keep their unlocks.

## Test

```
cd src/tests && npm install && npm test
node generation-bot.js      # longer: plays the generation game's days with a simple bot
```

## Other assets

`icons/`, `og-image.png`, `control-room/og-image.png`, the manifests and `sw.js`
are edited directly. If you change the icons or offline files, bump `CACHE` in
`sw.js` so installed apps pick them up.

## Scoreboard

`scoreboard/Code.gs` is the Google Apps Script web app behind the scoreboard and
feedback. After changing it, paste it into Apps Script and deploy a **New
version** of the existing deployment (same URL).

© 2026 Steve Backhouse. All rights reserved — see `../LICENSE`.

## Phones (Storm Day and Power Cut)

Both exhibition games fit a phone without scrolling between what you watch and what you tap. Upright (the best way to
play): a compact header, then Storm Day's chart with its five providers as slim rows underneath, or Power Cut's network
two feeders at a time (buttons above it jump between pairs; it still swipes). On its side: Storm Day's chart and providers
side by side; Power Cut's feeders fit across. Tapping Start goes full screen on Android and keeps the phone upright;
iPhones can't do that from the browser, so each game has a manifest (`storm/manifest.webmanifest`,
`powercut/manifest.webmanifest`, edited directly) and opens full screen from Add to Home Screen. A phone held sideways
gets a one-off tip to turn it round.

## Power Cut (`powercut/`)

A stormy evening (16:00–21:00, about four minutes) on Valley Primary's 11 kV network: four feeders of three sections,
with a breaker, two remote switches and normally open points (NOPs) to the next feeder in the middle and at the far end.
Faults trip the breaker (overhead feeders auto-reclose once); fault passage indicators light up to the fault; players
isolate it, restore the rest from the breaker and NOPs (watching each feeder's rating as demand peaks), and send a crew,
who can only repair an isolated section and lock its switches while they work. Interruptions under 3 minutes don't
count. Score: customer minutes supplied / 100, less penalties (300 for closing onto a fault or an overload trip; the
hospital and care home after their grace time), plus 500 for finishing back to normal. Everything is in `sim.js`
(`PC.make`, `step`, `act`, `view`, `draw`, `hint`, and `bot`, which plays the demo and the tests).

Same flow as Storm Day: attract screen, demo, today's board (scoreboard game `pc`, version 30), and wall linking with
`?room=`. The live wall (`storm/wall.html`) also runs **team games**: six feeders, three crews, each player a patch,
the wall as the host (see `scoreboard/README.md`, version 30). The wall's game button (or `?game=se`, `?game=pc`, `?game=all`; kept on that screen) picks which game it's for: with one game it shows only that game's tiles, today's top 10, totals, demo, how-to, code and races. `node tests/powercut.test.js` checks the engine and the
page; `node tests/powercut-scoreboard.test.js` the scoreboard.
