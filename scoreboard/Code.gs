/**
 * Losing Control scoreboard and feedback (Watts Up), version 7.
 * Version 36: Field Day careers sync too (game 'fd': how far up the ten-shift career, and the best stars on each shift), on
 *   two new columns of the 'Careers' tab, under the same name and PIN as the other games. See fdCareerClean_.
 * Version 35: Field Day's weekly challenge ('fd-week-YYYY-MM-DD', the Monday; seven jobs, the shift ending at 18:00, the seed
 *   checked here) on the same 'Field Day scores' tab. GET ?game=fd&mode=fd-week-YYYY-MM-DD.
 * Version 34: Field Day ('fd'), the crew game. Today's shift only ('fd-daily-YYYY-MM-DD', the seed checked here) on a
 *   'Field Day scores' tab; the board shows each player's best. GET ?game=fd&mode=fd-daily-YYYY-MM-DD. See fdPost_.
 * Version 33: Watt Plan ('wp'), the outage planning game. Scores on a 'Watt Plan scores' tab: mode 'wp-free' (a five-year
 *   career, the sum of five yearly report cards x 20) or 'wp-daily-YYYY-MM-DD' (today's plan: one report card x 100, the
 *   seed checked here). Career saves go in two new Careers columns (J, K) under the same name and PIN. See wpPost_.
 * Version 32: Dual Circuit, two-player Losing Control ('dc'). A relay for two screens in a 4-letter room (type 'relay':
 *   each player posts their messages and gets the other's back; the control engineer posts snapshots of the shift for
 *   the fault-setter), room look-ups (GET ?game=dc&room=ABCD), and a fault-setter scoreboard on a 'Dual Circuit scores'
 *   tab (type 'score'; GET ?game=dc&board=1). The relay lives in the script cache only and skips the lock. See dcRelay_.
 * Version 31: exhibition extras. Storm Day and Power Cut scores carry a level (easy x0.8, normal, pro x1.2) in a new
 *   Level column; anonymous play records ('play', an 'Exhibition plays' tab, no names); opt-in flexibility sign-ups
 *   ('interest', a 'Flexibility interest' tab, only with consent ticked); and day totals for the wall (GET ?game=day).
 * Version 30: Power Cut, the switching exhibition game ('pc'): scores on a 'Power Cut exhibition scores' tab, one board
 *   a day (mode 'pc-daily-YYYY-MM-DD'). The live wall shows Power Cut and generation-shift games too (a 'g' on each
 *   live game), races say which game they're for, and co-op games: the wall runs a shared network and posts its state;
 *   phones read it and post switching commands. Co-op lives in the script cache only, and skips the script lock. See coPost_.
 * Version 29: Storm Day live wall ('se', type 'live' and 'race'). Games linked to a wall (a 4-letter room) send their
 *   progress every few seconds; the wall page shows a tile for each. Race mode: the wall opens a race, players join,
 *   and everyone starts on the same countdown. Kept in the script cache only (nothing in the sheet). See seLive_.
 * Version 28: Storm Day ('se') takes players' names (up to 16 characters) instead of three initials.
 * Version 27: thirteen more generation shift days (bank, fog, match, eclipse, xmas, hpump, noshow, price, budget, dc,
 *   corrie1, corrie2, mystery) on the 'gn' boards and in generation careers.
 * Version 26: two more generation shift days, Heatwave ('heat') and EV evening ('ev'), on the 'gn' boards and in
 *   generation careers.
 * Version 25: Losing Control's generation shifts on the Storm Day screen ('gn') at /generation/. Scores go on a
 *   'Generation shift scores' tab, a board per day (may, storm, jan) and mode ('gn-free', or 'gn-daily-YYYY-MM-DD' for
 *   today's challenge). Names as in the other games; the score is worked out here from the minutes in each zone and
 *   the spend, as for Storm Day. Each player's best score shows on the board. See gnPost_.
 * Version 24: Storm Day, the exhibition edition ('se') at /storm/. Arcade-style scores (three initials) go on a
 *   'Storm Day exhibition scores' tab, one board a day (mode 'se-daily-YYYY-MM-DD'); the score is worked out here from
 *   the minutes in each zone and the spend. Also accepted from the standalone file run at a stand. See sePost_.
 * Version 23: Gatekeeper ('gk'), the connections planning game. Career scores go on a 'Gatekeeper scores' tab
 *   (mode 'gk-free' or 'gk-week-YYYY-MM-DD' for the week's valley, Monday's date): the score is worked out here from
 *   the ten yearly report cards. Career saves (the game in progress) go in two new columns on the Careers tab,
 *   under the same name and PIN as Losing Control. See gkPost_ and gkCareer_.
 * Version 22: Fault Lines daily puzzle ('fl'). Scores go on a 'Fault Lines scores' tab, mode
 *   'fl-daily-YYYY-MM-DD', day = the level set by that date's weekday. Each player's FIRST score of
 *   the day counts (it's one go a day). See flPost_.
 * Version 21: accepts the Busbar fault ('busbar') control room shift.
 * Version 20: accepts the Comms down ('comms') control room shift.
 * Version 19: also accepts scores and careers from www.wattsupelectricity.co.uk (the new domain).
 * Version 18: accepts The morning after ('morning') and Black start ('black') control room shifts.
 * Version 17: careers also keep switching errors ('errs', 'errLog') and a generation number ('gen').
 *   Being sacked starts a new generation from nothing, and a newer generation replaces an older one.
 * Version 16: career sync also keeps a restarted career ('run': the shift it is on, where it
 *   restarted, its stars, and a time t). The newest run wins, and an ended run is kept as {end:true,t}.
 * Version 15: career sync can be asked only to load ({intent:'load'}): an unknown name
 *   then returns error 'none' instead of saving a new career under it.
 * Version 14: career sync. POST {type:'career', game, site, name, pin, career} saves a
 *   player's career on a 'Careers' tab under their name and a 4-digit PIN, merged with
 *   what is already saved there, and returns the merged career. See careerSync_.
 * Version 13: accepts the Christmas Day ('xmas') control room shift.
 * Version 12: accepts the EV evening ('ev') control room shift, and only accepts
 *   scores sent from the games at der-dash.github.io (the 'site' field).
 * Version 11: accepts the Quiet shift ('quiet') control room shift.
 * Version 10: accepts the Storm endurance ('endure') control room shift, which runs
 * 18 hours (06:00 to 24:00).
 * Version 9: accepts the Snow day ('snow') control room shift.
 * Version 8: accepts the Heatwave ('heat') and Grid emergency ('gsp') control room shifts.
 * Version 7: both games now send customers off (ens) and switching incidents,
 * and both scores include them.
 * Version 6 adds player feedback: POST {type:'feedback', game, message, name,
 * contact, context} is saved on a 'Feedback' tab and emailed to the account
 * that owns this script. Run sendTestFeedbackEmail once from the editor to
 * give the script permission to send email.
 * The control room game runs a 12-hour shift (08:00 to 20:00).
 * Each game keeps its scores on its own tab: 'Scores' for the generation
 * game and 'Control room scores' for the control room game.
 * Serves both games: the generation game (game 'fc', the default) and the
 * control room switching game (game 'cr', modes prefixed 'cr-').
 * Google Apps Script web app that stores scores in this spreadsheet.
 *
 * GET  ?day=may|jan|storm&mode=free|daily-YYYY-MM-DD
 *      -> each player's best score for that day and mode, top 50
 * POST {name, day, mode, result, survived, spend, faults, risk, grade}
 *      -> stores the score and returns the player's rank
 *
 * The score is recalculated here from the submitted figures, using the same
 * formula as the game, so the sheet never trusts a score sent by the browser.
 * Rows saved before version 2 have no mode and count as free play.
 */
const VERSION = 36;
// Scores are only accepted from the games on these sites. Apps Script can't see the request's
// origin, so the games send their hostname; copies of the game hosted elsewhere send theirs.
const HOME_SITES = ['der-dash.github.io', 'www.wattsupelectricity.co.uk', 'wattsupelectricity.co.uk'];
const FEEDBACK_SHEET_NAME = 'Feedback';
const FEEDBACK_HEADERS = ['Received', 'Game', 'Name', 'Reply to', 'Feedback', 'Context'];
const SHEET_NAME = 'Scores';
const CR_SHEET_NAME = 'Control room scores';
const sheetFor_ = game => game === 'cr' ? CR_SHEET_NAME : SHEET_NAME;
// generation days: heat and ev since version 26, the rest since version 27
const DAYS = ['may', 'jan', 'storm', 'heat', 'ev', 'bank', 'fog', 'match', 'eclipse', 'xmas', 'hpump', 'noshow', 'price', 'budget', 'dc', 'corrie1', 'corrie2', 'mystery'];
const CR_DAYS = ['quiet', 'jan', 'storm', 'grid', 'mesh', 'heat', 'gsp', 'snow', 'endure', 'ev', 'xmas', 'morning', 'black', 'comms', 'busbar'];
const SHIFT_MINUTES = 1080; // generation game: 05:00 to 23:00
const CR_SHIFT_MINUTES = 720; // control room game: 08:00 to 20:00
const CR_SHIFT_BY_DAY = { endure: 1080 }; // control room shifts of a different length
const HEADERS = ['Submitted', 'Name', 'Day', 'Score', 'Result', 'Minutes on supply',
  'Spend (£)', 'Faults', 'Minutes at risk', 'Grade', 'Mode', 'Customers off (MW·min)', 'Switching incidents'];

// Name filter, kept in ROT13 so the word list isn't plain text in the code.
const r13_ = s => s.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97));
const BAD_SUB = r13_('shpx,fuvg,phag,jnax,gjng,obyybpx,onfgneq,ovgpu,avtt,snttbg,ergneq,juber,fyhg,chffl,anmv,uvgyre,zbgures,nffubyr,nefrubyr,qvyqb,wvmm,fcnfgvp,oryyraq,abapr,cnrqb,crqb').split(',');
const BAD_TOK = r13_('qvpx,pbpx,cevpx,nefr,nff,gvgf,gvg,cvff,penc,xabo,abo,encr,snt,cnxv,pbba,puvax,xvxr,genaal,fcnm,phz,cbea,frk,nany,cbb,gheq').split(',');
function rude_(n) {
  const s = n.toLowerCase().replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o').replace(/[5$]/g, 's').replace(/7/g, 't');
  const flat = s.replace(/[^a-z]/g, '').replace(/scunthorpe|snigger|shiitake|shitake|penistone/g, '');
  if (BAD_SUB.some(w => flat.indexOf(w) >= 0)) return true;
  return s.split(/[^a-z]+/).some(t => BAD_TOK.indexOf(t) >= 0);
}

