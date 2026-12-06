'use strict';
/* Watt Plan (Watts Up): the outage planning game. Engine only, no page: the page code (wp.js) and the tests
   (src/tests/wattplan.test.js, in Node) both use it.

   You are Blackout Canyon's outage planner. Each year a list of maintenance and construction jobs arrives; you give
   each a start week on a 52-week calendar so the work gets done without leaving the network one fault away from
   losing customers. Then the year plays out week by week, with faults, weather, contractors and neighbours getting
   in the way. Five years make a career; the daily plan is one year, the same for everyone.

   Network model (per week, at that week's peak): each primary has two transformers rated F (MW) and some 11 kV
   transfer capacity X to its neighbours. With one transformer out, the load L (the bigger of winter-style demand and
   sunny-day solar export) must fit on the other (else red), and if that one failed too, whatever the 11 kV ties and
   any mobile generators can't pick up is "at risk" (amber). The grid supply point has three supergrid transformers;
   with one out, a second failure leaves the demand above one SGT plus the interconnectors to Ampy Place and Watts
   This at risk. Cover (flexibility, solar curtailment, mobile generators) reduces the load or adds backup, for a fee.

   Guaranteed Standards (artistic licence on the detail): planned interruptions need at least 2 days' notice, so
   letters go out the week before (£40 a home, £80 a business if they don't); a fault that leaves customers off more
   than 12 hours pays £100 a home and £195 a business plus £45 for each further 12 hours; and customers on a spur cut
   off 4 or more times in the year for 3 hours or more get £100 each. (2026 amounts.) */
