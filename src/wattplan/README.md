# Watt Plan: handover notes

The outage planning game from the design doc (https://claude.ai/artifact/JnfVxBtxRbfWEaiGDcUTKn). You're Blackout
Canyon's outage planner: give each year's jobs a start week on a 52-week calendar without leaving the network one fault
from losing customers, then watch the year play out. Published at `/wattplan/` with its own card on the home page.

## Files
- `engine.js` the game (no page): network, jobs, risk per week, placing rules, the year playing out, scoring, careers.
  `require()`-able in Node; the tests and the page both use it (global `WP`).
- `wp.js` the page: calendar, job cards, sheets, run panel, prompts, report, start page, scoreboard, online saving, tutorial.
- `wp.html` page body, `wp.css` styles on top of Gatekeeper's `base.css`. The start-page cartoon is the home page card art.
- `build.py` writes `wattplan/index.html` and `build/watt-plan.html` (test copy: `window.__wp` hook, live-site links).
- `../tests/wattplan.test.js` bot careers, rules, Guaranteed Standards, the Gatekeeper network, the page, the scoreboard.

## Model (artistic licence)
- Weeks 0–51 from Monday 4 January. Demand at the week's peak = winter peak x `sD(w)` (0.6 in July to 1.0 in January),
  growing 2% a year. Sunny-day solar export = installed x `sS(w)` less 45% of demand.
- Primaries (`SITES0`): two transformers of `F` MW and `X` MW of 11 kV transfer capacity. One transformer out: load
  over `F` is red; load over `X` (+ 4 MW per mobile generator) is amber "at risk". Ties drop 25% when a neighbour also has
  a transformer out. Steve Towers GSP: three SGTs of 55 MW; one out, demand over one SGT plus the interconnectors
  (Ampy Place 20, Watts This 15) is at risk. Neighbours publish weeks they need the link, or have it out.
- Jobs (`JT`): transformer, SGT, 33 kV circuit, protection (transformer out), 11 kV breaker and new connections (use up
  tie capacity), overhead line refurbishment (planned interruption), tree cutting (not Mar–Aug, by end Oct), switchgear
  replacement (years 2 and 4: transformer out, half the ties, cutover interruption), interconnector.
- Crews: 2 a week, 1 in August, none from 20 Dec (Christmas freeze). One contractor crew a week at £30k.
- Cover per job: flexibility £6k/MW-week, solar curtailment £5k/MW-week, mobile generators £15k a week (two in the yard).
  Budget £500k a year for cover, contractors and payments.
- The year: cold snap, heatwave (ratings -10%), storm week (work stops, faults x3), a contractor pulling out, a
  connection date brought forward, a neighbour needing the link, 8–15% overrun chance per job, and seeded fault rolls
  per site per week (only matter while that site is at risk). Decisions pause the year (`S.pending`, `resolve()`).
- Guaranteed Standards (April 2026 amounts): planned interruptions need 2 days' notice; letters go the week before, so a
  job moved into next week pays £40 a home / £80 a business. A fault leaving customers off over 12 hours pays £100 / £195
  plus £45 per further 12 hours (not in a storm week). A spur off 4 times pays £100 each. Simplified: everyone
  interrupted qualifies, and planned interruptions don't count towards the 4.
- Scores (0–100): work (jobs done on time, by importance), customers (minutes lost per customer, planned at half, and
  planned interruptions), risk (MW-weeks at risk x 1.2), cost (vs budget), regulator (missed connection dates,
  Guaranteed Standards failures, essential work and tree cutting left undone). Grade A–E from the average.
- Careers: five years. Unfinished jobs come back next year one star more important, and the kit they were for is
  25% more likely to fail. Today's plan: one year, seed `hashStr('wattplan|day|'+date)`.
- Gatekeeper network: if `localStorage['gk-export']` has `net`, the start page offers it: transformer ratings and peaks
  per substation, Kilowatt Close, SGT ratings from the GSP uprate.

## Online (scoreboard version 33)
Game `wp`: `wp-free` (five years, sum of averages x 20) and `wp-daily-YYYY-MM-DD` (average x 100, seed checked).
Saves under the shared name and PIN (`fc-sync`), Careers columns J and K. Redeploy `Code.gs` as a new version.

## Bot balance (src/tests/wattplan.test.js)
Careful planning (best week + suggested cover) about 8,900; random weeks about 7,100.

## Not built yet
- Running a week of your plan in Losing Control, and booked flexibility showing up in Firm Capacity.