function sheet_(name) {
  name = name || SHEET_NAME;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
  }
  if (sh.getRange(1, HEADERS.length).getValue() !== HEADERS[HEADERS.length - 1]) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function rows_(name) {
  const sh = sheet_(name);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues();
}

function modeOk_(mode, game) {
  const pre = game === 'cr' ? 'cr-' : '';
  if (mode.indexOf(pre) !== 0) return false;
  mode = mode.slice(pre.length);
  if (mode === 'free') return true;
  const m = /^daily-(\d{4})-(\d{2})-(\d{2})$/.exec(mode);
  if (!m) return false;
  const d = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return Math.abs(Date.now() - d) < 3 * 86400000;
}

function best_(rows, day, mode) {
  const best = {};
  rows.forEach(r => {
    if (r[2] !== day || String(r[10] || 'free') !== mode) return;
    const key = String(r[1]).toLowerCase();
    const at = r[0] instanceof Date ? r[0].toISOString() : String(r[0]);
    const entry = {
      name: String(r[1]), day: r[2], score: Number(r[3]), result: r[4],
      survived: Number(r[5]), spend: Number(r[6]), faults: Number(r[7]),
      risk: Number(r[8]), grade: String(r[9]), at: at
    };
    if (!best[key] || entry.score > best[key].score) best[key] = entry;
  });
  return Object.keys(best).map(k => best[k])
    .sort((a, b) => b.score - a.score || a.at.localeCompare(b.at));
}

/* ---------- Fault Lines daily puzzle (version 22) ----------
 * One puzzle a day, the same for everyone. The level follows the weekday (Mon-Tue Easy, Wed-Thu
 * Medium, Fri-Sun Hard), so a score for the wrong level is refused. The score is recalculated here
 * with the game's formula. Par can't be worked out here, so the first score of the day fixes it and
 * later scores must agree. 'moves' is the result grid as letters: o open, h close that held,
 * c close with nothing new on, t tripped our breaker, n tripped the neighbour, i hint.
 */
const FL_SHEET_NAME = 'Fault Lines scores';
const FL_HEADERS = ['Submitted', 'Name', 'Level', 'Score', 'Grade', 'Steps', 'Par', 'Trips', 'Neighbour trips',
  'Hints', 'Customer minutes lost', 'Found it', 'Isolated', 'Healthy customers left off', 'Mode', 'Moves'];

function flLevelFor_(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const wd = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  return wd === 1 || wd === 2 ? 'easy' : wd === 3 || wd === 4 ? 'medium' : 'hard';
}

function flScore_(x) {
  const d = x.steps - x.par;
  const pts = 1000 + (d < 0 ? -d * 50 : -d * 40) - x.trips * 100 - x.nbTrips * 250 - x.hints * 50 -
    Math.round(x.cml / 500) - (x.correct ? 0 : 400) - (x.iso ? 0 : 200) - Math.round(x.healthyOff / 2);
  return Math.max(0, pts);
}
const flGrade_ = p => p >= 900 ? 'A' : p >= 750 ? 'B' : p >= 600 ? 'C' : p >= 400 ? 'D' : 'E';

function flSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(FL_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(FL_SHEET_NAME);
    sh.appendRow(FL_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, FL_HEADERS.length).setFontWeight('bold');
  }
  return sh;
}

function flRows_(mode) {
  const sh = flSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, FL_HEADERS.length).getValues()
    .filter(r => String(r[14]) === mode)
    .map(r => ({ name: String(r[1]), level: String(r[2]), score: Number(r[3]), grade: String(r[4]), steps: Number(r[5]),
      par: Number(r[6]), trips: Number(r[7]) + Number(r[8]), correct: r[11] === true || r[11] === 'TRUE' || r[11] === 'yes',
      at: r[0] instanceof Date ? r[0].toISOString() : String(r[0]) }));
}

// one go a day: each player's earliest score counts
function flBoard_(rows) {
  const first = {};
  rows.forEach(x => { const k = x.name.toLowerCase(); if (!first[k] || x.at < first[k].at) first[k] = x; });
  return Object.keys(first).map(k => first[k]).sort((a, b) => b.score - a.score || a.at.localeCompare(b.at));
}

const flModeOk_ = mode => /^fl-daily-\d{4}-\d{2}-\d{2}$/.test(mode) && modeOk_(mode.slice(3), 'fc');

function flPost_(d, name) {
  const mode = String(d.mode || '');
  if (!name || !flModeOk_(mode)) return json_({ ok: false, error: 'Invalid score' });
  const int = (v, lo, hi) => { const n = Math.round(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : null; };
  const moves = String(d.moves || '');
  const x = { steps: int(d.steps, 0, 300), par: int(d.par, 1, 80), trips: int(d.trips, 0, 80), nbTrips: int(d.nbTrips, 0, 80),
    hints: int(d.hints, 0, 100), cml: int(d.cml, 0, 1e8), healthyOff: int(d.healthyOff, 0, 100000),
    correct: d.correct === true, iso: d.iso === true };
  const count = c => moves.split(c).length - 1, ops = moves.replace(/i/g, '').length;
  const valid = d.day === flLevelFor_(mode.slice(9)) && /^[ohctni]{1,300}$/.test(moves) &&
    ['steps', 'par', 'trips', 'nbTrips', 'hints', 'cml', 'healthyOff'].every(k => x[k] !== null) &&
    count('t') === x.trips && count('n') === x.nbTrips && count('i') === x.hints && x.steps >= ops && x.steps <= ops * 2;
  if (!valid) return json_({ ok: false, error: 'Invalid score' });
  const rows = flRows_(mode);
  if (rows.length && rows.some(r => r.par !== x.par)) return json_({ ok: false, error: 'Invalid score' });
  const score = flScore_(x), grade = flGrade_(score);
  flSheet_().appendRow([new Date(), name, d.day, score, grade, x.steps, x.par, x.trips, x.nbTrips, x.hints, x.cml,
    x.correct, x.iso, x.healthyOff, mode, moves]);
  const board = flBoard_(flRows_(mode)), i = board.findIndex(r => r.name.toLowerCase() === name.toLowerCase());
  const mine = board[i];
  return json_({ ok: true, version: VERSION, name: name, score: mine.score, rank: i + 1, total: board.length,
    repeat: mine.score !== score || rows.some(r => r.name.toLowerCase() === name.toLowerCase()) });
}

/* ---------- Gatekeeper (version 23) ----------
 * A ten-year career, one year a round. The game sends the five scores (0-100) from each year's report card;
 * the average of a year sets its grade, and the career score is the sum of the yearly averages x 10 (up to 10,000).
 * The week's valley is the same for everyone that week: its seed is a hash of the Monday, checked here.
 */
const GK_SHEET_NAME = 'Gatekeeper scores';
const GK_HEADERS = ['Submitted', 'Name', 'Mode', 'Score', 'Grade', 'Stars', 'Connections', 'Security', 'Curtailment',
  'Cost', 'Regulator', 'Yearly grades', 'Seed'];
const GK_KEYS = ['conn', 'sec', 'curt', 'cost', 'reg'];
const gkGrade_ = x => x >= 85 ? 'A' : x >= 70 ? 'B' : x >= 55 ? 'C' : x >= 40 ? 'D' : 'E';
const gkStars_ = g => ({ A: 3, B: 2, C: 1 })[g] || 0;
function gkHash_(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const gkWeekSeed_ = monday => gkHash_('gatekeeper|week|' + monday);
function gkModeOk_(mode) {
  if (mode === 'gk-free') return true;
  const m = /^gk-week-(\d{4})-(\d{2})-(\d{2})$/.exec(mode);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  // a Monday, and recent: a career takes a while, so last week's valley is still accepted
  return d.getUTCDay() === 1 && d.getTime() <= Date.now() + 86400000 && Date.now() - d.getTime() < 15 * 86400000;
}
function gkSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(GK_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(GK_SHEET_NAME);
    sh.appendRow(GK_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, GK_HEADERS.length).setFontWeight('bold');
  }
  return sh;
}
function gkRows_(mode) {
  const sh = gkSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, GK_HEADERS.length).getValues()
    .filter(r => String(r[2]) === mode)
    .map(r => ({ name: String(r[1]), score: Number(r[3]), grade: String(r[4]), stars: Number(r[5]), years: String(r[11]),
      at: r[0] instanceof Date ? r[0].toISOString() : String(r[0]) }));
}
// each player's best career
function gkBoard_(rows) {
  const best = {};
  rows.forEach(x => { const k = x.name.toLowerCase(); if (!best[k] || x.score > best[k].score) best[k] = x; });
  return Object.keys(best).map(k => best[k]).sort((a, b) => b.score - a.score || a.at.localeCompare(b.at));
}
function gkPost_(d, name) {
  const mode = String(d.mode || '');
  if (!name || !gkModeOk_(mode)) return json_({ ok: false, error: 'Invalid score' });
  const seed = Math.round(Number(d.seed));
  if (mode !== 'gk-free' && seed !== gkWeekSeed_(mode.slice(8))) return json_({ ok: false, error: 'Invalid score' });
  const years = Array.isArray(d.years) ? d.years : [];
  if (years.length !== 10) return json_({ ok: false, error: 'Invalid score' });
  const sc = [];
  for (let i = 0; i < 10; i++) {
    const y = years[i] || {}, row = {};
    for (const k of GK_KEYS) { const v = Number(y[k]); if (!isFinite(v) || v < 0 || v > 100) return json_({ ok: false, error: 'Invalid score' }); row[k] = v; }
    sc.push(row);
  }
  const avgs = sc.map(y => GK_KEYS.reduce((t, k) => t + y[k], 0) / 5), grades = avgs.map(gkGrade_);
  const score = Math.round(avgs.reduce((a, b) => a + b, 0) * 10), grade = gkGrade_(avgs.reduce((a, b) => a + b, 0) / 10);
  const stars = grades.reduce((t, g) => t + gkStars_(g), 0);
  const mean = k => Math.round(sc.reduce((t, y) => t + y[k], 0) / 10);
  gkSheet_().appendRow([new Date(), name, mode, score, grade, stars, mean('conn'), mean('sec'), mean('curt'), mean('cost'), mean('reg'),
    grades.join(''), isFinite(seed) ? seed : '']);
  const board = gkBoard_(gkRows_(mode)), i = board.findIndex(r => r.name.toLowerCase() === name.toLowerCase());
  return json_({ ok: true, version: VERSION, name: name, score: score, grade: grade, stars: stars, best: board[i].score, rank: i + 1, total: board.length });
}