const WP=(()=>{
const WEEKS=52,CPM=400,GEN_MW=4,GROWTH=.02;
const BUDGET=.5;                                   // £m a year for cover, contractors and Guaranteed Standards payments
const FX_C=.006,CU_C=.005,GEN_C=.015,CON_C=.03;    // £m: flexibility per MW-week, curtailment per MW-week, generator per week, contractor crew per week
const GS={pi:[40,80],res:[100,195],res12:45,multi:100,domShare:.95};
const BASE=Date.UTC(2027,0,4);                     // Monday 4 January: week 1
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const FREEZE=50,NEST=[8,34],TREE_BY=43,AUG=[30,34];
function rngFrom(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
const rngFor=(...k)=>rngFrom(hashStr(k.join('|')));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const r1=x=>Math.round(x*10)/10;
const weekDate=w=>new Date(BASE+w*7*864e5);
const wc=w=>{const d=weekDate(w);return d.getUTCDate()+' '+MON[d.getUTCMonth()];};
const monthOf=w=>weekDate(clamp(w,0,51)).getUTCMonth();
const cS=w=>(1+Math.cos(2*Math.PI*(w-2)/52))/2;                 // 1 in mid January, 0 in mid July
const sD=w=>.6+.4*cS(w);                                         // demand at the week's peak, as a share of the winter peak
const sS=w=>.12+.78*(1+Math.cos(2*Math.PI*(w-25)/52))/2;         // solar output at a sunny midday, as a share of installed
const crewCap=w=>w>=FREEZE?0:(w>=AUG[0]&&w<=AUG[1])?1:2;
const nesting=w=>w>=NEST[0]&&w<=NEST[1];

/* ---------- The network ---------- */
const SITES0={
  hw:{name:'Hertz House',F:45,peak:32,solar:8,X:20,flex:6,nb:['js','ml']},
  ml:{name:'Shocking Place',F:30,peak:18,solar:30,X:8,flex:3,nb:['hw','rv']},
  rv:{name:'Ohm No',F:40,peak:26,solar:20,X:12,flex:4,nb:['ml','js']},
  js:{name:'Joule Street',F:45,peak:37,solar:5,X:23,flex:8,nb:['rv','hw']}};
const KC0={name:'Kilowatt Close',F:35,peak:14,solar:4,X:14,flex:5,nb:['js','hw']};
const GSP0={name:'Steve Towers',sgt:55};
const LINKS={ap:{name:'Ampy Place',mw:20},wt:{name:'Watts This',mw:15}};

/* ---------- Jobs ---------- */
const JT={
  tx:{n:'Transformer maintenance',ic:'🔧',len:1,cr:2,imp:2,out:1,ert:6,d:'Takes one of the substation\'s two transformers out of service for a week.'},
  sgt:{n:'Supergrid transformer maintenance',ic:'🏭',len:2,cr:2,imp:3,out:1,ert:12,d:'Takes one of the three 132/33 kV supergrid transformers at Steve Towers out for two weeks.'},
  cct:{n:'33 kV circuit refurbishment',ic:'🗼',len:2,cr:1,imp:2,out:1,ert:14,d:'One of the two 33 kV circuits feeding the substation is out, so it runs on one transformer. Stripped down, it takes 14 hours to put back if needed.'},
  prot:{n:'Protection upgrade',ic:'🛡️',len:1,cr:1,imp:2,out:1,ert:4,d:'New relays on a transformer circuit. The transformer is out while they\'re fitted and tested.'},
  cb:{n:'11 kV breaker maintenance',ic:'⚙️',len:1,cr:1,imp:1,xcut:4,d:'A feeder is backfed from a neighbour while its breaker is overhauled. That uses up some of the 11 kV transfer capacity.'},
  ohl:{n:'Overhead line refurbishment',ic:'🪜',len:1,cr:1,imp:2,pi:1,d:'New poles and conductor on a rural spur. Customers on the spur are off for the day unless a mobile generator keeps them on.'},
  tree:{n:'Tree cutting',ic:'🌳',len:1,cr:1,imp:1,ban:1,d:'Clearing trees from an overhead line before the storm season (by the end of October). Not allowed in the bird nesting season, March to August.'},
  swgr:{n:'Switchgear replacement',ic:'🔌',len:3,cr:2,imp:3,out:1,xmul:.5,pi:1,ert:24,d:'A new 11 kV switchboard. One transformer and half the board are out for three weeks, so the substation can only lean on half its 11 kV ties, and some customers are off for the cutover day.'},
  conn:{n:'New connection works',ic:'🏗️',len:1,cr:1,imp:2,xcut:5,d:'Building a new customer\'s connection. A feeder tie is out while the new cable is jointed in. The customer has a date to meet.'},
  ict:{n:'Interconnector maintenance',ic:'↔️',len:1,cr:1,imp:1,d:'The 33 kV link to a neighbouring network is out, so it can\'t help if Steve Towers loses a supergrid transformer.'}};
const SPURS=['Bramble Lane','Pylon Hill','Cowpat Common','Sparkford','Little Ohmsby','Nettle Bottom','Wattling Street','Kettle End','Bulb Green','Fusewell','Dimmock Lane','Socketon'];
const CUSTOMERS=['Pylon Park','Meadow Rise','Volt Vault','Charge Ahead Hub','Byte Me Data Centre','Heatpump Heights','Cosy Close','Fleet Street Depot','Photon Farm','Amp Up Storage','Orchard Grange','Server Ville'];

let S=null;
function newState(seed,mode,opts){opts=opts||{};
  const sites={};Object.keys(SITES0).forEach(p=>sites[p]={...SITES0[p]});
  const prims=Object.keys(SITES0);let gk=null;
  if(opts.gk&&opts.gk.prims){gk=true;const g=opts.gk;   // the network the player built in Gatekeeper
    Object.keys(g.prims).forEach(p=>{const x=g.prims[p];if(p==='kc'){if(!g.kc)return;sites.kc={...KC0};prims.push('kc');}else if(!sites[p])return;
      if(x.F&&x.F0)sites[p].F=r1(sites[p].F*x.F/x.F0);if(x.peak>0)sites[p].peak=r1(x.peak);});
    if(g.gspF&&g.gspF0)opts.sgt=r1(GSP0.sgt*g.gspF/g.gspF0);}
  S={v:1,seed:seed>>>0,mode:mode||'free',day:opts.day||null,gk,t:Date.now(),year:0,years:mode==='daily'?1:5,sites,prims,sgt:opts.sgt||GSP0.sgt,
    health:Object.fromEntries(prims.map(p=>[p,1])),carry:[],hist:[],phase:'plan',jobs:[],nb:[],cur:-1,R:null,ev:null,pending:null,log:[],nextId:1};
  startYear();return S;}

function mkJob(t,site,x){const T=JT[t];return Object.assign({id:S.nextId++,t,site,len:T.len,cr:T.cr,imp:T.imp,e:0,d:null,wk:null,m:{fx:0,cu:0,gn:0},ext:0,def:false,done:false,started:false,notified:null},x||{});}
function startYear(){
  S.year++;S.phase='plan';S.cur=-1;S.R=null;S.ev=null;S.pending=null;S.log=[];S.submitted=null;
  const r=rngFor(S.seed,'jobs',S.year),pick=a=>a[Math.floor(r()*a.length)],shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
  const P=S.prims,J=[],add=(t,site,x)=>J.push(mkJob(t,site,x)),used=new Set();
  const spur=()=>{let n;do n=pick(SPURS);while(used.has(n)&&used.size<SPURS.length);used.add(n);return n;};
  shuffle(P).slice(0,P.length-(r()<.3?1:0)).forEach(p=>add('tx',p));
  if(S.year%2===1||r()<.35)add('sgt','gsp');
  add('cct',pick(P));if(r()<.4)add('cct',pick(P));
  add('prot',pick(P));if(r()<.5)add('prot',pick(P));
  for(let i=0,n=2+(r()<.5?1:0);i<n;i++)add('cb',pick(P));
  ['ml','rv','hw'].filter(p=>P.includes(p)).slice(0,2).forEach(p=>{const c=Math.round(120+r()*140);add('ohl',p,{spur:spur(),cust:c,bus:Math.round(4+r()*8),e:Math.floor(r()*12)});});
  ['ml','rv'].forEach(p=>add('tree',p,{spur:spur(),cust:Math.round(150+r()*150),bus:Math.round(2+r()*5)}));
  if((S.years>1&&(S.year===2||S.year===4))||(S.years===1&&r()<.5))add('swgr',pick(P),{cust:Math.round(160+r()*80),bus:Math.round(10+r()*12),d:49});
  const cn=shuffle(CUSTOMERS);
  for(let i=0;i<2;i++){const e=4+Math.floor(r()*18);add('conn',pick(P),{name:cn[i],len:r()<.4?2:1,e,d:Math.min(48,e+6+Math.floor(r()*14))});}
  add('ict','gsp',{link:r()<.5?'ap':'wt'});
  // carried over from last year: more urgent now
  S.carry.forEach(c=>{const j=mkJob(c.t,c.site,{...c.x,imp:Math.min(3,c.imp+1),carried:true});if(j.d!=null)j.d=Math.max(j.e+j.len+4,Math.min(48,j.d));J.push(j);});
  S.carry=[];S.jobs=J;
  // the neighbours: Ampy Place and Watts This publish their outages
  const nb=[];{const a=12+Math.floor(r()*22);nb.push({link:'ap',type:'need',w0:a,w1:a+1});const b=10+Math.floor(r()*30);nb.push({link:'wt',type:'out',w0:b,w1:b+1});}
  S.nb=nb;return S;}

const jobName=j=>j.t==='conn'?j.name:j.spur?j.spur+' spur':j.t==='ict'?'Link to '+LINKS[j.link].name:j.t==='sgt'?'SGT':siteName(j.site);
const jobTitle=j=>JT[j.t].n+(j.t==='conn'?': '+j.name:j.spur?': '+j.spur:j.t==='ict'?': '+LINKS[j.link].name:'');
const siteName=p=>p==='gsp'?GSP0.name+' GSP':S.sites[p].name;
const active=(j,w)=>j.wk!=null&&!j.def&&w>=j.wk&&w<j.wk+j.len+(j.ext||0);
const endWk=j=>j.wk+j.len+(j.ext||0)-1;
const needsLetters=j=>JT[j.t].pi&&!(j.m.gn>0);
function totalCust(){return Math.round(S.prims.reduce((t,p)=>t+S.sites[p].peak,0)*CPM);}

/* ---------- One week of the network ---------- */
// ctx (the run only): dm (demand multiplier), der (rating multiplier), extra neighbour needs
function weekState(w,ctx,except){ctx=ctx||{};const dm=ctx.dm||1,der=ctx.der||1,g=Math.pow(1+GROWTH,S.year-1);
  const jobs=S.jobs.filter(j=>j!==except&&active(j,w)),res={};
  const outAt={};S.prims.forEach(p=>outAt[p]=0);jobs.forEach(j=>{if(j.site!=='gsp'&&JT[j.t].out)outAt[j.site]++;});
  let Dt=0,genUsed=0;
  S.prims.forEach(p=>{const s=S.sites[p],here=jobs.filter(j=>j.site===p);
    const D=s.peak*sD(w)*g*dm,E=s.solar*sS(w)-.45*D,F=s.F*der;
    let xcut=0,xm=1,fx=0,cu=0,gn=0;
    here.forEach(j=>{const T=JT[j.t];xcut+=T.xcut||0;if(T.xmul)xm*=T.xmul;fx+=j.m.fx;cu+=j.m.cu;if(T.pi)genUsed+=j.m.gn;else{gn+=j.m.gn;genUsed+=j.m.gn;}});
    if(s.nb.some(q=>outAt[q]>0))xm*=.75;            // the neighbour you'd lean on is itself on one transformer
    const X=Math.max(0,(s.X*der-xcut)*xm)+gn*GEN_MW;
    const Ld=Math.max(0,D-fx),Le=Math.max(0,E-cu),L=Math.max(Ld,Le),n=2-outAt[p];
    let risk=0,cls=here.length?'green':'none',why='';
    if(n<=0){cls='red';risk=L;why='Both transformers would be out';}
    else if(n===1){if(L>F+.05){cls='red';risk=L-F;why=Ld>=Le?'Demand is more than the one transformer left can carry':'Solar export is more than the one transformer left can take';}
      else{risk=Math.max(0,L-X);if(risk>.05){cls='amber';why=(Ld>=Le?'Demand':'Solar export')+' above what the 11 kV ties'+(gn?' and generators':'')+' could pick up if the other transformer failed';}else risk=0;}}
    Dt+=Ld;
    res[p]={D,E,Ld,Le,L,F,X,n,risk,cls,why,fx,cu,gn,jobs:here};});
  // grid supply point
  const here=jobs.filter(j=>j.site==='gsp'),sgtOut=here.filter(j=>j.t==='sgt').length,sgt=S.sgt*der;
  let fxG=0;here.forEach(j=>fxG+=j.m.fx);Dt=Math.max(0,Dt-fxG);
  const nbs=S.nb.concat(ctx.nbx||[]),linkOk=k=>!here.some(j=>j.t==='ict'&&j.link===k)&&!nbs.some(n=>n.link===k&&n.type==='out'&&w>=n.w0&&w<=n.w1);
  const links=Object.keys(LINKS).filter(linkOk),LX=links.reduce((t,k)=>t+LINKS[k].mw,0);
  const clash=here.find(j=>j.t==='ict'&&nbs.some(n=>n.link===j.link&&n.type==='need'&&w>=n.w0&&w<=n.w1));
  const n=3-sgtOut;let risk=0,cls=here.length?'green':'none',why='';
  if(clash){cls='red';why=LINKS[clash.link].name+' needs the link in service this week';}
  if(n<=1){cls='red';risk=Math.max(risk,Dt-sgt);why='Two supergrid transformers would be out';}
  else if(n===2){const r=Math.max(0,Dt-sgt-LX);if(r>.05&&cls!=='red'){cls='amber';risk=r;why='Demand above one supergrid transformer and the interconnectors'+(links.length<2?' (a link is out)':'');}}
  res.gsp={D:Dt,F:sgt,X:LX,n,risk,cls,why,fx:fxG,links,jobs:here};
  const used=jobs.reduce((t,j)=>t+j.cr,0),cap=crewCap(w);
  res.crew={used,cap,over:Math.max(0,used-cap)};res.gen=genUsed;
  return res;}
const RANK={none:0,green:1,amber:2,red:3};
// the whole plan: what each week looks like, and the totals
function evalPlan(ctx){const weeks=[];let mw=0,reds=0,over=0,cost=0;
  for(let w=0;w<WEEKS;w++){const st=weekState(w,ctx);weeks.push(st);
    ['gsp',...S.prims].forEach(p=>{mw+=st[p].risk*(st[p].cls==='amber'?1:0);if(st[p].cls==='red')reds++;});
    over+=st.crew.over;}
  S.jobs.forEach(j=>{if(j.wk!=null&&!j.def)cost+=coverCost(j)*(j.len+(j.ext||0));});cost+=over*CON_C;
  return{weeks,mw,reds,over,cost};}
const coverCost=j=>j.m.fx*FX_C+j.m.cu*CU_C+j.m.gn*GEN_C;   // £m a week
// a job's own outlook: the worst week at its site
function jobRisk(j,ctx){if(j.wk==null||j.def)return null;let cls='green',risk=0,why='',over=0,gen=0;
  for(let w=j.wk;w<=endWk(j);w++){const st=weekState(w,ctx),x=st[j.site];
    if(RANK[x.cls]>RANK[cls]){cls=x.cls;why=x.why;}risk+=x.cls==='amber'?x.risk:0;over+=st.crew.over;if(st.gen>2)gen=1;}
  if(gen){cls='red';why='Both mobile generators are already booked';}
  return{cls,risk,why,over};}

/* ---------- Placing a job ---------- */
function rule(j,wk){const T=JT[j.t];
  if(wk<0)return'Before the year starts';
  if(S.phase==='run'&&wk<=S.cur)return'That week has already gone';
  if(wk<j.e)return'Materials arrive week of '+wc(j.e);
  if(wk+j.len-1>=FREEZE)return'Christmas freeze: no planned work from '+wc(FREEZE);
  if(T.ban)for(let w=wk;w<wk+j.len;w++)if(nesting(w))return'Bird nesting season (March to August)';
  for(let w=wk;w<wk+j.len;w++){const st=weekState(w,null,j);if(st.crew.used+j.cr>st.crew.cap+1)return st.crew.cap===0?'No crews this week':'Not enough crews, even with a contractor';
    if(j.m.gn&&st.gen+j.m.gn>2)return'Both mobile generators are already booked';}
  return null;}
// what placing j at wk would do (without changing the plan)
function tryPlace(j,wk,ctx){const why=rule(j,wk);if(why)return{ok:false,why};
  const was=j.wk,wasD=j.def;j.wk=wk;j.def=false;const r=jobRisk(j,ctx);j.wk=was;j.def=wasD;
  let late=j.d!=null&&wk+j.len-1>j.d,treeLate=j.t==='tree'&&wk>TREE_BY;
  return{ok:true,...r,late,treeLate};}
function place(j,wk){const why=rule(j,wk);if(why)return why;j.wk=wk;j.def=false;return null;}
function unplace(j){j.wk=null;j.m={fx:0,cu:0,gn:0};}
// cheapest cover that takes the job's amber risk to nothing (or as far as it can)
function suggestCover(j,ctx){if(j.wk==null)return j.m;const s=j.site==='gsp'?null:S.sites[j.site];const m={fx:0,cu:0,gn:JT[j.t].pi?j.m.gn:0};j.m=m;
  for(let k=0;k<40;k++){const r=jobRisk(j,ctx);if(!r||r.cls!=='amber')break;
    let worst=null;for(let w=j.wk;w<=endWk(j);w++){const x=weekState(w,ctx)[j.site];if(!worst||x.risk>worst.risk)worst=x;}
    if(j.site==='gsp'){const cap=S.prims.reduce((t,p)=>t+S.sites[p].flex,0);if(m.fx<cap){m.fx=Math.min(cap,m.fx+Math.ceil(worst.risk));continue;}break;}
    if(worst.Le>worst.Ld&&m.cu<Math.floor(s.solar*.8)){m.cu=Math.min(Math.floor(s.solar*.8),m.cu+Math.ceil(worst.risk));continue;}
    if(worst.Ld>=worst.Le&&m.fx<s.flex){m.fx=Math.min(s.flex,m.fx+Math.ceil(worst.risk));continue;}
    if(!JT[j.t].pi&&m.gn<2){m.gn++;continue;}
    break;}
  return m;}
const coverMax=j=>j.site==='gsp'?{fx:S.prims.reduce((t,p)=>t+S.sites[p].flex,0),cu:0,gn:0}:{fx:S.sites[j.site].flex,cu:Math.floor(S.sites[j.site].solar*.8),gn:JT[j.t].pi?1:2};
// the best start weeks for a job (for hints and for the bot)
function bestWeeks(j,ctx,from){const out=[];
  for(let wk=Math.max(from||0,0);wk<WEEKS;wk++){const t=tryPlace(j,wk,ctx);if(!t.ok)continue;
    const cost=RANK[t.cls]*100+t.risk*3+t.over*8+(t.late?60:0)+(t.treeLate?40:0);out.push({wk,cost,t});}
  return out.sort((a,b)=>a.cost-b.cost||a.wk-b.wk);}
function autoPlan(cover){const order=S.jobs.filter(j=>!j.def&&j.wk==null).sort((a,b)=>b.imp-a.imp||b.len*b.cr-a.len*a.cr||(a.d==null?99:a.d)-(b.d==null?99:b.d));
  order.forEach(j=>{const b=bestWeeks(j)[0];if(b&&b.t.cls!=='red'){place(j,b.wk);if(cover)suggestCover(j);}});}

/* ---------- The year plays out ---------- */
function newR(){return{mw:0,spend:0,cover:0,contract:0,cml:0,cmlP:0,ci:0,ciP:0,gs5:0,gs12:0,gs10:0,pay:0,faults:0,late:0,lateTree:0,cancelled:0,spurHits:{}};}
function genEvents(){const r=rngFor(S.seed,'ev',S.year),ri=(a,b)=>a+Math.floor(r()*(b-a+1));
  const ev={cold:r()<.5?ri(1,6):ri(44,48),heat:ri(26,31),heatLen:r()<.5?2:1,storm:r()<.5?ri(2,8):ri(38,47),cancel:ri(8,40),fwd:ri(6,26),nbx:{link:r()<.5?'ap':'wt',w0:ri(14,44)},ov:{},seen:{}};
  ev.nbx.w1=ev.nbx.w0+1;ev.nbx.at=ev.nbx.w0-3;
  S.jobs.forEach(j=>{ev.ov[j.id]=r()<(j.t==='sgt'||j.t==='swgr'?.15:.08);});
  return ev;}
function runCtx(w){const ev=S.ev||{};let dm=1,der=1;
  if(ev.cold!=null&&w>=ev.cold&&w<ev.cold+2)dm=1.1;
  if(ev.heat!=null&&w>=ev.heat&&w<ev.heat+ev.heatLen)der=.9;
  return{dm,der,nbx:ev.nbx&&S.cur>=ev.nbx.at?[{link:ev.nbx.link,type:'need',w0:ev.nbx.w0,w1:ev.nbx.w1}]:[]};}
function logIt(w,t,k){S.log.unshift({w,t,k:k||''});if(S.log.length>60)S.log.length=60;}
function startRun(){S.jobs.forEach(j=>{if(j.wk==null)j.def=true;});S.phase='run';S.cur=-1;S.R=newR();S.ev=genEvents();S.pending=null;S.log=[];
  logIt(-1,'The year begins. '+S.jobs.filter(j=>!j.def).length+' jobs planned'+(S.jobs.some(j=>j.def)?', '+S.jobs.filter(j=>j.def).length+' left for next year':'')+'.');}
const movable=j=>!j.def&&!j.started&&!j.done;
// options for moving a job that can't go ahead when planned
function moveOpts(j,not){const was=j.wk;j.wk=null;const b=bestWeeks(j,runCtx(S.cur+1),S.cur+1).filter(x=>!not||!not.includes(x.wk)).slice(0,2);j.wk=was;return b;}
// decisions that need the player, checked before week w is played
function preEvents(w){const ev=S.ev,R=S.R;
  if(w===ev.cancel&&!ev.seen.cancel){ev.seen.cancel=1;
    const j=S.jobs.find(j=>movable(j)&&j.wk>=w&&j.wk<=w+1);
    if(j){const not=[];for(let k=j.wk;k<=j.wk+1;k++)not.push(k);
      return{kind:'cancel',job:j.id,not,title:'A contractor has pulled out',text:`The crew booked for ${jobTitle(j)} (${siteName(j.site)}, week of ${wc(j.wk)}) can't make it. That week and the next are off for this job.`,opts:moveOpts(j,not).map(o=>({wk:o.wk,cls:o.t.cls,risk:o.t.risk})),defer:true};}}
  if(w===ev.fwd&&!ev.seen.fwd){ev.seen.fwd=1;const j=S.jobs.find(j=>j.t==='conn'&&!j.done&&!j.def);
    if(j){const nd=Math.max(w+1,j.d-5);if(nd<j.d){const was=j.d;j.d=nd;
      if(j.wk!=null&&endWk(j)>nd&&movable(j)){const opts=moveOpts(j).filter(o=>o.wk+j.len-1<=nd);
        return{kind:'fwd',job:j.id,title:`${j.name} wants connecting sooner`,text:`${j.name} has brought its date forward from ${wc(was)} to ${wc(nd)}. Your works are planned for ${wc(j.wk)}, too late now.`,opts:opts.map(o=>({wk:o.wk,cls:o.t.cls,risk:o.t.risk})),keep:'Keep the plan and miss the date'};}
      logIt(w,`${j.name} has brought its date forward to ${wc(nd)}. Your plan still meets it.`);}}}
  if(w===ev.nbx.at&&!ev.seen.nbx){ev.seen.nbx=1;const L=LINKS[ev.nbx.link];
    const j=S.jobs.find(j=>j.t==='ict'&&j.link===ev.nbx.link&&movable(j)&&j.wk<=ev.nbx.w1&&endWk(j)>=ev.nbx.w0);
    if(j){const not=[ev.nbx.w0,ev.nbx.w1];return{kind:'nb',job:j.id,not,title:`${L.name} needs the link`,text:`${L.name} has an urgent outage of its own in the weeks of ${wc(ev.nbx.w0)} and ${wc(ev.nbx.w1)} and needs the link to Blackout Canyon in service. Your interconnector maintenance clashes.`,opts:moveOpts(j).filter(o=>o.wk>ev.nbx.w1||endWk({...j,wk:o.wk})<ev.nbx.w0).map(o=>({wk:o.wk,cls:o.t.cls,risk:o.t.risk})),defer:true};}
    logIt(w,`${L.name} needs the link in service in the weeks of ${wc(ev.nbx.w0)} and ${wc(ev.nbx.w1)}. Nothing of yours clashes.`);}
  // anything starting this week that would overload the network as things stand now
  const ctx=runCtx(w);
  for(const j of S.jobs.filter(j=>movable(j)&&j.wk===w)){const r=jobRisk(j,ctx);
    if(r&&r.cls==='red'&&!(ev.seen['red'+j.id])){ev.seen['red'+j.id]=1;
      return{kind:'red',job:j.id,not:[w],title:'Control won\'t release the outage',text:`${jobTitle(j)} at ${siteName(j.site)} can't start: ${r.why.charAt(0).toLowerCase()+r.why.slice(1)}.`,opts:moveOpts(j,[w]).map(o=>({wk:o.wk,cls:o.t.cls,risk:o.t.risk})),defer:true};}}
  return null;}
// the player's answer to a prompt: a week to move to, 'defer', or 'keep'
function resolve(choice){const p=S.pending;if(!p)return;const j=S.jobs.find(x=>x.id===p.job);S.pending=null;if(!j)return;
  if(choice==='defer'){j.def=true;j.wk=null;S.R.cancelled++;logIt(S.cur+1,`${jobTitle(j)} put off to next year.`);}
  else if(choice==='keep'){logIt(S.cur+1,`${jobTitle(j)} stays in the week of ${wc(j.wk)}.`);}
  else{const wk=+choice;j.wk=null;const e=place(j,wk);if(e){j.def=true;logIt(S.cur+1,`${jobTitle(j)} couldn't be moved, so it's put off to next year.`);}else logIt(S.cur+1,`${jobTitle(j)} moved to the week of ${wc(wk)}.`);}}
const pf=(w,p)=>(.012+.03*cS(w))*(S.health[p]||1)*(p==='gsp'?.6:1);
// play one week; returns 'prompt' (a decision is waiting in S.pending), 'week' or 'done'
function runWeek(){if(S.pending)return'prompt';const w=S.cur+1;if(w>=WEEKS){finishYear();return'done';}
  const pe=preEvents(w);if(pe){S.pending=pe;return'prompt';}
  S.cur=w;const ev=S.ev,R=S.R,storm=w===ev.storm;
  if(w===ev.storm-1)logIt(w,`Storm forecast for the week of ${wc(ev.storm)}: planned work will stop and faults are likely.`,'warn');
  if(w===ev.cold)logIt(w,'Cold snap: demand is running 10% above forecast for two weeks.','warn');
  if(w===ev.heat)logIt(w,'Heatwave: transformers and cables are rated 10% lower while it lasts.','warn');
  if(storm){logIt(w,'Storm! All planned work stops for the week.','alarm');
    S.jobs.forEach(j=>{if(j.def||j.done||j.wk==null)return;if(j.started&&active(j,w))j.ext++;else if(!j.started&&j.wk===w){if(j.wk+1+j.len-1<FREEZE)j.wk++;else{j.def=true;j.wk=null;}}});}
  const ctx=runCtx(w);
  // jobs starting this week
  S.jobs.forEach(j=>{if(j.def||j.started||j.wk!==w)return;j.started=true;
    if(JT[j.t].pi){if(needsLetters(j)){const c=j.cust,b=j.bus||0;R.cmlP+=(c+b)*8*60;R.ciP+=c+b;
        if(j.notified!==w){R.gs12++;const pay=(c*GS.pi[0]+b*GS.pi[1])/1e6;R.pay+=pay;logIt(w,`${jobTitle(j)}: ${c+b} customers off without 2 days' notice. Guaranteed Standards payments: £${Math.round(pay*1e6).toLocaleString('en-GB')}.`,'alarm');}
        else logIt(w,`${jobTitle(j)}: ${c+b} customers off for the day, as their letters said.`);}
      else logIt(w,`${jobTitle(j)}: a mobile generator keeps the ${j.cust+(j.bus||0)} customers on.`);}
    else logIt(w,`${jobTitle(j)} under way at ${siteName(j.site)}.`);});
  const st=weekState(w,ctx);
  // money
  S.jobs.forEach(j=>{if(active(j,w)){const c=coverCost(j);R.cover+=c;}});
  R.contract+=st.crew.over*CON_C;if(st.crew.over)logIt(w,`Short of crews: a contractor crew hired for the week.`);
  // risk carried
  ['gsp',...S.prims].forEach(p=>{if(st[p].cls==='amber'||st[p].cls==='red')R.mw+=st[p].risk;});
  // faults while the network is exposed
  ['gsp',...S.prims].forEach(p=>{const x=st[p];if(!(x.risk>.05))return;
    const roll=rngFor(S.seed,'f',S.year,w,p)();if(roll>=pf(w,p)*(storm?3:1)*(ctx.dm>1?1.3:1))return;
    const out=x.jobs.filter(j=>JT[j.t].out);let hrs=out.reduce((m,j)=>Math.max(m,JT[j.t].ert||6),4);if(storm)hrs=Math.round(hrs*1.5);
    const c=Math.min(Math.round(x.risk*CPM),p==='gsp'?totalCust():Math.round(S.sites[p].peak*CPM));R.faults++;R.cml+=c*hrs*60;R.ci+=c;
    let txt=`Fault at ${siteName(p)} while it was on reduced supply: ${c.toLocaleString('en-GB')} customers off for ${hrs} hours.`;
    if(hrs>12&&!storm){const extra=Math.floor((hrs-12)/12),pay=c*(GS.domShare*GS.res[0]+(1-GS.domShare)*GS.res[1]+extra*GS.res12)/1e6;R.gs5++;R.pay+=pay;txt+=` Over 12 hours: £${Math.round(pay*1e6).toLocaleString('en-GB')} in Guaranteed Standards payments.`;}
    logIt(w,txt,'alarm');});
  // trees not cut by the storm season: faults on the spur
  S.jobs.forEach(j=>{if(j.t!=='tree'||j.done||w<=TREE_BY)return;const roll=rngFor(S.seed,'tr',S.year,w,j.id)();if(roll>=.06*(storm?3:1))return;
    const c=j.cust+(j.bus||0);R.cml+=c*5*60;R.ci+=c;R.spurHits[j.spur]=(R.spurHits[j.spur]||0)+1;
    logIt(w,`A tree came down on the ${j.spur} spur: ${c} customers off for 5 hours.`,'alarm');
    if(R.spurHits[j.spur]===4){const pay=c*GS.multi/1e6;R.gs10++;R.pay+=pay;logIt(w,`${j.spur}: off 4 times this year. Guaranteed Standards payments: £${Math.round(pay*1e6).toLocaleString('en-GB')}.`,'alarm');}});
  // overruns and finishing
  S.jobs.forEach(j=>{if(!active(j,w)||j.done)return;
    if(w===endWk(j)&&ev.ov[j.id]&&!j.ovd&&!storm){j.ovd=1;j.ext++;logIt(w,`${jobTitle(j)} is overrunning by a week.`,'warn');return;}
    if(w===endWk(j)){j.done=true;j.doneWk=w;
      if(j.d!=null&&w>j.d){R.late++;logIt(w,`${jobTitle(j)} finished, but after ${j.name?j.name+"'s":'its'} date.`,'warn');}
      else logIt(w,`${jobTitle(j)} finished.`,'ok');
      if(j.t==='tree'&&w>TREE_BY)R.lateTree++;}});
  // letters for next week's planned interruptions
  S.jobs.forEach(j=>{if(!j.def&&!j.started&&j.wk===w+1&&needsLetters(j)&&j.notified!==j.wk){j.notified=j.wk;logIt(w,`Letters sent: ${j.cust+(j.bus||0)} customers on the ${j.spur||siteName(j.site)} ${j.spur?'spur':'board'} will be off for a day in the week of ${wc(j.wk)}.`);}});
  if(w===WEEKS-1){finishYear();return'done';}
  return'week';}
// letters for a job moved into next week while paused: too late if the week has started
function lettersLate(j,wk){return S.phase==='run'&&needsLetters(j)&&wk===S.cur+1&&j.notified!==wk;}

/* ---------- The report ---------- */
const gradeOf=x=>x>=85?'A':x>=70?'B':x>=55?'C':x>=40?'D':'E';
const starsOf=g=>({A:3,B:2,C:1})[g]||0;
function finishYear(){const R=S.R,J=S.jobs;S.phase='report';S.cur=WEEKS-1;
  const sumImp=J.reduce((t,j)=>t+j.imp,0)||1;
  const workV=J.reduce((t,j)=>t+j.imp*(j.done?(j.d!=null&&j.doneWk>j.d?.5:j.t==='tree'&&j.doneWk>TREE_BY?.6:1):0),0);
  const notDone=J.filter(j=>!j.done);
  R.spend=R.cover+R.contract+R.pay;
  const mpc=(R.cml+.5*R.cmlP)/totalCust();
  const missed3=notDone.filter(j=>j.imp>=3).length,connMissed=J.filter(j=>j.t==='conn'&&(!j.done||j.doneWk>j.d)).length;
  const treeMiss=J.filter(j=>j.t==='tree'&&(!j.done||j.doneWk>TREE_BY)).length;
  const reg=clamp(100-10*connMissed-6*R.gs12-6*R.gs5-8*R.gs10-10*missed3-5*treeMiss,0,100);
  const sc={work:clamp(100*workV/sumImp,0,100),cust:clamp(100-mpc-R.ciP/totalCust()*300,0,100),risk:clamp(100-R.mw*1.2,0,100),cost:clamp(110-70*R.spend/BUDGET,0,100),reg};
  Object.keys(sc).forEach(k=>sc[k]=Math.round(sc[k]));
  const avg=(sc.work+sc.cust+sc.risk+sc.cost+sc.reg)/5,grade=gradeOf(avg);
  const rep={year:S.year,sc,avg,grade,mpc,connMissed,missed3,treeMiss,done:J.filter(j=>j.done).length,n:J.length,def:notDone.length,R:{...R,spurHits:undefined}};
  S.report=rep;S.hist.push({year:S.year,sc,avg,grade});
  // what's left over comes back next year, and the kit it was for is a bit more likely to fail
  notDone.forEach(j=>{S.carry.push({t:j.t,site:j.site,imp:j.imp,x:{spur:j.spur,cust:j.cust,bus:j.bus,name:j.name,link:j.link,len:j.len,d:j.d!=null?j.d:null}});
    if(j.site!=='gsp'&&JT[j.t].out)S.health[j.site]=r1((S.health[j.site]||1)*1.25);});
  S.prims.forEach(p=>{if(!notDone.some(j=>j.site===p&&JT[j.t].out))S.health[p]=Math.max(1,r1((S.health[p]||1)*.9));});
  if(S.year>=S.years)S.phase='end';
  return rep;}
function careerScore(st){st=st||S;const h=st.hist;if(!h.length)return 0;return Math.round(h.reduce((t,x)=>t+x.avg,0)*(st.years===1?100:20));}
function nextYear(){if(S.year<S.years){startYear();}return S;}

// play a whole year without the page (tests)
function playYear(policy){policy=policy||{};autoPlan(policy.cover!==false);startRun();let k=0;
  while(S.phase==='run'&&k++<500){const r=runWeek();if(r==='prompt'){const p=S.pending;resolve(p.opts&&p.opts.length?p.opts[0].wk:p.keep?'keep':'defer');}}
  return S.report;}

return{WEEKS,CPM,GEN_MW,BUDGET,FX_C,CU_C,GEN_C,CON_C,GS,FREEZE,NEST,TREE_BY,AUG,MON,JT,LINKS,GSP0,SITES0,KC0,RANK,
  get S(){return S;},set S(v){S=v;},rngFor,hashStr,clamp,r1,wc,weekDate,monthOf,sD,sS,cS,crewCap,nesting,
  newState,startYear,nextYear,jobName,jobTitle,siteName,active,endWk,needsLetters,totalCust,weekState,evalPlan,jobRisk,coverCost,coverMax,
  rule,tryPlace,place,unplace,suggestCover,bestWeeks,autoPlan,startRun,runWeek,resolve,runCtx,lettersLate,finishYear,careerScore,gradeOf,starsOf,playYear,movable};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=WP;
