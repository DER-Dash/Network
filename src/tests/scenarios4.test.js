// Four shifts added in December 2026: Fire at Joule Street, Match night, Roadworks day and Thunderstorm, and the
// pictures that go with them (the fire, cordon and fire engine; the stadium; the roadworks; the shift card scenes).
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');
const CR=fs.readFileSync(path.join(__dirname,'..','..','build','control-room.html'),'utf8');
let errs=[],fails=0;const wait=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};
let doc;
async function start(scn,keep){const d=new JSDOM(CR,{url:'https://e.test/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.matchMedia=()=>({matches:false,addEventListener(){}});w.Element.prototype.scrollIntoView=function(){};w.onerror=(m,s,l,c,e)=>errs.push(scn+': '+(e&&e.stack||m));}});
  await wait(30);doc=d.window.document;doc.querySelector('[data-mode="free"]').click();doc.querySelector(`[data-scn="${scn}"]`).click();doc.getElementById('ovTips').checked=false;doc.getElementById('ovPause').checked=false;doc.getElementById('startBtn').click();
  const h=doc.getElementById('hoGo');if(h&&!doc.getElementById('hoOverlay').hidden)h.click();const G=d.window.__fc;G.S.paused=true;
  // without the random faults, so the scenario's own events can be checked (its own faults have causes written in its build)
  if(!keep)G.S.sched=G.S.sched.filter(f=>G.S.sc.build.toString().includes("'"+f.cause+"'"));return G;}
const until=(G,f,n=300)=>{for(let i=0;i<n&&!f()&&!G.S.ended;i++)G.run(1);return f();};
const to=(G,m)=>{if(G.S.t<m)G.run(m-G.S.t);};
const hasLog=(S,re)=>S.log.some(l=>re.test(l.text));
const vis=id=>{const e=doc.getElementById(id);return !!e&&!e.hasAttribute('hidden');};
(async()=>{
 // ---- the shift list ----
 {const G=await start('quiet');const keys=['fire','match','roads','thunder'];
  ok(keys.every(k=>doc.querySelector(`[data-scn="${k}"]`)),'all four new shifts are on the start screen');
  ok(doc.querySelectorAll('.scn .scn-art').length>=keys.length&&keys.every(k=>doc.querySelector(`[data-scn="${k}"] .scn-art`)),'every shift card has its picture');}

 // ---- Fire at Joule Street ----
 {const G=await start('fire'),S=G.S;
  ok(S.sched.some(f=>f.k==='pt:js'&&f.fire),'the Joule Street transformer fire is scheduled');
  until(G,()=>S.pt.js.fault);const F=S.pt.js.fault;
  ok(F&&F.fire&&F.until>=1200&&S.t>=505&&S.t<=516,'the transformer catches fire at '+S.t+' and is out for the whole shift');
  ok(hasLog(S,/Joule Street 33\/11 kV transformer: transformer fire.*won't be back in service today/),'the alarm says it won\'t be back today');
  G.run(2);ok(vis('scFire')&&!vis('scSteam'),'flames drawn on the transformer');
  until(G,()=>hasLog(S,/cordon/));ok(vis('scCordon')&&vis('scEng1')&&vis('scEng2')&&vis('scHose')&&vis('scWater'),'two fire engines, cordon tape, and a hose playing water on the transformer');
  // the customers come back through the backfeeds and the link, which are outside the cordon
  [0,1,2].forEach(i=>{G.op('lf:js'+i,'open');until(G,()=>!S.lf.js[i],10);});ok(!S.lf.js.some(Boolean),'Joule Street\'s feeder breakers opened from here first');
  ['nop:js1','nop:js2','lk:rj'].forEach(k=>G.op(k,'close'));until(G,()=>S.nop.js[1]&&S.nop.js[2]&&S.lk.rj,120);ok(S.incidents===0,'no switching incident');
  ok(S.nop.js[1]&&S.nop.js[2]&&S.lk.rj,'crews close the Volt Face backfeeds and the Ohm No link (outside the cordon)');
  ok((S.cust.off['js1s0']||0)===0&&(S.cust.off['js2s1']||0)===0&&(S.cust.off['js0s0']||0)===0,'Joule Street\'s customers are back on with no transformer '+JSON.stringify(Object.fromEntries(Object.entries(S.cust.off).filter(([k])=>k.startsWith('js'))))+' sup '+S.sup.js);
  until(G,()=>S.comms.js,200);ok(!!S.comms.js&&vis('cmx_js'),'smoke takes out the Joule Street RTU at '+S.t+', drawn on the diagram');
  G.op('lf:js0','close');G.run(1);const cw=S.crews.find(c=>c.job&&c.job.k==='lf:js0');
  ok(cw&&cw.job.wait===S.cordon.until&&/wait at the tape/.test(doc.body.textContent),'with the RTU out, a crew sent to the breakers will wait at the cordon');
  until(G,()=>!cw.to,60);ok(!cw.to&&doc.getElementById('crew'+cw.n).classList.contains('p-wait')&&/Waiting at the cordon/.test(doc.getElementById('crs'+cw.n).textContent),'it parks at the tape and waits');
  to(G,670);ok(vis('scEng1')&&!vis('scEng2')&&doc.getElementById('scWater').classList.contains('damp')&&vis('scSteam')&&!vis('scFire'),'damping down: one engine left, water and steam, no flames');
  to(G,692);ok(!vis('scCordon')&&!vis('scHose')&&hasLog(S,/cordon is lifted/),'11:30: the cordon is lifted and the hose is in');
  until(G,()=>S.lf.js[0],10);ok(S.lf.js[0],'the waiting crew goes in and closes the breaker at '+S.t);
  to(G,700);ok(!vis('scEng1'),'and the fire engine has driven away');
  to(G,1110);ok(!S.lost,'still running at 18:30 on backfeeds: '+['js0s0','js1s1','js2s1'].map(k=>k+' off '+(S.cust.off[k]||0)).join(', '));}

 // ---- Match night ----
 {const G=await start('match'),S=G.S;
  ok(S.t===720&&G.comps(1125,false).fk.js1>1.5&&G.comps(900,false).fk.js1===1,'the stadium load builds from 17:00 ('+G.comps(1125,false).fk.js1.toFixed(2)+'× at 18:45)');
  const d=m=>G.comps(m,true).demand;ok(d(1236)/d(1226)>1.04&&d(1300)/d(1290)>1.03,'half-time and full-time TV pickups across the canyon');
  ok(doc.getElementById('pri_js1')&&doc.getElementById('pri_js1').classList.contains('idle')&&vis('scStad')&&doc.querySelectorAll('#scStad .crowd circle.in').length===0,'the stadium is drawn, empty, not yet counting as a priority customer');
  to(G,1030);ok(doc.getElementById('pri_js1').getAttribute('class').indexOf('idle')<0&&doc.getElementById('scStad').classList.contains('lit')&&hasLog(S,/floodlights/),'17:00: floodlights on, and the stadium is a priority customer');
  until(G,()=>S.lff.js[1],200);ok(S.lff.js[1]&&S.lff.js[1].sec===0&&S.t>=1150&&S.t<=1166,'a fault on the stadium\'s feeder before kick-off, at '+S.t);
  G.run(3);ok((S.cust.pmin.js1||0)>0&&doc.getElementById('scStad').classList.contains('dark'),'the stadium is off: priority points are being lost and its lights are out');
  ok(hasLog(S,/The stadium costs 20 extra points/),'the alarm says what it costs');
  // the stadium is in the far half: open the mid-point switch and back it up from Volt Face
  G.op('mid:js1','open');until(G,()=>!S.mid.js[1]);G.op('nop:js1','close');until(G,()=>S.nop.js[1]);
  const fl=()=>+doc.getElementById('scStad').style.getPropertyValue('--fl');
  ok(!(S.cust.off['js1s1']>0)&&fl()<.3,'backfed from Volt Face: the stadium is back on, its floodlights warming up ('+fl()+')');
  G.run(9);ok(fl()===1&&doc.getElementById('scStad').classList.contains('lit'),'floodlights at full brightness 8 minutes later');
  to(G,1200);ok(doc.querySelectorAll('#scStad .crowd circle.in').length>40&&/JPK \d-\d VFC \d+'/.test(doc.getElementById('scScore').textContent),'a full crowd and the score: '+doc.getElementById('scScore').textContent);
  to(G,1236);ok(doc.getElementById('mimic').classList.contains('kettle')&&doc.getElementById('scScore').textContent.endsWith('HT'),'half-time: kettles on everywhere');
  to(G,1250);ok(!doc.getElementById('mimic').classList.contains('kettle'),'second half');
  to(G,1380);ok(S.ended,'shift ends at 23:00');}

 // ---- Roadworks day ----
 {const G=await start('roads'),S=G.S;
  const digs=S.sched.filter(f=>/Station Road/.test(f.cause));
  ok(digs.length===4&&digs.filter(f=>f.k==='lv:ml0').length===2&&digs.some(f=>f.k==='lv:js0')&&digs.some(f=>f.k==='fd:ml'),'four dig-ins planned: Marsh Road twice, High Street, then the 33 kV cable');
  ok(doc.querySelectorAll('.sc-road').length>=2&&!vis('scRoad33'),'roadworks drawn on Marsh Road and High Street');
  G.op('nop:hw1','close');const c=S.crews.find(c=>c.to);const tr=c.arr-c.dep;
  const Q=await start('quiet'),QS=Q.S;Q.op('nop:hw1','close');const qc=QS.crews.find(c=>c.to);const tq=qc.arr-qc.dep;
  ok(tr>=Math.round(tq*1.4),`crews are slower in the traffic: ${tr} min against ${tq} min on a normal day`);}
 {const G=await start('roads'),S=G.S;
  until(G,()=>S.lff.ml[0],200);ok(S.lff.ml[0]&&S.lff.ml[0].sec===1&&/Station Road/.test(S.lff.ml[0].label),'first dig-in: Marsh Road, far half');
  until(G,()=>S.lff.js[0],250);ok(S.lff.js[0]&&S.lff.js[0].sec===0,'second: High Street, near half');
  until(G,()=>S.fd.ml.fault,600);ok(S.fd.ml.fault&&!S.fd.ml.fault.planned&&S.t>=960,'then the 33 kV cable to Shocking Place, at '+S.t);
  G.run(6);ok(vis('scRoad33'),'a digger drawn on the 33 kV cable');
  ok(hasLog(S,/gone through the 33 kV cable/),'and the contractor owns up');}

 // ---- Thunderstorm ----
 {const G=await start('thunder',true),S=G.S;
  ok(doc.getElementById('wx').className.includes('wx-heat'),'a hot morning');
  const sol=m=>G.comps(m,false).solar,d0=S.sc.dark;const with_=sol(1020);S.sc.dark=null;const without=sol(1020);S.sc.dark=d0;
  ok(with_<without*.2,'storm cloud kills the solar output at 17:00 ('+with_.toFixed(1)+' MW, not '+without.toFixed(1)+')');
  const lt=S.sched.filter(f=>/Lightning/.test(f.cause));
  ok(lt.filter(f=>f.tr).length===9&&lt.filter(f=>f.k.startsWith('lv:')&&!f.tr).length===3&&lt.filter(f=>f.k.startsWith('ar:')).length===3&&lt.some(f=>f.k.startsWith('fd:')),'three bands, each with three transient trips, one that locks out and a 33 kV reclose; one 33 kV fault');
  ok(lt.every(f=>f.m>=950),'no lightning before the storm arrives');
  to(G,935);ok(doc.getElementById('wx').className.includes('wx-storm'),'15:30: the sky turns to storm');
  to(G,1140);ok(S.recloses>=4,'auto-recloses in the bursts: '+S.recloses);
  ok(S.commsPlan.length===1&&S.commsPlan[0].done,'lightning took out an RTU for a while');
  to(G,1180);ok(doc.getElementById('wx').className.includes('wx-rain'),'the storms pass, rain behind them');}

 // ---- crews: status line, parked van ----
 {const G=await start('quiet'),S=G.S;G.op('nop:hw1','close');G.run(1);const c=S.crews.find(c=>c.to),g=doc.getElementById('crew'+c.n);
  ok(/^→ \d\d:\d\d$/.test(doc.getElementById('crs'+c.n).textContent)&&g.classList.contains('drive'),'a crew on the move shows when it will get there: '+doc.getElementById('crs'+c.n).textContent);
  until(G,()=>!c.job,60);ok(g.classList.contains('park')&&doc.getElementById('crs'+c.n).textContent==='','on site: its van parked beside it, clear of the equipment '+g.getAttribute('class')+' '+g.getAttribute('transform')+' '+g.dataset.pkok);}
 {const G=await start('roads'),S=G.S;G.op('nop:hw1','close');G.run(1);const c=S.crews.find(c=>c.to);ok(/slow traffic/.test(doc.getElementById('crs'+c.n).textContent),'Roadworks day: slow traffic on the van\'s label');}
 // ---- every new shift runs to the end with its handover and night falling ----
 for(const k of ['fire','match','roads','thunder']){const G=await start(k,true),S=G.S;G.run(2000);
   ok(S.ended&&!!S.final,k+': runs to the end of the shift ('+(S.lost?'site lost, unattended':'grade '+S.final.grade)+')');}
 {const G=await start('match');to(G,1200);ok(doc.getElementById('mimic').classList.contains('night')&&+doc.getElementById('wx').style.getPropertyValue('--night')>.5,'night falls on the diagram on Match night '+G.S.t+' '+doc.getElementById('wx').style.getPropertyValue('--night')+' '+doc.getElementById('mimic').getAttribute('class'));
  const Q=await start('quiet');to(Q,720);ok(!doc.getElementById('mimic').classList.contains('night'),'and it\'s daytime at noon');}
 ok(!errs.length,'no script errors '+errs.slice(0,3).join(' | '));process.exit(fails?1:0);})();