/* ---------- Watt Plan ('wp', version 33): the outage planning game ----------
 * The game sends the five scores (0 to 100) from each yearly report card: work, customers, risk, cost, regulator.
 * The score is worked out here: a five-year career ('wp-free') is the sum of the yearly averages x 20; today's plan
 * ('wp-daily-YYYY-MM-DD', one year, the same jobs and events for everyone) is the average x 100. Both up to 10,000.
 * Every finished game is saved; the board shows each player's best.
 */
const WP_SHEET_NAME = 'Watt Plan scores';
const WP_HEADERS = ['Submitted', 'Name', 'Mode', 'Score', 'Grade', 'Stars', 'Work', 'Customers', 'Risk', 'Cost', 'Regulator',
  'Grades', 'Seed', 'Gatekeeper network'];
const WP_KEYS = ['work', 'cust', 'risk', 'cost', 'reg'];
const wpDaySeed_ = day => gkHash_('wattplan|day|' + day);
function wpModeOk_(mode) {
  if (mode === 'wp-free') return true;
  const m = /^wp-daily-(\d{4})-(\d{2})-(\d{2})$/.exec(mode);
  if (!m) return false;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  // today's plan, or yesterday's finished a little late (UK days, so allow a day either side)
  return Math.abs(Date.now() - t) < 2.5 * 86400000;
}
function wpSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(WP_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(WP_SHEET_NAME);
    sh.appendRow(WP_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, WP_HEADERS.length).setFontWeight('bold');
  }
  return sh;
}
function wpRows_(mode) {
  const sh = wpSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, WP_HEADERS.length).getValues()
    .filter(r => String(r[2]) === mode)
    .map(r => ({ name: String(r[1]), score: Number(r[3]), grade: String(r[4]), stars: Number(r[5]), years: String(r[11]),
      at: r[0] instanceof Date ? r[0].toISOString() : String(r[0]) }));
}
const wpBoard_ = rows => gkBoard_(rows);
function wpPost_(d, name) {
  const mode = String(d.mode || '');
  if (!name || !wpModeOk_(mode)) return json_({ ok: false, error: 'Invalid score' });
  const daily = mode !== 'wp-free', n = daily ? 1 : 5, seed = Math.round(Number(d.seed));
  if (daily && seed !== wpDaySeed_(mode.slice(9))) return json_({ ok: false, error: 'Invalid score' });
  const years = Array.isArray(d.years) ? d.years : [];
  if (years.length !== n) return json_({ ok: false, error: 'Invalid score' });
  const sc = [];
  for (let i = 0; i < n; i++) {
    const y = years[i] || {}, row = {};
    for (const k of WP_KEYS) { const v = Number(y[k]); if (!isFinite(v) || v < 0 || v > 100) return json_({ ok: false, error: 'Invalid score' }); row[k] = v; }
    sc.push(row);
  }
  const avgs = sc.map(y => WP_KEYS.reduce((t, k) => t + y[k], 0) / 5), grades = avgs.map(gkGrade_);
  const sum = avgs.reduce((a, b) => a + b, 0), score = Math.round(sum * (daily ? 100 : 20)), grade = gkGrade_(sum / n);
  const stars = grades.reduce((t, g) => t + gkStars_(g), 0);
  const mean = k => Math.round(sc.reduce((t, y) => t + y[k], 0) / n);
  wpSheet_().appendRow([new Date(), name, mode, score, grade, stars, mean('work'), mean('cust'), mean('risk'), mean('cost'), mean('reg'),
    grades.join(''), isFinite(seed) ? seed : '', d.gk ? 'yes' : '']);
  const board = wpBoard_(wpRows_(mode)), i = board.findIndex(r => r.name.toLowerCase() === name.toLowerCase());
  return json_({ ok: true, version: VERSION, name: name, score: score, grade: grade, stars: stars, best: board[i].score, rank: i + 1, total: board.length });
}
// Watt Plan's save: the same shape as Gatekeeper's (the game in progress and the best career), up to year 5
function wpClean_(c) {
  const out = { save: '', t: 0, best: null };
  if (!c || typeof c !== 'object') return out;
  const save = typeof c.save === 'string' ? c.save : '';
  if (save && save.length <= GK_SAVE_MAX) {
    try { const g = JSON.parse(save); if (g && typeof g === 'object' && g.year >= 1 && g.year <= 5) { out.save = save; out.t = Math.max(0, Math.round(Number(c.t) || 0)); } } catch (err) { }
  }
  const b = c.best && typeof c.best === 'object' ? c.best : null;
  if (b) { const sc = Math.round(Number(b.score)); if (isFinite(sc) && sc >= 0 && sc <= 10000) out.best = { score: sc, grade: gkGrade_(sc / 100), stars: Math.max(0, Math.min(15, Math.round(Number(b.stars) || 0))) }; }
  return out;
}

/* ---------- Storm Day, exhibition edition (version 24) ----------
 * One 15-hour shift (07:00 to 22:00, 900 minutes). The game sends the minutes spent in each zone and the spend;
 * the score is worked out here: 10 points a minute in the firm zone, -10 at risk, -20 overloaded, -50 in the dark,
 * less spend / 25, and -2,000 if all three transformers tripped (game over, which ends the shift early).
 * Every score counts (it's an arcade board, and people share names), but each one is sent
 * with an id, so a score the stand sends twice (a retry after the connection dropped) is only saved once.
 * The stand can run the game from a file with no website, so 'file' is accepted as its site.
 */
const SE_SHEET_NAME = 'Storm Day exhibition scores';
const SE_HEADERS = ['Submitted', 'Name', 'Mode', 'Score', 'Grade', 'In firm zone %', 'Firm minutes', 'At risk minutes',
  'Overloaded minutes', 'Dark minutes', 'Spend (£)', 'Game over', 'Id', 'Played at', 'Site', 'Level'];
