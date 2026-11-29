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
  const S={n,t:960,start:960,end:1260,rate:o.rate||1.25,secs:[],sw:[],ix:{},adj:[],faults:{},fid:0,ar:{},arLock:{},tripped:{},crews:[],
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
  const P=[{t:972,kind:'trans',c:oh},{t:990,kind:'perm',c:cab},{t:1042,kind:'perm',c:all.filter(i=>i%3<2)},{t:1092,kind:'perm',c:oh},
    {t:1150,kind:'perm',c:all},{t:1205,kind:r()<.5?'trans':'perm',c:oh}];
  if(n>4)P.push({t:1006,kind:'perm',c:all.filter(i=>i>=9)},{t:1060,kind:'perm',c:all},{t:1118,kind:'trans',c:oh},{t:1176,kind:'perm',c:all},{t:1230,kind:'perm',c:all});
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
const score=S=>Math.max(0,Math.round(S.sup/100-S.pen+(S.normalBonus||0)));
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
    k.st='go';k.at=s;k.until=S.t+TRAVEL;say(S,`${k.name} heading to ${sec.name} (about ${TRAVEL} minutes).`,'act',{s,who});return{ok:true};}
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
    ld:S.load.map((l,f)=>Math.round(l/FEEDERS[f].rating*100)),ov:S.ov.map(v=>Math.round(v)),ff,
    cr:S.crews.map(k=>[k.st,k.at,Math.max(0,Math.round(k.until-S.t))]),ar:Object.keys(S.ar).map(Number),lock:Object.keys(S.tripped).filter(f=>S.tripped[f]&&!S.sw[S.ix['cb'+f]].closed&&!S.ar[f]).map(Number),
    score:score(S),ci:S.ci,fixed:S.stats.fixed,off:S.secs.reduce((a,x)=>a+(S.live[x.id]?0:x.c),0),cml:Math.round(S.cml),ci:S.ci,pct:Math.round(supPct(S)*10)/10,end:S.ended?1:0};}

/* ---------- Drawing the network ----------
 * o.compact: a wall tile (no words); o.sel: selected section; o.mine(k): switches this player can work (co-op);
 * o.pend: switches waiting to operate; o.patch: feeder -> {col, name} to show co-op patches. */
