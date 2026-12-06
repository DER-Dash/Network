// Watt Plan: the engine (rules, risk, the year playing out, careers), the page, and the scoreboard (Code.gs version 33,
// 'wp'). Run python3 src/build.py (or src/wattplan/build.py) first.
const fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom'),{makeAppsScript}=require('./appscript-mock');
const WP=require('../wattplan/engine.js');
const html=fs.readFileSync(path.join(__dirname,'../../build/watt-plan.html'),'utf8');
let fails=0;const ok=(c,m)=>{if(!c){fails++;console.error('FAIL',m);}else console.log('ok',m);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const SITE='www.wattsupelectricity.co.uk';

/* ---------- the engine ---------- */
function career(seed,strat){WP.newState(seed,'free');const out=[];
  for(let y=1;y<=5;y++){const S=WP.S;
    if(strat==='smart')WP.autoPlan(true);
    else{const r=WP.rngFor(seed,'rand',y);S.jobs.forEach(j=>{for(let k=0;k<40;k++){if(!WP.place(j,Math.floor(r()*50)))break;}});}
    WP.startRun();let k=0;while(S.phase==='run'&&k++<500){if(WP.runWeek()==='prompt'){const p=S.pending;WP.resolve(p.opts&&p.opts.length?p.opts[0].wk:p.keep?'keep':'defer');}}
    out.push(S.report);if(y<5)WP.nextYear();}
  return{score:WP.careerScore(),reps:out,S:WP.S};}
{let smart=0,rand=0,bad=0;const seeds=[1,2,3,7,42];
  for(const s of seeds){const a=career(s,'smart'),b=career(s,'random');smart+=a.score;rand+=b.score;
    [...a.reps,...b.reps].forEach(r=>{if(!Object.values(r.sc).every(v=>v>=0&&v<=100&&Number.isInteger(v)))bad++;});
    ok(a.S.phase==='end'&&a.S.hist.length===5,`seed ${s}: a career is five report cards (${a.reps.map(r=>r.grade).join('')} ${a.score}, random ${b.reps.map(r=>r.grade).join('')} ${b.score})`);}
  ok(!bad,'every score is a whole number from 0 to 100');
  ok(smart/seeds.length>rand/seeds.length+600,`careful planning beats random planning (${Math.round(smart/seeds.length)} v ${Math.round(rand/seeds.length)})`);
  ok(smart/seeds.length<9800,'careful planning still loses some points (the year fights back)');}
{const a=career(5,'smart').score,b=career(5,'smart').score;ok(a===b,'the same seed and plan give the same result');}
{WP.newState(11,'daily',{day:'2026-12-06'});const S=WP.S;ok(S.years===1&&S.year===1&&S.jobs.length>=14,`today's plan: one year, ${S.jobs.length} jobs`);
  WP.playYear();ok(S.phase==='end'&&WP.careerScore()===Math.round(S.hist[0].avg*100),"today's plan ends after one year, score = average x 100");
  ok(JSON.stringify(S).length<45000,`a save fits the online limit (${JSON.stringify(S).length} characters)`);}
// the rules
{WP.newState(3,'free');const S=WP.S,J=t=>S.jobs.find(j=>j.t===t);
  const tree=J('tree');ok(!!WP.rule(tree,12)&&/nesting/i.test(WP.rule(tree,12)),'no tree cutting in the nesting season');ok(!WP.rule(tree,38),'tree cutting is fine in October');
  ok(/freeze/i.test(WP.rule(J('tx'),WP.FREEZE)||''),'no planned work in the Christmas freeze');
  const ohl=J('ohl');if(ohl.e>0)ok(/Materials/.test(WP.rule(ohl,ohl.e-1)||''),'not before the materials arrive');
  const tx=S.jobs.filter(j=>j.t==='tx')[0],w=26;WP.place(tx,w);const other=WP.mkJob?null:null;
  const cct=S.jobs.find(j=>j.t==='cct'||j.t==='prot');const was=cct.site;cct.site=tx.site;WP.place(cct,w);ok(WP.jobRisk(cct).cls==='red'&&/Both transformers/.test(WP.jobRisk(cct).why),'two outages on one substation is red');
  cct.site=was;WP.unplace(cct);WP.unplace(tx);
  // winter v summer at the same substation
  WP.place(tx,2);const win=WP.jobRisk(tx);WP.place(tx,26);const sum=WP.jobRisk(tx);ok(win.risk>sum.risk,`a transformer outage carries more risk in winter (${win.risk.toFixed(1)} MW) than summer (${sum.risk.toFixed(1)} MW)`);
  WP.place(tx,2);WP.suggestCover(tx);const cv=WP.jobRisk(tx);ok(cv.risk<win.risk&&WP.coverCost(tx)>0,'cover cuts the risk, for a price');
  // crews: three two-crew jobs in one week needs more than a contractor
  S.jobs.forEach(j=>WP.unplace(j));const two=S.jobs.find(j=>j.cr===2&&!WP.JT[j.t].ban),one=S.jobs.find(j=>j.cr===1&&j.site!==two.site&&!WP.JT[j.t].ban),third=S.jobs.find(j=>j.cr===2&&j!==two&&!WP.JT[j.t].ban);
  ok(!WP.place(two,20)&&!WP.place(one,20)&&WP.evalPlan().weeks[20].crew.over===1,'a two-crew job and a one-crew job in one week: a contractor crew needed');
  ok(/crews/i.test(WP.rule(third,20)||''),'and no room for another two-crew job');
  // August has one crew
  ok(WP.crewCap(31)===1&&WP.crewCap(20)===2&&WP.crewCap(51)===0,'crews: two a week, one in August, none at Christmas');}
// the Guaranteed Standards: a planned interruption pulled into next week mid-year has no time for letters
{WP.newState(8,'free');const S=WP.S;WP.autoPlan(false);const j=S.jobs.find(x=>WP.JT[x.t].pi&&x.t==='ohl');j.m.gn=0;WP.unplace(j);WP.startRun();
  while(S.cur<14&&S.phase==='run'){if(WP.runWeek()==='prompt')WP.resolve('keep');}
  ok(WP.lettersLate(j,S.cur+1),'moving a planned interruption into next week is too late for letters');
  const e=WP.place(j,S.cur+1);if(!e){const pay0=S.R.pay;while(S.cur<j.wk&&S.phase==='run'){if(WP.runWeek()==='prompt')WP.resolve('keep');}
    ok(S.R.gs12===1&&Math.abs(S.R.pay-pay0-(j.cust*40+j.bus*80)/1e6)<1e-9,`Guaranteed Standards: £40 a home, £80 a business without 2 days' notice (${S.R.gs12})`);}
  const k=S.jobs.find(x=>WP.JT[x.t].pi&&x!==j&&x.wk!=null&&x.wk>S.cur+2&&!x.m.gn);
  if(k){const before=S.R.gs12;while(S.cur<k.wk&&S.phase==='run'){if(WP.runWeek()==='prompt')WP.resolve('keep');}ok(k.notified===k.wk&&S.R.gs12===before,'planned in good time: letters go the week before, no payments');}}
// the Gatekeeper network
{const gk={prims:{hw:{F:60,F0:45,peak:36},ml:{F:30,F0:30,peak:18},rv:{F:40,F0:40,peak:26},js:{F:45,F0:45,peak:30},kc:{F:35,F0:35,peak:12}},kc:true,gspF:210,gspF0:150};
  WP.newState(4,'free',{gk});const S=WP.S;ok(S.gk&&S.prims.includes('kc')&&S.sites.hw.F===60&&S.sites.js.peak===30&&S.sgt>70,'the network built in Gatekeeper: ratings, demand, Kilowatt Close, supergrid transformers');
  WP.playYear();ok(S.report&&S.report.n>0,'a year on the Gatekeeper network plays');}
// a carried job comes back more important
{WP.newState(9,'free');const S=WP.S;const j=S.jobs.find(x=>x.imp<3&&WP.JT[x.t].out);j.def=true;const t=j.t,site=j.site;WP.startRun();while(S.phase==='run'){if(WP.runWeek()==='prompt')WP.resolve('keep');}
  WP.nextYear();const c=S.jobs.find(x=>x.carried&&x.t===t&&x.site===site);ok(c&&c.imp===j.imp+1,'work put off comes back next year, more important');ok(S.health[site]>1,'and the kit it was for is more likely to fail');}

/* ---------- the scoreboard ---------- */
const A=makeAppsScript();
{const yrs=Array.from({length:5},(_,i)=>({work:100,cust:90,risk:80,cost:70,reg:i<3?100:60}));
  let r=A.post({game:'wp',site:SITE,name:'Volt',mode:'wp-free',seed:1,years:yrs});
  ok(r.ok&&r.version>=33&&r.score===Math.round(yrs.reduce((t,y)=>t+(y.work+y.cust+y.risk+y.cost+y.reg)/5,0)*20)&&r.rank===1,'a five-year career: score worked out by the scoreboard');
  ok(!A.post({game:'wp',site:SITE,name:'Volt',mode:'wp-free',seed:1,years:yrs.slice(0,4)}).ok,'four years refused');
  ok(!A.post({game:'wp',site:SITE,name:'Volt',mode:'wp-free',seed:1,years:yrs.map(y=>({...y,risk:101}))}).ok,'a score over 100 refused');
  const d=new Date().toISOString().slice(0,10),seed=WP.hashStr('wattplan|day|'+d);
  ok(!A.post({game:'wp',site:SITE,name:'Amp',mode:'wp-daily-'+d,seed:seed+1,years:[yrs[0]]}).ok,"today's plan with the wrong seed refused");
  r=A.post({game:'wp',site:SITE,name:'Amp',mode:'wp-daily-'+d,seed,years:[yrs[0]]});ok(r.ok&&r.score===Math.round(88*100),"today's plan: one report card x 100");
  ok(!A.post({game:'wp',site:SITE,name:'Amp',mode:'wp-daily-2020-01-01',seed:WP.hashStr('wattplan|day|2020-01-01'),years:[yrs[0]]}).ok,'an old day refused');
  ok(A.post({game:'wp',site:'copy.example',name:'Amp',mode:'wp-free',seed:1,years:yrs}).error==='site','copies on other sites refused');
  const b=A.get({game:'wp',mode:'wp-free'});ok(b.ok&&b.scores.length===1&&b.scores[0].name==='Volt','the board');
  ok(A.get({game:'gk',mode:'gk-free'}).ok,'Gatekeeper\'s board still works');}

/* ---------- the page ---------- */
function boot(host,store){const dom=new JSDOM(html,{runScripts:'dangerously',url:`https://${host||SITE}/wattplan/`,pretendToBeVisual:true,
  beforeParse(w){w.__WP_FAST=true;w.HTMLElement.prototype.scrollIntoView=function(){};w.fetch=async(url,opt)=>{const body=opt&&opt.method==='POST'?A.post(JSON.parse(opt.body)):A.get(Object.fromEntries(new URL(url).searchParams));return{json:async()=>body};};
    if(store)Object.entries(store).forEach(([k,v])=>w.localStorage.setItem(k,v));}});const errs=[];dom.window.addEventListener('error',e=>errs.push(e.message));dom.window.__errs=errs;return dom.window;}
(async()=>{
  const w=boot('wp-a.test'),d=w.document,H=w.__wp;await wait(60);
  ok(!d.getElementById('start').hidden,'the start page shows first');
  d.querySelector('[data-gm="free"]').click();d.getElementById('gsGo').click();
  ok(d.getElementById('start').hidden&&H.S.mode==='free'&&H.S.years===5,'Start a career');
  ok(d.querySelectorAll('#cal .cr .c').length===52*(H.S.prims.length+2)&&d.querySelectorAll('.jc').length===H.S.jobs.length,'the calendar and the job cards draw');
  ok(!d.getElementById('coach').hidden&&/Tap one/.test(d.getElementById('coach').textContent),'the tutorial starts');
  // tap a job, then a week on its row
  const card=d.querySelector('.jc'),id=+card.dataset.jc,j=H.S.jobs.find(x=>x.id===id);card.click();
  ok(H.sel===id&&d.querySelectorAll('.cr.pick .c').length===52&&!d.getElementById('pickBar').hidden,'tapping a job shows where it could start');
  ok(/2\/8/.test(d.getElementById('coach').textContent),'the tutorial moves on');
  const best=H.WP.bestWeeks(j)[0].wk;d.querySelector(`.cr.pick .c[data-w="${best}"]`).click();
  ok(j.wk===best&&H.sel===null&&d.querySelector(`.jb[data-j="${id}"]`),'tapping a week places it');
  const nogo=[...Array(52).keys()].find(x=>!H.WP.tryPlace(H.S.jobs.find(y=>y.wk==null),x).ok);
  // open it, book cover
  H.S.jobs.filter(x=>x.wk==null).forEach(x=>{const b=H.WP.bestWeeks(x)[0];if(b)H.WP.place(x,b.wk);});H.render();
  const amb=H.S.jobs.find(x=>x.wk!=null&&H.WP.jobRisk(x).cls==='amber');
  if(amb){d.querySelector(`.jb[data-j="${amb.id}"]`).click();ok(!d.getElementById('sheet').hidden&&/Cover/.test(d.getElementById('sheet').textContent),'an amber job opens with cover options');
    const plus=d.querySelector('[data-cv][data-d="1"]:not([disabled])');const c0=H.WP.coverCost(amb);plus.click();ok(H.WP.coverCost(amb)>c0,'booking cover costs money');}
  else ok(true,'(no amber job to cover on this seed)');
  d.querySelector('.sh-x')&&d.querySelector('.sh-x').click();
  // a week's details
  d.querySelector('.cr[data-site="hw"] .c[data-w="5"]').click();ok(/Week of/.test(d.getElementById('sheet').textContent)&&/Crews busy/.test(d.getElementById('sheet').textContent),"tapping a week shows the network that week");
  // run the year
  H.S.jobs.filter(x=>x.wk==null&&!x.def).forEach(x=>x.def=true);
  d.getElementById('goBtn').click();if(d.getElementById('ryGo'))d.getElementById('ryGo').click();
  ok(H.S.phase==='run'&&!d.getElementById('runBar').hidden,'Run the year');
  let prompts=0;for(let i=0;i<400&&H.S.phase==='run';i++){await wait(5);if(H.S.pending&&!d.getElementById('ov').hidden){prompts++;d.querySelector('[data-pc]').click();}}
  ok(H.S.phase==='report'&&/Year-end report/.test(d.getElementById('ovCard').textContent),`the year plays out and the report shows (${prompts} decision${prompts===1?'':'s'})`);
  ok(/Guaranteed Standards/.test(d.getElementById('ovCard').textContent)&&/From Ofgem/.test(d.getElementById('ovCard').textContent),'the report has the Guaranteed Standards and a letter');
  d.getElementById('repGo').click();ok(H.S.year===2&&H.S.phase==='plan'&&d.getElementById('ov').hidden,'on to year 2');
  // saved, and back after a reload
  const saved=w.localStorage.getItem('wp-save');const w2=boot('wp-a.test',{'wp-save':saved,'wp-seen':'1'});await wait(40);
  ok(w2.__wp.S.year===2&&/Carry on: year 2/.test(w2.document.getElementById('gsGo').textContent),'the game is saved and carries on');
  // pause mid-year and move a job
  {const H2=w2.__wp,d2=w2.document;d2.getElementById('gsGo').click();H2.WP.autoPlan(false);H2.render();d2.getElementById('goBtn').click();if(d2.getElementById('ryGo'))d2.getElementById('ryGo').click();
    await wait(30);H2.pause();if(H2.S.pending){H2.WP.resolve('keep');}
    const mv=H2.S.jobs.find(x=>H2.WP.movable(x)&&x.wk>H2.S.cur+3);
    if(mv){const t=[...Array(52).keys()].find(x=>x>H2.S.cur+1&&x!==mv.wk&&H2.WP.tryPlace(mv,x).ok);d2.querySelector(`.jb[data-j="${mv.id}"]`).click();d2.getElementById('jMove').click();
      d2.querySelector(`.cr.pick .c[data-w="${t}"]`).click();ok(mv.wk===t,'paused: a job that hasn\'t started can be moved');
      ok(!H2.WP.tryPlace(mv,H2.S.cur).ok,'but not into a week that has gone');}
    H2.stopTimer();}
  // today's plan: one year, end screen, submit
  {const w3=boot(SITE),d3=w3.document,H3=w3.__wp;await wait(40);w3.localStorage.setItem('wp-tut','done');
    d3.querySelector('[data-gm="daily"]').click();d3.getElementById('gsGo').click();ok(H3.S.mode==='daily'&&H3.S.years===1,"today's plan from the start page");
    H3.WP.autoPlan(true);H3.render();d3.getElementById('goBtn').click();if(d3.getElementById('ryGo'))d3.getElementById('ryGo').click();
    for(let i=0;i<400&&H3.S.phase==='run';i++){await wait(5);if(H3.S.pending&&!d3.getElementById('ov').hidden)d3.querySelector('[data-pc]').click();}
    d3.getElementById('repGo').click();ok(/Your result/.test(d3.getElementById('ovCard').textContent)&&d3.getElementById('pName'),"today's plan ends with a result to submit");
    d3.getElementById('pName').value='Sparky';d3.getElementById('subBtn').click();await wait(30);
    ok(H3.S.submitted&&H3.S.submitted.rank>=1,`submitted to today's board (#${H3.S.submitted&&H3.S.submitted.rank})`);
    const bd=A.get({game:'wp',mode:'wp-daily-'+H3.S.day});ok(bd.scores.some(x=>x.name==='Sparky'&&x.score===H3.WP.careerScore()),'the board agrees with the game');
    // save online and load on another device
    H3.showMenu();d3.getElementById('syName').value='Sparky';d3.getElementById('syPin').value='4321';d3.getElementById('syGo').click();await wait(30);
    ok(/Saved/.test(d3.getElementById('syncMsg').textContent),'saved online with a name and PIN');
    const w4=boot(SITE),d4=w4.document,H4=w4.__wp;await wait(40);H4.showMenu();d4.querySelector('[data-sy="load"]').click();
    d4.getElementById('syName').value='Sparky';d4.getElementById('syPin').value='4321';d4.getElementById('syGo').click();await wait(30);
    ok(H4.S.seed===H3.S.seed&&H4.S.mode==='daily'&&H4.S.phase==='end','loaded on another device');
    const L=A.post({type:'career',intent:'load',game:'gk',site:SITE,name:'Sparky',pin:'4321',career:{save:'',t:0,best:null}});ok(L.ok&&L.career.save==='','Gatekeeper\'s save under the same name is separate');}
  ok(!w.__errs.length,'no script errors'+(w.__errs.length?': '+w.__errs.join('; '):''));
  if(fails)process.exitCode=1;console.log(fails?`${fails} FAILED`:'all Watt Plan checks pass');
  setTimeout(()=>process.exit(process.exitCode||0),50);
})();