// Levels (version 31): easy scores count 0.8, pro 1.2.
const LEVELS = { easy: 0.8, normal: 1, pro: 1.2 };
const levelOf_ = v => LEVELS[v] ? v : 'normal';
// a sheet made before a column was added gets its header
function headersUp_(sh, H) { if (sh.getLastColumn() < H.length) sh.getRange(1, 1, 1, H.length).setValues([H]).setFontWeight('bold'); return sh; }
const SE_SHIFT = 900;
const SE_SITES = HOME_SITES.concat(['file', 'localhost']);
const seGrade_ = (pct, over) => over ? 'E' : pct >= 97 ? 'A' : pct >= 90 ? 'B' : pct >= 80 ? 'C' : pct >= 65 ? 'D' : 'E';
const seModeOk_ = mode => /^se-daily-\d{4}-\d{2}-\d{2}$/.test(mode) && modeOk_(mode.slice(3), 'fc');
function seSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SE_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SE_SHEET_NAME);
    sh.appendRow(SE_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, SE_HEADERS.length).setFontWeight('bold');
  }
  return headersUp_(sh, SE_HEADERS);
}
function seRows_(mode) {
  const sh = seSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, SE_HEADERS.length).getValues()
    .filter(r => String(r[2]) === mode)
    .map(r => ({ id: String(r[12]), name: String(r[1]), score: Number(r[3]), grade: String(r[4]), firm: Number(r[5]),
      t: Number(r[13]) || (r[0] instanceof Date ? r[0].getTime() : 0), level: String(r[15] || 'normal') }));
}
const seBoard_ = rows => rows.slice().sort((a, b) => b.score - a.score || a.t - b.t);
function sePost_(d) {
  if (SE_SITES.indexOf(String(d.site || '').toLowerCase()) < 0) return json_({ ok: false, error: 'site' });
  // Letters, numbers, spaces and a little punctuation, as for the other games (no '=' formulas), up to 16 characters
  const name = String(d.name || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (name.length >= 2 && rude_(name)) return json_({ ok: false, error: 'name' });
  const mode = String(d.mode || ''), id = String(d.id || '');
  if (name.length < 2 || !seModeOk_(mode) || !/^[a-z0-9]{6,20}$/.test(id)) return json_({ ok: false, error: 'Invalid score' });
  const int = v => { const n = Math.round(Number(v)); return isFinite(n) && n >= 0 ? n : -1; };
  const firm = int(d.firm), risk = int(d.risk), over = int(d.over), dark = int(d.dark), spend = int(d.spend), go = d.gameover === true;
  const mins = firm + risk + over + dark;
  const valid = [firm, risk, over, dark, spend].every(n => n >= 0) && spend < 1000000 &&
    (go ? mins > 0 && mins <= SE_SHIFT : mins === SE_SHIFT);
  if (!valid) return json_({ ok: false, error: 'Invalid score' });
  const rows = seRows_(mode), dup = rows.find(r => r.id === id);
  const lv = levelOf_(d.level);
  const score = dup ? dup.score : Math.max(0, Math.round((firm * 10 - risk * 10 - over * 20 - dark * 50 - spend / 25 - (go ? 2000 : 0)) * LEVELS[lv]));
  const pct = Math.round(firm / (go ? SE_SHIFT : mins) * 100), t = Math.round(Number(d.t)) || Date.now();
  if (!dup) seSheet_().appendRow([new Date(), name, mode, score, seGrade_(pct, go), pct, firm, risk, over, dark, spend, go ? 'yes' : 'no', id, t,
    String(d.site || '').toLowerCase(), lv]);
  const board = seBoard_(dup ? rows : rows.concat([{ id, score, t }])), rank = board.findIndex(r => r.id === id) + 1;
  return json_({ ok: true, version: VERSION, name: name, score: score, rank: rank, total: board.length, repeat: !!dup });
}

/* ---------- Generation shifts ('gn', version 25): the Storm Day screen, 05:00 to 23:00, three days ---------- */
const GN_SHEET_NAME = 'Generation shift scores';
const GN_HEADERS = ['Submitted', 'Name', 'Day', 'Mode', 'Score', 'Grade', 'In firm zone %', 'Firm minutes', 'At risk minutes',
  'Overloaded minutes', 'Dark minutes', 'Spend (£)', 'Game over', 'Id', 'Time', 'Site'];
const GN_SHIFT = 1080;
const gnModeOk_ = mode => mode === 'gn-free' || (/^gn-daily-\d{4}-\d{2}-\d{2}$/.test(mode) && modeOk_(mode.slice(3), 'fc'));
function gnSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(GN_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(GN_SHEET_NAME);
    sh.getRange('B:B').setNumberFormat('@');
    sh.appendRow(GN_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, GN_HEADERS.length).setFontWeight('bold');
  }
  return sh;
}
function gnRows_(day, mode) {
  const sh = gnSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, GN_HEADERS.length).getValues()
    .filter(r => String(r[2]) === day && String(r[3]) === mode)
    .map(r => ({ id: String(r[13]), name: String(r[1]), score: Number(r[4]), grade: String(r[5]), firm: Number(r[6]),
      t: Number(r[14]) || (r[0] instanceof Date ? r[0].getTime() : 0) }));
}
// each player's best score, highest first (the earlier score wins a tie)
function gnBoard_(rows) {
  const best = {};
  rows.forEach(r => { const k = r.name.toLowerCase(), b = best[k]; if (!b || r.score > b.score || (r.score === b.score && r.t < b.t)) best[k] = r; });
  return Object.keys(best).map(k => best[k]).sort((a, b) => b.score - a.score || a.t - b.t);
}
function gnPost_(d, name) {
  const day = DAYS.indexOf(d.day) >= 0 ? d.day : null, mode = String(d.mode || ''), id = String(d.id || '');
  if (!name || !day || !gnModeOk_(mode) || !/^[a-z0-9]{6,20}$/.test(id)) return json_({ ok: false, error: 'Invalid score' });
  const int = v => { const n = Math.round(Number(v)); return isFinite(n) && n >= 0 ? n : -1; };
  const firm = int(d.firm), risk = int(d.risk), over = int(d.over), dark = int(d.dark), spend = int(d.spend), go = d.gameover === true;
  const mins = firm + risk + over + dark;
  const valid = [firm, risk, over, dark, spend].every(n => n >= 0) && spend < 1000000 &&
    (go ? mins > 0 && mins <= GN_SHIFT : mins === GN_SHIFT);
  if (!valid) return json_({ ok: false, error: 'Invalid score' });
  const rows = gnRows_(day, mode), dup = rows.find(r => r.id === id);
  const score = dup ? dup.score : Math.max(0, Math.round(firm * 10 - risk * 10 - over * 20 - dark * 50 - spend / 25 - (go ? 2000 : 0)));
  const pct = Math.round(firm / (go ? GN_SHIFT : mins) * 100), t = Math.round(Number(d.t)) || Date.now();
  if (!dup) gnSheet_().appendRow([new Date(), name, day, mode, score, seGrade_(pct, go), pct, firm, risk, over, dark, spend, go ? 'yes' : 'no', id, t,
    String(d.site || '').toLowerCase()]);
  const board = gnBoard_(dup ? rows : rows.concat([{ id, name, score, t }])), rank = board.findIndex(r => r.name.toLowerCase() === name.toLowerCase()) + 1;
  return json_({ ok: true, version: VERSION, name: name, score: score, rank: rank, total: board.length, repeat: !!dup });
}

/* ---------- Storm Day live wall and races (version 29) ----------
 * Live games live in the script cache, not the sheet: a key per player ('sel:ROOM:id', kept 15 minutes) and a list of
 * the room's player ids ('sel:ROOM'). The race is one key per room ('ser:ROOM'): idle, open (taking players), go (with
 * the start time, a few seconds ahead so every device can count down together) or done. Each new race has a number
 * (seq), so a device only starts the race it joined. Rooms are four letters; anyone with the code can use the wall.
 */
