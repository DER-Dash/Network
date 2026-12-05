# Scoreboard setup

The game stores scores in a Google Sheet through a small Apps Script web app
(`Code.gs` in this folder). One-off setup, about five minutes:

1. Create a new Google Sheet, e.g. "Firm Capacity scores".
2. In the sheet, open **Extensions → Apps Script**.
3. Delete the starter code, paste in everything from `Code.gs`, and save.
4. Click **Deploy → New deployment**. Choose type **Web app**, then set:
   - **Execute as:** Me
   - **Who has access:** Anyone
5. Click **Deploy** and approve the permissions prompt.
6. Copy the **Web app URL** (it ends in `/exec`) and set it as `SCORE_URL`
   near the top of the script in `index.html`.

Scores appear in a **Scores** tab in the sheet. Delete a row there to remove
an entry from the scoreboard.

If you later change `Code.gs`, use **Deploy → Manage deployments → Edit →
New version** so the URL stays the same.

## Updating to version 2 (daily challenge boards and name filter)

`Code.gs` now stores a **Mode** column (free play or the day's challenge),
shows each player's best score only, and rejects rude names. To switch it on:

1. Open the sheet, then **Extensions → Apps Script**.
2. Replace all the code with the new `Code.gs` from this folder and save.
3. Go to **Deploy → Manage deployments**, click the pencil icon on the
   existing deployment, set **Version** to **New version**, and click
   **Deploy**. Don't use **New deployment**, or the URL will change.

Until this is done, the game still works: daily scores go on the free play
board and the daily board shows "coming soon".

## Updating to version 3 (control room game)

Version 3 adds scoreboards for the control room switching game at
`/control-room/`, alongside the generation game. It stores two extra
columns: customers off (MW·min) and switching incidents.

Update it the same way: paste the new `Code.gs` into Apps Script, save, then
**Deploy → Manage deployments → Edit (pencil) → Version: New version →
Deploy**. Until then, the control room game shows its scoreboard as "coming
soon" and players can still carry on after a shift.

## Version 4 (a tab for each game)

Scores are now kept on two tabs: **Scores** for the generation game and
**Control room scores** for the control room game. The new tab is created
automatically the first time someone submits a control room score. Paste in
the new `Code.gs`, save, then **Deploy → Manage deployments → Edit (pencil)
→ Version: New version → Deploy**.

## Version 5 (12-hour control room shift)

The control room game now runs 08:00 to 20:00, so the script accepts a
720-minute full shift for it. Update it the same way: paste, save, then
**Deploy → Manage deployments → Edit (pencil) → New version → Deploy**.

## Feedback emails (version 6)

Both games have a **Feedback** button. Messages are saved on a **Feedback** tab in the
scoreboard spreadsheet and emailed to the Google account that owns the script.

To switch it on:

1. Paste the new `Code.gs` into the Apps Script editor and save.
2. Pick `sendTestFeedbackEmail` in the function list and press **Run**. Allow the
   permission to send email when asked. A test email should arrive.
3. **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy.**
   Keep the same deployment so the web app URL doesn't change.

At most 20 feedback messages are accepted in any 10 minutes, to protect the daily email quota.

## Version 12 (EV evening and the domain lock)

Accepts scores for the new **EV evening** control room shift (`ev`), and only
accepts scores sent from the games on `der-dash.github.io`. Copies of the game
re-hosted on other websites get "Invalid score". Paste in the new `Code.gs`,
save, then **Deploy → Manage deployments → Edit (pencil) → Version: New version
→ Deploy**.

The check uses the website name the game sends with each score, because Apps
Script can't see where a request came from. It stops copies of the game from
posting scores, but someone deliberately faking requests could still get past it.

## Version 13 (Christmas Day)

Accepts scores for the new **Christmas Day** control room shift (`xmas`). Paste in
the new `Code.gs`, save, then **Deploy → Manage deployments → Edit (pencil) →
Version: New version → Deploy**.

## Version 14 (career sync across devices)

Players can save their career with a name and a 4-digit PIN and carry it on another
phone or computer. Careers are kept on a new **Careers** tab, created automatically the
first time someone saves one: one row per name, with the control room and generation
careers in their own columns and a star total for each.

- The PIN is never stored. The sheet only holds a scrambled version of it (a salted
  SHA-256 hash), and the salt is kept in the script's properties, not the sheet.
- Saving merges with what is already there: the best stars for each shift and every
  achievement, so playing on two devices never loses anything.
- Five wrong PINs for a name locks that name for 15 minutes.
- **Forgotten PIN:** delete that player's row on the Careers tab. They can then save
  again under the same name with a new PIN, and their own devices still have their career.

Paste in the new `Code.gs`, save, then **Deploy → Manage deployments → Edit (pencil) →
Version: New version → Deploy**. It is safe to deploy before the game update: scores and
feedback work exactly as before.

## Version 15 (load a saved career)

The game's new **Load a saved career** form asks the scoreboard only to load. If no
career is saved under that name, it now says so instead of saving a new one under a
misspelt name. Paste in the new `Code.gs`, save, then deploy a **New version** as before.

## Updating to version 16 (restarted careers sync between devices)

Version 16 also saves a restarted career (the shift it's on, where it restarted and the
stars earned since), so restarting on one device carries on from the same shift on another.
The newest restart wins. Replace the code with the new `Code.gs`, save, then **Deploy →
Manage deployments → pencil → Version: New version → Deploy** (same URL).

Until this is done, everything else still works, but a restarted career stays on the
device where it was restarted.

## Updating to version 17 (switching errors and getting sacked)

Version 17 also saves each career's switching errors and a generation number. Getting sacked
(a fourth switching error) starts a new generation from nothing, and the newer generation
replaces the old career on every device. Replace the code with the new `Code.gs`, save, then
**Deploy → Manage deployments → pencil → Version: New version → Deploy** (same URL).

Until this is done, being sacked clears the career on the device where it happened, but a
career loaded on another device keeps its old stars.

## Updating to version 18 (The morning after and Black start)

Version 18 accepts scores and career stars for the two new control room shifts, The morning
after ('morning') and Black start ('black'). Replace the code with the new `Code.gs`, save,
then **Deploy → Manage deployments → pencil → Version: New version → Deploy** (same URL).
Until then, the shifts play normally but their scores and stars don't save online.

## Version 19 (new domain)

Also accepts scores and career saves from the game at **www.wattsupelectricity.co.uk**
as well as `der-dash.github.io`. Deploy this before the custom domain goes live,
or scores and career saves will fail on the new address. Paste in the new
`Code.gs`, save, then **Deploy → Manage deployments → Edit (pencil) → Version:
New version → Deploy**.

## Updating to version 21 (Busbar fault)

Version 21 accepts scores and career stars for the Busbar fault control room shift ('busbar').
Replace the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil →
Version: New version → Deploy** (same URL).

## Updating to version 20 (Comms down)

Version 20 accepts scores and career stars for the Comms down control room shift ('comms').
Replace the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil →
Version: New version → Deploy** (same URL).

## Updating to version 22 (Fault Lines daily puzzle)

Version 22 adds the scoreboard for **Fault Lines**' daily puzzle at `/fault-lines/`. Scores go on a new
**Fault Lines scores** tab, created automatically with the first score. Each player's first score of the day
counts, and the script recalculates every score itself. Replace the code with the new `Code.gs`, save, then
**Deploy → Manage deployments → pencil → Version: New version → Deploy** (same URL). Until then the puzzle
plays normally and its scoreboard says "coming soon". Losing Control is unaffected.

## Updating to version 23 (Gatekeeper)

Version 23 adds **Gatekeeper**, the connections planning game at `/gatekeeper/`:

- **Scores** go on a new **Gatekeeper scores** tab, created automatically with the first score. A score is a whole
  ten-year career. The game sends the five scores from each year's report card, and the script works out the
  grades, stars and career score itself (the sum of the yearly averages × 10, up to 10,000). Each player's best
  career counts. There are two boards: free play (`gk-free`) and the week's canyon (`gk-week-<Monday>`), which is
  the same for everyone that week; the script checks its seed. Last week's canyon is still accepted for a week.
- **Saving a game online** uses the same name and PIN as Losing Control. Two new columns on the **Careers** tab,
  added automatically, hold the game in progress (the newest save wins) and the best career score.

Replace the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil → Version: New version →
Deploy** (same URL). Losing Control and Fault Lines are unaffected. Until it is deployed, Gatekeeper plays normally
and its scoreboard says "coming soon".

## Updating to version 24 (Storm Day, exhibition edition)

Version 24 adds the shared leaderboard for **Storm Day**, the exhibition edition at `/storm/` (also run as a
standalone file at a stand). Scores go on a new **Storm Day exhibition scores** tab, created automatically with the
first score: three initials, one board a day, and every score counts (it's an arcade board). The script works the
score out itself from the minutes in each zone and the spend. Each score carries an id, so a stand that resends a
score after its connection drops only saves it once. Scores are also accepted from the standalone file (site `file`).

To remove a score for everyone, delete its row on that tab. Replace the code with the new `Code.gs`, save, then
**Deploy → Manage deployments → pencil → Version: New version → Deploy** (same URL). Until it is deployed, the game
keeps scores on the device that played them and sends them once the new version is live.

## Updating to version 25 (generation shifts on the Storm Day screen)

Version 25 adds the boards for Losing Control's **generation shifts** (Sunny Sunday, Storm day, Cold Thursday), which
now play on the Storm Day screen at `/generation/`. Scores go on a new **Generation shift scores** tab, created
automatically with the first score: one board per day for free play (`gn-free`, career scores too) and one per day for
today's challenge (`gn-daily-YYYY-MM-DD`). Names follow the same rules as Losing Control, and each player's best score
shows on the board. The script works the score out itself from the minutes in each zone and the spend, as for Storm Day.

Replace the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil → Version: New version →
Deploy** (same URL). Until it is deployed, the game keeps scores on the device that played them and sends them once
the new version is live.

## Updating to version 26 (Heatwave and EV evening generation shifts)

Version 26 accepts two more days on the generation shift boards and in generation careers: **Heatwave** (`heat`) and
**EV evening** (`ev`). If you haven't deployed version 25 yet, deploying 26 covers both. Deploy as before (**New
version**, same URL).

## Updating to version 27 (thirteen more generation shift days)

Version 27 accepts the new generation days on the boards and in careers: Bank holiday, Freezing fog, Big match
night, Solar eclipse, Christmas Day, Heat pump cold snap, No-show, Price spike, Budget day, Data centre, Storm
Corrie (two days) and Mystery day. Deploying 27 covers 25 and 26 too. Deploy as before (**New version**, same URL).

## Updating to version 28 (names on the Storm Day board)

Storm Day (`/storm/` and the stand's file) players now type their name, up to 16 characters, instead of three
initials. Names get the same filter as the other games, and a refused name is dropped from the stand's board. Replace
the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil → Version: New version → Deploy**
(same URL). Until then, scores with names wait on the device and are sent once version 28 is live.

## Updating to version 29 (Storm Day live wall and races)

Version 29 adds the live wall for Storm Day: a big screen at the stand (`/storm/wall/`, or `build/storm-wall.html` from
a build) that shows a tile for every game linked to it, with each player's demand line, status and score, plus race
mode. Live games are kept in the script's cache for 15 minutes, not in the sheet, so nothing is stored.

- **Linking devices:** the wall shows a four-letter code. Open Storm Day on a stand device with `?room=CODE` on the
  end of its address (it stays linked for the day), or scan the wall's QR code to play on a phone. Linked games ask
  who's playing first, so the tile has a name.
- **Races:** press **Start a race** on the wall. Every linked device on its start screen asks players to join with
  their name. Press **Go!** and all joined devices count down together and start the same storm. The wall ranks them
  live and shows a podium when everyone's finished. Keyboard on the wall: R starts a race, G is Go, E ends it.

Replace the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil → Version: New version →
Deploy** (same URL). It includes versions 24 and 28.

## Updating to version 31 (levels, stand totals and the flexibility sign-up)

Version 31 backs the exhibition improvements. Replace the code with the new `Code.gs`, save, then **Deploy → Manage
deployments → pencil → Version: New version → Deploy** (same URL). The pre-show check (`/stand/check/`) says which
version is running.

- **Levels:** Storm Day and Power Cut have Easy, Normal and Pro. The level is sent with each score and the server
  multiplies the score the same way the game does (Easy × 0.8, Pro × 1.2). A **Level** column is added to both score
  tabs (old rows count as Normal), and the boards show an Easy or Pro tag.
- **Exhibition plays:** every finished stand game sends an anonymous record (no name): game, level, score, % firm or
  homes kept on, game over or not, MWh of flexibility called (still split by whether all transformers were in, though the game shows one total), what it cost, wall code and game
  length. They go on a new **Exhibition plays** tab. `GET ?game=day` adds them up for the wall's **Today** totals.
- **Flexibility interest:** an optional "send me more" form on the results screen, **off by default** (turn it on in
  a game's staff menu: five quick taps on the logo). It is only saved if the player ticks the consent box, on a new
  **Flexibility interest** tab. Check the consent wording and how the list is kept against UK Power Networks' data
  protection rules before switching it on at an event.

## Updating to version 30 (Power Cut, mixed walls and team games)

Version 30 adds **Power Cut**, the switching exhibition game (`/powercut/`, or `build/power-cut-exhibition.html` from a
build), and widens the live wall:

- **Power Cut scores** go on a new **Power Cut exhibition scores** tab, one board a day (`pc-daily-YYYY-MM-DD`). The
  game sends the customer minutes supplied and lost, the penalty points and whether the network finished back to
  normal; the score is worked out here (customer minutes supplied / 100 − penalties, + 500 for back to normal), and
  refused if the minutes don't add up to the whole shift.
- **The wall shows every game:** Storm Day, Power Cut (a small drawing of the player's network) and the generation
  shifts (`/generation/?room=CODE`). The button under the wall's QR code swaps which game the code opens.
- **Races for a game:** **Start a race ▾** offers a Storm Day race, a Power Cut race or a Power Cut **team game**.
  Devices only join races for the game they're running. Keyboard on the wall: R Storm Day race, P Power Cut race,
  T team game, G Go, E end.
- **Team games:** up to six players join on linked devices or phones. At **Go!** the wall runs one six-feeder network
  and gives each player a patch; they can only switch their own patch, so backfeeding means asking a teammate. About
  once a second the wall posts the game to the script cache and collects each player's commands. This traffic skips
  the script lock (each cache key has one writer), so it doesn't queue behind score saves. The wall itself must stay
  open and online for the whole game; its team results are kept on the wall's screen ("Today's best teams").

Replace the code with the new `Code.gs`, save, then **Deploy → Manage deployments → pencil → Version: New version →
Deploy** (same URL). Older Storm Day games and walls carry on working as before.
