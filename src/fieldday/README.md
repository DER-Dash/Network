# Field Day: handover notes

A Watts Up game where you're the crew, not the control room. Control radios instructions; you drive out to Voltage
Valley's substations and street ring main units and do the work by hand: open the right breaker, lock it off, fit
the Danger notice, prove dead (tester, L1, L2, L3, tester), apply the circuit earth, lock it, fit the Caution notice,
and issue or cancel the Permit to Work. Some of Control's instructions are wrong; the player answers each with
Will do, Say again, or Refuse.

Sources: `fd.html` (page), `fd.js` (game), `fd.css` (on top of Gatekeeper's `base.css`), `art.svg` (start cartoon),
`build.py` (writes `field-day/index.html` and the test copy `build/field-day.html`). Test: `src/tests/field-day.test.js`.

- Modes: Today's shift (four jobs from the date, the same for everyone), Practice (random, checklist hints), and a
  guided first job.
- Jobs: isolate and earth (`iso`), restore after repairs (`rest`), move an open point at a ring main unit (`nop`).
- Control's mistakes (`twist`): `name` (panel number and name don't match: query), `wrongsite` (wrong substation:
  query), `noprove` ("no need to prove it dead": refuse), `permitlive` (permit before the earth: refuse),
  `closepermit` (earth off and close before the permit's cancelled: refuse), `earthedside` (closing a ring switch onto
  a cable under permit: refuse once you see the Caution notice), `backfeed` (hidden: the cable is live from a ring
  main unit left closed at its far end; found only by proving dead, then Stop: tell Control).
- Incidents: a near miss costs 80 points; a dangerous occurrence (earthing live, closing or removing earths under a
  permit, a false permit, closing onto earths) ends the shift, as do three near misses.
- Unlisted while on test; not yet on the home page.