const SE_LIVE_TTL = 900;
const seRoomOk_ = r => /^[A-Z]{4}$/.test(r);
function seCache_() { return CacheService.getScriptCache(); }
function seRace_(room) { try { return JSON.parse(seCache_().get('ser:' + room) || 'null') || { state: 'idle', seq: 0 }; } catch (e) { return { state: 'idle', seq: 0 }; } }
function seLivePlayers_(room) {
  const c = seCache_(); let ids = [];
  try { ids = JSON.parse(c.get('sel:' + room) || '[]'); } catch (e) { ids = []; }
  if (!ids.length) return [];
  const got = c.getAll(ids.map(id => 'sel:' + room + ':' + id)), now = Date.now();
  return ids.map(id => { try { return JSON.parse(got['sel:' + room + ':' + id] || 'null'); } catch (e) { return null; } })
    .filter(x => x && now - x.seen < SE_LIVE_TTL * 1000);
}
function seLive_(d) {
  const room = String(d.room || ''), id = String(d.id || '');
  if (!seRoomOk_(room) || !/^[a-z0-9]{6,20}$/.test(id)) return json_({ ok: false, error: 'room' });
  let name = String(d.name || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (!name || rude_(name)) name = 'Player';
  const num = (v, lo, hi) => { const n = Math.round(Number(v)); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0; };
  const arr = (a, n, lo, hi) => (Array.isArray(a) ? a : []).slice(0, n).map(v => num(v, lo, hi));
  const state = ['ready', 'play', 'over', 'done', 'quit'].indexOf(d.state) >= 0 ? d.state : 'play';
  const x = { id, name, state, race: num(d.race, 0, 1e6), t: num(d.t, 0, 1440), score: num(d.score, -100000, 100000), firm: num(d.firm, 0, 100),
    net: num(d.net, -400, 400), n: num(d.n, 0, 3), zone: ['ok', 'warn', 'alarm', 'dark'].indexOf(d.zone) >= 0 ? d.zone : 'ok',
    h: arr(d.h, 200, -250, 250), hn: String(d.hn || '').replace(/[^0-3]/g, '').slice(0, 200), hz: String(d.hz || '').replace(/[^owad]/g, '').slice(0, 200),
    fc: arr(d.fc, 200, -250, 250), fn: String(d.fn || '').replace(/[^0-3]/g, '').slice(0, 200),
    marks: (Array.isArray(d.marks) ? d.marks : []).slice(-12).map(m => [num(m && m[0], 0, 1440), String((m && m[1]) || '').replace(/[<>&"]/g, '').slice(0, 24)]),
    msg: String(d.msg || '').replace(/[<>&"]/g, '').slice(0, 160), seen: Date.now() };
  // version 30: which game (Storm Day 'se', Power Cut 'pc', a generation shift 'gn', or a co-op player 'coop')
  x.g = ['se', 'pc', 'gn', 'coop'].indexOf(d.g) >= 0 ? d.g : 'se';
  if (x.g === 'pc' && d.nw && typeof d.nw === 'object') {
    const N = d.nw;
    x.nw = { live: String(N.live || '').replace(/[^0-9,-]/g, '').slice(0, 80), sw: String(N.sw || '').replace(/[^01]/g, '').slice(0, 40),
      fl: String(N.fl || '').replace(/[^01]/g, '').slice(0, 40), ld: arr(N.ld, 6, 0, 400), ff: String(N.ff || '').replace(/[^frf-]/g, '').slice(0, 18),
      off: num(N.off, 0, 100000), cml: num(N.cml, 0, 10000000) };
  }
  if (x.g === 'gn') { x.t0 = num(d.t0, 0, 1440); x.t1 = num(d.t1, 0, 1440); x.R = num(d.R, 10, 200);
    x.day = String(d.day || '').replace(/[^\p{L}\p{N} '’.-]/gu, '').slice(0, 24); }
  const c = seCache_();
  c.put('sel:' + room + ':' + id, JSON.stringify(x), SE_LIVE_TTL);
  let ids = [];
  try { ids = JSON.parse(c.get('sel:' + room) || '[]'); } catch (e) { ids = []; }
  if (ids.indexOf(id) < 0) { ids.push(id); ids = ids.slice(-40); c.put('sel:' + room, JSON.stringify(ids), SE_LIVE_TTL); }
  return json_({ ok: true, now: Date.now(), race: seRace_(room) });
}
function seRaceSet_(d) {
  const room = String(d.room || '');
  if (!seRoomOk_(room)) return json_({ ok: false, error: 'room' });
  const r = seRace_(room), now = Date.now();
  if (d.action === 'open') { r.state = 'open'; r.seq = (r.seq || 0) + 1; r.at = 0; r.opened = now;
    r.g = ['se', 'pc', 'coop'].indexOf(d.g) >= 0 ? d.g : 'se'; }
  else if (d.action === 'go' && r.state === 'open') { r.state = 'go'; r.at = now + 9000; }
  else if (d.action === 'end') { r.state = 'done'; r.ended = now; }
  else if (d.action === 'clear') {// clear the wall: forget the room's live games
    seCache_().remove('sel:' + room); r.state = 'idle'; }
  seCache_().put('ser:' + room, JSON.stringify(r), 21600);
  return json_({ ok: true, now: now, race: r });
}

/* ---------- Co-op games (version 30) ----------
 * The wall runs the game. Every second or so it posts the state ('cos:ROOM') with the ids of the team, and gets back
 * each player's commands. A phone posts its own list of commands ('coc:ROOM:id', numbered, the last 20) and reads the
 * state with GET ?game=se&coop=ROOM. Each key has one writer, so none of this needs the script lock.
 */
const CO_TTL = 900, coIdOk_ = id => /^[a-z0-9]{6,20}$/.test(String(id || ''));
function coPost_(d) {
  const room = String(d.room || '');
  if (!seRoomOk_(room)) return json_({ ok: false, error: 'room' });
  const c = seCache_();
  if (d.action === 'state') {
    const st = JSON.stringify(d.st || null);
    if (st.length > 90000) return json_({ ok: false, error: 'size' });
    c.put('cos:' + room, st, CO_TTL);
    const ids = (Array.isArray(d.ids) ? d.ids : []).filter(coIdOk_).slice(0, 8);
    const got = ids.length ? c.getAll(ids.map(id => 'coc:' + room + ':' + id)) : {}, cmds = {};
    ids.forEach(id => { try { const v = JSON.parse(got['coc:' + room + ':' + id] || 'null'); if (v) cmds[id] = v; } catch (e) { } });
    return json_({ ok: true, now: Date.now(), cmds: cmds });
  }
  if (d.action === 'cmd') {
    if (!coIdOk_(d.id)) return json_({ ok: false, error: 'id' });
    const n = (v, lo, hi) => { const x = Math.round(Number(v)); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo; };
    const cmds = (Array.isArray(d.cmds) ? d.cmds : []).slice(-20).map(x => x && x.op === 'crew' ? { n: n(x.n, 0, 1e6), op: 'crew', s: n(x.s, 0, 30) } :
      x && x.op === 'tog' && /^(cb\d|s\d[12]|m\d|e\d)$/.test(String(x.k)) ? { n: n(x.n, 0, 1e6), op: 'tog', k: String(x.k) } : null).filter(Boolean);
    const name = String(d.name || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
    c.put('coc:' + room + ':' + d.id, JSON.stringify({ seq: n(d.seq, 0, 1e6), name: name, cmds: cmds, seen: Date.now() }), CO_TTL);
    return json_({ ok: true, now: Date.now() });
  }
  return json_({ ok: false, error: 'action' });
}

/* ---------- Dual Circuit, two-player Losing Control (version 32) ----------
 * The same logic as dcCore in src/duel.js (which runs it in the browser for two-tab testing): keep them in step.
 * Each room has a box per role ('dcb:ROOM:ce', 'dcb:ROOM:fs') written only by that player: name, last seen and their
 * last 40 messages, each numbered n (rising). A post adds the sender's new messages and returns the other player's
 * messages after 'ack'. The room's settings ('dcc:ROOM') are set by the player who made it; the control engineer's
 * snapshot ('dcs:ROOM') goes back to the fault-setter. A role is taken while its device was seen in the last 15 s.
 */
const DC_TTL = 21600, DC_TAKEN = 15000, DC_SHIFTS = ['storm', 'snow', 'jan'], DC_BUDGETS = { 8: 1, 12: 1, 16: 1 }, DC_SHEET = 'Dual Circuit scores';
const dcName_ = s => String(s || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
function dcCfgClean_(c, id) {
  const n = v => Math.round(Number(v)) || 0;
  return { by: id, key: DC_SHIFTS.indexOf(c.key) >= 0 ? c.key : DC_SHIFTS[0], seed: n(c.seed) | 0, mode: c.mode === 'trainer' ? 'trainer' : 'versus',
    budget: DC_BUDGETS[n(c.budget)] ? n(c.budget) : 12, first: c.first === 'fs' ? 'fs' : 'ce', g: Math.max(1, n(c.g) || 1) };
}
function dcRead_(C, k) { try { return JSON.parse(C.get(k) || 'null'); } catch (e) { return null; } }
function dcRelay_(d, now) {
  const C = seCache_(), room = String(d.room || ''), role = String(d.role || ''), id = String(d.id || '');
  now = now || Date.now();
  if (!/^[A-Z]{4}$/.test(room)) return { ok: false, error: 'room' };
  if (role !== 'ce' && role !== 'fs') return { ok: false, error: 'role' };
  if (!/^[a-z0-9]{6,20}$/.test(id)) return { ok: false, error: 'id' };
  const bk = 'dcb:' + room + ':' + role;
  let b = dcRead_(C, bk);
  if (b && b.id !== id && now - (b.seen || 0) < DC_TAKEN) return { ok: false, error: 'taken' };
  if (!b || b.id !== id) b = { id: id, msgs: [], top: 0 };
  b.name = dcName_(d.name); b.seen = now;
  (Array.isArray(d.msgs) ? d.msgs : []).slice(0, 20).forEach(x => { const n = Number(x && x.n); if (!(n > b.top) || JSON.stringify(x).length > 80000) return; b.top = n; b.msgs.push(x); });
  b.msgs = b.msgs.slice(-40); let js = JSON.stringify(b); while (js.length > 90000 && b.msgs.length) { b.msgs.shift(); js = JSON.stringify(b); }
  C.put(bk, js, DC_TTL);
  let cfg = dcRead_(C, 'dcc:' + room);
  if (d.cfg && typeof d.cfg === 'object' && (!cfg || cfg.by === id)) { cfg = dcCfgClean_(d.cfg, id); C.put('dcc:' + room, JSON.stringify(cfg), DC_TTL); }
  if (role === 'ce' && typeof d.snap === 'string' && d.snap.length <= 95000) C.put('dcs:' + room, d.snap, DC_TTL);
  const o = dcRead_(C, 'dcb:' + room + ':' + (role === 'ce' ? 'fs' : 'ce')), ack = Number(d.ack) || 0;
  const r = { ok: true, now: now, cfg: cfg, other: o ? { name: o.name, seen: o.seen, msgs: o.msgs.filter(x => x.n > ack) } : null };
  if (role === 'fs') r.snap = C.get('dcs:' + room) || null;
  return r;
}
function dcInfo_(room, now) {
  const C = seCache_();now = now || Date.now();
  if (!/^[A-Z]{4}$/.test(room)) return { ok: false, error: 'room' };
  const who = r => { const b = dcRead_(C, 'dcb:' + room + ':' + r); return b ? { name: b.name, seen: b.seen, id: b.id } : null; };
  return { ok: true, now: now, cfg: dcRead_(C, 'dcc:' + room), ce: who('ce'), fs: who('fs') };
}
function dcSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();let sh = ss.getSheetByName(DC_SHEET);
  if (!sh) { sh = ss.insertSheet(DC_SHEET); sh.appendRow(['Submitted', 'Name', 'Score', 'Shift', 'Budget', 'Customer minutes lost', 'Transformers lost', 'Id', 'Site']); sh.setFrozenRows(1); }
  return sh;
}
function dcRows_() {
  const sh = dcSheet_(), n = sh.getLastRow();if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 9).getValues().map(r => ({ name: String(r[1]), score: Number(r[2]) || 0, key: String(r[3]), budget: Number(r[4]) || 0, id: String(r[7]) }));
}
function dcBoard_() { return dcRows_().sort((a, b) => b.score - a.score).slice(0, 20).map(r => ({ name: r.name, score: r.score, key: r.key, budget: r.budget })); }
function dcScore_(d) {
  if (SE_SITES.indexOf(String(d.site || '').toLowerCase()) < 0) return json_({ ok: false, error: 'site' });
  const name = dcName_(d.name), id = String(d.id || ''), score = Math.round(Number(d.score));
  if (name.length < 2 || rude_(name)) return json_({ ok: false, error: 'name' });
  if (!/^[a-z0-9]{6,24}$/.test(id) || !(score >= 0 && score <= 500000) || DC_SHIFTS.indexOf(d.key) < 0 || !DC_BUDGETS[Number(d.budget)]) return json_({ ok: false, error: 'Invalid score' });
  if (!dcRows_().some(r => r.id === id)) dcSheet_().appendRow([new Date(), name, score, d.key, Number(d.budget), Math.max(0, Math.round(Number(d.cml)) || 0), Math.max(0, Math.round(Number(d.tx)) || 0), id, String(d.site || '').toLowerCase()]);
  return json_({ ok: true, version: VERSION, scores: dcBoard_() });
}

/* ---------- Power Cut, the switching exhibition game (version 30) ----------
 * A stormy evening, 16:00 to 21:00 (300 minutes), on twelve sections with 11,300 homes. The game sends the customer
 * minutes supplied and lost, the penalty points (closing onto faults, overload trips, priority customers left off) and
 * whether the network was back to normal at the end. The score is worked out here: customer minutes supplied / 100,
 * less the penalties, plus 500 for finishing back to normal. Every score counts, each with an id (sent once).
 */
const PC_SHEET_NAME = 'Power Cut exhibition scores';
const PC_HEADERS = ['Submitted', 'Name', 'Mode', 'Score', 'Grade', 'Homes kept on %', 'Customer minutes supplied', 'Penalty points',
  'Back to normal', 'Customers interrupted', 'Customer minutes lost', 'Id', 'Played at', 'Site', 'Level'];
const PC_MAX = 11300 * 300;
const pcGrade_ = pct => pct >= 91 ? 'A' : pct >= 87 ? 'B' : pct >= 80 ? 'C' : 'D';
function pcSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(PC_SHEET_NAME);
  if (!sh) { sh = ss.insertSheet(PC_SHEET_NAME); sh.appendRow(PC_HEADERS); sh.setFrozenRows(1); sh.getRange(1, 1, 1, PC_HEADERS.length).setFontWeight('bold'); }
  return headersUp_(sh, PC_HEADERS);
}
function pcRows_(mode) {
  const sh = pcSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, PC_HEADERS.length).getValues().filter(r => String(r[2]) === mode)
    .map(r => ({ id: String(r[11]), name: String(r[1]), score: Number(r[3]), grade: String(r[4]), pct: Number(r[5]),
      t: Number(r[12]) || (r[0] instanceof Date ? r[0].getTime() : 0), level: String(r[14] || 'normal') }));
}
function pcPost_(d) {
  if (SE_SITES.indexOf(String(d.site || '').toLowerCase()) < 0) return json_({ ok: false, error: 'site' });
  const name = String(d.name || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (name.length >= 2 && rude_(name)) return json_({ ok: false, error: 'name' });
  const mode = String(d.mode || ''), id = String(d.id || '');
  if (name.length < 2 || !/^pc-daily-\d{4}-\d{2}-\d{2}$/.test(mode) || !modeOk_(mode.slice(3), 'fc') || !/^[a-z0-9]{6,20}$/.test(id)) return json_({ ok: false, error: 'Invalid score' });
  const int = v => { const n = Math.round(Number(v)); return isFinite(n) && n >= 0 ? n : -1; };
  const sup = int(d.sup), pen = int(d.pen), ci = int(d.ci), cml = int(d.cml), norm = d.norm ? 1 : 0;
  const valid = [sup, pen, ci, cml].every(n => n >= 0) && sup <= PC_MAX && pen < 1000000 && Math.abs(sup + cml - PC_MAX) <= 100;
  if (!valid) return json_({ ok: false, error: 'Invalid score' });
  const rows = pcRows_(mode), dup = rows.find(r => r.id === id);
  const lv = levelOf_(d.level);
  const score = dup ? dup.score : Math.max(0, Math.round((sup / 100 - pen + norm * 500) * LEVELS[lv])), pct = Math.round(sup / PC_MAX * 1000) / 10;
  const t = Math.round(Number(d.t)) || Date.now();
  if (!dup) pcSheet_().appendRow([new Date(), name, mode, score, pcGrade_(pct), pct, sup, pen, norm ? 'yes' : 'no', ci, cml, id, t, String(d.site || '').toLowerCase(), lv]);
  const board = seBoard_(dup ? rows : rows.concat([{ id, score, t }])), rank = board.findIndex(r => r.id === id) + 1;
  return json_({ ok: true, version: VERSION, name: name, score: score, rank: rank, total: board.length, repeat: !!dup });
}

/* ---------- Exhibition extras (version 31) ----------
 * Plays: every finished stand game (Storm Day 'se', Power Cut 'pc') sends an anonymous record: no name, nothing about
 * the player, just how the game went. They feed the wall's day totals and show where people get stuck.
 * Interest: the opt-in "send me more about flexibility" box on the results screens. Only saved with consent ticked.
 * Day: totals for one day (London time) from the plays tab, plus each game's top score that day.
 */
const PLAY_SHEET = 'Exhibition plays', INT_SHEET = 'Flexibility interest';
const PLAY_HEADERS = ['Submitted', 'Game', 'Level', 'Score', 'Result %', 'Game over', 'Game over at', 'Flex MWh', 'Flex £', 'Secure MWh',
  'Dynamic MWh', 'Customers interrupted', 'Faults repaired', 'Wall', 'Length', 'Id', 'Day'];
const INT_HEADERS = ['Submitted', 'Name', 'Email', 'Organisation', 'Interested as', 'Consent', 'Game', 'Wall', 'Site'];
function tab_(name, H) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(H); sh.setFrozenRows(1); sh.getRange(1, 1, 1, H.length).setFontWeight('bold'); }
  return sh;
}
const londonDay_ = d => Utilities.formatDate(d || new Date(), 'Europe/London', 'yyyy-MM-dd');
function playPost_(d) {
  if (SE_SITES.indexOf(String(d.site || '').toLowerCase()) < 0) return json_({ ok: false, error: 'site' });
  const id = String(d.id || ''), game = d.game === 'pc' ? 'pc' : d.game === 'se' ? 'se' : '';
  if (!game || !/^[a-z0-9]{6,20}$/.test(id)) return json_({ ok: false, error: 'Invalid' });
  const c = seCache_();
  if (c.get('pl:' + id)) return json_({ ok: true, repeat: true });
  const n = (v, lo, hi) => { const x = Number(v); return isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x * 10) / 10)) : 0; };
  const room = /^[A-Z]{4}$/.test(String(d.room || '')) ? String(d.room) : '';
  tab_(PLAY_SHEET, PLAY_HEADERS).appendRow([new Date(), game, levelOf_(d.level), n(d.score, -1e6, 1e6), n(d.pct, 0, 100), d.gameover ? 'yes' : 'no',
    n(d.overAt, 0, 1440), n(d.mwh, 0, 1e5), n(d.cost, 0, 1e7), n(d.secure, 0, 1e5), n(d.dynamic, 0, 1e5), n(d.ci, 0, 1e7), n(d.fixed, 0, 50),
    room, d.len === 'long' ? 'long' : 'short', id, londonDay_()]);
  c.put('pl:' + id, '1', 21600);
  return json_({ ok: true, version: VERSION });
}
function interestPost_(d) {
  if (SE_SITES.indexOf(String(d.site || '').toLowerCase()) < 0) return json_({ ok: false, error: 'site' });
  const clean = (v, n) => String(v || '').replace(/[<>=+@"]/g, ' ').replace(/^[-\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, n);
  const email = String(d.email || '').trim().slice(0, 120);
  if (d.consent !== true || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(email)) return json_({ ok: false, error: 'Invalid' });
  const as = ['Battery or storage', 'Business with flexible demand', 'Generator', 'EV fleet or chargers', 'Just curious'].indexOf(d.as) >= 0 ? d.as : 'Just curious';
  tab_(INT_SHEET, INT_HEADERS).appendRow([new Date(), clean(d.name, 40), "'" + email, clean(d.org, 60), as, 'yes', d.game === 'pc' ? 'Power Cut' : 'Storm Day',
    /^[A-Z]{4}$/.test(String(d.room || '')) ? d.room : '', String(d.site || '').toLowerCase()]);
  return json_({ ok: true, version: VERSION });
}
function dayStats_(day) {
  const sh = tab_(PLAY_SHEET, PLAY_HEADERS), out = { day, se: { games: 0, over: 0, firm: 0, mwh: 0, cost: 0, secure: 0, dynamic: 0 },
    pc: { games: 0, pct: 0, ci: 0, fixed: 0 }, best: {} };
  if (sh.getLastRow() >= 2) sh.getRange(2, 1, sh.getLastRow() - 1, PLAY_HEADERS.length).getValues().forEach(r => {
    if (String(r[16]) !== day) return;
    if (r[1] === 'se') { const o = out.se; o.games++; if (r[5] === 'yes') o.over++; o.firm += Number(r[4]) || 0; o.mwh += Number(r[7]) || 0; o.cost += Number(r[8]) || 0;
      o.secure += Number(r[9]) || 0; o.dynamic += Number(r[10]) || 0; }
    else if (r[1] === 'pc') { const o = out.pc; o.games++; o.pct += Number(r[4]) || 0; o.ci += Number(r[11]) || 0; o.fixed += Number(r[12]) || 0; }
  });
  if (out.se.games) out.se.firm = Math.round(out.se.firm / out.se.games);
  if (out.pc.games) out.pc.pct = Math.round(out.pc.pct / out.pc.games * 10) / 10;
  ['mwh', 'cost', 'secure', 'dynamic'].forEach(k => { out.se[k] = Math.round(out.se[k] * 10) / 10; });
  const se = seBoard_(seRows_('se-daily-' + day))[0], pc = seBoard_(pcRows_('pc-daily-' + day))[0];
  if (se) out.best.se = { name: se.name, score: se.score, firm: se.firm };
  if (pc) out.best.pc = { name: pc.name, score: pc.score, pct: pc.pct };
  return out;
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.game === 'day') {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(p.day || '')) ? String(p.day) : londonDay_();
    return json_({ ok: true, version: VERSION, stats: dayStats_(day) });
  }
  if (p.game === 'dc') {
    if (p.board) return json_({ ok: true, version: VERSION, scores: dcBoard_() });
    return json_(dcInfo_(String(p.room || '')));
  }
  if (p.game === 'se' && p.coop) {
    const room = String(p.coop);
    if (!seRoomOk_(room)) return json_({ ok: false, error: 'room' });
    let st = null; try { st = JSON.parse(seCache_().get('cos:' + room) || 'null'); } catch (err) { st = null; }
    return json_({ ok: true, version: VERSION, now: Date.now(), st: st });
  }
  if (p.game === 'pc') {
    const mode = String(p.mode || '');
    if (!/^pc-daily-\d{4}-\d{2}-\d{2}$/.test(mode)) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: seBoard_(pcRows_(mode)).slice(0, 50) });
  }
  if (p.game === 'se' && p.live) {
    const room = String(p.live);
    if (!seRoomOk_(room)) return json_({ ok: false, error: 'room' });
    return json_({ ok: true, version: VERSION, now: Date.now(), race: seRace_(room), players: p.lite ? undefined : seLivePlayers_(room) });
  }
  if (p.game === 'se') {
    const mode = String(p.mode || '');
    if (!/^se-daily-\d{4}-\d{2}-\d{2}$/.test(mode)) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: seBoard_(seRows_(mode)).slice(0, 50) });
  }
  if (p.game === 'gn') {
    const day = String(p.day || ''), mode = String(p.mode || 'gn-free');
    if (DAYS.indexOf(day) < 0 || !(mode === 'gn-free' || /^gn-daily-\d{4}-\d{2}-\d{2}$/.test(mode))) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: gnBoard_(gnRows_(day, mode)).slice(0, 50) });
  }
  if (p.game === 'fd') {
    const mode = String(p.mode || '');
    if (!fdModeOk_(mode)) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: fdBoard_(fdRows_(mode)).slice(0, 50) });
  }
  if (p.game === 'wp') {
    const mode = String(p.mode || 'wp-free');
    if (!/^wp-(free|daily-\d{4}-\d{2}-\d{2})$/.test(mode)) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: wpBoard_(wpRows_(mode)).slice(0, 50) });
  }
  if (p.game === 'gk') {
    const mode = String(p.mode || 'gk-free');
    if (!/^gk-(free|week-\d{4}-\d{2}-\d{2})$/.test(mode)) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: gkBoard_(gkRows_(mode)).slice(0, 50) });
  }
  if (p.game === 'fl') {
    const mode = String(p.mode || '');
    if (!/^fl-daily-\d{4}-\d{2}-\d{2}$/.test(mode)) return json_({ ok: false, error: 'mode' });
    return json_({ ok: true, version: VERSION, scores: flBoard_(flRows_(mode)).slice(0, 50) });
  }
  const day = String(p.day || 'may');
  const mode = String(p.mode || (p.game === 'cr' ? 'cr-free' : 'free'));
  // Control room rows saved before version 4 live on the main tab; the mode
  // filter in best_ keeps each game's scores apart.
  const rows = p.game === 'cr' ? rows_(CR_SHEET_NAME).concat(rows_(SHEET_NAME)) : rows_(SHEET_NAME);
  return json_({ ok: true, version: VERSION, scores: best_(rows, day, mode).slice(0, 50) });
}

