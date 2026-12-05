/*! Losing Control · Power Cut: the switching engine and network drawing, shared by the game (one player), the live
 * wall (co-op host and tiles) and phones playing co-op. No page code in here: plain data in, plain data and SVG out.
 * © 2026 Steve Backhouse. All rights reserved. */
const PC=(function(){
'use strict';
/* ---------- The network ----------
 * Canyon Primary's 11 kV busbar feeds a row of feeders. Each feeder: a circuit breaker (CB) at the primary, three
 * sections with a remote-controlled switch between each, and normally open points (NOPs) to the next feeder, one in
 * the middle section and one at the far end. Only breakers can clear a fault; switches can't. Fault passage
 * indicators on the switches light when fault current goes through them. Overhead feeders auto-reclose once. */
const FEEDERS=[
  {name:'Kings Hill',oh:1,rating:6,secs:[['Kings Hill village',1200,1.6],['Hertz House Farm',500,0.9],['Pylon Lane',900,1.4]]},
  {name:'Station Road',oh:0,rating:8,secs:[['Town Centre',800,2.2],['Station Quarter',600,1.6],['Mill Lane',1400,1.8]]},
  {name:'Ohm Street',oh:0,rating:8,secs:[['Ohm Street',1500,1.9],['Canyon General Hospital',300,1.5,'hosp'],['Resistor Row',1300,1.7]]},
  {name:'Watt Way',oh:1,rating:6,secs:[['High Street',1100,1.6],['Watt Way Care Home',700,1.0,'care'],['Circuit Park',1000,1.4]]},
  {name:'Joule Park',oh:0,rating:8,secs:[['Joule Park',1400,1.8],['Faraday Fields',1200,1.6],['Volta Close',900,1.5]]},
  {name:'Ampere Avenue',oh:1,rating:6,secs:[['Ampere Avenue',1000,1.5],['Tesla Terrace',800,1.2],['Dynamo Farm',400,0.9]]}];
const PRIO={hosp:{label:'Hospital',ch:'H',grace:45,pen:40,txt:'running on its standby generator'},care:{label:'Care home',ch:'C',grace:15,pen:25,txt:'residents’ equipment is on battery'}};
const DEMAND=[[960,.68],[1000,.8],[1035,.94],[1065,1],[1095,1],[1140,.93],[1200,.83],[1260,.74]];
const TRAVEL=12,PATROL=6,FIX_CABLE=40,FIX_OH=30,SHORT_INT=3,AR_DEAD=1;
const OH_CAUSES=['Tree branch blown onto the line','Lightning strike on the line','Conductor clash in the wind','Broken insulator'];
const CABLE_CAUSES=['Cable joint failure','Digger hit the cable','Cable insulation failure'];
const TRANS_CAUSES=['Branch brushed the line in a gust','Lightning flashover','Bird on the line'];
const COLS=['#2f6fd6','#c05a12','#7b3fc9','#0f8a7a','#b8327a','#5a7d12'];// a colour per feeder: lines show which feeder supplies them

function rngFrom(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h|0;}
function interp(k,x){for(let i=1;i<k.length;i++){if(x<=k[i][0]){const[a,u]=k[i-1],[b,v]=k[i];return u+(v-u)*(x-a)/(b-a);}}return k[k.length-1][1];}
const fmtT=m=>{m=Math.round(m);return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const nf=n=>Math.round(n).toLocaleString('en-GB');
const pick=(r,a)=>a[Math.floor(r()*a.length)];

/* ---------- Make a game ----------
 * o.n: feeders (4 for one player, 6 for co-op); o.seed: same seed, same storm (races, the daily game); o.rate: game
 * minutes per second; o.crews. */
function make(o){o=o||{};const n=o.n||4,r=rngFrom(o.seed|0||1);
  const lv=o.level==='easy'||o.level==='pro'?o.level:'normal';
  const S={level:lv,mult:o.mult||1,travel:lv==='easy'?8:lv==='pro'?16:TRAVEL,n,t:960,start:960,end:1260,rate:o.rate||2,secs:[],sw:[],ix:{},adj:[],faults:{},fid:0,ar:{},arLock:{},tripped:{},crews:[],
    own:[],par:[],load:[],ov:[],live:[],offAt:[],ciDone:[],sup:0,cml:0,ci:0,pen:0,prioOff:{},ev:[],evN:0,sched:[],ended:false,
    stats:{trips:0,onto:0,ovTrips:0,short:0,found:0,fixed:0,wrong:0,perm:0},maxSup:0,custTotal:0,rng:r,seed:o.seed|0,coop:!!o.coop,patch:null};
  for(let f=0;f<n;f++){const F=FEEDERS[f];F.secs.forEach((x,i)=>{S.secs.push({id:f*3+i,f,i,name:x[0],c:x[1],mw:x[2],prio:x[3]||null,oh:F.oh});S.custTotal+=x[1];});
    addSw(S,{k:'cb'+f,type:'cb',a:-1,b:f*3,norm:1,f});addSw(S,{k:'s'+f+'1',type:'sw',a:f*3,b:f*3+1,norm:1,f});addSw(S,{k:'s'+f+'2',type:'sw',a:f*3+1,b:f*3+2,norm:1,f});}
  for(let f=0;f<n-1;f++){addSw(S,{k:'m'+f,type:'nop',a:f*3+1,b:(f+1)*3+1,norm:0,f,g:f+1});addSw(S,{k:'e'+f,type:'nop',a:f*3+2,b:(f+1)*3+2,norm:0,f,g:f+1});}
  S.secs.forEach(()=>{S.adj.push([]);});S.sw.forEach((w,j)=>{if(w.a>=0)S.adj[w.a].push(j);S.adj[w.b].push(j);});
  for(let c=0;c<(o.crews||(n>4?3:2));c++)S.crews.push({id:c,name:['Crew A','Crew B','Crew C'][c],st:'free',at:-1,until:0});
  S.maxSup=S.custTotal*(S.end-S.start);
  S.sched=plan(S,r);solve(S);S.live=S.own.map(x=>x>=0);S.offAt=S.secs.map(()=>-1);S.ciDone=S.secs.map(()=>false);S.ov=Array(n).fill(0);
  return S;}
function addSw(S,w){w.closed=w.norm;w.flag=0;S.ix[w.k]=S.sw.length;S.sw.push(w);}

// The storm: when and where faults strike. Slots keep each game varied but fair: the first is a transient on an
// overhead line (auto-reclose deals with it), then permanent faults that need finding, isolating and backfeeding.
function plan(S,r){const n=S.n,oh=S.secs.filter(s=>s.oh).map(s=>s.id),all=S.secs.map(s=>s.id),cab=S.secs.filter(s=>!s.oh&&s.i<2).map(s=>s.id);
  // Four faults for one player, spaced so each permanent one can be found, isolated, backfed and repaired before the
  // next: a transient, then three permanent (about 40 seconds apart at the stand's speed). Team games add three more.
  const P=[{t:975,kind:'trans',c:oh},{t:995,kind:'perm',c:cab},{t:1075,kind:'perm',c:all.filter(i=>i%3<2)},{t:1165,kind:'perm',c:oh}];
  // Levels (one player): easy drops the last fault and crews arrive sooner; pro adds a late fault and crews take longer.
  if(n<=4&&S.level==='easy')P.pop();
  if(n<=4&&S.level==='pro')P.push({t:1210,kind:'perm',c:cab});
  if(n>4)P.push({t:1030,kind:'perm',c:all.filter(i=>i>=9)},{t:1120,kind:'perm',c:all},{t:1210,kind:'trans',c:oh});
  return P.sort((a,b)=>a.t-b.t).map(p=>({t:p.t+Math.floor(r()*6),kind:p.kind,c:p.c,r:r(),r2:r(),done:false}));}

/* ---------- Load flow: which feeder supplies each section ----------
 * Breadth first from every closed breaker, through closed switches. A loop (two feeders paralleled through a NOP)
 * just splits between them. */
const df=S=>interp(DEMAND,S.t);
const secMW=(S,s)=>S.secs[s].mw*df(S);
function solve(S){const N=S.secs.length,own=Array(N).fill(-1),par=Array(N).fill(-1),q=[];
  S.sw.forEach((w,j)=>{if(w.type==='cb'&&w.closed&&own[w.b]<0){own[w.b]=w.f;par[w.b]=j;q.push(w.b);}});
  for(let h=0;h<q.length;h++){const s=q[h];S.adj[s].forEach(j=>{const w=S.sw[j];if(!w.closed||w.type==='cb')return;const o=w.a===s?w.b:w.a;if(own[o]<0){own[o]=own[s];par[o]=j;q.push(o);}});}
  S.own=own;S.par=par;S.load=Array(S.n).fill(0);own.forEach((f,s)=>{if(f>=0)S.load[f]+=secMW(S,s);});}
const other=(w,s)=>w.a===s?w.b:w.a;
function comp(S,s){const seen=new Set([s]),q=[s];for(let h=0;h<q.length;h++)S.adj[q[h]].forEach(j=>{const w=S.sw[j];if(w.closed&&w.type!=='cb'){const o=other(w,q[h]);if(!seen.has(o)){seen.add(o);q.push(o);}}});return[...seen];}
const isolated=(S,s)=>S.adj[s].every(j=>!S.sw[j].closed);
const pct=(S,f)=>S.load[f]/FEEDERS[f].rating;

function say(S,m,lvl,o){S.evN++;S.ev.push({n:S.evN,t:S.t,m,lvl:lvl||'info',...(o||{})});if(S.ev.length>40)S.ev.shift();}

// Protection: any live section with a fault trips every breaker feeding it. The fault indicators light along the path
// the fault current took, from the breaker to the fault.
function protect(S,cause){let any=false;
  for(let pass=0;pass<4;pass++){solve(S);let hit=false;
    Object.values(S.faults).forEach(F=>{const s=F.s;if(S.own[s]<0)return;hit=true;any=true;F.seen=true;
      let x=s;while(x>=0&&S.par[x]>=0){const w=S.sw[S.par[x]];if(w.type!=='cb'){w.flag=F.id;x=other(w,x);}else break;}
      const cs=comp(S,s),cbs=S.sw.filter(w=>w.type==='cb'&&w.closed&&cs.includes(w.b));
      cbs.forEach(w=>{w.closed=0;S.stats.trips++;S.tripped[w.f]=1;const fd=FEEDERS[w.f],canAR=fd.oh&&!S.arLock[w.f]&&cause!=='manual';
        if(canAR){S.ar[w.f]=S.t+AR_DEAD;S.arLock[w.f]=true;}
        say(S,`${fd.name} breaker tripped${canAR?': auto-reclose in a moment':''}.`,'alarm',{f:w.f,trip:1});});
      if(cause==='manual'||cause==='close'){S.stats.onto++;S.pen+=300;say(S,'You closed onto a fault: the breaker tripped again. −300 points. Use the fault indicators to find it first.','alarm',{onto:1});}
      if(F.kind==='trans')F.clearAt=S.t+AR_DEAD;});
    if(!hit)break;}
  return any;}

// After every change: who's on supply, interruptions starting and ending (back within 3 minutes doesn't count)
function settle(S,cause){protect(S,cause);solve(S);
  S.secs.forEach((x,s)=>{const on=S.own[s]>=0;if(on===S.live[s])return;S.live[s]=on;
    if(!on){S.offAt[s]=S.t;S.ciDone[s]=false;}
    else{const d=S.t-S.offAt[s];if(S.offAt[s]>=0&&d<SHORT_INT&&!S.ciDone[s]){S.sup+=x.c*d;S.cml-=x.c*d;S.stats.short++;}S.offAt[s]=-1;}});}

/* ---------- One step of the game clock ---------- */
function step(S,dtm){if(S.ended)return;dtm=Math.min(dtm,S.end-S.t);const t0=S.t;S.t+=dtm;
  // faults due
  S.sched.forEach(p=>{if(p.done||S.t<p.t)return;p.done=true;
    let c=p.c.filter(s=>S.live[s]&&!S.faults[s]);if(!c.length)c=S.secs.map(x=>x.id).filter(s=>S.live[s]&&!S.faults[s]);if(!c.length)return;
    const s=c[Math.floor(p.r*c.length)],sec=S.secs[s],kind=p.kind==='trans'?'trans':sec.oh?'oh':'cable';
    if(kind!=='trans')S.stats.perm++;S.faults[s]={id:++S.fid,s,kind,cause:pick(()=>p.r2,kind==='trans'?TRANS_CAUSES:kind==='oh'?OH_CAUSES:CABLE_CAUSES),seen:false,found:false,t:S.t};
    settle(S,'fault');});
  // transient faults clear in the dead time
  Object.values(S.faults).forEach(F=>{if(F.kind==='trans'&&F.clearAt&&S.t>=F.clearAt){clearFault(S,F,false);}});
  // auto-reclose
  Object.keys(S.ar).forEach(f=>{if(S.t<S.ar[f])return;delete S.ar[f];const w=S.sw[S.ix['cb'+f]];if(w.closed)return;w.closed=1;S.tripped[f]=0;
    const before=S.stats.trips;settle(S,'ar');
    if(S.stats.trips>before)say(S,`${FEEDERS[f].name}: auto-reclose failed. Locked out: it's a permanent fault.`,'alarm',{f:+f});
    else{S.arLock[f]=false;say(S,`${FEEDERS[f].name}: auto-reclosed. Back on: the fault was transient.`,'ok',{f:+f});}});
  solve(S);
  // overloads: over 100% the breaker trips after 15 minutes, over 125% after 4
  for(let f=0;f<S.n;f++){const p=pct(S,f),w=S.sw[S.ix['cb'+f]];
    if(w.closed&&p>1){const was=S.ov[f];S.ov[f]+=dtm;const lim=p>1.25?4:15;
      if(was===0)say(S,`${FEEDERS[f].name} is overloaded (${Math.round(p*100)}%). Move some load off it or the breaker will trip.`,'warn',{f});
      if(S.ov[f]>=lim){w.closed=0;S.tripped[f]=1;S.ov[f]=0;S.stats.ovTrips++;S.pen+=300;say(S,`${FEEDERS[f].name} breaker tripped on overload. −300 points.`,'alarm',{f,trip:1});settle(S,'ov');}}
    else S.ov[f]=0;}
  // crews
  S.crews.forEach(c=>{if(c.st==='free'||S.t<c.until&&c.st!=='wait')return;const sec=S.secs[c.at],F=S.faults[c.at];
    if(c.st==='go'){if(F&&F.kind!=='trans'){F.found=true;S.stats.found++;c.st='wait';
        say(S,`${c.name} found the fault at ${sec.name}: ${F.cause.toLowerCase()}.${isolated(S,c.at)?'':' Isolate it so they can work: open the switches either side.'}`,'warn',{s:c.at});}
      else{c.st='patrol';c.until=S.t+PATROL;}}
    else if(c.st==='patrol'){S.stats.wrong++;say(S,`${c.name}: no fault found at ${sec.name}. Back at the depot.`,'info',{s:c.at});c.st='free';c.at=-1;}
    else if(c.st==='wait'){if(isolated(S,c.at)){c.st='fix';c.until=S.t+(F&&F.kind==='oh'?FIX_OH:FIX_CABLE);say(S,`${c.name} is repairing ${sec.name}. Its switches are locked off until they finish.`,'info',{s:c.at});}}
    else if(c.st==='fix'){if(F)clearFault(S,F,true);S.stats.fixed++;say(S,`${c.name} has repaired ${sec.name}. Switch it back in.`,'ok',{s:c.at});c.st='free';c.at=-1;}});
  // customers and points
  const dt=S.t-t0;
  S.secs.forEach((x,s)=>{if(S.live[s])S.sup+=x.c*dt;else{S.cml+=x.c*dt;if(!S.ciDone[s]&&S.t-S.offAt[s]>=SHORT_INT){S.ciDone[s]=true;S.ci+=x.c;}}
    if(x.prio){const P=PRIO[x.prio];if(!S.live[s]){const k=S.t-S.offAt[s];if(k>P.grace){S.pen+=P.pen*dt;if(!S.prioOff[s]){S.prioOff[s]=1;say(S,`${x.name}: off for over ${P.grace} minutes. Every minute now costs ${P.pen} points.`,'alarm',{s});}}
      else if(k>=SHORT_INT&&!S.prioOff[s]){S.prioOff[s]=.5;say(S,`${x.name} is off: ${P.txt}. Get it back on within ${P.grace} minutes.`,'warn',{s});}}else S.prioOff[s]=0;}});
  if(S.t>=S.end)finish(S);}
function clearFault(S,F,fixed){delete S.faults[F.s];S.sw.forEach(w=>{if(w.flag===F.id)w.flag=0;});}
function finish(S){if(S.ended)return;S.ended=true;
  const normal=!Object.keys(S.faults).length&&S.sw.every(w=>!!w.closed===!!w.norm);if(normal){S.normalBonus=500;}
  say(S,'End of the shift.','info');}
const score=S=>Math.max(0,Math.round((S.sup/100-S.pen+(S.normalBonus||0))*(S.mult||1)));// mult: the level (easy 0.8, pro 1.2)
const supPct=S=>S.maxSup?S.sup/(S.custTotal*Math.max(1,S.t-S.start))*100:100;
function grade(S){const p=S.sup/S.maxSup*100,G=S.n>4?[90,86,79]:[91,87,80];return p>=G[0]?'A':p>=G[1]?'B':p>=G[2]?'C':'D';}

/* ---------- Commands: toggle a switch, send a crew ----------
 * who: in co-op, the player (their patch decides which switches they can work). Returns {ok, m}. */
function canWork(S,w,who){if(!S.patch||who==null)return true;const mine=S.patch[who];if(!mine)return false;
  const free=f=>S.patchFree&&S.patchFree[f];return mine.includes(w.f)||(w.g!=null&&mine.includes(w.g))||free(w.f)||(w.g!=null&&free(w.g));}
function act(S,c,who){if(S.ended)return{ok:false};
  if(c.op==='tog'){const j=S.ix[c.k],w=S.sw[j];if(!w)return{ok:false};
    if(!canWork(S,w,who))return{ok:false,m:'That switch is in a teammate’s patch: ask them.'};
    if(c.to!=null&&!!c.to===!!w.closed)return{ok:true};
    if(!w.closed){const lock=[w.a,w.b].find(s=>s>=0&&S.crews.some(k=>k.st==='fix'&&k.at===s));
      if(lock!=null){say(S,`Locked off: ${S.crews.find(k=>k.st==='fix'&&k.at===lock).name} is working on ${S.secs[lock].name}.`,'warn',{s:lock});return{ok:false,m:'locked'};}
      w.closed=1;if(w.type==='cb'){S.arLock[w.f]=true;delete S.ar[w.f];S.tripped[w.f]=0;}
      const before=S.stats.trips;settle(S,w.type==='cb'?'manual':'close');
      if(w.type==='cb'&&S.stats.trips===before)S.arLock[w.f]=false;
      say(S,`${swName(S,w)} closed.`,'act',{k:w.k,who});}
    else{w.closed=0;if(w.type==='cb')delete S.ar[w.f];settle(S,'open');say(S,`${swName(S,w)} opened.`,'act',{k:w.k,who});}
    return{ok:true};}
  if(c.op==='crew'){const s=c.s|0,sec=S.secs[s];if(!sec)return{ok:false};
    if(S.crews.some(k=>k.st!=='free'&&k.at===s))return{ok:false,m:'A crew is already on its way there.'};
    const k=S.crews.find(k=>k.st==='free');if(!k){say(S,'No crews free: they’re all out on jobs.','warn');return{ok:false,m:'No crews free'};}
    k.st='go';k.at=s;k.until=S.t+S.travel;say(S,`${k.name} heading to ${sec.name} (about ${S.travel} minutes).`,'act',{s,who});return{ok:true};}
  return{ok:false};}
function swName(S,w){const F=FEEDERS[w.f];if(w.type==='cb')return`${F.name} breaker`;if(w.type==='sw')return`${F.name} switch ${w.k.slice(-1)}`;
  return`${F.name}–${FEEDERS[w.g].name} ${w.k[0]==='m'?'middle':'end'} NOP`;}

/* ---------- Advice: the next thing to do, in plain words ----------
 * Uses only what the player could know: trips, fault indicators and crews' reports. */
function suspect(S){// faults that have tripped something: the section just past the last lit indicator
  return Object.values(S.faults).filter(F=>F.seen&&F.kind!=='trans');}
function hint(S){const nm=s=>S.secs[s].name;
  const arf=Object.keys(S.ar);if(arf.length)return{lvl:'warn',text:`${FEEDERS[arf[0]].name} has tripped. Auto-reclose will try it again in a moment.`,sub:'Overhead lines often have passing faults. Wait and see if it holds.'};
  for(let f=0;f<S.n;f++){const p=pct(S,f);if(p>1)return{lvl:'alarm',text:`${FEEDERS[f].name} is overloaded at ${Math.round(p*100)}%.`,sub:'Move a section onto a neighbouring feeder with spare capacity: close a NOP, then open a switch to split.'};}
  const sus=suspect(S);
  for(const F of sus){if(isolated(S,F.s))continue;const lit=S.sw.some(w=>w.flag===F.id);
    return{lvl:'alarm',text:`${FEEDERS[S.secs[F.s].f].name} has a fault. ${lit?'It’s just past the last lit fault indicator.':'No indicators lit: it’s in the first section, next to the breaker.'}`,
      sub:`Open the switches either side of the faulty section to isolate it.${S.secs[F.s].i===0?' The breaker counts as one side.':''}`};}
  const dead=S.secs.filter(x=>!S.live[x.id]&&!S.faults[x.id]);
  if(dead.length){const d=dead.slice(0,2).map(x=>x.name).join(' and ');
    return{lvl:'warn',text:`Get ${d}${dead.length>2?` and ${dead.length-2} more`:''} back on.`,sub:'Close a breaker or a NOP to a neighbouring feeder. Watch its load: the bars show how full each feeder is.'};}
  for(const F of sus){if(!S.crews.some(k=>k.at===F.s&&k.st!=='free'))return{lvl:'warn',text:`Send a crew to ${nm(F.s)}.`,sub:'Tap the faulty section, then Send a crew. They can only work once it’s isolated.'};}
  const offs=S.secs.filter(x=>!S.live[x.id]);if(offs.length){const k=S.crews.find(c=>c.st!=='free'&&offs.some(x=>x.id===c.at));
    return{lvl:'warn',text:`${offs.map(x=>x.name).join(' and ')} ${offs.length>1?'are':'is'} off until the repair.`,sub:k?`${k.name} is ${k.st==='fix'?'repairing it':'on the way'}. Everyone else is on: keep an eye on the feeder loads.`:'Everyone else is on. Keep an eye on the feeder loads as demand rises.'};}
  const ab=S.sw.filter(w=>!!w.closed!==!!w.norm);
  if(ab.length&&!Object.keys(S.faults).length)return{lvl:'ok',text:'All the lights are on. Repairs done.',sub:'Put the network back to normal: close the switches, open the NOPs. +500 if it’s normal at 21:00.'};
  return{lvl:'ok',text:'All the lights are on.',sub:S.t<1000?'Stormy evening ahead. Watch for breakers tripping.':'Watch the feeder loads, and wait for the next fault.'};}

/* ---------- The demo bot (and test player): find, isolate, backfeed, send crews, put back to normal ---------- */
function bot(S,o){o=o||{};const out=[],look=Math.max(df(S),interp(DEMAND,Math.min(S.end,S.t+40)));
  const tog=(k,to,why)=>out.push({op:'tog',k,to,why});
  if(Object.keys(S.ar).length)return out;// a breaker is about to auto-reclose: wait for it
  // isolate the faults the indicators point to
  for(const F of suspect(S)){const s=F.s;const cl=S.adj[s].filter(j=>S.sw[j].closed);if(cl.length){cl.forEach(j=>tog(S.sw[j].k,0,'iso'));return out;}}
  // crews to isolated faults
  for(const F of suspect(S)){if(!S.crews.some(k=>k.at===F.s&&k.st!=='free')&&S.crews.some(k=>k.st==='free')){out.push({op:'crew',s:F.s,why:'crew'});return out;}}
  // overloads: move the farthest section onto a neighbour with room
  for(let f=0;f<S.n;f++){if(S.load[f]/df(S)*look/FEEDERS[f].rating<=.97)continue;
    const mine=S.secs.filter(x=>S.own[x.id]===f).map(x=>x.id).sort((a,b)=>(b%3)-(a%3));
    for(const s of mine){const ps=S.par[s];if(ps<0||S.sw[ps].type==='cb')continue;
      const alt=S.adj[s].filter(j=>!S.sw[j].closed&&j!==ps).map(j=>({j,o:other(S.sw[j],s)})).filter(x=>S.own[x.o]>=0&&S.own[x.o]!==f&&!S.faults[s]);
      const fits=alt.filter(x=>(S.load[S.own[x.o]]+secMW(S,s))/df(S)*look<=FEEDERS[S.own[x.o]].rating*.95);
      // only move a section whose own downstream (beyond it on this feeder) is small
      const below=S.adj[s].filter(j=>j!==ps&&S.sw[j].closed&&S.par[other(S.sw[j],s)]===j).length;
      if(fits.length&&!below){tog(S.sw[ps].k,0,'move');tog(S.sw[fits[0].j].k,1,'move');return out;}}}
  // restore dead healthy sections, one at a time, splitting groups that would overload
  const known=s=>!!(S.faults[s]&&S.faults[s].seen);
  let best=null;
  S.sw.forEach(w=>{if(w.closed)return;const sides=w.type==='cb'?[[-1,w.b]]:[[w.a,w.b],[w.b,w.a]];
    sides.forEach(([l,d])=>{if(S.live[d]||known(d))return;if(l>=0&&!S.live[l])return;const f=l<0?w.f:S.own[l];
      const g=comp(S,d);if(g.some(known)||g.some(x=>S.live[x]))return;
      const add=g.reduce((a,x)=>a+S.secs[x].mw,0)*look,room=FEEDERS[f].rating*.95-S.load[f]/df(S)*look-add;
      const v={k:w.k,room,size:g.length,g,d};if(room>=0&&(!best||room>best.room))best=v;
      if(room<0&&g.length>1&&(!best||best.split&&best.room<room))best={...v,split:true};});});
  if(best&&!best.split){tog(best.k,1,best.k.startsWith('cb')?'cb':best.k[0]==='s'?'sw':'nop');return out;}
  if(best&&best.split){const j=S.adj[best.d].find(j=>S.sw[j].closed&&best.g.includes(other(S.sw[j],best.d)));if(j!=null){tog(S.sw[j].k,0,'split');return out;}}
  // a repaired feeder takes its own sections back from its neighbours (frees their capacity)
  for(const x of S.secs){const s=x.id,f=x.f,o=S.own[s];if(o<0||o===f||S.faults[s])continue;const ps=S.par[s];if(ps<0||S.sw[ps].type!=='nop')continue;
    const home=S.adj[s].find(j=>S.sw[j].norm&&!S.sw[j].closed&&S.sw[j].f===f);if(home==null)continue;const w=S.sw[home],u=w.type==='cb'?-2:other(w,s);
    if(u!==-2&&S.own[u]!==f)continue;if(u===-2)continue;
    const g=comp(S,s).filter(y=>S.own[y]===o&&S.secs[y].f===f),add=g.reduce((a,y)=>a+S.secs[y].mw,0)*look;
    if(S.load[f]/df(S)*look+add>FEEDERS[f].rating*.95)continue;
    // only the sections beyond s that came through s go with it, so open the NOP it came in on, then close the way home
    tog(S.sw[ps].k,0,'home');tog(w.k,1,'home');return out;}
  // repaired and nothing outstanding: back to normal running
  if(!Object.keys(S.faults).length&&!o.noNormal&&S.secs.every(x=>S.live[x.id])){const ab=S.sw.filter(w=>!!w.closed!==!!w.norm);
    if(ab.length){ab.filter(w=>!w.norm).forEach(w=>tog(w.k,0,'normal'));ab.filter(w=>w.norm).sort((a,b)=>a.type==='cb'?1:-1).forEach(w=>tog(w.k,1,'normal'));return out;}}
  return out;}

/* ---------- A snapshot: everything the drawing, the wall and the phones need ---------- */
function view(S){const ff=S.secs.map(x=>{const F=S.faults[x.id],c=S.crews.find(k=>k.at===x.id&&k.st!=='free');return F&&F.found?(c&&c.st==='fix'?'r':'f'):'-';}).join('');
  return{t:Math.round(S.t*10)/10,n:S.n,live:S.secs.map(x=>S.own[x.id]).join(','),sw:S.sw.map(w=>w.closed?1:0).join(''),fl:S.sw.map(w=>w.flag?1:0).join(''),
    ld:S.load.map((l,f)=>Math.round(l/FEEDERS[f].rating*100)),par:S.par.join(','),ov:S.ov.map(v=>Math.round(v)),ff,
    cr:S.crews.map(k=>[k.st,k.at,Math.max(0,Math.round(k.until-S.t))]),ar:Object.keys(S.ar).map(Number),lock:Object.keys(S.tripped).filter(f=>S.tripped[f]&&!S.sw[S.ix['cb'+f]].closed&&!S.ar[f]).map(Number),
    score:score(S),ci:S.ci,fixed:S.stats.fixed,off:S.secs.reduce((a,x)=>a+(S.live[x.id]?0:x.c),0),cml:Math.round(S.cml),ci:S.ci,pct:Math.round(supPct(S)*10)/10,end:S.ended?1:0};}

/* ---------- Drawing the network, in the style of Losing Control's control room ----------
 * Canyon Primary's 11 kV busbar across the top, fed from Blackout Canyon's 33 kV by two transformers; each feeder drops
 * down from its breaker through its three sections, and the NOPs are the rungs between neighbouring feeders. Live line
 * is 11 kV teal with white flow dashes running away from the source; a section fed from another feeder is drawn in the
 * backfeed colour; dead line is grey and dashed. Breakers and switches are squares (filled closed, hollow open, red when
 * tripped); NOPs are circles. Options: compact (a wall tile: no words), sel (selected section), mine(w) (switches this
 * player can work, co-op), pend (switches waiting to operate), patch (feeder -> {col}), cols ([a,b]: crop to feeders). */
function geo(n,C){const W=1000,M=C?10:22,cw=(W-2*M)/n,x=f=>M+cw*f+cw*(C?.17:.2);
  const y=C?{top:0,bus:24,cb:92,sw1:306,sw2:520,end:734,mr:452,er:712,H:752}:{top:0,bus:118,cb:160,sw1:318,sw2:476,end:634,mr:442,er:606,H:654};
  return{W,M,cw,x,y,segs:[[y.cb,y.sw1],[y.sw1,y.sw2],[y.sw2,y.end]]};}
const wrap=(t,n)=>{if(t.length<=n)return[t];const w=t.split(' ');let a='';const out=[];w.forEach(x=>{if((a+' '+x).trim().length>n&&a){out.push(a);a=x;}else a=(a+' '+x).trim();});out.push(a);return out.slice(0,2);};
function draw(v,o){o=o||{};const n=v.n,C=!!o.compact,G=geo(n,C),X=G.x,Y=G.y,own=String(v.live).split(',').map(Number),sw=v.sw||'',fl=v.fl||'',SWL=swList(n);
  const par=v.par?String(v.par).split(',').map(Number):null,ld=v.ld||[],ff=v.ff||'';let s='';
  const swXY=w=>w.type==='nop'?[(X(w.f)+X(w.g))/2,w.k[0]==='m'?Y.mr:Y.er]:[X(w.f),w.type==='cb'?Y.cb:w.k.slice(-1)==='1'?Y.sw1:Y.sw2];
  const heat=f=>ld[f]>100?' h3':ld[f]>=90?' h2':'';
  if(!C)s+=`<defs><pattern id="pcHatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="14" class="hatch"/></pattern></defs><rect x="0" y="0" width="${G.W}" height="${Y.H}" fill="url(#pcHatch)"/>`;
  // patches (co-op) and the selected section, under everything
  for(let f=0;f<n;f++)if(o.patch&&o.patch[f])s+=`<rect class="patch" x="${G.M+G.cw*f+3}" y="${Y.cb-(C?16:40)}" width="${G.cw-6}" height="${Y.end-Y.cb+(C?24:58)}" rx="${C?6:12}" style="fill:${o.patch[f].col}"/>`;
  if(!C&&o.sel>=0&&o.sel<n*3){const f=Math.floor(o.sel/3),i=o.sel%3,[a,b]=G.segs[i];s+=`<rect class="selbox" x="${X(f)-22}" y="${a+14}" width="${G.cw*.8+12}" height="${b-a-28}" rx="10"/>`;}
  // 33 kV supply and the primary's transformers
  if(!C){const xa=G.W*.36,xb=G.W*.64;
    s+=`<text class="t-bus" x="${G.W*.5}" y="22" text-anchor="middle">33 kV FROM BLACKOUT CANYON</text><line class="bus33" x1="${G.W*.28}" x2="${G.W*.72}" y1="34" y2="34"/>`;
    [xa,xb].forEach((x,i)=>{s+=`<line class="cond on" x1="${x}" x2="${x}" y1="34" y2="58"/><rect class="brk" x="${x-6}" y="42" width="12" height="12"/><circle class="wdg" cx="${x}" cy="70" r="13"/><circle class="wdg" cx="${x}" cy="88" r="13"/><line class="cond on" x1="${x}" x2="${x}" y1="101" y2="${Y.bus}"/><text class="tx-name" x="${x+22}" y="76">T${i+1}</text><text class="tx-sub" x="${x+22}" y="92">33/11 kV</text>`;});}
  s+=`<line class="bus11" x1="${X(0)-(C?8:16)}" x2="${X(n-1)+(C?8:16)}" y1="${Y.bus}" y2="${Y.bus}"/>`;
  if(!C)s+=`<text class="t-bus" x="${X(0)-16}" y="${Y.bus-14}">CANYON PRIMARY 11 kV</text>`;
  // NOP rungs, under the feeders
  SWL.forEach((w,j)=>{if(w.type!=='nop')return;const y=w.k[0]==='m'?Y.mr:Y.er,on=sw[j]==='1',a=own[w.a],b=own[w.b],live=on&&(a>=0||b>=0);
    s+=`<line class="rung${live?' on':''}${live?heat(a>=0?a:b):''}" x1="${X(w.f)}" x2="${X(w.g)}" y1="${y}" y2="${y}"/>`;
    if(live&&par){const toB=par[w.b]===j,toA=par[w.a]===j;if(toA||toB){const x1=toB?X(w.f):X(w.g),x2=toB?X(w.g):X(w.f);s+=`<path class="flow" d="M${x1} ${y}H${x2}"/>`;}}});
  for(let f=0;f<n;f++){const x=X(f),F=FEEDERS[f],cbOn=sw[SWL.findIndex(w=>w.k==='cb'+f)]==='1';
    s+=`<line class="cond on" x1="${x}" x2="${x}" y1="${Y.bus}" y2="${Y.cb}"/>`;
    if(cbOn&&par&&own[f*3]===f)s+=`<path class="flow" d="M${x} ${Y.bus}V${Y.cb}"/>`;
    if(C)s+=`<text class="fd-n" x="${x+20}" y="${Y.bus+44}">${esc(F.name.toUpperCase())}</text>`;
    if(!C){const lw=Math.round(F.rating*(ld[f]||0)/100*10)/10,tr=!cbOn&&(v.lock||[]).includes(f),arp=(v.ar||[]).includes(f);
      s+=`<text class="fd-n" x="${x+16}" y="${Y.bus+26}">${esc(F.name.toUpperCase())}</text>`+(tr?`<text class="tripl" x="${x+16}" y="${Y.bus+44}">TRIPPED</text>`:arp?`<text class="tripl ar" x="${x+16}" y="${Y.bus+44}">AUTO-RECLOSING</text>`:
        `<text class="fd-v${ld[f]>100?' bad':ld[f]>=90?' warn':''}" x="${x+16}" y="${Y.bus+44}">${lw}/${F.rating} MW${F.oh?' · OHL':''}</text>`);}
    for(let i=0;i<3;i++){const id=f*3+i,ow=own[id],[a,b]=G.segs[i],ya=a+(C?16:14),yb=b-(C?16:14),sec=F.secs[i],fx=ff[id]&&ff[id]!=='-'?ff[id]:'',bf=ow>=0&&ow!==f;
      s+=`<g class="sec${ow>=0?' on':' off'}" data-sec="${id}">`;
      if(!C)s+=`<rect class="hit" x="${x-24}" y="${a+12}" width="${G.cw*.8+14}" height="${b-a-24}"/>`;
      s+=`<line class="cond${ow>=0?' on':''}${bf?' bf':''}${ow>=0?heat(ow):''}" x1="${x}" x2="${x}" y1="${ya}" y2="${yb}"/>`;
      if(F.oh&&!C)for(let yy=ya+26;yy<yb-10;yy+=46)s+=`<path class="pole" d="M${x-7} ${yy}h14"/>`;
      // flow: away from wherever this section is fed
      if(ow>=0&&par&&par[id]>=0){const w=SWL[par[id]],[,py]=swXY(w);
        if(w.type==='nop'){s+=`<path class="flow" d="M${x} ${py}V${ya}"/><path class="flow" d="M${x} ${py}V${yb}"/>`;}
        else s+=py<=a+1?`<path class="flow" d="M${x} ${ya}V${yb}"/>`:`<path class="flow" d="M${x} ${yb}V${ya}"/>`;}
      if(C){const pr=sec[3]?PRIO[sec[3]]:null,lines=wrap(sec[0],14),ty=a+52,hx=x+20,hY=ty+lines.length*30-2,nh=Math.min(4,Math.ceil(sec[1]/400));
        lines.forEach((t,k)=>{s+=`<text class="sn${ow<0?' dead':''}" x="${hx}" y="${ty+k*30}">${esc(t)}</text>`;});
        for(let k=0;k<nh;k++)s+=`<path class="home${ow<0?' dark':''}" transform="translate(${hx+k*28} ${hY+14}) scale(2)" d="M0 8v-6l5.5-5 5.5 5v6z"/>`;
        if(pr)s+=`<g class="pri"><circle cx="${hx+nh*28+14}" cy="${hY+20}" r="13"/><text x="${hx+nh*28+14}" y="${hY+28}">${pr.ch}</text></g>`;}
      if(!C){const pr=sec[3]?PRIO[sec[3]]:null,lines=wrap(sec[0],n>4?15:24),ty=a+40;
        lines.forEach((t,k)=>{s+=`<text class="sn${ow<0?' dead':''}" x="${x+16}" y="${ty+k*18}">${esc(t)}</text>`;});
        const hy=ty+lines.length*18;
        s+=`<text class="sc${ow<0?' dead':''}" x="${x+16}" y="${hy}">${nf(sec[1])} homes${ow<0?' · OFF':''}</text>`;
        if(bf)s+=`<text class="sf" x="${x+16}" y="${hy+16}">from ${esc(FEEDERS[ow].name)}</text>`;
        // homes, as the control room draws them, and priority customers in a ring
        const hx=x+16,hY=hy+(bf?26:12);for(let k=0;k<Math.min(4,Math.ceil(sec[1]/400));k++)s+=`<path class="home${ow<0?' dark':''}" d="M${hx+k*15} ${hY+8}v-6l5.5-5 5.5 5v6z"/>`;
        if(pr)s+=`<g class="pri"><circle cx="${hx+Math.min(4,Math.ceil(sec[1]/400))*15+9}" cy="${hY+3}" r="8"/><text x="${hx+Math.min(4,Math.ceil(sec[1]/400))*15+9}" y="${hY+7.5}">${pr.ch}</text></g>`;}
      if(fx){const by=(a+b)/2;s+=`<g class="flt${fx==='r'?' fix':''}" transform="translate(${x-(C?30:20)} ${by}) scale(${C?2.2:1.2})"><path d="M2 -9 l-7 9 h4.5 l-3 7.5 l8.5 -10 h-4.5 l3 -6.5z"/></g>`;}
      (v.cr||[]).forEach((k,ci)=>{if(k[1]!==id||k[0]==='free')return;const cx=C?x+44+ci*12:x+30+ci*8,cy=C?a+168:a+104;
        s+=`<g class="van ${k[0]}" transform="translate(${cx} ${cy}) scale(${C?1.6:1})"><path d="M-12 2.5V-6q0-2.5 2.5-2.5H3.5L8-3.2h2.4q1.6 0 1.6 1.6V2.5Z"/><circle cx="-6.5" cy="3" r="2.4"/><circle cx="6.5" cy="3" r="2.4"/></g>`;
        if(!C)s+=`<text class="vt" x="${cx+18}" y="${cy+4}">${k[0]==='go'?'on the way':k[0]==='patrol'?'patrolling':k[0]==='wait'?'waiting':'repairing'}${k[0]!=='wait'?' · '+k[2]+'m':''}</text>`;});
      s+='</g>';}}
  // breakers, switches and NOPs on top
  SWL.forEach((w,j)=>{const on=sw[j]==='1',flag=fl[j]==='1',pend=o.pend&&o.pend[w.k],mine=!o.mine||o.mine(w),[x,y]=swXY(w);
    const tr=w.type==='cb'&&!on&&(v.lock||[]).includes(w.f),arp=w.type==='cb'&&(v.ar||[]).includes(w.f),z=C?(w.type==='cb'?22:18):(w.type==='cb'?20:17);
    s+=`<g class="swg ${w.type}${on?' closed':' open'}${flag?' flag':''}${pend?' pend':''}${mine?'':' locked'}${tr?' trip':''}" data-k="${w.k}" transform="translate(${x} ${y})">`;
    if(!C)s+=`<rect class="hit" x="-28" y="-28" width="56" height="56" rx="10"/>`;
    s+=w.type==='nop'?`<circle class="sym" r="${z*.55}"/>`:`<rect class="sym" x="${-z/2}" y="${-z/2}" width="${z}" height="${z}"/>`;
    if(w.type==='nop'&&!C)s+=`<text class="nopl" y="${-z*.55-7}">${on?'closed':'open'}</text>`;
    if(flag)s+=`<g class="fpi" transform="translate(${C?-30:-22} 0)"><path d="M0 ${C?-13:-9}L${C?11:8} ${C?9:6}H${C?-11:-8}Z"/></g>`;
    s+='</g>';});
  let vb=`0 0 ${G.W} ${Y.H}`;if(o.cols){const a=Math.max(0,o.cols[0]),b=Math.min(n-1,o.cols[1]),x0=G.M+G.cw*a,x1=G.M+G.cw*(b+1);vb=`${x0} ${Y.bus-40} ${x1-x0} ${Y.H-Y.bus+40}`;}
  return`<svg viewBox="${vb}" class="netsvg${C?' compact':''}" role="img" aria-label="Canyon Primary's 11 kV network">${s}</svg>`;}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function swList(n){const L=[];for(let f=0;f<n;f++){L.push({k:'cb'+f,type:'cb',a:-1,b:f*3,f,norm:1});L.push({k:'s'+f+'1',type:'sw',a:f*3,b:f*3+1,f,norm:1});L.push({k:'s'+f+'2',type:'sw',a:f*3+1,b:f*3+2,f,norm:1});}
  for(let f=0;f<n-1;f++){L.push({k:'m'+f,type:'nop',a:f*3+1,b:(f+1)*3+1,f,g:f+1,norm:0});L.push({k:'e'+f,type:'nop',a:f*3+2,b:(f+1)*3+2,f,g:f+1,norm:0});}return L;}

// The drawing's styles, shared by every page that draws the network: the control room's colours and symbols
const CSS=`.netsvg{display:block;width:100%;height:100%;font-family:var(--f-body,system-ui);--mv:#1b6a8a;--bf:#b5338a;--muted:#5f5b78;--ink:#1a1730;--panel:#fbfaff;--alarm:#c4352b;--warn:#b5730a}
.netsvg text{fill:var(--ink);paint-order:stroke fill;stroke:var(--panel);stroke-width:4px;stroke-linejoin:round}
.netsvg .hatch{stroke:#e4e1ee;stroke-width:1.2}
.netsvg .t-bus{font:600 14px var(--f-display,sans-serif);letter-spacing:.1em;fill:var(--muted)}
.netsvg .bus33{stroke:var(--mv);stroke-width:7;stroke-linecap:round}
.netsvg .bus11{stroke:var(--mv);stroke-width:8;stroke-linecap:round}
.netsvg .wdg{fill:var(--panel);stroke:var(--mv);stroke-width:3}
.netsvg .brk{fill:var(--ink)}
.netsvg .tx-name{font:700 18px var(--f-display,sans-serif);letter-spacing:.03em}.netsvg .tx-sub{font:500 12px var(--f-body,sans-serif);fill:var(--muted)}
.netsvg .cond{stroke:#9d98b5;stroke-width:4;stroke-linecap:round;stroke-dasharray:5 6;opacity:.6}
.netsvg .cond.on{stroke:var(--mv);stroke-width:5;stroke-dasharray:none;opacity:1}
.netsvg .cond.on.bf,.netsvg .rung.on{stroke:var(--bf)}
.netsvg .cond.on.h2,.netsvg .rung.on.h2{stroke:var(--warn);stroke-width:6.5}
.netsvg .cond.on.h3,.netsvg .rung.on.h3{stroke:var(--alarm);stroke-width:6.5;animation:pcHeat 1.1s ease-in-out infinite}
@keyframes pcHeat{50%{stroke-opacity:.45}}
.netsvg .rung{stroke:var(--muted);stroke-width:3;stroke-dasharray:6 5;opacity:.6;fill:none}.netsvg .rung.on{stroke-width:5;stroke-dasharray:none;opacity:1}
.netsvg .flow{stroke:#fff;stroke-width:2.6;stroke-dasharray:2 14;stroke-linecap:round;fill:none;animation:pcFlow 1.2s linear infinite}
@keyframes pcFlow{to{stroke-dashoffset:-16}}
.netsvg .pole{stroke:var(--mv);stroke-width:2;opacity:.55}
.netsvg .fd-n{font:700 17px var(--f-display,sans-serif);letter-spacing:.06em}
.netsvg .fd-v{font:600 13px var(--f-mono,monospace);fill:var(--muted)}.netsvg .fd-v.warn{fill:var(--warn)}.netsvg .fd-v.bad{fill:var(--alarm)}
.netsvg .sn{font:700 16px var(--f-display,sans-serif);letter-spacing:.02em}.netsvg .sn.dead{fill:var(--alarm)}
.netsvg .sc{font:500 12.5px var(--f-mono,monospace);fill:var(--muted)}.netsvg .sc.dead{fill:var(--alarm);font-weight:700}
.netsvg .sf{font:600 12px var(--f-body,sans-serif);fill:var(--bf)}
.netsvg .home{fill:#e9c46a;stroke:var(--ink);stroke-width:1.2}.netsvg .home.dark{fill:#b9b5cc}
.netsvg .pri circle{fill:var(--panel);stroke:var(--alarm);stroke-width:2}.netsvg .pri text{font:800 11px var(--f-body,sans-serif);text-anchor:middle;fill:var(--alarm);stroke:none}
.netsvg .hit{fill:transparent;cursor:pointer}
.netsvg .selbox{fill:#ffc928;fill-opacity:.2;stroke:#b5730a;stroke-width:2;stroke-dasharray:6 4}
.netsvg .swg{cursor:pointer}
.netsvg .swg .sym{fill:var(--ink);stroke:var(--ink);stroke-width:2}
.netsvg .swg.open .sym{fill:var(--panel);stroke-width:2.5}
.netsvg .swg.nop.closed .sym{fill:var(--bf);stroke:var(--bf)}
.netsvg .nopl{font:600 11px var(--f-mono,monospace);text-anchor:middle;fill:var(--muted)}
.netsvg .swg.trip .sym{fill:var(--alarm);stroke:var(--alarm);animation:pcHeat 1s steps(2) infinite}
.netsvg .tripl{font:700 13px var(--f-display,sans-serif);letter-spacing:.1em;fill:var(--alarm)}.netsvg .tripl.ar{fill:var(--warn)}
.netsvg .swg.pend .sym{stroke:#ffc928;stroke-width:6;animation:pcHeat .5s steps(2) infinite}
.netsvg .swg.locked{cursor:not-allowed}.netsvg .swg.locked .sym{opacity:.4}
.netsvg .fpi path{fill:#ff8a00;stroke:#7a3d00;stroke-width:1.5;animation:pcFpi .8s steps(2) infinite}
@keyframes pcFpi{50%{fill:#ffd9a8}}
.netsvg .flt path{fill:var(--alarm);stroke:#fff;stroke-width:1.2}.netsvg .flt.fix path{fill:#2c8a57}
.netsvg .van path{fill:#0B1F3A}.netsvg .van circle{fill:#1a1730;stroke:#fff;stroke-width:1.5}.netsvg .van.fix path{fill:#2c8a57}.netsvg .van.wait path{fill:var(--warn)}
.netsvg .vt{font:600 12px var(--f-body,sans-serif)}
.netsvg .patch{opacity:.14}
.netsvg.compact .cond{stroke-width:6}.netsvg.compact .cond.on{stroke-width:9}.netsvg.compact .bus11{stroke-width:11}.netsvg.compact .rung{stroke-width:5}.netsvg.compact .rung.on{stroke-width:8}.netsvg.compact .swg .sym{stroke-width:3}
.netsvg.compact .flow{stroke-width:3;stroke-dasharray:3 16}
.netsvg.compact .fd-n{font-size:28px}.netsvg.compact .sn{font-size:25px;letter-spacing:0}.netsvg.compact text{stroke-width:6px}.netsvg.compact .home{stroke-width:.8}.netsvg.compact .pri text{font-size:18px}.netsvg.compact .pri circle{stroke-width:3}
@media (prefers-reduced-motion:reduce){.netsvg .flow{animation:none}}`;

return{FEEDERS,PRIO,COLS,make,step,act,view,draw,hint,bot,score,grade,supPct,fmtT,nf,swName,swList,isolated,hashStr,rngFrom,CSS,df,
  get TRAVEL(){return TRAVEL;}};
})();
if(typeof module!=='undefined')module.exports=PC;