const X0=[132,452,772],X1=[418,738,980],XSW=[110,435,755],XM=712,XE=958;
function layout(n,compact){const top=compact?18:84,rh=compact?(n>4?44:58):(n>4?92:112);return{top,rh,H:top+rh*(n-1)+(compact?24:66),y:f=>top+f*rh};}
function draw(v,o){o=o||{};const n=v.n,L=layout(n,o.compact),C=!!o.compact,own=String(v.live).split(',').map(Number),sw=v.sw,fl=v.fl||'',SWL=swList(n);
  let s='';const W=1000;
  // busbar
  s+=`<line class="bus" x1="56" x2="56" y1="${L.y(0)-22}" y2="${L.y(n-1)+22}"/>`;
  if(!C)s+=`<text class="buslbl" x="40" y="${L.y(0)-62}">Canyon Primary 11 kV busbar</text>`;
  // NOP rungs first (under the feeders)
  SWL.forEach((w,j)=>{if(w.type!=='nop')return;const x=w.k[0]==='m'?XM:XE,y1=L.y(w.f),y2=L.y(w.g),on=sw[j]==='1',a=own[w.a],b=own[w.b],col=on&&(a>=0||b>=0)?COLS[a>=0?a:b]:null;
    s+=`<line class="rung${on?' on':''}" x1="${x}" x2="${x}" y1="${y1}" y2="${y2}"${col?` style="stroke:${col}"`:''}/>`;});
  // sections
  for(let f=0;f<n;f++){const y=L.y(f),F=FEEDERS[f];
    if(o.patch&&o.patch[f])s+=`<rect class="patch" x="70" y="${y-L.rh/2+4}" width="${W-74}" height="${L.rh-8}" rx="10" style="fill:${o.patch[f].col}"/>`;
    s+=`<line class="stub on" x1="56" x2="${XSW[0]}" y1="${y}" y2="${y}"/>`;
    for(let i=0;i<3;i++){const id=f*3+i,ow=own[id],sec=FEEDERS[f].secs[i],ff=((v.ff||'')[id]||'-').replace('-',''),sel=o.sel===id;
      const col=ow>=0?COLS[ow]:null,ld=ow>=0?(v.ld[ow]||0):0,hot=ow>=0&&ld>100;
      s+=`<g class="sec${ow>=0?' on':' off'}${sel?' sel':''}${hot?' hot':''}" data-sec="${id}">`;
      if(!C)s+=`<rect class="hit" x="${X0[i]}" y="${y-38}" width="${X1[i]-X0[i]}" height="62" rx="8"/>`;
      if(sel)s+=`<rect class="selbox" x="${X0[i]-4}" y="${y-30}" width="${X1[i]-X0[i]+8}" height="60" rx="8"/>`;
      // a section: the line, with a joint at each end
      const xa=i===0?XSW[0]+14:X0[i],xb=i===2?X1[i]:XSW[i+1]-14;
      s+=`<line class="ln" x1="${xa}" x2="${xb}" y1="${y}" y2="${y}"${col?` style="stroke:${col}"`:''}/>`;
      if(hot)s+=`<line class="hotln" x1="${xa}" x2="${xb}" y1="${y}" y2="${y}"/>`;
      if(F.oh&&!C)for(let x=xa+30;x<xb-10;x+=60)s+=`<path class="pole" d="M${x} ${y-9}v18M${x-6} ${y-6}h12"/>`;
      if(!C){const pr=sec[3]?PRIO[sec[3]]:null;
        s+=`<text class="sn${ow<0?' dead':''}" x="${xa+22}" y="${y+28}">${pr?`<tspan class="pr">${pr.ch}</tspan> `:''}${esc(sec[0])}</text>`;
        s+=`<text class="sc" x="${xa+22}" y="${y+46}">${nf(sec[1])} homes${ow<0?' · OFF':''}</text>`;}
      if(ff){const cx=(xa+xb)/2,cy=y-(C?12:22);s+=`<g class="flt${ff==='r'?' fix':''}" transform="translate(${cx} ${cy}) scale(${C?.8:1.15})"><path d="M2 -9 l-7 9 h4.5 l-3 7.5 l8.5 -10 h-4.5 l3 -6.5z"/></g>`;}
      // crews
      (v.cr||[]).forEach((k,ci)=>{if(k[1]!==id||k[0]==='free')return;const cx=(xa+xb)/2+(C?0:62)+ci*6,cy=y-(C?12:24);
        s+=`<g class="van ${k[0]}" transform="translate(${cx} ${cy}) scale(${C?.7:1})"><rect x="-13" y="-8" width="26" height="12" rx="3"/><circle cx="-7" cy="5" r="3"/><circle cx="7" cy="5" r="3"/></g>`;
        if(!C)s+=`<text class="vt" x="${cx+18}" y="${cy+3}">${k[0]==='go'?'on the way':k[0]==='patrol'?'patrolling':k[0]==='wait'?'waiting':'repairing'} ${k[0]!=='wait'?k[2]+'m':''}</text>`;});
      s+='</g>';}
    if(!C){const ld=v.ld[f]||0,ov=(v.ov||[])[f]||0,w=120;
      s+=`<g class="fd"><text class="fn" x="${XSW[0]+50}" y="${y-30}" style="fill:${COLS[f]}">${esc(F.name.toUpperCase())}${F.oh?' · overhead':''}</text>`+
        `<rect class="lb" x="${XSW[0]+50+F.name.length*9.2+(F.oh?78:0)+10}" y="${y-41}" width="${w}" height="12" rx="6"/>`+
        `<rect class="lf${ld>100?' bad':ld>90?' warn':''}" x="${XSW[0]+50+F.name.length*9.2+(F.oh?78:0)+10}" y="${y-41}" width="${Math.min(w,w*ld/100)}" height="12" rx="6"/>`+
        `<text class="lt${ld>100?' bad':''}" x="${XSW[0]+50+F.name.length*9.2+(F.oh?78:0)+w+18}" y="${y-30}">${ld}%${ov?` · trips in ${Math.max(0,(ld>125?4:15)-ov)}m`:''}</text></g>`;}}
  // switches on top
  SWL.forEach((w,j)=>{const on=sw[j]==='1',flag=fl[j]==='1',pend=o.pend&&o.pend[w.k],mine=!o.mine||o.mine(w);
    let x,y;if(w.type==='nop'){x=w.k[0]==='m'?XM:XE;y=(L.y(w.f)+L.y(w.g))/2;}else{x=XSW[w.type==='cb'?0:+w.k.slice(-1)];y=L.y(w.f);}
    const sz=C?(w.type==='cb'?16:13):(w.type==='cb'?30:25),tr=w.type==='cb'&&!on&&(v.lock||[]).includes(w.f),arp=w.type==='cb'&&(v.ar||[]).includes(w.f);
    s+=`<g class="swg ${w.type}${on?' closed':' open'}${flag?' flag':''}${pend?' pend':''}${mine?'':' locked'}${tr?' trip':''}" data-k="${w.k}" transform="translate(${x} ${y})">`;
    if(!C)s+=`<rect class="hit" x="-34" y="-34" width="68" height="68" rx="12"/>`;
    if(w.type==='nop'&&!C)s+=`<text class="nopl" x="${-sz/2-8}" y="5">NOP</text>`;
    s+=w.type==='cb'?`<rect class="sym" x="${-sz/2}" y="${-sz/2}" width="${sz}" height="${sz}" rx="${C?2:4}"/>`:`<rect class="sym" x="${-sz/2}" y="${-sz/2}" width="${sz}" height="${sz}" rx="${C?2:4}" transform="rotate(45)"/>`;
    if(!on&&!C)s+=`<path class="gap" d="M${-sz*.28} ${sz*.28}L${sz*.28} ${-sz*.28}"/>`;
    if(flag)s+=`<g class="fpi" transform="translate(0 ${C?13:34})"><path d="M0 ${C?-7:-11}L${C?7:11} ${C?5:8}H${C?-7:-11}Z"/>${C?'':'<text x="0" y="5">!</text>'}</g>`;
    if(tr&&!C)s+=`<text class="tripl" x="0" y="${-sz/2-9}">TRIPPED</text>`;
    if(arp&&!C)s+=`<text class="tripl ar" x="0" y="${-sz/2-9}">RECLOSING</text>`;
    s+='</g>';});
  let vb=`0 0 ${W} ${L.H}`;if(o.rows){const a=Math.max(0,o.rows[0]),b=Math.min(n-1,o.rows[1]),y0=a===0?0:L.y(a)-L.rh*.62,y1=b===n-1?L.H:L.y(b)+L.rh*.62;vb=`0 ${y0} ${W} ${y1-y0}`;}
  return`<svg viewBox="${vb}" class="netsvg${C?' compact':''}" role="img" aria-label="The 11 kV network">${s}</svg>`;}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function swList(n){const L=[];for(let f=0;f<n;f++){L.push({k:'cb'+f,type:'cb',a:-1,b:f*3,f,norm:1});L.push({k:'s'+f+'1',type:'sw',a:f*3,b:f*3+1,f,norm:1});L.push({k:'s'+f+'2',type:'sw',a:f*3+1,b:f*3+2,f,norm:1});}
  for(let f=0;f<n-1;f++){L.push({k:'m'+f,type:'nop',a:f*3+1,b:(f+1)*3+1,f,g:f+1,norm:0});L.push({k:'e'+f,type:'nop',a:f*3+2,b:(f+1)*3+2,f,g:f+1,norm:0});}return L;}