/* ---------- Career sync (version 14) ----------
 * One row per player name. The PIN is never stored: only a salted SHA-256 of it, so nobody
 * reading the sheet can see it. Each game's career is a JSON column. Saving merges with
 * what is already there (best stars per shift, every achievement earned), so playing on
 * two devices never loses anything. Forgotten PIN: delete the player's row, and they can
 * save again under the same name with a new PIN.
 */
const CAREER_SHEET_NAME = 'Careers';
const CAREER_HEADERS = ['Name', 'PIN (scrambled)', 'Updated', 'Control room career', 'Generation career', 'Control room stars', 'Generation stars',
  'Gatekeeper game', 'Gatekeeper best score', 'Watt Plan game', 'Watt Plan best score', 'Field Day career', 'Field Day shifts passed'];
const PIN_TRIES = 5, PIN_LOCK_SECONDS = 900;

function careerSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CAREER_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CAREER_SHEET_NAME);
    sh.getRange('A:A').setNumberFormat('@'); // names stay text, so "0123" isn't turned into 123
    sh.appendRow(CAREER_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, CAREER_HEADERS.length).setFontWeight('bold');
  }
  // sheets made before version 23 have seven columns: add the Gatekeeper ones
  if (sh.getRange(1, 8).getValue() !== CAREER_HEADERS[7]) sh.getRange(1, 8, 1, 2).setValues([CAREER_HEADERS.slice(7, 9)]);
  // and before version 33, nine: add the Watt Plan ones
  if (sh.getRange(1, 10).getValue() !== CAREER_HEADERS[9]) sh.getRange(1, 10, 1, 2).setValues([CAREER_HEADERS.slice(9, 11)]);
  // and before version 36, eleven: add the Field Day ones
  if (sh.getRange(1, 12).getValue() !== CAREER_HEADERS[11]) sh.getRange(1, 12, 1, 2).setValues([CAREER_HEADERS.slice(11, 13)]);
  return sh;
}

// Gatekeeper's save: the game in progress (the newest wins, by its time t) and the best finished career.
const GK_SAVE_MAX = 45000;
function gkClean_(c) {
  const out = { save: '', t: 0, best: null };
  if (!c || typeof c !== 'object') return out;
  const save = typeof c.save === 'string' ? c.save : '';
  if (save && save.length <= GK_SAVE_MAX) {
    try { const g = JSON.parse(save); if (g && typeof g === 'object' && g.year >= 1 && g.year <= 10) { out.save = save; out.t = Math.max(0, Math.round(Number(c.t) || 0)); } } catch (err) { }
  }
  const b = c.best && typeof c.best === 'object' ? c.best : null;
  if (b) { const sc = Math.round(Number(b.score)); if (isFinite(sc) && sc >= 0 && sc <= 10000) out.best = { score: sc, grade: gkGrade_(sc / 100), stars: Math.max(0, Math.min(30, Math.round(Number(b.stars) || 0))) }; }
  return out;
}
function gkMerge_(a, b) {
  const n = b.t > a.t ? b : a, out = { save: n.save, t: n.t, best: a.best };
  if (b.best && (!out.best || b.best.score > out.best.score)) out.best = b.best;
  return out;
}

// Field Day's career: how many of the ten shifts are passed (n) and the best stars on each (best)
const FD_SHIFTS = 10;
function fdCareerClean_(c) {
  const out = { n: 0, best: [] };
  if (!c || typeof c !== 'object') return out;
  out.n = Math.max(0, Math.min(FD_SHIFTS, Math.round(Number(c.n) || 0)));
  const b = Array.isArray(c.best) ? c.best : [];
  for (let k = 0; k < FD_SHIFTS; k++) out.best.push(Math.max(0, Math.min(3, Math.round(Number(b[k]) || 0))));
  return out;
}
function fdCareerMerge_(a, b) {
  return { n: Math.max(a.n, b.n), best: a.best.map((x, k) => Math.max(x, b.best[k] || 0)) };
}

function pinSalt_() {
  const props = PropertiesService.getScriptProperties();
  let salt = props.getProperty('PIN_SALT');
  if (!salt) { salt = Utilities.getUuid(); props.setProperty('PIN_SALT', salt); }
  return salt;
}

function pinHash_(nameKey, pin) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pinSalt_() + '|' + nameKey + '|' + pin, Utilities.Charset.UTF_8);
  // the 'h' keeps Sheets from ever reading the hash as a number
  return 'h' + raw.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

// Keep only what a career can hold: stars 1-3 for this game's shifts, short achievement ids.
function cleanCareer_(c, game) {
  const days = game === 'cr' ? CR_DAYS : DAYS, out = { stars: {}, ach: {}, best: {} };
  if (!c || typeof c !== 'object') return out;
  const stars = c.stars && typeof c.stars === 'object' ? c.stars : {};
  days.forEach(k => { const v = Math.round(Number(stars[k]) || 0); if (v >= 1 && v <= 3) out.stars[k] = v; });
  const ach = c.ach && typeof c.ach === 'object' ? c.ach : {};
  Object.keys(ach).filter(k => /^[a-z]{1,16}$/.test(k) && ach[k]).slice(0, 40).forEach(k => { out.ach[k] = 1; });
  out.gen = Math.max(0, Math.min(1e6, Math.round(Number(c.gen) || 0)));
  out.errs = Math.max(0, Math.min(99, Math.round(Number(c.errs) || 0)));
  out.errLog = (Array.isArray(c.errLog) ? c.errLog : []).slice(-6).filter(e => e && days.indexOf(e.k) >= 0)
    .map(e => ({ k: e.k, m: Math.round(Number(e.m) || 0), t: String(e.t || '').replace(/[<>]/g, '').slice(0, 200) }));
  const run = c.run && typeof c.run === 'object' ? c.run : null, t = run ? Math.round(Number(run.t) || 0) : 0;
  if (run && t > 0) {
    if (run.end) out.run = { end: true, t: t };
    else if (days.indexOf(run.at) >= 0 && days.indexOf(run.from) >= 0) {
      const rs = {}, s = run.stars && typeof run.stars === 'object' ? run.stars : {};
      days.forEach(k => { const v = Math.round(Number(s[k]) || 0); if (v >= 1 && v <= 3) rs[k] = v; });
      out.run = { at: run.at, from: run.from, stars: rs, t: t };
    }
  }
  return out;
}

function mergeCareer_(a, b) {
  // a newer career generation (after being sacked) replaces the older one completely
  if ((a.gen || 0) !== (b.gen || 0)) return (a.gen || 0) > (b.gen || 0) ? a : b;
  const out = { stars: {}, ach: {}, best: {}, gen: a.gen || 0, errs: Math.max(a.errs || 0, b.errs || 0),
    errLog: ((b.errLog || []).length > (a.errLog || []).length ? b.errLog : a.errLog) || [] };
  [a, b].forEach(c => {
    Object.keys(c.stars).forEach(k => { out.stars[k] = Math.max(out.stars[k] || 0, c.stars[k]); });
    Object.keys(c.ach).forEach(k => { out.ach[k] = 1; });
    if (c.run && (!out.run || c.run.t > out.run.t)) out.run = c.run;  // the newest restarted career wins
  });
  return out;
}

const starTotal_ = c => Object.keys(c.stars).reduce((a, k) => a + c.stars[k], 0);

function careerSync_(d) {
  const name = String(d.name || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (name.length < 2 || rude_(name)) return json_({ ok: false, error: 'name' });
  const pin = String(d.pin || '');
  if (!/^\d{4}$/.test(pin)) return json_({ ok: false, error: 'pin_format' });
  const game = d.game === 'cr' ? 'cr' : d.game === 'gk' ? 'gk' : d.game === 'wp' ? 'wp' : d.game === 'fd' ? 'fd' : 'fc', col = { cr: 4, fc: 5, gk: 8, wp: 10, fd: 12 }[game];
  const saveGame = game === 'gk' || game === 'wp';
  if (saveGame && d.career && typeof d.career.save === 'string' && d.career.save.length > GK_SAVE_MAX) return json_({ ok: false, error: 'big' });
  const fd = game === 'fd';
  const clean = c => game === 'gk' ? gkClean_(c) : game === 'wp' ? wpClean_(c) : fd ? fdCareerClean_(c) : cleanCareer_(c, game), merge = saveGame ? gkMerge_ : fd ? fdCareerMerge_ : mergeCareer_;
  const total = c => saveGame ? (c.best ? c.best.score : '') : fd ? c.n : starTotal_(c), totalCol = game === 'gk' ? 9 : game === 'wp' ? 11 : fd ? 13 : col + 2;
  const key = name.toLowerCase(), cache = CacheService.getScriptCache(), failKey = 'pinFail:' + key;
  if (Number(cache.get(failKey) || 0) >= PIN_TRIES) return json_({ ok: false, error: 'locked' });
  const sh = careerSheet_(), last = sh.getLastRow();
  const names = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0]).toLowerCase()) : [];
  const i = names.indexOf(key), hash = pinHash_(key, pin), mine = clean(d.career);
  if (i < 0) {
    if (d.intent === 'load') return json_({ ok: false, error: 'none' });
    const row = [name, hash, new Date()].concat(CAREER_HEADERS.slice(3).map(() => ''));
    row[col - 1] = JSON.stringify(mine); row[totalCol - 1] = total(mine);
    sh.appendRow(row);
    return json_({ ok: true, version: VERSION, created: true, name: name, career: mine });
  }
  const r = i + 2, vals = sh.getRange(r, 1, 1, CAREER_HEADERS.length).getValues()[0];
  if (String(vals[1]) !== hash) {
    const n = Number(cache.get(failKey) || 0) + 1;
    cache.put(failKey, String(n), PIN_LOCK_SECONDS);
    return json_({ ok: false, error: n >= PIN_TRIES ? 'locked' : 'pin', triesLeft: Math.max(0, PIN_TRIES - n) });
  }
  cache.remove(failKey);
  let saved = {};
  try { saved = JSON.parse(String(vals[col - 1] || '{}')); } catch (err) { saved = {}; }
  const merged = merge(clean(saved), mine);
  sh.getRange(r, 3).setValue(new Date());
  sh.getRange(r, col).setValue(JSON.stringify(merged));
  sh.getRange(r, totalCol).setValue(total(merged));
  return json_({ ok: true, version: VERSION, created: false, name: String(vals[0]), career: merged });
}