// The drawing's styles, shared by every page that draws the network
const CSS=`.netsvg{display:block;width:100%;height:100%;font-family:var(--f-body,system-ui)}
.netsvg .bus{stroke:#1a1730;stroke-width:9;stroke-linecap:round}
.netsvg .buslbl{font:700 15px var(--f-display,sans-serif);letter-spacing:.12em;text-transform:uppercase;fill:#5f5b78}
.netsvg .stub,.netsvg .ln{stroke:#b9b5cc;stroke-width:7;stroke-linecap:round;stroke-dasharray:2 11}
.netsvg .on .ln,.netsvg .stub.on{stroke-dasharray:none;stroke-width:9}
.netsvg .hotln{stroke:#c4352b;stroke-width:17;opacity:.28;stroke-linecap:round;animation:pcHot 1s steps(2) infinite}
@keyframes pcHot{50%{opacity:.08}}
.netsvg .rung{stroke:#b9b5cc;stroke-width:5;stroke-dasharray:2 9;stroke-linecap:round}.netsvg .rung.on{stroke-dasharray:none;stroke-width:8}
.netsvg .pole{stroke:#8d88a6;stroke-width:2;fill:none}
.netsvg .sn{font:700 17px var(--f-display,sans-serif);letter-spacing:.02em;fill:#1a1730}.netsvg .sn.dead{fill:#c4352b}
.netsvg .pr{fill:#fff;font-weight:800;paint-order:stroke;stroke:#c4352b;stroke-width:6px}
.netsvg .sc{font:600 13px var(--f-mono,monospace);fill:#5f5b78}
.netsvg .off .sc{fill:#c4352b}
.netsvg .hit{fill:transparent;cursor:pointer}
.netsvg .selbox{fill:#ffc928;opacity:.22;stroke:#b5730a;stroke-width:2}
.netsvg .fn{font:700 15px var(--f-display,sans-serif);letter-spacing:.1em}
.netsvg .lb{fill:#e6e3f0}.netsvg .lf{fill:#2c8a57}.netsvg .lf.warn{fill:#d08a0c}.netsvg .lf.bad{fill:#c4352b}
.netsvg .lt{font:700 14px var(--f-mono,monospace);fill:#5f5b78}.netsvg .lt.bad{fill:#c4352b}
.netsvg .swg{cursor:pointer}.netsvg .swg .sym{fill:#fff;stroke:#1a1730;stroke-width:3}
.netsvg .swg.closed .sym{fill:#1a1730}.netsvg .swg.cb.closed .sym{fill:#1a1730}
.netsvg .swg .gap{stroke:#1a1730;stroke-width:3;stroke-linecap:round}
.netsvg .swg.nop.open .sym{stroke-dasharray:4 3}
.netsvg .nopl{font:700 12px var(--f-display,sans-serif);letter-spacing:.1em;fill:#5f5b78;text-anchor:end}
.netsvg .swg.trip .sym{stroke:#c4352b;stroke-width:4;animation:pcHot 1s steps(2) infinite}
.netsvg .tripl{font:700 13px var(--f-display,sans-serif);letter-spacing:.1em;text-anchor:middle;fill:#c4352b}.netsvg .tripl.ar{fill:#b5730a}
.netsvg .swg.pend .sym{stroke:#ffc928;stroke-width:6;animation:pcHot .5s steps(2) infinite}
.netsvg .swg.locked{cursor:not-allowed}.netsvg .swg.locked .sym{opacity:.45}
.netsvg .fpi path{fill:#ff8a00;stroke:#7a3d00;stroke-width:1.5;animation:pcFpi .8s steps(2) infinite}
.netsvg .fpi text{font:800 13px var(--f-body,sans-serif);text-anchor:middle;fill:#3a1d00}
@keyframes pcFpi{50%{fill:#ffd9a8}}
.netsvg .flt path{fill:#ffc928;stroke:#c4352b;stroke-width:1.6}.netsvg .flt.fix path{fill:#fff;stroke:#2c8a57}
.netsvg .van rect{fill:#0B1F3A}.netsvg .van circle{fill:#1a1730;stroke:#fff;stroke-width:1.5}.netsvg .van.fix rect{fill:#2c8a57}.netsvg .van.wait rect{fill:#b5730a}
.netsvg .vt{font:600 12px var(--f-body,sans-serif);fill:#1a1730}
.netsvg .patch{opacity:.13}
.netsvg.compact .bus{stroke-width:6}.netsvg.compact .ln,.netsvg.compact .stub{stroke-width:6}.netsvg.compact .on .ln,.netsvg.compact .stub.on{stroke-width:7}
.netsvg.compact .swg .sym{stroke-width:2}.netsvg.compact .rung.on{stroke-width:6}`;

return{FEEDERS,PRIO,COLS,make,step,act,view,draw,hint,bot,score,grade,supPct,fmtT,nf,swName,swList,isolated,hashStr,rngFrom,CSS,df,
  get TRAVEL(){return TRAVEL;}};
})();
if(typeof module!=='undefined')module.exports=PC;