function feedbackTo_() {
  return Session.getEffectiveUser().getEmail();
}

function clean_(v, max) {
  return String(v || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max);
}

function feedback_(d) {
  if (d.hp) return json_({ ok: true }); // hidden field filled in: a bot
  const message = clean_(d.message, 2000);
  if (message.length < 3) return json_({ ok: false, error: 'empty' });
  // At most 20 feedback messages in any 10 minutes, to protect the email quota.
  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('fbCount') || 0);
  if (count >= 20) return json_({ ok: false, error: 'busy' });
  cache.put('fbCount', String(count + 1), 600);
  const game = d.game === 'cr' ? 'Control room game' : d.game === 'gk' ? 'Gatekeeper' : d.game === 'fl' ? 'Fault Lines' : 'Generation game';
  const name = clean_(d.name, 60), contact = clean_(d.contact, 100), context = clean_(d.context, 300);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(FEEDBACK_SHEET_NAME);
  if (!sh) { sh = ss.insertSheet(FEEDBACK_SHEET_NAME); sh.appendRow(FEEDBACK_HEADERS); sh.setFrozenRows(1); sh.getRange(1, 1, 1, FEEDBACK_HEADERS.length).setFontWeight('bold'); }
  // A leading apostrophe stops text starting with = being run as a formula.
  const safe = v => /^[=+\-@]/.test(v) ? "'" + v : v;
  sh.appendRow([new Date(), game, safe(name), safe(contact), safe(message), safe(context)]);
  const body = message + '\n\n---\nGame: ' + game + '\nFrom: ' + (name || 'not given') +
    '\nReply to: ' + (contact || 'not given') + '\nContext: ' + (context || '-') + '\nSheet: ' + ss.getUrl();
  const opts = { name: 'Losing Control feedback' };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) opts.replyTo = contact;
  MailApp.sendEmail(feedbackTo_(), 'Losing Control feedback: ' + game + (name ? ' from ' + name : ''), body, opts);
  return json_({ ok: true, version: VERSION });
}

/** Run this once from the Apps Script editor to allow email and check it arrives. */
function sendTestFeedbackEmail() {
  MailApp.sendEmail(feedbackTo_(), 'Losing Control feedback: test', 'Feedback emails from the games will arrive like this.');
}

/* ---------- Field Day ('fd', versions 34 and 35): the crew game ----------
 * Today's shift (four jobs, the same for everyone on the day) and this week's challenge (seven jobs, from Monday); the
 * seed is checked. The score is points won in the game: 100 a job done safely, 60 to 80 a good call, 2 a minute for
 * finishing early (before 16:00, or 18:00 for the week), less 80 a near miss and 300 a
 * dangerous occurrence. It can't be replayed here, so the checks are on what's possible: the score can't beat the jobs
 * and calls it claims, and the stars must match the near misses and dangerous occurrences.
 */
const FD_SHEET_NAME = 'Field Day scores';
const FD_HEADERS = ['Submitted', 'Name', 'Mode', 'Score', 'Stars', 'Jobs done', 'Good calls', 'Near misses',
  'Dangerous occurrences', 'Clocked off', 'Seed'];
// today's shift ('fd-daily-YYYY-MM-DD': four jobs, home by 16:00) or this week's challenge ('fd-week-YYYY-MM-DD', the
// Monday: seven jobs, home by 18:00)
const fdWeek_ = mode => mode.indexOf('fd-week-') === 0;
const fdSeed_ = mode => fdWeek_(mode) ? gkHash_('fd|week|' + mode.slice(8)) : gkHash_('fd|' + mode.slice(9));
function fdModeOk_(mode) {
  const m = /^fd-(daily|week)-(\d{4})-(\d{2})-(\d{2})$/.exec(mode);
  if (!m) return false;
  const t = Date.UTC(+m[2], +m[3] - 1, +m[4]), now = Date.now();
  if (m[1] === 'daily') return Math.abs(now - t) < 2.5 * 86400000;
  return new Date(t).getUTCDay() === 1 && now - t > -1.5 * 86400000 && now - t < 8.5 * 86400000;
}
function fdSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(FD_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(FD_SHEET_NAME);
    sh.appendRow(FD_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, FD_HEADERS.length).setFontWeight('bold');
  }
  return sh;
}
function fdRows_(mode) {
  const sh = fdSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, FD_HEADERS.length).getValues()
    .filter(r => String(r[2]) === mode)
    .map(r => ({ name: String(r[1]), score: Number(r[3]), stars: Number(r[4]), jobs: Number(r[5]),
      at: r[0] instanceof Date ? r[0].toISOString() : String(r[0]) }));
}
const fdBoard_ = rows => gkBoard_(rows);
function fdPost_(d, name) {
  const mode = String(d.mode || '');
  if (!name || !fdModeOk_(mode) || Math.round(Number(d.seed)) !== fdSeed_(mode)) return json_({ ok: false, error: 'Invalid score' });
  const wk = fdWeek_(mode), nJobs = wk ? 7 : 4, end = wk ? 1080 : 960;
  const int = (v, lo, hi) => { const x = Number(v); return Number.isInteger(x) && x >= lo && x <= hi ? x : null; };
  const score = int(d.score, -3000, 4000), stars = int(d.stars, 0, 3), jobs = int(d.jobs, 0, nJobs), calls = int(d.calls, 0, nJobs),
    minor = int(d.minor, 0, 3), crit = int(d.crit, 0, 1), t = int(d.t, 480, 1440);
  if ([score, stars, jobs, calls, minor, crit, t].some(x => x === null)) return json_({ ok: false, error: 'Invalid score' });
  const most = jobs * 100 + calls * 80 + 40 + (jobs === nJobs && !crit ? Math.max(0, end - t) * 2 : 0);
  const starsOk = crit ? stars === 0 : minor ? stars === 1 : stars >= 2;
  if (score > most || !starsOk) return json_({ ok: false, error: 'Invalid score' });
  const hm = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  fdSheet_().appendRow([new Date(), name, mode, score, stars, jobs, calls, minor, crit, "'" + hm, Math.round(Number(d.seed))]);
  const board = fdBoard_(fdRows_(mode)), i = board.findIndex(r => r.name.toLowerCase() === name.toLowerCase());
  return json_({ ok: true, version: VERSION, name: name, score: score, best: board[i].score, rank: i + 1, total: board.length });
}

function doPost(e) {
  // co-op traffic is frequent and only touches keys with one writer each: no lock, so it never queues behind the sheet
  let d0 = null;
  try { d0 = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { d0 = null; }
  if (d0 && d0.game === 'se' && d0.type === 'coop') return coPost_(d0);
  if (d0 && d0.game === 'dc' && d0.type === 'relay') return json_(dcRelay_(d0));
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.type === 'feedback') return feedback_(d);
    if (d.type === 'play') return playPost_(d);
    if (d.type === 'interest') return interestPost_(d);
    if (d.game === 'se' && d.type === 'live') return seLive_(d);
    if (d.game === 'se' && d.type === 'race') return seRaceSet_(d);
    if (d.game === 'se') return sePost_(d);
    if (d.game === 'pc') return pcPost_(d);
    if (d.game === 'dc' && d.type === 'score') return dcScore_(d);
    if (HOME_SITES.indexOf(String(d.site || '').toLowerCase()) < 0) return json_({ ok: false, error: 'site' });
    if (d.type === 'career') return careerSync_(d);
    // Letters, numbers, spaces and a little punctuation only. This also stops
    // names starting with "=" being treated as spreadsheet formulas.
    const name = String(d.name || '').replace(/[^\p{L}\p{N} '_.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
    if (name && rude_(name)) return json_({ ok: false, error: 'name' });
    if (d.game === 'fl') return flPost_(d, name);
    if (d.game === 'gk') return gkPost_(d, name);
    if (d.game === 'wp') return wpPost_(d, name);
    if (d.game === 'fd') return fdPost_(d, name);
    if (d.game === 'gn') return gnPost_(d, name);
    const game = d.game === 'cr' ? 'cr' : 'fc';
    const day = (game === 'cr' ? CR_DAYS : DAYS).indexOf(d.day) >= 0 ? d.day : null;
    const rawMode = String(d.mode || (game === 'cr' ? 'cr-free' : 'free'));
    const mode = modeOk_(rawMode, game) ? rawMode : null;
    const ens = Math.round(Number(d.ens) || 0);
    const incidents = Math.round(Number(d.incidents) || 0);
    const survived = Math.round(Number(d.survived));
    const spend = Math.round(Number(d.spend));
    const faults = Math.round(Number(d.faults));
    const risk = Math.round(Number(d.risk));
    const complete = d.result === 'complete';
    const grade = complete ? (['A', 'B', 'C', 'D'].indexOf(d.grade) >= 0 ? d.grade : '') : 'Lost';

    const shift = game === 'cr' ? (CR_SHIFT_BY_DAY[day] || CR_SHIFT_MINUTES) : SHIFT_MINUTES;
    const valid = name && day && mode &&
      survived >= 0 && survived <= shift &&
      (!complete || survived === shift) &&
      risk >= 0 && risk <= survived &&
      spend >= 0 && spend < 10000000 &&
      faults >= 0 && faults <= 50 && grade !== '' &&
      ens >= 0 && ens < 1000000 && incidents >= 0 && incidents <= 50;
    if (!valid) return json_({ ok: false, error: 'Invalid score' });

    const score = Math.max(0, survived * 10 + (complete ? 5000 : 0) - risk * 20 - Math.round(spend / 10) - ens - incidents * 500);
    sheet_(sheetFor_(game)).appendRow([new Date(), name, day, score, complete ? 'complete' : 'lost',
      survived, spend, faults, risk, grade, mode, ens, incidents]);

    const board = best_(game === 'cr' ? rows_(CR_SHEET_NAME).concat(rows_(SHEET_NAME)) : rows_(SHEET_NAME), day, mode);
    const others = board.filter(x => x.name.toLowerCase() !== name.toLowerCase());
    const rank = others.filter(x => x.score > score).length + 1;
    return json_({ ok: true, version: VERSION, name: name, score: score, rank: rank, total: others.length + 1 });
  } catch (err) {
    return json_({ ok: false, error: 'Could not save score' });
  } finally {
    lock.releaseLock();
  }
}
