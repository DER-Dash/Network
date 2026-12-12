/*! Losing Control (control room and generation shifts)
 * © 2026 Steve Backhouse. All rights reserved.
 * Not open source: copying, re-hosting or reuse of this code or content without
 * written permission is prohibited. See https://github.com/DER-Dash/Network/blob/main/LICENSE */
(function(){
const $=id=>document.getElementById(id);
// One page, two kinds of shift: control room (switching) and generation (balancing generation and flexibility).
// ?mode=gen opens the generation shifts. FORCE_GAME is set by build.py for the standalone test copies.
const FORCE_GAME='';
const GAME=FORCE_GAME||(/[?&]mode=gen(&|$)/.test(location.search)?'fc':'cr');
const CR_URL='https://www.wattsupelectricity.co.uk/control-room/',FC_URL=CR_URL+'?mode=gen';
// switching between control room and generation shifts stays on this page (same address, works offline too)
// Since Nov 2026 the generation shifts are their own page at /generation/ (src/gen), played on the Storm Day screen.
// ?mode=gen still opens them (old links and installed apps); the 'fc' code here is kept for the test copies only.
const modeHref=g=>g==='fc'?'../generation/':location.pathname;
if(GAME==='fc'&&!FORCE_GAME){location.replace(/(^|#)gk\b/.test(location.hash)?location.pathname+'#gk':'../generation/');return;}
const CFG=GAME==='fc'?{start:300,end:1380,rate:2.25,pre:'fcg-',salt:'fcg1',def:'may',tag:'Generation',docTitle:'Losing Control · Generation',site:FC_URL,
    band:'Generation · keeping Blackout Canyon inside firm capacity. Mostly.',eyebrow:'Generation · Blackout Canyon 33 kV',h2:'Keep Blackout Canyon inside firm capacity',
    board:'Generation',share:'Losing Control',other:{url:CR_URL,hdr:'Control room shifts →',foot:'Play the control room shifts',
    box:'<b>Prefer switching?</b> Try the control room shifts: switch, transfer and restore supply across Blackout Canyon\'s substations through faults and planned work.',cta:'Control room shifts →'}}
  :{start:480,end:1200,rate:1.5,pre:'fc4-',salt:'fc5',def:'mesh',tag:'Control room',docTitle:'Losing Control',site:CR_URL,
    band:'Control room · keeping Blackout Canyon switched on. Mostly.',eyebrow:'Control room · Blackout Canyon 33 kV',h2:'Run the Blackout Canyon network',
    board:'Control room',share:'Losing Control',other:{url:FC_URL,hdr:'Firm Capacity →',foot:'Play Firm Capacity, our generation game',
    box:'<b>Prefer generation?</b> Try Firm Capacity, our generation game: balance solar, wind, batteries and flexibility to keep the transformers inside their rating.',cta:'Play Firm Capacity →'}};
// Domain lock: the published pages only run on der-dash.github.io and wattsupelectricity.co.uk. build.py turns SITE_LOCK on for the
// GitHub Pages copies; the standalone copies in build/ (tests, previews) stay unlocked.
const HOME_HOST='www.wattsupelectricity.co.uk',SITE_LOCK=false;
if(SITE_LOCK&&!/^(der-dash\.github\.io|(www\.)?wattsupelectricity\.co\.uk|localhost|127\.0\.0\.1)$/i.test(location.hostname)){siteLock();return;}
function siteLock(){try{document.title=CFG.docTitle;document.body.className='';document.body.innerHTML=`<main class="sitelock" style="max-width:34rem;margin:12vh auto;padding:0 16px;text-align:center">
  <svg viewBox="0 0 100 100" width="72" height="72" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#0B1F3A"/><circle cx="50" cy="50" r="38" fill="none" stroke="#FFD23F" stroke-width="5"/><path d="M56 20 L32 55 H47 L42 80 L68 45 H53 L60 20 Z" fill="#FFD23F"/></svg>
  <h1 style="margin:16px 0 8px">${CFG.share}</h1><p>This is a copy of the game running on another website. Scores and feedback only work on the original.</p>
  <p style="margin-top:20px"><a class="btn primary big" href="${CFG.site}" target="_top" rel="noopener">Play the original at ${HOME_HOST} →</a></p>
  <p class="fine" style="margin-top:24px">© 2026 Steve Backhouse. All rights reserved.</p></main>`;}catch(e){}}
let R=60,START=CFG.start,END=CFG.end;const TAU=45,TRIP_T=140,SOC_MAX=60;
const CUST_TOTAL=60000,SHORT_INT=3,CREW_ON=GAME==='cr',MANUAL=['tie','it','nop','lk','mid','mg'],CREW_SPEED=70,CREW_OP=2,DEPOT={x:1150,y:62};
// 11 kV fault finding, auto-reclose and mobile generators (control room only)
const LV_ON=GAME==='cr',SECF=[.5,.5],PATROL=60,TRIAL_PTS=50,MG_CONN=25,MG_HITCH=8;
// Mobile generators live in the yard at the crew depot, in three sizes. A crew drives to the yard (or wherever one is
// parked), hitches it up, tows it to the feeder and connects it. Too small for the load and it trips on overload.
const MG_FLEET=[{sz:'S',cap:5},{sz:'S',cap:5},{sz:'M',cap:10},{sz:'L',cap:15}],MG_N=MG_FLEET.length,MG_SZ={S:'Small',M:'Medium',L:'Large'};
const yardTxt=()=>{const y=S.mgu.filter(u=>!u.site),c={};y.forEach(u=>c[u.sz]=(c[u.sz]||0)+1);return y.length?Object.keys(MG_SZ).filter(k=>c[k]).map(k=>`${c[k]}× ${MG_FLEET.find(f=>f.sz===k).cap} MW`).join(', '):'empty';};
const halfNow=(p,i)=>(lfMW(p,i)*SECF[1]).toFixed(1),halfPeak=(p,i)=>Math.max(Math.ceil(+halfNow(p,i)),Math.round((S.dmax||0)*S.share[p]*LF[p][i]*SECF[1]*(S.surgeK&&S.sc.surge?1.3:1)));
// Generator choice in an 11 kV feeder or mid-point pop-up: always offered, whatever has taken the far half off
// (an 11 kV fault, a substation transformer fault, a substation off supply...)
function qpGen(id){const p=id.slice(0,2),i=+id.slice(2),u=mgAt(id),live=secFeed(p,i,1)!==null&&!mgOn(p,i);
  if(u&&(u.conn||u.pend))return `<div class="mg-pick"><span>${MG_SZ[u.sz]} ${u.cap} MW generator ${u.conn?(u.lv?'connected to the LV at the far-half substations':'connected here'):'on its way here'}.${u.conn&&u.lv&&secFeed(p,i,0)===null?` It can't feed the first half. To restore the first half: open the mid-point switch, then close the feeder breaker at ${esc(PR[p].name)}${subLv(p)?'':' once the substation has supply'}.`:''}</span>${opBtn('mg:'+id,'open','Disconnect it').replace('btn primary op-btn','btn op-btn')}</div>`;
  if(u)return `<div class="mg-pick"><span>${MG_SZ[u.sz]} ${u.cap} MW generator parked here, disconnected${u.ret?' (going back to the yard)':''}. Far half ${halfNow(p,i)} MW now, about ${halfPeak(p,i)} at peak.</span>
    <span class="mg-sz">${opBtn('mg:'+id,'close','Reconnect it').replace('btn primary op-btn','btn op-btn')}${opBtn('mg:'+id,'open','Back to yard').replace('btn primary op-btn','btn op-btn')}</span><span>Or swap it for:</span>${mgSizes(id)}</div>`;
  // what it would carry: the far half, or the whole feeder if the mid-point switch is closed and the near half is dead too
  const whole=midOn(p,i)&&secFeed(p,i,0)===null,now=whole?(+halfNow(p,i)*2).toFixed(1):halfNow(p,i),pk=whole?halfPeak(p,i)*2:halfPeak(p,i);
  return `<div class="mg-pick"><span>${live?'Generator: the far half is on supply now, so it has to be dead before a generator can connect.':whole?`Generator: with the mid-point switch closed it would carry the whole feeder, ${now} MW now and about ${pk} at peak. Open the mid-point switch and it only needs to carry the far half (${halfNow(p,i)} MW).`:`Generator for the far half: ${now} MW now, about ${pk} at peak.`}</span>${mgSizes(id)}</div>`;}
// Generator for the first half: on the LV at its substations, offered whenever the first half is off supply
// (an 11 kV fault there, the substation transformer out, the substation off...)
const nearDead=(p,i)=>secFeed(p,i,0)===null;
// both generator choices for a feeder: the first half (breaker side) at the top, the second half (far end) below it
function qpGens(id){const a=qpGenN(id),b=qpGen(id);return a?`<p class="mg-h">First half · breaker side</p>${a}<p class="mg-h">Second half · far end</p>${b}`:b;}
function qpGenN(fid){const p=fid.slice(0,2),i=parseInt(fid.slice(2)),id=p+i+'n',u=mgAt(id),F=S.lff[p][i],need=nearDead(p,i)||!!(u&&u.conn),inF=!!(F&&F.found&&F.sec===0);if(!u&&!need)return'';
  const now=(lfMW(p,i)*SECF[0]).toFixed(1),pk=halfPeak(p,i),b=(a,l)=>opBtn('mg:'+id,a,l).replace('btn primary op-btn','btn op-btn');
  if(u&&(u.conn||u.pend))return `<div class="mg-pick"><span>First half: ${MG_SZ[u.sz].toLowerCase()} ${u.cap} MW generator ${u.conn?'connected to the LV at the first-half substations':'on its way to the first-half substations'}.${u.conn?' Disconnect it before you close the feeder breaker'+(PR[p]&&subLv(p)?'':' or put the substation back')+'.':''}</span>${b('open','Disconnect it')}</div>`;
  if(u)return `<div class="mg-pick"><span>First half: ${MG_SZ[u.sz].toLowerCase()} ${u.cap} MW generator parked at the first-half substations, disconnected${u.ret?' (going back to the yard)':''}. First half ${now} MW now, about ${pk} at peak.</span>
    <span class="mg-sz">${need?b('close','Reconnect it'):''}${b('open','Back to yard')}</span>${need?`<span>Or swap it for:</span>${mgSizes(id)}`:''}</div>`;
  return `<div class="mg-pick"><span>${inF?'The fault is in the first half, so ':'The first half is off supply: '}a generator can go on the LV at its substations and bring those customers back${inF?' before the repair':''}. ${now} MW now, about ${pk} at peak.</span>${mgSizes(id)}</div>`;}
// three size buttons: free count shown; picking one sends a crew to collect it
function mgSizes(id){return `<span class="mg-sz">${Object.keys(MG_SZ).map(sz=>{const here=mgAt(id),cap=MG_FLEET.find(f=>f.sz===sz).cap,n=S.mgu.filter(u=>u.sz===sz&&!u.conn&&!u.pend&&u!==here).length,busy=!!(S.op||crewFor('mg:'+id));
  return `<button type="button" class="btn op-btn" data-mgsz="${sz}" data-mgfor="${id}"${n&&!busy&&!S.ended?'':' disabled'} title="${MG_SZ[sz]} generator, ${cap} MW: ${n} free">${cap} MW<small>${n?n+' free':'none free'}</small></button>`;}).join('')}</span>`;}
const mgName=u=>`${MG_SZ[u.sz].toLowerCase()} ${u.cap} MW generator`;
// An 11 kV fault takes at least this long to repair once found: longer than the slowest possible collect, tow and
// connect (two crossings of the whole diagram at crew speed, plus hitching and connecting), so a generator always wins.
const LV_REP_MIN=Math.ceil(2*1900/70)+MG_HITCH+MG_CONN+40;// plus time to open the mid-point switch first
const LF_OH={hw:[0,1,1],ml:[0,1,1],rv:[0,1,1],js:[0,1,1],kc:[0,0,1]};// 1 = overhead line (auto-reclose), 0 = underground cable
const OH_CAUSES=['Tree branch blown onto the line','Lightning strike','Conductor clash in the wind','Bird contact on the line','Broken insulator'];
const CABLE_CAUSES=['Cable joint failure','Third-party dig-in','Cable insulation failure'];
// Priority customers (control room only): a hospital, care homes and Priority Services Register customers on some
// 11 kV feeders. While their half of the feeder is off supply they cost pts a minute on top of the usual CI/CML.
const PRIO_ON=GAME==='cr';
const PRK={hosp:{label:'Hospital',ch:'H',pts:25},care:{label:'Care home',ch:'C',pts:15},psr:{label:'Priority Services Register customers',ch:'P',pts:10},event:{label:'Stadium',ch:'S',pts:20}};
const PRIO={hw1:{kind:'hosp',name:'Kings Hill Hospital',sec:1},ml2:{kind:'care',name:'Mill Lane Care Home',sec:0},rv1:{kind:'psr',name:'Resistor Row PSR customers',sec:1},js2:{kind:'care',name:'Watt Way Care Home',sec:1},kc1:{kind:'psr',name:'Close South PSR customers',sec:0}};
// a scenario can add its own priority customer for part of the day (sc.prio: the stadium on Match night)
const prioSc=k=>{const P=S&&S.sc&&S.sc.prio&&S.sc.prio[k];return P&&S.t>=P.from&&S.t<P.to?P:null;};
const prioOf=(p,i)=>PRIO_ON?prioSc(p+i)||PRIO[p+i]||null:null;
const prioAny=(p,i)=>PRIO_ON?(S&&S.sc&&S.sc.prio&&S.sc.prio[p+i])||PRIO[p+i]||null:null;// drawn all shift, lit only while it counts
const prioName=k=>((S&&S.sc&&S.sc.prio&&S.sc.prio[k])||PRIO[k]||{name:k}).name;
const prioTxt=P=>`${P.name}: ${P.kind==='psr'?'on':'fed from'} the ${P.sec?'second':'first'} half · ${PRK[P.kind].pts} extra points a minute while off`;
const SECN=['first half (breaker to mid-point switch)','second half (beyond the mid-point switch)'];
// Customer calls (control room only): customers ring in when their supply is lost. Some calls on an 11 kV fault say what
// the caller saw or heard, which points to the faulted half. On some 11 kV faults the substation RTU is slow to report
// the trip, so the calls come before the alarm: poll the RTU to get the trip through.
const CALLS_ON=GAME==='cr',CALL_MAX=6,TELE_P=.35,TELE_MIN=14,TELE_VAR=10;
const ROADS=['Road','Lane','Close','Gardens','Avenue','Crescent','Way','Drive','Terrace','Mews','Grove','Rise'];
const ROADN=['Amp','Coil','Diode','Faraday','Fuse','Gauss','Henry','Joule','Kelvin','Lumen','Maxwell','Ohm','Pylon','Relay','Siemens','Spark','Tesla','Volta','Weber','Dynamo'];
const CALL_TXT=['No power at all here.','The lights have just gone out. Is there a power cut?','Everything has gone off, and the whole street is dark.','My neighbours are off too.','Power\'s gone. I\'ve got a freezer full of food.','Is there a problem? We\'ve lost everything.','The electric\'s off. Any idea how long?','We\'ve no power. The street lights are out as well.'];
const HINT_OH=['Heard a loud bang from the pole at the end of the road, then the lights went.','There\'s a big branch lying across the overhead wires.','Saw a blue flash and sparks up on the line, then everything went off.','One of the wires on the poles is hanging down low over the field.'];
const HINT_UG=['There\'s a smell of burning from the pavement, and the power went at the same time.','Workmen were digging by the junction, there was a bang, and everything went off.','Smoke is coming out of a crack in the footpath outside.'];
const HINT_PRIO={hosp:'Estates manager at Kings Hill Hospital: we\'ve lost the mains and we\'re running on our standby generators.',care:'Calling from the care home: the power\'s off and we have residents on oxygen concentrators.',psr:'I\'m on the Priority Services Register. My medical equipment has gone onto its battery.',event:'Stadium operations at Joule Park: we\'ve lost the mains. The floodlights are out and we\'re on emergency lighting with a full house.'};
const EMERG=1.2,EMERG_MIN=30,SHORT=1.5,SHORT_MIN=5,PAR_MAX=30,OV_MIN=10,INCIDENT_PTS=500,AL_ON=.8,AL_OFF=.75;
const RATE={0.5:CFG.rate/2,1:CFG.rate,2:CFG.rate*2,3:CFG.rate*3},spdTxt=v=>(v===.5?'½':v)+'×';
const ISO_A=25;// easy shifts: minutes per fault that customers can be left off and still get an A
const isManual=k=>CREW_ON&&((MANUAL.includes(k.split(':')[0])&&!remoteSw(k))||commsOut(siteOf(k)));
// Your Gatekeeper network: where the player fitted new switchgear (sc.remote, a list of substations), every switch there is
// remote controlled: its tie, its 11 kV mid-point switches and backfeeds, and any interconnector or 11 kV link with an end
// there. Mobile generators still need a crew to tow them.
const remoteSw=k=>{const Rm=S&&S.sc&&S.sc.remote;if(!Rm||!Rm.length||!k)return false;const[t,id]=k.split(':');
  if(t==='tie')return Rm.includes(id);if(t==='mid'||t==='nop')return Rm.includes(id.slice(0,2));
  if(t==='it'){const I=ITS[id];return !!I&&(Rm.includes(I.a)||Rm.includes(I.b));}
  if(t==='lk'){const L=LINKS[id];return !!L&&(Rm.includes(L.a[0])||Rm.includes(L.b[0]));}return false;};
// Comms down: the substation a device is at (33 kV feeder breakers 'bc' are at Blackout Canyon, so they stay remote)
const siteOf=k=>{const[t,id]=(k||'').split(':');return['in','pt'].includes(t)?id:['lf','mid','nop','mg'].includes(t)?id.slice(0,2):null;};
const commsOut=p=>!!(p&&S&&S.comms&&S.comms[p]);
// Fire at Joule Street: while the fire service has the site cordoned off, no crew can operate anything at the substation itself
const cordonOn=k=>{const c=S&&S.cordon;if(!c||S.t<(c.from||0)||S.t>=c.until)return false;const kk=String(k).replace(/^ptw:/,''),t=kk.split(':')[0];return['in','pt','lf'].includes(t)&&siteOf(kk)===c.p;};
// comms outages are drawn on the diagram on any shift that plans one
const cmxOn=()=>!!(S&&(S.sc.comms||S.dc||(S.commsPlan&&S.commsPlan.length)));
const crewOnSite=p=>!!(S&&S.crews&&S.crews.some(c=>!c.to&&c.at&&siteOf(c.at)===p&&!(c.job&&c.job.wait>S.t)));// not one waiting at a fire cordon
const CAREER=GAME==='cr'?['quiet','grid','storm','heat','jan','ev','snow','xmas','morning','roads','match','gsp','mesh','comms','fire','busbar','thunder','endure','black']:['may','storm','jan'];
const RANKS=GAME==='cr'?[[0,'Trainee control engineer'],[3,'Assistant control engineer'],[6,'Control engineer'],[10,'Senior control engineer'],[14,'Control room manager'],[18,'Head of network operations']]
  :[[0,'Trainee flexibility analyst'],[2,'Flexibility analyst'],[4,'Flexibility engineer'],[6,'Senior flexibility engineer'],[9,'DSO manager']];
const ACH=[
  {id:'first',name:'First shift',d:'Finish any shift.'},
  {id:'clean',name:'Clean sheet',d:'Finish a shift with no switching incidents.'},
  {id:'solid',name:'Rock solid',d:'Finish a shift with no minutes at risk.'},
  {id:'quick',name:'Quick hands',d:'Finish a shift where every interruption was restored inside 3 minutes.',cr:1},
  {id:'nobody',name:'Nobody noticed',d:'Finish a shift with no customers off at all.'},
  {id:'mbb',name:'Make before break',d:'Transfer a substation to Ampy Place without an interruption.',cr:1},
  {id:'crews',name:'Crew boss',d:'Complete 8 crew jobs in one shift.',cr:1},
  {id:'vf',name:'Volt Face value',d:'Have 20 MW on Volt Face backfeeds at once.',cr:1},
  {id:'heat',name:'Keep your cool',d:'Grade A or B on the Heatwave.',cr:1},
  {id:'endure',name:'Weathered it',d:'Grade A or B on Storm endurance.',cr:1},
  {id:'dry',name:'Dry feet',d:'On Christmas Day, make the Ohm No switchboard dead before the flood water reaches it.',cr:1},
  {id:'gsp',name:'Grid guardian',d:'Finish the Grid emergency without National Grid disconnecting a transformer.',cr:1},
  {id:'cheap',name:'Bargain hunter',d:'Finish a generation shift spending under £2,000.',fc:1},
  {id:'planned',name:'Planned it, ran it',d:'Build a network in Gatekeeper, then run it here and finish the shift.',cr:1},
  {id:'textbook',name:'Textbook',d:'Grade A on every career shift.'}].filter(a=>GAME==='cr'?!a.fc:!a.cr);
// Achievement badges: a round medal with an icon for each (24-unit icons)
const BADGE={first:'<path d="M12 4 14.4 9l5.4.6-4 3.8 1.1 5.4L12 16.2 7.1 18.8l1.1-5.4-4-3.8L9.6 9z"/>',
  clean:'<path d="M5 12.5 10 17.5 19.5 7"/>',solid:'<path d="M12 3.5 19 6.5V12c0 4.2-3 7.4-7 8.5-4-1.1-7-4.3-7-8.5V6.5z"/>',
  quick:'<circle cx="12" cy="13" r="7"/><path d="M12 13V9M10 3.5h4M17.5 7l1.5-1.5"/>',nobody:'<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M4 20 20 4"/>',
  mbb:'<path d="M4 9h11l-3-3M20 15H9l3 3"/>',crews:'<path d="M6 13a6 6 0 0 1 12 0v1H6z"/><path d="M4 15h16M12 7V5"/>',
  vf:'<path d="M13 3 6 13h5l-1 8 7-10h-5z"/>',heat:'<path d="M12 4v10.5a3 3 0 1 0 3 0"/><path d="M12 4a1.5 1.5 0 0 1 3 0v10.5"/><path d="M18 7h2M18 10h2"/>',
  endure:'<path d="M7 16a4 4 0 0 1 .3-8A5.5 5.5 0 0 1 18 9.5a3.3 3.3 0 0 1 0 6.5H7z"/><path d="M9 19l-1 2M13 19l-1 2M17 19l-1 2"/>',
  dry:'<path d="M12 3.5c3.5 4.5 6 7.6 6 10.5a6 6 0 0 1-12 0c0-2.9 2.5-6 6-10.5z"/><path d="M5 5l14 14"/>',
  gsp:'<path d="M12 2 7.5 22M12 2l4.5 20M5 7h14M6.5 12h11"/>',cheap:'<path d="M15 6.5a4 4 0 0 0-7 2.5v9M6 13h7M6 18.5h11"/>',
  planned:'<path d="M4 18h4l3-7 3 4 2-3h4"/><path d="M4 5h16v14H4z"/>',
  textbook:'<path d="M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z"/>'};
const badge=(a,got)=>`<span class="badge${got?' got':''}" title="${esc(a.d)}"><svg class="bdg" viewBox="0 0 32 32" aria-hidden="true"><circle class="bdg-r" cx="16" cy="16" r="14.5"/><circle class="bdg-c" cx="16" cy="16" r="11.5"/><g transform="translate(4 4)" class="bdg-i">${BADGE[a.id]||BADGE.first}</g></svg>${esc(a.name)}</span>`;
function career(){try{return JSON.parse(ls('career')||'null')||{stars:{},ach:{},best:{}};}catch(e){return{stars:{},ach:{},best:{}};}}
function saveCareer(c){ls('career',JSON.stringify(c));}
const starsOf=c=>CAREER.reduce((a,k)=>a+(c.stars[k]||0),0);
const rankOf=n=>{let r=RANKS[0][1];RANKS.forEach(([t,nm])=>{if(n>=t)r=nm;});return r;};
const nextRank=n=>RANKS.find(([t])=>t>n);
// Shifts added to the career later. A shift after one of these still unlocks from the shift before it,
// so existing careers keep what they had unlocked.
const CAREER_ADDED=['ev','xmas','morning','comms','busbar','roads','match','fire','thunder'];
const unlockedK=(c,k)=>{let i=CAREER.indexOf(k);if(i<=0)return true;if(!CAREER_ADDED.includes(k))while(i>1&&CAREER_ADDED.includes(CAREER[i-1]))i--;return CAREER.slice(i-1).some(j=>(c.stars[j]||0)>=1);};
// Starting the career again: stars, rank and achievements are kept (they are the best ever, and online sync keeps the
// best from every device), but the career runs through the shifts in order again from the chosen one. c.run is the
// restarted run: at = the shift it is on now, from = where it started, stars = stars earned in this run.
const careerKeys=()=>CAREER.filter(k=>SCENARIOS[k]);
const careerDone=c=>careerKeys().every(k=>c.stars[k]>=1);
function restartCareer(k){const c=career();c.run={at:k,from:k,stars:{},t:Date.now()};saveCareer(c);if(syncGet())syncQuiet();}
// an ended restart is kept as {end:true,t} so the end reaches the other devices too
const runOn=c=>!!(c.run&&!c.run.end&&c.run.at);
const starStr=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fmtT=m=>{m=Math.round(m);m=((m%1440)+1440)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
const gbp=x=>'£'+Math.round(x).toLocaleString('en-GB');
const mw=x=>Math.round(x)+' MW';
const nf=v=>Math.round(v).toLocaleString('en-GB');
const sgn=v=>(v>0?'+':v<0?'−':'')+Math.abs(Math.round(v));
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function ls(k,v){try{if(v===undefined)return localStorage.getItem(CFG.pre+k);localStorage.setItem(CFG.pre+k,v);}catch(e){return null;}}
function rngFrom(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h|0;}
function makeNoise(rng,step){const n=Math.ceil(1500/step)+3;const p=Array.from({length:n},()=>rng()*2-1);return m=>{const x=Math.max(0,m)/step,i=Math.floor(x),f=x-i,w=(1-Math.cos(Math.PI*f))/2;return p[i]*(1-w)+p[i+1]*w;};}
function interp(k,h){for(let i=1;i<k.length;i++){if(h<=k[i][0]){const[h0,v0]=k[i-1],[h1,v1]=k[i];return v0+(v1-v0)*(h-h0)/(h1-h0);}}return k[k.length-1][1];}
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];
function todayUK(){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}catch(e){return new Date().toISOString().slice(0,10);}}
function fmtDate(d){const[y,mo,da]=d.split('-').map(Number);return new Date(Date.UTC(y,mo-1,da)).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});}
function gauss(A,b){const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c]||1e-9;
    for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/d;if(!f)continue;for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k];}}
  return M.map((r,i)=>r[n]/(r[i]||1e-9));}
const BB_CAUSES=['Partial discharge flashover in the switchgear','Busbar insulator failure','Moisture in the busbar chamber','Cable box failure on the busbar'];
const FAULTS=['Lightning strike on the overhead line','Tree contact on the overhead line','Bird strike on the overhead line','Insulator flashover','Cable joint failure'];

// A cold winter weekday: shared by Cold Thursday in both games and the EV evening shift
const COLD_EVE=[[0,80],[4,72],[6,78],[7.5,106],[9,116],[11,112],[13,110],[15,114],[16.5,134],[17.5,150],[18.5,146],[20,130],[21.5,112],[23,94],[24,84]];
const SCENARIOS={
  quiet:{color:'var(--ok)',diff:1,title:'Quiet shift',when:'Wednesday 14 October',focus:'Easy faults · first switching',soc0:0,nbShape:'demand',noGen:true,easy:true,faults:2.5,
    blurb:'A mild autumn day with no generation and no planned work. Faults are found straight away and repaired quickly, so every one is a simple switching job. If a substation feeder trips, send a crew to close its tie or an interconnector. If an 11 kV feeder trips, the fault is in the far half: open the mid-point switch and close the breaker. Put things back once repairs are done.',
    demand:[[0,62],[4,56],[6,60],[7.5,80],[9,88],[11,84],[13,82],[15,86],[16.5,98],[17.5,106],[18.5,104],[20,94],[21.5,82],[23,70],[24,64]],
    solar:{peak:0,start:7.2,end:17.8,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover','Bird strike on the overhead line','Tree contact on the overhead line'],
    build(r){return{events:[],cutout:null,risk:[]};}},
  grid:{color:'var(--mv)',diff:1,title:'Switching shift',when:'Tuesday 8 December',focus:'Switching only',soc0:0,nbShape:'demand',noGen:true,
    blurb:'No generation and no flexibility, just switching. T3 is out for maintenance in the afternoon and the evening peak pushes past firm capacity. Move load between substations and onto the neighbours.',
    demand:[[0,88],[4,78],[6,84],[7.5,114],[9,124],[11,118],[13,116],[15,122],[16.5,144],[17.5,160],[18.5,156],[20,140],[21.5,120],[23,100],[24,92]],
    solar:{peak:0,start:7.8,end:16.2,cloud:0},wind:{mean:0,var:0},faults:2.5,nb:{kn:{base:72,dip:26},fm:{base:70,dip:24}},
    causes:['Cable joint failure','Insulator flashover','Tree contact on the overhead line','Digger strike on the underground cable'],
    build(r){return{events:[{tx:2,start:780,end:900,planned:true,cause:'Planned maintenance'}],cutout:null,risk:[{start:1020,end:1190,mult:2,label:'Freezing fog'}]};}},
  storm:{color:'var(--c-storm)',diff:2,title:'Storm day',when:'Monday 2 November',focus:'Faults and switching',soc0:30,nbShape:'demand',
    blurb:'Two bands of gale-force wind bring faults on transformers and feeders, and gusty wind output can shut down without warning. Expect to switch.',
    demand:[[0,72],[4,64],[6,70],[7.5,98],[9,112],[12,102],[15,106],[16.5,124],[17.5,142],[18.5,140],[20,124],[22,96],[24,74]],
    solar:{peak:90,start:6.9,end:17.1,cloud:.35},wind:{mean:48,var:14},faults:4,
    causes:['Wind-borne debris on the overhead line','Tree contact on the overhead line','Conductor clash in high wind','Lightning strike on the overhead line'],
    build(r){const a=540+Math.round(r()*120),b=900+Math.round(r()*90),s=1005+Math.round(r()*90);
      return{events:[],cutout:{start:s,end:s+75},risk:[{start:a,end:a+180,mult:3,label:'Severe gale'},{start:b,end:b+180,mult:3,label:'Severe gale'}]};}},
  heat:{color:'var(--c-solar)',diff:2,title:'Heatwave',when:'Thursday 17 July',focus:'Derated network',soc0:0,nbShape:'demand',noGen:true,derate:.85,
    blurb:'Hot ground and air cut every rating by 15%: each transformer is good for 51 MW, and feeders, ties and interconnectors carry less. Air conditioning pushes the peak into the afternoon, when hot cable joints are most likely to fail.',
    demand:[[0,70],[4,62],[6,66],[8,84],[10,100],[12,112],[14,122],[15.5,127],[17,124],[18.5,116],[20,104],[22,88],[24,74]],
    solar:{peak:0,start:5,end:21,cloud:0},wind:{mean:0,var:0},faults:2.5,nb:{kn:{base:60,dip:22},fm:{base:56,dip:20}},
    causes:['Cable joint failure in hot ground','Overheated cable termination','Insulator flashover','Digger strike on the underground cable'],
    build(r){return{events:[],cutout:null,risk:[{start:720,end:1020,mult:2.5,label:'Extreme heat'}]};}},
  jan:{color:'var(--c-cold)',diff:3,title:'Cold Thursday',when:'Thursday 14 January',focus:'Peak demand',soc0:45,nbShape:'demand',
    blurb:'A cold, still evening peak pulls hard on the transformers and the neighbouring networks. T1 is out for maintenance in the morning, when icy lines are most likely to fault.',
    demand:COLD_EVE,
    solar:{peak:35,start:7.8,end:16.2,cloud:.2},wind:{mean:22,var:12},faults:2,
    causes:['Ice build-up on the overhead line','Conductor clash in icy wind','Cable joint failure','Insulator flashover'],
    build(r){return{events:[{tx:0,start:570,end:750,planned:true,cause:'Planned maintenance'}],cutout:null,risk:[{start:480,end:600,mult:3,label:'Ice and snow'}]};}},
  ev:{color:'var(--c-batt)',diff:3,title:'EV evening',when:'Monday 7 December',focus:'Late surge · look-ahead reads low',start:600,end:1320,soc0:45,nbShape:'demand',
    blurb:'A cold Monday and the first hard frost since half of Blackout Canyon bought an electric car. Until 17:00 it looks like an ordinary cold evening. Then everyone gets home and plugs in at once, and the surge comes later and bigger than the look-ahead shows: it only knows about the chargers it has seen before. T3 is back from maintenance at 17:15. Get it in service, and get load onto the neighbours, before the surge rather than during it.',
    demand:COLD_EVE,surge:{start:17,peak:18.75,end:21.75,mw:24,seen:.35},
    solar:{peak:35,start:7.8,end:16.2,cloud:.2},wind:{mean:22,var:12},faults:2,
    causes:['Ice build-up on the overhead line','Overheated cable joint under EV load','Cable joint failure','Insulator flashover'],
    tips:{risk:'On this shift the look-ahead under-reads the EV surge. Treat its 18:00–20:00 forecast as a floor: get T3 back, move substations onto the neighbours and arm flex before 17:00, not when the alarms start.',
      sub:'Under the EV surge every tie and interconnector is near its limit. Restore through the route with the most headroom, and check the neighbours\' spare capacity before closing.'},
    build(r){return{events:[{tx:2,start:840,end:1035,planned:true,cause:'Planned maintenance'}],cutout:null,risk:[{start:1020,end:1200,mult:2,label:'Hard frost'}]};}},
  snow:{color:'var(--c-cold)',diff:3,title:'Snow day',when:'Friday 4 December',focus:'Generation, switching and 11 kV links',soc0:40,nbShape:'demand',links:true,vfi:[1],
    blurb:'Heavy snow and the biggest peak of the winter. The Ohm No feeder is out for planned work over lunch. New 11 kV links join neighbouring substations: open a feeder breaker and close its link to move that feeder next door. Use them with generation, the battery and Volt Face to ride the evening peak.',
    demand:[[0,90],[4,80],[6,86],[7.5,116],[9,128],[11,122],[13,120],[15,126],[16.5,148],[17.5,164],[18.5,160],[20,144],[21.5,124],[23,104],[24,94]],
    solar:{peak:25,start:8,end:15.8,cloud:.3},wind:{mean:30,var:14},faults:2.5,
    causes:['Snow loading on the overhead line','Conductor clash in heavy snow','Cable joint failure','Snow-laden branch on the overhead line'],
    build(r){return{events:[{fd:'rv',start:600,end:840,planned:true,cause:'Planned maintenance'}],cutout:null,risk:[{start:900,end:1140,mult:3,label:'Heavy snow'}]};}},
  // Christmas Day: low demand and one crew. The River Ohm rises towards the 11 kV switchgear in the basement at Ohm No:
  // if the switchboard is still live when the water reaches it, it flashes over and trips.
  xmas:{color:'var(--c-cold)',diff:2,title:'Christmas Day',when:'Friday 25 December',focus:'One crew · flood warning',sky:.6,soc0:0,nbShape:'demand',noGen:true,links:true,crews:1,faults:2,
    blurb:'Low demand, one crew on call and turkeys in every oven by 11:00. After two days of rain the River Ohm is rising towards the 11 kV switchgear in the basement at Ohm No. If the water reaches it while it is still live, it trips. Move Ohm No\'s customers onto other supplies and make the switchboard dead before the water gets there, with only one crew to do the manual switching.',
    demand:[[0,64],[4,56],[6,58],[8,66],[9.5,84],[11,100],[12.25,106],[13.5,96],[15,86],[16.5,94],[17.5,98],[19,94],[21,86],[23,74],[24,66]],
    solar:{peak:0,start:8,end:16,cloud:0},wind:{mean:0,var:0},nb:{kn:{base:70,dip:16},fm:{base:68,dip:14}},
    causes:['Tree contact on the overhead line','Waterlogged cable joint failure','Insulator flashover in heavy rain','Cable joint failure'],
    tips:{risk:'Demand is low on Christmas Day, so the network is rarely at risk. Spend the slack moving Ohm No before the flood, not after.',
      lvfind:'With one crew, every trip counts. Use the callers\' reports to tell which half is faulted, and send the crew straight to the mid-point switch.'},
    build(r){const at=765+Math.round(r()*50);return{events:[],cutout:null,risk:[{start:480,end:1200,mult:1.5,label:'Heavy rain'}],
      flood:{p:'rv',warn:570,at,end:at+210+Math.round(r()*40)}};}},
  morning:{color:'var(--c-batt)',diff:2,title:'The morning after',when:'Thursday 4 February',focus:'Restore normal running',soc0:0,nbShape:'demand',noGen:true,links:true,faults:2,
    nb:{kn:{base:70,dip:34},fm:{base:68,dip:34}},
    blurb:'The night shift had a rough time and has left the network in a mess: Hertz House on Ampy Place, Joule Street on Watts This, two feeders on Volt Face, a mobile generator still running and the busbar split. Every repair is finished. Put it all back to normal before the evening peak, when the neighbours run out of room, without a switching incident.',
    demand:[[0,86],[4,76],[6,82],[7.5,112],[9,122],[11,116],[13,114],[15,120],[16.5,142],[17.5,158],[18.5,154],[20,138],[21.5,118],[23,98],[24,90]],
    solar:{peak:0,start:7.8,end:16.6,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover','Tree contact on the overhead line','Digger strike on the underground cable'],
    tips:{risk:'Abnormal running eats the neighbours\' spare capacity, and it shrinks at teatime. Put substations back on Blackout Canyon in the morning, while there is room to do it calmly.'},
    // what the night shift left behind
    init(S){S.tie.hw.closed=true;S.fd.hw.brk=false;S.tie.js.closed=true;S.fd.js.brk=false;S.fd.js.inc=false;
      S.lf.ml[2]=false;S.nop.ml[2]=true;S.lf.rv[1]=false;S.nop.rv[1]=true;S.mid.ml[0]=false;Object.assign(S.mgu[2],{site:'ml0',conn:true,lv:false});S.bs['23'].closed=false;},
    build(r){return{events:[],cutout:null,risk:[{start:1020,end:1200,mult:1.5,label:'Sleet'}]};}},
  gsp:{color:'var(--alarm)',diff:3,title:'Grid emergency',when:'Wednesday 13 January',focus:'Cut demand at the GSP',soc0:0,nbShape:'demand',noGen:true,
    gsp:{warn:900,start:930,deadline:955,end:1110,limit:100},
    blurb:'At 15:30 Steve Towers loses a supergrid transformer. National Grid will instruct you to hold Blackout Canyon and Ampy Place to 100 MW at the grid supply point until 18:30. Ampy Place is on the same grid supply, so moving load there does not help.',
    demand:[[0,84],[4,74],[6,80],[7.5,110],[9,120],[11,114],[13,112],[15,118],[16.5,140],[17.5,154],[18.5,150],[20,134],[21.5,116],[23,96],[24,88]],
    solar:{peak:0,start:7.8,end:16.2,cloud:0},wind:{mean:0,var:0},faults:1.5,nb:{kn:{base:70,dip:24},fm:{base:72,dip:22}},
    causes:['Cable joint failure','Insulator flashover','Conductor clash in icy wind','Digger strike on the underground cable'],
    build(r){return{events:[],cutout:null,risk:[{start:1080,end:1200,mult:2,label:'Freezing fog'}]};}},
  mesh:{color:'var(--c-kn)',diff:3,title:'Interconnected',when:'Friday 22 January',focus:'Switching · 5 substations',soc0:0,nbShape:'demand',noGen:true,mesh:true,
    blurb:'Kilowatt Close joins the network, normally fed through Shocking Place, with a backup route from Ohm No. The Shocking Place feeder is out for planned work all morning, and the evening peak is the biggest yet. No generation, just switching.',
    demand:[[0,92],[4,82],[6,88],[7.5,120],[9,132],[11,126],[13,122],[15,128],[16.5,152],[17.5,174],[18.5,170],[20,152],[21.5,128],[23,106],[24,96]],
    solar:{peak:0,start:7.8,end:16.2,cloud:0},wind:{mean:0,var:0},faults:3,nb:{kn:{base:76,dip:28},fm:{base:74,dip:26}},
    shares:{hw:.24,ml:.17,rv:.20,js:.20,kc:.19},
    causes:['Cable joint failure','Insulator flashover','Digger strike on the underground cable','Tree contact on the overhead line'],
    build(r){return{events:[{fd:'ml',start:540,end:720,planned:true,cause:'Planned maintenance'}],cutout:null,risk:[{start:960,end:1140,mult:2,label:'Heavy snow'}]};}},
  comms:{color:'var(--c-lk)',diff:3,title:'Comms down',when:'Wednesday 10 March',focus:'Working blind',soc0:0,nbShape:'demand',noGen:true,faults:3,comms:true,
    nb:{kn:{base:72,dip:26},fm:{base:70,dip:24}},
    blurb:'Roadworks and a failing comms cabinet mean two substations lose contact with the control room during the day. While an RTU is down you can\'t see that substation or switch it from here: its trips aren\'t reported, polling gets no reply, and every breaker there needs a crew on site. Customer calls are your eyes. Send crews early and keep them where you can\'t see.',
    demand:[[0,84],[4,74],[6,80],[7.5,110],[9,120],[11,114],[13,112],[15,118],[16.5,138],[17.5,152],[18.5,148],[20,132],[21.5,114],[23,96],[24,88]],
    solar:{peak:0,start:7,end:17.6,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Tree contact on the overhead line','Insulator flashover','Conductor clash in gusty wind'],
    tips:{lvcall:'Without comms, customer calls are the first sign of a trip. When calls come in from a substation you can\'t see, send a crew there straight away: once on site they report everything by radio.'},
    build(r){const a=570+Math.round(r()*30),b=900+Math.round(r()*40),f1=a+30+Math.round(r()*60),f2=b+30+Math.round(r()*70);
      return{events:[],cutout:null,risk:[{start:840,end:1080,mult:1.5,label:'Gusty wind'}],
        comms:[{p:'ml',from:a,to:a+210+Math.round(r()*30),cause:'Fibre cut by roadworks on Station Road'},{p:'rv',from:b,to:b+200+Math.round(r()*30),cause:'Comms cabinet failure'}],
        sched:[{k:'lv:ml'+Math.floor(r()*3),m:f1,dur:70+Math.round(r()*50),sec:r()<.5?0:1,tr:false,cause:'Cable joint failure',done:false},
          {k:'lv:rv'+Math.floor(r()*3),m:f2,dur:70+Math.round(r()*50),sec:r()<.5?0:1,tr:false,cause:'Tree contact on the overhead line',done:false}]};}},
  // A busbar fault at Blackout Canyon: protection trips one random 33 kV section (its transformer, bus section breakers
  // and feeder breakers) mid-morning, and it stays out for hours, often into the evening peak. Other faults on top.
  busbar:{color:'var(--alarm)',diff:3,title:'Busbar fault',when:'Tuesday 16 February',focus:'Lose a 33 kV busbar section',soc0:0,nbShape:'demand',noGen:true,links:true,faults:3,
    nb:{kn:{base:70,dip:26},fm:{base:68,dip:24}},
    blurb:'Cold and damp, and the Blackout Canyon 33 kV switchboard is overdue its maintenance. Some time this morning busbar protection will trip one section of the busbar, taking out its transformer, its bus section breakers and any feeders on it all at once. You won\'t know which section until it goes, and the repair takes hours. Restore customers through the ties, interconnectors and 11 kV links, keep everything else inside its ratings through the evening peak, and deal with the other faults as they come.',
    demand:[[0,86],[4,76],[6,82],[7.5,112],[9,122],[11,116],[13,114],[15,120],[16.5,142],[17.5,156],[18.5,152],[20,136],[21.5,116],[23,98],[24,90]],
    solar:{peak:0,start:7.8,end:16.8,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover in damp weather','Tree contact on the overhead line','Digger strike on the underground cable'],
    tips:{risk:'With a busbar section out, the transformers you have left and the neighbours carry everything. Watch their headroom before the evening peak, and use the 11 kV links to spread the load.'},
    build(r){const sec=pick(r,['B1','B2','B3']),at=540+Math.round(r()*150),dur=330+Math.round(r()*90);
      return{events:[],cutout:null,risk:[{start:960,end:1140,mult:2,label:'Freezing fog'}],sched:[{k:'bb:'+sec,m:at,dur,cause:pick(r,BB_CAUSES),done:false}]};}},
  // Fire at Joule Street: its 33/11 kV transformer catches fire early in the shift and is out for good. The fire service
  // cordons the site until late morning (no crew can go in), and smoke takes out the RTU for a while.
  fire:{color:'var(--c-gas)',diff:3,title:'Fire at Joule Street',when:'Monday 16 November',focus:'A substation lost all shift',soc0:0,nbShape:'demand',noGen:true,links:true,faults:1.5,fire:{p:'js',out:640},
    nb:{kn:{base:70,dip:24},fm:{base:64,dip:26}},
    blurb:'At 08:25 the Joule Street 33/11 kV transformer catches fire. It won\'t be back today. The fire service closes the site until about 11:30, so no crew can go in, and smoke in the control building takes the RTU out mid-morning. Open Joule Street\'s feeder breakers from here while you still can, then get its customers back through the Volt Face backfeeds and the Ohm No link, and keep it all inside its ratings through the evening peak.',
    demand:[[0,84],[4,74],[6,80],[7.5,110],[9,120],[11,114],[13,112],[15,118],[16.5,140],[17.5,154],[18.5,150],[20,134],[21.5,116],[23,96],[24,88]],
    solar:{peak:0,start:7.6,end:16.4,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover','Tree contact on the overhead line','Cable joint failure under the extra load'],
    tips:{sub:'Joule Street has no transformer today. Its High Street feeder comes back through the 11 kV link from Ohm No, and Joule Park and Watt Way through their Volt Face backfeeds.',
      risk:'Everything Joule Street carries is on backfeeds and the Ohm No link today. Check their headroom before the evening peak, not during it.'},
    build(r){const at=505+Math.round(r()*10),rtu=575+Math.round(r()*20);
      return{events:[],cutout:null,risk:[{start:960,end:1140,mult:1.5,label:'Cold evening'}],cordon:{p:'js',from:at+15,until:690},
        sched:[{k:'pt:js',m:at,dur:4000,cause:'Transformer fire',done:false,fire:true}],
        comms:[{p:'js',from:rtu,to:rtu+200+Math.round(r()*30),cause:'Smoke damage in the Joule Street control building'}],
        notes:[{m:at+3,lvl:'alarm',text:'Joule Street: the fire service is on its way. Staff on site report flames from the transformer and have left the building.'},
          {m:at+15,lvl:'warn',text:'The fire service has put a cordon round Joule Street substation until about 11:30. No one can go on site, so nothing there can be operated by hand: breakers only from here, while the RTU is working.'},
          {m:640,lvl:'info',text:'Joule Street: the fire is out. The fire service is damping down and will hand the site back at about 11:30.'},
          {m:690,lvl:'ok',text:'The fire service has handed Joule Street back and the cordon is lifted: crews can go on site again. The transformer is a write-off and its replacement will take weeks.'}]};}},
  // Match night: an evening cup replay at Joule Park stadium (on the Joule Park feeder at Joule Street). Its load climbs from
  // 17:00, the stadium is a priority customer while it's open, and half-time and full time bring a TV pickup everywhere.
  match:{color:'var(--c-kn)',diff:2,title:'Match night',when:'Tuesday 9 February',focus:'A stadium to keep on',start:720,end:1380,soc0:0,nbShape:'demand',noGen:true,links:true,faults:2,
    nb:{kn:{base:70,dip:26},fm:{base:66,dip:26}},
    prio:{js1:{kind:'event',name:'Joule Park stadium',sec:1,from:1020,to:1335}},
    boost(h){const ramp=(a,b)=>clamp((h-a)/(b-a),0,1);let k=0;
      if(h>=17&&h<22.3)k=.55*ramp(17,18.5)+.2*ramp(18.5,19.5)-.75*ramp(21.6,22.3);
      if(h>=20.5&&h<20.78)k+=.35;return{js1:1+Math.max(0,k)};},
    pickup:[{from:20.5,to:20.75,k:.06},{from:21.6,to:21.8,k:.05}],
    blurb:'Cup replay night at Joule Park. The stadium is on the far half of the Joule Park feeder at Joule Street. From 17:00 its floodlights, catering and turnstiles pull more and more, and from then until the crowd has gone it\'s a priority customer: every minute it\'s off costs points. Kick-off is 19:45. At half-time and the final whistle the whole canyon puts the kettle on at once. Get the stadium a backup supply ready before the crowd arrives.',
    demand:COLD_EVE,
    solar:{peak:0,start:7.8,end:16.8,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover','Overheated cable termination','Tree contact on the overhead line'],
    tips:{risk:'The stadium adds load at Joule Street from 17:00, and the half-time pickup hits every substation at once. Leave headroom on Watts This and the Joule Street feeder before 19:45.',
      sub:'If Joule Street goes, the stadium can come back through the Volt Face backfeed on the Joule Park feeder or a mobile generator at its far end.'},
    build(r){const f=1150+Math.round(r()*15);
      return{events:[],cutout:null,risk:[{start:1140,end:1300,mult:1.5,label:'Frost'}],
        sched:[{k:'lv:js1',m:f,dur:90+Math.round(r()*40),sec:0,tr:false,cause:'Overheated cable termination under the stadium load',done:false}],
        notes:[{m:1020,lvl:'info',text:'Joule Park stadium has switched its floodlights on and opened the catering. Its load climbs from now until kick-off, and it\'s a priority customer until the crowd has gone.'},
          {m:1110,lvl:'info',text:'The turnstiles are open at Joule Park: 20,000 people expected for a 19:45 kick-off.'},
          {m:1185,lvl:'info',text:'Kick-off at Joule Park.'},
          {m:1230,lvl:'warn',text:'Half-time: the TV pickup. Kettles go on all over Blackout Canyon for the next quarter of an hour.'},
          {m:1296,lvl:'warn',text:'Full time at Joule Park. Another TV pickup, and the stadium winds down over the next 40 minutes.'}]};}},
  // Roadworks day: a contractor digging up Station Road for new gas mains keeps hitting cables, and the diversions slow
  // every crew down.
  roads:{color:'var(--warn)',diff:2,title:'Roadworks day',when:'Wednesday 21 April',focus:'Dig-ins · slow crews',soc0:0,nbShape:'demand',noGen:true,links:true,faults:1.5,traffic:1.5,
    nb:{kn:{base:70,dip:24},fm:{base:68,dip:24}},
    blurb:'A contractor is digging up Station Road for new gas mains, and their digger keeps finding our cables: the Marsh Road feeder at Shocking Place, the High Street feeder at Joule Street, and later something much bigger. Every dig-in is a permanent cable fault. Diversions round the roadworks make every crew trip take half as long again, so send crews early.',
    demand:[[0,82],[4,72],[6,78],[7.5,106],[9,116],[11,110],[13,108],[15,114],[16.5,134],[17.5,148],[18.5,144],[20,128],[21.5,110],[23,94],[24,86]],
    solar:{peak:0,start:6.4,end:19.8,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover','Tree contact on the overhead line','Bird strike on the overhead line'],
    tips:{lvfind:'A dig-in is an underground cable fault, so there\'s no auto-reclose. The roadworks are at the far end of Marsh Road and the near end of High Street: let that guide which half you test first.',
      sub:'With Shocking Place\'s 33 kV cable damaged, the Marsh Road feeder can still come back through the 11 kV link from Hertz House.'},
    build(r){const a=555+Math.round(r()*20),b=695+Math.round(r()*20),c=850+Math.round(r()*20),d=965+Math.round(r()*20),dig='Digger strike on the underground cable (Station Road roadworks)';
      return{events:[],cutout:null,risk:[{start:1020,end:1140,mult:1.5,label:'Rush hour'}],roads:{ml0:1,js0:0,fd:'ml'},
        sched:[{k:'lv:ml0',m:a,dur:130+Math.round(r()*30),sec:1,tr:false,cause:dig,done:false},
          {k:'lv:js0',m:b,dur:120+Math.round(r()*30),sec:0,tr:false,cause:dig,done:false},
          {k:'lv:ml0',m:c,dur:120+Math.round(r()*30),sec:1,tr:false,cause:dig,done:false},
          {k:'fd:ml',m:d,dur:230+Math.round(r()*30),cause:'Digger strike on the 33 kV cable under Station Road',done:false}],
        notes:[{m:480,lvl:'info',text:'Station Road is closed for the gas main works, with diversions all round Shocking Place and Joule Street. Crew journeys take about half as long again today.'},
          {m:d+4,lvl:'alarm',text:'The Station Road contractor has gone through the 33 kV cable to Shocking Place. Nobody is hurt, but the cable needs a joint bay dug and that takes hours.'}]};}},
  // Thunderstorm: a hot, still summer day, then three bands of storms cross the canyon from 16:00. Most lightning trips
  // clear on auto-reclose; one in each band doesn't. Cloud kills the solar farm's output just as demand peaks.
  thunder:{color:'var(--c-storm)',diff:3,title:'Thunderstorm',when:'Thursday 23 July',focus:'Lightning · fast faults',soc0:40,nbShape:'demand',faults:1.5,
    nb:{kn:{base:62,dip:20},fm:{base:58,dip:20}},
    wxAt:[[0,'heat'],[930,'storm'],[1170,'rain']],ohCauses:['Insulator flashover','Bird strike on the overhead line','Tree contact on the overhead line','Conductor sag in the heat'],
    dark:[{from:15.4,to:19.4,k:.9}],
    blurb:'A hot, still July day: the solar farm flat out and air conditioning pushing demand up all afternoon. From 16:00 three bands of thunderstorms cross Blackout Canyon, about an hour apart. Each brings a burst of lightning trips in a few minutes: most clear on auto-reclose, one in each band doesn\'t, and one may take out an RTU. The storm clouds kill the solar output just as the evening peak arrives.',
    demand:[[0,72],[4,64],[6,68],[8,86],[10,102],[12,112],[14,120],[15.5,124],[17,126],[18.5,120],[20,108],[22,92],[24,76]],
    solar:{peak:95,start:5,end:21,cloud:.05},wind:{mean:14,var:10},
    causes:['Insulator flashover','Cable joint failure in hot ground','Overheated cable termination','Tree contact on the overhead line'],
    tips:{risk:'When the storm clouds arrive, Shocking Place loses its solar output in minutes. Arm the battery, the CHP and demand response before 16:00.',
      lvfind:'After a burst, look at which breakers locked out rather than which auto-reclosed: those are the permanent faults.'},
    build(r){const L='Lightning strike on the overhead line',oh=[];['hw','ml','rv','js'].forEach(p=>LF_OH[p].forEach((v,i)=>{if(v)oh.push(p+i);}));
      const sched=[],bands=[960+Math.round(r()*10),1030+Math.round(r()*15),1100+Math.round(r()*15)];
      bands.forEach((b,n)=>{const pool=oh.slice();const take=()=>pool.splice(Math.floor(r()*pool.length),1)[0];
        for(let j=0;j<3;j++)sched.push({k:'lv:'+take(),m:b+Math.round(r()*9),dur:0,sec:r()<.5?0:1,tr:true,cause:L,done:false});
        sched.push({k:'lv:'+take(),m:b+2+Math.round(r()*8),dur:80+Math.round(r()*40),sec:r()<.5?0:1,tr:false,cause:L,done:false});
        sched.push({k:'ar:'+pick(r,['hw','ml','rv','js']),m:b+Math.round(r()*10),dur:0,cause:L,done:false});
        if(n===1)sched.push({k:'fd:'+pick(r,['hw','rv']),m:b+6+Math.round(r()*6),dur:100+Math.round(r()*40),cause:'Lightning strike on the 33 kV overhead line',done:false});});
      const rp=pick(r,['ml','rv','hw']);
      return{events:[],cutout:null,risk:bands.map(b=>({start:b-5,end:b+30,mult:3,label:'Thunderstorms'})),sched,
        comms:[{p:rp,from:bands[1]+4,to:bands[1]+80,cause:'Lightning damage to the RTU'}],
        notes:[{m:900,lvl:'warn',text:'Met Office amber warning: thunderstorms reaching Blackout Canyon from about 16:00, in three bands about an hour apart. Expect a burst of lightning trips with each.'}]
          .concat(bands.map((b,n)=>({m:b-6,lvl:'warn',text:`The ${['first','second','third'][n]} band of thunderstorms is about to reach Blackout Canyon.`})))};}},
  endure:{color:'var(--c-storm)',diff:3,title:'Storm endurance',when:'Tuesday 3 November',focus:'18-hour storm shift',start:360,end:1440,soc0:30,nbShape:'demand',links:true,
    blurb:'The storm stalls over Blackout Canyon and you have the whole of it: 06:00 to midnight. Three bands of severe gale, strong wind in between, the wind farm cutting out and no planned work to hide behind. The 11 kV links and Volt Face are there when the ties run out. Pace yourself.',
    demand:[[0,74],[4,66],[6,72],[7.5,100],[9,114],[12,104],[15,108],[16.5,128],[17.5,146],[18.5,144],[20,128],[22,100],[24,78]],
    solar:{peak:60,start:7,end:16.6,cloud:.45},wind:{mean:50,var:14},faults:7,
    causes:['Wind-borne debris on the overhead line','Tree contact on the overhead line','Conductor clash in high wind','Lightning strike on the overhead line','Fallen tree on the overhead line'],
    build(r){const a=420+Math.round(r()*60),b=780+Math.round(r()*90),c=1140+Math.round(r()*60),s=900+Math.round(r()*120);
      return{events:[],cutout:{start:s,end:s+90},risk:[{start:360,end:1440,mult:1.5,label:'Strong wind'},{start:a,end:a+180,mult:3,label:'Severe gale'},{start:b,end:b+180,mult:3,label:'Severe gale'},{start:c,end:c+180,mult:3,label:'Severe gale'}]};}},
  black:{color:'var(--alarm)',diff:3,title:'Black start',when:'Sunday 7 February',focus:'Restore from nothing',start:360,end:1080,soc0:0,nbShape:'demand',noGen:true,faults:1,clp:true,clpPre:20,ensK:.2,black:[375,410,465],
    nb:{kn:{base:50,dip:18},fm:{base:66,dip:22}},
    blurb:'At 05:50 busbar protection at Steve Towers tripped the 132 kV section feeding all three Blackout Canyon transformers, and everything went dark. National Grid will give the transformers back one at a time. When customers have been off a while, cold load pickup makes every feeder draw much more than normal as it comes back. Restore in stages so the transformers you have can carry it.',
    demand:[[0,82],[4,72],[6,76],[7.5,92],[9,108],[11,116],[13,112],[15,108],[16.5,128],[17.5,142],[18.5,138],[20,124],[21.5,108],[23,92],[24,84]],
    solar:{peak:0,start:7.8,end:16.6,cloud:0},wind:{mean:0,var:0},
    causes:['Cable joint failure','Insulator flashover','Tree contact on the overhead line','Cable joint failure after re-energising'],
    tips:{risk:'Cold load pickup is biggest just after a feeder comes back and settles over about an hour. Bring substations back one at a time, and use Watts This and Volt Face while the transformers are still out.',
      lost:'Restore in stages: one substation at a time, letting cold load settle before the next.'},
    init(S){S.sc.black.forEach((u,i)=>{S.tx[i].out={kind:'black',until:u,ready:false,label:'Steve Towers busbar fault'};});PIDS.forEach(p=>{if(S.fd[p])S.fd[p].brk=false;});},
    build(r){return{events:[],cutout:null,risk:[{start:360,end:600,mult:1.5,label:'Freezing fog'}]};}}
};

const SCENARIOS_FC={
  may:{color:'var(--c-solar)',diff:1,title:'Sunny Sunday',when:'Sunday 17 May',focus:'Reverse power flow',soc0:20,nbShape:'solar',
    blurb:'Low demand and strong sun push power back up into the grid. T2 is out for maintenance through the middle of the day, and thunderstorms may build in the afternoon.',
    demand:[[0,50],[4,45],[6,47],[8,58],[10,68],[12,74],[14,73],[16,76],[18,92],[19.5,104],[21,98],[22.5,78],[24,56]],
    solar:{peak:165,start:5.5,end:20.5,cloud:.07},wind:{mean:32,var:12},faults:1.5,
    causes:['Lightning strike on the overhead line','Tree contact on the overhead line','Bird strike on the overhead line','Insulator flashover'],
    build(r){const s=780+Math.round(r()*180);return{events:[{tx:1,start:600,end:900,planned:true,cause:'Planned maintenance'}],cutout:null,
      risk:[{start:s,end:s+180,mult:4,label:'Thunderstorm risk'}]};}},
  storm:{color:'var(--c-storm)',diff:2,title:'Storm day',when:'Monday 2 November',focus:'Faults and swings',soc0:30,nbShape:'demand',
    blurb:'Two bands of gale-force wind make line faults far more likely, and gusty wind output can shut down without warning. Both directions matter.',
    demand:[[0,72],[4,64],[6,70],[7.5,98],[9,112],[12,102],[15,106],[16.5,124],[17.5,142],[18.5,140],[20,124],[22,96],[24,74]],
    solar:{peak:90,start:6.9,end:17.1,cloud:.35},wind:{mean:48,var:14},faults:3,
    causes:['Wind-borne debris on the overhead line','Tree contact on the overhead line','Conductor clash in high wind','Lightning strike on the overhead line'],
    build(r){const a=420+Math.round(r()*180),b=900+Math.round(r()*120),s=1005+Math.round(r()*105);
      return{events:[],cutout:{start:s,end:s+75},risk:[{start:a,end:a+180,mult:3,label:'Severe gale'},{start:b,end:b+180,mult:3,label:'Severe gale'}]};}},
  jan:{color:'var(--c-cold)',diff:3,title:'Cold Thursday',when:'Thursday 14 January',focus:'Peak demand',soc0:45,nbShape:'demand',
    blurb:'A cold, still evening peak pulls hard on the transformers. T1 is out for maintenance in the morning, when icy lines are most likely to fault. Watch the battery charge.',
    demand:COLD_EVE,
    solar:{peak:35,start:7.8,end:16.2,cloud:.2},wind:{mean:22,var:12},faults:1.5,
    causes:['Ice build-up on the overhead line','Conductor clash in icy wind','Cable joint failure','Insulator flashover'],
    build(r){return{events:[{tx:0,start:570,end:750,planned:true,cause:'Planned maintenance'}],cutout:null,risk:[{start:360,end:540,mult:3,label:'Ice and snow'}]};}}};
if(SCENARIOS.jan)SCENARIOS.tut={...SCENARIOS.jan,hidden:true,title:'Tutorial · Cold Thursday',focus:'Learn the control room',faults:0,
  blurb:'Cold Thursday, 15:30: the evening peak is building. Learn generation, flexibility and switching on the real network.',build(r){return{events:[],cutout:null,risk:[]};}};
if(GAME==='fc'){Object.keys(SCENARIOS).forEach(k=>delete SCENARIOS[k]);Object.assign(SCENARIOS,SCENARIOS_FC);}
/* Your Gatekeeper network: Gatekeeper (/gatekeeper/, same site) leaves the network the player built in localStorage 'gk-export'.
   It becomes a control room shift, so there's switching, faults and crews as well as generation and flexibility (until
   Nov 2026 it was a generation shift, which has no switching): Cold Thursday with demand scaled by how loaded the grid supply point is compared with the
   network they inherited (kD), or Sunny Sunday if export is the bigger problem (E, export as a share of its limit). The
   flexible customers they connected are the flexibility they can call (sc.svc). Not on the scoreboard (noBoard). */
const gkExport=()=>{try{const x=JSON.parse(localStorage.getItem('gk-export')||'null');return x&&x.v===1&&x.kD>0&&x.dsr&&x.batt&&x.solar?x:null;}catch(e){return null;}};
function gkScenario(){const X=gkExport();if(GAME!=='cr'||!X||!SCENARIOS.jan||!SCENARIOS_FC.may)return;
  // the control room's Cold Thursday; a sunny day takes Sunny Sunday's weather, demand and faults onto it
  const M=SCENARIOS_FC.may,sunny=(+X.E||0)>=.55,
    T=sunny?{...SCENARIOS.jan,color:M.color,when:M.when,soc0:M.soc0,nbShape:M.nbShape,blurb:M.blurb,demand:M.demand,solar:M.solar,wind:M.wind,faults:M.faults,causes:M.causes,build:M.build}:SCENARIOS.jan,kD=clamp(X.kD,.75,1.35),nm=g=>g.names&&g.names.length?g.names[0]+(g.n>1?` and ${g.n-1} more`:''):null;
  const dsr=Math.round(clamp((+X.dsr.mw||0)+(+X.flexBuy||0),0,40)),batt=Math.round(clamp(+X.batt.mw||0,0,40)),sol=+X.solar.mw||0;
  const can=[dsr?`${dsr} MW of demand turn-down (${nm(X.dsr)||'flexibility services'})`:'',batt?`${batt} MW of battery (${nm(X.batt)})`:'',sol?`${Math.round(sol)} MW of curtailable solar (${nm(X.solar)})`:''].filter(Boolean);
  // the network as built (exports from Gatekeeper since Nov 2026): demand grows as it did there, the grid supply point and
  // each substation are rated from what was built, Kilowatt Close joins if it was built, and new switchgear makes switches remote
  const N=X.net&&X.net.v===2?X.net:null,P=N?N.prims||{}:{},nmP={hw:'Hertz House',ml:'Shocking Place',rv:'Ohm No',js:'Joule Street',kc:'Kilowatt Close'};
  const gR=N?clamp(N.gspF/(N.gspF0||150),1,1.6):1,dS=N?clamp(+N.dGrow||1,.8,1.6):kD,load=N?dS/gR:kD;
  let net=null;
  if(N){const ids=Object.keys(P).filter(p=>nmP[p]),tot=ids.reduce((t,p)=>t+(+P[p].peak||0),0);
    const shares=tot>0?Object.fromEntries(ids.map(p=>[p,Math.round(P[p].peak/tot*1000)/1000])):null;
    const prRate=Object.fromEntries(ids.filter(p=>p!=='kc'&&P[p].F0>0).map(p=>[p,clamp(P[p].F/P[p].F0,1,1.8)]));
    const remote=ids.filter(p=>(P[p].fl||0)>0||P[p].FL>P[p].FL0);
    const up=ids.filter(p=>(P[p].tx||0)>0||P[p].F>P[p].F0);
    net={txR:Math.round(60*gR),prRate,remote,mesh:!!(N.kc&&P.kc&&shares&&shares.kc),shares:shares&&(N.kc&&shares.kc?shares:Object.fromEntries(Object.entries(shares).filter(([p])=>p!=='kc'))),
      note:[gR>1?`a fourth supergrid transformer, so T1–T3 carry ${Math.round(60*gR)} MVA each`:'',up.length?`uprated transformers at ${up.map(p=>nmP[p]).join(', ')}`:'',N.kc?'the new Kilowatt Close primary, fed through Shocking Place with a backup from Ohm No':'',remote.length?`new switchgear at ${remote.map(p=>nmP[p]).join(', ')}, so every switch there is remote controlled`:''].filter(Boolean)};}
  SCENARIOS.gk={...T,...(net?{txR:net.txR,prRate:net.prRate,remote:net.remote,mesh:net.mesh,shares:net.shares||T.shares}:{}),hidden:true,noBoard:true,gk:X,diff:load>1.15?3:load>.95?2:1,title:'Your network',when:`Year ${X.year} of Gatekeeper · ${T.when.split(' ')[0]}`,
    focus:sunny?'Your network on a sunny day':'Your network at winter peak',
    demand:T.demand.map(([h,v])=>[h,Math.round(v*(sunny?Math.min(N?dS:kD,1.1):N?dS:kD)*10)/10]),
    solar:sunny?{...T.solar,peak:Math.round(clamp(76+(+X.E)*120,90,220))}:T.solar,
    svc:{dsr:{cap:dsr,name:nm(X.dsr)},bchg:{cap:batt,name:nm(X.batt)},bdis:{cap:batt,name:nm(X.batt)},solar:{allow:Math.round(20+sol*4),name:nm(X.solar)}},  // no name: the usual one
    blurb:`The network you built in Gatekeeper, after ${X.year} year${X.year===1?'':'s'}. ${sunny?`On sunny days export reaches ${Math.round(X.E*100)}% of the limit.`:N?`Peak demand is ${Math.round(dS*100)}% of what you inherited.`:`Peak demand on the grid supply point is ${Math.round(X.kD*100)}% of what you inherited${X.sgt?', even with the supergrid transformer you built':''}.`} ${net?(net.note.length?`You built ${net.note.join('; ')}. `:'You built no reinforcement, so this is the network you inherited, only busier. '):''}The flexibility you can call is what you connected: ${can.length?can.join(', '):'none, so it\'s down to switching and the Ohm No CHP'}. ${T.blurb}`};}
gkScenario();
// Handover notes: a short note from the engineer going off shift, shown before each career shift starts
const HANDOVER=GAME==='cr'?{
  quiet:{from:'Pat, night shift',text:'Quiet night, nothing tripped. Everything is in its normal running arrangement and all three crews are back at the depot. Kings Hill Hospital is on the far half of the Kings Hill feeder, so if that one locks out, get the far half back first.'},
  grid:{from:'Pat, night shift',text:'No flexibility contracts today, so it\'s switching or nothing. T3 comes out for maintenance at 13:00 and freezing fog is forecast from 17:00. Decide where each substation goes before T3 comes out, not after.'},
  storm:{from:'Pat, night shift',text:'The wind is picking up, with one band of severe gale due in the morning and another in the afternoon. Spinney Windy Things will cut out if the gusts get too strong. Send a crew to stand by at a tie before each band arrives.'},
  heat:{from:'Jo, night shift',text:'It never cooled down overnight. The cables are still warm and every rating is down 15%. The heat peaks between 12:00 and 17:00, which is when the cable joints go, and Ampy Place and Watts This have less spare than usual.'},
  jan:{from:'Jo, night shift',text:'Icy night, and the lines are still carrying ice. T1 comes out for maintenance at 09:30, right after the worst of it, and is back at 12:30. Don\'t let the evening peak catch you with the battery flat.'},
  ev:{from:'Sam, early shift',text:'Feels like a normal cold Monday, but there are far more electric cars about than last winter. T3 comes out at 14:00 and isn\'t back until 17:15. Last Monday the look-ahead said 18:00 would be fine, and it wasn\'t. Don\'t trust it after 17:00.'},
  snow:{from:'Jo, night shift',text:'Snow all night, and heavier snow is forecast from 15:00. The Ohm No feeder comes out at 10:00 for four hours of planned work, so move Ohm No before field staff open it. The new 11 kV links are commissioned and ready to use.'},
  xmas:{from:'Pat, night shift',text:'Merry Christmas. Quiet night and demand will stay low, but there\'s only one crew on call today, so think before you send them anywhere. The River Ohm has been rising since midnight. The 11 kV switchgear at Ohm No is in the basement, so watch for a flood warning and have a plan for Ohm Street, Resistor Row and Circuit Park.'},
  gsp:{from:'Jo, night shift',text:'National Grid rang about a supergrid transformer at Steve Towers that has been gassing. Nothing official yet, but if it fails they\'ll want demand cut fast. Know how much Watts This and Volt Face can take before the afternoon.'},
  mesh:{from:'Pat, night shift',text:'Kilowatt Close is live, fed through Shocking Place with a backup route from Ohm No. The Shocking Place feeder comes out at 09:00 for planned work, so sort out both of them first thing. Close South has Priority Services Register customers: don\'t leave them off.'},
  comms:{from:'Sam, night shift',text:'Heads up: the roadworks on Station Road are right on top of the fibre to Shocking Place, and the comms contractor says the cabinet at Ohm No is on its last legs. If we lose an RTU, we can\'t see that substation or switch anything there from here. Trips won\'t alarm and polling won\'t get an answer. Every breaker there will need a crew, and the customers ringing in will be the first you hear of trouble. Keep a crew close to anywhere you can\'t see.'},
  morning:{from:'Sam, night shift',text:'Sorry, rough night. Here\'s what I\'ve left you. Hertz House is on Ampy Place through its tie, with its Blackout Canyon feeder breaker open. Joule Street is on Watts This, its feeder open at both ends. Mill Lane (Shocking Place) and Resistor Row (Ohm No) are on Volt Face backfeeds. Mobile generator 1 is still running at the far end of Marsh Road with the mid-point switch open: disconnect it before you close that switch. And the T2–T3 bus section is open. Every repair is finished. Get it back to normal before teatime, when the neighbours run out of room.'},
  busbar:{from:'Jo, night shift',text:'Protection engineers found partial discharge on the Blackout Canyon 33 kV switchboard last week and the replacement panels aren\'t due until spring. If busbar protection operates it takes a whole section out at once: transformer, bus section breakers and feeders. Know your ties, interconnectors and 11 kV links before it happens.'},
  fire:{from:'Pat, night shift',text:'Quiet night. Joule Street\'s transformer has been running hot since the weekend and the oil sample came back bad on Friday, so it\'s on the list for this week. Everything else is normal and the three crews are at the depot. Watts This and Volt Face are in good shape if you need them.'},
  match:{from:'Sam, day shift',text:'Afternoon. Joule Park has the cup replay tonight, 19:45 kick-off, and the club has asked us to keep the lights on. The stadium is on the far half of the Joule Park feeder at Joule Street, with a Volt Face backfeed at its far end. Last time the half-time kettles nearly took Watts This over its limit.'},
  roads:{from:'Jo, night shift',text:'The gas main works on Station Road start today. The contractor has our cable records, but they said that last time too. Station Road is closed with diversions everywhere, so crews will be slow getting about. Marsh Road at Shocking Place and High Street at Joule Street both run under the dig.'},
  thunder:{from:'Pat, night shift',text:'Warm night and it\'s going to be a scorcher. The solar farm will be flat out by late morning. The Met Office has an amber warning for thunderstorms from about 16:00. When they come, the lightning trips come in bunches, and the solar output goes with the sunshine.'},
  black:{from:'Jo, night shift',text:'At 05:50 busbar protection at Steve Towers tripped the 132 kV section feeding all three of our transformers, so Blackout Canyon is dark. National Grid expect to give us back T1 about 06:15, T2 about 06:50 and T3 about 07:45. I\'ve opened all four 33 kV feeder breakers so nothing comes back at once. Customers have been off since ten to six, so expect cold load pickup: each feeder draws much more than normal when it comes back, and settles over about an hour. Ampy Place can spare a little, and Watts This and Volt Face are fine. Restore in stages.'},
  endure:{from:'Pat, night shift',text:'Three trips since midnight, all repaired and back to normal running, and it\'s getting worse, not better. Three crews have to cover the whole storm, so plan their trips. Use the quiet spells to put the network back to normal.'}}
:{
  may:{from:'Sam, night shift',text:'Clear skies, so the solar farm will be flat out by mid-morning while demand stays low. T2 comes out for maintenance at 10:00 and is out through the solar peak until 15:00. Thunderstorms may build in the afternoon.'},
  storm:{from:'Sam, night shift',text:'Two bands of severe gale are on the way. Spinney Windy Things may cut out in the gusts, so don\'t count on the wind farm. Watch both directions: export while it\'s blowing, import when it stops.'},
  jan:{from:'Jo, night shift',text:'Ice on the lines overnight, and more is forecast until 09:00. T1 comes out for maintenance at 09:30 and is back at 12:30. Keep the battery charged for the evening peak.'}};
function handoverSheet(){const h=HANDOVER[S.key],sc=S.sc,n=CAREER.indexOf(S.key)+1;
  let ho=$('hoOverlay');if(!ho){ho=document.createElement('div');ho.id='hoOverlay';ho.className='overlay';ho.setAttribute('role','dialog');ho.setAttribute('aria-modal','true');ho.setAttribute('aria-label','Handover');ho.innerHTML='<div class="sheet" id="hoSheet"></div>';document.body.appendChild(ho);}
  $('hoSheet').innerHTML=`${BAND}<div class="handover" style="--sc:${sc.color}">
    <p class="ho-eyebrow">Shift ${n} · ${esc(sc.title)} · ${esc(sc.when)}</p>
    <h2>Handover</h2>
    <figure class="ho-note"><blockquote>${esc(h.text)}</blockquote><figcaption>${esc(h.from)}, ${fmtT(START)}</figcaption></figure>
    <p class="fine">It's also in the event log if you need it later.</p>
    <div class="ho-go"><button type="button" class="btn" id="hoBack">Back</button><button type="button" class="btn primary big" id="hoGo">Take the handover · start at ${fmtT(START)}</button></div></div>`;
  $('overlay').hidden=true;ho.hidden=false;ho.scrollTop=0;const g=$('hoGo');if(g)g.focus();}
const hideHO=()=>{const ho=$('hoOverlay');if(ho)ho.hidden=true;};

/* ---------- Network ---------- */
const PR={
  hw:{id:'hw',name:'Hertz House',share:.30,nb:'kn',tie:45,fr:70,x1:110,x2:320,fx:215},
  ml:{id:'ml',name:'Shocking Place',share:.20,nb:'kn',tie:40,fr:170,x1:370,x2:560,fx:465},
  rv:{id:'rv',name:'Ohm No',share:.25,nb:'fm',tie:40,fr:80,x1:610,x2:830,fx:715},
  js:{id:'js',name:'Joule Street',share:.25,nb:'fm',tie:45,fr:70,x1:880,x2:1060,fx:970}};
PR.kc={id:'kc',name:'Kilowatt Close',share:.19,nb:null,fd:false,x1:500,x2:760,fx:600,y:GAME==='cr'?588:558,lx:540};
['hw','ml','rv','js'].forEach(p=>PR[p].fd=true);
let PIDS=['hw','ml','rv','js'];
const NBS={kn:{id:'kn',name:'Ampy Place',same:true,base:65,dip:25},fm:{id:'fm',name:'Watts This',same:false,base:60,dip:22},vf:{id:'vf',name:'Volt Face',same:false,base:52,dip:14}};
let VFI=[1,2];const VF_ON=GAME==='cr';
const LINKS={hm:{a:['hw',2],b:['ml',0],r:15},mr:{a:['ml',2],b:['rv',0],r:15},rj:{a:['rv',2],b:['js',0],r:15}};let LKIDS=[];
const grpOf=s=>!s||s==='off'?null:s==='fm'?'wt':'st';
const ITS={hm:{id:'hm',a:'hw',b:'ml',x:345,r:30},mr:{id:'mr',a:'ml',b:'rv',x:585,r:30},rj:{id:'rj',a:'rv',b:'js',x:855,r:30}};
ITS.mk={id:'mk',a:'ml',b:'kc',x:520,sy:GAME==='cr'?499:449,r:40,v:true,nc:true,left:true};ITS.rk={id:'rk',a:'rv',b:'kc',x:690,sy:GAME==='cr'?499:449,r:40,v:true};
let ITIDS=['hm','mr','rj'];
const pY=p=>PR[p].y||PY;
const TIESW={hw:{x:75,y:330,path:'M110 330 H40',lx:48,ly:354,anc:'start'},
  ml:{x:210,y:603,path:'M380 330 V603 H40',lx:210,ly:625,anc:'middle'},
  rv:{x:1090,y:633,path:'M830 330 V633 H1160',lx:1090,ly:655,anc:'middle'},
  js:{x:1110,y:330,path:'M1060 330 H1160',lx:1152,ly:354,anc:'end'}};
const TXX=[460,600,740],BCY=200,PY=330;
const SECS={B1:{tx:[0],x1:180,x2:521},B2:{tx:[1],x1:539,x2:661},B3:{tx:[2],x1:679,x2:1000}};
const FSEC={hw:'B1',ml:'B1',rv:'B3',js:'B3'},BSX={'12':530,'23':670},BSIDS=['12','23'];
// Busbar fault (S.bb): one 33 kV section out until repaired. bsSecs: the two sections a bus section breaker joins.
const bsSecs=k=>k==='12'?['B1','B2']:['B2','B3'],SECN33={B1:'section 1 (T1)',B2:'section 2 (T2)',B3:'section 3 (T3)'};
const bbOut=sec=>!!(S.bb&&!S.bb.ready&&(!sec||S.bb.sec===sec));
function bbLonger(d){S.bb.until+=d;SECS[S.bb.sec].tx.forEach(i=>{const t=S.tx[i];if(t.out&&t.out.kind==='bus')t.out.until=S.bb.until;});}
const isBC=n=>n[0]==='I',isSrcN=n=>n==='kn'||n==='fm'||isBC(n);
const SERVICES=[
  {id:'solar',prim:'ml',ic:'solar',tc:'var(--c-solar)',name:'Shocking Place Solar Farm',kind:'Solar farm',dir:'export',arm:0,use:60,gen:true,ramp:15,fail:.05,allow:90},
  {id:'wind',prim:'rv',ic:'wind',tc:'var(--c-wind)',name:'Spinney Windy Things',kind:'Wind farm',dir:'export',arm:0,use:85,cap:60,gen:true,ramp:10,fail:.05,allow:50},
  {id:'bchg',prim:'hw',ic:'batt',tc:'var(--c-batt)',name:'Kings Hill Battery',kind:'Battery charging',dir:'export',arm:6,use:35,cap:30,soc:true,ramp:30,fail:.03},
  {id:'bdis',prim:'hw',ic:'batt',tc:'var(--c-batt)',name:'Kings Hill Battery',kind:'Battery discharging',dir:'import',arm:6,use:90,cap:30,soc:true,ramp:30,fail:.03},
  {id:'chp',prim:'rv',ic:'gas',tc:'var(--c-gas)',name:'Ohm No CHP',kind:'Gas engine',dir:'import',arm:8,use:140,cap:25,ramp:8,fail:.10},
  {id:'dsr',prim:'hw',ic:'dsr',tc:'var(--c-dsr)',name:'Hertz House Industrial Estate',kind:'Demand response',dir:'import',arm:5,use:200,cap:15,ramp:5,fail:.12},
];
const SV=Object.fromEntries(SERVICES.map(s=>[s.id,s]));
// A scenario can change a service's capacity, name or curtailment allowance (sc.svc): the Gatekeeper network shift
// uses the flexible customers the player connected there. Everything else gets these defaults back.
const SV0=Object.fromEntries(SERVICES.map(s=>[s.id,{cap:s.cap,name:s.name,allow:s.allow}]));
function applySvc(sc){SERVICES.forEach(s=>{const d=SV0[s.id],o=(sc&&sc.svc&&sc.svc[s.id])||{};s.cap=o.cap!=null?o.cap:d.cap;s.name=o.name||d.name;s.allow=o.allow!=null?o.allow:d.allow;});}
const ASSETS=[
  {id:'load_hw',type:'load',prim:'hw',x:128,name:'Demand'},
  {id:'batt',type:'batt',prim:'hw',x:221,name:'Battery',col:'var(--c-batt)'},
  {id:'dsr',type:'dsr',prim:'hw',x:289,name:'DSR',col:'var(--c-dsr)'},
  {id:'load_ml',type:'load',prim:'ml',x:432,name:'Demand'},
  {id:'solar',type:'solar',prim:'ml',x:505,name:'Solar',col:'var(--c-solar)'},
  {id:'load_rv',type:'load',prim:'rv',x:645,name:'Demand'},
  {id:'chp',type:'chp',prim:'rv',x:716,name:'CHP',col:'var(--c-gas)'},
  {id:'wind',type:'wind',prim:'rv',x:782,name:'Wind',col:'var(--c-wind)'},
  {id:'load_js',type:'load',prim:'js',x:935,name:'Demand'},
  {id:'load_kc',type:'load',prim:'kc',x:600,name:'Demand'}];
const LF={hw:[.4,.35,.25],ml:[.45,.3,.25],rv:[.4,.35,.25],js:[.35,.35,.3],kc:[.5,.3,.2]};
const LFN={hw:['Town Centre','Kings Hill','Hertz House Park'],ml:['Marsh Road','Station','Mill Lane'],rv:['Ohm Street','Resistor Row','Circuit Park'],js:['High Street','Joule Park','Watt Way'],kc:['Close North','Close South','Ampere Avenue']};
const LDX=GAME==='cr'?[-32,0,32]:[-22,0,22],LVD=GAME==='cr'?18:0,TXD=58,lfOn=p=>S.lf[p].reduce((a,on,i)=>a+(on?LF[p][i]:0),0);
function linkOf(p,i){for(const k of LKIDS){const L=LINKS[k];if(L.a[0]===p&&L.a[1]===i)return{k,q:L.b[0],j:L.b[1]};if(L.b[0]===p&&L.b[1]===i)return{k,q:L.a[0],j:L.a[1]};}return null;}
const subOn=(p,sup)=>{const v=(sup||S.supNow||S.sup||{})[p];return !!v&&v!=='off';};
// 33/11 kV transformer at each substation, fed through an automatic 33 kV breaker. With it open (or tripped)
// the 33 kV bar stays live but the 11 kV feeders lose their supply from the substation.
const ptOn=p=>!S.pt||!S.pt[p]||S.pt[p].closed,subLv=(p,sup)=>subOn(p,sup)&&ptOn(p);
// where an 11 kV feeder gets its supply: its own substation, Volt Face, the substation at the other end of an 11 kV link, or nowhere
// Each 11 kV feeder has two halves split by a mid-point switch: half 0 is next to the substation breaker,
// half 1 is the far end, where the Volt Face backfeed, the 11 kV link and a mobile generator connect.
const midOn=(p,i)=>!S.mid||!S.mid[p]||S.mid[p][i]!==false;
const mgAt=k=>(S.mgu||[]).find(u=>u.site===k&&!u.ret)||(S.mgu||[]).find(u=>u.site===k);
const mgOn=(p,i)=>{const u=mgAt(p+i);return !!(u&&u.conn);};
// a generator connected to the LV boards of the second half's substations: it feeds those customers directly,
// clear of the 11 kV cable, so it works with the fault still there but cannot feed the first half
const mgLv=(p,i)=>{const u=mgAt(p+i);return !!(u&&u.conn&&u.lv);};
// a generator on the LV boards of the first half's substations (site id ends in 'n'), for a fault found in the first half:
// it feeds those customers directly while the 11 kV cable there is repaired
const mgN=(p,i)=>{const u=mgAt(p+i+'n');return !!(u&&u.conn);};
const mgSrc=id=>id.endsWith('n')?'mgn':'mg',siteFn=id=>LFN[id.slice(0,2)][parseInt(id.slice(2))]+(id.endsWith('n')?' (first half)':'');
function farSrc(p,i,sup){if(VF_ON&&VFI.includes(i)&&S.nop[p][i])return'vf';
  const l=linkOf(p,i);if(l&&S.lk[l.k]&&S.lf[l.q]&&S.lf[l.q][l.j]&&midOn(l.q,l.j)&&subLv(l.q,sup))return l.q;
  if(mgOn(p,i)&&!mgLv(p,i))return'mg';return null;}
function secFeed(p,i,s,sup){if(!S.lf[p])return null;const mid=midOn(p,i);let r;
  // a closed feeder breaker onto a dead substation supplies nothing, so the far-end supplies (generator, backfeed, link) can pick the feeder up
  const n=S.lf[p][i]&&subLv(p,sup)?p:null;if(n!==null)r=s===0||mid?n:farSrc(p,i,sup);else r=s===1||mid?farSrc(p,i,sup):null;
  return r===null&&s===1&&mgLv(p,i)?'mg':r===null&&s===0&&mgN(p,i)?'mgn':r;}
function feedOf(p,i,sup){const a=secFeed(p,i,0,sup);return a!==null?a:secFeed(p,i,1,sup);}
const secOff=(p,i)=>[0,1].filter(s=>secFeed(p,i,s)===null);
// Cold load pickup (Black start): a feeder that has been off for a while draws extra when it comes back, settling over about an hour
// times a feeder's normal share of the load: cold load pickup, and an event on it (a stadium, from the scenario's boost)
const clp0=(p,i)=>(S&&S.clp&&S.clp[p+i])||1,fkOf=(c,k)=>(c&&c.fk&&c.fk[k])||1;
const clpK=(p,i)=>clp0(p,i)*fkOf(S&&S.c,p+i);
function dem(c,p){let f=0;PIDS.forEach(q=>LF[q].forEach((v,i)=>SECF.forEach((h,s)=>{if(secFeed(q,i,s)===p)f+=S.share[q]*v*h*clp0(q,i)*fkOf(c,q+i);})));return c.demand*f;}
const lfP=id=>[id.slice(0,2),parseInt(id.slice(2))];
const srcMW=(p,i,src)=>SECF.reduce((a,h,s)=>a+(secFeed(p,i,s)===src?h:0),0)*lfMW(p,i);
const vfFrac=p=>VFI.reduce((a,i)=>a+SECF.reduce((b,h,s)=>b+(secFeed(p,i,s)==='vf'?LF[p][i]*h*clpK(p,i):0),0),0),lfMW=(p,i)=>S.c?S.c.demand*S.share[p]*LF[p][i]*clpK(p,i):0;
const ASB=Object.fromEntries(ASSETS.map(a=>[a.id,a]));
const ICONS={solar:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  wind:'<path d="M12 11v11M12 11V2.5M12 11l8.2 4.8M12 11l-8.2 4.8M9 22h6"/>',
  batt:'<rect x="2.5" y="7" width="17" height="10" rx="2"/><path d="M21.5 10.5v3M7 12h4M9 10v4"/>',
  gas:'<path d="M12 2.5c2.5 3.5 6.5 6 6.5 11a6.5 6.5 0 0 1-13 0c0-3 1.8-4.6 3-6.5.8 1.8 1.6 2.8 3 3.2-.4-2.6-.2-5 .5-7.7z"/>',
  dsr:'<path d="M3 21V10l5 3v-3l5 3V7l8 4v10zM3 21h18M8 17h2M13 17h2"/>',
  load:'<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5"/>',
  brk:'<rect x="6" y="6" width="12" height="12"/><path d="M12 2v4M12 18v4"/>',
  tx:'<circle cx="12" cy="9" r="5.5"/><circle cx="12" cy="15" r="5.5"/>',
  tie:'<path d="M3 12h6M15 12h6"/><rect x="9" y="8" width="6" height="8"/>',
  sub:'<path d="M3 8h18M7 8v10M12 8v10M17 8v10"/>',
  nb:'<path d="M3 7h13l-3-3M21 17H8l3 3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  snow:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 3.5l3 2 3-2M9 20.5l3-2 3 2"/>',
  storm:'<path d="M7 16a4 4 0 0 1 .3-8A5.5 5.5 0 0 1 18 9.5a3.3 3.3 0 0 1 0 6.5"/><path d="M13 11l-3 5h4l-2 5"/>',
  heat:'<circle cx="12" cy="7" r="3"/><path d="M12 1.5v1M6.5 7h-1M18.5 7h-1M3.5 14c2.1-1.5 4.2 1.5 6.3 0s4.2-1.5 6.3 0 2.8 1.2 4.4 0M3.5 19c2.1-1.5 4.2 1.5 6.3 0s4.2-1.5 6.3 0 2.8 1.2 4.4 0"/>',
  plug:'<path d="M9 2v5M15 2v5M6 7h12v3a6 6 0 0 1-12 0zM12 16v3a3 3 0 0 0 3 3h3"/>',
  fire:'<path d="M12 2.5c1 3.2 5.5 5.2 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4.3 2.6-5.6.4 1.9 1.3 2.9 2.4 3.3-.3-2.9.1-5.4.5-8.2z"/><path d="M12 21a2.4 2.4 0 0 1-2.4-2.4c0-1.6 1.4-2.6 2.4-4.1 1 1.5 2.4 2.5 2.4 4.1A2.4 2.4 0 0 1 12 21z"/>',
  stadium:'<path d="M3 20V12c3-1.6 6-2.4 9-2.4s6 .8 9 2.4v8"/><path d="M3 15.5c3-1.4 6-2 9-2s6 .6 9 2M7 20v-3M12 20v-3.5M17 20v-3"/><path d="M5 9V3M19 9V3M3.5 3h3M17.5 3h3"/>',
  cone:'<path d="M9.5 4h5l4 15H5.5z"/><path d="M8.3 9h7.4M7 14h10M3 19h18"/>',
  flood:'<path d="M4 11l8-6 8 6M6 10v4M18 10v4"/><path d="M2.5 17c2-1.5 3.8 1.5 5.8 0s3.8-1.5 5.8 0 3.8 1.5 5.8 0M2.5 21c2-1.5 3.8 1.5 5.8 0s3.8-1.5 5.8 0 3.8 1.5 5.8 0"/>',
  comms:'<path d="M12 13v8M8 21h8"/><circle cx="12" cy="11" r="1.6"/><path d="M8.5 7.5a5 5 0 0 1 7 0M5.6 4.6a9 9 0 0 1 12.8 0"/><path d="M3 3l18 18"/>',
  bus:'<path d="M2 8h20M6 8v12M12 8v4M18 8v12"/><path d="M14 12l-3 4.5h3.5L12 22"/>',
  pylon:'<path d="M12 2 7.5 22M12 2l4.5 20M4 7h16M6 12h12M9.6 7l4.8 5M14.4 7l-4.8 5M8.6 17h6.8M8.6 17l6.8 5M15.4 17l-6.8 5"/>'};
// Each day's scene: the icon on its card and the weather drawn behind the diagram
const SCENE={fire:'fire',match:'stadium',roads:'cone',thunder:'storm',busbar:'bus',comms:'comms',morning:'sun',black:'pylon',xmas:'flood',ev:'plug',quiet:'sun',grid:'pylon',storm:'storm',heat:'heat',jan:'snow',snow:'snow',gsp:'pylon',mesh:'pylon',endure:'storm',may:'sun',tut:'snow'};
const WX={fire:'cloud',match:'cloud',roads:'cloud',busbar:'cloud',comms:'cloud',morning:'cloud',black:'cloud',xmas:'rain',ev:'snow',grid:'cloud',gsp:'cloud',mesh:'snow'};
const sceneOf=k=>SCENE[k]||'pylon',wxOf=k=>WX[k]||{pylon:'cloud'}[sceneOf(k)]||sceneOf(k);
// a scenario's weather at minute m, when it changes in the day (sc.wxAt: [[from minute, weather], …])
const wxAtNow=m=>{let w=null;(S.sc.wxAt||[]).forEach(([f,x])=>{if(m>=f)w=x;});return w||wxOf(S.key);};
// Street-level demand at the end of each 11 kV feeder: houses, or shops and offices for town centres, stations and
// business parks. Windows are lit while the far half of the feeder has supply and go dark when it doesn't.
const BIZ=/Centre|High Street|Station|Park|Row/;
function bld(cx,t,p,i){BLDXY[p+i]={x:cx,y:t};const nm=(LFN[p]||[])[i]||'',w=(x,y,a,b)=>`<rect class="bw" x="${x}" y="${y}" width="${a}" height="${b}" rx=".5"/>`;
  return `<g id="lft_${p}${i}" class="sym bld"><title>${esc(nm)}</title>`+(BIZ.test(nm)
    ?`<path class="bb" d="M${cx-8} ${t+2} H${cx+8} V${t+15} H${cx-8} Z"/><path class="br" d="M${cx-8.6} ${t+2} H${cx+8.6}"/>`+[0,1].map(r=>[0,1,2].map(c=>w(cx-6.2+c*4.6,t+4.2+r*5,3.2,3)).join('')).join('')
    :`<path class="bb" d="M${cx-8} ${t+7} L${cx} ${t} L${cx+8} ${t+7} V${t+15} H${cx-8} Z"/>`+w(cx-5.3,t+8.6,3.4,3.2)+w(cx+1.9,t+8.6,3.4,3.2)+`<rect class="bd" x="${cx-1.3}" y="${t+11}" width="2.6" height="4"/>`)+'</g>';}
// lightning bolt marking the faulted half of an 11 kV feeder
const boltAt=(id,cx,cy)=>`<g id="${id}" class="lfx" hidden><title>Fault in this half of the feeder</title><path class="bolt" d="M${cx+2} ${cy-7} l-6.5 7.8 h4.2 l-2.9 6.5 l7.8 -8.8 h-4.2 l2.9 -5.5 z"/></g>`;
const showIf=(e,on)=>{if(!e)return;if(on){if(e.hasAttribute('hidden'))e.removeAttribute('hidden');}else if(!e.hasAttribute('hidden'))e.setAttribute('hidden','');};
// Field crew's van while travelling: white with a Watts Up yellow stripe, cab to the right, wheels at y=4
 const VAN_TRAILER='<g class="vn-tr"><path class="vn-bar" d="M-12 0 H-15"/><rect class="vn-tb" x="-26" y="-6.5" width="11" height="8.5" rx="1.6"/><path class="vn-tg" d="M-21.4 -4.6 l-2 3.4 h1.8 l-1 2.6 l2.6 -3.6 h-1.8 l1.2 -2.4 z"/><circle class="vn-wh" cx="-20.5" cy="3" r="1.9"/></g>';
const VAN_FIG='<ellipse class="gsh" cx="0" cy="5.2" rx="13" ry="1.8"/><path class="vn-dr" d="M-12 -7.6 L-16.5 -6.4 V1.6 L-12 2.5 Z"/><path class="vn-b" d="M-12 2.5 V-6 Q-12 -8.5 -9.5 -8.5 H3.5 L8 -3.2 H10.4 Q12 -3.2 12 -1.6 V2.5 Z"/><path class="vn-s" d="M-12 -1.2 H12"/><path class="vn-bolt" d="M-3.3 -7.6 -6 -3.9h2.1l-1.2 3.1 3.4-4.2h-2.1l1.1-2.5z"/><path class="vn-w" d="M4.2 -7.2 L7 -3.8 H4.2 Z"/><rect class="vn-bc vn-bc1" x="-9" y="-10.2" width="3" height="1.8" rx=".7"/><rect class="vn-bc vn-bc2" x="-1" y="-10.2" width="3" height="1.8" rx=".7"/><circle class="vn-wh" cx="-6.5" cy="3" r="2.4"/><circle class="vn-wh" cx="6.5" cy="3" r="2.4"/>'+VAN_TRAILER;
// Field crew: an engineer in a white hard hat and hi-vis vest, drawn round the feet at (0, 4). Legs and arms swing when walking.
const CREW_FIG='<path class="cf-leg cf-l" d="M-1.5 -3.5 L-2 4"/><path class="cf-leg cf-r" d="M1.5 -3.5 L2 4"/>'+
  '<path class="cf-arm cf-al" d="M-3.6 -9.6 L-5 -4.2"/><path class="cf-arm cf-ar" d="M3.6 -9.6 L5 -4.2"/>'+
  '<rect class="cf-vest" x="-4" y="-11" width="8" height="8.4" rx="2.4"/><path class="cf-band" d="M-3.9 -6.6 H3.9"/><path class="cf-zip" d="M0 -10.6 V-3"/>'+
  '<circle class="cf-face" cx="0" cy="-13.9" r="2.7"/><path class="cf-hat" d="M-3.1 -14.7 A3.1 3.3 0 0 1 3.1 -14.7 Z"/><path class="cf-brim" d="M-4.2 -14.6 H4.2"/>';
const LOGO='<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#0B1F3A"/><circle cx="50" cy="50" r="38" fill="none" stroke="#FFD23F" stroke-width="5"/><path d="M56 20 L32 55 H47 L42 80 L68 45 H53 L60 20 Z" fill="#FFD23F"/></svg>';
const BAND=`<div class="sheet-brand wu"><div class="wu-lock"><svg viewBox="0 0 100 100" role="img" aria-label="Watts Up"><rect width="100" height="100" rx="22" fill="#0B1F3A"/><circle cx="50" cy="50" r="38" fill="none" stroke="#FFD23F" stroke-width="5"/><path d="M56 20 L32 55 H47 L42 80 L68 45 H53 L60 20 Z" fill="#FFD23F"/></svg><div><b>Watts <span>Up</span></b><small>Electricity Distribution</small></div></div><p class="tag">${CFG.band}</p></div>`;
const SPK_ON='<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const SPK_OFF='<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
const capOf=s=>s.id==='solar'?Math.max(5,Math.ceil(S.sc.solar.peak/5)*5):s.cap;
const NOGEN=()=>!!S.sc.noGen;
// Keyboard and screen readers: every selectable thing on the diagram is a focusable button with a name, and switches say
// whether they're open or closed. Enter or Space selects it (the keydown handler below), as a tap does.
function hitLabel(k){const[t,i]=k.split(':');let n;
  if(t==='prim')n=PR[i]?PR[i].name+' substation':k;else if(t==='as'){const a=ASB[i];n=a?(PR[a.prim]?PR[a.prim].name+' ':'')+a.name.toLowerCase():k;}
  else if(t==='nb')n=NBS[i]?NBS[i].name+', the neighbouring network':k;else if(t==='cct')n='Grid supply';else{try{n=devName(k);}catch(e){n=k;}}
  n=n.charAt(0).toUpperCase()+n.slice(1);
  if(isSw(k)){try{n+=devClosed(k)?', closed':', open';}catch(e){}}
  return n;}
let lhT=0,kbFrom=null;function labelHits(force){const svg=$('mimic');if(!svg||!S)return;const now=performance.now();if(!force&&now-lhT<400)return;lhT=now;const seen=new Set();svg.querySelectorAll('.hit[data-sel]').forEach(h=>{
  // one tab stop per item: a second hit area for the same thing stays clickable but out of the tab order
  if(h.getAttribute('tabindex')===null){const dup=seen.has(h.dataset.sel);h.setAttribute('tabindex',dup?'-1':'0');h.setAttribute('role','button');}seen.add(h.dataset.sel);
  const l=hitLabel(h.dataset.sel);if(h.getAttribute('aria-label')!==l)h.setAttribute('aria-label',l);});}
const devName=k=>{const[t,i]=k.split(':');if(t==='ptw')return `permit to work on the ${lfName(...lfP(i))}`;return t==='pt'?`${PR[i].name} transformer breaker`:t==='bs'?(i==='12'?'T1–T2 bus section breaker':'T2–T3 bus section breaker'):t==='tx'?`T${+i+1}`:t==='bc'?`${PR[i].name} breaker`:t==='in'?`${PR[i].name} incomer`:t==='lf'?`${LFN[i.slice(0,2)][+i.slice(2)]} 11 kV feeder`:t==='nop'?`${LFN[i.slice(0,2)][+i.slice(2)]} backfeed from Volt Face`:t==='mid'?`${LFN[i.slice(0,2)][+i.slice(2)]} mid-point switch`:t==='mg'?`mobile generator at ${siteFn(i)}`:t==='lk'?`${PR[LINKS[i].a[0]].name} – ${PR[LINKS[i].b[0]].name} 11 kV link`:t==='tie'?`${PR[i].name} – ${NBS[PR[i].nb].name} tie`:`${PR[ITS[i].a].name} – ${PR[ITS[i].b].name} interconnector`;};

const SITE_URL=CFG.site;
const SCORE_URL='https://script.google.com/macros/s/AKfycbx_0hkrfzn5_ApQWr3UwqT-p7SuOf8ubJHBLxNGGQECIbDEJzfIRNRsWquE--FUOhmMNg/exec';
const r13=s=>s.replace(/[a-z]/g,c=>String.fromCharCode((c.charCodeAt(0)-84)%26+97));
const BAD_SUB=r13('shpx,fuvg,phag,jnax,gjng,obyybpx,onfgneq,ovgpu,avtt,snttbg,ergneq,juber,fyhg,chffl,anmv,uvgyre,zbgures,nffubyr,nefrubyr,qvyqb,wvmm,fcnfgvp,oryyraq,abapr,cnrqb,crqb').split(',');
const BAD_TOK=r13('qvpx,pbpx,cevpx,nefr,nff,gvgf,gvg,cvff,penc,xabo,abo,encr,snt,cnxv,pbba,puvax,xvxr,genaal,fcnm,phz,cbea,frk,nany,cbb,gheq').split(',');
function rude(n){const s=n.toLowerCase().replace(/[@4]/g,'a').replace(/3/g,'e').replace(/[1!|]/g,'i').replace(/0/g,'o').replace(/[5$]/g,'s').replace(/7/g,'t');
  const flat=s.replace(/[^a-z]/g,'').replace(/scunthorpe|snigger|shiitake|shitake|penistone/g,'');if(BAD_SUB.some(w=>flat.includes(w)))return true;
  return s.split(/[^a-z]+/).some(t=>BAD_TOK.includes(t));}
function getName(){try{return localStorage.getItem('fc-name')||'';}catch(e){return '';}}
function saveName(n){try{localStorage.setItem('fc-name',n);}catch(e){}}
/* ---------- Career sync: the same career on any device, under a name and a 4-digit PIN ----------
   The scoreboard keeps each player's career against their name and a scrambled PIN, and merges what
   every device sends (best stars per shift, every achievement). The link is shared by both games on
   this site; each game syncs its own career. Pulled when the game opens, pushed after every shift. */
const SYNC_KEY='fc-sync';
function syncGet(){try{const v=JSON.parse(localStorage.getItem(SYNC_KEY)||'null');return v&&v.name&&/^\d{4}$/.test(v.pin)?v:null;}catch(e){return null;}}
function syncSet(v){try{if(v)localStorage.setItem(SYNC_KEY,JSON.stringify(v));else localStorage.removeItem(SYNC_KEY);}catch(e){}}
// Careers carry a generation number: being sacked starts generation+1 from nothing, and a newer generation
// replaces an older one entirely on every device. Within a generation, the best of everything is kept.
function mergeCareer(a,b){const ga=+a.gen||0,gb=+(b&&b.gen)||0;
  if(b&&gb>ga)return mergeCareer0({stars:{},ach:{},best:{},gen:gb,errs:0,errLog:[]},b);
  if(gb<ga)return mergeCareer0(a,null);
  return mergeCareer0(a,b);}
function mergeCareer0(a,b){const o={stars:{...(a.stars||{})},ach:{...(a.ach||{})},best:{...(a.best||{})},gen:Math.max(+a.gen||0,+(b&&b.gen)||0),errs:Math.max(+a.errs||0,+(b&&b.errs)||0)};
  {const la=a.errLog||[],lb=(b&&b.errLog)||[];o.errLog=(lb.length>la.length?lb:la).slice(-6);}
  // a restarted career: the newest one (by time t) wins, so it carries on from the same shift on every device
  const ra=a.run&&(a.run.t||a.run.at)?{...a.run,t:a.run.t||Date.now()}:null,rb=b&&b.run&&b.run.t?b.run:null,r=ra&&rb?(rb.t>ra.t?rb:ra):ra||rb;if(r)o.run=r;
  Object.entries((b&&b.stars)||{}).forEach(([k,v])=>{v=Math.round(+v||0);if(v>=1&&v<=3&&v>(o.stars[k]||0))o.stars[k]=v;});
  Object.keys((b&&b.ach)||{}).forEach(k=>{if(b.ach[k])o.ach[k]=1;});return o;}
const SYNC_ERR={name:'Please choose a different name: 2 to 20 letters or numbers, nothing rude.',pin_format:'The PIN must be 4 digits.',
  pin:'That name is already saved with a different PIN. If it\'s yours, check the PIN. If not, pick another name.',locked:'Too many wrong PINs for that name. Try again in 15 minutes.',
  site:'Career saving only works on the game\'s own website.',net:'Couldn\'t reach the scoreboard. Check your connection and try again.',
  none:'No career is saved under that name. Check the spelling, or choose Save this career to start one.',
  old:'The scoreboard hasn\'t been updated for saving careers yet. Try again later.'};
let syncBusy=false,syncNote='',syncTab='';
async function syncCareer(name,pin,intent){if(syncBusy)return{ok:false,error:'busy'};syncBusy=true;
  try{const r=await fetch(SCORE_URL,{method:'POST',body:JSON.stringify({type:'career',intent:intent||'sync',game:GAME,site:location.hostname,name,pin,career:career()})});const j=await r.json();
    if(!j||!j.ok){const e=(j&&j.error)||'net';return{ok:false,error:SYNC_ERR[e]?e:'old',triesLeft:j&&j.triesLeft};}
    const before=JSON.stringify(career()),m=mergeCareer(career(),j.career);saveCareer(m);syncSet({name:j.name,pin,at:Date.now()});
    return{ok:true,created:!!j.created,changed:JSON.stringify(m)!==before,name:j.name};}
  catch(e){return{ok:false,error:'net'};}finally{syncBusy=false;}}
// a background sync with the saved link: on opening the game and after each shift
async function syncQuiet(){for(let i=0;syncBusy&&i<100;i++)await new Promise(r=>setTimeout(r,200));const L=syncGet();if(!L)return null;const r=await syncCareer(L.name,L.pin);
  if(r.ok)syncNote='';
  else if(r.error==='pin'||r.error==='name'){syncSet(null);syncNote=`Your career stopped syncing: the saved PIN no longer matches the name ${L.name}. Save it online again below.`;}
  else if(r.error!=='busy')syncNote=r.error==='net'?'Not synced just now: couldn\'t reach the scoreboard. It will try again after your next shift.':SYNC_ERR[r.error]||'';
  return r;}
function syncWhen(at){if(!at)return'';const t=new Date(at);return t.toDateString()===new Date().toDateString()?t.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}):t.toLocaleDateString('en-GB',{day:'numeric',month:'short'});}
function syncBox(){const L=syncGet(),w=L?syncWhen(L.at):'',note=`<p class="sync-msg" id="syncMsg" role="status">${esc(syncNote)}</p>`;
  if(L)return `<div class="sync on" id="syncBox"><p><b class="sync-k">Saved online</b> as <b>${esc(L.name)}</b>${w?` · last synced ${w}`:''}. It syncs after every shift. On another phone or computer, open Career and enter the same name and PIN.</p>
    <div class="sync-row"><button type="button" class="btn" id="syncNow">Sync now</button><button type="button" class="btn" id="syncOff">Stop syncing on this device</button></div>${note}</div>`;
  const tab=syncTab||(starsOf(career())?'save':'load'),ld=tab==='load';
  return `<div class="sync" id="syncBox"><p class="sync-h">Play your career on any device</p>
    <div class="sync-tabs" role="group" aria-label="Save or load a career"><button type="button" class="sync-t" data-sytab="save" aria-pressed="${!ld}">Save this career</button><button type="button" class="sync-t" data-sytab="load" aria-pressed="${ld}">Load a saved career</button></div>
    <p class="fine">${ld?'Saved your career on another phone or computer? Enter the same name and PIN to carry on here. Any progress on this device is kept too.':'Save it online with a name and a 4-digit PIN. On another phone or computer, choose <b>Load a saved career</b> and enter the same name and PIN. The same name and PIN work in both games.'}</p>
    <div class="sync-row"><label>Name<input id="syName" maxlength="20" autocomplete="nickname" placeholder="e.g. Sparky Sue" value="${esc(getName())}"></label><label>PIN<input id="syPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="4 digits"></label><button type="button" class="btn primary" id="syncBtn" data-intent="${tab}">${ld?'Load my career':'Save career online'}</button></div>
    ${note}<p class="fine">${ld?'Forgotten your PIN? Send feedback and ask for the name to be freed up.':'Saved in the game\'s scoreboard: the name, the PIN scrambled so nobody can read it, and your stars and achievements. Forgotten your PIN? Send feedback and ask for the name to be freed up.'}</p></div>`;}
// re-draw the start screen after a sync, if it's showing, without losing the player's place
function refreshStart(force){const sh=$('sheet');if(!sh||$('overlay').hidden||!sh.querySelector('#pick'))return;
  const ae=document.activeElement;if(!force&&ae&&sh.contains(ae)&&ae.tagName==='INPUT'){const b=$('syncBox');if(b)b.outerHTML=syncBox();return;}
  const y=sh.scrollTop;startSheet();sh.scrollTop=y;}
const syncSay=t=>{const m=$('syncMsg');if(m)m.textContent=t;};
async function syncLink(){const ld=(($('syncBtn')||{}).dataset||{}).intent==='load',n=(($('syName')||{}).value||'').replace(/\s+/g,' ').trim(),p=(($('syPin')||{}).value||'').trim();
  if(n.length<2||rude(n)){syncSay(SYNC_ERR.name);return;}if(!/^\d{4}$/.test(p)){syncSay(SYNC_ERR.pin_format);return;}
  const b=$('syncBtn');if(b)b.disabled=true;syncSay(ld?'Loading…':'Saving…');const r=await syncCareer(n,p,ld?'load':'sync');if(b)b.disabled=false;
  if(!r.ok){if(r.error!=='busy')syncSay(r.error==='pin'&&r.triesLeft?`${SYNC_ERR.pin} ${r.triesLeft} ${r.triesLeft===1?'try':'tries'} left before a 15-minute wait.`:SYNC_ERR[r.error]||SYNC_ERR.net);return;}
  if(!getName())saveName(r.name);
  syncNote=r.created?(ld?`Nothing was saved under ${r.name} yet, so this device's career is now saved online under that name.`:`Saved. Your career is online as ${r.name}.`):ld?(r.changed?`Loaded. Welcome back, ${r.name}.`:`Loaded ${r.name}'s career. This device was already up to date.`):r.changed?`Welcome back, ${r.name}. Your progress from your other devices is loaded here.`:`Synced as ${r.name}. Everything is up to date.`;
  track('career_sync',{created:r.created?1:0});refreshStart(true);}
async function syncNow(){syncSay('Syncing…');const r=await syncQuiet();if(!r)return;
  if(r.ok)syncNote=r.changed?'Synced. New progress from another device is loaded here.':'Synced. Everything is up to date.';refreshStart(true);}
let lastSubmit=null,boardDay='mesh',boardMode='daily',boardFrom='start';
const GA=window.FC_GA||null;
function loadGA(){if(!GA||window.__gaLoaded)return;window.__gaLoaded=true;window['ga-disable-'+GA]=false;window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments);};
  window.gtag('js',new Date());window.gtag('config',GA);const sc=document.createElement('script');sc.async=true;sc.src='https://www.googletagmanager.com/gtag/js?id='+GA;document.head.appendChild(sc);}
function consent(){try{return localStorage.getItem('fc-consent');}catch(e){return null;}}
function track(name,params){try{if(GA&&consent()==='yes'&&typeof window.gtag==='function')window.gtag('event',name,{game:GAME==='fc'?'generation':'control_room',...params});}catch(e){}}
function initConsent(){if(!GA)return;$('cookieSettings').hidden=false;const c=consent();if(c==='yes')loadGA();else if(c!=='no')$('cookie').hidden=false;}
function setConsent(yes){try{localStorage.setItem('fc-consent',yes?'yes':'no');}catch(e){}$('cookie').hidden=true;if(yes)loadGA();else{window['ga-disable-'+GA]=true;
  document.cookie.split(';').map(c=>c.split('=')[0].trim()).filter(n=>/^_ga/.test(n)).forEach(n=>{document.cookie=n+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/';document.cookie=n+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=.'+location.hostname;});}}
const MQ=matchMedia('(max-width: 700px), (max-height: 500px) and (orientation: landscape)');let PHONE=MQ.matches;const SIDEQ=matchMedia('(max-height: 500px) and (orientation: landscape)');
let S=null,speed=1,autoPause=true,chosen=ls('day')||CFG.def,mode=ls('mode')||'daily',acc=0,lastFrame=performance.now(),lastChart=0,logDirty=true,queued=[];
if(!SCENARIOS[chosen])chosen='mesh';if(mode!=='daily'&&mode!=='free')mode='daily';
let tipsOn=ls('tips')!=='off',zoomed=true;
let DC_HOOK=null,DC_VIEW=false;// Dual Circuit (src/duel.js): a hook on the control engineer's screen; DC_VIEW on the fault-setter's, which only draws

/* ---------- Sound ---------- */
const SND={on:ls('sound')!=='off',ctx:null,hum:null};
function audio(){if(!SND.on)return null;try{if(!SND.ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;SND.ctx=new A();}if(SND.ctx.state==='suspended')SND.ctx.resume();}catch(e){return null;}return SND.ctx;}
function tone(f,dur,when,type,vol,f2){const a=audio();if(!a)return;const t=a.currentTime+(when||0);const o=a.createOscillator(),g=a.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(vol||.08,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+dur+.05);}
function clunk(v){const a=audio();if(!a)return;const t=a.currentTime;const len=Math.floor(a.sampleRate*.22),b=a.createBuffer(1,len,a.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,5);const s=a.createBufferSource();s.buffer=b;const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=1200;const g=a.createGain();g.gain.value=v||.5;
  s.connect(f);f.connect(g);g.connect(a.destination);s.start(t);tone(95,.3,0,'sine',(v||.5)*.9,38);}
const sfx={
  fault(){clunk();[0,.25,.5].forEach((d,i)=>tone(i%2?660:880,.18,.15+d,'square',.045));},
  trip(){clunk();tone(440,.35,.1,'sawtooth',.05,220);},
  incident(){clunk();[0,.18,.36,.54].forEach((d,i)=>tone(i%2?520:780,.14,.1+d,'square',.05));},
  emerg(){[0,.2].forEach(d=>tone(990,.12,d,'square',.04));},
  alarm(){tone(740,.12,0,'triangle',.07);tone(740,.12,.22,'triangle',.07);},
  warn(){tone(620,.14,0,'sine',.07);tone(820,.18,.16,'sine',.07);},
  ok(){tone(660,.12,0,'triangle',.08);tone(990,.16,.12,'triangle',.08);},
  op(){clunk(.25);},
  lost(){clunk();tone(320,1.4,.15,'sawtooth',.07,50);},
  done(){[523,659,784,1047].forEach((f,i)=>tone(f,.3,i*.13,'triangle',.11));},
  click(){tone(1400,.04,0,'square',.025);},
  ar(){clunk();tone(520,.08,.35,'triangle',.05);},
  ring(){[0,.16,.5,.66].forEach(d=>tone(1250,.11,d,'sine',.035));}
};
function play(k){if(S&&S.silent)return;try{sfx[k]&&sfx[k]();}catch(e){}if(k==='trip')buzz([180,90,180]);}
// a short vibration on phones that support it, with the sound on (not in the demo)
function buzz(p){try{if(PHONE&&SND.on&&S&&!S.demo&&navigator.vibrate)navigator.vibrate(p);}catch(e){}}
function humTo(level){const a=SND.ctx;if(!a)return;try{
  if(!SND.hum){const g=a.createGain();g.gain.value=0;const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=700;
    const o1=a.createOscillator();o1.frequency.value=100;const o2=a.createOscillator();o2.type='triangle';o2.frequency.value=200;const g2=a.createGain();g2.gain.value=.4;
    o1.connect(g);o2.connect(g2);g2.connect(g);g.connect(f);f.connect(a.destination);o1.start();o2.start();SND.hum={g,o2};}
  const v=(!SND.on||level<=0)?0:.004+.045*clamp((level-.5)/.9,0,1);SND.hum.g.gain.setTargetAtTime(v,a.currentTime,.25);
  SND.hum.o2.frequency.setTargetAtTime(200+80*clamp(level-1,0,.5),a.currentTime,.3);}catch(e){}}
/* ---------- Background music: an original ambient score made live with Web Audio ---------- */
const MUS={on:ls('music')==='on',timer:null,next:0,step:0,bus:null,filt:null,tense:0};
const midiF=m=>440*Math.pow(2,(m-69)/12),E8=60/72/2;
const CALM=[{c:[57,60,64],b:45},{c:[53,57,60],b:41},{c:[55,60,64],b:48},{c:[55,59,62],b:43}];
const TENSE=[{c:[57,60,64],b:45},{c:[53,57,62],b:38},{c:[53,57,60],b:41},{c:[56,59,64],b:40}];
function mNote(a,f,t,dur,type,vol,att,dest){const o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+att);g.gain.setTargetAtTime(0,t+Math.max(att,dur*.6),dur*.35);o.connect(g);g.connect(dest||MUS.filt);o.start(t);o.stop(t+dur+1.2);}
function musicTick(){const a=SND.ctx;if(!a||!MUS.bus)return;
  const want=S&&S.running&&!S.ended&&!S.paused?((anyOver()||(S.sec&&S.sec.insecure))?1:0):0;MUS.tense+=(want-MUS.tense)*.08;
  MUS.bus.gain.setTargetAtTime(document.hidden?0:(S&&S.running&&!S.paused?.9:.55),a.currentTime,.8);
  MUS.filt.frequency.setTargetAtTime(900+1600*MUS.tense,a.currentTime,1.5);
  while(MUS.next<a.currentTime+.6){const st=MUS.step,t=MUS.next,bar=Math.floor(st/16),pos=st%16,tense=MUS.tense>.5,P=(tense?TENSE:CALM)[bar%4];
    if(pos===0){P.c.forEach((m,i)=>{mNote(a,midiF(m),t,E8*16,'triangle',.022,1.6);mNote(a,midiF(m)*1.004,t,E8*16,'sine',.018,2.2);});mNote(a,midiF(P.b),t,E8*7,'sine',.07,.08);}
    if(pos===8)mNote(a,midiF(P.b),t,E8*7,'sine',.055,.08);
    const tones=[...P.c,P.c[0]+12,P.c[1]+12],pat=[0,2,1,3,2,4,3,1];
    if(tense||pos%2===0)mNote(a,midiF(tones[pat[pos%8]]+12),t,E8*1.6,'triangle',tense?.026:.02,.01);
    if(tense&&pos%4===0)mNote(a,midiF(P.b-12)*2,t,E8*.9,'square',.012,.005);
    MUS.next+=E8;MUS.step++;}}
function setMusic(on){MUS.on=on;ls('music',on?'on':'off');const b=$('musicBtn');if(b){b.setAttribute('aria-pressed',String(on));b.classList.toggle('on',on);b.setAttribute('aria-label',on?'Music on. Turn music off':'Music off. Turn music on');}
  const a=on?audio():SND.ctx;
  if(on&&a&&!MUS.timer){MUS.bus=a.createGain();MUS.bus.gain.value=0;MUS.filt=a.createBiquadFilter();MUS.filt.type='lowpass';MUS.filt.frequency.value=900;MUS.filt.Q.value=.6;
    const dl=a.createDelay(1),fb=a.createGain(),wet=a.createGain();dl.delayTime.value=E8*3;fb.gain.value=.32;wet.gain.value=.35;
    MUS.filt.connect(MUS.bus);MUS.filt.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(wet);wet.connect(MUS.bus);MUS.bus.connect(a.destination);
    MUS.next=a.currentTime+.15;MUS.step=0;MUS.timer=setInterval(musicTick,150);}
  if((!on||!a)&&MUS.timer){clearInterval(MUS.timer);MUS.timer=null;const bus=MUS.bus;if(bus&&SND.ctx){bus.gain.setTargetAtTime(0,SND.ctx.currentTime,.3);setTimeout(()=>{try{bus.disconnect();}catch(e){}},1500);}MUS.bus=null;}}
function setSound(on){SND.on=on;ls('sound',on?'on':'off');if(!on&&MUS.timer){clearInterval(MUS.timer);MUS.timer=null;if(MUS.bus){try{MUS.bus.disconnect();}catch(e){}}MUS.bus=null;}const b=$('muteBtn');b.innerHTML=on?SPK_ON:SPK_OFF;b.setAttribute('aria-label',on?'Sound on. Turn sound off':'Sound off. Turn sound on');b.setAttribute('aria-pressed',String(on));if(on){audio();if(ls('music')==='on'&&!MUS.timer)setMusic(true);}else humTo(0);}

/* ---------- Topology and load flow ---------- */
function islands(extra){const par={B1:'B1',B2:'B2',B3:'B3'},f=n=>par[n]===n?n:(par[n]=f(par[n]));
  if(S.bs['12'].closed||extra==='bs:12')par[f('B1')]=f('B2');
  if(S.bs['23'].closed||extra==='bs:23')par[f('B2')]=f('B3');
  const L={};['B1','B2','B3'].forEach(sc=>{const r=f(sc);(L[r]=L[r]||{id:'I'+r.slice(1),secs:[],txs:[]}).secs.push(sc);SECS[sc].tx.forEach(i=>{if(!S.tx[i].out)L[r].txs.push(i);});});
  const list=Object.values(L),of={},byId={};list.forEach(I=>{I.alive=I.txs.length>0;byId[I.id]=I;I.secs.forEach(sc=>of[sc]=I.id);});return{of,list,byId};}
function edgesNow(extra){const IS=islands(extra),E=[];
  PIDS.forEach(p=>{const f=S.fd[p];if(PR[p].fd){const I=IS.byId[IS.of[FSEC[p]]];const xb=extra==='bc:'+p,xi=extra==='in:'+p;if(I.alive&&(f.brk||xb)&&(f.inc||xi)&&(!f.fault||((xb||xi)&&f.fault.ready)))E.push({id:'bc:'+p,a:I.id,b:p,x:1,r:PR[p].fr});}
    if(PR[p].nb&&(S.tie[p].closed||extra==='tie:'+p))E.push({id:'tie:'+p,a:p,b:PR[p].nb,x:1.5,r:PR[p].tie});});
  ITIDS.forEach(k=>{const it=S.it[k];if((it.closed&&!it.fault)||extra==='it:'+k)E.push({id:'it:'+k,a:ITS[k].a,b:ITS[k].b,x:1.2,r:ITS[k].r});});
  LKIDS.forEach(k=>{const L=LINKS[k],fa=S.lf[L.a[0]][L.a[1]]||extra==='lf:'+L.a[0]+L.a[1],fb=S.lf[L.b[0]][L.b[1]]||extra==='lf:'+L.b[0]+L.b[1];const ma=midOn(L.a[0],L.a[1])||extra==='mid:'+L.a[0]+L.a[1],mb=midOn(L.b[0],L.b[1])||extra==='mid:'+L.b[0]+L.b[1];if((S.lk[k]||extra==='lk:'+k)&&fa&&fb&&ma&&mb)E.push({id:'lk:'+k,a:L.a[0],b:L.b[0],x:6,r:L.r});});
  E.IS=IS;return E;}
function groupsOf(E){const IS=E.IS,nodes=[...IS.list.map(i=>i.id),'kn','fm',...PIDS],par={};nodes.forEach(n=>par[n]=n);const f=n=>par[n]===n?n:(par[n]=f(par[n]));
  E.forEach(e=>{par[f(e.a)]=f(e.b);});const G={};nodes.forEach(n=>{const r=f(n);(G[r]=G[r]||{nodes:[],src:[]}).nodes.push(n);});
  Object.values(G).forEach(g=>{g.src=g.nodes.filter(n=>n==='kn'||n==='fm'||(isBC(n)&&IS.byId[n].alive));});
  return{of:n=>G[f(n)],list:Object.values(G),E,IS};}
function kindOf(g){if(!g.src.length)return'off';const b=g.src.some(isBC);if(g.src.includes('fm')&&g.src.length>1)return'bad';if(g.src.includes('kn')&&b)return'par';return b?'bc':g.src[0];}
function solve(pn){
  const E=edgesNow(),T=groupsOf(E),flows={},sup={},inj={kn:0,fm:0},isl={};E.IS.list.forEach(I=>inj[I.id]=0);
  T.list.forEach(g=>{const k=kindOf(g);g.nodes.forEach(n=>{if(PR[n]){sup[n]=k;isl[n]=g.src.find(isBC)||null;}});if(k==='off')return;
    const unk=g.nodes.filter(n=>!g.src.includes(n)),idx={};unk.forEach((n,i)=>idx[n]=i);const ge=E.filter(e=>g.nodes.includes(e.a));
    let th=[];if(unk.length){const A=unk.map(()=>new Array(unk.length).fill(0)),b=unk.map(n=>-(PR[n]?pn[n]:0));
      ge.forEach(e=>{const y=1/e.x,ia=idx[e.a],ib=idx[e.b];if(ia!=null)A[ia][ia]+=y;if(ib!=null)A[ib][ib]+=y;if(ia!=null&&ib!=null){A[ia][ib]-=y;A[ib][ia]-=y;}});
      th=gauss(A,b);}
    const ang=n=>idx[n]==null?0:th[idx[n]];
    ge.forEach(e=>{const fl=(ang(e.a)-ang(e.b))/e.x;flows[e.id]=fl;if(isSrcN(e.a))inj[e.a]+=fl;if(isSrcN(e.b))inj[e.b]-=fl;});});
  return{E,flows,sup,inj,isl,groups:T,IS:E.IS};}
const wBC=k=>k==='bc'?1:k==='par'?.5:0;

/* ---------- Setup ---------- */
function genFaults(rng,sc,risk){
  const mult=m=>{let k=1;risk.forEach(w=>{if(m>=w.start&&m<w.end)k=Math.max(k,w.mult);});return k;};
  let integ=0;for(let m=START+20;m<END;m++)integ+=mult(m);
  const comps=sc.easy?PIDS.filter(p=>PR[p].fd).map(p=>'fd:'+p):GAME==='fc'?['tx:0','tx:1','tx:2']:['tx:0','tx:1','tx:2',...PIDS.filter(p=>PR[p].fd).map(p=>'fd:'+p),...ITIDS.filter(k=>ITS[k].nc).map(k=>'ic:'+k)],base=sc.faults/(comps.length*integ),out=[];
  comps.forEach(k=>{for(let m=START+20;m<END;m++){if(rng()<base*mult(m)){const dur=Math.round(sc.easy?40+rng()*30:90+rng()*150);out.push({k,m,dur,cause:pick(rng,sc.causes||FAULTS),done:false});m+=dur;}}});
  return out.sort((a,b)=>a.m-b.m);
}
// 11 kV faults (overhead ones may be transient and auto-reclose) and transient 33 kV trips. A separate
// random stream keeps the existing fault times unchanged, and the daily challenge is still the same for everyone.
function genLvFaults(seed,sc,risk){if(!LV_ON||!sc.faults)return[];
  const rng=rngFrom(seed^0x2c1b3c6d),mult=m=>{let k=1;risk.forEach(w=>{if(m>=w.start&&m<w.end)k=Math.max(k,w.mult);});return k;};
  let integ=0;for(let m=START+20;m<END;m++)integ+=mult(m);
  const comps=[];PIDS.forEach(p=>LF[p].forEach((v,i)=>comps.push({k:'lv:'+p+i,w:LF_OH[p][i]?3:1,oh:!!LF_OH[p][i]})));
  PIDS.filter(p=>PR[p].fd).forEach(p=>comps.push({k:'ar:'+p,w:2,oh:true}));
  const W=comps.reduce((a,c)=>a+c.w,0),tot=sc.faults*2.2,out=[];
  comps.forEach(c=>{for(let m=START+20;m<END;m++){if(rng()<tot*c.w/W*mult(m)/integ){
    if(c.k.startsWith('ar:'))out.push({k:c.k,m,dur:0,cause:pick(rng,sc.ohCauses||OH_CAUSES),done:false});
    else{const tr=c.oh&&rng()<.6,dur=Math.round(sc.easy?40+rng()*30:50+rng()*100);out.push({k:c.k,m,dur,sec:rng()<.5&&!sc.easy?0:1,tr,cause:pick(rng,c.oh?sc.ohCauses||OH_CAUSES:CABLE_CAUSES),done:false});if(!tr)m+=dur+PATROL;}}}});
  return out;}
// 33/11 kV transformer faults at the substations (control room, not the easy shift). Own random stream too.
const PT_CAUSES=['Buchholz relay alarm and trip','Transformer differential protection operated','Tap changer fault','Low oil level alarm and trip'];
function genPtFaults(seed,sc,risk){if(!LV_ON||!sc.faults||sc.easy||sc.comms)return[];
  const rng=rngFrom(seed^0x7f4a7c15),out=[],subs=sc.mesh?['hw','ml','rv','js','kc']:['hw','ml','rv','js'],tot=sc.faults*.2,n=END-START-80;
  subs.forEach(p=>{for(let m=START+40;m<END-40;m++){if(rng()<tot/subs.length/n){const dur=Math.round(90+rng()*90);out.push({k:'pt:'+p,m,dur,cause:pick(rng,PT_CAUSES),done:false});m+=dur;}}});
  return out;}
const spanOf=k=>{const v=SCENARIOS[k]||{};return{start:v.start!=null?v.start:CFG.start,end:v.end!=null?v.end:CFG.end};};
const runText=()=>{const r=Math.round((END-START)/CFG.rate/60*2)/2;return `Shift runs ${fmtT(START)}–${END>=1440?'24:00':fmtT(END)}, about ${Math.floor(r)}${r%1?'½':''} minutes at 1×.`;};
const zeroD=()=>({solar:0,wind:0,bchg:0,bdis:0,chp:0,dsr:0});
function newGame(key,o){GFX.intro=false;o=o||{};
  const sc=SCENARIOS[key],date=todayUK(),daily=mode==='daily'&&!sc.noBoard;applySvc(sc);
  ({start:START,end:END}=spanOf(key));
  const seed=o.seed!=null?o.seed:daily?hashStr(date+'|'+key+'|'+CFG.salt):((Math.random()*2**31)|0);
  const rng=rngFrom(seed),b=sc.build(rng),surgeK=sc.surge ? .85+.3*rng() : 1;
  const N={d:makeNoise(rng,15),c1:makeNoise(rng,25),c2:makeNoise(rng,6),w1:makeNoise(rng,40),w2:makeNoise(rng,5)};
  PIDS=sc.mesh?['hw','ml','rv','js','kc']:['hw','ml','rv','js'];ITIDS=sc.mesh?['hm','mr','rj','mk','rk']:['hm','mr','rj'];LKIDS=GAME==='cr'&&sc.links?['hm','mr','rj']:[];VFI=sc.vfi||[1,2];
  const share=sc.shares||{hw:.30,ml:.20,rv:.25,js:.25};
  {const D=sc.derate||1;R=Math.round(60*D);Object.values(PR).forEach(P=>{if(P.fr0==null){P.fr0=P.fr;P.tie0=P.tie;}if(P.fr0!=null)P.fr=Math.round(P.fr0*D);if(P.tie0!=null)P.tie=Math.round(P.tie0*D);});
   Object.values(ITS).forEach(t=>{if(t.r0==null)t.r0=t.r;t.r=Math.round(t.r0*D);});
   // Your Gatekeeper network: transformers rated from what was built there
   if(sc.txR)R=sc.txR;if(sc.prRate)Object.entries(sc.prRate).forEach(([p,m])=>{if(PR[p]&&PR[p].fr!=null)PR[p].fr=Math.round(PR[p].fr*m);});}
  const sched=o.dc?[]:genFaults(rng,sc,b.risk).concat(genLvFaults(seed,sc,b.risk),genPtFaults(seed,sc,b.risk),b.sched||[]).sort((a,b)=>a.m-b.m),dv=sc.demand.map(x=>x[1]);
  S={key,sc,mode,date,seed,surgeK,t:START-60,dmin:Math.min(...dv),dmax:Math.max(...dv),
    events:b.events.map(e=>({...e,fired:false,noticed:false})),cutout:b.cutout?{...b.cutout,fired:false,done:false}:null,
    risk:b.risk,sched,N,commsPlan:(b.comms||[]).map(c=>({...c,done:false,back:false})),comms:{},commsSnap:{},rng2:rngFrom(seed^0x5bd1e995),rngE:rngFrom(seed^0x6a09e667),rngC:rngFrom(seed^0x3c6ef372),flood:b.flood?{...b.flood,warned:false,near:false,arrived:false,live:null,receded:false}:null,notes:(b.notes||[]).map(n=>({...n,done:false})),cordon:b.cordon?{...b.cordon}:null,roads:b.roads||null,wxNow:null,
    tx:[0,1,2].map(()=>({temp:60,out:null,em:0,sh:0,L:0,flow:0})),
    share,lf:Object.fromEntries(Object.keys(LF).map(p=>[p,LF[p].map(()=>true)])),nop:Object.fromEntries(Object.keys(LF).map(p=>[p,LF[p].map(()=>false)])),lk:{hm:false,mr:false,rj:false},
    mid:Object.fromEntries(Object.keys(LF).map(p=>[p,LF[p].map(()=>true)])),lff:Object.fromEntries(Object.keys(LF).map(p=>[p,LF[p].map(()=>null)])),pt:Object.fromEntries(Object.keys(LF).map(p=>[p,{closed:true,fault:null}])),
    mgu:LV_ON?MG_FLEET.map((f,j)=>({n:j+1,sz:f.sz,cap:f.cap,site:null,conn:false,pend:false})):[],mgPick:'S',trial:0,recloses:0,vfLoad:0,fd:Object.fromEntries(PIDS.map(p=>[p,{brk:!!PR[p].fd,inc:!!PR[p].fd,fault:null}])),
    tie:Object.fromEntries(PIDS.map(p=>[p,{closed:false}])),
    it:Object.fromEntries(ITIDS.map(k=>[k,{closed:!!ITS[k].nc,fault:null}])),
    ov:{},edL:{},flows:{},alarms:{},bb:null,bs:{'12':{closed:true},'23':{closed:true}},bsf:{'12':0,'23':0},isl:{},islands:[],inj:{kn:0,fm:0},parMin:0,
    sup:Object.fromEntries(PIDS.map(p=>[p,'bc'])),pn:Object.fromEntries(PIDS.map(p=>[p,0])),wB:Object.fromEntries(PIDS.map(p=>[p,1])),spare:{kn:65,fm:60},
    manual:{},armed:{},act:{},autoP:{},manP:{},called:{},fail:{},allow:{},allowLogged:{},
    soc:sc.soc0,op:null,sel:null,cust:{ci:0,cml:0,si:0,off:{}},crews:Array.from({length:sc.crews||3},(_,j)=>j+1).map(n=>({n,x:DEPOT.x,y:DEPOT.y,from:null,to:null,dep:0,arr:0,at:'depot',job:null})),crewJobs:0,parOk:0,vfPeak:0,gspOver:0,gspTrips:0,gspLoad:0,
    cost:{arm:0,use:0,short:0,curt:0,gen:0},insecureMin:0,overloadMin:0,trips:0,faults:0,incidents:0,ens:0,peakL:0,
    hist:[],full:[],marks:[],log:[],chain:[],dc:o.dc||null,running:false,paused:true,ended:false,silent:true,lost:null,emergOn:false,autoOn:false,tipShown:{}};
  SERVICES.forEach(s=>{S.manual[s.id]=0;S.armed[s.id]=0;S.act[s.id]=0;S.autoP[s.id]=0;S.manP[s.id]=0;S.called[s.id]=false;S.fail[s.id]=0;S.allow[s.id]=s.allow||0;});
  const c0=comps(S.t,false),L0=Math.abs(PIDS.reduce((a,p)=>a+netP(c0,p,zeroD()),0))/3/R;S.tx.forEach(t=>t.temp=20+100*L0*L0);
  if(sc.init)sc.init(S);
  if(S.rngE()<.4&&!o.dc)S.falseAl={m:START+60+Math.floor(S.rngE()*Math.max(1,END-START-150)),done:false};// a false RTU trip alarm, on some shifts
  buildMimic();gkRemoteDraw();
  for(let i=0;i<60;i++)step();
  S.silent=false;S.alarms={};S.cost={arm:0,use:0,short:0,curt:0,gen:0};S.insecureMin=0;S.overloadMin=0;S.peakL=0;S.ens=0;S.cust={ci:0,cml:0,si:0,off:{},pri:0,pmin:{}};S.loss=[];S.lossOpen={};S.cp={};S.crewJobs=0;S.trial=0;S.isoMin=0;S.recloses=0;S.parOk=0;S.calls=[];S.callQ=[];S.callN=0;S.tele={};S.polls=[];S.callRing=-99;S.vfPeak=0;S.gspOver=0;S.gspTrips=0;S.log=[];S.full=[];S.marks=[];S.chain=[];queued=[];
  logE(START,`Shift starts. ${sc.when}: ${sc.blurb}`,'info');
  if(daily)logE(START,`Today's challenge (${fmtDate(date)}): everyone gets the same weather and fault times.`,'info');
  S.events.filter(e=>e.planned).forEach(e=>logE(START,e.fd?`Notice: ${PR[e.fd].name} feeder planned outage ${fmtT(e.start)}–${fmtT(e.end)}. Field staff will open both ends of it at ${fmtT(e.start)}, so move ${PR[e.fd].name} and anything fed through it beforehand.`:`Notice: T${e.tx+1} planned outage ${fmtT(e.start)}–${fmtT(e.end)}. Field staff will switch it out; you restore it afterwards.`,'warn'));
  if(S.mode==='career'&&HANDOVER[key])logE(START,`Handover from ${HANDOVER[key].from}: ${HANDOVER[key].text}`,'info');
  if(S.flood)logE(START,`Flood watch: the River Ohm is high and still rising. The 11 kV switchgear at ${PR[S.flood.p].name} is in the basement. A flood warning will follow if the water keeps coming up.`,'warn');
  S.risk.forEach(w=>logE(START,`Weather warning: ${w.label.toLowerCase()} ${fmtT(w.start)}–${fmtT(w.end)}. Faults are ${w.mult}× more likely.`,'warn'));
  $('scnLabel').innerHTML=esc(sc.title+' · Blackout Canyon 33 kV')+(daily?` <span class="mode-tag">Daily ${esc(fmtDate(date))}</span>`:'');
  $('dayLabel').textContent=sc.when;
  {const w=$('wx');if(w)w.className='wx wx-'+(sc.wxAt?wxAtNow(START):wxOf(key));}
  hideBanner();hideTip();lastSky='';lastInsp='';closeSheet();applyZoom();render(true);
}

// A late evening surge (EV charging) on top of the demand curve: rises steeply to its peak, then tails off.
// The look-ahead only sees the fraction 'seen' of it. S.surgeK varies its size from day to day.
function surgeMW(h){const u=S.sc.surge;if(!u||h<=u.start||h>=u.end)return 0;
  const f=h<u.peak?Math.pow((h-u.start)/(u.peak-u.start),2.2):1-Math.pow((h-u.peak)/(u.end-u.peak),1.3);return u.mw*(S.surgeK||1)*f;}
function comps(m,fc){
  const h=m/60,sc=S.sc,N=S.N;
  let demand=interp(sc.demand,clamp(h,0,24));if(!fc)demand*=1+.025*N.d(m);
  if(sc.surge)demand+=surgeMW(h)*(fc?sc.surge.seen:1);
  let solar=0;const f=(h-sc.solar.start)/(sc.solar.end-sc.solar.start);
  if(sc.solar.peak>0&&f>0&&f<1){const clear=sc.solar.peak*Math.pow(Math.sin(Math.PI*f),1.4);const red=sc.solar.cloud*(fc?1:1+.7*N.c1(m)+.3*N.c2(m));solar=Math.max(0,clear*(1-red));}
  if(sc.dark)sc.dark.forEach(w=>{if(h>w.from&&h<w.to)solar*=1-w.k*clamp(Math.min((h-w.from)*4,(w.to-h)*4),0,1);});
  if(sc.pickup)sc.pickup.forEach(w=>{if(h>=w.from&&h<w.to)demand*=1+w.k*clamp(Math.min((h-w.from)*15,(w.to-h)*15),0,1);});
  const fk=sc.boost?sc.boost(h):null;
  let wind=0;if(sc.wind.mean>0){wind=sc.wind.mean+sc.wind.var*N.w1(m);if(!fc)wind+=4*N.w2(m);wind=clamp(wind,0,60);}
  if(!fc&&S.dc){const w=(o,ramp)=>o&&m>=o.from&&m<o.to?clamp(Math.min((m-o.from)/ramp,(o.to-m)/ramp),0,1):0,G=S.dc.gens||{};
    demand*=1+.12*w(S.dc.cold,10);solar*=1-w(G.solar,1);wind*=1-w(G.wind,1);}
  if(!fc&&S.cutout&&m>=S.cutout.start&&m<S.cutout.end){const k=Math.min(1,(m-S.cutout.start)/4,(S.cutout.end-m)/10);wind*=1-clamp(k,0,1);}
  return{demand,solar,wind,fk};
}
function netP(c,p,a){let v=dem(c,p);
  if(p==='hw')v+=-a.dsr+a.bchg-a.bdis;
  if(p==='ml')v+=-(c.solar-a.solar);
  if(p==='rv')v+=-(c.wind-a.wind)-a.chp;
  return v;}
function availability(c,m){if(NOGEN())return zeroD();const a={solar:c.solar,wind:c.wind,bchg:S.soc<SOC_MAX-.3?SV.bchg.cap:0,bdis:S.soc>.3?Math.min(SV.bdis.cap,S.soc*60):0,chp:SV.chp.cap,dsr:SV.dsr.cap};
  SERVICES.forEach(s=>{if(s.gen&&S.allow[s.id]<=0)a[s.id]=0;if(S.fail[s.id]>m)a[s.id]=0;});return a;}
function spareOf(k,m){const sc=S.sc,nb=(sc.nb&&sc.nb[k])||NBS[k];let sh;
  if(sc.nbShape==='solar'){const h=m/60,f=(h-sc.solar.start)/(sc.solar.end-sc.solar.start);sh=f>0&&f<1?Math.pow(Math.sin(Math.PI*f),1.4):0;}
  else sh=(interp(sc.demand,clamp(m/60,0,24))+.5*surgeMW(m/60)-S.dmin)/(S.dmax-S.dmin);
  return nb.base-nb.dip*sh;}

/* ---------- Shift debrief: every point lost, with the reason ---------- */
// Losses of the same kind on the same thing within a couple of minutes join into one episode.
function lose(m,k,r,l,pts){if(S.silent||!(pts>0))return;const o=S.lossOpen||(S.lossOpen={});let e=o[k];
  if(!e||m>e.to+2){e=o[k]={k,r,l,from:m,to:m,pts:0};(S.loss||(S.loss=[])).push(e);}e.to=m;e.pts+=pts;}
// why half sx of 11 kV feeder p,i is off supply
function offWhy(p,i,sx,sup){const f=S.lff&&S.lff[p]&&S.lff[p][i],fn=`${lfName(p,i)} (${PR[p].name})`;
  if(f){if(S.tele&&S.tele[p+i])return{k:'lvcall:'+p+i,r:'lvcall',l:`Trip on the ${fn} not yet reported by the RTU`};if(!f.found)return{k:'lvfind:'+p+i,r:'lvfind',l:`Fault not yet found on the ${fn}`};
    if(sx===f.sec)return{k:'lvrep:'+p+i,r:'repair',l:`Faulted half of the ${fn} under repair`};
    return{k:'lvh:'+p+i,r:f.sec===1?'lvnear':'lvfar',l:`Healthy half of the ${fn} left off`};}
  if(!subOn(p,sup)){const fd=S.fd[p]&&S.fd[p].fault;return{k:'sub:'+p,r:fd?(fd.planned?'sub_plan':'sub_fd'):'sub',l:`${PR[p].name} off supply`};}
  if(!ptOn(p)){const f=S.pt[p].fault;return{k:'pt:'+p,r:f&&!f.ready?'pt_fault':'pt',l:f&&!f.ready?`${PR[p].name} transformer fault`:`${PR[p].name} transformer left off`};}
  return{k:'lvoff:'+p+i,r:'lvoff',l:`${ucfirst(lfName(p,i))} at ${PR[p].name} left off`};}
function logE(m,text,lvl){if(DC_HOOK)DC_HOOK('log',m,text,lvl);S.log.unshift({m,text,lvl});if(S.log.length>60)S.log.pop();logDirty=true;}
function mark(m,type,label){if(!S.silent)S.marks.push({m,type,label});}
// a breaker trip or auto-reclose, shown on the alarm list until it's acknowledged
function alEv(m,kind,name,sel,note){if(S.silent)return;if(kind==='trip'&&sel)GFX.arc.push(sel);const id='ev'+(S.alEvN=(S.alEvN||0)+1);S.alarms[id]={id,ev:kind,lvl:kind,name,sel:sel||'',note:note||'',since:m,L:0,ack:false};}
function queueAlert(text,lvl,pause,find){if(!S.silent)queued.push({text,lvl,pause,m:S.t,find});}
// Switching incidents: one is allowed per shift, a second ends it. In a career they also add up across shifts:
// the third brings a written warning, the fourth gets you sacked and the career starts again from nothing.
const clip=(t,n)=>t.length<=n?t:t.slice(0,t.lastIndexOf(' ',n-1)).replace(/[,;:–-]+$/,'')+'…';
const INC_SHIFT=2,CAREER_WARN=3,CAREER_SACK=4;
function incident(m,msg,el,rr){S.incidents++;
  lose(m,'inc'+S.incidents,rr||(/for more than/.test(msg)?'par':/mobile generator/.test(msg)?'inc_mg':/before (its|it was)|onto (the faulted|its fault)|still working/.test(msg)?'inc_early':'oop'),'Switching incident: '+msg.split(/\. /)[0].replace(/\.$/,''),INCIDENT_PTS);S.chain.push('a switching incident');mark(m,'incident','Incident');logE(m,'Switching incident: '+msg,'alarm');queueAlert('Switching incident: '+msg+(S.tut||S.incidents>=INC_SHIFT?'':' One more switching incident this shift and you will be stood down.'),'alarm',true);play('incident');fx(el);
  if(S.tut||S.silent)return;
  let sacked=false;if(S.mode==='career'){const c=career();c.errs=(c.errs||0)+1;(c.errLog=c.errLog||[]).push({k:S.key,m,t:clip(msg.split(/\. /)[0].replace(/\.$/,''),190)});c.errLog=c.errLog.slice(-6);
    if(c.errs>=CAREER_SACK){sacked=true;S.sacked={log:c.errLog.slice(),errs:c.errs};saveCareer({stars:{},ach:{},best:{},errs:0,errLog:[],gen:(c.gen||0)+1});if(syncGet())syncQuiet();}
    else{saveCareer(c);if(syncGet())syncQuiet();if(c.errs===CAREER_WARN)S.letterDue={kind:'warn',log:c.errLog.slice(),errs:c.errs};}}
  if(sacked||S.incidents>=INC_SHIFT)standDown(m,sacked);else if(S.letterDue){const L=S.letterDue;S.letterDue=null;S.paused=true;showLetter(L.kind,L);}}
// Letters from Watts Up: a written warning after the third career switching error, dismissal after the fourth
const LETTER_FROM={name:'Rhea Sistor',role:'Head of Network Operations'};
function letterHtml(kind,D){const nm=getName()||'Control Engineer',date=fmtLong(todayUK()),log=(D&&D.log)||[],n=(D&&D.errs)||log.length;
  const items=log.length?`<ol class="lt-list">${log.slice(-n).map(e=>`<li><b>${esc((SCENARIOS[e.k]||{}).title||'A shift')}, ${fmtT(e.m)}:</b> ${esc(e.t)}.</li>`).join('')}</ol>`:'';
  const ref=(kind==='warn'?'HR/FWW/':'HR/DIS/')+String(Date.now()).slice(-5);
  const body=kind==='warn'?`<p class="lt-subj">Final written warning: switching errors</p>
    <p>I am writing to you about your conduct in the Blackout Canyon control room. Our records show that you have now made <b>three switching errors</b> during your career with us:</p>${items}
    <p>Switching errors put our customers, our field staff and the network at risk, and they are taken very seriously. This letter is a <b>formal final written warning</b>, and it will stay on your record.</p>
    <p><b>One more switching error at any point in your career will result in your dismissal.</b> If that happens, your career record, including your stars, rank and achievements, will be cleared and you will have to start again from Shift 1.</p>
    <p>Before every operation, please read the switching pop-up carefully: check what the switch will parallel or close onto, whether the repair is finished, and which route to open first. If you are unsure, stop and think. Nobody has ever been disciplined for taking an extra minute.</p>`
   :`<p class="lt-subj">Notice of dismissal</p>
    <p>Further to my final written warning, I am sorry to tell you that you have made a <b>fourth switching error</b>:</p>${items}
    <p>As you were warned, this means your employment as a control engineer at Blackout Canyon is <b>terminated with immediate effect</b>. Your career record, including your stars, rank and achievements, has been cleared.</p>
    <p>You are welcome to reapply. Your new career starts from Shift 1 with a clean record.</p>`;
  return `<div class="lt-paper" role="document"><header class="lt-head"><div class="lt-brand">${LOGO}<div><b>Watts <span>Up</span></b><small>Electricity Distribution</small></div></div>
    <address>Watts Up House<br>1 Circuit Way<br>Blackout Canyon BC1 33K<br>control@wattsupelectricity.co.uk</address></header>
    <div class="lt-meta"><span>Our ref: ${ref}</span><span>${esc(date)}</span></div><p class="lt-conf">Private and confidential</p>
    <p class="lt-to">${esc(nm)}<br>Control Engineer<br>Blackout Canyon Control Room</p>
    <p>Dear ${esc(nm)},</p>${body}
    <p>Yours sincerely,</p><p class="lt-sig">${LETTER_FROM.name}</p><p class="lt-signame">${LETTER_FROM.name}<br>${LETTER_FROM.role}</p>
    <footer class="lt-foot">Watts Up Electricity Distribution Ltd · Keeping the lights on. Mostly.</footer></div>`;}
function fmtLong(d){const[y,mo,da]=d.split('-').map(Number);return new Date(Date.UTC(y,mo-1,da)).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});}
let letterNow=null;
function showLetter(kind,D){letterNow={kind,D};if(kind==='reg'){let el=$('letter');if(!el){el=document.createElement('div');el.id='letter';el.className='letter-wrap';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);}
    el.setAttribute('aria-label',`Ofwatt's letter on week ${D.w}`);el.innerHTML=`<div class="letter-in">${regLetterHtml(D)}<div class="lt-btns"><button type="button" class="btn primary big" data-letter-ok>Back to the results</button></div></div>`;el.hidden=false;el.scrollTop=0;play('ok');const b=el.querySelector('[data-letter-ok]');if(b)b.focus({preventScroll:true});return;}let el=$('letter');if(!el){el=document.createElement('div');el.id='letter';el.className='letter-wrap';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);}
  el.setAttribute('aria-label',kind==='warn'?'Final written warning':'Notice of dismissal');
  el.innerHTML=`<div class="letter-in">${letterHtml(kind,D)}<div class="lt-btns">${kind==='warn'?'<button type="button" class="btn primary big" data-letter-ok>I understand</button>'
    :'<button type="button" class="btn" data-letter-ok>See the shift results</button><button type="button" class="btn primary big" data-letter-restart>Start my new career</button>'}</div></div>`;
  el.hidden=false;el.scrollTop=0;play(kind==='warn'?'warn':'lost');const b=el.querySelector('[data-letter-ok]');if(b)b.focus({preventScroll:true});}
function closeLetter(){const el=$('letter');if(el)el.hidden=true;const k=letterNow&&letterNow.kind;letterNow=null;if(k==='warn'&&S&&!S.ended&&S.running){S.paused=false;render(true);}}
function standDown(m,sacked){if(S.ended)return;queued=[];hideBanner();
  S.lost={m,kind:sacked?'sacked':'inc',why:sacked?'your fourth switching error of your career':'a second switching incident this shift'};
  mark(m,'lost',sacked?'Sacked':'Stood down');lose(m,'lost','inc2',sacked?'Dismissed after a fourth switching error':'Stood down after a second switching incident',(END-m)*10+5000);
  logE(m,sacked?'Control has relieved you of duty: that was your fourth switching error, so you have been dismissed.':'Control has stood you down for the rest of the shift after a second switching incident.','alarm');play('lost');endShift();}
function openEdge(id){const[t,k]=id.split(':');if(t==='bs')S.bs[k].closed=false;else if(t==='bc')S.fd[k].brk=false;else if(t==='in')S.fd[k].inc=false;else if(t==='tie')S.tie[k].closed=false;else if(t==='it')S.it[k].closed=false;else if(t==='lk')S.lk[k]=false;}
const isClosed=id=>{const[t,k]=id.split(':');return t==='bs'?S.bs[k].closed:t==='bc'?S.fd[k].brk:t==='in'?S.fd[k].inc:t==='tie'?S.tie[k].closed:t==='lk'?!!S.lk[k]:S.it[k].closed;};
const fdOn=p=>{const f=S.fd[p];return !!PR[p].fd&&f.brk&&f.inc&&!f.fault;};
/* ---------- 11 kV faults: fault finding, auto-reclose, mobile generators ---------- */
const lfName=(p,i)=>`${LFN[p][i]} 11 kV feeder`;
const custOf=(p,i,s)=>Math.round(CUST_TOTAL*S.share[p]*LF[p][i]*SECF[s]);
// the device that puts supply onto half s of feeder p,i
function srcDev(p,i,s){const src=secFeed(p,i,s);if(src===null||src==='mgn'||(src==='mg'&&mgLv(p,i)))return null;
  if(src===p&&S.lf[p][i])return 'lf:'+p+i;if(src==='vf')return 'nop:'+p+i;if(src==='mg')return 'mg:'+p+i;
  const l=linkOf(p,i);return l?'lk:'+l.k:null;}
function tripDev(k){const[t,id]=k.split(':');
  if(t==='lf'){const[p,i]=lfP(id);S.lf[p][i]=false;}else if(t==='nop'){const[p,i]=lfP(id);S.nop[p][i]=false;}
  else if(t==='lk')S.lk[id]=false;else if(t==='mg'){const u=mgAt(id);if(u)u.conn=false;}}
function ptHow(p){const o=[];if(LKIDS.some(k=>LINKS[k].a[0]===p||LINKS[k].b[0]===p))o.push('11 kV links');if(VF_ON&&VFI.length)o.push('Volt Face backfeeds');o.push('mobile generators');
  return `Open the feeder breakers, then restore what you can from the far ends with ${o.join(', ').replace(/, ([^,]*)$/,' or $1')}.`+(LV_ON?' A mobile generator can also go on the LV at each feeder\'s first-half substations.':'');}
function farOpts(p,i){const o=[];if(VF_ON&&VFI.includes(i))o.push('the Volt Face backfeed');if(linkOf(p,i))o.push('the 11 kV link');o.push('a mobile generator');return o.join(', ').replace(/, ([^,]*)$/,' or $1');}
function locate(m,p,i,sec,how){const f=S.lff[p][i];if(!f||f.found)return;f.found=true;f.sec=sec;f.until=ptwOn()?null:m+f.dur;mark(m,'xfer','Fault found');
  const nxt=sec===1?(S.lf[p][i]?`The first half is back on. Keep the mid-point switch open until the repair is done.`:`Keep the mid-point switch open and close the breaker at ${PR[p].name} to restore the first half.`)+` Send a mobile generator to connect to the LV on the second half and its customers are back in about ${MG_CONN} minutes, before the repair is done.`:`Keep the mid-point switch open. The second half can be restored from the far end with ${farOpts(p,i)}.`+(LV_ON?` For the first half, send a mobile generator to connect to the LV at its substations: those customers are back in about ${MG_CONN} minutes, before the repair is done.`:'');
  const rep=f.until!=null?`Repair expected by ${fmtT(f.until)}.`:`The repair takes about ${f.dur} min once it starts: isolate the ${SECN[sec].replace(/ \(.*/,'')} and issue a permit to work from the feeder's pop-up.`;
  const s=`${how} The fault on the ${lfName(p,i)} at ${PR[p].name} is in the ${SECN[sec]}. ${rep} ${nxt}`;
  logE(m,s,'ok');queueAlert(s,'ok',false);play('ok');}
// Protection: a half with an unrepaired fault cannot stay energised. Trips whatever is feeding it, and uses
// what held and what tripped to locate the fault.
function checkLv(m,opK){if(!LV_ON||!S.lff)return;
  PIDS.forEach(p=>LF[p].forEach((v,i)=>{const f=S.lff[p][i];if(!f)return;
    for(let g=0;g<3;g++){const d=srcDev(p,i,f.sec);if(!d)break;const live=[0,1].filter(s=>srcDev(p,i,s)===d);tripDev(d);
      if(opK){S.trial++;lose(m,'trial:'+p+i,'trial',`Closed the ${devName(d)} onto a fault`,TRIAL_PTS);mark(m,'trip','Closed onto fault');const s=`The ${devName(d)} tripped straight away: it was closed onto the fault on the ${lfName(p,i)} at ${PR[p].name}.`;logE(m,s,'alarm');alEv(m,'trip',ucfirst(devName(d)),d,'closed onto fault');queueAlert(s,'alarm',false);play('fault');fx(elOf(d));}
      else if(f.start!==m){const s=`The ${devName(d)} tripped: supply came back onto the faulted ${lfName(p,i)} at ${PR[p].name}.`;logE(m,s,'alarm');alEv(m,'trip',ucfirst(devName(d)),d,'onto fault');queueAlert(s,'alarm',false);play('trip');}
      if(live.length===1)locate(m,p,i,live[0],'Protection operated on that half only.');}
    if(!f.found&&!midOn(p,i)){const lv=[0,1].filter(s=>secFeed(p,i,s)!==null);if(lv.length===1)locate(m,p,i,1-lv[0],`The ${lv[0]?'second':'first'} half is holding on load.`);}}));}
function stepLv(m){if(!LV_ON)return;
  if(S.sc.easy)PIDS.forEach(p=>{if(S.fd[p].fault&&S.sup[p]==='off')S.isoMin++;});// easy shifts: a substation left off while its feeder is out
  PIDS.forEach(p=>LF[p].forEach((v,i)=>{const f=S.lff[p][i];if(!f)return;
    if(S.sc.easy&&f.found&&f.sec===1&&secFeed(p,i,0)===null)S.isoMin++;// easy shifts: minutes the healthy near half is left off
    const t0=f.hid?f.seen:f.start;if(!f.found&&t0!=null&&m>=t0+PATROL)locate(m,p,i,f.sec,'Line patrol has found the fault.');
    else if(f.found&&f.until!=null&&m>=f.until&&f.ptw==='issued'){f.ptw='done';const s=`The ${lfName(p,i)} at ${PR[p].name} has been repaired. Cancel the permit to work so the crew removes the earths, then restore it.`;logE(m,s,'ok');queueAlert(s,'ok',true);play('ok');}
    else if(f.found&&f.until!=null&&m>=f.until&&!f.ptw){S.lff[p][i]=null;const off=secOff(p,i).length;const s=`The ${lfName(p,i)} at ${PR[p].name} has been repaired.`+(off?` Close ${!S.lf[p][i]?'its breaker':''}${!S.lf[p][i]&&!midOn(p,i)?' and ':''}${!midOn(p,i)?'its mid-point switch':''}${S.lf[p][i]&&midOn(p,i)?'whatever fed it':''} to restore everyone.`:'');logE(m,s,'ok');queueAlert(s,'ok',false);play('ok');}}));
  // mobile generators: trip on overload
  (S.mgu||[]).forEach(u=>{if(!u.conn)return;const[p,i]=lfP(u.site),sn=siteFn(u.site),nr=u.site.endsWith('n');
    if(genClash(u)){u.conn=false;S.trips++;mark(m,'trip','Generator trip');const s=`The mobile generator at ${sn} (${PR[p].name}) tripped: supply came back onto its section from ${PR[p].name}. Customers there are back on from the substation.`;logE(m,s,'warn');alEv(m,'trip',`Mobile generator at ${LFN[p][i]}`,'mg:'+u.site,'supply returned');queueAlert(s,'warn',false);play('trip');return;}
    const ld=srcMW(p,i,mgSrc(u.site));
    if(ld>u.cap+.05){u.conn=false;S.trips++;mark(m,'trip','Generator trip');const s=`The mobile generator at ${sn} (${PR[p].name}) tripped on overload: the ${mgName(u)} was asked for ${ld.toFixed(1)} MW. ${nr?'Swap it for a bigger one.':'Send a bigger one, or open the mid-point switch so it only carries the second half, then reconnect it.'}`;logE(m,s,'alarm');alEv(m,'trip',`Mobile generator at ${LFN[p][i]}`,'mg:'+u.site,'overload');queueAlert(s,'alarm',true);play('trip');fx('mgg_'+u.site);}});}
// an operation that makes two different supplies meet on one 11 kV feeder through the mid-point switch or a generator
// a connected generator that has another supply put onto what it feeds
function genClash(u){const[p,i]=lfP(u.site);if(!u.site.endsWith('n'))return lvConflict(p,i)==='gen';
  return !!((S.lf[p][i]&&subLv(p))||(midOn(p,i)&&farSrc(p,i)!==null));}
function lvConflict(p,i){const near=S.lf[p][i]&&subLv(p),far=farSrc(p,i),g=mgOn(p,i),vf=VF_ON&&VFI.includes(i)&&S.nop[p][i],l=linkOf(p,i),lk=l&&S.lk[l.k]&&S.lf[l.q][l.j]&&midOn(l.q,l.j)&&subLv(l.q);
  if(g&&(vf||lk||(near&&midOn(p,i))))return 'gen';
  if(near&&far&&midOn(p,i)){if(far==='vf')return 'vf';if(far!=='mg'&&grpOf(S.sup[p])!==grpOf(S.sup[far]))return 'grid';}
  return null;}
const elOf=id=>{const[t,k]=id.split(':');return t==='pt'?'ptg_'+k:t==='bs'?'bsg_'+k:t==='bc'||t==='in'?'fdg_'+k:t==='lf'?'lfb_'+k:t==='nop'?'nopb_'+k:t==='mid'?'midb_'+k:t==='mg'?'mgg_'+k:t==='lk'?'lkg_'+k:t==='tie'?'tieg_'+k:'itg_'+k;};

/* ---------- Customer calls and slow telemetry ---------- */
const callWho=(p,i)=>`${pick(S.rngC,ROADN)} ${pick(S.rngC,ROADS)}, ${LFN[p][i]}`;
const queueCall=(m,p,i,sx,txt,kind)=>S.callQ.push({m,p,i,sx,txt,kind});
// half sx of feeder p,i (n customers) has just lost supply: one to three of them ring in over the next few minutes
function callsFor(m,p,i,sx,n){if(!CALLS_ON||S.silent||!S.callQ)return;const r=S.rngC,k=Math.min(3,1+Math.floor(r()*.7+n/2500*r()));
  for(let j=0;j<k;j++)queueCall(m+2+Math.floor(r()*5)+j*2,p,i,sx,pick(r,CALL_TXT),'plain');
  const P=prioOf(p,i);if(P&&P.sec===sx)queueCall(m+3+Math.floor(r()*4),p,i,sx,HINT_PRIO[P.kind],'prio');}
// a trip the RTU hasn't reported yet: the alarm, its log entry and the line patrol all wait for it
function reveal(m,k,how){const T=S.tele[k];if(!T)return;delete S.tele[k];const[p,i]=lfP(k),f=S.lff[p][i];if(f)f.seen=m;
  const pre=how==='crew'?`The crew at ${PR[p].name} reports by radio: `:how==='comms'?`Comms to ${PR[p].name} are back, and the RTU has sent everything it missed. `:how==='poll'?`RTU at ${PR[p].name} polled. `:how==='op'?`Operating on the ${lfName(p,i)} showed that its breaker at ${PR[p].name} was already open. `:`The RTU at ${PR[p].name} has caught up. `;
  const s=pre+T.mk(m)+` It tripped at ${fmtT(T.m)}, ${m-T.m} min before ${how==='crew'?'anyone could see it':'the alarm came through'}.`;
  logE(m,s,'alarm');T.al.forEach(a=>alEv(m,...a));queueAlert(s,'alarm',true,k);play('fault');fx('lfb_'+k);}
function pollRtu(p){if(!S||S.ended||!CALLS_ON||!PR[p])return;if(S.polls.some(o=>o.p===p))return;
  if(commsOut(p)){logE(S.t,`No reply from the RTU at ${PR[p].name}: comms are down. Send a crew to see what's happening there.`,'warn');showBanner({m:S.t,text:`No reply from the RTU at ${PR[p].name}: comms are down.`,lvl:'warn'},'Send a crew to the substation: they can see and operate everything there.');play('warn');return;}
  S.polls.push({p,at:S.t});logE(S.t,`Polling the RTU at ${PR[p].name}.`,'info');play('click');render(true);}
function stepComms(m){if(!S.commsPlan||!S.commsPlan.length)return;
  S.commsPlan.forEach(c=>{const nm=PR[c.p].name;
    if(!c.done&&m>=c.from){c.done=true;S.comms[c.p]={until:c.to,cause:c.cause};commsSnap(c.p);mark(m,'fail','Comms lost');
      const s=`Comms lost to the ${nm} RTU (${c.cause.toLowerCase()}). Until about ${fmtT(c.to)} you can't see what's happening at ${nm}, and its breakers can only be operated by a crew on site. Customer calls will tell you who is off.`;
      logE(m,s,'alarm');alEv(m,'trip',`Comms to ${nm}`,'prim:'+c.p,'RTU offline');queueAlert(s,'alarm',true);play('warn');}
    if(c.done&&!c.back&&m>=c.to){c.back=true;delete S.comms[c.p];delete S.commsSnap[c.p];mark(m,'xfer','Comms back');
      const ks=Object.keys(S.tele).filter(k=>k.slice(0,2)===c.p);const s=`Comms to the ${nm} RTU are restored. You can see and operate ${nm} from here again.`+(ks.length?'':' Nothing changed there while it was out of contact.');
      logE(m,s,'ok');queueAlert(s,'ok',false);play('ok');ks.forEach(k=>reveal(m,k,'comms'));}});
  Object.keys(S.comms).forEach(p=>{if(crewOnSite(p)){commsSnap(p);Object.keys(S.tele).filter(k=>k.slice(0,2)===p).forEach(k=>reveal(m,k,'crew'));}});}
// what control last knew about a substation it can't see: its state when comms were lost, or the last crew report
function commsSnap(p){S.commsSnap[p]={lf:[...S.lf[p]],lff:S.lff[p].map(x=>x),mid:[...S.mid[p]],nop:[...S.nop[p]],pt:{...S.pt[p]},inc:S.fd[p]?S.fd[p].inc:true};}
function stepCalls(m){if(!CALLS_ON)return;
  S.polls=S.polls.filter(o=>{if(o.at>m)return true;const ks=Object.keys(S.tele).filter(k=>k.slice(0,2)===o.p);
    if(ks.length)ks.forEach(k=>reveal(m,k,'poll'));else logE(m,`RTU at ${PR[o.p].name}: nothing new. Everything on the diagram is up to date.`,'info');return false;});
  Object.keys(S.tele).forEach(k=>{if(m>=S.tele[k].until)reveal(m,k,'late');});
  const due=S.callQ.filter(q=>q.m<=m).sort((a,b)=>a.m-b.m);if(!due.length)return;S.callQ=S.callQ.filter(q=>q.m>m);
  due.forEach(q=>{if(!PIDS.includes(q.p)||secFeed(q.p,q.i,q.sx)!==null)return;// back on before they got through
    const c={...q,m,id:++S.callN,who:callWho(q.p,q.i)};S.calls.unshift(c);if(S.calls.length>40)S.calls.pop();
    if(q.kind!=='plain')logE(m,`Customer call, ${c.who} (${PR[q.p].name}, ${q.sx?'second':'first'} half of the ${lfName(q.p,q.i)}): “${q.txt}”`,'warn');
    if(m-S.callRing>=3){S.callRing=m;play('ring');}});}
let lastCalls='';
function renderCalls(){const el=$('callBody');if(!el||!CALLS_ON)return;
  const all=S.calls||[],L=all.slice(0,CALL_MAX),live=c=>PIDS.includes(c.p)&&secFeed(c.p,c.i,c.sx)===null,n=all.filter(live).length;
  const h=L.length?`<ul class="call-list">${L.map(c=>{const on=!live(c),pend=(S.polls||[]).some(o=>o.p===c.p);
    return `<li class="call ${c.kind}${on?' done':''}"><div class="call-h"><span class="call-tm">${fmtT(c.m)}</span><span class="call-w">${esc(c.who)}</span><span class="call-s">${on?'Back on':`${esc(PR[c.p].name)} · ${c.sx?'second':'first'} half`}</span></div>
      <p class="call-q">“${esc(c.txt)}”</p>${on?'':`<div class="call-a"><button type="button" class="btn" data-sel="lf:${c.p}${c.i}" data-k="cs-${c.id}">Show feeder</button><button type="button" class="btn" data-poll="${c.p}" data-k="cp-${c.id}"${pend?' disabled':''}>${pend?'Polling…':`Poll ${esc(PR[c.p].name)} RTU`}</button></div>`}</li>`;}).join('')}</ul>${all.length>L.length?`<p class="fine">${nf(all.length)} calls so far this shift.</p>`:''}`
    :'<p class="empty">No calls. Customers ring in when their supply goes off. Some say what they saw or heard, which tells you which half of the feeder the fault is in.</p>';
  if(h!==lastCalls){lastCalls=h;const ae=document.activeElement,fk=ae&&el.contains(ae)&&ae.dataset?ae.dataset.k:null;el.innerHTML=h;callSeen=slideNew(el,callSeen);if(fk){const f=el.querySelector(`[data-k="${fk}"]`);if(f)f.focus();}}
  txt('callCount',n?String(n):'');setAttr($('callCount'),'class','al-count'+(n?' high':''));
  {const pc=$('pCalls');if(pc)pc.classList.toggle('ringing',L.some(c=>live(c)&&S.t-c.m<5));}}
// The diagram shows what the RTUs have reported: a trip that hasn't come through yet still shows the breaker closed.
function renderComms(){if(!cmxOn())return;PIDS.forEach(p=>{const g=$('cmx_'+p);if(!g)return;const out=commsOut(p),crew=out&&crewOnSite(p);showIf(g,out);if(!out)return;
  setAttr(g,'class','cmx'+(crew?' crew':''));txt('cmxt_'+p,crew?'CREW ON SITE':'NO COMMS');
  if(!crew){txt('pn_'+p,'net ? MW');txt('av_load_'+p,'? MW');txt('ps_'+p,'No comms');}});}
function seenAs(fn){const cp=S.comms?Object.keys(S.comms).filter(p=>S.commsSnap[p]&&!crewOnSite(p)):[];if(!cp.length)return seenAs0(fn);
  // a substation without comms shows what control last knew about it
  const sv=cp.map(p=>{const o={lf:S.lf[p],lff:S.lff[p],mid:S.mid[p],nop:S.nop[p],pt:S.pt[p],inc:S.fd[p]&&S.fd[p].inc},n=S.commsSnap[p];
    S.lf[p]=[...n.lf];S.lff[p]=[...n.lff];S.mid[p]=[...n.mid];S.nop[p]=[...n.nop];S.pt[p]={...n.pt};if(S.fd[p])S.fd[p].inc=n.inc;return[p,o];});
  try{return seenAs0(fn);}finally{sv.forEach(([p,o])=>{S.lf[p]=o.lf;S.lff[p]=o.lff;S.mid[p]=o.mid;S.nop[p]=o.nop;S.pt[p]=o.pt;if(S.fd[p])S.fd[p].inc=o.inc;});}}
function seenAs0(fn){const ks=S.tele?Object.keys(S.tele):[];if(!ks.length)return fn();
  const sv=ks.map(k=>{const[p,i]=lfP(k);return[p,i,S.lf[p][i],S.lff[p][i]];});sv.forEach(([p,i])=>{S.lf[p][i]=true;S.lff[p][i]=null;});
  try{return fn();}finally{sv.forEach(([p,i,a,b])=>{S.lf[p][i]=a;S.lff[p][i]=b;});}}

/* ---------- Flood (Christmas Day): rising water at one substation's 11 kV switchgear ---------- */
// The switchboard is live if its transformer feeds it, or a closed feeder breaker backfeeds it from the far end.
const floodLive=p=>(ptOn(p)&&subOn(p))||LF[p].some((v,i)=>S.lf[p][i]&&feedOf(p,i)!==null);
const floodOn=p=>{const T=S.pt[p];return !!(T&&T.fault&&T.fault.flood&&!T.fault.ready);};
function floodLevel(m){const F=S.flood;if(!F)return 0;const s=F.warn-90;if(m<=s)return 0;
  if(m<F.end)return Math.min(1.12,Math.pow((m-s)/(F.at-s),1.3));return Math.max(0,1.12*(1-(m-F.end)/90));}
function stepFlood(m){const F=S.flood;if(!F)return;const p=F.p,nm=PR[p].name;
  if(!F.warned&&m>=F.warn){F.warned=true;mark(m,'fail','Flood warning');
    const s=`Environment Agency flood warning: the River Ohm is rising fast. Water is expected to reach the 11 kV switchgear at ${nm} at about ${fmtT(Math.round(F.at/5)*5)}. If the switchboard is still live then, it will flash over and trip. Before that, move ${nm}'s feeders onto other supplies (the 11 kV links, the Volt Face backfeeds, a mobile generator), then open its feeder breakers and its transformer breaker so the switchboard is dead.`;
    logE(m,s,'alarm');queueAlert(s,'alarm',true);play('warn');}
  if(F.warned&&!F.near&&m>=F.at-30){F.near=true;const live=floodLive(p),s=`Flood update: the water at ${nm} is about 30 minutes from the switchgear.`+(live?' The switchboard is still live.':' The switchboard is dead and ready for it.');
    logE(m,s,live?'alarm':'ok');if(live){queueAlert(s,'alarm',true);play('alarm');}}
  if(!F.arrived&&m>=F.at){F.arrived=true;F.live=floodLive(p);const T=S.pt[p],ready=F.end+(F.live?90:30);
    if(F.live){let n=0;LF[p].forEach((v,i)=>[0,1].forEach(sx=>{if(secFeed(p,i,sx)===p)n+=custOf(p,i,sx);}));
      T.closed=false;LF[p].forEach((v,i)=>{S.lf[p][i]=false;});T.fault={until:ready,ready:false,label:'Flood water in the 11 kV switchgear',flood:true};
      S.trips++;S.incidents++;lose(m,'flood','flood',`Flood water reached the live switchgear at ${nm}`,INCIDENT_PTS);S.chain.push('flood water reaching live switchgear');mark(m,'incident','Flood trip');
      alEv(m,'trip',`${nm} 11 kV switchgear`,'pt:'+p,'flooded while live');
      const s=`Flood water reached the live 11 kV switchgear at ${nm}. It flashed over, and the transformer breaker and every feeder breaker there tripped${n?`: about ${nf(n)} customers are off`:''}. It has to be cleaned and tested once the water goes down, not before ${fmtT(ready)}. Restore what you can from the far ends.`;
      logE(m,s,'alarm');queueAlert(s,'alarm',true);play('incident');fx('ptg_'+p);}
    else{T.closed=false;T.fault={until:ready,ready:false,label:'Flooded: switchgear to be dried and tested',flood:true};mark(m,'xfer','Flood: switchgear dead');
      const s=`The flood water has reached the 11 kV switchgear at ${nm}, but it was dead, so nothing was damaged. It can go back in service once the water has gone and it has been dried and tested, at about ${fmtT(ready)}.`;
      logE(m,s,'ok');queueAlert(s,'ok',false);play('ok');}}
  if(F.arrived&&!F.receded&&m>=F.end){F.receded=true;logE(m,`The River Ohm is going down, and the water is out of the ${nm} basement. Engineers are drying and testing the switchgear.`,'info');}}
function renderFlood(){const F=S.flood,g=$('flood');if(!g)return;if(!F||!F.warned){g.setAttribute('hidden','');return;}g.removeAttribute('hidden');
  const lv=floodLevel(S.t),w=$('flood_w'),top=451-lv*(451-384);setAttr(w,'y',top.toFixed(1));setAttr(w,'height',(451-top).toFixed(1));
  const t=!F.arrived?`Water due ${fmtT(Math.round(F.at/5)*5)}`:!F.receded?'Flooded':floodOn(F.p)?`Testing until ${fmtT(S.pt[F.p].fault.until)}`:'Water gone';
  txt('flood_t',t);setAttr(g,'class','flood'+(F.arrived&&!F.receded?' in':!F.arrived&&S.t>=F.at-30?' near':''));}

/* ---------- Simulation step (one game minute) ---------- */
function step(){
  const m=S.t;
  S.tx.forEach((t,i)=>{if(t.out&&!t.out.ready&&m>=t.out.until){t.out.ready=true;if(t.out.kind==='bus')return;
    if(GAME==='fc'){t.out=null;t.em=0;t.sh=0;mark(m,'xfer',`T${i+1} restored`);const msg=`T${i+1} is back in service.`;logE(m,msg,'ok');queueAlert(msg,'ok',false);play('ok');return;}
    const msg=t.out.kind==='black'?`National Grid has re-energised the Steve Towers supply to T${i+1}. Close the T${i+1} breaker to put it back in service, but check what it will pick up: everything on closed feeders comes back at once, with cold load.`:t.out.kind==='planned'?`T${i+1} maintenance is finished. Close the T${i+1} breaker to put it back in service.`:t.out.kind==='trip'?`T${i+1} has been inspected after its trip. Close the T${i+1} breaker to put it back in service.`:`T${i+1} has been repaired. Close the T${i+1} breaker to put it back in service.`;
    logE(m,msg,'ok');queueAlert(msg,'ok',false);play('ok');}});
  PIDS.forEach(p=>{const f=S.pt[p].fault;if(f&&!f.ready&&m>=f.until){f.ready=true;const msg=f.flood?`The ${PR[p].name} 11 kV switchgear has been dried and tested. Close the transformer breaker, then the feeder breakers, to put the ${PR[p].name} feeders back on their own substation.`:`The ${PR[p].name} 33/11 kV transformer has been repaired. Close its 33 kV breaker to put the 11 kV feeders back on.`+(LF[p].some((v,i)=>!S.lf[p][i]&&feedOf(p,i)!==null)?' Feeders you moved elsewhere stay there until you move them back.':'');logE(m,msg,'ok');queueAlert(msg,'ok',false);play('ok');}});
  if(S.bb&&!S.bb.ready&&m>=S.bb.until){S.bb.ready=true;const sec=S.bb.sec;SECS[sec].tx.forEach(i=>{if(S.tx[i].out&&S.tx[i].out.kind==='bus')S.tx[i].out.ready=true;});
    const fs=PIDS.filter(p=>PR[p].fd&&FSEC[p]===sec);mark(m,'xfer','Busbar repaired');
    const msg=`The Blackout Canyon 33 kV busbar ${SECN33[sec]} has been repaired and tested. Close the T${SECS[sec].tx[0]+1} breaker and the bus section breaker${sec==='B2'?'s':''}`+(fs.length?`, then the ${fs.map(p=>PR[p].name).join(' and ')} feeder breaker${fs.length>1?'s':''}, to put it back. Check how each substation is fed now before you close its breaker.`:' to put it back.');
    logE(m,msg,'ok');queueAlert(msg,'ok',false);play('ok');}
  ITIDS.forEach(k=>{const f=S.it[k];if(f.fault&&!f.fault.ready&&m>=f.fault.until){f.fault.ready=true;const msg=`The ${devName('it:'+k)} has been repaired. It can be closed again.`;logE(m,msg,'ok');queueAlert(msg,'ok',false);play('ok');}});
  PIDS.forEach(p=>{const f=S.fd[p];if(f.fault&&!f.fault.ready&&m>=f.fault.until){f.fault.ready=true;const msg=f.fault.planned?`${PR[p].name} feeder maintenance is finished. Close its breaker at Blackout Canyon and its incomer at ${PR[p].name} to put it back.`:`The ${PR[p].name} feeder has been repaired. Close its breaker at Blackout Canyon and its incomer at ${PR[p].name} to put it back.`;logE(m,msg,'ok');queueAlert(msg,'ok',false);play('ok');}});
  // scenario messages at set times (the fire service, kick-off, the storm warnings), and weather that changes in the day
  if(S.notes&&!S.silent)for(const n of S.notes){if(n.done||m<n.m)continue;n.done=true;logE(m,n.text,n.lvl||'info');if(n.lvl!=='info'||n.alert)queueAlert(n.text,n.lvl||'info',n.lvl==='alarm');play(n.lvl==='alarm'?'fault':n.lvl==='ok'?'ok':'warn');}
  if(S.sc.wxAt&&!S.silent){const w=wxAtNow(m);if(w!==S.wxNow){S.wxNow=w;const e=$('wx');if(e)e.className='wx wx-'+w;}}
  for(const e of S.events){
    if(!e.noticed&&m>=e.start-60&&m<e.start){e.noticed=true;logE(m,`${e.fd?PR[e.fd].name+' feeder':'T'+(e.tx+1)} planned outage starts in an hour, at ${fmtT(e.start)}.`,'warn');}
    if(!e.fired&&m>=e.start&&e.fd){e.fired=true;const f=S.fd[e.fd],was=f.brk&&f.inc;f.brk=false;f.inc=false;f.fault={until:Math.max(e.end,f.fault&&!f.fault.ready?f.fault.until:0),ready:false,label:'Planned maintenance',planned:true};mark(m,'planned',PR[e.fd].name+' feeder out');
      const s=`Field staff have opened both ends of the ${PR[e.fd].name} feeder (the breaker at Blackout Canyon and the incomer at ${PR[e.fd].name}) for planned work on the feeder until ${fmtT(e.end)}.`;logE(m,s,'warn');queueAlert(s,'warn',!!was);play('warn');}
    if(!e.fired&&m>=e.start){e.fired=true;const t=S.tx[e.tx];
      if(!t.out){t.out={kind:'planned',until:e.end,ready:false,label:e.cause};mark(m,'planned',`T${e.tx+1} out`);const s=`Field staff have switched out T${e.tx+1} for planned maintenance until ${fmtT(e.end)}.`;logE(m,s,'warn');queueAlert(s,'warn',false);play('warn');}}
  }
  if(!S.silent)for(const f of S.sched){if(f.done||m<f.m)continue;f.done=true;const[type,id]=f.k.split(':');if(/lightning/i.test(f.cause||''))strike();
    if(type==='tx'){const i=+id,t=S.tx[i];if(t.out)continue;
      t.out={kind:'fault',until:m+f.dur,ready:false,label:f.cause};S.faults++;S.chain.push(`a fault on the T${i+1} circuit`);mark(m,'fault',`T${i+1} fault`);
      const s=`Fault on the T${i+1} circuit: ${f.cause.toLowerCase()}. T${i+1} tripped. Repair expected by ${fmtT(m+f.dur)}.`;logE(m,s,'alarm');alEv(m,'trip',`T${i+1}`,'tx:'+i,'fault');queueAlert(s,'alarm',true);play('fault');fx('cct'+i);}
    else if(type==='ic'){const it=S.it[id];if(it.fault)continue;it.fault={until:m+f.dur,ready:false,label:f.cause};const was=it.closed;it.closed=false;S.faults++;S.chain.push(`a fault on the ${devName('it:'+id)}`);mark(m,'fault',devName('it:'+id)+' fault');
      const s=`Fault on the ${devName('it:'+id)}: ${f.cause.toLowerCase()}. ${was?'It tripped. ':''}Repair expected by ${fmtT(m+f.dur)}.`;logE(m,s,'alarm');if(was)alEv(m,'trip',ucfirst(devName('it:'+id)),'it:'+id,'fault');queueAlert(s,'alarm',true);play('fault');fx('itg_'+id);}
    else if(type==='lv'){const[p,i]=lfP(id);if(!PIDS.includes(p)||S.lff[p][i])continue;const devs=[0,1].map(s=>srcDev(p,i,s)),dv=devs[f.sec];if(!dv)continue;
      const nm=lfName(p,i),fedN=[0,1].filter(s=>devs[s]===dv).reduce((a,s)=>a+custOf(p,i,s),0);
      if(f.tr){S.cust.si+=fedN;lose(m,'ar'+m,'ar','Auto-reclose',fedN/500);S.recloses++;mark(m,'ar','Auto-reclose');alEv(m,'ar',`${ucfirst(devName(dv))} (${PR[p].name})`,dv,'held in');logE(m,`${ucfirst(nm)} at ${PR[p].name} tripped and auto-reclosed: a transient fault (${f.cause.toLowerCase()}) cleared itself. ${nf(fedN)} customers had a short interruption.`,'info');play('ar');continue;}
      const dur=Math.max(f.dur,LV_REP_MIN);S.lff[p][i]={sec:f.sec,dur,found:!!S.sc.easy,until:S.sc.easy?m+dur:null,start:m,label:f.cause,oh:!!LF_OH[p][i]};S.faults++;S.chain.push(`a fault on the ${nm}`);mark(m,'fault',LFN[p][i]+' fault');
      checkLv(m,null);const f2=S.lff[p][i];
      const how=LF_OH[p][i]&&dv.startsWith('lf:')?`The breaker at ${PR[p].name} tripped, auto-reclosed onto a permanent fault and locked out.`:`The ${devName(dv)} tripped${LF_OH[p][i]?' and locked out':' (underground cable, so no auto-reclose)'}.`;
      const mk=t=>`Fault on the ${nm} at ${PR[p].name}: ${f.cause.toLowerCase()}. ${how} ${nf(fedN)} customers are off.`+(f2.found?` It's in the ${SECN[f2.sec]}, repair expected by ${fmtT(f2.until)}.${S.sc.easy&&f2.sec?' Send a crew to open the mid-point switch, then close the breaker to restore the first half. Close the mid-point switch after the repair.':''}`:` The fault could be in either half. Send a crew to open the mid-point switch, then trial-close the breaker to find it. Line patrol will find it by ${fmtT(t+PATROL)} otherwise.`);
      const al=[];if(LF_OH[p][i]&&dv.startsWith('lf:'))al.push(['ar',`${ucfirst(devName(dv))} (${PR[p].name})`,dv,'onto a permanent fault']);al.push(['trip',`${ucfirst(devName(dv))} (${PR[p].name})`,dv,LF_OH[p][i]&&dv.startsWith('lf:')?'locked out':'fault']);
      if(CALLS_ON){if(!f2.found&&S.rngC()<.7)queueCall(m+3+Math.floor(S.rngC()*6),p,i,f2.sec,pick(S.rngC,f2.oh?HINT_OH:HINT_UG),'hint');// a caller who saw or heard it, in the faulted half
        if(!S.sc.easy&&dv==='lf:'+p+i&&(commsOut(p)||S.rngC()<TELE_P)){f2.hid=true;S.tele[p+i]={m,until:commsOut(p)?1e9:m+TELE_MIN+Math.floor(S.rngC()*TELE_VAR),mk,al};continue;}}// the RTU is slow to report it
      logE(m,mk(m),'alarm');al.forEach(a=>alEv(m,...a));queueAlert(mk(m),'alarm',true,p+i);play('fault');fx(elOf(dv));}
    else if(type==='pt'){const p=id,T=S.pt[p];if(!PIDS.includes(p)||T.fault)continue;let n=0;LF[p].forEach((v,i)=>[0,1].forEach(s=>{if(secFeed(p,i,s)===p)n+=custOf(p,i,s);}));
      const was=T.closed;T.closed=false;T.fault={until:m+f.dur,ready:false,label:f.cause,fire:!!f.fire};S.faults++;S.chain.push(`a fault on the ${PR[p].name} transformer`);mark(m,'fault',`${PR[p].name} transformer fault`);
      const s=`Fault on the ${PR[p].name} 33/11 kV transformer: ${f.cause.toLowerCase()}. ${was?`Its 33 kV breaker tripped automatically, so the 11 kV feeders at ${PR[p].name} have lost their supply (${nf(n)} customers). `:''}${m+f.dur>=END?'It won\'t be back in service today.':`Repair expected by ${fmtT(m+f.dur)}.`} ${ptHow(p)}`;
      logE(m,s,'alarm');if(was)alEv(m,'trip',`${PR[p].name} transformer breaker`,'pt:'+p,'fault');queueAlert(s,'alarm',true);play('fault');fx('ptg_'+p);}
    else if(type==='bb'){const sec=id;if(S.bb&&!S.bb.ready)continue;const until=m+f.dur,fs=PIDS.filter(p=>PR[p].fd&&FSEC[p]===sec),lost=fs.filter(p=>fdOn(p)&&S.sup[p]==='bc');
      let n=0;lost.forEach(p=>LF[p].forEach((v,i)=>[0,1].forEach(s=>{if(secFeed(p,i,s)===p)n+=custOf(p,i,s);})));
      S.bb={sec,until,ready:false,label:f.cause};S.faults++;S.chain.push('a busbar fault at Blackout Canyon');mark(m,'fault','Busbar fault');
      SECS[sec].tx.forEach(i=>{const t=S.tx[i];if(!t.out)alEv(m,'trip',`T${i+1}`,'tx:'+i,'busbar protection');t.out={kind:'bus',until,ready:false,label:'Busbar fault: '+f.cause};});
      BSIDS.filter(k=>bsSecs(k).includes(sec)).forEach(k=>{if(S.bs[k].closed){S.bs[k].closed=false;alEv(m,'trip',ucfirst(devName('bs:'+k)),'bs:'+k,'busbar protection');}});
      fs.forEach(p=>{if(S.fd[p].brk){S.fd[p].brk=false;alEv(m,'trip',`${PR[p].name} breaker`,'bc:'+p,'busbar protection');}});
      const s=`Busbar protection operated at Blackout Canyon: ${f.cause.toLowerCase()} on 33 kV busbar ${SECN33[sec]}. T${SECS[sec].tx[0]+1}, the bus section breaker${sec==='B2'?'s':''}`+(fs.length?` and the ${fs.map(p=>PR[p].name).join(' and ')} feeder breakers`:'')+` all tripped. `+
        (lost.length?`${lost.map(p=>PR[p].name).join(' and ')} ${lost.length>1?'have':'has'} lost supply (${nf(n)} customers). Restore through the ties, interconnectors and 11 kV links. `:sec==='B2'?'No customers are off, but the busbar is now split: T1 alone carries section 1 and T3 alone carries section 3. Watch both through the peak. ':'')+
        `Repair expected by ${fmtT(until)}. Don't close anything onto that section until then.`;
      logE(m,s,'alarm');queueAlert(s,'alarm',true);play('fault');fx('bus_'+sec);}
    else if(type==='ar'){const p=id;if(!PIDS.includes(p)||!fdOn(p)||Math.abs(S.flows['bc:'+p]||0)<.5)continue;let n=0;PIDS.forEach(q=>LF[q].forEach((v,i)=>[0,1].forEach(s=>{if(secFeed(q,i,s)===p)n+=custOf(q,i,s);})));
      S.cust.si+=n;lose(m,'ar'+m,'ar','Auto-reclose',n/500);S.recloses++;mark(m,'ar','Auto-reclose');alEv(m,'ar',`${PR[p].name} 33 kV feeder`,'bc:'+p,'held in');logE(m,`${PR[p].name} 33 kV feeder tripped and auto-reclosed: a transient fault (${f.cause.toLowerCase()}) cleared itself. ${nf(n)} customers had a short interruption.`,'info');play('ar');fx('fdg_'+p);}
    else{const p=id,fd=S.fd[p];if(fd.fault||(S.sc.easy&&PIDS.some(q=>S.fd[q].fault&&!S.fd[q].fault.planned)))continue;// easy shifts: one feeder fault at a time
      fd.fault={until:m+f.dur,ready:false,label:f.cause};S.faults++;S.chain.push(`a fault on the ${PR[p].name} feeder`);mark(m,'fault',`${PR[p].name} feeder fault`);
      const was=fd.brk&&fd.inc;fd.brk=false;fd.inc=false;
      const s=`Fault on the ${PR[p].name} 33 kV feeder: ${f.cause.toLowerCase()}. ${was?`Its breaker at Blackout Canyon and the incomer at ${PR[p].name} both tripped. `:''}Repair expected by ${fmtT(m+f.dur)}.`+(was?` Restore ${PR[p].name} through ${PR[p].nb?'the '+NBS[PR[p].nb].name+' tie or ':''}an interconnector.`:'');
      logE(m,s,'alarm');if(was)alEv(m,'trip',`${PR[p].name} breaker and incomer`,'bc:'+p,'fault');queueAlert(s,'alarm',true);play('fault');fx('fdg_'+p);}}
  if(S.cutout&&!S.cutout.fired&&m>=S.cutout.start){S.cutout.fired=true;mark(m,'fail','Wind stop');const s=`Spinney Windy Things shut down on high wind speed. Restart expected around ${fmtT(S.cutout.end)}.`;logE(m,s,'alarm');queueAlert(s,'alarm',true);play('warn');}
  if(S.cutout&&S.cutout.fired&&!S.cutout.done&&m>=S.cutout.end){S.cutout.done=true;logE(m,'Spinney Windy Things restarting.','ok');}
  if(S.op&&m>=S.op.at){const op=S.op;S.op=null;doOp(op,m);}
  if(!S.silent)rareStep(m);
  if(!S.silent)stepCrews(m);
  if(!S.silent&&S.plan)runPlan(m);
  if(!S.silent){stepLv(m);checkLv(m,null);stepFlood(m);stepComms(m);stepCalls(m);}

  const c=comps(m,false),n=S.tx.filter(t=>!t.out).length;
  // Protection on topology: out-of-phase and long parallels
  let topo=groupsOf(edgesNow());
  topo.list.forEach(g=>{if(kindOf(g)==='bad'&&!S.silent){const ties=PIDS.filter(p=>g.nodes.includes(p)&&PR[p].nb==='fm'&&S.tie[p].closed);ties.forEach(p=>{S.tie[p].closed=false;alEv(m,'trip',`${NBS.fm.name} tie to ${PR[p].name}`,'tie:'+p,'out of phase');});
    incident(m,`Out-of-phase paralleling: Blackout Canyon or Ampy Place was connected to Watts This, which is on a different grid supply. The Watts This ${ties.length>1?'ties':'tie'} tripped.`,'pMimic');}});
  topo=groupsOf(edgesNow());
  const parG=topo.list.filter(g=>kindOf(g)==='par');
  if(parG.length){S.parMin++;if(S.parMin>PAR_MAX&&!S.silent){parG.forEach(g=>PIDS.filter(p=>g.nodes.includes(p)&&PR[p].nb==='kn'&&S.tie[p].closed).forEach(p=>{S.tie[p].closed=false;alEv(m,'trip',`${NBS.kn.name} tie to ${PR[p].name}`,'tie:'+p,'parallel too long');}));S.parMin=0;
    incident(m,`Blackout Canyon was paralleled with Ampy Place for more than ${PAR_MAX} minutes, so the Ampy Place tie protection tripped. Open one side within ${PAR_MAX} minutes of closing the other.`,'pMimic');}}else{if(S.parMin>0&&!S.silent)S.parOk++;S.parMin=0;}
  const pre=solve(Object.fromEntries(PIDS.map(p=>[p,0]))),sup=pre.sup,wB={};S.isl=pre.isl;S.supNow=sup;
  PIDS.forEach(p=>{wB[p]=sup[p]==='par'?(fdOn(p)?1:.5):wBC(sup[p]);
    if(!S.silent){const was=S.sup[p];
      if(was!=='off'&&sup[p]==='off'){logE(m,`${PR[p].name} is off supply.`,'alarm');mark(m,'off',PR[p].name+' off');}
      if(was==='off'&&sup[p]!=='off'){logE(m,`${PR[p].name} customers back on supply${sup[p]==='kn'||sup[p]==='fm'?' from '+NBS[sup[p]].name:''}.`,'ok');play('ok');}}});
  S.sup=sup;S.wB=wB;
  const av=availability(c,m);SERVICES.forEach(s=>{if(sup[s.prim]==='off')av[s.id]=0;});
  const manT={},autoT={};SERVICES.forEach(s=>{manT[s.id]=Math.min(S.manual[s.id],av[s.id]);autoT[s.id]=0;});
  const pn0={};PIDS.forEach(p=>pn0[p]=netP(c,p,manT));
  const sol0=solve(pn0);
  sol0.IS.list.forEach(I=>{if(!I.alive)return;const net0=sol0.inj[I.id]||0,C=I.txs.length*R,mine=s=>S.isl[s.prim]===I.id;
  if(Math.abs(net0)>C*.98){
    const dir=net0>0?'import':'export';let need=Math.abs(net0)-C*.96;
    SERVICES.filter(s=>s.dir===dir&&S.armed[s.id]>0&&wB[s.prim]>0&&mine(s)).sort((a,b)=>a.use-b.use).forEach(s=>{if(need<=0)return;const w=wB[s.prim];
      const room=Math.max(0,Math.min(S.armed[s.id],av[s.id]-manT[s.id]));if(room<=0)return;
      if(!S.called[s.id]){S.called[s.id]=true;if(!S.silent&&S.rng2()<s.fail){S.fail[s.id]=m+30;mark(m,'fail',s.name);
        const msg=s.gen?`${s.name} didn't respond to the curtailment signal (communications fault). It's unavailable until ${fmtT(m+30)}.`:`${s.name} failed to ${s.id==='chp'?'start':'respond'}. It's unavailable until ${fmtT(m+30)}.`;
        logE(m,msg,'alarm');queueAlert(msg,'alarm',false);return;}}
      const u=Math.min(room,need/w);autoT[s.id]=u;need-=u*w;});
  }else if(Math.abs(net0)<C*.9)SERVICES.filter(mine).forEach(s=>S.called[s.id]=false);});
  SERVICES.forEach(s=>{const tgt=manT[s.id]+autoT[s.id],a=S.act[s.id];let v=tgt>a?Math.min(tgt,a+s.ramp):Math.max(tgt,a-s.ramp);v=Math.min(v,av[s.id]);S.act[s.id]=Math.max(0,v);});
  const pn={};PIDS.forEach(p=>pn[p]=netP(c,p,S.act));
  const sol=solve(pn);S.islands=sol.IS.list.map(I=>({...I,inj:sol.inj[I.id]||0}));
  const net=S.islands.reduce((a,I)=>a+(I.alive?I.inj:0),0);
  S.c=c;S.av=av;S.net=net;S.n=n;S.pn=pn;S.flows=sol.flows;S.inj=sol.inj;S.split=S.islands.filter(I=>I.alive).length>1||!S.bs['12'].closed||!S.bs['23'].closed;
  S.tx.forEach((t,i)=>{const I=S.islands.find(J=>J.txs.includes(i));if(t.out||!I){t.flow=0;t.L=0;}else{t.flow=I.inj/I.txs.length;t.L=Math.abs(t.flow)/R;}const target=t.out?22:20+100*t.L*t.L;t.temp+=(target-t.temp)/TAU;});
  {const share=sc=>{const I=S.islands.find(J=>J.secs.includes(sc));return I&&I.alive?I.inj/I.txs.length*SECS[sc].tx.filter(i=>!S.tx[i].out).length:0;},
    load=sc=>PIDS.filter(p=>FSEC[p]===sc).reduce((a,p)=>a+(sol.flows['bc:'+p]||0),0);
    S.bsf['12']=S.bs['12'].closed?share('B1')-load('B1'):0;
    S.bsf['23']=S.bs['23'].closed?(S.bs['12'].closed?share('B1')+share('B2')-load('B1')-load('B2'):share('B2')-load('B2')):0;}
  const tripped=[];
  S.tx.forEach((t,i)=>{if(t.out)return;let why=null;
    if(t.L>SHORT)why='instantaneous overcurrent protection';
    else{t.sh=t.L>EMERG?t.sh+1:0;t.em=t.L>1.0001?t.em+1:Math.max(0,t.em-1);
      if(t.sh>=SHORT_MIN)why='overcurrent protection';else if(t.em>=EMERG_MIN)why='overload protection, with its emergency rating used up';else if(t.temp>=TRIP_T)why='winding temperature protection';}
    if(why){t.out={kind:'trip',until:m+90,ready:false,label:why[0].toUpperCase()+why.slice(1)};t.em=0;t.sh=0;S.trips++;S.txLost=(S.txLost||0)+1;tripped.push({i,why});}});
  if(tripped.length&&!S.silent){const names=tripped.map(x=>'T'+(x.i+1)).join(' and ');S.chain.push(`${names} tripping on ${tripped[0].why}`);mark(m,'trip',names+' trip');
    const s=`Overload trip: ${names} (${tripped[0].why}). The flow moves onto what is left. Inspection takes 90 minutes.`;logE(m,s,'alarm');tripped.forEach(x=>alEv(m,'trip','T'+(x.i+1),'tx:'+x.i,'protection'));queueAlert(s,'alarm',true);play('trip');tripped.forEach(x=>fx('cct'+x.i));}
  // circuit ratings
  S.spare={kn:spareOf('kn',m),fm:spareOf('fm',m),vf:VF_ON?spareOf('vf',m):0};
  S.lkLoad={};LKIDS.forEach(k=>{const L=LINKS[k];let f=0;if(S.lk[k])f=srcMW(L.a[0],L.a[1],L.b[0])+srcMW(L.b[0],L.b[1],L.a[0]);S.lkLoad[k]=f;
    const id='lk:'+k,Lr=f/L.r;if(!(S.lf[L.a[0]][L.a[1]]&&S.lf[L.b[0]][L.b[1]]&&midOn(L.a[0],L.a[1])&&midOn(L.b[0],L.b[1]))){S.ov[id+'x']=Lr>1.0001?(S.ov[id+'x']||0)+1:0;
      if(S.ov[id+'x']>=OV_MIN&&!S.silent){S.ov[id+'x']=0;S.lk[k]=false;S.trips++;S.chain.push(`the ${devName(id)} tripping`);mark(m,'trip',devName(id)+' trip');alEv(m,'trip',ucfirst(devName(id)),id,'overload');const s3=`Overload trip: the ${devName(id)} opened because it carried over its ${L.r} MW rating.`;logE(m,s3,'alarm');queueAlert(s3,'alarm',true);play('trip');fx('lkg_'+k);}}});
  S.vfLoad=VF_ON?PIDS.reduce((a,p)=>a+c.demand*S.share[p]*vfFrac(p),0):0;
  {const L=S.vfLoad/Math.max(1,S.spare.vf);S.ov.vf=VF_ON&&L>1.0001?(S.ov.vf||0)+1:0;
   if(S.ov.vf>=OV_MIN&&!S.silent){S.ov.vf=0;const tr=[];PIDS.forEach(p=>VFI.forEach(i=>{if(S.nop[p][i]&&!S.lf[p][i]){S.nop[p][i]=false;tr.push(LFN[p][i]);}}));S.trips++;S.chain.push('the Volt Face backfeeds tripping');mark(m,'trip','Volt Face trip');alEv(m,'trip','Volt Face backfeeds','nb:vf','overload');
     const s2=`Overload trip: Volt Face ran out of spare capacity and its backfeeds tripped (${tr.join(', ')}). Those customers are off until you restore them.`;logE(m,s2,'alarm');queueAlert(s2,'alarm',true);play('trip');}}const edL={};
  sol.E.forEach(e=>{let L=Math.abs(sol.flows[e.id]||0)/e.r;if(e.id.startsWith('tie:')){const nb=PR[e.id.slice(4)].nb;L=Math.max(L,Math.abs(sol.inj[nb])/Math.max(1,S.spare[nb]));}edL[e.id]=L;
    S.ov[e.id]=GAME==='cr'&&L>1.0001?(S.ov[e.id]||0)+1:0;
    if(S.ov[e.id]>=OV_MIN&&!S.silent){S.ov[e.id]=0;openEdge(e.id);S.trips++;S.chain.push(`the ${devName(e.id)} tripping`);mark(m,'trip',devName(e.id)+' trip');
      const why=e.id.startsWith('tie:')?`${NBS[PR[e.id.slice(4)].nb].name} ran out of spare capacity or the tie was over its ${e.r} MW rating`:`it was over its ${e.r} MW rating`;
      const s=`Overload trip: the ${devName(e.id)} opened because ${why}.`;alEv(m,'trip',ucfirst(devName(e.id)),e.id,'overload');logE(m,s,'alarm');queueAlert(s,'alarm',true);play('trip');fx(elOf(e.id));}});
  Object.keys(S.ov).forEach(k=>{if(!(k in edL))S.ov[k]=0;});S.edL=edL;
  if(!S.silent)updateAlarms(m,sol);
  if(S.sc.gsp){const G=S.sc.gsp;S.gspLoad=Math.max(0,S.net)+Math.max(0,S.inj.kn||0);
    if(!S.silent){
      if(m===G.warn){const s1=`National Grid warning: a supergrid transformer at Steve Towers is failing. From ${fmtT(G.start)} you will have to hold Blackout Canyon plus Ampy Place to ${G.limit} MW until ${fmtT(G.end)}. Ampy Place shares the grid supply, so it does not help. Use Watts This, Volt Face and, if you must, 11 kV feeders.`;logE(m,s1,'alarm');queueAlert(s1,'alarm',true);play('warn');}
      if(m===G.start){const s2=`National Grid instruction: Steve Towers is down to one supergrid transformer. Get below ${G.limit} MW by ${fmtT(G.deadline)} (now ${Math.round(S.gspLoad)} MW).`;logE(m,s2,'alarm');queueAlert(s2,'alarm',true);play('emerg');mark(m,'fail','GSP limit');}
      if(m>=G.deadline&&m<G.end){if(S.gspLoad>G.limit+.5){S.gspOver++;S.insecureMin++;lose(m,'gsp','gsp','Over the National Grid limit at Steve Towers',20);
          if(S.gspOver>=15){S.gspOver=0;const live=S.tx.map((t,i)=>[t,i]).filter(([t])=>!t.out).sort((a,b)=>Math.abs(b[0].flow)-Math.abs(a[0].flow));
            if(live.length){const[t,i]=live[0];t.out={kind:'trip',until:m+90,ready:false,label:'Disconnected by National Grid'};S.gspTrips++;S.trips++;S.chain.push('National Grid disconnecting T'+(i+1));mark(m,'trip','GSP disconnect');alEv(m,'trip','T'+(i+1),'tx:'+i,'National Grid');
              const s3=`National Grid disconnected T${i+1} at Steve Towers to protect the grid, because Blackout Canyon stayed above the ${G.limit} MW limit. It can be closed again after 90 minutes.`;logE(m,s3,'alarm');queueAlert(s3,'alarm',true);play('trip');fx('cct'+i);}}}
        else S.gspOver=0;}
      if(m===G.end){logE(m,'National Grid has lifted the Steve Towers limit. Normal running can resume.','ok');queueAlert('National Grid has lifted the Steve Towers limit.','ok',false);play('ok');}}}
  let allOff=true;
  if(S.sc.clp){const K=S.clp||(S.clp={});Object.keys(K).forEach(f=>{K[f]=1+(K[f]-1)*Math.exp(-1/40);if(K[f]<1.01)delete K[f];});}
  {const C=S.cust;PIDS.forEach(p=>LF[p].forEach((f,i)=>SECF.forEach((h,sx)=>{const k=p+i+'s'+sx,fed=secFeed(p,i,sx,sup)!==null,n=Math.round(CUST_TOTAL*S.share[p]*f*h);
    const P=prioOf(p,i),pr=P&&P.sec===sx?P:null;
    if(!fed){const o=C.off[k]=(C.off[k]||0)+1,w=(C.why||(C.why={}))[k]=offWhy(p,i,sx,sup);let d=0;const eK=S.sc.ensK||1;if(o===1)callsFor(m,p,i,sx,n);if(o===LONG_INT)C.long=(C.long||0)+n;if(o===SHORT_INT){C.ci+=n;C.cml+=SHORT_INT*n;d=n/100+SHORT_INT*n/500;}else if(o>SHORT_INT){C.cml+=n;d=n/500;}lose(m,w.k,w.r,w.l,d*eK);
      if(pr&&!S.silent){const x=PRK[pr.kind].pts*eK;C.pri+=x;C.pmin[p+i]=(C.pmin[p+i]||0)+1;lose(m,'prio:'+p+i,w.r==='repair'?'prio_rep':'prio',`${pr.name} off supply (${lfName(p,i)}, ${PR[p].name})`,x);
        if(o===1){const s=`${pr.name} is off supply on the ${lfName(p,i)} at ${PR[p].name}. ${PRK[pr.kind].label==='Hospital'?'The hospital':pr.kind==='care'?'The care home':pr.kind==='event'?'The stadium':'These customers'} cost${pr.kind==='psr'?'':'s'} ${x} extra points a minute until restored.`;logE(m,s,'alarm');queueAlert(s,'alarm',false);}}}
    else if(C.off[k]){if(S.sc.clp&&!S.silent){const K=S.clp||(S.clp={}),x=1+.65*Math.min(1,(C.off[k]+(S.sc.clpPre||0))/120);if(x>(K[p+i]||1)+.05){K[p+i]=x;if(sx===0||!S.lf[p][i])logE(m,`Cold load pickup: ${LFN[p][i]} (${PR[p].name}) is drawing about ${Math.round((x-1)*100)}% more than normal after being off. It settles over the next hour.`,'warn');}}
      if(C.off[k]<SHORT_INT){C.si+=n;const w=C.why&&C.why[k];if(w)lose(m,w.k,w.r,w.l,n/500);}
      if(pr&&!S.silent)logE(m,`${pr.name} back on supply after ${C.off[k]} min.`,'ok');C.off[k]=0;}})));
   S.ens=(C.ci/100+C.cml/500+C.si/500)*(S.sc.ensK||1);S.vfPeak=Math.max(S.vfPeak,S.vfLoad||0);}
  PIDS.forEach(p=>{if(sup[p]==='off'){if(p==='ml')S.cost.gen+=c.solar*SV.solar.use/60;if(p==='rv')S.cost.gen+=c.wind*SV.wind.use/60;}else allOff=false;});
  if(S.sc.black&&!S.blackUp&&PIDS.every(p=>sup[p]!=='off')&&S.tx.every(t=>!t.out)){S.blackUp=true;mark(m,'xfer','All restored');logE(m,'Every substation is back on supply and all three transformers are in service: Blackout Canyon is restored. From now on, losing every substation at once loses it.','ok');}
  if(allOff&&!S.silent&&!(S.sc.black&&!S.blackUp)){loseSite(m);return;}
  if(!S.silent&&S.tx.every(t=>!t.out)&&PIDS.every(p=>sup[p]!=='off'))S.chain=[];
  const live=S.tx.filter(t=>!t.out),maxL=live.length?Math.max(...live.map(t=>t.L)):0;S.peakL=Math.max(S.peakL,maxL);
  const emerg=maxL>1;if(emerg)S.overloadMin++;
  if(emerg&&!S.emergOn&&!S.silent){play('emerg');mark(m,'emerg','Emergency rating');}S.emergOn=emerg;
  let autoTot=0;
  SERVICES.forEach(s=>{const a=S.act[s.id],mp=Math.min(a,manT[s.id]),ap=a-mp;S.manP[s.id]=mp;S.autoP[s.id]=ap;autoTot+=ap;
    S.cost.arm+=S.armed[s.id]*s.arm/60;
    if(s.gen){S.cost.curt+=a*s.use/60;S.allow[s.id]=Math.max(0,S.allow[s.id]-a/60);
      if(S.allow[s.id]<=0&&!S.allowLogged[s.id]&&!S.silent&&!NOGEN()){S.allowLogged[s.id]=true;const msg=`${s.name} has used its curtailment allowance. It can't be curtailed again this shift.`;logE(m,msg,'warn');queueAlert(msg,'warn',false);}}
    else{S.cost.use+=ap*s.use/60;S.cost.short+=mp*s.use*1.5/60;}});
  if(autoTot>.5&&!S.autoOn)mark(m,'flex','Flex in');S.autoOn=autoTot>.5;
  S.soc=clamp(S.soc+(S.act.bchg*.92-S.act.bdis)/60,0,SOC_MAX);
  {const cp=S.cp||(S.cp={});Object.entries(SPEND_L).forEach(([k,l])=>{lose(m,'sp:'+k,'sp_'+k,l,(S.cost[k]-(cp[k]||0))/10);cp[k]=S.cost[k];});}
  const bsWait=S.sc.black&&S.tx.some(t=>t.out&&t.out.kind==='black'&&!t.out.ready);
  S.sec=security(av);if(S.sec.insecure&&!S.silent&&!bsWait){S.insecureMin++;lose(m,'risk','risk',`${ucfirst(secName(S.sec.secs||[]))} at risk: not secure for the next loss`,20);}
  S.hist.push({m,net,n});if(S.hist.length>70)S.hist.shift();
  if(!S.silent)S.full.push({m,net,n,ins:S.sec.insecure,off:PIDS.filter(p=>sup[p]==='off').length});
  S.t++;
  flushAlerts();
  if(S.t>=END&&!S.silent)endShift();
}

function security(av){let worst=null;const rank=r=>r.insecure?1e6+r.short-r.cover:r.exposed?5e5+r.abs:(r.after||0);
  S.islands.forEach(I=>{if(!I.alive)return;const abs=Math.abs(I.inj),k=I.txs.length,dir=I.inj>=0?'import':'export';let cv=0;
    SERVICES.forEach(s=>{if(s.dir!==dir||S.isl[s.prim]!==I.id)return;const w=S.wB[s.prim];if(!w)return;cv+=w*Math.max(0,Math.min(S.armed[s.id]-S.autoP[s.id],av[s.id]-S.act[s.id]));});
    let r;if(k<2)r={n:k,dir,abs,cover:cv,short:0,after:null,post:null,insecure:false,exposed:abs>.5};
    else{const cap=(k-1)*R,short=Math.max(0,abs-cap);r={n:k,dir,abs,cover:cv,short,after:abs/cap,post:Math.max(0,abs-cv)/cap,insecure:short>cv+.5,exposed:false};}
    r.id=I.id;r.inj=I.inj;r.secs=I.secs;if(!worst||rank(r)>rank(worst))worst=r;});
  return worst||{n:0,dir:'import',abs:0,cover:0,short:0,after:null,post:null,insecure:false,exposed:false,secs:[]};}
function worstIsl(){let w=null;S.islands.forEach(I=>{if(!I.alive)return;const L=Math.abs(I.inj)/I.txs.length/R;if(!w||L>w.L)w={L,k:I.txs.length,inj:I.inj,txs:I.txs};});return w;}
const secName=secs=>secs.length===3?'Blackout Canyon':'the '+secs.map(sc=>({B1:'T1',B2:'T2',B3:'T3'})[sc]).join('/')+' section';

/* ---------- Alarms ---------- */
function alarmCands(sol){const c=[];
  S.tx.forEach((t,i)=>{if(!t.out)c.push({id:'tx:'+i,sel:'tx:'+i,name:`Transformer T${i+1}`,L:t.L,trip:t.L>EMERG?SHORT_MIN-t.sh:t.L>1?EMERG_MIN-t.em:null});});
  sol.E.forEach(e=>{const L=Math.abs(sol.flows[e.id]||0)/e.r;c.push({id:e.id,sel:e.id,name:ucfirst(devName(e.id)),L:e.id.startsWith('tie:')?Math.abs(sol.flows[e.id]||0)/e.r:L,trip:(S.ov[e.id]||0)>0?OV_MIN-S.ov[e.id]:null});});
  if(S.sc.gsp&&S.t>=S.sc.gsp.start&&S.t<S.sc.gsp.end)c.push({id:'gsp',sel:null,name:'Steve Towers GSP limit',L:S.gspLoad/S.sc.gsp.limit,trip:S.t>=S.sc.gsp.deadline&&S.gspOver>0?15-S.gspOver:null});
  LKIDS.forEach(k=>{const f=(S.lkLoad||{})[k]||0;if(f>.5)c.push({id:'lkx:'+k,sel:'lk:'+k,name:ucfirst(devName('lk:'+k)),L:f/LINKS[k].r,trip:(S.ov['lk:'+k+'x']||0)>0?OV_MIN-S.ov['lk:'+k+'x']:null});});
  if(S.vfLoad>.5)c.push({id:'nb:vf',sel:'nb:vf',name:'Volt Face spare capacity',L:S.vfLoad/Math.max(1,S.spare.vf),trip:(S.ov.vf||0)>0?OV_MIN-S.ov.vf:null});
  ['kn','fm'].forEach(k=>{if(Math.abs(sol.inj[k])>.5)c.push({id:'nb:'+k,sel:'nb:'+k,name:`${NBS[k].name} spare capacity`,L:Math.abs(sol.inj[k])/Math.max(1,S.spare[k]),trip:null});});
  return c;}
function updateAlarms(m,sol){const A=S.alarms,seen={};
  alarmCands(sol).forEach(c=>{const a=A[c.id];seen[c.id]=1;
    if(!a&&c.L>=AL_ON){A[c.id]={...c,since:m,lvl:c.L>1?'over':'high',ack:false};
      if(c.L>1){const s=`Overload alarm: ${c.name} at ${Math.round(c.L*100)}%.`;logE(m,s,'alarm');queueAlert(s,'alarm',true);play('emerg');}
      else{logE(m,`High load alarm: ${c.name} at ${Math.round(c.L*100)}% of its rating.`,'warn');play('alarm');}}
    else if(a){if(c.L<AL_OFF){delete A[c.id];logE(m,`Alarm cleared: ${c.name}.`,'ok');return;}
      const lvl=c.L>1?'over':'high';
      if(lvl==='over'&&a.lvl!=='over'){a.ack=false;const s=`Overload alarm: ${c.name} at ${Math.round(c.L*100)}%.`;logE(m,s,'alarm');queueAlert(s,'alarm',true);play('emerg');}
      Object.assign(a,{L:c.L,trip:c.trip,lvl,name:c.name});}});
  Object.keys(A).forEach(k=>{if(!seen[k]&&!A[k].ev)delete A[k];});}
// The substations (or Blackout Canyon, the grid supply point or a neighbour) an alarm is at. Their names flash until it is acknowledged.
function alSubs(a){if(a.id==='gsp')return['gsp'];const[t,i='']=(a.sel||'').split(':');
  if(t==='tx'||t==='bs')return['bc'];if(t==='nb')return[i];
  if(['bc','in','prim','pt'].includes(t))return[i];if(['lf','mid','nop','mg'].includes(t))return[i.slice(0,2)];
  if(t==='tie')return PR[i]?[i,PR[i].nb]:[];if(t==='it')return ITS[i]?[ITS[i].a,ITS[i].b]:[];if(t==='lk')return LINKS[i]?[LINKS[i].a[0],LINKS[i].b[0]]:[];
  if(t==='as'){const A=ASSETS.find(x=>x.id===i);return A?[A.prim]:[];}return[];}
function flashNames(){const on=new Set();Object.values(S.alarms).forEach(a=>{if(!a.ack)alSubs(a).forEach(k=>on.add(k));});
  document.querySelectorAll('#mimic .snm').forEach(e=>e.classList.toggle('flash',on.has(e.id.slice(4))));}
const anyOver=()=>S&&Object.values(S.alarms).some(a=>a.lvl==='over');
let lastAl='',alOpen=null;
// The option under an alarm that has been tapped: go to the breaker or switch it is about
function alGo(a){if(alOpen!==a.id)return '';const k=a.sel;
  const fi=a.ev==='trip'&&/^(lf|mid|nop|lk):/.test(k||'')?(()=>{const id=k.split(':')[1];return /^[a-z]{2}\d$/.test(id)?findBtn(...lfP(id)):'';})():'';
  const fp=a.fake?`<button type="button" class="btn" data-fakepoll="${a.id}">Poll the RTU</button>`:'';
  return `<div class="al-acts">${fp}${k&&SELBOX[k]?`<button type="button" class="btn primary" data-goto="${k}" data-k="alg-${a.id}">Go to ${esc(a.name)} →</button>`:'<span class="fine">Not on the diagram.</span>'}${fi}</div>`;}
// Go to a device from an alarm: bring the diagram into view, ring the device and open its controls
function gotoDev(k){if(!k||!SELBOX[k])return;alOpen=null;lastAl='';if(PHONE){jumpTo(k);return;}
  select(k,isSw(k));const pm=$('pMimic');if(pm){const r=pm.getBoundingClientRect(),bar=document.querySelector('.bar'),top=bar&&getComputedStyle(bar).position==='sticky'?bar.offsetHeight:0;
    if(r.top<top||r.bottom>innerHeight)window.scrollTo({top:r.top+window.scrollY-top-8,behavior:RMQ.matches?'auto':'smooth'});}
  requestAnimationFrame(()=>{const sb=$('selbox');if(sb)anim(sb,[{strokeWidth:10,opacity:.15},{strokeWidth:3,opacity:1}],{duration:550,iterations:3});});}
// alarm icons by kind, and the site each alarm belongs to (for grouping a long list)
const AL_IC={trip:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',ar:'<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',over:'<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5"/>',high:'<path d="M12 3 2 20h20zM12 10v5M12 18v.5"/>'};
const alIc=a=>`<svg class="al-i" viewBox="0 0 24 24" aria-hidden="true">${AL_IC[a.ev==='trip'?'trip':a.ev?'ar':a.lvl==='over'?'over':'high']}</svg>`;
function alSite(a){const k=a.sel||a.id||'',[t,id]=k.split(':');if(!id)return 'Network';
  if(['lf','mid','nop','mg'].includes(t))return PR[id.slice(0,2)]?PR[id.slice(0,2)].name:'Network';
  if(['in','pt','bc','tie','prim','as'].includes(t)){const q=t==='as'?id.replace('load_',''):id;return PR[q]?PR[q].name:'Network';}
  if(t==='tx'||t==='bs'||t==='cct')return 'Blackout Canyon';if(t==='nb')return NBS[id]?NBS[id].name:'Neighbours';if(t==='it')return 'Interconnectors';if(t==='lk')return '11 kV links';return 'Network';}
function renderAlarms(){const red=a=>a.lvl==='over'||a.ev==='trip',sorted=Object.values(S.alarms).sort((a,b)=>red(b)-red(a)||!!b.ev-!!a.ev||b.since-a.since||b.L-a.L),un=sorted.filter(a=>!a.ack).length;
  // four or more: grouped by site, the site with the most serious alarm first
  let list=sorted,grp=null;if(sorted.length>=4){const ord=[],by={};sorted.forEach(a=>{const g=alSite(a);if(!by[g]){by[g]=[];ord.push(g);}by[g].push(a);});list=ord.flatMap(g=>by[g]);grp=a=>alSite(a);}
  let lastG=null;const head=a=>{if(!grp)return'';const g=grp(a);if(g===lastG)return'';lastG=g;const n=list.filter(x=>grp(x)===g).length;return `<li class="al-grp" aria-hidden="true"><span>${esc(g)}</span><b>${n}</b></li>`;};
  const h=list.length?`<ul class="al-list">${list.map(a=>head(a)+(a.ev?`<li class="al ${a.ev==='trip'?'over':'high'} unack"><button type="button" data-al="${a.id}" data-alsel="${a.sel||''}" data-k="al-${a.id}" aria-expanded="${alOpen===a.id}"><span class="al-l">${alIc(a)}${a.ev==='trip'?'Trip':'Auto-reclose'}</span><span class="al-n">${esc(a.name)}</span><span class="al-v"></span><span class="al-t">at ${fmtT(a.since)}${a.note?' · '+esc(a.note):''}</span></button>${alGo(a)}</li>`:`<li class="al ${a.lvl}${a.ack?'':' unack'}"><button type="button" data-al="${a.id}" data-alsel="${a.sel||''}" data-k="al-${a.id}" aria-expanded="${alOpen===a.id}"><span class="al-l">${alIc(a)}${a.lvl==='over'?'Overload':'High load'}</span><span class="al-n">${esc(a.name)}</span><span class="al-v">${Math.round(a.L*100)}%</span><span class="al-t">since ${fmtT(a.since)}${a.trip!=null?' · trips in '+a.trip+' min':a.lvl==='over'&&a.id.startsWith('nb:')?' · ties trip in '+OV_MIN+' min if it stays over':''}</span></button>${alGo(a)}</li>`)).join('')}</ul>`
    :'<p class="empty">No alarms. Anything above 80% of its rating, and every breaker trip or auto-reclose, shows here.</p>';
  const k=h+'|'+un;if(k!==lastAl){lastAl=k;$('alBody').innerHTML=h;alSeen=slideNew($('alBody'),alSeen);}
  txt('alCount',list.length?String(list.length):'');setAttr($('alCount'),'class','al-count'+(list.some(red)?' over':list.length?' high':''));
  $('ackBtn').hidden=!un;setAttr($('pAlarm'),'class','panel p-alarm'+(un?' ringing':''));
  setAttr($('dAl'),'class','al-count'+(list.some(red)?' over':list.length?' high':''));txt('dAl',list.length?String(list.length):'');flashNames();}
function ackAll(){Object.values(S.alarms).forEach(a=>{if(a.ev)delete S.alarms[a.id];else a.ack=true;});lastAl='';render(true);}

/* ---------- Switching ---------- */
function opLabel(k,act){const[type,id]=k.split(':');if(type==='ptw'){const[p,i]=lfP(id);return `${act==='issue'?'Apply earths and take the permit to work on':'Remove the earths and cancel the permit on'} the ${lfName(p,i)}`;}
  if(type==='tx')return `${act==='close'?'Close':'Open'} T${+id+1} breaker`;
  if(type==='bc')return `${act==='close'?'Close':'Open'} ${PR[id].name} breaker at Blackout Canyon`;
  if(type==='in')return `${act==='close'?'Close':'Open'} ${PR[id].name} incomer`;
  if(type==='lf')return `${act==='close'?'Close':'Open'} the ${devName(k)} at ${PR[id.slice(0,2)].name}`;
  if(type==='nop'||type==='pt')return `${act==='close'?'Close':'Open'} the ${devName(k)}`;
  if(type==='bs')return `${act==='close'?'Close':'Open'} the ${devName(k)}`;
  if(type==='tie')return `${act==='close'?'Close':'Open'} ${NBS[PR[id].nb].name} tie to ${PR[id].name}`;
  if(type==='lk')return `${act==='close'?'Close':'Open'} the ${devName(k)}`;
  if(type==='mid')return `${act==='close'?'Close':'Open'} the ${devName(k)}`;
  if(type==='mg'){const u=mgAt(id);return act==='close'?`Connect a mobile generator to ${siteFn(id)}`:u&&!u.conn&&!u.pend?`Take the generator at ${siteFn(id)} back to the yard`:`Disconnect the ${devName(k)}`;}
  return `${act==='close'?'Close':'Open'} ${PR[ITS[id].a].name} – ${PR[ITS[id].b].name} interconnector`;}
const crewAt=k=>S.crews.find(c=>c.at===k&&!c.to);
// A crew at an 11 kV feeder's breaker, mid-point switch, permit or second-half generator stands in the gap beside that feeder,
// on the side kept clear of the first-half generator icons (which sit in the gap to the left of their feeder). null: not a feeder device.
function feederGap(k){const m=/^(lf|mid|ptw|mg):([a-z]{2})(\d)$/.exec(k||'');if(!m||!LV_ON)return null;const p=m[2],i=+m[3],hasN=j=>j>=0&&j<3&&!!mgAt(p+j+'n');
  const right=!hasN(i+1),left=!hasN(i);const h=LDX[1]-LDX[0];return right||!left?h/2:-h/2;}
const crewFor=k=>S.crews.find(c=>c.job&&c.job.k===k);
function devXY(k){const b=SELBOX[k];return b?{x:b[0]+b[2]/2,y:b[1]+b[3]/2}:{x:DEPOT.x,y:DEPOT.y};}
// towing once it has picked the generator up (past the yard or the old site)
function passedVia(c,tNow){if(!c.via)return true;const f=clamp((tNow-c.dep)/Math.max(.01,c.arr-c.dep),0,1),len=(a,b)=>Math.abs(b.x-a.x)+Math.abs(b.y-a.y),l1=len(c.from,c.via),l2=len(c.via,c.to);return f*(l1+l2)>=l1;}
// what each crew is doing, shown on the diagram: its pose (switching, a permit, repairing, waiting at the fire cordon),
// a short status line, and its van parked beside it while it's out on a job
function crewDeco(tNow){S.crews.forEach(c=>{const g=$('crew'+c.n);if(!g)return;const j=c.job,home=c.at==='depot'&&!c.to;let pose='',st='';
  if(c.to)st=`→ ${fmtT(c.arr)}`+((S.sc.traffic||1)>1?' · slow traffic':'');
  else if(j&&j.wait&&tNow<j.wait){pose='wait';st=`Waiting at the cordon · ${fmtT(j.wait)}`;}
  else if(j&&j.act){const pt=j.k.startsWith('ptw:');pose=pt?'clip':'op';st=pt?(j.act==='issue'?'Issuing a permit':'Cancelling a permit'):j.k.startsWith('mg:')?(j.act==='close'?'Connecting generator':'Disconnecting generator'):'Switching';}
  else if(!home&&c.at&&c.at.startsWith('ptw:')){const[p,i]=lfP(c.at.slice(4)),F=S.lff[p]&&S.lff[p][i];if(F&&F.ptw==='issued'){pose='kneel';st=`Repairing · ${Math.max(1,Math.ceil(F.until-tNow))} min`;}else if(F&&F.ptw==='done')st='Repaired: cancel the permit';}
  ['op','clip','kneel','wait'].forEach(k=>g.classList.toggle('p-'+k,pose===k));
  const gap=!c.to&&!home&&feederGap(c.at)!=null,park=!c.to&&!home&&!gap&&pose!=='wait'&&parkVan(g);g.classList.toggle('park',park);
  txt('crs'+c.n,st);
  if(pose==='wait'&&S.cordon){const q=cordTape(j.k);setAttr(g,'transform',`translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) scale(1.25)`);}});}
// a parked van's place beside its crew: the first spot (left, right, below, above) clear of every breaker, switch and
// building on the diagram; none clear, no van. Worked out again only when the crew moves.
const PARK=[[-17,1],[17,1],[-15,14],[15,14],[0,17],[-17,-14],[17,-14],[0,26],[-28,8],[28,8],[-28,20],[28,20]];
let PARK_BOX=null;
function parkBoxes(){if(PARK_BOX&&PARK_BOX.k===S.key)return PARK_BOX.b;const b=Object.entries(SELBOX).filter(([k,v])=>v[2]<=44&&v[3]<=44&&!/^(nb|tx|prim|as):/.test(k)).map(([,v])=>v);
  Object.values(BLDXY).forEach(o=>b.push([o.x-9,o.y-4,18,20]));PARK_BOX={k:S.key,b};return b;}
function parkVan(g){const m=/translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(g.getAttribute('transform')||'');if(!m)return false;const key=m[0];
  if(g.dataset.pk===key)return g.dataset.pkok==='1';g.dataset.pk=key;const X=+m[1],Y=+m[2],sc=+m[3],B=parkBoxes();
  const hit=(x0,y0,w,h)=>B.some(([bx,by,bw,bh])=>x0<bx+bw&&x0+w>bx&&y0<by+bh&&y0+h>by);
  const spot=PARK.find(([dx,dy])=>{const f=dx>0?-1:1,vx=X+dx*sc,vy=Y+dy*sc,w=18*sc,h=10*sc,cx=vx+(f>0?-13:13)*sc;return !hit(vx-w/2,vy-6.5*sc,w,h)&&!hit(cx-2.5*sc,vy-3*sc,5*sc,6*sc);});
  g.dataset.pkok=spot?'1':'0';if(!spot)return false;const[dx,dy]=spot,f=dx>0?-1:1;
  setAttr(g.querySelector('.pk-v'),'transform',`translate(${dx} ${dy}) scale(${.62*f} .62)`);setAttr(g.querySelector('.pk-c'),'transform',`translate(${dx+f*-12} ${dy+3.4}) scale(.55)`);return true;}
// where a crew waits for the fire cordon to lift: at the tape on the near side, level with the device it's going to
const cordTape=k=>{const B=subBox(S.cordon.p),q=devXY(k.replace(/^ptw:/,''));return B?{x:B.x-14,y:clamp(q.y,B.y+24,B.y+B.h-8)}:q;};
function crewPos(c,tNow){if(!c.to)return{x:c.x,y:c.y};const f=clamp((tNow-c.dep)/Math.max(.01,c.arr-c.dep),0,1);
  const leg=(a,b,d)=>{const dx=b.x-a.x,dy=b.y-a.y;return d<=Math.abs(dx)?{x:a.x+Math.sign(dx)*d,y:a.y}:{x:b.x,y:a.y+Math.sign(dy)*Math.min(Math.abs(dy),d-Math.abs(dx))};},len=(a,b)=>Math.abs(b.x-a.x)+Math.abs(b.y-a.y);
  if(!c.via)return leg(c.from,c.to,f*(len(c.from,c.to)||1));
  const l1=len(c.from,c.via),l2=len(c.via,c.to),d=f*(l1+l2||1);return d<=l1?leg(c.from,c.via,d):leg(c.via,c.to,d-l1);}
function dispatch(k,act){if(!S||S.ended||!CREW_ON)return;
  const cordW=cordonOn(k)?S.cordon.until:0;
  if(crewFor(k)){showBanner({m:S.t,text:`Crew ${crewFor(k).n} is already on its way to the ${devName(k)}.`,lvl:'warn'});return;}
  let mgu=null,opT=k.startsWith('ptw:')?PTW_MIN:CREW_OP;if(k.startsWith('mg:')&&act==='close'){const id=k.slice(3);if(mgAt(id)&&mgAt(id).conn)return;
    const here=mgAt(id),swap=S.mgSwap&&here&&!here.conn&&!here.pend;S.mgSwap=false;
    if(!here||swap){const sz=S.mgPick||'S',free=S.mgu.filter(x=>x.sz===sz&&!x.conn&&!x.pend&&x!==here);mgu=free.find(x=>!x.site)||free[0];
      if(!mgu){showBanner({m:S.t,text:`No ${MG_SZ[sz].toLowerCase()} generator is free: ${S.mgu.filter(x=>x.sz===sz).length>1?'they are':'it is'} connected or on the way somewhere else. Pick another size or disconnect one.`,lvl:'warn'},'The yard has two small (5 MW), one medium (10 MW) and one large (15 MW) generator.');return;}opT=MG_CONN;
      if(swap){here.ret=true;logE(S.t,`The ${mgName(here)} at ${siteFn(id)} will go back to the yard when its replacement is connected.`,'info');}}}
  let c=crewAt(k)&&!crewAt(k).job?crewAt(k):null;const tgt=cordW?cordTape(k):devXY(k);
  if(!c){const idle=S.crews.filter(x=>!x.job);if(!idle.length){showBanner({m:S.t,text:S.crews.length===1?'Your only field crew is busy. Wait for it to finish its job.':`All ${['','one','two','three','four'][S.crews.length]||S.crews.length} field crews are busy. Wait for one to finish its job.`,lvl:'warn'},'Crews walk to manual switches, which takes time. Send one ahead to stand by where you will need it.');return;}
    c=idle.sort((a,b)=>{const pa=crewPos(a,S.t),pb=crewPos(b,S.t);return(Math.abs(pa.x-tgt.x)+Math.abs(pa.y-tgt.y))-(Math.abs(pb.x-tgt.x)+Math.abs(pb.y-tgt.y));})[0];}
  const p=crewPos(c,S.t),via=mgu?(mgu.site?devXY('mg:'+mgu.site):{x:DEPOT.x,y:DEPOT.y}):null,mh=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y),
    dist=via?mh(p,via)+mh(via,tgt):mh(p,tgt),travel0=c.at===k&&!via?0:Math.max(2,Math.round(dist/CREW_SPEED*(S.sc.traffic||1)))+(via?MG_HITCH:0);const travel=travel0+rareDelay(c,k,travel0);
  if(travel){c.from={x:p.x,y:p.y};c.via=via;c.to=tgt;c.dep=S.t;c.arr=S.t+travel;c.at=null;}
  c.job={k,act,at:S.t+travel+(act?opT:0),arr:S.t+travel,t0:S.t};
  if(cordW&&c.job.at<cordW+(act?opT:0)){c.job.at=cordW+(act?opT:0);c.job.wait=cordW;const cc=S.cordon;
    showBanner({m:S.t,text:`The fire service has a cordon round ${PR[cc.p].name} until about ${fmtT(cc.until)}. Crew ${c.n} will wait at the tape and go in to the ${devName(k.replace(/^ptw:/,''))} when it's lifted.`,lvl:'warn'},'Breakers at the substation can still be operated from here while its RTU is working. Switches out on the feeders are outside the cordon.');}
  if(mgu){logE(S.t,`Crew ${c.n} is collecting the ${mgName(mgu)} from ${mgu.site?siteFn(mgu.site):'the yard at the depot'}, to tow it to ${siteFn(k.slice(3))}.`,'info');mgu.site=k.slice(3);mgu.conn=false;mgu.pend=true;}
  logE(S.t,act?`Crew ${c.n} sent to ${opLabel(k,act).toLowerCase()}${opT===MG_CONN?' (collecting and towing it, then '+MG_CONN+' min to connect)':''}. Arrives ${fmtT(S.t+travel)}, done by ${fmtT(c.job.at)}.`:`Crew ${c.n} sent to stand by at the ${devName(k)}. Arrives ${fmtT(S.t+travel)}.`,'info');
  play('click');lastInsp='';render(true);}
function stepCrews(m){if(!CREW_ON)return;S.crews.forEach(c=>{
  if(c.to&&m>=c.arr){c.x=c.to.x;c.y=c.to.y;c.to=null;c.via=null;c.at=c.job?c.job.k:c.at;}
  if(c.job&&m>=c.job.at){const j=c.job;c.job=null;c.at=j.k;if(j.act){S.crewJobs++;doOp({k:j.k,act:j.act},m);}else logE(m,`Crew ${c.n} is standing by at the ${devName(j.k)}.`,'ok');}});}
function issueOp(k,act){if(!S||S.ended||GAME==='fc')return;if(act==='close'){const L=lockedBy(k);if(L){showBanner({m:S.t,text:lockMsg(k,L),lvl:'warn'},'Switches at the ends of a section under a permit to work stay open until the permit is cancelled.');return;}}
  if(isManual(k)){dispatch(k,act);return;}
  if(S.op){showBanner({m:S.t,text:`Wait for the current operation (${opLabel(S.op.k,S.op.act).toLowerCase()}) to finish.`,lvl:'warn'},'Each operation takes one minute.');return;}
  S.op={k,act,at:S.t+1};logE(S.t,`Operating: ${opLabel(k,act).toLowerCase()}.`,'info');play('click');lastInsp='';render(true);}
function doOp(op,m){if(op.k.startsWith('ptw:')){const[p,i]=lfP(op.k.slice(4));ptwDone(m,p,i,op.act);return;}if(rareFail(op,m))return;if(CALLS_ON&&S.tele){const[t,id]=op.k.split(':');if(['lf','mid','nop','mg'].includes(t)&&S.tele[id])reveal(m,id,'op');}doOp0(op,m);if(LV_ON&&op.act==='close'){genCheck(m,op.k);checkLv(m,op.k);}}
function genCheck(m,k){(S.mgu||[]).forEach(u=>{if(!u.conn)return;if(!genClash(u))return;u.conn=false;
  incident(m,`Closing the ${devName(k)} put another supply onto the mobile generator at ${siteFn(u.site)} without synchronising, so the generator tripped. Disconnect a generator before closing anything else onto its section.`,'mgg_'+u.site);});}
function doOp0(op,m){const[type,id]=op.k.split(':');play('op');
  if(type==='tx'){const i=+id,t=S.tx[i];
    if(op.act==='close'){if(!t.out)return;
      if(!t.out.ready&&t.out.kind==='bus'&&S.bb){bbLonger(30);incident(m,`T${i+1} was closed onto the faulted busbar ${SECN33[S.bb.sec]}. Busbar protection tripped it straight away, and the repair now takes 30 minutes longer.`,'cct'+i);return;}
      if(!t.out.ready){t.out.until+=30;incident(m,`T${i+1} was closed before ${t.out.kind==='planned'?'its maintenance was finished':t.out.kind==='trip'?'its inspection was finished':'it was repaired'}. Protection tripped it straight away, and it now takes 30 minutes longer to come back.`,'cct'+i);return;}
      const alive=S.tx.some(x=>!x.out);t.out=null;t.em=0;t.sh=0;mark(m,'xfer',`T${i+1} restored`);logE(m,`T${i+1} breaker closed. T${i+1} is back in service.`,'ok');
      if(!alive){const g=groupsOf(edgesNow());if(g.list.some(x=>kindOf(x)==='bad'))logE(m,'Re-energising Blackout Canyon joined it to Watts This.','warn');}}
    else{if(t.out)return;t.out={kind:'open',until:m,ready:true,label:'Switched out by control'};mark(m,'xfer',`T${i+1} opened`);logE(m,`T${i+1} breaker opened. T${i+1} is switched out.`,'warn');}
    return;}
  const k=op.k,nm=devName(k);
  if(type==='pt'){const p=id,T=S.pt[p],ld=()=>Math.round(LF[p].reduce((a,v,i)=>a+srcMW(p,i,p),0));if((op.act==='close')===T.closed)return;
    if(op.act==='open'){const mwv=ld();T.closed=false;mark(m,'xfer',nm+' opened');logE(m,`${ucfirst(nm)} opened: the ${PR[p].name} 11 kV feeders are off their own substation`+(mwv?` (about ${mwv} MW of customers off supply).`:'.'),mwv?'warn':'ok');return;}
    if(T.fault&&!T.fault.ready&&T.fault.flood){T.fault.until+=30;alEv(m,'trip',ucfirst(nm),k,'flooded');incident(m,`The ${nm} was closed onto the flooded switchgear at ${PR[p].name}. It tripped straight away, and the drying and testing now take 30 minutes longer.`,'ptg_'+p,'flood_close');return;}
    if(T.fault&&!T.fault.ready){T.fault.until+=30;alEv(m,'trip',ucfirst(nm),k,'closed onto fault');incident(m,`The ${nm} was closed onto the faulted transformer. It tripped straight away, and the repair now takes 30 minutes longer.`,'ptg_'+p);return;}
    const bad=LF[p].findIndex((v,i)=>{const l=linkOf(p,i);return S.lf[p][i]&&midOn(p,i)&&l&&S.lk[l.k]&&S.lf[l.q][l.j]&&midOn(l.q,l.j)&&subLv(l.q)&&subOn(p)&&grpOf(S.sup[p])!==grpOf(S.sup[l.q]);});
    if(bad>=0){const l=linkOf(p,bad);alEv(m,'trip',ucfirst(nm),k,'out of phase');incident(m,`The ${nm} was closed while ${LFN[p][bad]} was linked at 11 kV to ${PR[l.q].name}, which is on a different grid supply. That paralleled two grid supplies, so the breaker tripped straight away. Open the 11 kV link first.`,'ptg_'+p);return;}
    T.closed=true;if(T.fault&&T.fault.ready)T.fault=null;mark(m,'xfer',nm+' closed');const mwv=ld();
    logE(m,`${ucfirst(nm)} closed: the ${PR[p].name} 33/11 kV transformer is back in service`+(mwv?` and about ${mwv} MW of customers are on from it.`:'.')+(subOn(p)?'':` ${PR[p].name} has no 33 kV supply yet.`),'ok');return;}
  if(type==='mid'){const[p,i]=lfP(id),v=midOn(p,i),fn=LFN[p][i];if((op.act==='close')===v)return;
    if(op.act==='open'){const b=secOff(p,i).length;S.mid[p][i]=false;const lost=secOff(p,i).length>b;mark(m,'xfer',nm+' opened');
      logE(m,`${ucfirst(nm)} opened: ${fn} is split into two halves.`+(lost?` About ${Math.round(lfMW(p,i)*SECF[1])} MW of customers beyond it are off supply.`:''),lost?'warn':'ok');return;}
    S.mid[p][i]=true;const cf=lvConflict(p,i);
    if(cf==='vf'||cf==='grid'){S.mid[p][i]=false;const td=cf==='vf'?'nop:'+id:'lk:'+linkOf(p,i).k;tripDev(td);alEv(m,'trip',ucfirst(devName(td)),td,'out of phase');incident(m,`Closing the ${nm} paralleled ${PR[p].name} with ${cf==='vf'?'Volt Face':'a substation'} on a different grid supply, so protection tripped the ${cf==='vf'?'backfeed':'11 kV link'}. Open one end of ${fn} first.`,'midb_'+id);return;}
    mark(m,'xfer',nm+' closed');logE(m,`${ucfirst(nm)} closed: ${fn} is one feeder again.`,'ok');return;}
  if(type==='mg'){const[p,i]=lfP(id),u=mgAt(id),fn=siteFn(id);if(!u)return;
    if(op.act==='open'){u.pend=false;if(!u.conn){if(u.site){S.mgu.filter(x=>x.site===id).forEach(x=>{x.site=null;x.ret=false;x.lv=false;});logE(m,`The crew has towed the generator at ${fn} back to the yard.`,'info');}return;}u.conn=false;mark(m,'xfer','Generator off');logE(m,`The ${nm} was disconnected. It stays parked there until you send it somewhere else.`,'info');return;}
    u.pend=false;if(u.conn)return;const back=()=>S.mgu.forEach(x=>{if(x!==u&&x.site===id&&x.ret){x.site=null;x.ret=false;x.conn=false;x.lv=false;logE(m,`The ${mgName(x)} it replaced has gone back to the yard.`,'info');}});
    if(id.endsWith('n')){const F=S.lff[p][i],nf=LFN[p][i];
      if(secFeed(p,i,0)!==null){const s=`The crew could not connect the ${nm}: the first half of ${nf} is on supply. Make it dead first, then connect it.`;logE(m,s,'warn');queueAlert(s,'warn',false);return;}
      u.lv=true;u.conn=true;back();const ld=srcMW(p,i,'mgn');mark(m,'xfer','Generator on');
      logE(m,`Mobile generator ${u.n} connected to the LV at the first-half substations of ${nf}: about ${Math.round(ld)} MW of customers are back on (it's the ${mgName(u)}) ${F&&F.sec===0?' while the 11 kV fault is repaired':''}. Disconnect it before you close the feeder breaker or the mid-point switch.`,ld>u.cap?'warn':'ok');return;}
    if(secFeed(p,i,1)!==null){const s=`The crew could not connect the ${nm}: the far end of ${fn} is still live. Make that half dead first (open the mid-point switch or the backfeed), then connect it.`;logE(m,s,'warn');queueAlert(s,'warn',false);return;}
    {const F=S.lff[p][i];u.lv=!!(F&&F.found&&F.sec===1);}
    u.conn=true;back();const ld=srcMW(p,i,'mg');mark(m,'xfer','Generator on');
    if(u.lv){logE(m,`Mobile generator ${u.n} connected to the LV at the second-half substations of ${fn}: about ${Math.round(ld)} MW of customers are back on (it's the ${mgName(u)}) while the 11 kV fault is repaired. Disconnect it before you put the feeder back together.`,ld>u.cap?'warn':'ok');return;}
    logE(m,`Mobile generator ${u.n} connected at the far end of ${fn}: supplying about ${Math.round(ld)} MW (it's the ${mgName(u)}).${ld>u.cap?' That is over its rating, so it will trip: send a bigger one, or open the mid-point switch first.':''}`,ld>u.cap?'warn':'ok');return;}
  if(type==='nop'){const[p,i]=lfP(id),v=S.nop[p][i];if((op.act==='close')===v)return;const mwv=Math.round(lfMW(p,i)),fn=LFN[p][i];
    if(op.act==='close'&&S.lf[p][i]&&midOn(p,i)){alEv(m,'trip',ucfirst(nm),k,'out of phase');incident(m,`The ${nm} was closed while the ${fn} feeder breaker at ${PR[p].name} was still closed. That paralleled Blackout Canyon with Volt Face, which is on a different grid supply, so the backfeed tripped straight away. Open the feeder breaker first.`,'nopb_'+id);return;}
    S.nop[p][i]=op.act==='close';mark(m,'xfer',nm+(v?' opened':' closed'));
    logE(m,v?(S.lf[p][i]?`${ucfirst(nm)} opened.`:`${ucfirst(nm)} opened: about ${mwv} MW of ${fn} customers are off supply.`):`${ucfirst(nm)} closed: ${fn} (about ${mwv} MW) is now fed from Volt Face.`,v&&!S.lf[p][i]?'warn':'ok');return;}
  if(type==='lf'&&op.act==='close'&&floodOn(id.slice(0,2))){const p=id.slice(0,2),T=S.pt[p];T.fault.until+=30;alEv(m,'trip',`${ucfirst(nm)} (${PR[p].name})`,k,'flooded');incident(m,`The ${nm} breaker at ${PR[p].name} was closed onto the flooded switchboard. It tripped straight away, and the drying and testing now take 30 minutes longer.`,'lfb_'+id,'flood_close');return;}
  if(type==='lf'&&op.act==='close'){const[p,i]=lfP(id),l=linkOf(p,i);
    if(l&&S.lk[l.k]&&S.lf[l.q][l.j]&&midOn(p,i)&&midOn(l.q,l.j)&&subLv(l.q)&&subLv(p)&&grpOf(S.sup[p])!==grpOf(S.sup[l.q])){alEv(m,'trip',`${ucfirst(nm)} (${PR[p].name})`,k,'out of phase');incident(m,`The ${nm} breaker at ${PR[p].name} was closed while it was linked at 11 kV to ${PR[l.q].name}, which is on a different grid supply. That paralleled two grid supplies, so the breaker tripped straight away. Open the 11 kV link first.`,'lfb_'+id);return;}
    if(l&&S.lk[l.k]&&S.lf[l.q][l.j]&&midOn(p,i)&&midOn(l.q,l.j)&&subLv(l.q)&&subLv(p))logE(m,`${ucfirst(nm)} closed with the ${devName('lk:'+l.k)} closed: ${PR[p].name} and ${PR[l.q].name} are now paralleled at 11 kV. Open one side to finish the transfer.`,'warn');}
  if(type==='lf'&&op.act==='close'){const[p,i]=lfP(id);if(S.nop[p][i]&&midOn(p,i)){alEv(m,'trip',`${ucfirst(nm)} (${PR[p].name})`,k,'out of phase');incident(m,`The ${nm} breaker at ${PR[p].name} was closed while ${LFN[p][i]} was still fed from Volt Face. That paralleled two different grid supplies, so the breaker tripped straight away. Open the Volt Face backfeed first.`,'lfb_'+id);return;}}
  if(type==='lf'){const[p,i]=lfP(id),v=S.lf[p][i];if((op.act==='close')===v)return;S.lf[p][i]=op.act==='close';const mwv=Math.round(S.c.demand*S.share[p]*LF[p][i]);
    mark(m,'xfer',nm+(v?' opened':' closed'));logE(m,v?`${ucfirst(nm)} at ${PR[p].name} opened: about ${mwv} MW of customers are off supply.`:`${ucfirst(nm)} at ${PR[p].name} closed: about ${mwv} MW of customers are back on.`,v?'warn':'ok');return;}
  if(op.act==='open'){if(!isClosed(k))return;openEdge(k);mark(m,'xfer',nm+' opened');logE(m,`${ucfirst(nm)} opened.`,'info');return;}
  if(isClosed(k))return;
  if(bbOut()&&((type==='bc'&&FSEC[id]===S.bb.sec)||(type==='bs'&&bsSecs(id).includes(S.bb.sec)))){bbLonger(30);alEv(m,'trip',ucfirst(nm),k,'closed onto fault');incident(m,`The ${nm} was closed onto the faulted busbar ${SECN33[S.bb.sec]}. Busbar protection tripped it straight away, and the repair now takes 30 minutes longer.`,elOf(k));return;}
  if(type==='bc'||type==='in'){const f=S.fd[id];if(f.fault&&!f.fault.ready){f.fault.until+=30;alEv(m,'trip',ucfirst(nm),k,'closed onto fault');incident(m,f.fault.planned?`The ${nm} was closed while field staff were still working on the feeder. It tripped straight away, and the work now takes 30 minutes longer.`:`The ${nm} was closed onto the faulted feeder. It tripped straight away, and the repair now takes 30 minutes longer.`,'fdg_'+id);return;}}
  if(type==='it'){const f=S.it[id];if(f.fault&&!f.fault.ready){f.fault.until+=30;alEv(m,'trip',ucfirst(nm),k,'closed onto fault');incident(m,`The ${devName(k)} was closed onto its fault. It tripped straight away, and the repair now takes 30 minutes longer.`,'itg_'+id);return;}}
  const before=groupsOf(edgesNow()),after=groupsOf(edgesNow(k));
  const ends=G=>type==='bc'||type==='in'?[G.IS.of[FSEC[id]],id]:type==='bs'?[G.IS.of[id==='12'?'B1':'B2'],G.IS.of[id==='12'?'B2':'B3']]:type==='tie'?[id,PR[id].nb]:type==='lk'?[LINKS[id].a[0],LINKS[id].b[0]]:[ITS[id].a,ITS[id].b];
  const[ea,eb]=ends(before),ga=before.of(ea),gb=before.of(eb),gj=after.of(ends(after)[0]),kind=kindOf(gj);
  if(kind==='bad'){
    let tripped=[];
    if(type==='tie'&&PR[id].nb==='fm'){const p=id;if(S.fd[p].inc){S.fd[p].inc=false;tripped.push(`${PR[p].name} incomer`);alEv(m,'trip',`${PR[p].name} incomer`,'in:'+p,'out of phase');}
      ITIDS.filter(k2=>(ITS[k2].a===p||ITS[k2].b===p)&&S.it[k2].closed).forEach(k2=>{S.it[k2].closed=false;tripped.push(devName('it:'+k2));alEv(m,'trip',ucfirst(devName('it:'+k2)),'it:'+k2,'out of phase');});}
    else{const g=ga.src.includes('fm')?ga:gb;PIDS.filter(p=>g.nodes.includes(p)&&PR[p].nb==='fm'&&S.tie[p].closed).forEach(p=>{S.tie[p].closed=false;tripped.push(`${NBS.fm.name} tie to ${PR[p].name}`);alEv(m,'trip',`${NBS.fm.name} tie to ${PR[p].name}`,'tie:'+p,'out of phase');});}
    if(type==='bc'||type==='in')S.fd[id].fault=S.fd[id].fault&&S.fd[id].fault.ready?null:S.fd[id].fault;
    alEv(m,'trip',ucfirst(nm),k,'out of phase');incident(m,`Out-of-phase close: closing the ${nm} tried to parallel Watts This with ${gj.src.filter(s=>s!=='fm').map(s=>isBC(s)?'Blackout Canyon':NBS[s].name).filter((v,i,a)=>a.indexOf(v)===i).join(' and ')}, which is on a different grid supply. The ${nm} tripped${tripped.length?', and so did the '+tripped.join(', '):''}.`,elOf(k));
    return;}
  if(type==='bs')S.bs[id].closed=true;
  else if(type==='bc'||type==='in'){if(type==='bc')S.fd[id].brk=true;else S.fd[id].inc=true;S.fd[id].fault=S.fd[id].fault&&S.fd[id].fault.ready?null:S.fd[id].fault;}
  else if(type==='tie')S.tie[id].closed=true;else if(type==='lk')S.lk[id]=true;else{S.it[id].closed=true;if(S.it[id].fault&&S.it[id].fault.ready)S.it[id].fault=null;}
  S.ov[type==='in'?'bc:'+id:k]=0;mark(m,'xfer',nm+' closed');
  if(kind==='par'&&kindOf(ga)!=='par'&&kindOf(gb)!=='par')logE(m,`${ucfirst(nm)} closed. Blackout Canyon is now paralleled with Ampy Place: open one side within ${PAR_MAX} minutes.`,'warn');
  else{const wasOff=!ga.src.length||!gb.src.length;logE(m,`${ucfirst(nm)} closed.`+(wasOff&&gj.src.length?' Supply restored to the dead side.':''),'ok');}
}
const ucfirst=s=>s[0].toUpperCase()+s.slice(1);

function loseSite(m){
  queued=[];const ch=S.chain.length?S.chain.slice(-4):['a loss of supply'];
  const why=ch.length>1?ch.slice(0,-1).join(', ')+' and then '+ch[ch.length-1]:ch[0];
  S.lost={m,why};mark(m,'lost','Site lost');lose(m,'lost','lost','Blackout Canyon lost',(END-m)*10+5000);
  logE(m,`Blackout Canyon lost. After ${why}, all ${PIDS.length===5?'five':'four'} substations were off supply at once.`,'alarm');
  S.net=0;play('lost');fx('pMimic');endShift();
}
function guidance(){
  const off=PIDS.filter(p=>S.sup[p]==='off');
  if(off.length){const p=off[0];return `${PR[p].name} is off supply. Restore it through ${PR[p].fd?'its Blackout Canyon breaker, ':''}${PR[p].nb?'the '+NBS[PR[p].nb].name+' tie or ':''}an interconnector, if that route is healthy.`;}
  const over=Object.keys(S.edL).filter(k=>S.edL[k]>1);
  if(over.length){const k=over[0];if(k.startsWith('tie:')){const nb=PR[k.slice(4)].nb,u=Math.abs(S.inj[nb]||0),sp=S.spare[nb],fl=Math.abs(S.flows[k]||0);if(u>sp&&fl<=PR[k.slice(4)].tie)return `${NBS[nb].name} is supplying ${Math.round(u)} MW but only has ${Math.round(sp)} MW spare, so its ties trip in ${OV_MIN-(S.ov[k]||0)} min. Move a substation back onto Blackout Canyon or onto another route.`;}return `The ${devName(k)} is overloaded and trips in ${OV_MIN-(S.ov[k]||0)} min. ${GAME==='fc'?'Change the generation or flexibility on it.':'Move some load off it.'}`;}
  const wi=worstIsl();if(!wi)return 'Blackout Canyon has no transformers in service. Only substations fed from a neighbour have supply.';
  const pct=Math.round(wi.L*100),dirCut=wi.inj>0?'Cut import':'Cut export',need=Math.ceil(Math.abs(wi.inj)-wi.k*R),t=S.tx[wi.txs[0]];
  const autoTot=SERVICES.reduce((a,s)=>a+S.autoP[s.id],0),how=NOGEN()?'Move a substation onto a neighbour':GAME==='fc'?'using generation and flexibility':'or move a substation onto a neighbour';
  if(pct>120)return `Transformers at ${pct}%, above the 120% emergency rating. Protection trips in ${SHORT_MIN-t.sh} min. ${NOGEN()?how+' now: at least '+need+' MW.':dirCut+' by at least '+need+' MW now, '+how+'.'}`;
  if(pct>100)return `Transformers at ${pct}% on their emergency rating: ${EMERG_MIN-t.em} min to get under 100%. ${NOGEN()?how+': at least '+need+' MW.':dirCut+' by at least '+need+' MW, '+how+'.'}`;
  if(autoTot>.5)return `Armed flexibility is switching in: ${Math.round(autoTot)} MW so far. Loading is ${pct}%.`;
  return `Loading is ${pct}%. Check the next-loss panel.`;
}
function flushAlerts(){
  if(!queued.length)return;
  if(S.tut){queued=[];return;}
  const top=queued.find(q=>q.lvl==='alarm')||queued.find(q=>q.lvl==='warn')||queued[queued.length-1];
  const pause=queued.some(q=>q.pause),fd=queued.find(q=>q.find);if(fd&&!top.find)top.find=fd.find;queued=[];
  showBanner(top,guidance());
  if(pause&&autoPause&&S.running){S.paused=true;acc=0;}
}
function showBanner(a,g){const b=$('banner');b.className='banner '+(a.lvl==='alarm'?'alarm':a.lvl==='warn'?'warn':'');
  const fb=a.find&&canFind(...lfP(a.find))?`<span class="find-cta">${findBtn(...lfP(a.find),true)}<small>Play it as a Fault Lines puzzle while the shift waits. Find it and the repair starts straight away.</small></span>`:'';
  $('bannerMsg').innerHTML=`<b>${fmtT(a.m)}</b>${esc(a.text)}<span class="g">${esc(g)}</span>${fb}`;b.hidden=false;$('resumeBtn').hidden=!(S.paused&&S.running);
  // Show me: the switches the advice talks about, one tap away (on a phone it opens the right substation and flashes it)
  const sm=showMe(),bs=$('bnShow');bs.hidden=!sm.length;bs.innerHTML=sm.length?`<span class="sm-k">Show me</span>`+sm.map(k=>`<button type="button" class="btn sm-b" data-goto="${k}" data-bn="1"><span class="sm-s">Show me</span><span class="sm-l">${esc(ucfirst(devName(k)))}</span></button>`).join(''):'';
  bannerMini(PHONE);}
// The devices the banner's advice points at: for a substation off supply, its breaker, its tie and its interconnectors;
// for an overloaded tie or interconnector, that circuit.
function showMe(){const off=PIDS.filter(p=>S.sup[p]==='off'),out=[];
  if(off.length){const p=off[0],fdBad=!!(S.fd&&S.fd[p]&&S.fd[p].fault);
    // healthy routes first: a faulted feeder's breaker goes last, a faulted interconnector isn't offered
    if(PR[p].fd&&!fdBad)out.push('bc:'+p);if(PR[p].nb)out.push('tie:'+p);ITIDS.forEach(k=>{if(ITS[k]&&(ITS[k].a===p||ITS[k].b===p)&&!(S.it&&S.it[k]&&S.it[k].fault))out.push('it:'+k);});
    if(PR[p].fd&&fdBad)out.push('bc:'+p);}
  else{const over=Object.keys(S.edL||{}).filter(k=>S.edL[k]>1);if(over.length)out.push(over[0]);}
  return out.filter(k=>SELBOX[k]).slice(0,4);}
// On a phone the banner starts as two lines with Show me, More and Resume, so the diagram stays in view
function bannerMini(on){const b=$('banner');b.classList.toggle('mini',!!on&&PHONE);const m=$('bnMore');m.hidden=!PHONE;m.textContent=b.classList.contains('mini')?'More':'Less';m.setAttribute('aria-expanded',String(!b.classList.contains('mini')));}
// A phone on its side at the start of a shift: bring the diagram to the top, and say once that it plays best upright
function sideStart(){setTimeout(()=>{const pm=$('pMimic');if(pm)window.scrollTo({top:pm.getBoundingClientRect().top+window.scrollY-4});},60);
  let seen=false;try{seen=!!localStorage.getItem('lc-orient-hint');localStorage.setItem('lc-orient-hint','1');}catch(e){}if(seen)return;
  const h=document.createElement('div');h.className='orient-hint';h.setAttribute('role','status');h.textContent='Tip: Losing Control plays best with your phone upright';
  document.body.appendChild(h);const go=()=>h.remove();h.addEventListener('click',go);setTimeout(go,6000);}
function hideBanner(){$('banner').hidden=true;}
function tidyFindCta(){const c=document.querySelector('#bannerMsg .find-cta');if(!c)return;const b=c.querySelector('[data-find]');if(!b||!canFind(...lfP(b.dataset.find)))c.remove();}

/* ---------- Effects ---------- */
function fx(id){if(S.silent)return;const p=$('pMimic');p.classList.remove('flashing');void p.offsetWidth;p.classList.add('flashing');
  const g=$(id);if(g&&g!==p&&!RMQ.matches&&g.getBBox)try{const b=g.getBBox(),cx=b.x+b.width/2,cy=b.y+b.height/2,m=$('mimic'),ns='http://www.w3.org/2000/svg',sp=document.createElementNS(ns,'g');
    sp.setAttribute('class','spark');sp.setAttribute('transform',`translate(${cx.toFixed(1)} ${cy.toFixed(1)})`);
    sp.innerHTML='<circle class="sp-c" r="9"/>'+[0,45,90,135,180,225,270,315].map((a,j)=>`<path class="sp-r" d="M0 -${j%2?8:10} V-${j%2?15:20}" transform="rotate(${a+(j%2?10:0)})"/>`).join('');
    m.appendChild(sp);setTimeout(()=>sp.remove(),900);}catch(e){}
  if(g&&g!==p){g.classList.remove('tripflash');setTimeout(()=>{g.classList.add('tripflash');setTimeout(()=>g.classList.remove('tripflash'),1800);},10);}}

/* ---------- Diagram ---------- */
const SELBOX={};
const arw=(id,x,y)=>`<path id="${id}" class="arw hid" d="M${x-6} ${y-4}L${x+6} ${y-4}L${x} ${y+5}Z"/>`;
function setArw(id,v,axis){const e=$(id);if(!e)return;const on=Math.abs(v)>=.5;e.classList.toggle('hid',!on);if(!on)return;
  const r=axis==='v'?(v>0?0:180):(v>0?-90:90);const t=`rotate(${r}deg)`;if(e.style.transform!==t)e.style.transform=t;}
const TIEARW={hw:[96,330,-1],ml:[300,603,-1],rv:[1000,633,1],js:[1085,330,1]};
const ADJ_TIP={batt:['Discharge more: offsets Hertz House\'s load','Charge more: adds load at Hertz House'],dsr:['Reduce demand more','Reduce demand less'],chp:['Run the gas engine harder','Run the gas engine less'],solar:['Curtail less','Curtail more'],wind:['Curtail less','Curtail more']};
function adjBtn(id,x,y,d){const up=d>0,tip=(ADJ_TIP[id]||['Turn up','Turn down'])[up?0:1];return `<g class="adj" id="adj_${id}_${up?'u':'d'}" data-adj="${id}" data-d="${d}" role="button" aria-label="${tip}"><title>${tip}</title><rect x="${x}" y="${y}" width="22" height="19" rx="4"/><path d="${up?`M${x+5} ${y+13.5}h12l-6-8z`:`M${x+5} ${y+5.5}h12l-6 8z`}"/></g>`;}
// remote switches on the diagram are drawn square, like the remote breakers
function gkRemoteDraw(){if(!S.sc.remote||!S.sc.remote.length)return;const sq=(id,k)=>{const e=$(id);if(e&&remoteSw(k))e.setAttribute('rx','1.5');};
  PIDS.forEach(p=>{sq('tsw_'+p,'tie:'+p);(LF[p]||[]).forEach((_,i)=>{sq('midb_'+p+i,'mid:'+p+i);sq('nopb_'+p+i,'nop:'+p+i);});});
  ITIDS.forEach(k=>sq('itsw_'+k,'it:'+k));LKIDS.forEach(k=>sq('lksw_'+k,'lk:'+k));}
function buildMimic(){gfxReset();
  const ng=S&&NOGEN();
  let s=`<text id="snm_gsp" class="t-bus snm" x="400" y="26">STEVE TOWERS GSP · 132 kV</text><line class="bus hv" x1="400" y1="40" x2="800" y2="40"/>`;
  s+=`<rect class="hit" data-sel="nb:kn" x="12" y="222" width="104" height="398"/>
    <text id="snm_kn" class="nb-name kn snm" x="16" y="236">AMPY PLACE</text><text id="nbs_kn" class="nb-s" x="16" y="251">Spare 65 MW</text><text class="nb-r" x="16" y="264">Same grid supply</text>
    <line class="bus nbus kn" x1="40" y1="276" x2="40" y2="618"/>`;
  s+=`<rect class="hit" data-sel="nb:fm" x="1074" y="222" width="122" height="428"/>
    <text id="snm_fm" class="nb-name fm snm" x="1188" y="236" text-anchor="end">WATTS THIS</text><text id="nbs_fm" class="nb-s" x="1188" y="251" text-anchor="end">Spare 60 MW</text><text class="nb-r" x="1188" y="264" text-anchor="end">Different grid supply</text>
    <line class="bus nbus fm" x1="1160" y1="276" x2="1160" y2="648"/>`;
  SELBOX['nb:kn']=[10,220,110,402];SELBOX['nb:fm']=[1072,220,126,432];
  TXX.forEach((x,i)=>{
    s+=`<g id="cct${i}" class="cct"><defs><radialGradient id="txHG${i}"><stop id="txHS${i}a" offset="0" stop-color="#4aa3ff" stop-opacity=".5"/><stop id="txHS${i}b" offset="1" stop-color="#4aa3ff" stop-opacity="0"/></radialGradient></defs>
    <circle id="txh${i}" class="txheat" cx="${x}" cy="103" r="36" fill="url(#txHG${i})"/>
    <line id="ca${i}" class="cond hv" x1="${x}" y1="40" x2="${x}" y2="76"/><line id="fa${i}" class="flow" x1="${x}" y1="44" x2="${x}" y2="76"/>
    <rect class="brk" id="hb${i}" x="${x-6}" y="50" width="12" height="12"/>
    <circle class="wdg hv" cx="${x}" cy="92" r="16"/><circle class="wdg mv" cx="${x}" cy="114" r="16"/>
    <line id="cb${i}" class="cond mv" x1="${x}" y1="130" x2="${x}" y2="${BCY}"/><line id="fb${i}" class="flow" x1="${x}" y1="134" x2="${x}" y2="${BCY-4}"/>
    <rect class="brk sw" id="lb${i}" x="${x-8}" y="158" width="16" height="16"/>
    <g id="bolt${i}" hidden><path class="bolt" d="M${x-24} 66 l-8 14 h7 l-5 13 l12 -17 h-7 l6 -10 z"/></g>
    <text class="tx-name" x="${x+22}" y="88">T${i+1}</text>
    <text id="load${i}" class="tx-load" x="${x+22}" y="106">0%</text>
    <text id="flow${i}" class="tx-flow" x="${x+22}" y="121">0 MW</text>
    <rect class="tbar" x="${x+22}" y="127" width="62" height="6" rx="2"/><rect id="tf${i}" class="tfill" x="${x+22}" y="127" width="0" height="6" rx="2"/>
    <text id="tt${i}" class="ttxt" x="${x+22}" y="146">60°C</text>
    <text id="em${i}" class="tx-em" x="${x+22}" y="162"></text>${arw('txa'+i,x,143)}
    <rect class="hit" data-sel="tx:${i}" x="${x-24}" y="46" width="132" height="132"/></g>`;
    SELBOX['tx:'+i]=[x-26,44,136,136];});
  ['B1','B2','B3'].forEach(sc=>{s+=`<line class="bus mv" id="bus_${sc}" x1="${SECS[sc].x1}" y1="${BCY}" x2="${SECS[sc].x2}" y2="${BCY}"/>`;});
  {const BBX={B1:300,B2:600,B3:780};['B1','B2','B3'].forEach(sc=>{s+=`<text id="bbt_${sc}" class="fd-t bb-t" x="${BBX[sc]}" y="${BCY-9}" text-anchor="middle"></text>`;});}
  s+=`<text id="snm_bc" class="t-bus snm" x="1000" y="${BCY-10}" text-anchor="end">BLACKOUT CANYON 33 kV</text>`;
  BSIDS.forEach(k=>{const x=BSX[k];s+=`<g id="bsg_${k}"><rect id="bsb_${k}" class="brk sw" x="${x-8}" y="${BCY-8}" width="16" height="16"/><text class="bs-t" x="${x}" y="${BCY+24}" text-anchor="middle">BS</text>${arw('bsa_'+k,x,BCY-16)}
    <rect class="hit" data-sel="bs:${k}" x="${x-18}" y="${BCY-26}" width="36" height="56"/></g>`;SELBOX['bs:'+k]=[x-15,BCY-15,30,30];});
  PIDS.forEach(p=>{const P=PR[p],x=P.fx,sw=TIESW[p],py=pY(p);
    if(P.fd)s+=`<g id="fdg_${p}"><line id="fdl_${p}" class="cond mv fd-${p}" x1="${x}" y1="${BCY}" x2="${x}" y2="${PY}"/><line id="fdf_${p}" class="flow" x1="${x}" y1="${BCY+34}" x2="${x}" y2="${PY-4}"/>
      <rect id="fbk_${p}" class="brk sw" x="${x-9}" y="${BCY+14}" width="18" height="18"/>
      <rect id="fin_${p}" class="brk sw" x="${x-9}" y="${PY-50}" width="18" height="18"/><text class="bs-t" x="${x-14}" y="${PY-37}" text-anchor="end">IN</text>
      <g id="fdb_${p}" hidden><path class="bolt" d="M${x+20} 238 l-8 14 h7 l-5 13 l12 -17 h-7 l6 -10 z"/></g>
      <text id="fdt_${p}" class="fd-t" x="${p==='ml'?x-14:x+14}" y="${BCY+28}"${p==='ml'?' text-anchor="end"':''}></text>
      <text id="fdv_${p}" class="fd-v" x="${x+12}" y="262"></text>${arw('fda_'+p,x,252)}
      <rect class="hit" data-sel="bc:${p}" x="${x-22}" y="${BCY+6}" width="44" height="38"/></g>`;
    if(P.fd)SELBOX['bc:'+p]=[x-16,BCY+8,32,32],SELBOX['in:'+p]=[x-16,PY-57,32,32];
    s+=`<rect class="hit" data-sel="prim:${p}" x="${P.x1-4}" y="${py-38}" width="${P.x2-P.x1+8}" height="48"/>
      <line id="pb_${p}" class="bus mv" x1="${P.x1}" y1="${py}" x2="${P.x2}" y2="${py}"/>
      <text id="pn_${p}" class="p-net" x="${P.x2}" y="${py-9}" text-anchor="end"></text>`;
    // control room: name and supply beside the 33/11 kV transformer; generation game: on the busbar, where the generators leave room
    {const L=GAME==='cr'&&(ng||!ASSETS.some(a=>a.prim===p&&a.type!=='load'))&&ASSETS.find(a=>a.id==='load_'+p),// beside the transformer unless generators sit there
      nx=L?L.x+17:P.lx||P.x1,ny=L?py+44:py-22;
      s+=`<text id="snm_${p}" class="p-name snm" x="${nx}" y="${ny}">${P.name.toUpperCase()}</text><text id="ps_${p}" class="p-stat" x="${nx}" y="${ny+14}">From BC</text>`;
      if(L)s+=`<rect class="hit" data-sel="prim:${p}" x="${nx-2}" y="${ny-16}" width="${P.name.length*10+8}" height="34"/>`;}
    if(P.fd)s+=`<rect class="hit" data-sel="in:${p}" x="${x-22}" y="${PY-62}" width="44" height="42"/>`;
    SELBOX['prim:'+p]=[P.x1-6,py-40,P.x2-P.x1+12,52];
    if(P.nb)s+=`<g id="tieg_${p}"><path id="tl_${p}" class="tie-l ${P.nb}" d="${sw.path}"/><path id="tf_${p}" class="flow idle" d="${sw.path}"/>
      <rect id="tsw_${p}" class="brk sw open man" x="${sw.x-9}" y="${sw.y-9}" width="18" height="18" rx="${CREW_ON?9:0}"/>
      <text id="tt_${p}" class="tie-t" x="${sw.lx}" y="${sw.ly}" text-anchor="${sw.anc}">open</text>${arw('tia_'+p,TIEARW[p][0],TIEARW[p][1])}
      <rect class="hit" data-sel="tie:${p}" x="${sw.x-24}" y="${sw.y-22}" width="48" height="52"/></g>`;
    if(P.nb)SELBOX['tie:'+p]=[sw.x-17,sw.y-17,34,34];
  });
  ITIDS.forEach(k=>{const t=ITS[k],x1=PR[t.a].x2,x2=PR[t.b].x1;
    if(t.v){s+=`<g id="itg_${k}"><path id="itl_${k}" class="tie-l it" d="M${t.x} ${pY(t.a)} V${pY(t.b)}"/><path id="itf_${k}" class="flow idle" d="M${t.x} ${pY(t.a)} V${pY(t.b)}"/>
      <rect id="itsw_${k}" class="brk sw open man" x="${t.x-9}" y="${t.sy-9}" width="18" height="18" rx="${CREW_ON?9:0}"/>
      <text id="itt_${k}" class="tie-t" x="${t.left?t.x-14:t.x+14}" y="${t.sy+4}" text-anchor="${t.left?'end':'start'}">open</text>${arw('ita_'+k,t.x,t.sy-38)}
      <rect class="hit" data-sel="it:${k}" x="${t.left?t.x-40:t.x-22}" y="${t.sy-22}" width="${t.left?80:102}" height="${t.left?56:44}"/></g>`;
      SELBOX['it:'+k]=[t.x-17,t.sy-17,34,34];return;}
    s+=`<g id="itg_${k}"><path id="itl_${k}" class="tie-l it" d="M${x1} ${PY} H${x2}"/><path id="itf_${k}" class="flow idle" d="M${x1} ${PY} H${x2}"/>
      <rect id="itsw_${k}" class="brk sw open man" x="${t.x-9}" y="${PY-9}" width="18" height="18" rx="${CREW_ON?9:0}"/>
      <text id="itt_${k}" class="tie-t" x="${t.x}" y="${PY+26}" text-anchor="middle">open</text>${arw('ita_'+k,t.x,PY-15)}
      <rect class="hit" data-sel="it:${k}" x="${t.x-22}" y="${PY-22}" width="44" height="54"/></g>`;
    SELBOX['it:'+k]=[t.x-17,PY-17,34,34];});
  ASSETS.filter(a=>PIDS.includes(a.prim)&&(!ng||a.type==='load')).forEach(a=>{const x=a.x,bY=pY(a.prim),ay=bY+(a.type==='load'?TXD:0),y=ay+48+(a.type==='load'?LVD:0);let sym='';const col=a.col||'var(--muted)';
    if(a.type==='load'){const p=a.prim,by=ay+16;
      sym=LDX.map((dx,i)=>LV_ON?`<line id="lfl_${p}${i}" class="cond mv" x1="${x+dx}" y1="${by}" x2="${x+dx}" y2="${ay+44}"/><line id="lfm_${p}${i}" class="cond mv" x1="${x+dx}" y1="${ay+56}" x2="${x+dx}" y2="${y+4}"/><line id="lff0_${p}${i}" class="flow fl-lv idle" x1="${x+dx}" y1="${by}" x2="${x+dx}" y2="${ay+44}"/><line id="lff1_${p}${i}" class="flow fl-lv idle" x1="${x+dx}" y1="${ay+56}" x2="${x+dx}" y2="${y+4}"/><rect id="lfb_${p}${i}" class="brk sw" x="${x+dx-6}" y="${by+6}" width="12" height="12"/><rect id="midb_${p}${i}" class="brk sw man mid" x="${x+dx-6}" y="${ay+44}" width="12" height="12" rx="6"/>${bld(x+dx,y+3,p,i)}${boltAt('lfx0_'+p+i,x+dx,ay+39)}${boltAt('lfx1_'+p+i,x+dx,ay+63)}<g id="lfq_${p}${i}" class="lfq" hidden><title>Fault on this feeder: location not known yet</title><circle cx="${x+dx-9}" cy="${ay+50}" r="4.6"/><text x="${x+dx-9}" y="${ay+52.6}" text-anchor="middle">?</text></g>`
        :`<line id="lfl_${p}${i}" class="cond mv" x1="${x+dx}" y1="${by}" x2="${x+dx}" y2="${y+4}"/><line id="lff0_${p}${i}" class="flow fl-lv idle" x1="${x+dx}" y1="${by}" x2="${x+dx}" y2="${y+4}"/><rect id="lfb_${p}${i}" class="brk sw" x="${x+dx-6}" y="${by+8}" width="12" height="12"/>${bld(x+dx,y+3,p,i)}`).join('');
      if(PRIO_ON)LDX.forEach((dx,i)=>{const P=prioAny(p,i);if(!P)return;const fx=x+dx+12,K=PRK[P.kind];sym+=`<g id="pri_${p}${i}" class="pri pri-${P.kind}"><title>${esc(P.name)}</title><circle cx="${fx}" cy="${y-3}" r="7"/><text x="${fx}" y="${y+0.3}" text-anchor="middle">${K.ch}</text></g>`;});
      if(LV_ON)LDX.forEach((dx,i)=>{const fx=x+dx;sym+=`<g id="mgg_${p}${i}" class="mg" hidden><path class="mg-l" d="M${fx} ${VF_ON&&VFI.includes(i)?y+40:y+17} V${y+45.5}"/><circle cx="${fx}" cy="${y+52}" r="6.5"/><text x="${fx}" y="${y+55}" text-anchor="middle">G</text><g class="mg-ex"><circle cx="${fx+6}" cy="${y+46}" r="2"/><circle cx="${fx+6}" cy="${y+46}" r="2"/></g></g>`;SELBOX['mg:'+p+i]=[fx-9,y+43,18,18];
        sym+=`<g id="mgg_${p}${i}n" class="mg mgn" hidden><title>Mobile generator on the LV at the first-half substations</title><path class="mg-l" d="M${fx-3} ${ay+37} H${fx-7.5}"/><circle cx="${fx-13}" cy="${ay+37}" r="6"/><text x="${fx-13}" y="${ay+39.8}" text-anchor="middle">G</text><g class="mg-ex"><circle cx="${fx-19}" cy="${ay+31}" r="2"/><circle cx="${fx-19}" cy="${ay+31}" r="2"/></g></g>`;SELBOX['mg:'+p+i+'n']=[fx-21,ay+29,16,16];});
      s+=`<line id="alb_load_${p}" class="cond mv" x1="${x+LDX[0]-2}" y1="${by}" x2="${x+LDX[2]+2}" y2="${by}" style="stroke-width:3"/>`;
      if(VF_ON)VFI.forEach(i=>{const fx=x+LDX[i];sym+=`<path id="nopl_${p}${i}" class="vf-l" d="M${fx} ${y+17} V${y+24} M${fx} ${y+34} V${y+40}"/><rect id="nopb_${p}${i}" class="brk sw nop open" x="${fx-5}" y="${y+24}" width="10" height="10" rx="5"/>`;});}
    // illustrated generators: drawn in the asset's colour (--sc), about 30 wide and 28 tall from y
    if(a.type==='dsr')sym=`<g class="gi"><path class="gi-f" d="M${x-14} ${y+27} V${y+13} L${x-7} ${y+8} V${y+13} L${x} ${y+8} V${y+13} H${x+14} V${y+27} Z"/><path class="gi-w" d="M${x-10} ${y+17} h3 M${x-3} ${y+17} h3"/><path class="gi-a" d="M${x+7} ${y+14} V${y+24} M${x+3.5} ${y+20.5} L${x+7} ${y+24} L${x+10.5} ${y+20.5}"/></g>`;
    if(a.type==='solar')sym=`<g class="gi"><circle class="gi-sun" cx="${x-12}" cy="${y+1}" r="3.6"/><path class="gi-f" d="M${x-15} ${y+21} L${x-8} ${y+5} H${x+15} L${x+8} ${y+21} Z"/><path class="gi-g" d="M${x-0.3} ${y+5} L${x-7.3} ${y+21} M${x+7.3} ${y+5} L${x+0.3} ${y+21} M${x-11.5} ${y+13} H${x+11.5}"/><path class="gi-l" d="M${x-4} ${y+21} V${y+27} M${x+4} ${y+21} V${y+27}"/></g>`;
    if(a.type==='wind'){const hy=y+10,bl=r=>`<path class="gi-bl" transform="rotate(${r} ${x} ${hy})" d="M${x} ${hy} C${x+2.2} ${hy-4} ${x+1.4} ${hy-10} ${x} ${hy-13} C${x-1} ${hy-9} ${x-1.6} ${hy-4} ${x} ${hy} Z"/>`;
      sym=`<g class="gi"><path class="gi-t" d="M${x-2.3} ${y+28} L${x-.8} ${hy} H${x+.8} L${x+2.3} ${y+28} Z"/><g id="blades" class="blades"><circle cx="${x}" cy="${hy}" r="13.5" fill="none" stroke="none"/>${bl(0)+bl(120)+bl(240)}</g><circle class="gi-hub" cx="${x}" cy="${hy}" r="2"/></g>`;}
    if(a.type==='batt')sym=`<g class="gi"><rect class="gi-f gi-o" x="${x-14}" y="${y+5}" width="26" height="18" rx="3"/><rect class="gi-term" x="${x+12}" y="${y+10}" width="3" height="8" rx="1"/><rect id="battLvl" class="gi-lvl" x="${x-12}" y="${y+7}" width="22" height="14" rx="1.5"/><path class="gi-bolt" d="M${x} ${y+8} l-3.5 6.5 h3 l-1.5 5 l4.5 -7 h-3 l1.5 -4.5 z"/></g>`;
    if(a.type==='chp')sym=`<g id="gi_chp" class="gi chp"><circle class="gi-smoke" cx="${x+10}" cy="${y-1}" r="2.6"/><circle class="gi-smoke s2" cx="${x+12}" cy="${y-5}" r="2"/><path class="gi-f" d="M${x-14} ${y+28} V${y+14} L${x-6} ${y+9} V${y+14} L${x+2} ${y+9} V${y+14} H${x+8} V${y+2} H${x+12} V${y+28} Z"/><path class="gi-w" d="M${x-10} ${y+19} h3 M${x-3} ${y+19} h3 M${x-10} ${y+23} h3 M${x-3} ${y+23} h3"/></g>`;
    s+=a.type==='load'?`<g id="ptg_${a.prim}" class="ptg"><title>${esc(PR[a.prim].name)} 33/11 kV transformer and its automatic 33 kV breaker</title><line id="al_${a.id}" class="cond mv" x1="${x}" y1="${bY}" x2="${x}" y2="${bY+33}"/><line id="alt_${a.id}" class="cond mv" x1="${x}" y1="${bY+63}" x2="${x}" y2="${ay+16}"/>
      <rect id="ptb_${a.prim}" class="brk sw" x="${x-7}" y="${bY+12}" width="14" height="14"/><circle class="wdg mv" cx="${x}" cy="${bY+42}" r="9"/><circle class="wdg mv" cx="${x}" cy="${bY+54}" r="9"/>
      <g id="ptf_${a.prim}" hidden><path class="bolt" d="M${x-14} ${bY+32} l-6 10 h5 l-4 10 l9 -13 h-5 l4 -7 z"/></g><text id="ptt_${a.prim}" class="fd-t" x="${x+14}" y="${bY+24}"></text>
      <rect class="hit" data-sel="pt:${a.prim}" x="${x-15}" y="${bY+2}" width="30" height="${TXD+8}"/></g>`:`<line id="al_${a.id}" class="cond mv" x1="${x}" y1="${ay}" x2="${x}" y2="${y}"/><line id="afl_${a.id}" class="flow" x1="${x}" y1="${ay+4}" x2="${x}" y2="${y}"/>`;
    s+=`
      <g class="asym" style="--sc:${a.type==='load'?'var(--ink)':col}">${sym}</g>
      <text class="a-name" x="${x}" y="${y+46+(a.type==='load'&&VF_ON?10:0)+(a.type==='load'&&LV_ON?14:0)}" text-anchor="middle" style="fill:${a.type==='load'?'var(--muted)':col}">${a.name}</text>
      <text id="av_${a.id}" class="a-val" x="${x}" y="${y+62+(a.type==='load'&&VF_ON?10:0)+(a.type==='load'&&LV_ON?14:0)}" text-anchor="middle">0 MW</text>
      <text id="as_${a.id}" class="a-sub" x="${x}" y="${y+77+(a.type==='load'&&VF_ON?10:0)+(a.type==='load'&&LV_ON?14:0)}" text-anchor="middle"></text>
      <rect class="hit" data-sel="as:${a.id}" x="${x-30}" y="${a.type==='load'?y+24:y-8}" width="${a.type==='load'?60:48}" height="${a.type==='load'?60:92}"/>`;
    if(a.type==='load')LDX.forEach((dx,i)=>{s+=LV_ON?`<rect class="hit" data-sel="lf:${a.prim}${i}" x="${x+dx-12}" y="${ay+16}" width="24" height="24"/><rect class="hit" data-sel="mid:${a.prim}${i}" x="${x+dx-12}" y="${ay+40}" width="24" height="22"/><rect class="hit" data-sel="lf:${a.prim}${i}" x="${x+dx-12}" y="${ay+62}" width="24" height="${y+20-ay-62}"/>`:`<rect class="hit" data-sel="lf:${a.prim}${i}" x="${x+dx-11}" y="${ay+18}" width="22" height="${y-ay+4}"/>`;SELBOX['lf:'+a.prim+i]=[x+dx-10,ay+20,20,20];if(LV_ON){SELBOX['ptw:'+a.prim+i]=[x+dx-8,ay+42,16,16];SELBOX['mid:'+a.prim+i]=[x+dx-8,ay+42,16,16];s+=`<rect id="mgh_${a.prim}${i}" class="hit" data-sel="mg:${a.prim}${i}" x="${x+dx-12}" y="${y+42}" width="24" height="21" hidden/><rect id="mgh_${a.prim}${i}n" class="hit" data-sel="mg:${a.prim}${i}n" x="${x+dx-21}" y="${ay+29}" width="16" height="16" hidden/>`;}
      if(VF_ON&&VFI.includes(i)){s+=LV_ON?`<rect class="hit" data-sel="nop:${a.prim}${i}" x="${x+dx-12}" y="${y+20}" width="24" height="22"/>`:`<rect class="hit" data-sel="nop:${a.prim}${i}" x="${x+dx-11}" y="${y+19}" width="22" height="22"/>`;SELBOX['nop:'+a.prim+i]=[x+dx-9,y+20,18,18];}});
    if(a.type!=='load')s+=adjBtn(a.id,x+19,y-4,1)+adjBtn(a.id,x+19,y+18,-1);
    if(a.type==='load')SELBOX['pt:'+a.prim]=[x-14,bY+2,28,TXD+8];
    SELBOX['as:'+a.id]=a.type==='load'?[x+LDX[0]-12,y-10,LDX[2]-LDX[0]+24,96]:[x-32,y-10,76,96];});
  LKIDS.forEach(k=>{const L=LINKS[k],A=ASSETS.find(a=>a.id==='load_'+L.a[0]),B=ASSETS.find(a=>a.id==='load_'+L.b[0]);if(!A||!B)return;
    const y=pY(L.a[0])+TXD+48+LVD,xa=A.x+LDX[L.a[1]],xb=B.x+LDX[L.b[1]],oa=xa+(L.a[1]===2?22:-22),ob=xb+(L.b[1]===0?-22:22),yl=y+100,mx=(oa+ob)/2;
    s+=`<g id="lkg_${k}"><path id="lkl_${k}" class="lk-l" d="M${xa} ${y+17} V${y+22} H${oa} V${yl} H${ob} V${y+22} H${xb} V${y+17}"/>
      <rect id="lksw_${k}" class="brk sw open man" x="${mx-8}" y="${yl-8}" width="16" height="16" rx="8"/><text id="lkt_${k}" class="tie-t" x="${mx}" y="${yl+20}" text-anchor="middle">open</text>
      <rect class="hit" data-sel="lk:${k}" x="${mx-24}" y="${yl-20}" width="48" height="46"/></g>`;SELBOX['lk:'+k]=[mx-15,yl-15,30,30];});
  if(VF_ON){s+=`<g id="vfg"><text id="snm_vf" class="nb-name vf snm" x="16" y="34">VOLT FACE 11 kV</text><text id="nbs_vf" class="nb-s" x="16" y="49">Spare 44 MW</text><text class="nb-r" x="16" y="62">Backfeeds 11 kV demand feeders</text><text class="nb-r" x="16" y="75">Different grid supply: open first</text>
      <path class="vf-l" d="M16 84 h26"/><rect class="brk sw nop open" x="46" y="79" width="10" height="10" rx="5"/><text class="nb-r" x="62" y="88">backfeed under each feeder</text>
      <rect class="hit" data-sel="nb:vf" x="8" y="18" width="210" height="76"/></g>`;SELBOX['nb:vf']=[8,18,210,76];}
  if(S.sc.gsp)s+=`<text id="gspT" class="gsp-t" x="812" y="44"></text>`;
  if(CREW_ON)SELBOX.depot=[1080,22,114,74];
  if(cmxOn())s+=`<defs><pattern id="cmxHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="cmx-h1" width="8" height="8"/><line class="cmx-h2" x1="0" y1="0" x2="0" y2="8"/></pattern></defs>`;
  if(cmxOn())PIDS.forEach(p=>{const a=ASSETS.find(x=>x.id==='load_'+p);if(!a)return;const t=pY(p)+6,b=pY(p)+TXD+48+LVD+86,l=a.x-54,w=108;
    s+=`<g id="cmx_${p}" class="cmx" hidden><title>No comms to ${esc(PR[p].name)}: its state is unknown</title><rect class="cmx-b" x="${l}" y="${t}" width="${w}" height="${b-t}" rx="8"/>
      <rect class="cmx-tag" x="${l+6}" y="${t+6}" width="${w-12}" height="16" rx="8"/><text id="cmxt_${p}" class="cmx-t" x="${l+w/2}" y="${t+17.5}" text-anchor="middle">NO COMMS</text></g>`;});
  s+=`<rect id="coachRing" class="coach-ring" x="0" y="0" width="0" height="0" rx="10" visibility="hidden"/>`;
  if(CREW_ON){s+=`<g class="depot"><text class="nb-name crew-n" x="1188" y="34" text-anchor="end">CREW DEPOT</text><text class="nb-r" x="1188" y="48" text-anchor="end">${S.crews.length===1?"1 field crew":S.crews.length+" field crews"}</text>${LV_ON?'<text id="yardT" class="nb-r yard-t" x="1086" y="83" text-anchor="end"></text>':''}<g class="depot-i"><path class="dp-b" d="M1090 75 L1105 64 L1120 75 V89 H1090 Z"/><rect class="dp-d" x="1097" y="77" width="16" height="12" rx="1"/><path class="dp-l" d="M1097 80.5 h16 M1097 84 h16 M1097 87.5 h16"/></g></g><g id="crews">`+
    [1,2,3].map(n=>`<g id="crew${n}" class="crew"><g class="crew-park"><g class="pk-v" transform="translate(-17 1) scale(.62)">${VAN_FIG}</g><g class="pk-c" transform="translate(-29 4.4) scale(.55)">${CONE(0,0)}</g></g><ellipse class="gsh crew-sh" cx="0" cy="4.6" rx="5.6" ry="1.5"/><g class="crew-b">${CREW_FIG}<path class="cf-kn" d="M-1.5 -3.5 L-4.5 1.2 L-.5 3.8 M1.5 -3.5 L3.4 3.8"/><g class="cf-clip"><rect x="-8.6" y="-9.6" width="4.4" height="5.6" rx=".6"/><path d="M-7.8 -8 h2.8 M-7.8 -6.6 h2.8 M-7.8 -5.2 h2"/></g></g><g class="crew-van"><g id="van${n}">${VAN_FIG}</g></g><g class="crew-tag"><circle id="crr${n}" class="crew-ring" cx="6.2" cy="-16.4" r="6.4" pathLength="100" transform="rotate(-90 6.2 -16.4)" visibility="hidden"/><circle cx="6.2" cy="-16.4" r="3.9"/><text class="crew-t" x="6.2" y="-14.3" text-anchor="middle">${n}</text></g><text id="crs${n}" class="crew-s" x="0" y="13" text-anchor="middle"></text></g>`).join('')+'</g>';}
  s+=`<rect id="selbox" class="selbox" x="0" y="0" width="0" height="0" rx="6" visibility="hidden"/>`;
  if(GAME==='fc')s=s.replace(/<rect class="hit" data-sel="(?:bc|in|tie|it|bs|lf|nop|lk|nb|pt):[^"]*"[^>]*\/>/g,'');
  {const lg=$('lgLK');if(lg)lg.hidden=!LKIDS.length;}
  if(S.flood){const P=PR[S.flood.p],x=P.x2-125,lbl=`${P.name} basement: flood water against the 11 kV switchgear`;
    s+=`<g id="flood" class="flood" hidden><title>${lbl}</title><rect class="fl-box" x="${x}" y="356" width="112" height="96" rx="4"/><rect id="flood_w" class="fl-w" x="${x+1}" y="451" width="110" height="0"/>
      <line class="fl-sg" x1="${x}" x2="${x+112}" y1="384" y2="384"/><text class="fl-k" x="${x+6}" y="370">RIVER OHM</text><text class="fl-k" x="${x+106}" y="398" text-anchor="end">switchgear</text>
      <text id="flood_t" class="fl-t" x="${x+56}" y="468" text-anchor="middle"></text><rect class="hit" data-sel="pt:${S.flood.p}" x="${x}" y="356" width="112" height="118"/></g>`;}
  buildChips();hidePick();
  const el=$('mimic');el.setAttribute('viewBox',PIDS.includes('kc')?(LVD?'0 0 1200 764':'0 0 1200 698'):'0 0 1200 668');el.dataset.vb=el.getAttribute('viewBox');el.innerHTML=s;labelHits(true);
  if(PHONE)applyZoom();
}
function txt(id,v){const e=$(id);if(e&&e.textContent!==v)e.textContent=v;}
// Two-line sub-label under a generator or flexibility symbol (lines split on \n), so neighbouring labels don't run into each other
function sub2(id,v){const e=$(id);if(!e||e.dataset.v===v)return;e.dataset.v=v;const x=e.getAttribute('x');
  e.innerHTML=v.split('\n').map((l,i)=>`<tspan x="${x}" dy="${i?'1.15em':'0'}">${esc(l)}</tspan>`).join('');}
const RMQ=matchMedia('(prefers-reduced-motion: reduce)');
function anim(e,frames,o){if(e&&e.animate&&!RMQ.matches)try{e.animate(frames,o);}catch(x){}}
function setAttr(e,k,v){if(!e)return;const old=e.getAttribute(k);if(old===v)return;e.setAttribute(k,v);
  // a breaker or switch that has just opened or closed gives a short pulse, so the change is easy to spot
  if(k==='class'&&old&&/\bbrk\b/.test(v)&&/\bopen\b/.test(old)!==/\bopen\b/.test(v))anim(e,[{transform:'scale(1.45)'},{transform:'scale(1)'}],{duration:340,easing:'cubic-bezier(.2,.7,.2,1)'});}
// Slide in list items (alarms, calls) that weren't there last time
function slideNew(box,seen){const now=new Set();box.querySelectorAll('[data-k]').forEach(b=>{const k=b.dataset.k,li=b.closest('li');if(!li||now.has(k))return;now.add(k);
  if(seen&&!seen.has(k))anim(li,[{opacity:0,transform:'translateX(16px)'},{opacity:1,transform:'none'}],{duration:340,easing:'cubic-bezier(.2,.7,.2,1)'});});return now;}
let alSeen=null,callSeen=null;
function setFlow(el,v){if(!el)return;if(Math.abs(v)<.5){el.classList.add('idle');return;}el.classList.remove('idle');el.classList.toggle('rev',v<0);
  const d=Math.max(.35,2.2-Math.abs(v)/60).toFixed(1)+'s';if(el.style.animationDuration!==d)el.style.animationDuration=d;}
const arrow=v=>v>=0?'▼':'▲';
function tieLimit(p){return Math.round(Math.min(PR[p].tie,S.spare[PR[p].nb]));}
const supLbl=k=>k==='bc'?'From BC':k==='par'?`PARALLEL ${PAR_MAX-S.parMin} MIN`:k==='kn'?'From Ampy Place':k==='fm'?'From Watts This':'OFF SUPPLY';
function edgeTxt(id,closed,lim){const L=S.edL[id]||0,ov=S.ov[id]||0,fl=Math.abs(S.flows[id]||0);
  // over its rating: a warning sign as well as the red, so it doesn't rely on colour alone
  return closed?(ov>0?`⚠ TRIP IN ${OV_MIN-ov} MIN`:`${L>1?'⚠ ':''}${Math.round(fl)}/${lim} MW`):`open · ${lim} MW`;}
const edgeCls=(id,closed)=>{const L=S.edL[id]||0;return 'tie-t'+(closed&&L>1?' alarm':closed&&L>.85?' warn':'');};

// Circuit loading colour, like a control-room mimic: amber above the alarm level (80%), red over its rating
const heat=L=>L>1?' h3':L>AL_ON?' h2':'';
function renderMimic(){
  const opK=S.op?S.op.k:null,IS=S.islands,secAlive=sc=>{const I=IS.find(J=>J.secs.includes(sc));return !!(I&&I.alive);};
  S.tx.forEach((t,i)=>{
    const g=$('cct'+i);g.classList.toggle('out',!!t.out);g.classList.toggle('planned',!!t.out&&t.out.kind==='planned');g.classList.toggle('ready',!!t.out&&!!t.out.ready);
    g.dataset.lvl=t.out?'':t.L>1?'alarm':t.L>.9?'warn':'ok';
    const b=$('bolt'+i);if(t.out&&!t.out.ready&&(t.out.kind==='fault'||t.out.kind==='trip'))b.removeAttribute('hidden');else b.setAttribute('hidden','');
    const hc=t.out?'':heat(t.L),w=t.out?'':(3.5+2.5*Math.min(t.L,1.5)).toFixed(1);
    [['ca','hv'],['cb','mv']].forEach(([p,v])=>{const e=$(p+i);setAttr(e,'class','cond '+v+hc);if(e&&e.style.strokeWidth!==(w?w+'px':''))e.style.strokeWidth=w?w+'px':'';});
    {const h=$('txh'+i);if(h){const T=t.temp||20,c=T<55?'#4aa3ff':T<85?mixC('#4aa3ff','#ffb020',(T-55)/30):T<110?mixC('#ffb020','#ff5a1f',(T-85)/25):'#ff2d2d',o=t.out?0:.22+.5*clamp((T-35)/85,0,1);
      const a=$('txHS'+i+'a'),b=$('txHS'+i+'b');if(a){setAttr(a,'stop-color',c);setAttr(a,'stop-opacity',o.toFixed(2));}if(b)setAttr(b,'stop-color',c);setAttr(h,'class','txheat'+(!t.out&&T>=110?' hot':''));}}
    txt('load'+i,t.out?(t.out.ready?'READY':t.out.kind==='planned'?'PLANNED':t.out.kind==='trip'?'TRIPPED':t.out.kind==='open'?'OPEN':t.out.kind==='black'?'NO SUPPLY':'FAULTED'):(t.L>1?'⚠':'')+Math.round(t.L*100)+'%');
    txt('flow'+i,t.out?(t.out.ready?'Close it':'Back '+fmtT(t.out.until)):`${Math.round(Math.abs(t.flow))} MW ${arrow(t.flow)}`);
    const f=clamp((t.temp-20)/(TRIP_T-20),0,1);const tf=$('tf'+i);setAttr(tf,'width',(62*f).toFixed(1));
    setAttr(tf,'class','tfill'+(t.temp>=TRIP_T-8?' alarm':t.temp>=TRIP_T-25?' warn':''));
    txt('tt'+i,`${Math.round(t.temp)}°C`);
    txt('em'+i,t.out||t.L<=1?'':t.L>EMERG?`TRIP IN ${SHORT_MIN-t.sh} MIN`:`EMERG ${EMERG_MIN-t.em} MIN`);setAttr($('em'+i),'class','tx-em'+(t.L>EMERG?' alarm':''));
    setAttr($('lb'+i),'class','brk sw'+(t.out?' open':'')+(opK==='tx:'+i?' operating':''));setAttr($('hb'+i),'class','brk'+(t.out?' open':''));
    setFlow($('fa'+i),t.out?0:t.flow);setFlow($('fb'+i),t.out?0:t.flow);setArw('txa'+i,t.out?0:t.flow,'v');
  });
  ['B1','B2','B3'].forEach(sc=>{const b=S.bb&&S.bb.sec===sc?S.bb:null,lab=b&&(!b.ready||SECS[sc].tx.some(i=>S.tx[i].out))?(b.ready?'BUSBAR REPAIRED':'BUSBAR FAULT'):'';
    setAttr($('bus_'+sc),'class','bus mv'+(secAlive(sc)?'':' dead')+(b&&!b.ready?' flt':''));txt('bbt_'+sc,lab);setAttr($('bbt_'+sc),'class','fd-t bb-t'+(b&&b.ready?' ok':''));});
  BSIDS.forEach(k=>{setAttr($('bsb_'+k),'class','brk sw'+(S.bs[k].closed?'':' open')+(opK==='bs:'+k?' operating':''));setArw('bsa_'+k,S.bs[k].closed?S.bsf[k]:0,'h');});
  PIDS.forEach(p=>{const f=S.fd[p],sup=S.sup[p],fid='bc:'+p,en=fdOn(p)&&secAlive(FSEC[p]),fl=S.flows[fid]||0;
    if(PR[p].fd){setAttr($('fdl_'+p),'class','cond mv fd-'+p+(en?heat(S.edL[fid]||0):' dead'));setFlow($('fdf_'+p),en?fl:0);setArw('fda_'+p,en?fl:0,'v');
    setAttr($('fbk_'+p),'class','brk sw'+(f.brk?'':' open')+(f.fault&&!f.fault.ready&&!f.fault.planned?' trip':'')+(opK===fid?' operating':''));
    setAttr($('fin_'+p),'class','brk sw'+(f.inc?'':' open')+(f.fault&&!f.fault.ready&&!f.fault.planned?' trip':'')+(opK==='in:'+p?' operating':''));
    const fb=$('fdb_'+p);if(f.fault&&!f.fault.ready&&!f.fault.planned)fb.removeAttribute('hidden');else fb.setAttribute('hidden','');
    txt('fdt_'+p,f.fault?(f.fault.ready?(f.fault.planned?'WORK DONE':'REPAIRED'):f.fault.planned?'WORK':'FAULT'):(S.ov[fid]>0?`TRIP IN ${OV_MIN-S.ov[fid]} MIN`:''));setAttr($('fdt_'+p),'class','fd-t'+(f.fault&&(f.fault.ready||f.fault.planned)?f.fault.ready?' ok':' warn':''));
    txt('fdv_'+p,en?`${(S.edL[fid]||0)>1?'⚠ ':''}${Math.round(Math.abs(fl))}/${PR[p].fr} MW ${arrow(fl)}`:'');setAttr($('fdv_'+p),'class','fd-v'+((S.edL[fid]||0)>1?' alarm':(S.edL[fid]||0)>.85?' warn':''));}
    setAttr($('pb_'+p),'class','bus mv'+(sup==='off'?' dead':''));
    const ds=sup==='par'&&!S.tie[p].closed?(fdOn(p)?'bc':'kn'):sup;txt('ps_'+p,supLbl(ds));txt('pn_'+p,sup==='off'?'':`net ${Math.round(Math.abs(S.pn[p]))} MW ${S.pn[p]>=0?'▼':'▲'}`);setAttr($('ps_'+p),'class','p-stat'+(ds==='off'?' off':ds==='par'?' par':ds==='kn'||ds==='fm'?' nb '+ds:''));
    const tid='tie:'+p,tc=S.tie[p].closed;if(!PR[p].nb)return;
    setAttr($('tl_'+p),'class','tie-l '+PR[p].nb+(tc?' on'+heat(S.edL[tid]||0):''));setFlow($('tf_'+p),tc?(S.flows[tid]||0):0);
    setAttr($('tsw_'+p),'class','brk sw'+(tc?'':' open')+(opK===tid?' operating':''));
    setArw('tia_'+p,tc?(S.flows[tid]||0)*TIEARW[p][2]:0,'h');{const et=edgeTxt(tid,tc,tieLimit(p));if(p==='hw'||p==='js')sub2('tt_'+p,et.replace(' · ','\n'));else txt('tt_'+p,et);}setAttr($('tt_'+p),'class',edgeCls(tid,tc));
  });
  ITIDS.forEach(k=>{const id='it:'+k,c=S.it[k].closed,ft=S.it[k].fault;setArw('ita_'+k,c&&!ft?(S.flows[id]||0):0,ITS[k].v?'v':'h');
    setAttr($('itl_'+k),'class','tie-l it'+(c&&!ft?' on'+heat(S.edL[id]||0):c?' on':''));setFlow($('itf_'+k),c&&!ft?(S.flows[id]||0):0);setAttr($('itsw_'+k),'class','brk sw'+(c?'':' open')+(opK===id?' operating':''));
    txt('itt_'+k,ft?(ft.ready?'REPAIRED':'FAULT'):edgeTxt(id,c,ITS[k].r));setAttr($('itt_'+k),'class',ft&&!ft.ready?'tie-t alarm':edgeCls(id,c));});
  ['kn','fm'].forEach(nb=>{const sp=Math.max(0,S.spare[nb]),u=Math.abs(S.inj[nb]||0),L=u/Math.max(1,sp);txt('nbs_'+nb,u>=.5?`Using ${Math.round(u)} of ${Math.round(sp)} MW`:`Spare ${Math.round(sp)} MW`);setAttr($('nbs_'+nb),'class','nb-s'+(u<.5?'':L>1?' alarm':L>=AL_ON?' warn':''));});
  const c=S.c,a=S.act,on=p=>S.sup[p]!=='off';
  PIDS.forEach(p=>{const d=dem(c,p)-(p==='hw'?a.dsr:0),n=S.lf[p].filter((v,i)=>feedOf(p,i)!==null).length,nv=S.lf[p].filter((v,i)=>feedOf(p,i)==='vf').length,nl=S.lf[p].filter((v,i)=>{const f=feedOf(p,i);return f&&f!==p&&f!=='vf';}).length;txt('av_load_'+p,on(p)?mw(d):'Off supply');txt('as_load_'+p,(n<3?`${3-n} feeder${n===2?'':'s'} off`:'')+(nv?`${n<3?' · ':''}${nv} on Volt Face`:'')+(nl?`${n<3||nv?' · ':''}${nl} linked`:''));setAttr($('as_load_'+p),'class','a-sub'+(n<3?'':' muted'));
    {const T=S.pt[p],fl=T.fault&&!T.fault.ready,lv=on(p)&&T.closed;setAttr($('al_load_'+p),'class','cond mv'+(on(p)?'':' dead'));setAttr($('alt_load_'+p),'class','cond mv'+(lv?'':' dead'));setAttr($('alb_load_'+p),'class','cond mv'+(lv?'':' dead'));
     setAttr($('ptb_'+p),'class','brk sw'+(T.closed?'':' open')+(fl?' trip':'')+(opK==='pt:'+p?' operating':''));setAttr($('ptg_'+p),'class','ptg'+(T.closed&&on(p)?'':' out'));
     const pf=$('ptf_'+p);if(pf){if(fl)pf.removeAttribute('hidden');else pf.setAttribute('hidden','');}txt('ptt_'+p,T.fault?(T.fault.ready?'REPAIRED':'FAULT'):'');setAttr($('ptt_'+p),'class','fd-t'+(T.fault&&T.fault.ready?' ok':''));}
    S.lf[p].forEach((v,i)=>{const k='lf:'+p+i,F=S.lff&&S.lff[p][i],f0=secFeed(p,i,0),f1=secFeed(p,i,1),fl=sx=>F?(!F.found?' unk':F.sec===sx?' flt':''):'';
      setAttr($('lfb_'+p+i),'class','brk sw'+(v?'':' open')+(F&&!F.found&&!v?' trip':'')+(opK===k?' operating':''));
      if(LV_ON){setAttr($('lfl_'+p+i),'class','cond mv'+(f0!==null?'':' dead')+fl(0));setAttr($('lfm_'+p+i),'class','cond mv'+(f1!==null?'':' dead')+fl(1));
        const mk='mid:'+p+i;setAttr($('midb_'+p+i),'class','brk sw man mid'+(midOn(p,i)?'':' open')+(crewFor(mk)?' operating':''));
        const u=mgAt(p+i),g=$('mgg_'+p+i);const gh=$('mgh_'+p+i);if(gh){if(u)gh.removeAttribute('hidden');else gh.setAttribute('hidden','');}if(g){if(u)g.removeAttribute('hidden');else g.setAttribute('hidden','');setAttr(g,'class','mg'+(u&&u.conn?' on':'')+(crewFor('mg:'+p+i)?' operating':''));}
        {const un=mgAt(p+i+'n'),gn=$('mgg_'+p+i+'n');showIf($('mgh_'+p+i+'n'),!!un);showIf(gn,!!un);if(gn)setAttr(gn,'class','mg mgn'+(un&&un.conn?' on':'')+(crewFor('mg:'+p+i+'n')?' operating':''));}}
      else setAttr($('lfl_'+p+i),'class','cond mv'+(f0!==null?'':' dead'));
      {const P=prioAny(p,i),on=prioOf(p,i)===P;if(P)setAttr($('pri_'+p+i),'class','pri pri-'+P.kind+(!on?' idle':secFeed(p,i,P.sec)===null?' off':''));}
      {const mwv=lfMW(p,i)*6,s0=f0===null?0:f0===p&&v?mwv*(f1===p?1:.5):-mwv*.5,s1=f1===null?0:f1===p?mwv*.5:-mwv*(f0===f1?1:.5);
        if(LV_ON){setFlow($('lff0_'+p+i),s0);setFlow($('lff1_'+p+i),s1);showIf($('lfx0_'+p+i),!!(F&&F.found&&F.sec===0));showIf($('lfx1_'+p+i),!!(F&&F.found&&F.sec===1));showIf($('lfq_'+p+i),!!(F&&!F.found));}
        else{const f=feedOf(p,i);setFlow($('lff0_'+p+i),f===null?0:f===p?mwv:-mwv);}}
      setAttr($('lft_'+p+i),'class','sym bld'+(f1===null?(S.nop[p][i]?' vf':' off'):f1==='vf'?' vf':f1==='mg'?' mg':f1!==p?' lk':'')+(F&&(!F.found||F.sec===1)?' flt':''));
      if(VF_ON&&VFI.includes(i)){const nk='nop:'+p+i,nc=S.nop[p][i];setAttr($('nopb_'+p+i),'class','brk sw nop'+(nc?'':' open')+(opK===nk?' operating':''));setAttr($('nopl_'+p+i),'class','vf-l'+(nc?' on':''));}});});
  LKIDS.forEach(k=>{const id='lk:'+k,c2=!!S.lk[k],f=(S.lkLoad||{})[k]||0,par=(S.flows||{})[id];setAttr($('lksw_'+k),'class','brk sw man'+(c2?'':' open')+(opK===id||crewFor(id)?' operating':''));setAttr($('lkl_'+k),'class','lk-l'+(c2?' on':''));
    txt('lkt_'+k,!c2?`open · ${LINKS[k].r} MW`:par!=null?`parallel ${Math.round(Math.abs(par))}/${LINKS[k].r} MW`:f>.5?`${Math.round(f)}/${LINKS[k].r} MW`:'closed · no load');setAttr($('lkt_'+k),'class','tie-t'+(f>LINKS[k].r?' alarm':f>LINKS[k].r*AL_ON?' warn':''));});
  if(VF_ON){const sp=Math.max(0,S.spare.vf||0),u=S.vfLoad||0,L=u/Math.max(1,sp);txt('nbs_vf',u>=.5?`Using ${Math.round(u)} of ${Math.round(sp)} MW`:`Spare ${Math.round(sp)} MW`);setAttr($('nbs_vf'),'class','nb-s'+(u<.5?'':L>1?' alarm':L>=AL_ON?' warn':''));}
  if(!NOGEN()){
    const cut=!!(S.cutout&&S.cutout.fired&&!S.cutout.done);
    const gen=(id,raw,p)=>{const out=on(p)?raw-a[id]:0;txt('av_'+id,on(p)?mw(out):'Off');setFlow($('afl_'+id),-out);setAttr($('al_'+id),'class','cond mv'+(on(p)?'':' dead'));
      sub2('as_'+id,!on(p)?'':a[id]>.5?`−${Math.round(a[id])}\ncurtailed`:S.fail[id]>S.t?'not\nresponding':id==='wind'&&cut?'high-wind\nstop':S.armed[id]>0?`auto −${S.armed[id]}`:out>.5?'full\noutput':'');
      setAttr($('as_'+id),'class','a-sub'+(a[id]>.5||S.fail[id]>S.t||(id==='wind'&&cut)?'':' muted'));return out;};
    const wnd=gen('wind',c.wind,'rv');gen('solar',c.solar,'ml');
    const bl=$('blades');if(bl)bl.classList.toggle('still',wnd<1);{const ch=$('gi_chp');if(ch)ch.classList.toggle('on',(S.act.chp||0)>.5&&S.sup.rv!=='off');}
    const bat=on('hw')?a.bdis-a.bchg:0;
    {const bl=$('battLvl');if(bl)setAttr(bl,'width',String(Math.max(0,Math.round(22*clamp(S.soc/100,0,1)*10)/10)));}
    txt('av_batt',!on('hw')?'Off':Math.abs(bat)<.5?'Idle':mw(Math.abs(bat)));setFlow($('afl_batt'),-bat);setAttr($('al_batt'),'class','cond mv'+(on('hw')?'':' dead'));
    sub2('as_batt',`${Math.round(S.soc/SOC_MAX*100)}%`+(S.armed.bdis||S.armed.bchg?' · armed':'')+(Math.abs(bat)<.5||!on('hw')?'':bat>0?'\ndischarging':'\ncharging'));setAttr($('as_batt'),'class','a-sub'+(bat<-.5?'':' muted'));
    ['chp','dsr'].forEach(id=>{const p=SV[id].prim,v=on(p)?a[id]:0;txt('av_'+id,!on(p)?'Off':v>.5?(id==='dsr'?'−':'+')+mw(v):'Standby');
      setFlow($('afl_'+id),id==='chp'?-v:0);setAttr($('al_'+id),'class','cond mv'+(on(p)?'':' dead'));
      sub2('as_'+id,S.fail[id]>S.t?'not\nresponding':S.armed[id]>0?`armed ${S.armed[id]}`:'');setAttr($('as_'+id),'class','a-sub'+(S.fail[id]>S.t?'':' muted'));});
    ASSETS.filter(x=>x.type!=='load').forEach(x=>{const off=!on(x.prim)||S.ended;['u','d'].forEach(k=>{const e=$(`adj_${x.id}_${k}`);if(e)e.classList.toggle('dis',off);});});
  }
  if(CREW_ON){const tNow=S.t+(S.running&&!S.paused&&!S.ended?acc:0);S.crews.forEach((c,i)=>{const g=$('crew'+c.n);if(!g)return;const p=crewPos(c,tNow),same=S.crews.filter((d,j)=>j<i&&!d.to&&!c.to&&Math.abs(d.x-c.x)<1&&Math.abs(d.y-c.y)<1).length,
    off=c.to?(i-1)*7:(c.at==='depot'?(i-1)*16:14+same*12),
    // standing at a first-half generator: in the gap below its icon, clear of the feeder's breaker and mid-point switch
    side=!c.to&&!!c.at&&/^mg:.*n$/.test(c.at),gap=!c.to&&!side?feederGap(c.at):null;
    setAttr(g,'transform',gap!=null?`translate(${(p.x+gap+(gap>0?same*8:-same*8)).toFixed(1)} ${(p.y+2).toFixed(1)}) scale(1)`:side?`translate(${(p.x-same*9).toFixed(1)} ${(p.y+41).toFixed(1)}) scale(1)`:`translate(${(p.x+off).toFixed(1)} ${(p.y+(c.at==='depot'&&!c.to?16:-4)+(c.to?(i-1)*5:0)).toFixed(1)}) scale(1.25)`);g.classList.toggle('walk',!!c.to&&S.running&&!S.paused);g.classList.toggle('drive',!!c.to);g.classList.toggle('tow',!!(c.to&&c.job&&c.job.k.startsWith('mg:')&&c.job.act==='close'&&(!c.via||crewPos(c,tNow).x!==c.via.x||crewPos(c,tNow).y!==c.via.y)&&passedVia(c,tNow)));{const v=$('van'+c.n);if(v)setAttr(v,'transform',c.to&&c.to.x<c.from.x-1?'scale(-1 1)':'');}g.classList.toggle('home',c.at==='depot'&&!c.to);g.classList.toggle('busy',!!c.job);{const r=$('crr'+c.n),j=c.job,f=j&&j.t0!=null&&j.at>j.t0?clamp((tNow-j.t0)/(j.at-j.t0),0,1):null;if(r){setAttr(r,'visibility',f==null?'hidden':'visible');if(f!=null)setAttr(r,'stroke-dasharray',`${(f*100).toFixed(1)} 100`);}}});if(LV_ON){const y=S.mgu.filter(u=>!u.site);txt('yardT',y.length?'Yard: '+y.map(u=>u.cap).join(' · ')+' MW':'Yard empty');}}
  if(CREW_ON)crewDeco(S.t+(S.running&&!S.paused&&!S.ended?acc:0));
  if(S.sc.gsp){const G=S.sc.gsp,on=S.t>=G.start&&S.t<G.end;txt('gspT',on?`LIMIT ${G.limit} MW · NOW ${Math.round(S.gspLoad)} MW`:S.t>=G.warn&&S.t<G.start?'SUPERGRID FAULT EXPECTED':'');setAttr($('gspT'),'class','gsp-t'+(on&&S.gspLoad>G.limit?' alarm':on?' ok':''));}
  const sb=$('selbox'),bx=S.sel&&SELBOX[S.sel];
  if(bx){setAttr(sb,'x',String(bx[0]));setAttr(sb,'y',String(bx[1]));setAttr(sb,'width',String(bx[2]));setAttr(sb,'height',String(bx[3]));setAttr(sb,'visibility','visible');}else setAttr(sb,'visibility','hidden');
}

/* ---------- Control panel ---------- */
let lastInsp='';
const ico=(k,c)=>`<span class="ico" style="--tc:${c||'var(--accent)'}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg></span>`;
const facts=rows=>`<dl class="facts">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const back=`<div class="i-back"><button type="button" class="linkish" data-sel="none" data-k="back">← All controls</button></div>`;
function opBtn(k,act,label){if(GAME==='fc')return '';
  if(isManual(k)){const j=crewFor(k),here=crewAt(k),dis=S.ended;
    return `<button type="button" class="btn primary op-btn" data-op="${k}:${act}" data-k="op-${k}"${dis||j?' disabled':''}>${j?`Crew ${j.n}: ${j.job.act?'done':'there'} ${fmtT(j.job.at)}`:esc(label)+(here?'':' (send crew)')}</button>`;}const pend=S.op&&S.op.k===k,dis=S.ended||(S.op&&!pend);
  return `<button type="button" class="btn primary op-btn" data-op="${k}:${act}" data-k="op-${k}"${dis||pend?' disabled':''}>${pend?'Operating… ready '+fmtT(S.op.at):esc(label)}</button>`;}
function stepper(f,id,val,label,k,signed){return `<div class="ctl"><span class="lbl">${label}</span><div class="stepper"><button type="button" data-f="${f}" data-id="${id}" data-d="-5" data-k="${k}-" aria-label="5 MW less">−</button><output>${signed?sgn(val):val}<small>MW</small></output><button type="button" data-f="${f}" data-id="${id}" data-d="5" data-k="${k}+" aria-label="5 MW more">+</button></div></div>`;}
function supTxt(p){const s=S.sup[p];return s==='bc'?'From Blackout Canyon':s==='par'?`Paralleled with Ampy Place · ${PAR_MAX-S.parMin} min left`:s==='kn'?'From Ampy Place':s==='fm'?'From Watts This':'Off supply';}
function svcSetting(id){
  if(id==='solar'||id==='wind')return {v:S.act[id]>.5?`−${Math.round(S.act[id])}`:'0',st:`curtail ${S.manual[id]} · auto ${S.armed[id]}`};
  if(id==='batt'){const b=S.act.bdis-S.act.bchg;return {v:sgn(b),st:`now ${sgn(S.manual.bdis-S.manual.bchg)} · armed ↑${S.armed.bdis} ↓${S.armed.bchg}`};}
  return {v:S.act[id]>.5?(id==='dsr'?'−':'+')+Math.round(S.act[id]):'0',st:`now ${S.manual[id]} · armed ${S.armed[id]}`};}
function edgeRow(id){const[t,k]=id.split(':'),L=S.edL[id]||0,ov=S.ov[id]||0,fl=Math.abs(S.flows[id]||0),r=t==='bc'?PR[k].fr:t==='tie'?tieLimit(k):ITS[k].r;
  return `<li><button type="button" data-sel="${id==='bc:'+k?'bc:'+k:id}" data-k="e-${id}"><span class="nm">${esc(ucfirst(devName(id)))}</span><span class="st${ov>0?' off':L>.85?' warn':''}">${ov>0?'Overloaded · trips in '+(OV_MIN-ov)+' min':'Closed · '+Math.round(L*100)+'% of limit'}</span><span class="v">${Math.round(fl)}/${r}</span></button></li>`;}
function summaryHtml(){
  const subs=PIDS.map(p=>{const s=S.sup[p];return `<li><button type="button" data-sel="prim:${p}" data-k="s-${p}"><span class="nm">${PR[p].name}</span><span class="st${s==='off'?' off':s==='par'?' warn':''}">${esc(supTxt(p))}</span><span class="v">${sgn(S.pn[p])}</span></button></li>`;}).join('');
  const closedTies=[...PIDS.filter(p=>PR[p].nb&&S.tie[p].closed).map(p=>'tie:'+p),...ITIDS.filter(k=>S.it[k].closed).map(k=>'it:'+k)].map(edgeRow).join('')+LKIDS.filter(k=>S.lk[k]).map(k=>`<li><button type="button" data-sel="lk:${k}" data-k="s-lk${k}"><span class="nm">${esc(ucfirst(devName('lk:'+k)))}</span><span class="st">11 kV link closed</span><span class="v">${Math.round((S.lkLoad||{})[k]||0)}/${LINKS[k].r}</span></button></li>`).join('');
  const hotFeeders=PIDS.filter(p=>PR[p].fd&&(S.edL['bc:'+p]||0)>.85).map(p=>edgeRow('bc:'+p)).join('');
  const ids=['solar','wind','batt','chp','dsr'];
  const gens=NOGEN()?'':ids.map(id=>{const st=svcSetting(id),f=id==='batt'?S.fail.bdis>S.t||S.fail.bchg>S.t:S.fail[id]>S.t;
    return `<li><button type="button" data-sel="as:${id}" data-k="g-${id}"><span class="nm">${esc(id==='batt'?'Kings Hill Battery':SV[id].name)}</span><span class="st${f?' off':''}">${f?'Not responding':esc(st.st)}</span><span class="v">${st.v}</span></button></li>`;}).join('');
  const outs=[...S.tx.map((t,i)=>t.out?`<li><button type="button" data-sel="tx:${i}" data-k="o-tx${i}"><span class="nm">T${i+1}</span><span class="st${t.out.ready?' warn':' off'}">${t.out.ready?'Ready: close its breaker':esc(t.out.label)+' · '+fmtT(t.out.until)}</span><span class="v"></span></button></li>`:''),
    ...PIDS.flatMap(p=>S.lf[p].map((v,i)=>lvFaultTxt(p,i)?`<li><button type="button" data-sel="lf:${p}${i}" data-k="o-lv${p}${i}"><span class="nm">${esc(LFN[p][i])} (${PR[p].name})</span><span class="st off">${esc(ucfirst(lvFaultTxt(p,i)))}</span><span class="v">${mw(lfMW(p,i)*SECF.reduce((a,h,sx)=>a+(secFeed(p,i,sx)===null?h:0),0))}</span></button></li>`:v?'':S.nop[p][i]?`<li><button type="button" data-sel="nop:${p}${i}" data-k="o-vf${p}${i}"><span class="nm">${esc(LFN[p][i])} (${PR[p].name})</span><span class="st">On Volt Face backfeed</span><span class="v">${mw(lfMW(p,i))}</span></button></li>`:`<li><button type="button" data-sel="lf:${p}${i}" data-k="o-lf${p}${i}"><span class="nm">${esc(LFN[p][i])} (${PR[p].name})</span><span class="st off">11 kV feeder open · customers off</span><span class="v"></span></button></li>`)),
    ...(S.mgu||[]).filter(u=>u.site).map(u=>`<li><button type="button" data-sel="mg:${u.site}" data-k="o-mg${u.n}"><span class="nm">${MG_SZ[u.sz]} generator (${u.cap} MW)</span><span class="st${u.conn?'':' warn'}">${u.conn?`On ${esc(siteFn(u.site))} · ${srcMW(...lfP(u.site),mgSrc(u.site)).toFixed(1)}/${u.cap} MW`:u.pend?'Being towed and connected':'Parked, disconnected'}</span><span class="v"></span></button></li>`),
    ...BSIDS.map(k=>S.bs[k].closed?'':`<li><button type="button" data-sel="bs:${k}" data-k="o-bs${k}"><span class="nm">${esc(ucfirst(devName('bs:'+k)))}</span><span class="st warn">Open: busbar running split</span><span class="v"></span></button></li>`),
    ...ITIDS.map(k=>{const f=S.it[k].fault;return f?`<li><button type="button" data-sel="it:${k}" data-k="o-it${k}"><span class="nm">${esc(ucfirst(devName('it:'+k)))}</span><span class="st${f.ready?' warn':' off'}">${f.ready?'Repaired: can close':'Faulted · repair '+fmtT(f.until)}</span><span class="v"></span></button></li>`:'';}),
    ...PIDS.map(p=>{const f=S.fd[p];if(PR[p].fd&&!f.fault&&!(f.brk&&f.inc))return `<li><button type="button" data-sel="bc:${p}" data-k="o-fd${p}"><span class="nm">${PR[p].name} feeder</span><span class="st warn">${!f.brk&&!f.inc?'Both ends open':!f.brk?'BC breaker open':'Incomer open'}</span><span class="v"></span></button></li>`;return f.fault?`<li><button type="button" data-sel="bc:${p}" data-k="o-fd${p}"><span class="nm">${PR[p].name} feeder</span><span class="st${f.fault.ready?' warn':' off'}">${f.fault.ready?'Ready: close both ends':(f.fault.planned?'Planned work · until ':'Faulted · repair ')+fmtT(f.fault.until)}</span><span class="v"></span></button></li>`:'';})].join('');
  return `<div class="i-h">${ico('sub')}<div><h3>Control desk</h3><div class="kind">Select anything on the diagram to operate it.${NOGEN()?' This shift has no generation or flexibility: manage loading by switching.':' ▲ ▼ beside a generator turn it up or down now.'}</div></div></div>
    ${S.op?`<p class="i-state warn">Operating: ${esc(opLabel(S.op.k,S.op.act))} · ready ${fmtT(S.op.at)}</p>`:''}
    <h4 class="i-sub">Substations · net MW (+ import)</h4><ul class="i-list">${subs}</ul>
    ${outs?`<h4 class="i-sub">Out of service</h4><ul class="i-list">${outs}</ul>`:''}
    ${closedTies||hotFeeders?`<h4 class="i-sub">Closed ties and busy feeders · MW / limit</h4><ul class="i-list">${closedTies}${hotFeeders}</ul>`:''}
    ${CREW_ON?`<h4 class="i-sub">Field crews</h4><ul class="i-list">${S.crews.map(c=>`<li><button type="button" ${c.job||c.at&&c.at!=='depot'?`data-sel="${(c.job&&c.job.k)||c.at}"`:'disabled'} data-k="crew${c.n}"><span class="nm">Crew ${c.n}</span><span class="st${c.job?' warn':''}">${c.job?(c.to?`Walking to ${esc(devName(c.job.k))} · ${fmtT(c.arr)}`:`At ${esc(devName(c.job.k))}`)+(c.job.act?` · ${c.job.act} ${fmtT(c.job.at)}`:''):c.at==='depot'?'At the depot':`Standing by at ${esc(devName(c.at))}`}</span><span class="v"></span></button></li>`).join('')}</ul>`:''}
    ${gens?`<h4 class="i-sub">Generation and flexibility · MW</h4><ul class="i-list">${gens}</ul>`:''}`;}
function txHtml(i){const t=S.tx[i];let st='',cls='ok';
  if(t.out){st=t.out.ready?`Out of service (${t.out.kind==='open'?'opened by control':t.out.kind==='planned'?'maintenance finished':t.out.kind==='trip'?'inspected':'repaired'}). Ready to close.`:`${t.out.label}. ${t.out.kind==='planned'?'Maintenance until':t.out.kind==='trip'?'Inspection until':'Repair until'} ${fmtT(t.out.until)}.`;cls=t.out.ready?'warn':'alarm';}
  else if(t.L>EMERG){st=`Above emergency rating: trips in ${SHORT_MIN-t.sh} min.`;cls='alarm';}
  else if(t.L>1){st=`On emergency rating: ${EMERG_MIN-t.em} min left.`;cls='alarm';}
  else st='In service.';
  return `${back}<div class="i-h">${ico('tx','var(--hv)')}<div><h3>Transformer T${i+1}</h3><div class="kind">132/33 kV · 60 MVA · Blackout Canyon</div></div></div>
    ${facts([['Loading',t.out?'–':Math.round(t.L*100)+'%'],['Flow',t.out?'–':`${mw(Math.abs(t.flow))} ${t.flow>=0?'import':'export'}`],['Hot-spot',Math.round(t.temp)+'°C'],['Breaker',t.out?'Open':'Closed']])}
    <p class="i-state ${cls}">${esc(st)}</p>
    <div class="op-row">${opPair('tx:'+i,!t.out,`Open T${i+1} breaker`,`Close T${i+1} breaker`)}</div>
    <p class="i-note">Emergency rating: up to 120% for ${EMERG_MIN} minutes, 120–150% for ${SHORT_MIN} minutes. Closing equipment before it's ready trips it again.</p>`;}
function bcHtml(p){const f=S.fd[p],nm=PR[p].name,id='bc:'+p,fl=S.flows[id]||0,I=S.islands.find(J=>J.secs.includes(FSEC[p])),al=!!(I&&I.alive),en=fdOn(p)&&al;let st,cls;
  if(f.fault&&!f.fault.ready){st=`Feeder ${f.fault.planned?'out for planned work':'faulted: '+f.fault.label.toLowerCase()}. ${f.fault.planned?'Work':'Repair'} until ${fmtT(f.fault.until)}. Keep both ends open until then.`;cls='alarm';}
  else if(f.fault){st='Feeder ready. Close both ends to put it back.';cls='warn';}
  else if(S.ov[id]>0){st=`Overloaded: trips in ${OV_MIN-S.ov[id]} min.`;cls='alarm';}
  else if(f.brk&&f.inc){st=al?'Feeder healthy and energised.':'Feeder healthy, but its busbar section is dead.';cls=al?'ok':'warn';}
  else{st=`Feeder healthy but out of service: ${!f.brk&&!f.inc?'both ends are':!f.brk?'the Blackout Canyon breaker is':'the '+nm+' incomer is'} open.`;cls='warn';}
  return `${back}<div class="i-h">${ico('brk','var(--mv)')}<div><h3>${nm} 33 kV feeder</h3><div class="kind">Breaker at Blackout Canyon, incomer at ${nm}</div></div></div>
    ${facts([['BC breaker',f.brk?'Closed':'Open'],[nm+' incomer',f.inc?'Closed':'Open'],['Feeder',f.fault?(f.fault.ready?'Ready':f.fault.planned?'Planned work':'Faulted'):'Healthy'],['Flow',en?`${mw(Math.abs(fl))} ${fl>=0?'to':'from'} ${nm}`:'–'],['Rating',mw(PR[p].fr)]])}
    <p class="i-state ${cls}">${esc(st)}</p>
    <div class="op-row">${opPair(id,f.brk,'Open BC breaker','Close BC breaker')}${opPair('in:'+p,f.inc,`Open ${nm} incomer`,`Close ${nm} incomer`)}</div>
    <p class="i-note">The feeder only carries power with both ends closed. With the incomer open, ${nm} can be fed from a tie or interconnector without back-feeding the feeder.</p>
    <div class="op-row">${PR[p].nb?`<button type="button" class="btn" data-sel="tie:${p}" data-k="go-tie">${esc(NBS[PR[p].nb].name)} tie</button>`:''}<button type="button" class="btn" data-sel="prim:${p}" data-k="go-prim">${esc(nm)} substation</button></div>`;}
function ptHtml(p){const T=S.pt[p],nm=PR[p].name,id='pt:'+p,live=S.sup[p]!=='off',f=T.fault,ld=LF[p].reduce((a,v,i)=>a+srcMW(p,i,p),0);let st,cls;
  if(f&&!f.ready){st=`Transformer faulted: ${f.label.toLowerCase()}. Repair until ${fmtT(f.until)}. Keep the breaker open until then.`;cls='alarm';}
  else if(f){st='Transformer repaired. Close the breaker to put the 11 kV feeders back on.';cls='warn';}
  else if(!T.closed){st=`Breaker open: the ${nm} 11 kV feeders get nothing from their own substation.`;cls='warn';}
  else{st=live?'In service and supplying the 11 kV feeders.':`In service, but ${nm} has no 33 kV supply.`;cls=live?'ok':'warn';}
  return `${back}<div class="i-h">${ico('tx','var(--mv)')}<div><h3>${esc(nm)} transformer</h3><div class="kind">33/11 kV · automatic 33 kV breaker</div></div></div>
    ${facts([['33 kV breaker',T.closed?'Closed':'Open'],['Transformer',f?(f.ready?'Repaired':'Faulted'):'Healthy'],['11 kV load',T.closed&&live?mw(ld):'–'],['33 kV bar',live?'Live':'Dead']])}
    <p class="i-state ${cls}">${esc(st)}</p>
    ${GAME==='cr'?`<div class="op-row">${opPair(id,T.closed,'Open the breaker','Close the breaker')}</div>`:''}
    <p class="i-note">The ${nm} 33 kV bar feeds the transformer through its own breaker, and the transformer feeds the three 11 kV feeders. The breaker is automatic: protection trips it if the transformer develops a fault, and it can be switched remotely. While it's open the generation on the 33 kV bar is unaffected, but the 11 kV customers are off unless you feed them from the far ends of their feeders.</p>
    <div class="op-row"><button type="button" class="btn" data-sel="prim:${p}" data-k="go-prim">${esc(nm)} substation</button><button type="button" class="btn" data-sel="as:load_${p}" data-k="go-load">${esc(nm)} demand</button></div>`;}
const RULE_KN=`<p class="i-rule kn"><b>Ampy Place is on the same grid supply as Blackout Canyon.</b> You can transfer without an interruption: close the new route first, then open the old one within ${PAR_MAX} minutes.</p>`;
const RULE_FM=`<p class="i-rule fm"><b>Watts This is on a different grid supply. Never parallel it with Blackout Canyon or Ampy Place.</b> Open the old route first, then close the new one. Customers lose supply for the minutes in between.</p>`;
function tieHtml(p){const id='tie:'+p,c=S.tie[p].closed,nb=PR[p].nb,nm=PR[p].name,lim=tieLimit(p),ov=S.ov[id]||0,fl=-(S.flows[id]||0);let st,cls='ok';
  if(!c){st='Normally open point. Open.';cls='';}
  else if(ov>0){st=`Overloaded: trips in ${OV_MIN-ov} min. Get the flow below ${lim} MW.`;cls='alarm';}
  else if(S.sup[p]==='par'){st=`Paralleled: open one route within ${PAR_MAX-S.parMin} min.`;cls='warn';}
  else st=`Closed.`;
  return `${back}<div class="i-h">${ico('tie','var(--c-'+nb+')')}<div><h3>${nm} – ${NBS[nb].name} tie</h3><div class="kind">33 kV normally open point</div></div></div>
    ${facts([['Switch',c?'Closed':'Open'],['Flow',c?`${mw(Math.abs(fl))} ${fl>=0?'into '+nm:'into '+NBS[nb].name}`:'–'],['Tie rating',mw(PR[p].tie)],[NBS[nb].name+' spare',`${mw(Math.abs(S.inj[nb]||0))} used of ${mw(S.spare[nb])}`]])}
    <p class="i-state ${cls}">${esc(st)}</p>
    <div class="op-row">${opPair(id,c,`Open ${NBS[nb].name} tie`,`Close ${NBS[nb].name} tie`)}</div>
    ${nb==='kn'?RULE_KN:RULE_FM}
    <p class="i-note">${nm} needs about ${mw(Math.abs(S.pn[p]))} right now (${S.pn[p]>=0?'import':'export'}). A tie that stays above its limit for ${OV_MIN} minutes trips.</p>
    <div class="op-row"><button type="button" class="btn" data-sel="bc:${p}" data-k="go-bc">${esc(nm)} breaker</button><button type="button" class="btn" data-sel="nb:${nb}" data-k="go-nb">${esc(NBS[nb].name)}</button></div>`;}
function bsHtml(k){const id='bs:'+k,c=S.bs[k].closed,fl=S.bsf[k]||0,[a,b]=k==='12'?['T1','T2']:['T2','T3'];
  return `${back}<div class="i-h">${ico('brk','var(--mv)')}<div><h3>${a}–${b} bus section breaker</h3><div class="kind">33 kV bus section at Blackout Canyon · normally closed</div></div></div>
    ${facts([['Breaker',c?'Closed':'Open'],['Flow',c&&Math.abs(fl)>.5?`${mw(Math.abs(fl))} towards the ${fl>0?b:a} section`:'–']])}
    <p class="i-state ${c?'ok':'warn'}">${c?'Closed. The transformers either side share the load.':'Open. Blackout Canyon is running split.'}</p>
    <div class="op-row">${opPair(id,c,'Open bus section','Close bus section')}</div>
    <p class="i-rule">With a bus section open, each part of the busbar is supplied only by its own transformers. The T1 section feeds Hertz House and Shocking Place, the T2 section has no feeders, and the T3 section feeds Ohm No and Joule Street. Losing the only transformer on a section takes its substations off supply.</p>`;}
function itHtml(k){const t=ITS[k],id='it:'+k,c=S.it[k].closed,A=PR[t.a].name,B=PR[t.b].name,ov=S.ov[id]||0,fl=S.flows[id]||0;let st,cls='ok';
  const ft=S.it[k].fault;if(ft&&!ft.ready){st=`Faulted: ${ft.label.toLowerCase()}. Repair until ${fmtT(ft.until)}.`;cls='alarm';}else if(ft){st='Repaired. It can be closed again.';cls='warn';}
  else if(!c){st=t.nc?'Open (normally closed).':'Normally open point. Open.';cls='';}else if(ov>0){st=`Overloaded: trips in ${OV_MIN-ov} min.`;cls='alarm';}else st='Closed.';
  return `${back}<div class="i-h">${ico('tie','var(--mv)')}<div><h3>${A} – ${B} interconnector</h3><div class="kind">33 kV ${t.nc?'normally closed circuit':'normally open point'} between substations · ${t.r} MW</div></div></div>
    ${facts([['Switch',c?'Closed':'Open'],['Flow',c?`${mw(Math.abs(fl))} towards ${fl>=0?B:A}`:'–'],[A,esc(supTxt(t.a))],[B,esc(supTxt(t.b))]])}
    <p class="i-state ${cls}">${esc(st)}</p>
    <div class="op-row">${opPair(id,c,'Open interconnector','Close interconnector')}</div>
    <p class="i-rule">Closing it joins ${A} and ${B}. If both are fed from Blackout Canyon, that's fine and they share the load. If one is fed from a neighbour, the neighbour's rules apply.</p>
    <p class="i-note">Use it to feed a substation whose own feeder is out, or to share load between feeders. Its rating is ${t.r} MW.</p>`;}
function lkHtml(k){const L=LINKS[k],a=L.a,b=L.b,id='lk:'+k,c=!!S.lk[k],f=(S.lkLoad||{})[k]||0,fa=S.lf[a[0]][a[1]],fb=S.lf[b[0]][b[1]];
  return `${back}<div class="i-h">${ico('tie','var(--c-lk)')}<div><h3>${esc(ucfirst(devName(id)))}</h3><div class="kind">11 kV normally open point between ${esc(LFN[a[0]][a[1]])} and ${esc(LFN[b[0]][b[1]])} · manual</div></div></div>
    ${facts([['Link',c?'Closed':'Open'],['Carrying',c?mw(f):'–'],['Rating',mw(L.r)],[`${LFN[a[0]][a[1]]} breaker`,fa?'Closed':'Open'],[`${LFN[b[0]][b[1]]} breaker`,fb?'Closed':'Open']])}
    <div class="op-row">${opPair(id,c,'Open the 11 kV link','Close the 11 kV link')}</div>
    <p class="i-rule">To move a feeder onto the other substation, open its breaker first, then close the link. If both substations are on the same grid supply (Blackout Canyon or Ampy Place) you can close the link first and then open the breaker, with no interruption. Never link to a substation fed from Watts This.</p>`;}
function vfHtml(){const on=[];PIDS.forEach(p=>VFI.forEach(i=>{if(S.nop[p][i]&&!S.lf[p][i])on.push(`<li><button type="button" data-sel="nop:${p}${i}" data-k="vf-${p}${i}"><span class="nm">${esc(LFN[p][i])} (${PR[p].name})</span><span class="st">Fed from Volt Face</span><span class="v">${mw(lfMW(p,i))}</span></button></li>`);}));
  return `${back}<div class="i-h">${ico('nb','var(--c-vf)')}<div><h3>Volt Face 11 kV</h3><div class="kind">Neighbouring 11 kV network on a different grid supply</div></div></div>
    ${facts([['Spare capacity',mw(S.spare.vf)],['Using now',mw(S.vfLoad)],['Backfeeds',`${PIDS.length*VFI.length} normally open points`],['Grid supply','Different GSP']])}
    <p class="i-rule fm"><b>Volt Face is on a different grid supply. Never parallel it with Blackout Canyon.</b> To move an 11 kV feeder onto Volt Face, open the feeder's breaker at the substation first, then close its Volt Face backfeed. Its customers are off for the minute in between. To move it back, open the backfeed, then close the breaker.</p>
    <p class="i-note">The second and third 11 kV feeder at every substation have a backfeed (the small switch under the feeder). Customers fed from Volt Face stay on even if their substation loses supply. If Volt Face is over its spare capacity for ${OV_MIN} minutes, all its backfeeds trip.</p>
    ${on.length?`<h4 class="i-sub">Fed from Volt Face now</h4><ul class="i-list">${on.join('')}</ul>`:''}`;}
function nbHtml(k){const nb=NBS[k],ties=PIDS.filter(p=>PR[p].nb===k);
  return `${back}<div class="i-h">${ico('nb','var(--c-'+k+')')}<div><h3>${nb.name}</h3><div class="kind">Neighbouring 33 kV network</div></div></div>
    ${facts([['Spare capacity',mw(S.spare[k])],['Grid supply',nb.same?'Steve Towers (same)':'Different GSP'],['Ties',ties.map(p=>PR[p].name).join(', ')],['Taking now',mw(Math.abs(S.inj[k]||0))]])}
    ${nb.same?RULE_KN:RULE_FM}<p class="i-note">Spare capacity changes through the day as ${nb.name}'s own demand${S.sc.nbShape==='solar'?' and solar':''} change. It's shared by both ties.</p>
    <div class="op-row">${ties.map(p=>`<button type="button" class="btn" data-sel="tie:${p}" data-k="go-t${p}">${esc(PR[p].name)} tie</button>`).join('')}</div>`;}
function primHtml(p){const P=PR[p],c=S.c,on=S.sup[p]!=='off';
  const assets=ASSETS.filter(a=>a.prim===p&&a.type!=='load'&&!NOGEN());
  const its=ITIDS.filter(k=>ITS[k].a===p||ITS[k].b===p);
  return `${back}<div class="i-h">${ico('sub','var(--mv)')}<div><h3>${P.name} substation</h3><div class="kind">33/11 kV · ${Math.round(S.share[p]*100)}% of the area's demand</div></div></div>
    ${facts([['Supply',esc(supTxt(p))],['Net',`${mw(Math.abs(S.pn[p]))} ${S.pn[p]>=0?'import':'export'}`],['Demand',on?mw(dem(c,p)):'Off supply'],P.fd?['Feeder rating',mw(P.fr)]:['Normally fed','Through Shocking Place']])}
    <div class="op-row">${P.fd?`<button type="button" class="btn" data-sel="bc:${p}" data-k="go-bc">Feeder breaker</button>`:''}<button type="button" class="btn" data-sel="pt:${p}" data-k="go-pt">33/11 kV transformer</button>${P.nb?`<button type="button" class="btn" data-sel="tie:${p}" data-k="go-tie">${esc(NBS[P.nb].name)} tie</button>`:''}${its.map(k=>`<button type="button" class="btn" data-sel="it:${k}" data-k="go-${k}">${esc(PR[ITS[k].a===p?ITS[k].b:ITS[k].a].name)} interconnector</button>`).join('')}${assets.map(a=>`<button type="button" class="btn" data-sel="as:${a.id}" data-k="go-${a.id}">${esc(a.name)}</button>`).join('')}</div>`;}
function assetHtml(id){const a=ASB[id];
  if(a.type==='load'){const p=a.prim;return `${back}<div class="i-h">${ico('load','var(--muted)')}<div><h3>${PR[p].name} demand</h3><div class="kind">Homes and businesses</div></div></div>
    ${facts([['Demand now',S.sup[p]==='off'?'Off supply':mw(dem(S.c,p))],['Supply',esc(supTxt(p))]])}
    <h4 class="i-sub">11 kV feeders</h4><ul class="i-list">${S.lf[p].map((v,i)=>`<li><button type="button" data-sel="lf:${p}${i}" data-k="lf-${p}${i}"><span class="nm">${esc(LFN[p][i])}${prioOf(p,i)?` <span class="pri-tag pri-${prioOf(p,i).kind}" title="${esc(prioOf(p,i).name)}">${PRK[prioOf(p,i).kind].ch}</span>`:''}</span><span class="st${lvFaultTxt(p,i)?' off':v||S.nop[p][i]?'':' warn'}">${lvFaultTxt(p,i)?esc(ucfirst(lvFaultTxt(p,i))):(v?'From '+esc(PR[p].name):S.nop[p][i]?'From Volt Face':'Open · customers off')+(LV_ON&&!midOn(p,i)?' · split':'')+(LV_ON&&mgOn(p,i)?' · generator':'')}</span><span class="v">${mw(S.c.demand*S.share[p]*LF[p][i])}</span></button></li>`).join('')}</ul>
    ${S.lf[p].map((v,i)=>ptwHtml(p,i)?`<div class="i-note"><b>${esc(LFN[p][i])}</b> ${ptwHtml(p,i)}</div>`:'').join('')}
    ${S.lf[p].map((v,i)=>canFind(p,i)?`<p class="i-note find-note">Fault not found yet on the ${esc(LFN[p][i])}. Find it yourself as a Fault Lines puzzle while the shift waits. ${findBtn(p,i)}</p>`:'').join('')}
    <div class="op-row">${S.lf[p].map((v,i)=>opPair('lf:'+p+i,v,`Open ${LFN[p][i]}`,`Close ${LFN[p][i]}`)).join('')}</div>
    ${VF_ON?`<div class="op-row">${VFI.map(i=>opPair('nop:'+p+i,S.nop[p][i],`Open ${LFN[p][i]} backfeed`,`Close ${LFN[p][i]} backfeed`)).join('')}</div><p class="i-note">Backfeeds move a feeder onto Volt Face, a neighbouring 11 kV network on a different grid supply. Open the feeder breaker first, then close the backfeed.</p>`:''}
    ${LV_ON?`<h4 class="i-sub">Mid-point switches</h4><div class="op-row">${S.lf[p].map((v,i)=>opPair('mid:'+p+i,midOn(p,i),`Open ${LFN[p][i]} mid-point`,`Close ${LFN[p][i]} mid-point`)).join('')}</div>
    <h4 class="i-sub">Mobile generators · yard: ${yardTxt()}</h4>${S.lf[p].map((v,i)=>{const row=(id,lbl)=>{const u=mgAt(id);return `<div class="mg-row"><span class="mg-f">${esc(lbl)}<small>${id.endsWith('n')?'first half, on the LV':'far half'} ${halfNow(p,i)} MW now, about ${halfPeak(p,i)} MW at peak</small></span>`+(u&&(u.conn||u.pend)?opBtn('mg:'+id,'open',`Disconnect the ${MG_SZ[u.sz].toLowerCase()}`):u?opBtn('mg:'+id,'close',`Reconnect the ${MG_SZ[u.sz].toLowerCase()}`)+opBtn('mg:'+id,'open','Back to yard')+`<span class="mg-or">or swap for</span>`+mgSizes(id):mgSizes(id))+'</div>';},F=S.lff[p][i];
      return mgAt(p+i+'n')||nearDead(p,i)?row(p+i+'n',LFN[p][i]+' (first half)')+row(p+i,LFN[p][i]+' (second half)'):row(p+i,LFN[p][i]);}).join('').replace(/btn primary op-btn/g,'btn op-btn')}
    <p class="i-note">Fault finding: when a feeder locks out you don't know which half is faulted. Open its mid-point switch (manual, so a crew goes), then trial-close the breaker. If it holds, the fault is in the second half; if it trips, it's in the first. Repairs start once the fault is found. A mobile generator is collected from the yard at the depot, towed to the far end of a feeder and connected (${MG_CONN} minutes once there). Choose 5, 10 or 15 MW to suit the load: too small and it trips. With the fault found in the second half, it connects to the LV there instead and brings those customers back while the 11 kV fault is repaired. With the fault found in the first half, a second generator can go on the LV at the first-half substations in the same way.</p>`:''}
    ${PRIO_ON&&S.lf[p].some((v,i)=>prioOf(p,i))?`<h4 class="i-sub">Priority customers</h4><ul class="i-plain">${S.lf[p].map((v,i)=>{const P=prioOf(p,i);return P?`<li class="${secFeed(p,i,P.sec)===null?'off':''}"><span class="pri-tag pri-${P.kind}">${PRK[P.kind].ch}</span> ${esc(prioTxt(P))}${secFeed(p,i,P.sec)===null?' · <b>off supply now</b>':''}</li>`:'';}).join('')}</ul>`:''}
    <p class="i-note">Opening an 11 kV feeder takes its customers off supply to cut the load on the network. Every minute customers are off supply costs 1 point per MW, so use it as a last resort and close it again as soon as you can.</p>`;}
  const p=a.prim,off=S.sup[p]==='off';
  if(id==='batt'){const b=S.act.bdis-S.act.bchg,f=S.fail.bdis>S.t||S.fail.bchg>S.t;
    return `${back}<div class="i-h">${ico('batt','var(--c-batt)')}<div><h3>Kings Hill Battery</h3><div class="kind">30 MW / 60 MWh battery at Hertz House</div></div></div>
      ${facts([['Output',off?'Disconnected':b>.5?`Discharging ${mw(b)}`:b<-.5?`Charging ${mw(-b)}`:'Idle'],['Charge',`${Math.round(S.soc/SOC_MAX*100)}% · ${Math.round(S.soc)} MWh`]])}
      <p class="prices"><span>Arm <b>£6</b>/MW/h each way</span><span>Discharge <b>£90</b>/MWh (now £135)</span><span>Charge <b>£35</b>/MWh (now £52.50)</span><span>Ramps <b>30</b> MW/min</span></p>
      <div class="ctrls">${stepper('bnow','batt',S.manual.bdis-S.manual.bchg,'Now <em>· + discharge (offsets load), − charge (adds load)</em>','bn',true)}${stepper('arm','bdis',S.armed.bdis,'Armed discharge <em>· on import overload</em>','ad')}${stepper('arm','bchg',S.armed.bchg,'Armed charge <em>· on export overload</em>','ac')}</div>
      <p class="i-state ${f?'alarm':''}">${f?'Not responding until '+fmtT(Math.max(S.fail.bdis,S.fail.bchg)):S.autoP.bdis>.5||S.autoP.bchg>.5?'Armed response active':''}</p>`;}
  const s=SV[id],f=S.fail[id]>S.t,act=S.act[id],av=S.av[id];
  let st='';
  if(f)st=`Not responding until ${fmtT(S.fail[id])}.`;else if(s.gen&&S.allow[id]<=0)st='Curtailment allowance used up for this shift.';
  else if(S.autoP[id]>.5)st=`Armed response active: ${Math.round(S.autoP[id])} MW.`;else if(act<S.manual[id]-.5)st=av<S.manual[id]-.5?`Only ${mw(av)} available.`:'Ramping…';
  const gen=s.gen,raw=id==='solar'?S.c.solar:id==='wind'?S.c.wind:0;
  return `${back}<div class="i-h">${ico(s.ic,s.tc)}<div><h3>${s.name}</h3><div class="kind">${s.kind} at ${PR[p].name}${gen?' · runs at full output':''}</div></div></div>
    ${facts(gen?[['Output',off?'Disconnected':mw(raw-act)],['Curtailed',mw(act)],['Available',mw(raw)],['Allowance left',`${Math.round(S.allow[id])} of ${s.allow} MWh`]]
      :[['Output',off?'Disconnected':act>.5?mw(act):'Standby'],['Available',mw(av)]])}
    ${gen?`<p class="prices"><span>Compensation <b>£${s.use}</b>/MWh</span><span>No fee to stand ready</span><span>Ramps <b>${s.ramp}</b> MW/min</span></p>`
      :`<p class="prices"><span>Arm <b>£${s.arm}</b>/MW/h</span><span>Use <b>£${s.use}</b>/MWh</span><span>Now <b>£${s.use*1.5}</b>/MWh</span><span>Ramps <b>${s.ramp}</b> MW/min</span></p>`}
    <div class="ctrls">${gen?stepper('man',id,S.manual[id],'Curtail now','cn')+stepper('arm',id,S.armed[id],'Auto-curtail <em>· on export overload</em>','ca')
      :stepper('man',id,S.manual[id],(id==='dsr'?'Reduce demand now':'Run now')+' <em>· 1.5× price</em>','mn')+stepper('arm',id,S.armed[id],'Armed <em>· on import overload</em>','am')}</div>
    <p class="i-state ${f?'alarm':''}">${esc(st)}</p>
    <p class="i-note">Armed response only helps Blackout Canyon while ${PR[p].name} is fed from it.</p>`;}
function inspHtml(){const sel=S.sel;if(!sel)return summaryHtml();const[type,id]=sel.split(':');
  if(type==='tx')return txHtml(+id);if(type==='pt')return ptHtml(id);if(type==='bc'||type==='in')return bcHtml(id);if(type==='lf'||type==='nop'||type==='mid'||type==='mg')return assetHtml('load_'+id.slice(0,2));if(type==='lk')return lkHtml(id);if(type==='nb'&&id==='vf')return vfHtml();if(type==='tie')return tieHtml(id);if(type==='it')return itHtml(id);if(type==='bs')return bsHtml(id);if(type==='nb')return nbHtml(id);if(type==='prim')return primHtml(id);if(type==='as'&&ASB[id]&&(!NOGEN()||ASB[id].type==='load'))return assetHtml(id);return summaryHtml();}
function renderInsp(){const h=inspHtml();if(h===lastInsp)return;lastInsp=h;const el=$('inspBody'),ae=document.activeElement,k=ae&&el.contains(ae)&&ae.dataset?ae.dataset.k:null;el.innerHTML=h;if(k){const f=el.querySelector(`[data-k="${k}"]`);if(f)f.focus();}}
const QP_T=GAME==='fc'?[]:['tx','pt','bc','in','tie','it','bs','lf','nop','lk','mid','mg'],isSw=k=>!!k&&QP_T.includes(k.split(':')[0]);
function select(k,fromDiagram){S.sel=k==='none'?null:k;S.qpSide=false;S.qp=!!fromDiagram&&isSw(S.sel);lastInsp='';
  if(PHONE){if(S.qp)closeSheet();else if(S.sel)openSheet();}render(true);}


/* ---------- The regulator's report card ----------
   Each control room shift is scored the way a network operator is judged: customer interruptions per 100 customers
   (CI), customer minutes lost per customer (CML), long interruptions over 3 hours (a payment for each customer) and
   switching incidents. Ofwatt is a made-up regulator. In a career, every fifth shift brings Ofwatt's letter on the week. */
const LONG_INT=180,REG={ciT:8,cmlT:6,ciR:1500,cmlR:1200,gsp:30,incP:10000,cap:25000};
function regOf(){const C=S.cust,ci=C.ci/CUST_TOTAL*100,cml=C.cml/CUST_TOTAL,lg=C.long||0,inc=S.incidents;
  const cl=v=>Math.max(-REG.cap,Math.min(REG.cap,Math.round(v))),pCi=cl((REG.ciT-ci)*REG.ciR),pCml=cl((REG.cmlT-cml)*REG.cmlR),pLg=-lg*REG.gsp,pInc=-inc*REG.incP;
  return{ci:+ci.toFixed(1),cml:+cml.toFixed(1),lg,inc,pCi,pCml,pLg,pInc,tot:pCi+pCml+pLg+pInc};}
const gbpS=v=>(v<0?'−':'+')+'£'+nf(Math.abs(v));
const rag=(v,good,bad)=>v<=good?'ok':v<=bad?'warn':'alarm';
function regCard(r){return `<div class="reg"><h3>Regulator's report card <small>Ofwatt (made up) · this shift</small></h3>
  <table class="reg-t"><thead><tr><th>Measure</th><th>This shift</th><th>Target</th><th>Incentive</th></tr></thead><tbody>
  <tr class="${rag(r.ci,REG.ciT,REG.ciT*1.5)}"><td>Customer interruptions <small>CI, per 100 customers</small></td><td>${r.ci}</td><td>${REG.ciT}</td><td>${gbpS(r.pCi)}</td></tr>
  <tr class="${rag(r.cml,REG.cmlT,REG.cmlT*1.5)}"><td>Customer minutes lost <small>CML, per customer</small></td><td>${r.cml}</td><td>${REG.cmlT}</td><td>${gbpS(r.pCml)}</td></tr>
  <tr class="${r.lg?'alarm':'ok'}"><td>Long interruptions <small>customers off over 3 hours, £${REG.gsp} each</small></td><td>${nf(r.lg)}</td><td>0</td><td>${gbpS(r.pLg)}</td></tr>
  <tr class="${r.inc?'alarm':'ok'}"><td>Switching incidents <small>safety</small></td><td>${r.inc}</td><td>0</td><td>${gbpS(r.pInc)}</td></tr>
  <tr class="tot"><td colspan="3">Incentive for this shift</td><td>${gbpS(r.tot)}</td></tr></tbody></table>
  <p class="fine">Better than target earns a reward and worse costs a penalty, like the real incentives on network operators. The amounts are made up.</p></div>`;}
// the week a career shift falls in: shifts 1-5, 6-10, 11-15
function regWeek(k){const ks=careerKeys(),j=ks.indexOf(k);if(j<0)return null;const w=Math.floor(j/5);return{w:w+1,keys:ks.slice(w*5,w*5+5),last:j===Math.min(ks.length-1,w*5+4)};}
function regLetterHtml(D){const nm=getName()||'Control Engineer',date=fmtLong(todayUK()),rows=D.keys.map(k=>({k,r:D.reg[k]}));
  const got=rows.filter(x=>x.r),tot=got.reduce((a,x)=>a+x.r.tot,0),inc=got.reduce((a,x)=>a+x.r.inc,0),lg=got.reduce((a,x)=>a+x.r.lg,0);
  const verdict=!got.length?'':tot>=20000&&!inc?'outperformed its targets':tot>=0?'met its targets':'fell short of its targets';
  const ref='OFW/RIO/'+String(Date.now()).slice(-5);
  return `<div class="lt-paper reg-letter" role="document"><header class="lt-head reg-head"><div class="lt-brand"><span class="ofw-mark" aria-hidden="true">Ow</span><div><b>Of<span>watt</span></b><small>The (made-up) energy regulator</small></div></div>
    <address>Ofwatt<br>10 Regulation Row<br>Wattminster WM1 1RR</address></header>
    <div class="lt-meta"><span>Our ref: ${ref}</span><span>${esc(date)}</span></div>
    <p class="lt-to">${getName()?esc(nm)+'<br>':''}Control Engineer<br>Watts Up Electricity Distribution<br>Blackout Canyon Control Room</p>
    <p>Dear ${esc(nm)},</p><p class="lt-subj">Performance review: week ${D.w}</p>
    <p>We have reviewed the Blackout Canyon network's performance for the shifts you ran in week ${D.w}. Overall, the network <b>${verdict}</b>, with a total incentive of <b>${gbpS(tot)}</b>.</p>
    <table class="reg-t"><thead><tr><th>Shift</th><th>CI</th><th>CML</th><th>Long</th><th>Incidents</th><th>Incentive</th></tr></thead><tbody>
    ${rows.map(({k,r})=>r?`<tr><td>${esc(SCENARIOS[k].title)}</td><td>${r.ci}</td><td>${r.cml}</td><td>${nf(r.lg)}</td><td>${r.inc}</td><td>${gbpS(r.tot)}</td></tr>`:`<tr class="none"><td>${esc((SCENARIOS[k]||{}).title||k)}</td><td colspan="5">not yet reported</td></tr>`).join('')}
    <tr class="tot"><td>Week ${D.w}</td><td colspan="4"></td><td>${gbpS(tot)}</td></tr></tbody></table>
    ${lg?`<p>${nf(lg)} customers were off for more than three hours. Each one is owed a payment. Please look at how quickly you restore supplies through ties, interconnectors, backfeeds and mobile generators.</p>`:'<p>No customer was off for more than three hours. Well done.</p>'}
    ${inc?`<p><b>Safety:</b> ${inc} switching incident${inc>1?'s were':' was'} reported. We take these very seriously and expect them to stop.</p>`:''}
    <p>We will review your performance again at the end of next week.</p>
    <p>Yours sincerely,</p><p class="lt-sig">R. E. Gulator</p><p class="lt-signame">R. E. Gulator<br>Head of Network Performance, Ofwatt</p>
    <footer class="lt-foot">Ofwatt is made up for this game. It isn't Ofgem, and these aren't real figures.</footer></div>`;}

/* ---------- Rare events ----------
   Now and then, on any shift but the Quiet shift: a switch fails to operate (try again), a crew is held up on the
   way, or an RTU sends a trip alarm for a breaker that is still closed. At most a few a shift. Off in the test copies
   of the page unless a test turns them on. */
let RARE=!FORCE_GAME;
const rareOn=()=>!!(RARE&&S&&GAME==='cr'&&!S.silent&&!S.sc.easy&&!S.tut);
const FAIL_P=.035,DELAY_P=.06;
function rareFail(op,m){const[t]=op.k.split(':'),dc=!!(S.dc&&S.dc.fail&&S.dc.fail[op.k]&&!['ptw','mg'].includes(t));if(dc)delete S.dc.fail[op.k];
  if(!dc&&(!rareOn()||['ptw','mg'].includes(t)||(S.evFail||0)>=2||S.rngE()>=FAIL_P))return false;
  if(!dc)S.evFail=(S.evFail||0)+1;const was=devClosed(op.k),nm=devName(op.k),man=isManual(op.k);
  const s=`The ${nm} failed to ${op.act}: ${pick(S.rngE,man?['the operating handle is seized','the crew found the mechanism jammed','a stiff linkage stopped it moving']:['the mechanism stuck','the spring didn\'t charge','the trip coil didn\'t pick up'])}. It's still ${was?'closed':'open'}. Try again.`;
  logE(m,s,'warn');queueAlert(s,'warn',true);play('warn');mark(m,'fail',`${ucfirst(nm)} failed to operate`);return true;}
function rareDelay(c,k,travel){const dc=!!(S.dc&&S.dc.delay>0&&travel);if(dc)S.dc.delay--;
  if(!dc&&(!rareOn()||!travel||(S.evDelay||0)>=2||S.rngE()>=DELAY_P))return 0;if(!dc)S.evDelay=(S.evDelay||0)+1;
  const d=dc?20:15+Math.round(S.rngE()*20),why=pick(S.rngE,['a flooded road','a puncture on the van','a road closure','a lorry blocking the lane']);
  const s=`Crew ${c.n} is held up by ${why} on the way to the ${devName(k)}: about ${d} minutes late.`;logE(S.t,s,'warn');queueAlert(s,'warn',false);return d;}
// a false trip alarm: a closed 11 kV feeder breaker on supply, with no fault on it
function rareFalse(m){const F=S.falseAl;if(!F||F.done||m<F.m)return;F.done=true;if(!rareOn())return;
  const c=[];PIDS.forEach(p=>LF[p].forEach((v,i)=>{if(S.lf[p][i]&&!S.lff[p][i]&&secFeed(p,i,0)===p&&!commsOut(p))c.push(p+i);}));if(!c.length)return;
  const k=c[Math.floor(S.rngE()*c.length)],[p,i]=lfP(k),sel='lf:'+k;F.k=k;
  alEv(m,'trip',`${ucfirst(devName(sel))} (${PR[p].name})`,sel,'RTU indication');GFX.arc=GFX.arc.filter(x=>x!==sel);
  const id=Object.keys(S.alarms).pop();if(id)S.alarms[id].fake=true;F.id=id;
  const s=`Trip alarm: the ${lfName(p,i)} breaker at ${PR[p].name} (RTU indication).`;logE(m,s,'alarm');queueAlert(s,'alarm',true);play('trip');}
function fakePoll(id){const a=S.alarms[id];if(!a||!a.fake)return;const k=a.sel.split(':')[1],[p,i]=lfP(k);delete S.alarms[id];
  const s=`RTU at ${PR[p].name} polled: the ${lfName(p,i)} breaker is closed and carrying load. The trip alarm was a false indication from a faulty auxiliary contact. A technician will fix it after the shift.`;
  logE(S.t,s,'ok');if(S.falseAl)S.falseAl.cleared=true;lastAl='';render(true);}
function rareStep(m){rareFalse(m);const F=S.falseAl;if(F&&F.id&&!F.cleared&&m>=F.m+45&&S.alarms[F.id]){delete S.alarms[F.id];F.cleared=true;const[p,i]=lfP(F.k);logE(m,`The RTU at ${PR[p].name} reset itself: the trip alarm on the ${lfName(p,i)} was a false indication. The breaker never opened.`,'info');lastAl='';}}
/* ---------- Permits to work (11 kV feeder faults) ----------
   Once a fault is found, the repair can't start until the faulted half is isolated and the crew has applied earths
   under a permit to work. Isolation points are locked off while the permit is in force. When the repair is done the
   permit has to be cancelled (the crew removes the earths) before the section can be put back.
   F.ptw: undefined (none yet) · 'issued' (repairing) · 'done' (repaired, earths still on). Not on easy shifts. */
const PTW_MIN=10;
const ptwOn=()=>!!(S&&LV_ON&&GAME==='cr'&&!S.sc.easy&&!S.tut);
// what has to be open to isolate the faulted half: the breaker and mid-point for the first half; the mid-point
// and everything that can feed the far end (Volt Face backfeed, 11 kV link, an 11 kV generator at the far end) for the second
function isoPts(p,i,sec){const id=p+i;if(!sec)return['lf:'+id,'mid:'+id];const o=['mid:'+id];if(VF_ON&&VFI.includes(i))o.push('nop:'+id);
  const l=linkOf(p,i);if(l)o.push('lk:'+l.k);const u=mgAt(id);if(u&&u.conn&&!u.lv)o.push('mg:'+id);return o;}
function devClosed(k){const[t,id]=k.split(':');if(t==='tx')return!S.tx[+id].out;if(t==='pt')return!!S.pt[id].closed;if(t==='lf'){const[p,i]=lfP(id);return!!S.lf[p][i];}
  if(t==='mid')return midOn(...lfP(id));if(t==='nop'){const[p,i]=lfP(id);return!!S.nop[p][i];}if(t==='mg'){const u=mgAt(id);return!!(u&&u.conn);}return isClosed(k);}
const isoOpen=(p,i,sec)=>isoPts(p,i,sec).filter(k=>devClosed(k));
// a device locked off under a permit, and the feeder it protects
function lockedBy(k){if(!ptwOn())return null;const[t,id]=k.split(':');let hit=null;
  PIDS.forEach(p=>LF[p].forEach((v,i)=>{const F=S.lff[p][i];if(!F||!F.ptw)return;if(isoPts(p,i,F.sec).includes(k)||(t==='lk'&&isoPts(p,i,F.sec).includes(k)))hit=hit||{p,i};}));return hit;}
function lockMsg(k,L){return `The ${devName(k)} is locked off under the permit to work on the ${lfName(L.p,L.i)} at ${PR[L.p].name}. Cancel the permit first.`;}
const ptwJob=(p,i)=>crewFor('ptw:'+p+i);
function ptwIssue(p,i){const F=S.lff[p][i];if(!F||!F.found||F.ptw||ptwJob(p,i)||S.ended)return;const left=isoOpen(p,i,F.sec);
  if(left.length){showBanner({m:S.t,text:`The ${SECN[F.sec]} of the ${lfName(p,i)} isn't isolated yet: open the ${left.map(devName).join(' and the ')} first.`,lvl:'warn'},'A crew can only apply earths to a section that is isolated from every supply.');return;}
  dispatch('ptw:'+p+i,'issue');}
function ptwCancel(p,i){const F=S.lff[p][i];if(!F||F.ptw!=='done'||ptwJob(p,i)||S.ended)return;dispatch('ptw:'+p+i,'cancel');}
// the crew has arrived and done the job
function ptwDone(m,p,i,act){const F=S.lff[p][i],nm=lfName(p,i);if(!F)return;
  if(act==='issue'){if(F.ptw)return;const left=isoOpen(p,i,F.sec);
    if(left.length){const s=`The crew couldn't apply earths on the ${nm} at ${PR[p].name}: the ${left.map(devName).join(' and the ')} ${left.length>1?'are':'is'} closed, so it isn't isolated. Isolate it and issue the permit again.`;logE(m,s,'warn');queueAlert(s,'warn',false);return;}
    F.ptw='issued';F.until=m+F.dur;mark(m,'xfer','Permit issued');const s=`Permit to work issued on the ${SECN[F.sec]} of the ${nm} at ${PR[p].name}: earths applied and the isolation points locked off. The repair has started and should be done by ${fmtT(F.until)}.`;logE(m,s,'ok');queueAlert(s,'ok',false);play('ok');}
  else{if(F.ptw!=='done')return;S.lff[p][i]=null;mark(m,'xfer','Permit cancelled');const off=secOff(p,i).length;
    const s=`Permit to work on the ${nm} at ${PR[p].name} cancelled: the crew has removed the earths and handed the section back.`+(off?` Close ${!S.lf[p][i]?'its breaker':''}${!S.lf[p][i]&&!midOn(p,i)?' and ':''}${!midOn(p,i)?'its mid-point switch':''}${S.lf[p][i]&&midOn(p,i)?'whatever fed it':''} to restore everyone.`:'');logE(m,s,'ok');queueAlert(s,'ok',false);play('ok');}}
// the permit part of a feeder's pop-up and Details
function ptwHtml(p,i){if(!ptwOn())return'';const F=S.lff[p][i];if(!F||!F.found)return'';const j=ptwJob(p,i),half=SECN[F.sec].replace(/ \(.*/,'');
  if(j)return `<p class="ptw-row"><span class="ptw-tag">Permit</span>Crew ${j.n} ${j.job.act==='issue'?'applying earths':'removing earths'}, done ${fmtT(j.job.at)}.</p>`;
  if(F.ptw==='issued')return `<p class="ptw-row on"><span class="ptw-tag">Permit</span>Permit to work in force on the ${half}: repair done ${fmtT(F.until)}. Isolation points locked off.</p>`;
  if(F.ptw==='done')return `<div class="ptw-row done"><span class="ptw-tag">Permit</span>Repair finished. Cancel the permit so the crew removes the earths before you restore the ${half}.<button type="button" class="btn primary" data-ptw="cancel:${p}${i}">Cancel permit to work</button></div>`;
  const left=isoOpen(p,i,F.sec);
  return left.length?`<p class="ptw-row"><span class="ptw-tag">Permit</span>The repair waits for a permit to work. Isolate the ${half} first: open the ${left.map(devName).join(' and the ')}.</p>`
    :`<div class="ptw-row ready"><span class="ptw-tag">Permit</span>The ${half} is isolated. Issue a permit to work: a crew applies earths and the repair starts.<button type="button" class="btn primary" data-ptw="issue:${p}${i}">Issue permit to work</button></div>`;}

/* ---------- Switching schedules ----------
   In planning mode every Open/Close adds a step instead of operating. Issued, the steps run one after another while the
   shift carries on: each waits for the one before, and manual steps send the next free crew. A step that would make no
   change is skipped; a switching incident, a trip or a step that can't be done stops the schedule there. */
const PLAN_NO=['mg','ptw','tx'];
function planNew(){return{steps:[],draft:false,on:false,i:0};}
const planOk=k=>!PLAN_NO.includes(k.split(':')[0])||k.startsWith('tx:');
function planAdd(k,act){if(!S||S.ended)return;S.plan=S.plan||planNew();const P=S.plan;if(P.on){toast('A schedule is running. Stop it before changing it.');return;}
  if(!planOk(k)){toast('Generators and permits can\'t go in a schedule: do those directly.');return;}
  P.steps.push({k,act,st:'wait'});play('click');lastQP='';renderPlan(true);}
function planIssue(){const P=S&&S.plan;if(!P||P.on||!P.steps.length||S.ended)return;P.steps.forEach(x=>x.st='wait');P.i=0;P.on=true;P.draft=false;
  logE(S.t,`Switching schedule issued: ${P.steps.length} step${P.steps.length>1?'s':''}.`,'info');lastQP='';renderPlan(true);render(true);}
function planStop(why){const P=S.plan;if(!P||!P.on)return;P.on=false;const s=P.steps[P.i];if(s&&s.st==='run')s.st='wait';logE(S.t,why||'Switching schedule stopped.','warn');renderPlan(true);}
function runPlan(m){const P=S.plan;if(!P||!P.on)return;
  for(let g=0;g<20;g++){const s=P.steps[P.i];
    if(!s){P.on=false;const n=P.steps.filter(x=>x.st==='done').length;const t=`Switching schedule complete: ${n} operation${n===1?'':'s'}${P.steps.some(x=>x.st==='skip')?', some steps already done':''}.`;logE(m,t,'ok');queueAlert(t,'ok',false);play('ok');renderPlan(true);return;}
    const want=s.act==='close';
    if(s.st==='wait'){if(devClosed(s.k)===want){s.st='skip';P.i++;continue;}
      const L=want&&lockedBy(s.k);if(L){s.st='fail';P.on=false;const t=`Switching schedule stopped at step ${P.i+1}: ${lockMsg(s.k,L)}`;logE(m,t,'warn');queueAlert(t,'warn',true);renderPlan(true);return;}
      if(isManual(s.k)){if(crewFor(s.k))return;const here=crewAt(s.k);if(!(here&&!here.job)&&!S.crews.some(c=>!c.job))return;}else if(S.op)return;
      s.inc=S.incidents;s.trips=S.trips;s.st='run';issueOp(s.k,s.act);renderPlan(true);return;}
    if(s.st==='run'){if((S.op&&S.op.k===s.k)||crewFor(s.k))return;
      const ok=devClosed(s.k)===want&&S.incidents===s.inc;s.st=ok?'done':'fail';
      if(!ok){P.on=false;const t=`Switching schedule stopped at step ${P.i+1} (${opLabel(s.k,s.act).toLowerCase()}): ${S.incidents>s.inc?'it caused a switching incident':'it didn\'t end up '+(want?'closed':'open')}. Check the network before carrying on.`;logE(m,t,'alarm');queueAlert(t,'alarm',true);renderPlan(true);return;}
      P.i++;renderPlan(true);continue;}
    return;}}
let lastPlan='';
function renderPlan(force){const box=$('planBox');if(!box||!S)return;const P=S.plan||(S.plan=planNew()),show=P.draft||P.on||(P.steps.length&&P.steps.some(x=>x.st!=='wait'));
  document.documentElement.classList.toggle('planning',!!P.draft);const pb=$('planBtn');if(pb){pb.setAttribute('aria-pressed',String(!!P.draft));pb.classList.toggle('on',!!P.draft||P.on);}
  if(!show){if(!box.hidden){box.hidden=true;lastPlan='';}return;}
  const ic={wait:'',run:'▶',done:'✓',skip:'–',fail:'✕'};
  const h=`<div class="plan-h"><b>Switching schedule</b><button type="button" class="plan-x" data-plan-act="close" aria-label="Close the schedule">×</button></div>`+
    (P.steps.length?`<ol class="plan-l">${P.steps.map((x,j)=>`<li class="ps-${x.st}${P.on&&j===P.i?' cur':''}"><span class="ps-i">${ic[x.st]||j+1}</span><span class="ps-t">${esc(opLabel(x.k,x.act))}${isManual(x.k)?' <small>crew</small>':''}${x.st==='skip'?' <small>already done</small>':''}</span>${P.on?'':`<span class="ps-b"><button type="button" data-plan-act="up:${j}" aria-label="Move up"${j?'':' disabled'}>↑</button><button type="button" data-plan-act="del:${j}" aria-label="Remove">✕</button></span>`}</li>`).join('')}</ol>`
      :`<p class="plan-e">Tap a switch or breaker on the diagram, then Open or Close: each one adds a step here instead of operating.</p>`)+
    `<div class="plan-b">${P.on?`<button type="button" class="btn" data-plan-act="stop">Stop</button>`:`<button type="button" class="btn" data-plan-act="clear"${P.steps.length?'':' disabled'}>Clear</button><button type="button" class="btn primary" data-plan-act="issue"${P.steps.length?'':' disabled'}>Issue schedule</button>`}</div>`;
  if(force||h!==lastPlan){lastPlan=h;box.innerHTML=h;}box.hidden=false;}
function planAct(a){const P=S.plan;if(!P)return;const[c,j]=a.split(':');
  if(c==='issue')planIssue();else if(c==='stop')planStop();else if(c==='clear'){if(!P.on){P.steps=[];}}
  else if(c==='close'){if(P.on){toast('The schedule is still running: it carries on in the background.');P.draft=false;}else{P.draft=false;if(P.steps.every(x=>x.st!=='wait'))P.steps=[];}}
  else if(c==='del'&&!P.on)P.steps.splice(+j,1);else if(c==='up'&&!P.on&&+j>0){const x=P.steps.splice(+j,1)[0];P.steps.splice(+j-1,0,x);}
  lastQP='';renderPlan(true);render(true);}
function planToggle(){if(!S||S.ended||GAME!=='cr')return;const P=S.plan||(S.plan=planNew());if(P.on){toast('A schedule is running. It carries on in the background.');renderPlan(true);return;}
  P.draft=!P.draft;if(P.draft&&P.steps.length&&P.steps.every(x=>x.st!=='wait'))P.steps=[];lastQP='';renderPlan(true);render(true);}
let toastT=0;function toast(t){const e=$('planToast');if(!e)return;e.textContent=t;e.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>e.hidden=true,3500);}
/* ---------- Find it yourself: an unlocated 11 kV fault as a Fault Lines puzzle ----------
   Opens ../fault-lines/?lc=... in a frame over the paused shift. Fault Lines posts back {type:'fl-lc',k,t,done,correct,quick}.
   Found: the fault is located now (repairs start), and a quick find (within 2 steps of par) cuts a quarter off the repair. */
const canFind=(p,i)=>{const f=LV_ON&&S&&S.lff&&S.lff[p]&&S.lff[p][i];return !!(f&&!f.found&&!(S.tele&&S.tele[p+i])&&S.running&&!S.ended&&!S.tut);};
const FIND_IC='<svg class="find-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M10.5 7.5l-2 3.5h3l-2 3.5"/></svg>';
const findBtn=(p,i,big)=>canFind(p,i)?`<button type="button" class="btn find-btn${big?' big':''}" data-find="${p}${i}">${FIND_IC}${big?'Find it yourself in Fault Lines':'Find it yourself'}</button>`:'';
let findAt=null;
// the back-feed this feeder really has at its far end, for the puzzle: Volt Face, an 11 kV link to a live neighbour, or none
function findSrc(p,i){if(VF_ON&&VFI.includes(i))return{kind:'vf',n:'Volt Face',t:'To the Volt Face 11 kV backfeed (live)'};
  const l=linkOf(p,i);if(l&&S.lf[l.q]&&S.lf[l.q][l.j]&&midOn(l.q,l.j)&&subLv(l.q))return{kind:'lk',k:l.k,n:PR[l.q].name,t:`To ${PR[l.q].name} through the 11 kV link (live)`};return null;}
function openFind(k){const[p,i]=lfP(k);if(!canFind(p,i)||findAt)return;const f=S.lff[p][i],src=findSrc(p,i);
  findAt={k,t:f.start,was:S.paused,src,sw:null};S.paused=true;acc=0;
  const d={k,t:f.start,f:LFN[p][i],pr:PR[p].name,h:f.sec?1:0,oh:!!LF_OH[p][i],c:custOf(p,i,0)+custOf(p,i,1),s:hashStr(S.key+'|'+k+'|'+f.start+'|'+(S.seed||0))>>>0,e:!!S.sc.easy,m:S.t,nb:src?{n:src.n,t:src.t}:0};
  let ov=$('findOv');if(!ov){ov=document.createElement('div');ov.id='findOv';ov.className='find-ov';document.body.appendChild(ov);}
  ov.innerHTML=`<div class="find-bar"><b>Find it yourself · ${esc(LFN[p][i])}</b><button type="button" class="btn" id="findClose">Back to the shift</button></div><iframe id="findFrame" title="Fault Lines: find the fault on the ${esc(lfName(p,i))}" src="../fault-lines/?lc=${encodeURIComponent(JSON.stringify(d))}"></iframe>`;
  ov.hidden=false;track('find_yourself',{feeder:k});render(true);}
function closeFind(res){const ov=$('findOv');if(ov){ov.hidden=true;ov.innerHTML='';}const a=findAt;findAt=null;if(!a||!S)return;
  const[p,i]=lfP(a.k),f=S.lff[p]&&S.lff[p][i],m=S.t;
  if(res&&res.done&&f&&f.start===a.t&&!f.found){
    if(res.correct){locate(m,p,i,f.sec,'You found it yourself with your own switching.');
      if(res.quick){if(f.until==null){f.dur=Math.max(15,f.dur-Math.round(f.dur/4));}else f.until=Math.max(m+15,f.until-Math.round(f.dur/4));const s2=f.until==null?`Quick work: the crew knows exactly where to go on the ${f.sec?'second':'first'} half of the ${lfName(p,i)}, so the repair will take about ${f.dur} min once the permit is issued.`:`Quick work: the crew is going straight to the ${f.sec?'second':'first'} half of the ${lfName(p,i)}, so the repair should be done by ${fmtT(f.until)}.`;logE(m,s2,'ok');queueAlert(s2,'ok',false);}
      track('find_result',{feeder:a.k,correct:true,quick:!!res.quick});}
    else{const s2=`Your fault-finding on the ${lfName(p,i)} pointed the crew at the wrong section. Line patrol carries on and will find it by ${fmtT(f.start+PATROL)}.`;logE(m,s2,'warn');queueAlert(s2,'warn',false);track('find_result',{feeder:a.k,correct:false});}}
  {const sw=(res&&res.sw)||a.sw;if(sw&&f&&f.start===a.t)findCopy(p,i,f,sw,a.src);}
  if(S.running&&!S.ended)S.paused=a.was;acc=0;lastInsp='';lastQP='';render(true);}
// copy the switching done in Fault Lines onto the feeder here. This feeder has two halves split by the mid-point switch:
// the half without the fault can come back (the first from the breaker, the second from the back-feed), the faulted half can't.
function findCopy(p,i,f,sw,src){const m=S.t,nm=LFN[p][i],sec=f.sec,lf=!!sw.near&&sec===1,far=!!sw.far&&sec===0&&!!src,midOpen=!sw.mid||lf||far,did=[];
  if(midOn(p,i)===midOpen){S.mid[p][i]=!midOpen;did.push(`mid-point switch ${midOpen?'opened':'closed'}`);}
  if(S.lf[p][i]!==lf){S.lf[p][i]=lf;did.push(`breaker at ${PR[p].name} ${lf?'closed: the first half is back on':'open'}`);}
  if(far&&src){if(src.kind==='vf'&&!S.nop[p][i]){S.nop[p][i]=true;did.push('Volt Face backfeed closed: the second half is back on');}
    if(src.kind==='lk'&&!S.lk[src.k]){S.lk[src.k]=true;did.push(`11 kV link to ${src.n} closed: the second half is back on`);}}
  const lost=(sec===1&&sw.far)||(sec===0&&sw.near)?` Customers you put back on in the faulted ${sec?'second':'first'} half stay off here: that whole half waits for the repair.`:'';
  if(did.length||lost){const s2=`Switching from Fault Lines copied onto ${nm} at ${PR[p].name}: ${did.length?did.join(', '):'no change'}.${lost}`;logE(m,s2,'info');mark(m,'xfer','Fault Lines switching');}}
addEventListener('message',e=>{const d=e.data;if(!d||(d.type!=='fl-lc'&&d.type!=='fl-lc-sw')||!findAt)return;if(location.origin!=='null'&&e.origin!==location.origin)return;
  const fr=$('findFrame');if(fr&&e.source&&e.source!==fr.contentWindow)return;
  if(d.type==='fl-lc-sw'){if(d.k===findAt.k&&d.t===findAt.t&&d.sw)findAt.sw=d.sw;return;}closeFind(d);});
function lvFaultTxt(p,i){const F=S.lff&&S.lff[p]&&S.lff[p][i];if(!F)return '';
  return F.found?`fault in the ${F.sec?'second':'first'} half · ${F.ptw==='done'?'repaired: cancel the permit':F.until!=null?'repair '+fmtT(F.until):'waiting for a permit to work'}`:`faulted · location unknown (patrol ${fmtT(F.start+PATROL)})`;}
let lastQP='';
function qpHtml(k){const[t,id]=k.split(':');let closed,st,cls='';
  if(t==='tx'){const x=S.tx[+id];closed=!x.out;
    st=x.out?(x.out.ready?'ready to close':`${x.out.kind==='planned'?'work':x.out.kind==='trip'?'inspection':x.out.kind==='open'?'opened':'repair'}${x.out.kind==='open'?'':' until '+fmtT(x.out.until)}`):`${Math.round(x.L*100)}% loaded`;
    cls=x.out?(x.out.ready?'warn':'alarm'):x.L>1?'alarm':x.L>AL_ON?'warn':'ok';}
  else if(t==='bc'||t==='in'){const f=S.fd[id],fl=Math.abs(S.flows['bc:'+id]||0),L=S.edL['bc:'+id]||0;closed=t==='bc'?f.brk:f.inc;
    st=f.fault?(f.fault.ready?'feeder ready':`${f.fault.planned?'work':'fault'} until ${fmtT(f.fault.until)}`):fdOn(id)&&S.islands.some(J=>J.alive&&J.secs.includes(FSEC[id]))?`${Math.round(fl)}/${PR[id].fr} MW`:`other end ${(t==='bc'?f.inc:f.brk)?'closed':'open'}`;
    cls=f.fault&&!f.fault.ready?'alarm':f.fault?'warn':L>1?'alarm':L>AL_ON?'warn':'';}
  else if(t==='tie'){closed=S.tie[id].closed;const fl=Math.abs(S.flows[k]||0),lim=tieLimit(id);
    st=closed?`${Math.round(fl)}/${lim} MW`+(S.sup[id]==='par'?` · parallel ${PAR_MAX-S.parMin} min left`:''):(PR[id].nb==='fm'?'different grid supply: open the old route first':'same grid supply: can parallel');
    cls=closed&&S.sup[id]==='par'?'warn':PR[id].nb==='fm'&&!closed?'warn':'';}
  else if(t==='it'){const it=S.it[id],fl=Math.abs(S.flows[k]||0);closed=it.closed;
    st=it.fault?(it.fault.ready?'repaired':'fault until '+fmtT(it.fault.until)):closed?`${Math.round(fl)}/${ITS[id].r} MW`:'normally open';cls=it.fault&&!it.fault.ready?'alarm':'';}
  else if(t==='lk'){const L=LINKS[id],a=L.a,b=L.b;closed=!!S.lk[id];const f=(S.lkLoad||{})[id]||0,fa=S.lf[a[0]][a[1]],fb=S.lf[b[0]][b[1]];
    st=closed?(fa&&fb?`paralleling ${PR[a[0]].name} and ${PR[b[0]].name}`:f>.5?`carrying ${Math.round(f)}/${L.r} MW`:'closed, no load'):fa&&fb?`both feeder breakers closed: open one first`:`can move ${(!fa?LFN[a[0]][a[1]]:LFN[b[0]][b[1]])} onto ${PR[!fa?b[0]:a[0]].name}`;
    cls=closed&&fa&&fb?'warn':f>L.r?'alarm':'';}
  else if(t==='nop'){const[p,i]=lfP(id),mwv=Math.round(lfMW(p,i));closed=S.nop[p][i];
    st=closed?`feeding ${mwv} MW · Volt Face ${Math.round(S.vfLoad)}/${Math.round(S.spare.vf)} MW`:S.lf[p][i]?'feeder breaker closed: open it first':`${mwv} MW off · Volt Face spare ${Math.round(Math.max(0,S.spare.vf-S.vfLoad))} MW`;
    cls=!closed&&S.lf[p][i]?'warn':S.vfLoad>S.spare.vf?'alarm':'';}
  else if(t==='lf'){const[p,i]=lfP(id),mwv=S.c?Math.round(S.c.demand*S.share[p]*LF[p][i]):0;closed=S.lf[p][i];
    st=!closed&&S.nop[p][i]?`fed from Volt Face (${mwv} MW)`:!closed?`${mwv} MW of customers off`:S.sup[p]==='off'?'substation off supply':`${mwv} MW of demand`;cls=closed?'':'warn';
    const F=lvFaultTxt(p,i);if(F){st=F+' · '+st;cls='alarm';}const P=prioOf(p,i);if(P)st+=` · ${P.name} (${P.sec?'second':'first'} half)${secFeed(p,i,P.sec)===null?' off':''}`;}
  else if(t==='mid'){const[p,i]=lfP(id);closed=midOn(p,i);const F=lvFaultTxt(p,i);
    const P=prioOf(p,i);st=F||`splits ${LFN[p][i]} in two · ${Math.round(lfMW(p,i)*SECF[1])} MW beyond it`;if(P)st+=` · ${P.name} on the ${P.sec?'far':'near'} side`;cls=F?'alarm':closed?'':'warn';}
  else if(t==='pt'){const T=S.pt[id],f=T.fault,mwv=Math.round(LF[id].reduce((a,v,i)=>a+srcMW(id,i,id),0));closed=T.closed;
    st=f&&!f.ready?(f.flood?`flooded · testing until ${fmtT(f.until)}`:`fault until ${fmtT(f.until)}`):f?(f.flood?'dried and tested: ready to close':'repaired: ready to close'):closed?(subOn(id)?`feeding ${mwv} MW of 11 kV feeders`:'33 kV bar off supply'):'11 kV feeders off their own substation';
    const F=S.flood&&S.flood.p===id&&S.flood.warned&&!S.flood.arrived?` · flood due ${fmtT(Math.round(S.flood.at/5)*5)}`:'';st+=F;cls=f&&!f.ready?'alarm':f||F&&floodLive(id)?'warn':closed?'':'warn';}
  else if(t==='mg'){const[p,i]=lfP(id),u=mgAt(id);closed=!!(u&&u.conn);const ld=srcMW(p,i,mgSrc(id));
    st=closed?`${MG_SZ[u.sz].toLowerCase()} · supplying ${ld.toFixed(1)}/${u.cap} MW`:u&&u.pend?`${MG_SZ[u.sz].toLowerCase()} ${u.cap} MW · on its way`:u?`${MG_SZ[u.sz].toLowerCase()} ${u.cap} MW · parked here, disconnected`:'no generator here';cls=closed&&ld>u.cap*AL_ON?'warn':'';}
  else{closed=S.bs[id].closed;st=closed?`${Math.round(Math.abs(S.bsf[id]||0))} MW across`:'busbar running split';cls=closed?'':'warn';}
  const act=closed?'open':'close',title=t==='tx'?`T${+id+1} breaker`:ucfirst(devName(k))+(t==='bc'?' at Blackout Canyon':t==='lf'||t==='nop'||t==='mid'?' · '+PR[id.slice(0,2)].name:'');
  return `<div class="qp-h"><b>${esc(title)}</b><button type="button" class="qp-x" id="qpClose" aria-label="Close this pop-up">×</button></div>
    <p class="qp-s ${cls}"><span class="qp-st">${closed?'Closed':'Open'}</span> · ${esc(st)}</p>${isManual(k)?qpCrew(k):''}
    <div class="qp-row">${opPair(k,closed)}${isManual(k)&&!crewAt(k)&&!crewFor(k)?`<button type="button" class="btn" data-crew="${k}">Send crew</button>`:''}${LV_ON&&(t==='lf'||t==='mid')?ptwHtml(...lfP(id))+qpGens(id)+findBtn(...lfP(id)):''}<button type="button" class="btn" id="qpMore">Details</button></div>`;}
// Phones: both actions, always Open then Close, so the player picks one rather than tapping the only button offered.
// Both look the same and both can be pressed, as on a real control screen: pressing the one that matches the
// current state just reports that nothing changed.
function opPair(k,closed,ol,cl){ol=ol||'Open';cl=cl||'Close';if(S&&S.plan&&S.plan.draft&&planOk(k))return `<div class="op-pair-row plan">${['open','close'].map(a=>`<button type="button" class="btn op-btn op-pair plan-add" data-plan="${k}|${a}" data-k="pl-${k}-${a}">+ ${esc(a==='close'?cl:ol)}</button>`).join('')}</div><p class="plan-hint">Planning: adds a step to the schedule</p>`;const one=a=>{const lb=a==='close'?cl:ol;return closed===(a==='close')?`<button type="button" class="btn op-btn op-pair" data-noop="${a==='close'?'closed':'open'}" data-k="op-${k}-${a}">${esc(lb)}</button>`
    :opBtn(k,a,lb).replace('class="btn primary op-btn"','class="btn op-btn op-pair"');};
  return `<div class="op-pair-row">${one('open')}${one('close')}</div>`;}
function qpCrew(k){const j=crewFor(k),h=crewAt(k);return `<p class="qp-crew">${j?`Crew ${j.n} ${j.to?'walking there, arrives '+fmtT(j.arr):'on site'}${j.job.act?', will '+j.job.act+' it by '+fmtT(j.job.at):''}.`:h?`Crew ${h.n} is standing by here: operating takes ${CREW_OP} min.`:'Manual switch: a field crew has to walk here first.'}</p>`;}
function renderQP(){const q=$('qp');if(!q)return;const k=S&&!S.ended&&S.qp&&S.sel;
  // phones (not short landscape): a sheet along the bottom of the screen, outside the diagram so nothing clips it
  const bs=PHONE&&!SIDEQ.matches;if(bs&&q.parentElement!==document.body)document.body.appendChild(q);else if(!bs&&q.parentElement===document.body){const ms=$('mscroll');if(ms)ms.appendChild(q);}
  q.classList.toggle('sheetm',bs);
  if(!k||!isSw(k)||!SELBOX[k]){if(!q.hidden){q.hidden=true;lastQP='';}q._sk='';document.documentElement.classList.remove('sheet-on');return;}
  if(!bs)document.documentElement.classList.remove('sheet-on');
  const h=qpHtml(k);if(h!==lastQP){const ae=document.activeElement,fid=ae&&q.contains(ae)?ae.id:'',fk=ae&&q.contains(ae)&&ae.dataset?ae.dataset.k:'';q.innerHTML=h;lastQP=h;const f=fid?$(fid):fk?[...q.querySelectorAll('[data-k]')].find(x=>x.dataset.k===fk):null;if(f)f.focus({preventScroll:true});}
  q.hidden=false;if(bs){q.style.left='';q.style.top='';const dk=document.querySelector('.dock');q.style.bottom=(dk&&getComputedStyle(dk).display!=='none'?dk.getBoundingClientRect().height:0)+'px';document.documentElement.classList.add('sheet-on');if(q._sk!==k){q._sk=k;devIntoView(k);}return;}q.style.bottom='';const svgE=$('mimic');if(SIDEQ.matches&&svgE.classList.contains('subv')){// short landscape, one substation: dock to the side away from the device
    const m=svgE.getScreenCTM&&svgE.getScreenCTM(),bx=SELBOX[k];const right=m&&bx?((bx[0]+bx[2]/2)*m.a+m.e)>innerWidth/2:false;q.classList.add('side');q.classList.toggle('side-l',right);return;}
  q.classList.toggle('side',!!S.qpSide&&SIDEQ.matches);q.classList.toggle('side-l',!!S.qpSide&&!!S.qpLeft&&SIDEQ.matches);
  const ms=$('mscroll'),r=$('mimic').getBoundingClientRect(),mr=ms.getBoundingClientRect();if(!r.width)return;
  // measured at the left edge: near the right edge the box is squeezed narrower, which used to make it hop from side to side
  {const pl=q.style.left;q.style.left='0px';q._w=q.offsetWidth;q._h=q.offsetHeight;q.style.left=pl;}const vb=($('mimic').getAttribute('viewBox')||'0 0 1200 668').split(' ').map(Number),sc=Math.min(r.width/vb[2],r.height/vb[3]),padX=(r.width-vb[2]*sc)/2,padY=(r.height-vb[3]*sc)/2,bx=SELBOX[k],W=q._w,H=q._h,ox=r.left-mr.left+ms.scrollLeft+padX,oy=r.top-mr.top+ms.scrollTop+padY,cw=vb[2]*sc,ch=vb[3]*sc;
  // Keep clear of what the box is about: for anything on an 11 kV feeder, the whole feeder (breaker to buildings),
  // otherwise the device itself. Try beside it first for feeders (they run up and down), below/above for the rest.
  // Feeders: first try to leave the whole substation's feeders in view, then just this feeder.
  const dcy=oy+(bx[1]+bx[3]/2)*sc,dcx=ox+(bx[0]+bx[2]/2)*sc;
  const vl=Math.max(ox,ms.scrollLeft)+4,vr=Math.min(ox+cw,ms.scrollLeft+ms.clientWidth)-4,vt=oy+2,vbm=oy+ch-2,cy=v=>Math.max(vt,Math.min(v,vbm-H)),cx=v=>Math.max(vl,Math.min(v,vr-W));
  const px=K=>({l:ox+K[0]*sc,r:ox+(K[0]+K[2])*sc,t:oy+K[1]*sc,b:oy+(K[1]+K[3])*sc});
  const side=(K,leftFirst)=>{const P=px(K),a=[P.r+8,cy(dcy-H/2)],b=[P.l-8-W,cy(dcy-H/2)];return leftFirst?[b,a]:[a,b];},ud=K=>{const P=px(K);return[[cx(dcx-W/2),P.b+6],[cx(dcx-W/2),P.t-6-H]];};
  const fits=([l,t])=>l>=vl-.5&&l+W<=vr+.5&&t>=vt-.5&&t+H<=vbm+.5;
  const F=qpClear(k),G=F&&qpClear(k,true),fi=F?+k.split(':')[1].slice(2):1;
  const cands=F?[...side(G,fi===0),...side(F,fi===0),...ud(F)]:[...ud(bx),...side(bx,false)],pick=cands.find(fits);
  const keep=q._at&&q._at.k===k&&fits([q._at.l,q._at.t])&&cands.some(c=>Math.abs(c[0]-q._at.l)<2&&Math.abs(c[1]-q._at.t)<2)?[q._at.l,q._at.t]:null;
  let l,tp;if(keep)[l,tp]=keep;else if(pick)[l,tp]=pick;else{l=cx(dcx-W/2);tp=oy+(bx[1]+bx[3])*sc+6;if(tp+H>oy+ch)tp=oy+bx[1]*sc-H-6;tp=Math.max(oy+2,tp);}
  // never let it hop about: after two moves in a second and a half for the same device, it stays put
  const now=performance.now(),A=q._at;if(A&&A.k===k&&(Math.abs(A.l-l)>2||Math.abs(A.t-tp)>2)){q._mv=(q._mv||[]).filter(x=>now-x<1500);if(q._mv.length>=2){l=A.l;tp=A.t;}else q._mv.push(now);}else if(!A||A.k!==k)q._mv=[];
  q._at={k,l,t:tp};q.style.left=Math.round(l)+'px';q.style.top=Math.round(tp)+'px';}
// The area a switch pop-up should leave visible, in diagram units: the whole 11 kV feeder for its breaker,
// mid-point switch, backfeed or generator
function qpClear(k,all){const[t,id]=k.split(':');if(!['lf','mid','nop','mg'].includes(t))return null;const p=id.slice(0,2),ids=all?(LF[p]||[]).map((v,i)=>p+i):[id];
  // a mobile generator counts by its symbol, not its exhaust puffs: they drift and grow, and measuring them made the box wander
  const gen=f=>{const g=$('mgg_'+f);return g&&!g.hasAttribute('hidden')?[...g.children].filter(c=>!c.classList.contains('mg-ex')):[];};
  const els=ids.flatMap(f=>['lfb_','lfl_','lfm_','midb_','lft_','nopb_','nopl_'].map(x=>$(x+f)).concat(gen(f),gen(f+'n'))).concat(all?[$('ptg_'+p)]:[]).filter(e=>e&&e.getBBox&&!e.hasAttribute('hidden'));if(!els.length)return null;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;try{els.forEach(e=>{const b=e.getBBox();x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.width);y1=Math.max(y1,b.y+b.height);});}catch(e){return null;}
  return[x0-3,y0-3,x1-x0+6,y1-y0+6];}
// Phones during a shift: the header shrinks to one sticky row of numbers; this opens and closes the rest of it
function setBar(open){document.documentElement.classList.toggle('bar-open',open);setAttr($('barMore'),'aria-expanded',String(open));}
// Tapping an alarm on a phone zooms the diagram onto the device, scrolls it into view and opens its controls
/* ---------- Phones: one substation at a time ----------
   Zoomed in on a phone, the diagram shows one part of the network, cropped to fit the screen: Blackout Canyon (the
   grid side, which scrolls sideways) or a single substation with its feeders, generation, ties and links. The chips
   above are tabs, with a dot where something needs attention; swipe left or right to move between them. */
let subZone=ls('zone')||'hw';
// the zones a device belongs to: its substation, Blackout Canyon for the grid side, both ends for interconnectors and links
function zonesOfKey(k){const[t,id]=k.split(':');if(!id)return[];
  if(['prim','bc','in','tie','pt'].includes(t))return PR[id]?[id]:[];
  if(['lf','mid','nop','mg','ptw'].includes(t))return[id.slice(0,2)];
  if(t==='as'){const a=ASB[id];return a&&a.prim?[a.prim]:[];}
  if(t==='it'&&ITS[id])return[ITS[id].a,ITS[id].b];if(t==='lk'&&LINKS[id])return[LINKS[id].a[0],LINKS[id].b[0]];
  if(t==='tx'||t==='bs'||t==='cct')return['bc'];return[];}
const ZONES=()=>['bc',...PIDS];
function zoneBox(z){if(!SELBOX||!S)return null;if(z==='bc')return[150,0,880,PY+40];
  const own=['prim','bc','in','pt','lf','mid','nop','mg','ptw','as'],ks=Object.keys(SELBOX).filter(k=>own.includes(k.split(':')[0])&&zonesOfKey(k).includes(z));if(!ks.length)return null;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;ks.forEach(k=>{const b=SELBOX[k];x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]);x1=Math.max(x1,b[0]+b[2]);y1=Math.max(y1,b[1]+b[3]);});
  x0-=44;x1+=44;y0-=40;y1+=34;return[x0,y0,x1-x0,y1-y0];}
function zoneAt(x,y){let best='bc',bd=1e9;PIDS.forEach(z=>{const b=zoneBox(z);if(!b)return;const cx=b[0]+b[2]/2,cy=b[1]+b[3]/2,d=Math.hypot(x-cx,y-cy)-(x>=b[0]&&x<=b[0]+b[2]&&y>=b[1]&&y<=b[1]+b[3]?1e5:0);if(d<bd){bd=d;best=z;}});
  if(y<BCY+20)best='bc';return best;}
function setZone(z,quiet){if(!ZONES().includes(z))z=PIDS[0];subZone=z;ls('zone',z);zoomed=true;hidePick();applyZoom();
  if(!quiet){const pm=$('pMimic'),bar=document.querySelector('.bar'),top=bar&&getComputedStyle(bar).position==='sticky'?bar.offsetHeight:0;if(pm){const y=pm.getBoundingClientRect().top+window.scrollY-top-6;if(Math.abs(window.scrollY-y)>40)window.scrollTo({top:y,behavior:RMQ.matches?'auto':'smooth'});}}}
// bring a device into view: across the zone if it scrolls sideways, and up the page so the bottom sheet doesn't hide it
function devIntoView(k){requestAnimationFrame(()=>{const svg=$('mimic'),ms=$('mscroll'),b=SELBOX[k];if(!svg||!b)return;const m=svg.getScreenCTM&&svg.getScreenCTM();if(!m||!m.a)return;
  const cx=(b[0]+b[2]/2)*m.a+m.e,cy=(b[1]+b[3]/2)*m.d+m.f,mr=ms.getBoundingClientRect();
  if(ms.scrollWidth>ms.clientWidth+4)ms.scrollLeft=Math.max(0,ms.scrollLeft+cx-(mr.left+ms.clientWidth/2));
  const target=innerHeight*(SIDEQ.matches?.5:.24);if(Math.abs(cy-target)>30)window.scrollBy({top:cy-target,behavior:RMQ.matches?'auto':'smooth'});});}
function jumpTo(k){if(!PHONE||!k||!SELBOX[k]){select(k||'none');return;}
  const zs=zonesOfKey(k);if(zs.length&&!(zoomed&&zs.includes(subZone)))setZone(zs[0],true);else if(!zoomed){zoomed=true;applyZoom();}
  select(k,isSw(k));S.qpSide=true;devIntoView(k);}
function zoomTo(sx,sy){setZone(zoneAt(sx,sy),true);}
// the tabs: which is showing, and a dot where something needs attention (red: a trip, an overload or customers off; amber: high load)
function chipState(){const el=$('zChips');if(!el||!S)return;const lvl={};const up=(z,v)=>{lvl[z]=Math.max(lvl[z]||0,v);};
  Object.values(S.alarms||{}).forEach(a=>{const v=a.ev==='trip'||a.lvl==='over'?2:1;alSubs(a).forEach(z=>up(z==='gsp'?'bc':z,v));});
  PIDS.forEach(p=>{if(S.sup[p]==='off'||(S.lf[p]&&LF[p].some((v,i)=>secFeed(p,i,0)===null||secFeed(p,i,1)===null)))up(p,2);});
  el.querySelectorAll('[data-zone]').forEach(b=>{const z=b.dataset.zone,on=z==='all'?!zoomed:zoomed&&z===subZone;setAttr(b,'aria-pressed',String(on));setAttr(b,'class','zchip'+(lvl[z]===2?' red':lvl[z]===1?' amber':''));});
  const cur=zoomed?subZone:'all';if(el._cur!==cur){el._cur=cur;const ch=el.querySelector(`[data-zone="${cur}"]`);if(ch)el.scrollLeft=Math.max(0,ch.offsetLeft-el.offsetLeft-(el.clientWidth-ch.offsetWidth)/2);}}

// Zoom buttons above the diagram: the whole network, Blackout Canyon, and each substation
function zoneOf(z){if(z==='bc')return[TXX[1],120];const b=[SELBOX['prim:'+z],SELBOX['as:load_'+z]].filter(Boolean);if(!b.length)return null;
  const x0=Math.min(...b.map(v=>v[0])),y0=Math.min(...b.map(v=>v[1])),x1=Math.max(...b.map(v=>v[0]+v[2])),y1=Math.max(...b.map(v=>v[1]+v[3]));return[(x0+x1)/2,(y0+y1)/2];}
function buildChips(){const el=$('zChips');if(!el)return;
  el.innerHTML=`<button type="button" class="zchip" data-zone="all">Whole</button><button type="button" class="zchip" data-zone="bc">Blackout Canyon</button>`+PIDS.map(p=>`<button type="button" class="zchip" data-zone="${p}">${esc(PR[p].name)}</button>`).join('');}
// Phones: a tap that lands near more than one small switch asks which one was meant, rather than guessing
const PICK_R=22;// about half a fingertip, in screen pixels
function hidePick(){const pk=$('pick');if(pk&&!pk.hidden){pk.hidden=true;pk.innerHTML='';}}
function tapPick(e){if(!PHONE||!S||S.ended||!e.detail)return false;const svg=$('mimic');if(!svg||!svg.contains(e.target))return false;
  const m=svg.getScreenCTM();if(!m||!m.a)return false;const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),rad=PICK_R/m.a;
  const live=new Set([...svg.querySelectorAll('.hit[data-sel]:not([hidden])')].map(h=>h.dataset.sel));
  const c=Object.keys(SELBOX).filter(k=>isSw(k)&&live.has(k)).map(k=>{const b=SELBOX[k],dx=Math.max(b[0]-pt.x,0,pt.x-b[0]-b[2]),dy=Math.max(b[1]-pt.y,0,pt.y-b[1]-b[3]);return{k,d:Math.hypot(dx,dy)};})
    .filter(o=>o.d<=rad).sort((a,b)=>a.d-b.d);
  // A fingertip covers several of the small breakers, so go by distance to each switch, not by which rectangle was hit:
  // the nearest wins if it's clearly nearest (by 8 px or more), otherwise ask which one. Bigger areas around them
  // (a substation, a neighbour) never win over a switch within reach.
  if(!c.length){hidePick();return false;}
  if(c.length===1||c[1].d-c[0].d>=8/m.a){hidePick();select(c[0].k,true);return true;}
  if(!zoomed){zoomTo(pt.x,pt.y);return true;}// zoomed out: a tap among small switches zooms in on that spot first
  const pk=$('pick'),ms=$('mscroll'),mr=ms.getBoundingClientRect();S.qp=false;renderQP();
  pk.innerHTML=`<div class="qp-h"><b>Which one?</b><button type="button" class="qp-x" data-pick-x aria-label="Close">×</button></div><div class="tpick-l">`+
    c.slice(0,5).map(o=>`<button type="button" class="btn" data-pick="${o.k}">${esc(ucfirst(devName(o.k)))}</button>`).join('')+'</div>';
  pk.hidden=false;const W=pk.offsetWidth,H=pk.offsetHeight;let l=e.clientX-mr.left+ms.scrollLeft-W/2,tp=e.clientY-mr.top+ms.scrollTop+18;
  if(e.clientY+18+H>Math.min(innerHeight-70,mr.bottom))tp=e.clientY-mr.top+ms.scrollTop-H-18;
  tp=Math.min(tp,ms.scrollTop+ms.clientHeight-H-4);
  l=Math.max(ms.scrollLeft+4,Math.min(l,ms.scrollLeft+ms.clientWidth-W-4));pk.style.left=Math.round(l)+'px';pk.style.top=Math.round(Math.max(ms.scrollTop+4,tp))+'px';
  // ring each candidate so the list and the diagram line up
  c.slice(0,5).forEach(o=>{const el=svg.querySelector(`.hit[data-sel="${o.k}"]`);if(el)anim(el,[{fill:'rgba(255,210,63,.55)'},{fill:'rgba(255,210,63,0)'}],{duration:900});});
  return true;}
function openSheet(){$('pInsp').classList.add('open');if(alSheetOn)alSheet(false);}
// Alarms and calls as one pull-up sheet on a phone: the two panels move into it, and back to the page when it closes
let alSheetOn=false,alHome=null;
function alSheet(on){const sh=$('alSheet'),pa=$('pAlarm'),pc=$('pCalls');if(!sh||!pa||!pc)return;on=!!on&&PHONE;if(on===alSheetOn)return;alSheetOn=on;
  if(on){alHome={par:pa.parentNode,next:pc.nextSibling};closeSheet();if(S){S.qp=false;renderQP();}$('alsBody').append(pa,pc);sh.hidden=false;document.documentElement.classList.add('als-open');}
  else{if(alHome)alHome.par.insertBefore(pa,alHome.next),alHome.par.insertBefore(pc,alHome.next);sh.hidden=true;document.documentElement.classList.remove('als-open');}}
function closeSheet(){$('pInsp').classList.remove('open');}

function adjust(f,id,d){if(!S||S.ended||NOGEN())return;
  if(f==='bnow'){nudge('batt',d>0?1:-1,true);return;}
  const s=SV[id],o=f==='arm'?S.armed:S.manual;o[id]=clamp(o[id]+d,0,capOf(s));
  play('click');lastChart=0;render(true);}
function nudge(id,dir,quiet){if(!S||S.ended||NOGEN())return;const M=S.manual;
  if(id==='solar'||id==='wind')M[id]=clamp(M[id]-5*dir,0,capOf(SV[id]));
  else if(id==='batt'){if(dir>0){if(M.bchg>0)M.bchg=Math.max(0,M.bchg-5);else M.bdis=Math.min(SV.bdis.cap,M.bdis+5);}else{if(M.bdis>0)M.bdis=Math.max(0,M.bdis-5);else M.bchg=Math.min(SV.bchg.cap,M.bchg+5);}}
  else M[id]=clamp(M[id]+5*dir,0,capOf(SV[id]));
  play('click');lastChart=0;if(!quiet&&!PHONE&&S.sel!=='as:'+id){S.sel='as:'+id;lastInsp='';}render(true);}

/* ---------- Security panel ---------- */
function renderSec(){
  const sec=S.sec,n=S.n,dirW=S.net>=0?'import':'export';
  const live=S.tx.filter(t=>!t.out),maxL=live.length?Math.max(...live.map(t=>t.L)):0,t0=live[0];
  let pill='ok',ptxt='N-1 secure',adv='',advL='';
  const fixTxt=NOGEN()?'switching':GAME==='fc'?(dirW==='export'?'turn-down':'turn-up'):`${dirW==='export'?'turn-down':'turn-up'} or switching`;
  if(n===0){pill='alarm';ptxt='No supply';adv='Blackout Canyon has no transformers in service. Only substations fed from a neighbour have supply.';advL='alarm';}
  else if(maxL>1){pill='alarm';ptxt='Emergency';const wi=worstIsl(),need=Math.ceil(Math.abs(wi.inj)-wi.k*R);
    adv=maxL>EMERG?`Above the 120% emergency rating at ${Math.round(maxL*100)}%. Protection trips in ${SHORT_MIN-t0.sh} min. Take ${need} MW off Blackout Canyon now.`
      :`On the emergency rating at ${Math.round(maxL*100)}%: ${EMERG_MIN-t0.em} min left to get under 100%. Take ${need} MW off Blackout Canyon using ${fixTxt}.`;advL='alarm';}
  else if(sec.exposed){pill='alarm';ptxt='Exposed';adv=S.split?`Only one transformer feeds ${secName(sec.secs)}. Losing it takes that section's substations off supply. Close a bus section or move load onto a neighbour.`:'Only one transformer left. Another loss takes every substation fed from Blackout Canyon off supply.';advL='warn';}
  else if(sec.insecure){pill='alarm';ptxt='At risk';const p=Math.round(sec.post*100),more=Math.ceil(sec.short-sec.cover);
    const what=sec.post>SHORT?`would trip the remaining ${sec.n-1===1?'transformer':'transformers'} straight away (${p}%)`
      :sec.post>EMERG?`would push the others to ${p}%, and protection would trip them within ${SHORT_MIN} minutes`
      :`would push the others to ${p}%. You'd have 30 minutes on the emergency rating to fix it`;
    adv=NOGEN()?`A fault now ${what}. Move about ${more} MW onto Ampy Place or Watts This.`:`A fault now ${what}. Arm at least ${more} MW more ${dirW==='export'?'turn-down':'turn-up'}${GAME==='fc'?'':', or move a substation onto a neighbour'}.`;advL='warn';}
  else if(sec.short>.5)adv=`Covered: ${Math.round(sec.cover)} MW armed against a ${Math.ceil(sec.short)} MW shortfall if another transformer trips.`;
  else adv=`${ucfirst(secName(sec.secs||[]))} could lose ${sec.n===3?'any one':'another'} transformer without overloading.`+(S.split?' The busbar is split.':'');
  const off=PIDS.filter(p=>S.sup[p]==='off');
  if(off.length){adv=`${off.map(p=>PR[p].name).join(' and ')} ${off.length>1?'are':'is'} off supply. `+adv;advL='alarm';if(pill==='ok'){pill='alarm';ptxt='Customers off';}}
  const over=Object.keys(S.edL).filter(k=>S.edL[k]>1);
  if(over.length){adv=`The ${devName(over[0])} is overloaded. `+adv;advL='alarm';if(pill==='ok'){pill='alarm';ptxt='Circuit overload';}}
  const p=$('pill');setAttr(p,'class','pill '+pill);txt('pill',ptxt);
  const outs=S.tx.map((t,i)=>t.out?i:-1).filter(i=>i>=0);
  txt('secSub',outs.length?(outs.some(i=>S.tx[i].out.kind!=='planned')?'Post-fault running':'Planned outage running'):'All transformers in');
  txt('fIn',`${n} of 3`);txt('fNet',n?`${mw(Math.abs(S.net))} ${dirW}`:'–');
  txt('fLoad',n?Math.round(maxL*100)+'%':'–');
  txt('fAfter',sec.after==null?(n===1?'Off supply':'–'):`${n-1} left at ${Math.round(sec.after*100)}%`);
  txt('fShort',mw(sec.short));txt('fCover',mw(sec.cover));
  const ad=$('advice');setAttr(ad,'class','advice '+advL);txt('advice',adv);
  const A=S.ahead;let at='';
  if(A){if(A.uncAt!=null)at=`Uncovered N-1 shortfall from ${fmtT(A.uncAt)}, peaking at ${Math.ceil(A.worstUnc)} MW of ${A.uncDir} around ${fmtT(A.worstUncAt)}.`;
    else if(A.worstShort>.5)at=`Shortfall of up to ${Math.ceil(A.worstShort)} MW (${A.worstDir}) around ${fmtT(A.worstAt)}, covered by what you have armed or dispatched.`;
    else at=`No N-1 shortfall forecast ${GAME==='fc'?'with the current generation and flexibility':'with the current switching'}. Faults themselves are never forecast.`;
    if(A.overAt!=null)at=`Overload forecast at ${fmtT(A.overAt)}${NOGEN()?'':' even with armed flex'}. `+at;}
  txt('aheadTxt',at);
  const w=S.risk.filter(r=>r.end>S.t&&r.start<S.t+360);const wt=$('weatherTxt');
  const wh=w.map(r=>`<b>${esc(r.label)}</b> ${r.start<=S.t?'now, until '+fmtT(r.end):fmtT(r.start)+'–'+fmtT(r.end)}: faults ${r.mult}× more likely.`).join(' ');
  if(wt.innerHTML!==wh)wt.innerHTML=wh;wt.hidden=!w.length;
  const ul=$('outs');const html=outs.map(i=>{const o=S.tx[i].out;return`<li><b>T${i+1}</b> · ${o.ready?'ready to close':esc(o.label)+' · until '+fmtT(o.until)}</li>`;}).join('')+
    PIDS.filter(p=>S.fd[p].fault).map(p=>{const f=S.fd[p].fault;return `<li><b>${PR[p].name} feeder</b> · ${f.ready?'repaired':(f.planned?'planned work':'faulted')+' · until '+fmtT(f.until)}</li>`;}).join('')+
    ITIDS.filter(k=>S.it[k].fault).map(k=>{const f=S.it[k].fault;return `<li><b>${esc(ucfirst(devName('it:'+k)))}</b> · ${f.ready?'repaired':'faulted · until '+fmtT(f.until)}</li>`;}).join('')+
    S.events.filter(e=>e.planned&&!e.fired).map(e=>`<li><b>${e.fd?PR[e.fd].name+' feeder':'T'+(e.tx+1)}</b> · planned outage ${fmtT(e.start)}–${fmtT(e.end)}</li>`).join('');
  if(ul.innerHTML!==html)ul.innerHTML=html;
}

/* ---------- Look-ahead ---------- */
function outAt(i,m){const t=S.tx[i];if(t.out)return t.out.ready?true:t.out.until>m;return S.events.some(e=>e.planned&&!e.fired&&e.tx!=null&&e.tx===i&&m>=e.start&&m<e.end);}
const nAt=m=>[0,1,2].filter(i=>!outAt(i,m)).length;
function computeAhead(){
  const pts=[];let A={worstShort:0,worstAt:null,worstDir:'',worstUnc:0,worstUncAt:null,uncAt:null,uncDir:'',overAt:null};const wB=S.wB;
  for(let m=S.t;m<=Math.min(S.t+360,1440);m+=5){
    const c=comps(m,true),av=availability(c,m);if(!NOGEN())av.bdis=S.soc>.3?30:0;
    const del={};SERVICES.forEach(s=>del[s.id]=Math.min(S.manual[s.id],av[s.id]));
    const fc=PIDS.reduce((x,p)=>x+netP(c,p,zeroD())*wB[p],0),net=PIDS.reduce((x,p)=>x+netP(c,p,del)*wB[p],0);
    const dir=net>=0?'import':'export',abs=Math.abs(net),n=nAt(m);
    const arm=SERVICES.filter(s=>s.dir===dir&&wB[s.prim]).reduce((a,s)=>a+wB[s.prim]*Math.max(0,Math.min(S.armed[s.id],av[s.id]-del[s.id])),0);
    const over=Math.max(0,abs-n*R-arm);
    let unc=0,short=0;if(n>=2){short=Math.max(0,abs-(n-1)*R);unc=Math.max(0,short-arm);}
    if(short>A.worstShort){A.worstShort=short;A.worstAt=m;A.worstDir=dir;}
    if(unc>.5&&A.uncAt==null){A.uncAt=m;A.uncDir=dir;}
    if(unc>A.worstUnc){A.worstUnc=unc;A.worstUncAt=m;A.uncDir=dir;}
    if(over>.5&&A.overAt==null)A.overAt=m;
    const hrs=(m-S.t)/60,sc=S.sc,wsum=PIDS.reduce((a,p)=>a+wB[p]*S.share[p],0);
    const band=(2+.03*c.demand*wsum+.6*sc.solar.cloud*c.solar*wB.ml+.35*sc.wind.var*wB.rv)*Math.min(1,Math.pow(hrs/4,.7));
    pts.push({m,fc,n,unc,over,band});
  }
  S.ahead=A;return pts;
}
function drawChart(){
  const W=PHONE?360:640,H=230,L=PHONE?32:40,Rr=12,T=12,B=26,x0=S.t-60,span=420,Y=200;
  const X=m=>L+(m-x0)/span*(W-L-Rr),Yv=v=>T+(Y-v)/(2*Y)*(H-T-B);
  const pts=computeAhead();let s='';
  S.risk.forEach(r=>{const a=Math.max(r.start,x0),b=Math.min(r.end,x0+span);if(b<=a)return;
    s+=`<rect class="riskband" x="${X(a).toFixed(1)}" y="${T}" width="${(X(b)-X(a)).toFixed(1)}" height="${H-T-B}"/><text class="risklbl" x="${(X(a)+4).toFixed(1)}" y="${H-B-20}">${esc(r.label.toUpperCase())}</text>`;});
  pts.forEach(p=>{const w=(X(p.m+5)-X(p.m)+.5).toFixed(1);if(p.over>.5)s+=`<rect class="band-over" x="${X(p.m).toFixed(1)}" y="${T}" width="${w}" height="${H-T-B}"/>`;else if(p.unc>.5)s+=`<rect class="band-insec" x="${X(p.m).toFixed(1)}" y="${T}" width="${w}" height="${H-T-B}"/>`;});
  [-180,-120,-60,0,60,120,180].forEach(v=>{s+=`<line class="${v?'gl':'g0'}" x1="${L}" x2="${W-Rr}" y1="${Yv(v)}" y2="${Yv(v)}"/><text class="ax" x="${L-6}" y="${Yv(v)+3.5}" text-anchor="end">${Math.abs(v)}</text>`;});
  s+=`<text class="zone" x="${L+6}" y="${T+12}">IMPORT ▼</text><text class="zone" x="${L+6}" y="${H-B-6}">EXPORT ▲</text>`;
  const tk=PHONE?120:60;for(let h=Math.ceil(x0/tk)*tk;h<=x0+span;h+=tk){const x=X(h);s+=`<line class="gl" x1="${x}" x2="${x}" y1="${H-B}" y2="${H-B+4}"/><text class="ax" x="${x}" y="${H-8}" text-anchor="middle">${fmtT(h)}</text>`;}
  if(pts.length>1){const up=pts.map(p=>X(p.m).toFixed(1)+' '+Yv(clamp(p.fc+p.band,-Y,Y)).toFixed(1)),dn=pts.slice().reverse().map(p=>X(p.m).toFixed(1)+' '+Yv(clamp(p.fc-p.band,-Y,Y)).toFixed(1));
    s+=`<path class="fcband" d="M${up.join(' L')} L${dn.join(' L')} Z"/>`;}
  const capPts=[...S.hist.map(h=>({m:h.m,n:h.n})),...pts.map(p=>({m:p.m,n:p.n}))];
  const stepPath=f=>{let d='';capPts.forEach((p,i)=>{const x=X(p.m).toFixed(1),y=Yv(f(p.n)).toFixed(1);d+=i?` H${x} V${y}`:`M${x} ${y}`;});return d;};
  s+=`<path class="capN" d="${stepPath(n=>n*R)}"/><path class="capN" d="${stepPath(n=>-n*R)}"/>`;
  s+=`<path class="capN1" d="${stepPath(n=>Math.max(0,n-1)*R)}"/><path class="capN1" d="${stepPath(n=>-Math.max(0,n-1)*R)}"/>`;
  s+=`<path class="fc" d="${pts.map((p,i)=>(i?'L':'M')+X(p.m).toFixed(1)+' '+Yv(clamp(p.fc,-Y,Y)).toFixed(1)).join(' ')}"/>`;
  if(S.hist.length)s+=`<path class="hist" d="${S.hist.map((h,i)=>(i?'L':'M')+X(h.m).toFixed(1)+' '+Yv(clamp(h.net,-Y,Y)).toFixed(1)).join(' ')}"/>`;
  const xn=X(S.t);s+=`<line class="nowl" x1="${xn}" x2="${xn}" y1="${T}" y2="${H-B}"/><text class="ax" x="${xn+4}" y="${xn<L+90?T+26:T+9}" style="fill:var(--ink)">now</text>`;
  if(END>x0&&END<x0+span)s+=`<line class="g0" x1="${X(END)}" x2="${X(END)}" y1="${T}" y2="${H-B}" style="stroke-dasharray:2 3"/><text class="ax" x="${X(END)-4}" y="${T+9}" text-anchor="end">shift ends</text>`;
  const ch=$('chart');ch.setAttribute('viewBox',`0 0 ${W} ${H}`);ch.innerHTML=s;
}

/* ---------- Sky ---------- */
let lastSky='';
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mixC=(a,b,f)=>{const A=hex(a),B=hex(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*f).toString(16).padStart(2,'0')).join('');};
function skyAt(m){const sc=S.sc,r=sc.solar.start,st=sc.solar.end,h=m/60;
  const K=[[r-2,'#0c1238','#1c2152'],[r-.6,'#1d2160','#5a3f80'],[r+.3,'#4a5aa6','#f29a62'],[r+1.8,'#4f93dc','#cfe6ff'],[st-1.8,'#4f93dc','#cfe6ff'],[st-.2,'#4a55a0','#f59a5e'],[st+.8,'#252b6a','#6b4a8e'],[st+2,'#0c1238','#1c2152']];
  let top=K[0][1],bot=K[0][2];
  if(h>=K[K.length-1][0]){top=K[K.length-1][1];bot=K[K.length-1][2];}
  else for(let i=1;i<K.length;i++){if(h<=K[i][0]){const f=clamp((h-K[i-1][0])/(K[i][0]-K[i-1][0]),0,1);top=mixC(K[i-1][1],K[i][1],f);bot=mixC(K[i-1][2],K[i][2],f);break;}}
  const day=h>r&&h<st,cl=sc.sky!=null?sc.sky:sc.noGen?.25:sc.solar.cloud,grey=cl>.3&&day?.45:cl>.15&&day?.2:0;
  if(grey){top=mixC(top,'#7a8190',grey);bot=mixC(bot,'#aeb4bf',grey);}
  return{top,bot,day,f:(h-r)/(st-r),cloud:cl};}
function renderSky(){const k=S.key+'|'+Math.floor(S.t/3);if(k===lastSky)return;lastSky=k;const s=skyAt(S.t);
  let body='';
  if(s.day){const x=8+102*s.f,y=40-30*Math.sin(Math.PI*s.f);body+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="#ffd54a" opacity=".35"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="#ffe27a"/>`;}
  else body+=`<circle cx="96" cy="13" r="6" fill="#ecebff"/><circle cx="99" cy="11" r="5.5" fill="${s.top}"/><circle cx="20" cy="10" r=".9" fill="#fff"/><circle cx="44" cy="18" r=".7" fill="#fff"/><circle cx="66" cy="8" r=".8" fill="#fff"/>`;
  if(s.cloud>.15){const cc=s.cloud>.3?'#c9ced8':'#ffffff',op=s.cloud>.3?.9:.7;body+=`<g fill="${cc}" opacity="${op}"><ellipse cx="34" cy="26" rx="14" ry="6"/><ellipse cx="44" cy="22" rx="9" ry="6"/><ellipse cx="82" cy="32" rx="12" ry="5"/></g>`;
    if(s.cloud>.3)body+=`<path d="M30 33l-2 6M38 33l-2 6M46 33l-2 6" stroke="#dfe7ff" stroke-width="1.2" opacity=".8"/>`;}
  $('sky').innerHTML=`<svg viewBox="0 0 118 46" preserveAspectRatio="none"><defs><linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.top}"/><stop offset="1" stop-color="${s.bot}"/></linearGradient></defs><rect width="118" height="46" fill="url(#skyG)"/>${body}<rect y="42" width="118" height="4" fill="#1b2a1f" opacity=".55"/></svg>`;
  $('dClock').style.background=`linear-gradient(${s.top},${s.bot})`;}

/* ---------- Tips ---------- */
const TIPS=[
  {id:'diagram',el:'pMimic',when:()=>true,text:'Everything is run from this diagram. Select a breaker, tie, interconnector, transformer, substation or generator, and its controls open in the control panel.'},
  {id:'adj',el:'pMimic',when:()=>S.t>=START+3&&!NOGEN(),text:'The ▲ and ▼ buttons beside each generator turn it up or down straight away. Select a generator to arm an automatic response too: it switches in if a transformer overloads.'},
  {id:'firm',el:'kFirmBox',when:()=>S.t>=START+6,text:'Firm capacity is what Blackout Canyon could carry if one more transformer tripped. Keep the flow inside it by moving substations onto Ampy Place or Watts This'+'.'},
  {id:'switch',el:'pMimic',when:()=>S.t>=START+12,text:`Switching order matters. Ampy Place shares our grid supply: close the new route first, then open the old one within ${PAR_MAX} minutes. Watts This is on a different grid supply: open the old route first, then close the new one. Never parallel with Watts This.`},
  {id:'ics',el:'pMimic',when:()=>S.t>=START+20,text:'The dashed links between substations are interconnectors. Close one to feed a substation from its neighbour when its own feeder is out. Each is rated 30 MW, and feeders have ratings too: anything over its rating for '+OV_MIN+' minutes trips. The alarm list warns you at 80%.'},
  {id:'outage',el:'pSec',when:()=>S.events.some(e=>e.planned&&!e.fired&&e.start-S.t<=60),text:()=>{const e=S.events.find(x=>x.planned&&!x.fired);return e&&e.fd?`Field staff will open the ${PR[e.fd].name} breaker within the hour. Move ${PR[e.fd].name}, and anything fed through it, onto another route before then, or those customers lose supply.`:'A planned outage starts within the hour and firm capacity will drop by 60 MW. Set up switching first. When the work is finished, you have to close the transformer breaker yourself.';}},
  {id:'fault',el:'pMimic',when:()=>S.faults>0,text:'Something has tripped. Equipment must be repaired before you close it again, or it trips and counts as an incident. Customers on a faulted feeder can be restored through a tie or an interconnector.'}
];
if(GAME==='fc'){const FT={diagram:'Everything is shown on this diagram. Select a transformer, substation or generator for its details. Breakers and ties are run from the control room game, so here you keep the network in balance with generation and flexibility.',
  firm:'Firm capacity is what Blackout Canyon could carry if one more transformer tripped. Keep the flow inside it by turning generation and flexibility up or down, and arm responses for when a transformer trips.',
  outage:'A planned transformer outage starts within the hour and firm capacity will drop by 60 MW. Arm flexibility or adjust generation before it starts. The transformer comes back by itself when the work is finished.',
  fault:'A transformer has tripped. The others now carry the load and can run on their emergency rating for a while. Bring the flow down with generation and flexibility before they trip too. It comes back by itself once repaired.'};
  for(let i=TIPS.length-1;i>=0;i--){const t=TIPS[i];if(t.id==='switch'||t.id==='ics')TIPS.splice(i,1);else if(FT[t.id])t.text=FT[t.id];}}
if(GAME==='cr')TIPS.push({id:'calls',el:'pCalls',when:()=>!!(S.calls&&S.calls.length),text:'Customers are ringing in. Calls tell you who is off, and some say what the caller saw or heard, which points to the faulted half of the feeder. If callers are off but their feeder breaker still shows closed, the trip hasn\'t been reported yet: poll the RTU at that substation.'});
if(GAME==='cr')TIPS.splice(TIPS.findIndex(t=>t.id==='ics')+1,0,{id:'vf',el:'pMimic',when:()=>S.t>=START+40||S.tx.filter(t=>!t.out).length<3,text:'Short of capacity? The small switches under the 11 kV feeders are backfeeds from Volt Face, a neighbouring network on a different grid supply. Open the feeder breaker first, then close its backfeed, to move those customers off Blackout Canyon.'});
let tipActive=null;
function checkTips(){if(S.tut||!tipsOn||tipActive||!S.running||S.ended||!$('overlay').hidden)return;
  const t=TIPS.find(x=>!S.tipShown[x.id]&&x.when());if(!t)return;S.tipShown[t.id]=true;tipActive=t;
  const list=TIPS.filter(x=>x.id!=='adj'||!NOGEN());
  txt('tipK',`Tip ${list.filter(x=>S.tipShown[x.id]).length} of ${list.length}`);txt('tipP',typeof t.text==='function'?t.text():t.text);$('tip').hidden=false;
  // on a phone the tip waits as a small pill above the bar, without pausing; tap it to read (that pauses)
  if(PHONE){$('tip').classList.add('mini');S.tipPause=false;clearTimeout(tipTimer);tipTimer=setTimeout(()=>{if(tipActive===t&&$('tip').classList.contains('mini'))tipOk();},45000);return;}
  tipOpen(t);}
let tipTimer=null;
function tipOpen(t){$('tip').classList.remove('mini');const el=$(t.el);if(el){el.classList.add('hl');if(t.el!=='kFirmBox'&&el.scrollIntoView)el.scrollIntoView({block:'nearest',behavior:'smooth'});}
  S.tipPause=!S.paused;S.paused=true;acc=0;}
function hideTip(){if(tipActive){const el=$(tipActive.el);if(el)el.classList.remove('hl');}tipActive=null;$('tip').hidden=true;$('tip').classList.remove('mini');clearTimeout(tipTimer);}
function tipOk(){const wasPause=S.tipPause;hideTip();if(TIPS.every(x=>S.tipShown[x.id]))ls('tips','off');if(wasPause&&S.running&&!S.ended&&$('banner').hidden){S.paused=false;acc=0;}}

/* ---------- Render ---------- */
function renderLog(){if(!logDirty)return;logDirty=false;
  $('log').innerHTML=S.log.length?S.log.map(l=>`<li class="${l.lvl}"><time>${fmtT(l.m)}</time><span>${esc(l.text)}</span></li>`).join(''):'<li class="empty">Nothing yet.</li>';}
const spendOf=c=>c.arm+c.use+c.short+c.curt+c.gen;
const SPEND_L={arm:'Availability fees for armed flex',use:'Armed flex switching in',short:'Flex called at short notice',curt:'Curtailing generation',gen:'Compensation for generators off supply'};
function render(force){
  {let n=0;PIDS.forEach(p=>LF[p].forEach((v,i)=>[0,1].forEach(s=>{if(secFeed(p,i,s)===null)n+=custOf(p,i,s);})));
   txt('kOff',nf(n));const b=$('kOffBox');if(b)b.classList.toggle('bad',n>0);}
  {const r=document.documentElement,on=!!(S.running&&!S.ended);if(r.classList.contains('in-shift')!==on){r.classList.toggle('in-shift',on);if(!on)setBar(false);if(on&&PHONE&&SIDEQ.matches)sideStart();}}
  txt('clock',fmtT(S.t));txt('kSpend',gbp(spendOf(S.cost)));txt('kInc',String(S.incidents));$('kInc').classList.toggle('bad',S.incidents>0);
  {const n=S.sec?S.sec.n:S.n,abs=S.sec?S.sec.abs:Math.abs(S.net||0),live=S.tx.filter(t=>!t.out),maxL=live.length?Math.max(...live.map(t=>t.L)):0;let fv,fs,fc,dt;
    if(n>=2){const cap=(n-1)*R,hd=cap-abs;fv=`${Math.round(abs)} / ${cap} MW`;
      if(hd>=0){fs=`${Math.round(hd)} MW headroom`;fc='ok';dt=`Firm +${Math.round(hd)}`;}
      else{const cov=!(S.sec&&S.sec.insecure);fs=`${Math.round(-hd)} MW over · ${cov?'covered by flex':'not covered'}`;fc=cov?'warn':'bad';dt=`Firm −${Math.round(-hd)}`;}}
    else if(n===1){fv=`${Math.round(abs)} / 0 MW`;fs='No firm capacity left';fc='bad';dt='No firm cap';}
    else{fv='–';fs='No transformers in';fc='bad';dt='No supply';}
    if(maxL>1){fc='bad';dt=maxL>EMERG?'Trip imminent':`Emerg ${EMERG_MIN-live[0].em}m`;}
    if(PIDS.some(p=>S.sup[p]==='off')&&fc==='ok'){fc='warn';dt='Cust. off';}
    if(S.split&&fs)fs+=' · split bus';txt('kFirm',fv);txt('kFirmSub',fs);setAttr($('kFirmBox'),'class','kpi kpi-firm'+(fc==='ok'?'':' '+fc)+(tipActive&&tipActive.el==='kFirmBox'?' hl':''));
    setAttr($('dPill'),'class','pill '+(fc==='ok'?'ok':fc==='warn'?'warn':'alarm'));txt('dPill',dt);}
  txt('kIns',S.insecureMin+' min');$('kIns').classList.toggle('bad',S.insecureMin>0);
  seenAs(()=>{renderMimic();renderInsp();renderQP();gfxSubs();});renderComms();renderFlood();renderCalls();renderAlarms();renderLog();renderSky();gfxAll();tidyFindCta();labelHits();if(PHONE)chipState();if(GAME==='cr')renderPlan();
  const now=performance.now();if(force||now-lastChart>350){lastChart=now;drawChart();}
  renderSec();
  const pl=S.ended?'Shift over':!S.running?'Start':S.paused?'Resume':'Pause';txt('playBtn',pl);txt('dPlay',pl);txt('dClock',fmtT(S.t));
  $('resumeBtn').hidden=!(S.paused&&S.running&&!S.ended);
}

/* ---------- Extra visuals: breakers that move, arc flashes on trips, repair and crew rings, lines weighted by load,
   customers off per substation, lightning strikes and the shift intro card. All drawing only: no effect on the game. ---------- */
const GFX={t0:{},arc:[],intro:false},SVGNS='http://www.w3.org/2000/svg';
const gfxCan=()=>!!($('mimic')&&$('mimic').getBBox);
function gfxLayer(id){const m=$('mimic');if(!m)return null;let g=$(id);if(!g){g=document.createElementNS(SVGNS,'g');g.id=id;g.setAttribute('class','gfx');m.appendChild(g);}return g;}
function gfxReset(){GFX.t0={};GFX.arc=[];}
// (breakers already pulse when they change state: see setAttr)
// an arc flash and a puff of smoke where a breaker tripped
function gfxArcs(){if(!GFX.arc.length)return;const q=GFX.arc.splice(0);if(RMQ.matches||!gfxCan())return;const L=gfxLayer('gfxA');if(!L)return;
  q.forEach(k=>{const b=SELBOX[k];if(!b)return;const cx=b[0]+b[2]/2,cy=b[1]+b[3]/2,g=document.createElementNS(SVGNS,'g');
    g.setAttribute('class','arc');g.setAttribute('transform',`translate(${cx.toFixed(1)} ${cy.toFixed(1)})`);
    g.innerHTML='<circle class="arc-glow" r="6"/><circle class="arc-core" r="4"/><circle class="arc-smoke s1" r="5"/><circle class="arc-smoke s2" r="4"/><circle class="arc-smoke s3" r="3.5"/>';
    L.appendChild(g);setTimeout(()=>g.remove(),1700);});}
// repair progress: a ring that fills from when the repair started (or was first seen) to when it is done
function gfxRings(){const L=gfxLayer('gfxR');if(!L)return;const out=[],seen={};
  const ring=(key,cx,cy,until,label,around)=>{if(cx==null||!isFinite(cx))return;seen[key]=1;const t0=GFX.t0[key]!=null?GFX.t0[key]:(GFX.t0[key]=S.t);
    const f=until>t0?clamp((S.t-t0)/(until-t0),0,1):1,r=around?12:9;
    out.push(`<g class="rring${around?' around':''}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><title>${esc(label)}: repair done about ${fmtT(until)}</title><circle class="rr-bg" r="${r}"/><circle class="rr-p" r="${r}" pathLength="100" stroke-dasharray="${(f*100).toFixed(1)} 100" transform="rotate(-90)"/>`+
      (around?'':'<path class="rr-w" d="M-3.6 3.6 L1.2 -1.2 M1.2 -1.2 a2.6 2.6 0 1 1 2.2 -2.2 l-1.6 -.2 l-.6 .6 l.2 1.6 z"/>')+'</g>');};
  const bb=id=>{const e=$(id);if(!e||!e.getBBox||e.closest('[hidden]'))return null;try{const b=e.getBBox();return b.width||b.height?b:null;}catch(x){return null;}};
  if(LV_ON)PIDS.forEach(p=>LF[p].forEach((v,i)=>{const F=S.lff[p][i];if(!F||!F.found||F.until==null)return;const b=bb(`lfx${F.sec}_${p}${i}`);if(b)ring('lv'+p+i,b.x+b.width/2,b.y+b.height/2,F.until,`${LFN[p][i]} 11 kV fault`,true);}));
  PIDS.forEach(p=>{const f=S.fd[p]&&S.fd[p].fault;if(f&&!f.ready){const e=$('fdl_'+p);if(e)ring('fd'+p,+e.getAttribute('x1')-18,(+e.getAttribute('y1')+ +e.getAttribute('y2'))/2,f.until,`${PR[p].name} 33 kV feeder`);}
    const T=S.pt&&S.pt[p];if(T&&T.fault&&!T.fault.ready){const b=SELBOX['pt:'+p];if(b)ring('pt'+p,b[0]-12,b[1]+b[3]/2,T.fault.until,`${PR[p].name} transformer`);}});
  S.tx.forEach((t,i)=>{if(!t.out||t.out.ready||t.out.kind==='open')return;ring('tx'+i,TXX[i]-34,112,t.out.until,`T${i+1}`);});
  ITIDS.forEach(k=>{const f=S.it[k]&&S.it[k].fault;if(f&&!f.ready){const b=SELBOX['it:'+k];if(b)ring('it'+k,b[0]+b[2]+12,b[1]+b[3]/2,f.until,devName('it:'+k));}});
  if(S.bb&&!S.bb.ready)ring('bb',SECS[S.bb.sec].x1+14,BCY-16,S.bb.until,'Busbar');
  Object.keys(GFX.t0).forEach(k=>{if(!seen[k])delete GFX.t0[k];});
  const h=out.join('');if(L._h!==h){L._h=h;L.innerHTML=h;}}
// how many customers are off at each substation, as a bubble beside its name
function gfxSubs(){if(!LV_ON||!gfxCan())return;const L=gfxLayer('gfxS');if(!L)return;const out=[];
  PIDS.forEach(p=>{let n=0;LF[p].forEach((v,i)=>[0,1].forEach(s2=>{if(secFeed(p,i,s2)===null)n+=custOf(p,i,s2);}));if(!n)return;
    const e=$('snm_'+p);if(!e)return;let b;try{b=e.getBBox();}catch(x){return;}if(!b.width)return;
    const t=nf(n)+' off',w=t.length*6.4+12,x=b.x+b.width+8,y=b.y+b.height/2;
    out.push(`<g class="cust-b"><title>${nf(n)} customers off supply at ${esc(PR[p].name)}</title><rect x="${x.toFixed(1)}" y="${(y-8).toFixed(1)}" width="${w.toFixed(1)}" height="16" rx="8"/><text x="${(x+w/2).toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle">${t}</text></g>`);});
  const h=out.join('');if(L._h!==h){L._h=h;L.innerHTML=h;}}
// lines carry their load: thicker as they load up, shimmering near their rating
function gfxLines(){const set=(el,L,closed)=>{if(!el)return;const w=closed?(2.4+3.2*clamp(L,0,1.25)).toFixed(2):'';if(el.style.strokeWidth!==(w?w+'px':''))el.style.strokeWidth=w?w+'px':'';el.classList.toggle('shim',!!closed&&L>=.9);};
  PIDS.forEach(p=>{if(PR[p].fd)set($('fdl_'+p),S.edL['bc:'+p]||0,fdOn(p));if(PR[p].nb)set($('tl_'+p),S.edL['tie:'+p]||0,S.tie[p]&&S.tie[p].closed);});
  ITIDS.forEach(k=>set($('itl_'+k),S.edL['it:'+k]||0,S.it[k]&&S.it[k].closed&&!S.it[k].fault));
  LKIDS.forEach(k=>set($('lkl_'+k),((S.lkLoad||{})[k]||0)/LINKS[k].r,!!S.lk[k]));}
// battery charging or discharging, CHP smoke that follows its output
function gfxGen(){const bl=$('battLvl');if(bl&&S.act){const b=(S.act.bdis||0)-(S.act.bchg||0);bl.classList.toggle('chg',b<-.5);bl.classList.toggle('dis',b>.5);}
  const ch=$('gi_chp');if(ch&&S.act)ch.style.setProperty('--chp',clamp((S.act.chp||0)/25,0,1).toFixed(2));}
/* ---------- Scene graphics: night falling on the diagram, and each scenario's own story drawn on it ---------- */
// how dark it is (0 day … 1 night), from the scenario's sunrise and sunset
function nightAt(m){const sc=S.sc,r=sc.solar.start,st=sc.solar.end,h=m/60;return clamp(Math.max((h-(st+.1))/1.3,(r+.2-h)/1.3),0,1);}
function gfxNight(){const n=nightAt(S.t),w=$('wx');if(!w)return;const v=(Math.round(n*20)/20).toFixed(2),M=$('mimic');
  if(w.style.getPropertyValue('--night')!==v)w.style.setProperty('--night',v);if(M)M.classList.toggle('night',n>.45);}
// building positions, kept when the diagram is drawn, for pictures that sit by a feeder's far end
const BLDXY={};
// the substation's outline (as the comms hatch uses)
function subBox(p){const a=ASSETS.find(x=>x.id==='load_'+p);if(!a)return null;const t=pY(p)+6,b=pY(p)+TXD+48+LVD+86;return{x:a.x-54,y:t,w:108,h:b-t};}
const FLAME=(x,y,s)=>`<g class="sc-fire" transform="translate(${x} ${y}) scale(${s})"><path class="fl1" d="M0 0c-9 0-13-7-11-14 1-5 5-7 5-13 4 3 5 7 4 10 3-2 4-6 3-10 7 5 11 12 10 18-1 6-5 9-11 9z"/><path class="fl2" d="M0-2c-5 0-7-4-6-8 1-3 3-4 3-8 3 2 4 5 3 8 2-1 3-3 3-6 3 3 5 7 4 10-1 3-3 4-7 4z"/></g>`;
const SMOKE=(x,y)=>`<g class="sc-smoke" transform="translate(${x} ${y})"><circle class="sm1" r="7"/><circle class="sm2" r="9"/><circle class="sm3" r="6"/></g>`;
const CONE=(x,y)=>`<g class="sc-cone" transform="translate(${x} ${y})"><path d="M-4 0 -1.6-10h3.2L4 0z"/><path class="cs" d="M-2.9-4.6h5.8"/><rect x="-5.5" y="-.6" width="11" height="1.8" rx=".6"/></g>`;
const DIGGER=(x,y,f)=>`<g class="sc-dig" transform="translate(${x} ${y}) scale(${f||1} 1)"><rect x="-12" y="-11" width="16" height="8" rx="1.5"/><rect class="cab" x="-4" y="-17" width="8" height="7" rx="1"/><path class="arm" d="M4-14 14-22 22-12"/><path class="bkt" d="M22-12l3 4h-6z"/><rect class="trk" x="-13" y="-3.5" width="18" height="4" rx="2"/></g>`;
// fire engine, facing left: red body, white stripe, ladder on the roof, blue lights; drawn round its wheels' base at (0,0)
const ENGINE=()=>`<ellipse class="gsh" cx="1" cy="3.6" rx="19" ry="2.2"/><g class="fe-in"><path class="fe-b" d="M-17 1.5V-7.5Q-17-10-14.5-10H-9.5L-7-12.5H17V1.5Z"/><path class="fe-cab" d="M-17-7.5Q-17-10-14.5-10H-9.5V-3H-17Z"/><path class="fe-w" d="M-15.8-8.8H-10.8V-5H-15.8Z"/><path class="fe-st" d="M-17-1.6H17"/><g class="fe-lad"><path d="M-7-14.5H18M-7-16.8H18"/><path d="M-4-16.8V-14.5M0-16.8V-14.5M4-16.8V-14.5M8-16.8V-14.5M12-16.8V-14.5M16-16.8V-14.5"/></g><rect class="fe-lt fe-lt1" x="-15.5" y="-12.2" width="3.4" height="2" rx=".8"/><rect class="fe-lt fe-lt2" x="-11.6" y="-12.2" width="3.4" height="2" rx=".8"/><rect class="fe-reel" x="6" y="-8.5" width="7" height="6" rx="3"/><circle class="fe-wh" cx="-10" cy="1.8" r="3"/><circle class="fe-wh" cx="10" cy="1.8" r="3"/></g>`;
function sceneSvg(){const sc=S.sc;let s='';
  if(sc.fire){const p=sc.fire.p,c=devXY('pt:'+p),B=subBox(p);
    if(B)s+=`<rect id="scCordon" class="sc-cordon" x="${B.x-6}" y="${B.y-6}" width="${B.w+12}" height="${B.h+12}" rx="6" hidden/>`;
    s+=`<circle id="scScorch" class="sc-scorch" cx="${c.x}" cy="${c.y}" r="15" hidden/><g id="scFire" hidden>${FLAME(c.x-5,c.y+6,1.15)}${FLAME(c.x+8,c.y+8,.75)}${SMOKE(c.x,c.y-26)}</g><g id="scSteam" class="sc-steam" hidden>${SMOKE(c.x+2,c.y-16)}${SMOKE(c.x-8,c.y-12)}</g>`;
    if(B){const P1={x:B.x+B.w+28,y:B.y+B.h-34},h0={x:P1.x-17,y:P1.y-2},h1={x:c.x+14,y:c.y+10};
      s+=`<path id="scHose" class="sc-hose" d="M${h0.x} ${h0.y} C${h0.x-20} ${h0.y+10} ${h1.x+30} ${h1.y+24} ${h1.x+6} ${h1.y+4}" hidden/>`+
        `<g id="scWater" class="sc-water" hidden><path d="M${h1.x+6} ${h1.y+4} Q${h1.x} ${h1.y-12} ${c.x-2} ${c.y-6}"/><path class="w2" d="M${h1.x+6} ${h1.y+4} Q${h1.x-2} ${h1.y-6} ${c.x+3} ${c.y-1}"/></g>`+
        `<g id="scEng1" class="sc-engine" hidden data-x="${P1.x}" data-y="${P1.y}">${ENGINE()}</g><g id="scEng2" class="sc-engine" hidden data-x="${P1.x+6}" data-y="${P1.y-30}">${ENGINE()}</g>`;}}
  if(sc.prio)Object.entries(sc.prio).forEach(([k,P])=>{if(P.kind!=='event')return;const b=BLDXY[k];if(!b)return;const x=b.x+92,y=b.y+20;
    // 3/4 view: four stands round a pitch, a floodlight tower at each corner, the crowd as dots, a scoreboard
    const seats=[];for(let r=0;r<2;r++)for(let j=0;j<12;j++){seats.push([-24+j*4.4,-15.5+r*2.6]);seats.push([-24+j*4.4,7.4+r*2.4]);}
    for(let r=0;r<2;r++)for(let j=0;j<5;j++){seats.push([-30.5+r*2.4,-10+j*4.2]);seats.push([28.5+r*2.4,-10+j*4.2]);}
    const tow=[[-30,-18],[30,-18],[-34,11],[34,11]];
    s+=`<path class="sc-stad-l" d="M${b.x+9} ${b.y+9} H${x-36}"/><g id="scStad" class="sc-stad" transform="translate(${x} ${y}) scale(1.2)"><title>${esc(P.name)}</title>
      <ellipse class="gsh" cx="0" cy="15" rx="38" ry="4"/>
      <g class="beam">${tow.map(([tx,ty])=>`<path d="M${tx} ${ty-26} L${tx*.25-4} ${ty*.2+1} L${tx*.25+4} ${ty*.2+4}z"/>`).join('')}</g>
      <path class="st-bowl" d="M-34 -14 Q-34-20-28-20H28Q34-20 34-14V9Q34 14 28 14H-28Q-34 14-34 9Z"/>
      <path class="st-pitch" d="M-22-9H22V6H-22Z"/><path class="st-line" d="M0-9V6M-22-4.5H-18.5V1.5H-22M22-4.5H18.5V1.5H22"/><circle class="st-line" cx="0" cy="-1.5" r="3"/>
      <g class="crowd">${seats.map(([sx,sy],n)=>`<circle class="c${n%3}" data-i="${(n*37)%seats.length}" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="1.05"/>`).join('')}</g>
      <g class="flashes">${[[-14,-14],[9,-15],[-20,9],[17,8],[3,9]].map(([fx,fy],n)=>`<circle style="animation-delay:${n*.17}s" cx="${fx}" cy="${fy}" r="1.3"/>`).join('')}</g>
      ${tow.map(([tx,ty])=>`<path class="mast" d="M${tx} ${ty}V${ty-26}"/><rect class="lamp" x="${tx-3.5}" y="${ty-29}" width="7" height="3.4" rx="1"/>`).join('')}
      <g class="st-sb" transform="translate(0 -30)"><rect x="-16" y="-5" width="32" height="9" rx="1.5"/><text id="scScore" x="0" y="1.6" text-anchor="middle"></text></g></g>`;});
  if(S.roads){const R=S.roads;Object.entries(R).forEach(([k,sec])=>{if(k==='fd')return;const b=BLDXY[k],l=devXY('lf:'+k);if(!b)return;
      const y=sec?b.y+40:l.y+24,x=b.x;s+=`<g class="sc-road">${CONE(x-14,y)}${CONE(x+14,y)}${sec?DIGGER(x+2,y+2):''}</g>`;});
    if(R.fd){const c=devXY('bc:'+R.fd);s+=`<g id="scRoad33" class="sc-road" hidden>${CONE(c.x-12,c.y+70)}${CONE(c.x+12,c.y+70)}${DIGGER(c.x+30,c.y+76)}</g>`;}}
  return s;}
// a fire engine's place: it drives in from the right edge of the diagram, parks, and later drives away
function engAt(e,t,tin,tout){if(!e)return;const X=+e.dataset.x,Y=+e.dataset.y,d=Math.max(2,(1240-X)/CREW_SPEED*1.5),on=t>=tin&&t<tout+d;showIf(e,on);if(!on)return;
  // at the crews' driving speed, in from the right-hand edge and back out the same way
  const x=t<tin+d?1240-(1240-X)*clamp((t-tin)/d,0,1):t>=tout?X+(1240-X)*clamp((t-tout)/d,0,1):X,dir=t>=tout?-1:1;
  setAttr(e,'transform',`translate(${x.toFixed(1)} ${Y}) scale(${dir} 1)`);e.classList.toggle('moving',t<tin+d||t>=tout);}
// the stadium's score: two teams, goals at times fixed for the shift
const STAD_TEAMS=['JPK','VFC'];
function stadScore(t){const KO=1185,HT=1230,H2=1245,FT=1296;if(t<KO)return `KO 19:45`;
  const r=rngFrom((S.seed||1)^0x5eed),goals=[];for(let n=0;n<4;n++)if(r()<.55)goals.push({m:KO+3+Math.floor(r()*(FT-KO-18)),side:r()<.55?0:1});
  const sc=[0,0];goals.forEach(g=>{if(g.m>=HT&&g.m<H2)return;if(t>=g.m)sc[g.side]++;});
  const min=t<HT?Math.floor(t-KO)+1:t<H2?'HT':t<FT?Math.floor(t-KO-15)+1:'FT';return `${STAD_TEAMS[0]} ${sc[0]}-${sc[1]} ${STAD_TEAMS[1]} ${typeof min==='number'?min+"'":min}`;}
function gfxScene(){const L=gfxLayer('gfxScn');if(!L)return;const key=S.key+'|'+S.seed;
  if(L.dataset.k!==key){L.dataset.k=key;L.innerHTML=sceneSvg();}
  const sc=S.sc,t=S.t+(S.running&&!S.paused&&!S.ended?acc:0);
  if(sc.fire){const T=S.pt[sc.fire.p].fault,on=!!(T&&T.fire),c=S.cordon,from=c?c.from:0,until=c?c.until:0,out=sc.fire.out,hose=on&&t>=from-2&&t<until;
    showIf($('scFire'),on&&t<out);showIf($('scSteam'),on&&t>=out&&t<until);showIf($('scScorch'),on);showIf($('scCordon'),!!(c&&t>=from&&t<until));
    showIf($('scHose'),hose);showIf($('scWater'),hose);const w=$('scWater');if(w)w.classList.toggle('damp',t>=out);
    if(c){engAt($('scEng1'),t,from-8,until);engAt($('scEng2'),t,from-5,from+25);}}
  const st=$('scStad');if(st){const k=Object.keys(sc.prio)[0],P=sc.prio[k],[p,i]=[k.slice(0,2),+k.slice(2)],open=S.t>=P.from&&S.t<P.to,fed=secFeed(p,i,P.sec)!==null;
    // floodlights take about 8 minutes to warm up after the supply comes back, and go out at once when it's lost
    if(open&&fed){if(S.stadSince==null)S.stadSince=S.stadOut?S.t:P.from;}else{S.stadSince=null;if(open)S.stadOut=true;}
    const lvl=S.stadSince==null?0:clamp((t-S.stadSince)/8,0,1);st.style.setProperty('--fl',lvl.toFixed(2));
    st.classList.toggle('lit',lvl>0);st.classList.toggle('dark',open&&!fed);
    // the crowd comes in from 18:30 and leaves after the final whistle
    const crowd=clamp((S.t-1110)/70,0,1)*(1-clamp((S.t-1300)/35,0,1)),nC=Math.round(crowd*st.querySelectorAll('.crowd circle').length);
    if(st.dataset.nc!==String(nC)){st.dataset.nc=nC;st.querySelectorAll('.crowd circle').forEach(e=>e.classList.toggle('in',+e.dataset.i<nC));}
    st.classList.toggle('ko',S.t>=1185&&S.t<1189&&fed);txt('scScore',open?stadScore(S.t):'');}
  // a TV pickup (half-time, full time): kettles on in every lit house
  const M=$('mimic');if(M)M.classList.toggle('kettle',!!(sc.pickup&&sc.pickup.some(w=>S.t/60>=w.from&&S.t/60<w.to)));
  const r3=$('scRoad33');if(r3){const f=S.fd[S.roads.fd].fault;showIf(r3,!!(f&&!f.planned&&!f.ready));}}

/* ---------- Pictures on the shift cards: a little scene for each day ---------- */
function sceneArt(k){const v=SCENARIOS[k]||{},sn=sceneOf(k),wx=(v.wxAt&&v.wxAt[v.wxAt.length-1][1])||wxOf(k),eve=(v.start||CFG.start)>=600||/evening|night/i.test(v.title+v.focus);
  const pal=eve?['#1b2459','#5a3f80']:wx==='sun'||wx==='heat'?['#3f8ad8','#cfe6ff']:wx==='snow'?['#7d8fb0','#e8eef7']:wx==='storm'?['#2b3350','#6b7590']:wx==='rain'?['#56607a','#a8b2c4']:['#6b8fbf','#d6e2f0'];
  const id='sa'+k;let fx='',fg='';
  if(wx==='sun'||wx==='heat')fx+=`<circle cx="168" cy="14" r="${wx==='heat'?9:7}" fill="#ffd23f"/>`;
  if(eve)fx+=`<circle cx="166" cy="13" r="6" fill="#f3efd0"/><circle cx="169" cy="11" r="5.4" fill="${pal[0]}"/>`;
  if(wx==='storm'||wx==='rain'||wx==='cloud'||wx==='snow')fx+=`<g fill="${wx==='storm'?'#3a4260':'#eef2f8'}" opacity="${wx==='storm'?.95:.85}"><ellipse cx="44" cy="14" rx="20" ry="7"/><ellipse cx="58" cy="10" rx="13" ry="7"/><ellipse cx="128" cy="17" rx="17" ry="6"/></g>`;
  if(wx==='rain'||wx==='storm')fx+=`<path d="M30 24l-3 8M42 24l-3 8M54 24l-3 8M118 26l-3 8M130 26l-3 8" stroke="#cfe0ff" stroke-width="1.2" opacity=".8"/>`;
  if(wx==='snow')fx+=`<g fill="#fff">${[[20,20],[48,30],[80,14],[110,26],[140,12],[176,30],[64,40],[96,36]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.6"/>`).join('')}</g>`;
  if(wx==='storm')fx+=`<path d="M60 16l-6 11h5l-4 9 10-13h-5l4-7z" fill="#ffd23f"/>`;
  const city=`<path d="M0 56V44h10v-6h8v6h6V36l7-5 7 5v8h8v-9h10v9h6v-4h9v4h7V34h12v10h6v-6h10v6h7v-8h9v8h8V39l6-4 6 4v5h9v-7h10v7h8v12z" fill="#0b1f3a"/>`;
  const win=eve?`<g fill="#ffd23f">${[[13,47],[33,40],[52,46],[87,40],[93,46],[139,44],[150,41],[172,46]].map(([x,y])=>`<rect x="${x}" y="${y}" width="2.4" height="2.4"/>`).join('')}</g>`:'';
  const pylon=`<path d="M150 56 157 20l7 36M153 30h8M151 40h12M157 20v-2" stroke="#0b1f3a" stroke-width="1.6" fill="none"/>`;
  if(sn==='fire')fg=`<g transform="translate(96 34)"><circle cx="0" cy="6" r="7" fill="#3a3f4d"/><circle cx="0" cy="-2" r="7" fill="#4a5060"/></g>${'<g transform="translate(96 30) scale(1.15)"><path d="M0 0c-9 0-13-7-11-14 1-5 5-7 5-13 4 3 5 7 4 10 3-2 4-6 3-10 7 5 11 12 10 18-1 6-5 9-11 9z" fill="#f26a2e"/><path d="M0-2c-5 0-7-4-6-8 1-3 3-4 3-8 3 2 4 5 3 8 2-1 3-3 3-6 3 3 5 7 4 10-1 3-3 4-7 4z" fill="#ffd23f"/></g>'}<g fill="#5d6577" opacity=".7"><circle cx="104" cy="6" r="6"/><circle cx="114" cy="3" r="5"/><circle cx="96" cy="2" r="4"/></g>`;
  else if(sn==='stadium')fg=`<g transform="translate(100 50)"><path d="M-26-28-44 6H-8zM26-28 44 6H8z" fill="#fff7c2" opacity=".35"/><path d="M-30 6V-6c8-5 18-7 30-7s22 2 30 7V6z" fill="#0b1f3a"/><path d="M-24-28V-4M24-28V-4" stroke="#0b1f3a" stroke-width="2"/><rect x="-28" y="-32" width="8" height="4" fill="#fff4b0"/><rect x="20" y="-32" width="8" height="4" fill="#fff4b0"/></g>`;
  else if(sn==='cone')fg=`<g transform="translate(70 52)" fill="#f2700f"><path d="M-5 0-2-13h4L5 0z"/><path d="M19 0 22-13h4L29 0z"/><path d="M-3.6-6.4h7.2M20.4-6.4h7.2" stroke="#fff" stroke-width="2"/></g><g transform="translate(112 52)" fill="#ffc928"><rect x="-14" y="-12" width="20" height="9" rx="2"/><rect x="-5" y="-19" width="9" height="8" rx="1" fill="#0b1f3a"/><path d="M6-15 18-25 28-12" stroke="#ffc928" stroke-width="3" fill="none"/><path d="M28-12l4 5h-8z"/><rect x="-15" y="-4" width="22" height="5" rx="2.5" fill="#0b1f3a"/></g>`;
  else if(sn==='flood')fg=`<path d="M0 50c10-4 18 4 28 0s18-4 28 0 18 4 28 0 18-4 28 0 18 4 28 0 18-4 28 0 18 4 28 0v6H0z" fill="#4f8fd6" opacity=".9"/>`;
  else if(sn==='plug')fg=`<g transform="translate(100 47)"><path d="M-16 0v-6l4-6h20l5 6h4v6z" fill="#ffd23f"/><circle cx="-9" cy="1" r="3" fill="#0b1f3a"/><circle cx="8" cy="1" r="3" fill="#0b1f3a"/><path d="M13-4c6 0 8-6 14-6" stroke="#ffd23f" stroke-width="1.6" fill="none"/></g>`;
  else if(sn==='comms')fg=`<g transform="translate(104 50)" stroke="#0b1f3a" stroke-width="2" fill="none"><path d="M0 0V-26M-6 0h12"/><path d="M-7-31a10 10 0 0 1 14 0M-12-36a17 17 0 0 1 24 0"/><path d="M-14-40 14-8" stroke="#ff5a4f"/></g>`;
  else if(sn==='bus')fg=`<g transform="translate(100 42)"><rect x="-30" y="-4" width="60" height="5" fill="#0b1f3a"/><path d="M-20 1v12M0 1v12M20 1v12" stroke="#0b1f3a" stroke-width="2.4"/><path d="M4-26l-8 13h6l-4 11 11-15h-6l4-9z" fill="#ffd23f"/></g>`;
  return `<svg class="scn-art" viewBox="0 0 200 56" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal[0]}"/><stop offset="1" stop-color="${pal[1]}"/></linearGradient></defs><rect width="200" height="56" fill="url(#${id})"/>${fx}${sn==='fire'||sn==='stadium'||sn==='cone'||sn==='plug'||sn==='comms'||sn==='bus'?'':pylon}${city}${win}${fg}</svg>`;}
// lightning: a flash across the diagram when a lightning strike causes a fault
function strike(){if(S.silent||RMQ.matches)return;const w=$('wx');if(!w)return;w.classList.remove('strike');void w.offsetWidth;w.classList.add('strike');setTimeout(()=>w.classList.remove('strike'),900);}
// the intro card at the start of a shift: date, title, weather and what to watch for
function introCard(){if(GFX.intro||!S||S.key==='tut'||S.silent)return;GFX.intro=true;const sc=S.sc;let c=$('introCard');
  if(!c){c=document.createElement('div');c.id='introCard';c.className='shift-in';c.setAttribute('aria-hidden','true');document.body.appendChild(c);}
  const wx=(S.risk||[]).map(w=>`${w.label} ${fmtT(w.start)}–${fmtT(w.end)}`).join(' · ');
  c.style.setProperty('--sc',sc.color||'var(--accent)');
  c.innerHTML=`<div class="in-card"><span class="in-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[sceneOf(S.key)]||''}</svg></span><p class="in-when">${esc(sc.when)} · ${fmtT(START)}</p><h2>${esc(sc.title)}</h2><p class="in-focus">${esc(sc.focus||'')}</p>${wx?`<p class="in-wx">${esc(wx)}</p>`:''}</div>`;
  c.hidden=false;c.classList.remove('go');void c.offsetWidth;c.classList.add('go');clearTimeout(introCard.t);introCard.t=setTimeout(()=>{c.hidden=true;c.classList.remove('go');},RMQ.matches?1600:3000);}
function gfxAll(){if(!S||!$('mimic'))return;if(S.running&&!S.ended)introCard();gfxArcs();gfxLines();gfxGen();gfxNight();gfxScene();if(gfxCan())gfxRings();}
let lastRender=0;
function frame(now){
  const dt=Math.min(.25,(now-lastFrame)/1000);lastFrame=now;
  if(S&&S.running&&!S.paused&&!S.ended&&!DC_VIEW){acc+=dt*RATE[speed]*(anyOver()?.5:1)*tutRate();while(acc>=1&&!S.paused&&!S.ended){acc-=1;step();}}
  if(S&&now-lastRender>90){lastRender=now;checkTips();render(false);tutTick(now);
    const live=S.tx.filter(t=>!t.out);humTo(S.running&&!S.paused&&!S.ended&&live.length?Math.max(...live.map(t=>t.L)):0);}
  requestAnimationFrame(frame);
}

/* ---------- Tutorial (control room) ---------- */
const TUT=[
  {t:'next',x:'pMimic',h:'Welcome to the control room',b:'It\'s Cold Thursday, 15:30, and the evening peak is building. This is Blackout Canyon: power comes from the Steve Towers grid supply point at the top, through three transformers (T1–T3), onto the 33 kV busbar, and out to four substations: Hertz House, Shocking Place, Ohm No and Joule Street.'},
  {t:'next',x:'kFirmBox',h:'Firm capacity',b:()=>`Each transformer is rated ${R} MW. Firm capacity is what you could still carry if one more transformer tripped: ${2*R} MW with all three in. You're importing about ${Math.round(Math.abs(S.net))} MW now, and the peak at 17:30 will be well over firm capacity.`},
  {t:'next',x:'as:batt',h:'Generation and flexibility',b:'Each substation has demand, and some have generation or flexibility: the Kings Hill battery and demand response at Hertz House, solar at Shocking Place, wind and a gas CHP at Ohm No. The ▲ ▼ buttons beside each one turn it up or down now. Every MW you produce locally is a MW Blackout Canyon doesn\'t have to import.'},
  {t:'act',x:'as:batt',press:'#adj_batt_u',done:()=>S.manual.bdis>=20,h:'Discharge the battery',b:'Press ▲ beside the Kings Hill Battery four times to discharge 20 MW into Hertz House. Batteries are quick but limited: watch its charge.'},
  {t:'act',x:'as:chp',press:'#adj_chp_u',done:()=>S.manual.chp>=15,h:'Run the CHP',b:'Press ▲ beside the Ohm No CHP three times to run 15 MW. Running something now costs 1.5× its normal price, so spend only what you need.'},
  {t:'act',x:'as:dsr',sel:'as:dsr',press:'#pInsp [data-f="arm"][data-id="dsr"][data-d="5"]',done:()=>S.armed.dsr>=10,h:'Arm demand response',b:'Better still, arm flexibility in advance. Tap the Hertz House DSR on the diagram, then press + on Armed in the Control panel twice (10 MW). Armed services cost a small fee per hour, and switch in by themselves the moment a transformer overloads.',
    hint:()=>S.sel==='as:dsr'?'Now press + on Armed in the Control panel.':'Your turn: tap the DSR on the diagram.'},
  {t:'next',x:'depot',h:'Remote and manual switches',b:'Now switching. Squares are remote-controlled breakers: they operate from here in a minute. Circles are manual switches: a field crew has to walk there from this depot first, so they take longer.'},
  {t:'next',x:'bc:js',h:'A fault!',enter(){S.sched.push({k:'fd:js',m:S.t,dur:900,cause:'Ice build-up on the overhead line',done:false});for(let i=0;i<2;i++)step();},b:'Ice has brought down the Joule Street 33 kV feeder. Its breaker at Blackout Canyon and its incomer at Joule Street both tripped, so Joule Street is off supply.'},
  {t:'act',x:'tie:js',k:'tie:js',a:'close',done:()=>S.tie.js.closed,h:'Restore from Watts This',b:'Tap the Joule Street – Watts This tie (the orange circle on the right) and press Close. Watts This is on a different grid supply, but Joule Street is dead, so closing onto it is safe. A crew will walk there first.'},
  {t:'next',x:'prim:js',h:'Customers back on',b:()=>`Joule Street is back, fed from Watts This, and that load is off Blackout Canyon too. It was off for more than 3 minutes, so those customers count as interrupted (CI: ${nf(S.cust.ci)}) and every minute added customer minutes lost (CML). Restore inside 3 minutes and it's only a short interruption.`},
  {t:'next',x:'tx:1',h:'T2 has tripped!',enter(){const t=S.tx[1];if(!t.out){t.out={kind:'fault',until:S.t+120,ready:false,label:'Cable joint failure'};S.faults++;logE(S.t,'Fault on the T2 circuit: cable joint failure. T2 tripped.','alarm');}for(let i=0;i<2;i++)step();},
    b:()=>{const L=Math.round(Math.max(...S.tx.filter(t=>!t.out).map(t=>t.L))*100),fc=Math.round(Math.abs(S.net));return L>100?`T2 has tripped on a cable fault. T1 and T3 now carry everything, ${L}% each, so they're on their emergency rating: 30 minutes to get below 100%. Your armed demand response switched in by itself${S.act.dsr>.5?` (${Math.round(S.act.dsr)} MW)`:''}. Take more load off now.`
      :`T2 has tripped on a cable fault. T1 and T3 now carry everything, but thanks to the battery, the CHP and Joule Street being on Watts This they're only at ${L}%. Had they gone over 100%, your armed demand response would have switched in by itself. Firm capacity is now just ${R} MW against ${fc} MW, and the peak is still climbing, so another trip would hurt. Take load off before it does.`;}},
  {t:'act',x:'tie:hw',k:'tie:hw',a:'close',done:()=>S.tie.hw.closed,h:'Make before break',b:'Move Hertz House onto Ampy Place. Ampy Place shares our grid supply, so you can do it without an interruption. First make: tap the Hertz House – Ampy Place tie (the green circle on the left) and press Close.'},
  {t:'act',x:'bc:hw',k:'bc:hw',a:'open',done:()=>!S.fd.hw.brk,h:'…then break',b:()=>`Blackout Canyon and Ampy Place are now running in parallel. You have ${PAR_MAX} minutes to open one side. Tap the Hertz House breaker at Blackout Canyon and press Open.`},
  {t:'act',x:'lf:ml1',k:'lf:ml1',a:'open',done:()=>!S.lf.ml[1],h:'Volt Face backfeeds',b:'Volt Face is a neighbouring 11 kV network on a different grid supply. It can pick up some 11 kV feeders. First open the Station 11 kV feeder breaker at Shocking Place (the middle small square).'},
  {t:'act',x:'nop:ml1',k:'nop:ml1',a:'close',done:()=>S.nop.ml[1],h:'Close the backfeed',b:'Now tap the pink circle under that feeder, its Volt Face backfeed, and press Close. A crew walks there; the Station customers are off until it closes.'},
  {t:'next',x:'pAlarm',h:'Alarms',b:'Anything over 80% of its rating raises an alarm here, with a countdown if it will trip. Press Acknowledge to quieten them.'},
  {t:'next',x:'pSec',h:'Next-loss check',b:()=>`This tells you whether you'd survive another transformer trip, and what to do if not. You're carrying about ${Math.round(Math.abs(S.net))} MW on two transformers now. Keep it green and you're running a secure network.`},
  {t:'next',x:null,h:'Tutorial complete',b:'You\'ve used the battery, CHP and armed demand response, restored a faulted feeder from a neighbour, made a make-before-break transfer after a transformer trip, and moved a feeder onto Volt Face. That\'s the control room. Ready for your first shift?'}];
const KIOSK=()=>!!(S&&S.tut&&S.tut.kiosk);
// Demo pacing (ms): wait before acting, gap between presses, pause on the result before moving on. Display mode is slower.
const PACE=()=>KIOSK()?{wait:5200,press:1400,op:2600,after:3800}:{wait:2800,press:800,op:1500,after:1800};
const SHOW_AFTER=15000;  // tutorial: offer "Show me" only if the player hasn't managed it by then
const readMs=st=>{const n=(typeof st.b==='function'?st.b():st.b).length;return KIOSK()?Math.max(7500,n*80):Math.max(4500,n*55);};
let tutRepeat=ls('tutRepeat')==='on',wakeLock=null;
function kioskLayout(on){const h=document.documentElement;h.classList.toggle('kiosk',!!on);
  if(on){const b=document.querySelector('header.bar');h.style.setProperty('--kh',(b?b.getBoundingClientRect().height:90)+'px');hideBanner();}else{h.style.removeProperty('--kh');h.classList.remove('k-insp');}
  if(S)render(true);}
addEventListener('resize',()=>{if(document.documentElement.classList.contains('kiosk'))kioskLayout(true);});
async function keepAwake(on){try{if(on&&'wakeLock' in navigator&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null;});}else if(!on&&wakeLock){await wakeLock.release();wakeLock=null;}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&S.tut&&S.tut.kiosk)keepAwake(true);});
function tutStart(auto,kiosk,watch){speed=1;document.querySelectorAll('[data-speed]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.speed==='1'));txt('dSpeed','1×');
  const m0=mode;mode='free';newGame('tut');mode=m0;
  S.silent=true;while(S.t<930)step();S.silent=false;S.log=[];S.full=[];S.marks=[];S.alarms={};S.cust={ci:0,cml:0,si:0,off:{},pri:0,pmin:{}};S.cost={arm:0,use:0,short:0,curt:0,gen:0};S.insecureMin=0;S.overloadMin=0;S.ens=0;S.peakL=0;queued=[];
  logE(S.t,'Tutorial: Cold Thursday, 15:30. The evening peak is building.','info');S.tut={i:-1,auto:!!auto||!!kiosk,kiosk:!!kiosk,watch:!!watch&&!kiosk,shown:0,acted:false,doneAt:0};kioskLayout(!!kiosk);if(kiosk){tutRepeat=true;keepAwake(true);const ck=$('cookie');if(ck)ck.hidden=true;}hideTip();begin();tutGo(0);track('tutorial_start',{auto:!!auto,kiosk:!!kiosk});}
// Demo and display mode: at the end of each loop, a slide each for Fault Lines and Firm Capacity (Gatekeeper's is off for now) ("Also from Watts Up"), then on
let kgTimer=0,kgI=-1,kgThen=null;
function kgShow(then){kgThen=then;kgGo(0);}
function kgGo(i){const el=$('kGames');if(!el){kgEnd();return;}const ss=[...el.querySelectorAll('.kg-s')];if(i>=ss.length){kgEnd();return;}
  kgI=i;el.hidden=false;ss.forEach((x,j)=>{x.hidden=j!==i;});el.classList.remove('kg-go');void el.offsetWidth;el.classList.add('kg-go');
  const ms=KIOSK()?13000:10000;el.style.setProperty('--kg-ms',ms+'ms');clearTimeout(kgTimer);kgTimer=setTimeout(()=>kgGo(i+1),ms);}
function kgEnd(){clearTimeout(kgTimer);const el=$('kGames');if(el){el.hidden=true;el.classList.remove('kg-go');}const t=kgThen;kgThen=null;kgI=-1;if(t)t();}
// Display mode: brand card between demo loops
let introTimer=0;
function kioskIntro(){const el=$('kIntro');el.classList.remove('splash','out');el.hidden=false;el.classList.remove('go');void el.offsetWidth;el.classList.add('go');
  clearTimeout(introTimer);introTimer=setTimeout(endIntro,11000);}
function splash(){let seen=false;try{seen=sessionStorage.getItem(CFG.pre+'splash')==='1';sessionStorage.setItem(CFG.pre+'splash','1');}catch(e){}
  if(seen)return;const el=$('kIntro');el.classList.add('splash');el.hidden=false;el.classList.remove('go');void el.offsetWidth;el.classList.add('go');
  clearTimeout(introTimer);introTimer=setTimeout(endIntro,3400);}
function endIntro(){clearTimeout(introTimer);const el=$('kIntro');if(el.hidden)return;
  if(el.classList.contains('splash')&&el.classList.contains('go')&&!el.classList.contains('out')&&!RMQ.matches){el.classList.add('out');introTimer=setTimeout(endIntro,380);return;}
  el.hidden=true;el.classList.remove('splash','out');if(S&&S.tut&&S.tut.kiosk)tutStart(true,true);}
function tutGo(i){const T=S.tut;if(!T)return;T.i=i;const st=TUT[i];if(!st){tutDone();return;}
  if(st.enter)st.enter();T.shown=performance.now();T.acted=false;T.doneAt=0;T.pressing=false;T.scrolled=false;
  document.documentElement.classList.toggle('k-insp',!!(T.kiosk&&st.sel));
  S.paused=st.t==='next';acc=0;S.sel=null;S.qp=false;lastInsp='';if(PHONE)closeSheet();
  if(st.t==='next'&&i===TUT.length-1)S.paused=true;
  renderCoach(true);render(true);
  if(PHONE){const pm=$('pMimic');if(pm)window.scrollTo({top:pm.getBoundingClientRect().top+window.scrollY-8,behavior:'smooth'});}
  else if(!T.kiosk&&st.x){const e=SELBOX[st.x]?$('coachRing'):$(st.x),r=e&&e.getBoundingClientRect();if(r&&r.height&&(r.bottom<90||r.top>innerHeight-90))e.scrollIntoView({block:'nearest',behavior:'smooth'});}
  if(st.x&&SELBOX[st.x]&&PHONE){const sc=$('mscroll'),svg=$('mimic'),k=svg.getBoundingClientRect().width/1200,b=SELBOX[st.x];sc.scrollLeft=Math.max(0,(b[0]+b[2]/2)*k-sc.clientWidth/2);}}
function tutAct(){const st=TUT[S.tut.i];if(!st||st.t!=='act'||st.done())return;S.tut.acted=true;S.tut.actAt=performance.now();
  if(st.press){S.tut.pressing=true;S.tut.lastGo=0;return;}
  if(isManual(st.k)?!crewFor(st.k):!S.op){const i=S.tut.i;select(st.k,true);
    // show the pop-up for a moment, flash its button, then operate
    setTimeout(()=>{if(!S||!S.tut||S.tut.i!==i)return;flashEl(document.querySelector(`#qp [data-op="${st.k}:${st.a}"]`));
      setTimeout(()=>{if(!S||!S.tut||S.tut.i!==i)return;issueOp(st.k,st.a);S.qp=false;render(true);},380);},PACE().op);}}
function flashEl(e){if(!e)return;e.classList.remove('tut-press');void e.getBoundingClientRect();e.classList.add('tut-press');setTimeout(()=>e.classList.remove('tut-press'),420);}
// One demo press on the real control, so viewers see where it is: select first if the control is in the Control panel
function tutPress(st){if(st.sel&&S.sel!==st.sel){select(st.sel);return;}
  const e=document.querySelector(st.press);if(!e)return;flashEl(e);e.dispatchEvent(new MouseEvent('click',{bubbles:true}));}
// Tutorial clock: slower while someone is reading or doing a step, full speed while a crew walks or a breaker operates
function tutRate(){const T=S.tut;if(!T)return 1;const st=TUT[T.i];const busy=st&&st.t==='act'&&(S.op||crewFor(st.k));return 2*(T.kiosk?.6:1)*(busy?1:.4);}// x2 keeps the tutorial at its pace from before the base speed was halved

function tutTick(now){const T=S&&S.tut;if(!T||S.ended)return;const st=TUT[T.i];if(!st)return;
  if(st.t==='act'&&st.press&&T.pressing&&!st.done()&&now-(T.lastGo||0)>PACE().press){T.lastGo=now;tutPress(st);}
  // Bring the control into view once it's showing in the Control panel
  if(st.t==='act'&&st.sel&&S.sel===st.sel&&!T.scrolled&&!T.kiosk&&!PHONE&&!st.done()){const e=document.querySelector(st.press);if(e){T.scrolled=true;e.scrollIntoView({block:'nearest',behavior:'smooth'});}}
  if(st.t==='act'){if(st.done()){if(!T.doneAt){T.doneAt=now;play('ok');if(!T.auto){S.paused=true;acc=0;}renderCoach(true);}
      else if(T.auto&&now-T.doneAt>PACE().after)tutGo(T.i+1);}
    else if(T.doneAt&&!T.auto){T.doneAt=0;S.paused=false;}  // undone before pressing Next: carry on
    else if(T.auto&&!T.acted&&now-T.shown>PACE().wait)tutAct();
    else if(T.acted&&!st.press&&!S.op&&!crewFor(st.k)&&now-(T.actAt||0)>PACE().op+2500&&!st.done())T.acted=false;}
  else if(T.auto&&T.i<TUT.length-1&&now-T.shown>readMs(st))tutGo(T.i+1);
  // a shared demo link (?watch): plays once, shows the other two games, then the end screen
  else if(T.watch&&T.i===TUT.length-1&&now-T.shown>Math.max(9000,readMs(st))){if(!T.intro){T.intro=true;kgShow(()=>{if(S&&S.tut)tutDone();});}return;}
  else if(T.auto&&T.i===TUT.length-1&&tutRepeat&&now-T.shown>Math.max(9000,readMs(st))){if(!T.intro){T.intro=true;kgShow(T.kiosk?kioskIntro:()=>{if(S&&S.tut&&S.tut.auto)tutStart(true,false);});}return;}
  renderCoach(false);}
let lastCoach='';
let coachStep=-1,coachPos=-1,coachIn=0;
function renderCoach(force){const el=$('coach');if(!el)return;const T=S&&S.tut;
  if(!T||S.ended){if(!el.hidden){el.hidden=true;lastCoach='';}coachStep=-1;coachPos=-1;el.removeAttribute('style');el.classList.remove('coach-up');document.documentElement.classList.remove('k-insp');
    document.querySelectorAll('.coach-hl').forEach(e=>e.classList.remove('coach-hl'));setAttr($('coachRing'),'visibility','hidden');return;}
  const st=TUT[T.i],last=T.i===TUT.length-1,b=typeof st.b==='function'?st.b():st.b,act=st.t==='act',done=act&&st.done(),
    wait=act&&(S.op&&S.op.k===st.k||crewFor(st.k)),j=act&&crewFor(st.k),
    showMe=act&&!T.auto&&!wait&&!done&&performance.now()-T.shown>SHOW_AFTER;
  const stTxt=!act?'':done?(T.auto?'✓ Done':'✓ Done. Press Next when you\'re ready.'):wait?(j?`Crew ${j.n} ${j.to?'walking there, arrives '+fmtT(j.arr):'on site'}…`:'Operating…'):T.auto?'Watch: the demo does this for you.':st.hint?st.hint():'Your turn: do this on the diagram.';
  const h=`<div class="coach-top"><span class="coach-n">${T.kiosk?'Demonstration':T.watch?'Demo':'Tutorial'} · ${T.i+1} of ${TUT.length}</span><button type="button" class="coach-x" data-tut="exit" aria-label="Exit the tutorial">×</button></div>
    <h3>${esc(st.h)}</h3><p>${esc(b)}</p>
    ${act?`<p class="coach-st${done?' ok':''}">${esc(stTxt)}</p>`:''}
    ${T.auto&&last&&tutRepeat&&!T.watch?`<p class="coach-st">Starting again in a few seconds…</p>`:''}
    <div class="coach-row">${T.auto&&!T.watch?`<button type="button" class="btn${tutRepeat?' on':''}" data-tut="repeat" aria-pressed="${tutRepeat}">↻ Repeat: ${tutRepeat?'on':'off'}</button>`:''}${T.kiosk?'':last?`<button type="button" class="btn primary" data-tut="career">Start my career</button><button type="button" class="btn" data-tut="menu">Start screen</button><button type="button" class="btn" data-tut="again">Replay demo</button>`
      :`<button type="button" class="btn" data-tut="mode">${T.auto?'Let me do it':'Auto-play'}</button>${showMe?'<button type="button" class="btn" data-tut="show">Stuck? Show me</button>':''}${st.t==='next'||done?`<button type="button" class="btn primary" data-tut="next">${T.auto?'Next now':'Next'}</button>`:''}`}</div>`;
  if(force||h!==lastCoach){el.innerHTML=h;lastCoach=h;}
  const fresh=el.hidden;el.hidden=false;
  if(coachStep!==T.i){coachStep=T.i;el.classList.remove('step-in');void el.offsetWidth;el.classList.add('step-in');clearTimeout(coachIn);coachIn=setTimeout(()=>el.classList.remove('step-in'),450);}
  document.querySelectorAll('.coach-hl').forEach(e=>e.classList.remove('coach-hl'));
  const r=$('coachRing');if(st.x&&SELBOX[st.x]){const bx=SELBOX[st.x];setAttr(r,'x',String(bx[0]-6));setAttr(r,'y',String(bx[1]-6));setAttr(r,'width',String(bx[2]+12));setAttr(r,'height',String(bx[3]+12));setAttr(r,'visibility','visible');}
  else{setAttr(r,'visibility','hidden');const e=st.x&&$(st.x);if(e)e.classList.add('coach-hl');}
  // Point at the control itself (e.g. + on Armed) while it's still to do
  const ps=st.press||(st.k&&`#qp [data-op="${st.k}:${st.a}"]`);if(act&&ps&&!done&&!wait){const e=document.querySelector(ps);if(e&&!(e instanceof SVGElement))e.classList.add('coach-hl');}
  if(T.kiosk){const p=$('pInsp');if(st.sel&&p)document.documentElement.style.setProperty('--ih',p.offsetHeight+'px');return;}
  placeCoach(el,st,fresh);}
// Keep the coach off whatever the step is about: the highlighted part of the diagram, its pop-up and the Control panel
function coachAvoid(st){const out=[],add=e=>{if(!e)return;const b=e.getBoundingClientRect();if(b.width&&b.height)out.push(b);};
  if(st.x&&st.x!=='pMimic')add(SELBOX[st.x]?$('coachRing'):$(st.x));
  if(st.t==='act'){const q=$('qp');if(q&&!q.hidden)add(q);if(st.press)add(document.querySelector(st.press));if(st.sel&&S.sel===st.sel)add($('pInsp'));}
  return out;}
function placeCoach(el,st,fresh){const W=innerWidth,H=innerHeight,w=el.offsetWidth,h=el.offsetHeight,m=16,av=coachAvoid(st);
  const C=PHONE?[[8,H-70-h],[8,8]]:[[W-m-w,H-m-h],[m,H-m-h],[W-m-w,m],[m,m]];
  const ov=C.map(([x,y])=>av.reduce((a,b)=>a+Math.max(0,Math.min(x+w,b.right)-Math.max(x,b.left))*Math.max(0,Math.min(y+h,b.bottom)-Math.max(y,b.top)),0));
  let k=coachPos<0||coachPos>=C.length?0:coachPos;const best=ov.indexOf(Math.min(...ov));if(ov[k]>0&&ov[best]<ov[k])k=best;
  if(PHONE){el.removeAttribute('style');el.classList.toggle('coach-up',k===1);coachPos=k;return;}
  el.classList.remove('coach-up');
  if(fresh||coachPos<0)el.style.transition='none';
  el.style.left=Math.max(8,Math.round(C[k][0]))+'px';el.style.top=Math.max(8,Math.round(C[k][1]))+'px';el.style.right='auto';el.style.bottom='auto';
  if(el.style.transition==='none'){void el.offsetWidth;el.style.transition='';}coachPos=k;}
function tutDone(){if(!S)return;S.tut=null;S.ended=true;S.running=false;S.paused=true;renderCoach(true);track('tutorial_done',{});
  $('overlay').classList.remove('start-ov');
  $('sheet').innerHTML=`${BAND}<p class="eyebrow">Tutorial</p><h2>You're ready for the control room</h2>
    <ul class="rules"><li>▲ ▼ turn generation and flexibility up or down now; arming it makes it switch in by itself when a transformer overloads.</li><li>Remote breakers (squares) operate in a minute; manual switches (circles) need a field crew.</li><li>Different grid supply (Watts This, Volt Face): open the old route first, then close the new one.</li><li>Same grid supply (Ampy Place): close the new route, then open the old one within ${PAR_MAX} minutes.</li><li>Restore customers inside 3 minutes and it only counts as a short interruption.</li><li>Keep the next-loss check green before things go wrong.</li></ul>
    <div class="kg-more"><p class="eyebrow">Also from Watts Up</p><a class="kg-m kg-fl" href="../fault-lines/" target="_top"><b>Fault Lines</b><span>Find the fault on an 11 kV feeder. A new puzzle every day.</span></a><a class="kg-m kg-gk" href="../wattplan/" target="_top"><b>Watt Plan</b><span>Plan a year of maintenance without leaving the network exposed.</span></a><a class="kg-m kg-fc" href="../generation/" target="_top"><b>Firm Capacity</b><span>Keep Blackout Canyon in the green with batteries and flexibility.</span></a></div>
    <div class="go"><button type="button" class="btn" data-tut="again">Replay the demo</button><span style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-tut="menu">Start screen</button><button type="button" class="btn primary big" data-tut="career">Start my career</button></span></div>`;
  $('overlay').hidden=false;}
function tutClick(a){
  if(a==='kiosk'){tutStart(true,true);return;}
  if(a==='demo'||a==='play'||a==='again'){tutStart(a!=='play');return;}
  if(a==='repeat'){tutRepeat=!tutRepeat;ls('tutRepeat',tutRepeat?'on':'off');renderCoach(true);return;}
  if(!S)return;
  if(a==='next'&&S.tut){tutGo(S.tut.i+1);return;}
  if(a==='show'&&S.tut){tutAct();return;}
  if(a==='mode'&&S.tut){const T=S.tut,st=TUT[T.i];T.auto=!T.auto;T.shown=performance.now();T.acted=false;T.pressing=false;if(st&&st.t==='act'&&st.done()){T.doneAt=performance.now();S.paused=!T.auto;}renderCoach(true);return;}
  if(a==='exit'||a==='menu'){kgThen=null;kgEnd();keepAwake(false);kioskLayout(false);S.tut=null;renderCoach(true);S.running=false;S.paused=true;newGame(chosen);startSheet();return;}
  if(a==='career'){kioskLayout(false);S.tut=null;renderCoach(true);mode='career';ls('mode',mode);const c=career();chosen=CAREER.find(k=>unlockedK(c,k)&&!(c.stars[k]>=1))||CAREER[0];ls('day',chosen);newGame(chosen);startSheet();return;}}

/* ---------- Start sheet ---------- */
const BOLT='M7 0 0 8h4l-2 6 7-9H5l2-5z';
const diffHtml=(d,c)=>`<span class="diff" style="--sc:${c}">${[1,2,3].map(k=>`<svg viewBox="0 0 9 14" aria-hidden="true"><path class="${k<=d?'on':'off'}" d="${BOLT}"/></svg>`).join('')}<em>${['','Easier','Medium','Hardest'][d]}</em></span>`;
const FC_RULES=`
    <li>Blackout Canyon takes power from the Steve Towers 132 kV grid supply point through three 60 MVA transformers, and feeds <b>Hertz House</b>, <b>Shocking Place</b>, <b>Ohm No</b> and <b>Joule Street</b>. Keep each transformer under 100%, in either direction.</li>
    <li><b>Generation and flexibility</b> are your only tools. Shocking Place has a solar farm, Ohm No has a wind farm and a gas CHP, and Hertz House has the Kings Hill battery and demand response. Strong sun or wind pushes power back up through the transformers, and peaks pull hard the other way.</li>
    <li><b>▲ ▼</b> beside a generator turn it up or down now. Select one to <b>arm</b> an automatic response that switches in by itself if a transformer overloads. Arming and using flexibility costs money, and spending costs points.</li>
    <li><b>Firm capacity</b> is what's left if one more transformer trips. After a loss the others can run at up to 120% for 30 minutes, or 120–150% for ${SHORT_MIN} minutes. Above that they trip, so be ready before a fault, not after it.</li>
    <li>Transformer faults and planned work come back by themselves when they're finished. The breakers, ties and interconnectors on the diagram are run from the control room game.</li>
    <li>If every transformer trips, Blackout Canyon is lost and the shift ends.</li>`;
function careerBox(){const c=career(),n=starsOf(c),nr=nextRank(n),got=ACH.filter(a=>c.ach[a.id]);
  return `<div class="career" id="careerBox"><div class="career-top"><div><span class="k">Rank</span><b>${esc(rankOf(n))}</b><span class="s">${n} of ${CAREER.length*3} stars${nr?` · ${nr[0]-n} more for ${esc(nr[1])}`:''}</span></div>
    <div><span class="k">Achievements</span><b>${got.length} of ${ACH.length}</b></div>
    <div class="errs${(c.errs||0)>=CAREER_WARN?' final':''}"><span class="k">Switching errors</span><b>${c.errs||0} of ${CAREER_SACK}</b><span class="s">${(c.errs||0)>=CAREER_WARN?'Final warning: one more and you\'re sacked · <button type="button" class="linkish" data-letter="warn">read the letter</button>':`${CAREER_SACK} in your career and you're sacked`}</span></div></div>
    <div class="ach">${ACH.map(a=>badge(a,!!c.ach[a.id])).join('')}</div>
    <p class="fine">One switching incident is allowed per shift: a second ends it. In your career, a third brings a final written warning, and a fourth gets you sacked and your career starts again from nothing. Finish a shift to unlock the next one. Grade A earns 3 stars, B 2, C or D 1. Career shifts use random faults and count on the free-play scoreboard.</p>${restartBox(c)}${syncBox()}</div>`;}
function restartBox(c){const ks=careerKeys(),un=ks.filter(k=>unlockedK(c,k));if(!starsOf(c))return '';
  const R=runOn(c)?c.run:null,rs=R?Object.values(R.stars).reduce((a,v)=>a+v,0):0;
  return `<div class="restart" id="restartBox"><p class="sync-h">Start your career again</p>
    ${R?`<p class="fine">Restarted from shift ${ks.indexOf(R.from)+1}: next up is shift ${ks.indexOf(R.at)+1}, ${esc(SCENARIOS[R.at].title)}. ${rs} ${rs===1?'star':'stars'} so far this time.</p>`
      :`<p class="fine">Go back through the shifts in order from any point. Your stars, rank and achievements are kept: you can only improve them.</p>`}
    <div class="sync-row"><label>Start from<select id="restartFrom">${un.map(k=>`<option value="${k}"${k===(R?R.at:ks[0])?' selected':''}>Shift ${ks.indexOf(k)+1}: ${esc(SCENARIOS[k].title)}</option>`).join('')}</select></label><button type="button" class="btn primary" id="restartBtn">Start again here</button></div></div>`;}
// Start screen: hero with an animated mini-diagram, three "how it works" cards and one clear main action
const HOW=GAME==='cr'?[['tx','var(--hv)','Keep transformers under firm capacity','If one more transformer trips, the others still have to carry the load.'],
    ['tie','var(--c-wind)','Switch load between substations','Ties, interconnectors and backfeeds move demand to where there is room.'],
    ['load','var(--ok)','Restore customers fast','Find faults, send crews and get people back on inside 3 minutes if you can.']]
  :[['tx','var(--hv)','Keep transformers under firm capacity','If one more transformer trips, the others still have to carry the flow.'],
    ['wind','var(--c-wind)','Turn generation up or down','Strong sun and wind push power back up; evening peaks pull the other way.'],
    ['batt','var(--c-batt)','Arm flexibility before the fault','Book the battery, CHP and demand response to switch in by themselves.']];
const played=()=>ls('played')==='1'||starsOf(career())>0;
const easiestK=()=>Object.keys(SCENARIOS).filter(k=>!SCENARIOS[k].hidden).sort((a,b)=>SCENARIOS[a].diff-SCENARIOS[b].diff)[0];
const careerNext=()=>{const c=career(),ks=CAREER.filter(k=>SCENARIOS[k]);if(runOn(c)&&ks.includes(c.run.at))return c.run.at;return ks.find(k=>unlockedK(c,k)&&!(c.stars[k]>=1))||ks[ks.length-1];};
const dailyK=()=>SCENARIOS[chosen]&&!SCENARIOS[chosen].hidden?chosen:CFG.def;
function heroArt(){const cr=GAME==='cr',X=[80,160,240],F=[60,125,195,260];
  return `<svg class="hero-art" viewBox="0 0 320 210" role="img" aria-label="Animated network: power flowing through three transformers, then a fault trips one circuit${cr?' and a field crew walks out':' while the wind farm turns'}">
  <text class="ha-t" x="40" y="12">132 kV</text><path class="ha-gsp" d="M40 18 H280"/>
  ${X.map((x,i)=>`<g class="ha-cct${i===2?' ha-f':''}"><path class="ha-l" d="M${x} 18 V39 M${x} 74 V110"/><path class="ha-flow" d="M${x} 18 V39 M${x} 74 V110"/><circle class="ha-w1" cx="${x}" cy="50" r="11"/><circle class="ha-w2" cx="${x}" cy="63" r="11"/><text class="ha-t" x="${x+15}" y="48">T${i+1}</text></g>`).join('')}
  <path class="ha-bolt" d="M262 82 l-9 13 h6 l-3 10 l10 -14 h-6 z"/>
  <path class="ha-bus" d="M30 110 H290"/><text class="ha-t" x="30" y="104">33 kV</text>
  ${F.map(x=>`<path class="ha-fd" d="M${x} 110 V146"/><path class="ha-flow" d="M${x} 110 V146"/><path class="ha-sub" d="M${x-16} 146 H${x+16}"/>${[-9,0,9].map(d=>`<path class="ha-ld" d="M${x+d-4} 152 h8 l-4 7 z"/>`).join('')}`).join('')}
  ${cr?`<g class="ha-crew"><g class="ha-bob crew-b">${CREW_FIG}</g></g><path class="ha-path" d="M14 196 H306"/>`
    :`<g class="ha-wt" transform="translate(296 168)"><path class="ha-tower" d="M0 0 V34"/><g class="ha-blades"><path d="M0 0 V-14 M0 0 L12 7 M0 0 L-12 7"/></g></g><g class="ha-sun" transform="translate(24 176)"><circle r="7"/><path d="M0 -12v3M0 9v3M-12 0h3M9 0h3M-8.5 -8.5l2 2M6.5 6.5l2 2M-8.5 8.5l2 -2M6.5 -6.5l2 -2"/></g>`}
</svg>`;}
// Fault Lines, the fault-finding puzzle at /fault-lines/: on both versions of the start screen
const flGo=`<a class="btn sec-go fl-go" href="../fault-lines/" target="_top"><small>New · a five-minute puzzle</small>Fault Lines: find the fault →</a>`;
const gkGo=`<a class="btn sec-go fl-go" href="../wattplan/" target="_top"><small>New · the outage planning game</small>Watt Plan: plan the year →</a>`;  // Gatekeeper's promotion is off for now
// Gatekeeper's network, on the control room start screen; the generation start screen links across to it
const gkBtn=()=>GAME==='cr'?(SCENARIOS.gk?`<button type="button" class="btn sec-go gk-go" data-go="gk"><small>From Gatekeeper · year ${SCENARIOS.gk.gk.year}</small>Run your network →</button>`:'')
  :gkExport()?`<a class="btn sec-go gk-go" href="${modeHref('cr')}#gk" target="_top"><small>From Gatekeeper · control room shift</small>Run your network →</a>`:'';
const loadBtn=()=>syncGet()?'':`<button type="button" class="btn sec-go" data-go="load"><small>Played on another device?</small>Load your career</button>`;
function mainAction(){const cr=GAME==='cr';
  if(!played()){const e=easiestK();
    return `<div class="cta-main">${cr?`<button type="button" class="btn primary big hero-go" data-tut="play"><small>New here? Start with</small>Play the tutorial</button><button type="button" class="btn big hero-go" data-tut="demo"><small>Or sit back and</small>Watch the demo</button>`
      :`<button type="button" class="btn primary big hero-go" data-go="first"><small>New here? Start with the easiest day</small>Play ${esc(SCENARIOS[e].title)}</button>`}</div>
    <div class="cta-sec"><button type="button" class="btn sec-go" data-go="skip"><small>Played before?</small>Choose your own shift ↓</button>${gkBtn()}${loadBtn()}${flGo}${gkGo}</div>
    ${cr?`<p class="cta-alt">For a stand or screen: <button type="button" class="linkish" data-tut="kiosk" title="Runs the demo on its own, over and over, and keeps the screen awake. For a display stand.">display mode</button></p>`:''}`;}
  const c=career(),nk=careerNext(),done=careerDone(c)&&!runOn(c),dk=dailyK(),k0=careerKeys()[0];
  return `<div class="cta-main">${done?`<button type="button" class="btn primary big hero-go" data-restart="${k0}" data-go-now><small>Career complete · start again</small>Shift 1: ${esc(SCENARIOS[k0].title)}</button>`
      :`<button type="button" class="btn primary big hero-go" data-go="career"><small>${runOn(c)?'Continue your restarted career':starsOf(c)?'Continue your career':'Start your career'}</small>Shift ${CAREER.indexOf(nk)+1}: ${esc(SCENARIOS[nk].title)}</button>`}
    <button type="button" class="btn big hero-go" data-go="daily"><small>Today's challenge · ${esc(fmtDate(todayUK()))}<span class="daily-top"></span></small>${esc(SCENARIOS[dk].title)}</button></div>
    ${starsOf(c)?`<p class="cta-alt"><button type="button" class="linkish" data-go="restart">Start your career again from any shift</button></p>`:''}
    <div class="cta-sec"><button type="button" class="btn sec-go" data-go="skip"><small>Something else?</small>Choose your own shift ↓</button>${gkBtn()}${loadBtn()}${cr?`<button type="button" class="btn sec-go" data-tut="play"><small>Need a refresher?</small>Play the tutorial</button>`:''}${flGo}${gkGo}</div>
    ${cr?`<p class="cta-alt">Or <button type="button" class="linkish" data-tut="demo">watch the demo</button> · For a stand or screen: <button type="button" class="linkish" data-tut="kiosk" title="Runs the demo on its own, over and over, and keeps the screen awake. For a display stand.">display mode</button></p>`:''}`;}
function heroGo(g){
  if(g==='load'){mode='career';chosen=careerNext();syncTab='load';syncNote='';ls('mode',mode);ls('day',chosen);newGame(chosen);startSheet();
    const b=$('syncBox');if(b){b.scrollIntoView({behavior:'smooth',block:'center'});const n=$('syName');if(n){if(n.value)$('syPin').focus({preventScroll:true});else n.focus({preventScroll:true});}}return;}
  if(g==='restart'){mode='career';ls('mode',mode);chosen=careerNext();newGame(chosen);startSheet();const b=$('restartBox');if(b){b.scrollIntoView({behavior:'smooth',block:'center'});const f=$('restartFrom');if(f)f.focus({preventScroll:true});}return;}
  if(g==='skip'){const t=$('pick');if(t)t.scrollIntoView({behavior:'smooth',block:'start'});return;}
  if(g==='career'){mode='career';chosen=careerNext();}else if(g==='daily'){mode='daily';chosen=dailyK();}else if(g==='first'){mode='free';chosen=easiestK();}else if(g==='gk'&&SCENARIOS.gk){mode='free';chosen='gk';}else return;
  ls('mode',mode);ls('day',chosen);newGame(chosen);$('startBtn').click();}
function startSheet(){
  const date=todayUK();
  const cc=career(),keys=mode==='career'?CAREER.filter(k=>SCENARIOS[k]):Object.keys(SCENARIOS).filter(k=>!SCENARIOS[k].hidden).concat(mode==='free'&&SCENARIOS.gk?['gk']:[]);
  if(mode==='career'&&!unlockedK(cc,chosen)){chosen=CAREER.find(k=>unlockedK(cc,k)&&!(cc.stars[k]>=1))||CAREER[0];}
  const sc=keys.map(k=>[k,SCENARIOS[k]]).map(([k,v])=>`<button type="button" class="scn${mode==='career'&&!unlockedK(cc,k)?' locked':''}" data-scn="${k}"${mode==='career'&&!unlockedK(cc,k)?' disabled':''} style="--sc:${v.color}" aria-pressed="${k===chosen}">${GAME==='cr'?sceneArt(k):''}<span class="scn-top">${ico(sceneOf(k),v.color)}<span class="f">${mode==='career'?`Shift ${CAREER.indexOf(k)+1} · `:''}${v.focus}</span></span><b>${v.title}${mode==='career'?` <span class="stars">${unlockedK(cc,k)?starStr(cc.stars[k]||0):'🔒'}</span>`:''}</b>${diffHtml(v.diff,v.color)}<span class="d">${v.when}</span><span class="best">${ls('best-'+k)?'Your best: <b>'+nf(+ls('best-'+k))+'</b>':'Not played yet'}</span><p>${v.blurb}</p></button>`).join('');
  // The start screen: the same look as the generation shifts' menu (src/gen): full-screen navy, big headline, numbered how-to
  $('overlay').classList.add('start-ov');
  $('sheet').innerHTML=`<div class="st-top"><div class="st-logo"><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#0B1F3A" stroke="#FFD23F" stroke-width="2"/><circle cx="50" cy="50" r="38" fill="none" stroke="#FFD23F" stroke-width="5"/><path d="M56 20 L32 55 H47 L42 80 L68 45 H53 L60 20 Z" fill="#FFD23F"/></svg><span>Watts <b>Up</b></span></div>
    <a class="st-all" href="../" target="_top"><b>All Watts Up games</b><span>${GAME==='cr'?'Firm Capacity, Fault Lines, Watt Plan':'Losing Control, Fault Lines, Watt Plan'}</span></a>
    </div>
  <div class="st-grid"><div class="st-l">
    <p class="st-eye">Losing Control · ${GAME==='cr'?'Control room':'Generation'}</p>
    <h2 class="st-h">${GAME==='cr'?'Keep the<br><span>lights on</span>':'Keep it in<br>the <span>green</span>'}</h2>
    <p class="st-lede">${GAME==='cr'?"You're on shift in the Blackout Canyon control room. Switch, transfer and restore supply through faults, planned work and peak demand.":"You're the DSO on shift. Keep Blackout Canyon inside firm capacity."}</p>
    ${mainAction()}</div>
    <div class="st-r"><ol class="st-how">${HOW.map(([ic,c,t,d],i)=>`<li><i>${i+1}</i><span><b>${t}</b> ${d}</span></li>`).join('')}</ol>${heroArt()}</div></div>
  <details class="rules-d"><summary>How to play: the full rules</summary>
  <ul class="rules">${GAME==='fc'?FC_RULES:`
    <li>Blackout Canyon takes power from the Steve Towers 132 kV grid supply point through three 60 MVA transformers, and feeds four substations: <b>Hertz House</b>, <b>Shocking Place</b>, <b>Ohm No</b> and <b>Joule Street</b>.${GAME==='cr'?' On the Interconnected shift, <b>Kilowatt Close</b> is fed through Shocking Place, with a backup route from Ohm No.':''} Keep each transformer under 100%, in either direction.</li>
    <li>The 33 kV busbar has two normally closed <b>bus section breakers</b> (BS), between T1 and T2 and between T2 and T3. Opening one splits the busbar, so each section is supplied only by its own transformers. Arrows on the diagram show which way power is flowing.</li>
    <li><b>Firm capacity</b> is what's left if one more transformer trips. After a loss the others can run at up to 120% for 30 minutes, or 120–150% for ${SHORT_MIN} minutes. Above that they trip.</li>
    <li><b>Everything is run from the diagram.</b> Tap a breaker or switch and press Open or Close in the pop-up. Tap anything else for its details. In the generation days, ▲ ▼ beside a generator turn it up or down now, and armed flexibility switches in by itself on overload.</li>
    <li><b>Neighbours:</b> Hertz House and Shocking Place have ties to <b>Ampy Place</b>, which shares our grid supply: close the new route, then open the old one within ${PAR_MAX} minutes. Ohm No and Joule Street have ties to <b>Watts This</b>, on a different grid supply: open the old route first, then close the new one. Get the order wrong and protection trips.</li>
    <li><b>Interconnectors</b> link neighbouring substations so one can feed another. Feeders, ties and interconnectors all have ratings, and neighbours have limited spare capacity. Anything over its limit for ${OV_MIN} minutes trips, and an alarm sounds at 80% so you have warning.</li>
    <li><b>Field crews:</b> breakers at substations are remote-controlled and operate in a minute. Ties, interconnectors and Volt Face backfeeds (drawn as circles ○) are manual: a field crew (three on most shifts, one on Christmas Day) has to walk there from the depot first. Send a crew ahead to stand by where you'll need it.</li>
    <li><b>The 3-minute rule:</b> customers count as interrupted (CI) only if they're off for 3 minutes or more, and every minute after that adds customer minutes lost (CML). Restore within 3 minutes and it's only a short interruption.</li>
    <li><b>11 kV links</b> (Snow day and Storm endurance) join an 11 kV feeder at one substation to a feeder at the next. Open a feeder breaker and close its link to move that feeder onto the neighbouring substation. With both on the same grid supply you can close the link first for a transfer with no interruption. Each link is rated 15 MW.</li>
    <li><b>Volt Face</b> is a neighbouring 11 kV network on a different grid supply. The second and third 11 kV feeders at each substation have a backfeed from it (the small switch under the feeder). Open the feeder breaker first, then close the backfeed, and those customers move onto Volt Face, which takes the load off Blackout Canyon. Volt Face has limited spare capacity too.</li>
    ${PRIO_ON?`<li><b>Priority customers:</b> some 11 kV feeders supply a hospital (<b>H</b>), a care home (<b>C</b>) or Priority Services Register customers (<b>P</b>), marked next to the feeder. While their half of the feeder is off they cost extra points every minute: ${PRK.hosp.pts} for the hospital, ${PRK.care.pts} for a care home and ${PRK.psr.pts} for PSR customers, on top of the usual customer minutes lost. Restore them first, and shed feeders without them.</li>`:''}
    ${GAME==='cr'?`<li><b>Substation transformers:</b> at each substation the 33 kV bar feeds a 33/11 kV transformer through its own automatic 33 kV breaker (the square above the two circles), and the transformer feeds the 11 kV feeders. If the transformer develops a fault, protection trips the breaker and all three 11 kV feeders lose supply, while generation on the 33 kV bar carries on. Open the feeder breakers and restore what you can from the far ends, then close the transformer breaker once the repair is done. Closing it onto the fault trips it again and adds 30 minutes to the repair.</li>`:''}
    <li><b>Demand feeders:</b> each substation supplies three 11 kV feeders, each with its own breaker. Opening one sheds that part of the demand, which can save an overload, but its customers count as off supply until you close it again.</li>
    <li><b>Switching schedules:</b> press <b>Schedule</b> to plan. While it's on, every Open or Close adds a step instead of operating. Reorder or remove steps, then <b>Issue schedule</b>: the steps run one after another while the shift carries on, each waiting for the one before, and manual steps send the next free crew. A step that's already done is skipped. A switching incident, a trip or a locked-off switch stops the schedule at that step.</li>
    <li><b>Permits to work:</b> a found 11 kV fault isn't repaired until it's safe to work on. Isolate the faulted half (the breaker and mid-point for the first half; the mid-point and every far-end supply for the second), then <b>Issue permit to work</b> from the feeder's pop-up. A crew applies earths and the repair starts. The isolation points are locked off while the permit is in force. When the repair is done, <b>Cancel the permit</b> so the crew removes the earths, then restore the section. Not on the Quiet shift.</li>
    <li><b>Auto-reclose:</b> most faults on overhead lines are transient. The breaker trips, recloses a few seconds later and stays in, so customers only get a short interruption. A permanent fault makes it lock out. Underground cables (the first feeder at each substation) don't auto-reclose.</li>
    <li><b>Fault finding:</b> when an 11 kV feeder locks out you don't know which half the fault is in. Each feeder has a manual mid-point switch (the small circle halfway down). Open it, then trial-close the feeder breaker: if it holds, the fault is in the far half and the near half is back on; if it trips, the fault is in the near half. Each close onto a fault costs ${TRIAL_PTS} points. Repairs only start once the fault is found, and line patrol finds it after ${PATROL} minutes if you don't. Or tap <b>Find it yourself</b> to solve it as a Fault Lines puzzle while the shift waits: find it and the repair starts straight away, and a quick find shortens it.</li>
    <li><b>Customer calls:</b> customers ring in when their supply goes off. Some say what they saw or heard, such as a bang from a pole, which tells you which half of the feeder the fault is in. Now and then a substation's RTU is slow to report a trip, so the calls arrive before the alarm and the diagram still shows the breaker closed: poll the RTU from the call to get the trip through.</li>
    <li><b>Mobile generators:</b> the yard at the crew depot has two small (5 MW), one medium (10 MW) and one large (15 MW) trailer generator. Pick the size for the load: a crew drives to collect it, tows it to the far end of a feeder and connects it in ${MG_CONN} minutes, so it can supply a dead half that has no backfeed. Too small and it trips on overload. A found 11 kV fault always takes longer to repair than collecting and connecting a generator. If the fault is found in the second half, the generator connects to the LV at that half's substations instead, so its customers are back while the 11 kV is repaired: repairs take at least ${LV_REP_MIN} minutes, longer than the generator takes. If it's found in the first half, another generator can go on the LV at the first-half substations the same way, while the far half comes back from the far end. Disconnect it before putting the feeder back together. It trips if it's overloaded or if another supply is closed onto it.</li>
    <li><b>Feeders have a breaker at each end:</b> one at Blackout Canyon and an incomer at the substation. A feeder fault trips both, and the feeder only carries power again once both are closed.</li>
    <li>Planned work and faulted equipment must be finished before you close it again. Closing either end of a feeder before then is an incident. Repaired transformers and feeders stay out until you close their breakers. Each operation takes one minute.</li>
    <li>Customers off supply cost points every minute. If every substation is off supply at once, Blackout Canyon is lost and the shift ends.</li>
  `}</ul></details>
  <div class="pick" id="pick"><p class="pick-h">Or choose your own shift</p>
  <h3>Mode</h3><div class="modes">
    <button type="button" class="mode" data-mode="daily" aria-pressed="${mode==='daily'}"><b>Today's challenge · ${esc(fmtDate(date))}<span class="daily-top"></span></b><span>Same weather and fault times for everyone today.</span></button>
    <button type="button" class="mode" data-mode="free" aria-pressed="${mode==='free'}"><b>Free play</b><span>Random faults every game. Good for practice.</span></button>
    <button type="button" class="mode" data-mode="career" aria-pressed="${mode==='career'}"><b>Career</b><span>Work through the shifts in order, earn stars and climb the ranks.</span></button></div>
  ${mode==='career'?careerBox():''}
  <h3>Choose a day</h3><div class="scns">${sc}${mode==='free'?`<button type="button" class="scn" data-random style="--sc:var(--accent)"><span class="f">Free play</span><b>Random shift</b><span class="d">Any day</span><p>Picks one of the shifts above at random.</p></button>`:''}</div>
  <div class="go"><div class="opts"><label class="chk"><input type="checkbox" id="ovPause" ${autoPause?'checked':''}> Pause on faults and overloads</label><label class="chk"><input type="checkbox" id="ovTips" ${tipsOn?'checked':''}> Show tips</label></div>
  <span style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-feedback>Feedback</button><button id="sheetBoardBtn" type="button" class="btn">Scoreboard</button><button id="startBtn" type="button" class="btn primary big">Start shift at ${fmtT(START)}</button></span></div>
  <div class="other-game"><p>${CFG.other.box}</p><a class="btn" href="${modeHref(GAME==='cr'?'fc':'cr')}" target="_top">${CFG.other.cta}</a></div>
  <div class="other-game fl-box"><p><b>New: Fault Lines.</b> An 11 kV feeder has tripped. Use the clues and as few switching operations as you can to find the fault, isolate it and restore everyone else. A new puzzle every day, plus a 30-puzzle career.</p><a class="btn" href="../fault-lines/" target="_top">Play Fault Lines →</a></div>
  <p class="fine"><span id="runTxt">${runText()}</span> Time slows to half speed while anything is overloaded. MW and MVA are treated as equal. No faults in the first 20 minutes, so you can set up.</p></div>`;
  $('overlay').hidden=false;fillDailyTop();
}
// Today's challenge buttons: add the current leader from the scoreboard
let dailyTop={};
async function fillDailyTop(){const day=dailyK(),key=day+'|'+todayUK();
  const put=()=>{const v=dailyTop[key];if(v)document.querySelectorAll('.daily-top').forEach(el=>el.textContent=v);};
  if(key in dailyTop)return put();dailyTop[key]='';
  try{const r=await fetch(SCORE_URL+'?game='+GAME+'&day='+encodeURIComponent(day)+'&mode='+encodeURIComponent(modeKey('daily',todayUK())));const j=await r.json();
    if(!j.ok||!(j.version>=(GAME==='cr'?3:1)))return;const t=j.scores&&j.scores[0];
    dailyTop[key]=t?` · Top ${Number(t.score).toLocaleString('en-GB')} (${t.name})`:' · No scores yet';put();}
  catch(e){delete dailyTop[key];}}

/* ---------- End of shift ---------- */
function computeScore(){
  const spend=spendOf(S.cost),L=S.lost,surv=(L?L.m:END)-START;
  const parts={surv:surv*10,bonus:L?0:5000,risk:-S.insecureMin*20,spend:-Math.round(spend/10),ens:-Math.round(S.ens),inc:-S.incidents*INCIDENT_PTS,trial:-(S.trial||0)*TRIAL_PTS,prio:-Math.round(S.cust.pri||0)};
  return{total:Math.max(0,Object.values(parts).reduce((a,b)=>a+b,0)),parts,surv,spend};
}
function endShift(){
  if(S.tut){tutDone();return;}
  S.ended=true;S.running=false;S.paused=true;hideBanner();hideTip();humTo(0);closeSheet();S.sel=null;lastInsp='';
  const L=S.lost,sc=computeScore();let g='✕',gl='alarm',gd='';
  if(!L){const k=(END-START)/720;
    if(S.sc.easy&&S.insecureMin===0&&S.overloadMin===0&&S.incidents===0&&S.isoMin<=ISO_A*S.faults){g='A';gl='ok';gd=S.faults?'Every fault switched round quickly, so customers were soon back on. Textbook control.':'A clean shift with nothing to restore. Textbook control.';}
    else if(S.insecureMin===0&&S.overloadMin===0&&S.incidents===0&&S.ens+(S.cust.pri||0)<100){g='A';gl='ok';gd='Secure all shift, no incidents and almost no customers off. Textbook control.';}
    else if(S.insecureMin<=20*k&&S.incidents<=Math.round(k)&&S.ens+(S.cust.pri||0)<1500*k){g='B';gl='ok';gd='A solid shift with only brief exposure.';}
    else if(S.insecureMin<=90*k&&S.incidents<=Math.round(2*k)){g='C';gl='warn';gd='Blackout Canyon stayed on, but there were costly moments.';}
    else{g='D';gl='warn';gd='You got through it, but customers and the network took a beating.';}
    play('done');
  }
  S.final={...sc,grade:L?'Lost':g,gl,gd,result:L?'lost':'complete'};
  S.reg=GAME==='cr'&&!S.sacked?regOf():null;S.regLetter=null;
  if(S.reg&&S.mode==='career'&&!L){const c=career();c.reg=c.reg||{};c.reg[S.key]=S.reg;saveCareer(c);const W=regWeek(S.key);if(W&&W.last)S.regLetter={w:W.w,keys:W.keys,reg:c.reg};}
  if(sc.total>(+ls('best-'+S.key)||0))ls('best-'+S.key,String(sc.total));
  // tell Gatekeeper how its network did (same site): shown back there, with the Planned it, ran it badge
  if(S.key==='gk'&&S.sc.gk){try{localStorage.setItem('gk-result',JSON.stringify({v:1,at:Date.now(),exportAt:S.sc.gk.at,year:S.sc.gk.year,grade:L?'Lost':g,score:sc.total,lost:!!L,lostAt:L?L.m:null,
    risk:S.insecureMin,cml:Math.round(S.cust.cml||0),ci:Math.round(S.cust.ci||0),incidents:S.incidents,overload:S.overloadMin||0}));}catch(e){}}
  if(S.sacked)S.careerRes=null;else{const c=career(),before=starsOf(c),done=!L,st=L?0:{A:3,B:2,C:1,D:1}[g]||0,newA=[];const prevUnl=CAREER.filter(k=>unlockedK(c,k));
   const award=(id,ok)=>{if(ok&&!c.ach[id]&&ACH.some(a=>a.id===id)){c.ach[id]=1;newA.push(ACH.find(a=>a.id===id));}};
   award('first',done);award('clean',done&&S.incidents===0);award('solid',done&&S.insecureMin===0);award('quick',done&&S.cust.ci===0&&S.cust.si>0);award('nobody',done&&S.cust.ci===0&&S.cust.si===0);
   award('planned',done&&S.key==='gk');award('mbb',S.parOk>0);award('crews',S.crewJobs>=8);award('vf',S.vfPeak>=20);award('heat',done&&S.key==='heat'&&(g==='A'||g==='B'));award('gsp',done&&S.key==='gsp'&&S.gspTrips===0);award('dry',done&&S.key==='xmas'&&!!S.flood&&S.flood.arrived&&S.flood.live===false);award('endure',done&&S.key==='endure'&&(g==='A'||g==='B'));award('cheap',done&&GAME==='fc'&&sc.spend<2000);
   let up=false;if(S.mode==='career'&&st>(c.stars[S.key]||0)){c.stars[S.key]=st;up=true;}
   let runEnd=false;if(S.mode==='career'&&runOn(c)&&st>=1){c.run.stars[S.key]=Math.max(c.run.stars[S.key]||0,st);c.run.t=Date.now();
     if(S.key===c.run.at){const ks=careerKeys(),j=ks.indexOf(S.key)+1;if(j<ks.length)c.run.at=ks[j];else{runEnd=true;c.run={end:true,t:Date.now()};}}}
   award('textbook',CAREER.every(k=>(c.stars[k]||0)>=3));saveCareer(c);
   S.syncRes=null;if(syncGet()&&!S.silent)syncQuiet().then(r=>{if(!r||!S||!S.ended)return;S.syncRes=r;const e=$('endSync');if(e)e.textContent=endSyncTxt();});
   const after=starsOf(c),newUnl=CAREER.filter(k=>unlockedK(c,k)&&!prevUnl.includes(k));
   S.careerRes={st,up,newA,newUnl,runEnd,rankUp:rankOf(after)!==rankOf(before)?rankOf(after):null,rank:rankOf(after),stars:after,next:CAREER[CAREER.indexOf(S.key)+1]};}S.submitted=null;S.unlocked=true;S.shareMsg='';
  const base={scenario:S.key,mode:S.mode,score:sc.total,incidents:S.incidents,minutes_at_risk:S.insecureMin};
  if(L)track('site_lost',{...base,lost_at:fmtT(L.m)});else track('shift_complete',{...base,grade:g});
  if(DC_HOOK&&DC_HOOK('end'))return;
  showEnd();
}
function drawReplay(){
  const F=S.full;if(F.length<2)return'';
  const W=PHONE?360:640,H=210,L=PHONE?30:38,Rr=10,T=22,B=24,span=END-START;
  let Y=120;F.forEach(p=>{Y=Math.max(Y,Math.abs(p.net)+10,p.n*R);});Y=Math.min(240,Math.ceil(Y/60)*60);
  const X=m=>L+(m-START)/span*(W-L-Rr),Yv=v=>T+(Y-clamp(v,-Y,Y))/(2*Y)*(H-T-B);let s='';
  let run=null;F.forEach((p,i)=>{if(p.ins&&run==null)run=p.m;if(run!=null&&(!p.ins||i===F.length-1)){s+=`<rect class="rp-ins" x="${X(run).toFixed(1)}" y="${T}" width="${Math.max(1,X(p.m)-X(run)).toFixed(1)}" height="${H-T-B}"/>`;run=null;}});
  run=null;F.forEach((p,i)=>{if(p.off&&run==null)run=p.m;if(run!=null&&(!p.off||i===F.length-1)){s+=`<rect class="rp-off" x="${X(run).toFixed(1)}" y="${H-B-4}" width="${Math.max(2,X(p.m)-X(run)).toFixed(1)}" height="4"/>`;run=null;}});
  for(let v=-Y;v<=Y;v+=60)s+=`<line class="${v?'gl':'g0'}" x1="${L}" x2="${W-Rr}" y1="${Yv(v)}" y2="${Yv(v)}"/><text class="ax" x="${L-5}" y="${Yv(v)+3.5}" text-anchor="end">${Math.abs(v)}</text>`;
  const tk=PHONE?360:180;for(let h=START;h<=END;h+=tk)s+=`<text class="ax" x="${X(h)}" y="${H-8}" text-anchor="middle">${fmtT(h)}</text>`;
  const stp=f=>{let d='';F.forEach((p,i)=>{const x=X(p.m).toFixed(1),y=Yv(f(p.n)).toFixed(1);d+=i?` H${x} V${y}`:`M${x} ${y}`;});return d;};
  s+=`<path class="capN" d="${stp(n=>n*R)}"/><path class="capN" d="${stp(n=>-n*R)}"/><path class="capN1" d="${stp(n=>Math.max(0,n-1)*R)}"/><path class="capN1" d="${stp(n=>-Math.max(0,n-1)*R)}"/>`;
  s+=`<path class="rp-net" d="${F.map((p,i)=>(i?'L':'M')+X(p.m).toFixed(1)+' '+Yv(p.net).toFixed(1)).join(' ')}"/>`;
  S.marks.forEach(k=>{const x=X(k.m);
    if(k.type==='fault'||k.type==='trip')s+=`<path class="rp-f" transform="translate(${(x-4).toFixed(1)} 3)" d="${BOLT}"><title>${esc(fmtT(k.m)+' '+k.label)}</title></path>`;
    else if(k.type==='flex')s+=`<rect class="rp-flex" x="${(x-3.5).toFixed(1)}" y="${H-B-12}" width="7" height="7" transform="rotate(45 ${x.toFixed(1)} ${H-B-8.5})"><title>${esc(fmtT(k.m)+' armed flex switched in')}</title></rect>`;
    else if(k.type==='xfer')s+=`<rect class="rp-x" x="${(x-3).toFixed(1)}" y="${T-12}" width="6" height="6"><title>${esc(fmtT(k.m)+' '+k.label)}</title></rect>`;
    else if(k.type==='fail'||k.type==='incident')s+=`<path class="rp-fail" d="M${(x-4.5).toFixed(1)} ${H-B-6} l4.5 -8 l4.5 8z"><title>${esc(fmtT(k.m)+' '+k.label)}</title></path>`;
    else if(k.type==='lost'){const last=F[F.length-1],y=Yv(last.net);s+=`<path class="rp-lost" d="M${x-7} ${y-7}l14 14M${x+7} ${y-7}l-14 14"/>`;}});
  {// label the key moments: losses, incidents and trips first, then the first faults; at most five, staggered so they don't collide
    const pr=k=>({lost:0,incident:1,fail:2,trip:3,fault:4,xfer:5})[k.type],key=S.marks.filter(k=>pr(k)!=null&&k.label&&(k.type!=='xfer'||/restored|back|All/i.test(k.label))).sort((a,b)=>pr(a)-pr(b)||a.m-b.m).slice(0,5).sort((a,b)=>a.m-b.m);
    const rows=[];key.forEach(k=>{const x=X(k.m),txt0=fmtT(k.m)+' '+k.label,w=txt0.length*4.6+6;let r=0;while(rows[r]!=null&&rows[r]>x-w/2-4)r++;rows[r]=x+w/2;const y=T+9+r*11,anc=x>W*.8?'end':x<L+40?'start':'middle';
      s+=`<line class="rp-kl" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y+2}" y2="${H-B}"/><text class="rp-k" x="${x.toFixed(1)}" y="${y}" text-anchor="${anc}">${esc(txt0)}</text>`;});}
  const legend=`<span><i style="border-color:var(--mv)"></i>Blackout Canyon net flow</span><span><i style="border-color:var(--warn);border-top-style:dashed"></i>Firm capacity</span><span><i class="box" style="background:var(--alarm);opacity:.3"></i>At risk</span><span><i class="box" style="background:var(--alarm)"></i>Customers off</span><span style="color:var(--alarm)">⚡ Fault or trip</span>${NOGEN()?'':'<span style="color:var(--c-solar)">◆ Flex in</span>'}<span style="color:var(--c-wind)">■ Switching</span><span style="color:var(--c-gas)">▲ Incident${NOGEN()?'':' or no response'}</span>`;
  return `<div class="replay"><h3>Your shift</h3><div class="scroll"><svg class="rp" viewBox="0 0 ${W} ${H}" role="img" aria-label="Blackout Canyon net flow through the shift against capacity, with faults and switching marked">${s}</svg></div><div class="legend" style="margin-top:6px">${legend}</div>
    <p class="rp-sum">Peak loading ${Math.round(S.peakL*100)}% · ${S.faults} ${S.faults===1?'fault':'faults'} · ${S.incidents} ${S.incidents===1?'incident':'incidents'} · ${nf(S.cust.ci)} customers interrupted (${(S.cust.cml/CUST_TOTAL).toFixed(1)} min lost each) · ${S.insecureMin} min at risk</p></div>`;
}
// Tips for the debrief, by reason. A shift can override any of them with its own tips:{reason:text}.
const DB_TIPS={
  sub:'A whole substation off costs points every minute. Get it back first, through its tie or an interconnector, and tidy up afterwards.',
  sub_fd:'A 33 kV feeder fault leaves the substation off until you switch it round. Close its tie or an interconnector straight away, and send a crew to stand by when a weather warning starts.',
  sub_plan:'Planned outages are announced at the start of the shift and again an hour before. Move the substation onto another route before field staff open the feeder.',
  lvfind:'Don\'t wait for line patrol. Send a crew to open the mid-point switch, then close the breaker: if it holds, the fault is in the far half and the near half is back on.',
  lvnear:'With the fault in the far half, open the mid-point switch and close the breaker at the substation. The near half comes straight back, and a mobile generator on the LV brings the far half back before the repair is done.',
  lvfar:'With the fault in the near half, the far half can come back from the other end: Volt Face, an 11 kV link or a mobile generator. A second mobile generator on the LV at the near half\'s substations brings the near half back before the repair is done.',
  prio:'Hospitals, care homes and Priority Services Register customers cost far more while they\'re off. Restore their half of the feeder first, and when you have to shed load, open a feeder without them.',
  prio_rep:'The priority customers were on the faulted half, so only the repair could bring them back.',
  pt_fault:'A transformer fault takes out all three 11 kV feeders at once. Open the feeder breakers, then bring back what you can from the far ends with links, Volt Face or a mobile generator while it\'s repaired.',
  pt:'With the transformer breaker open, the 11 kV feeders have no supply from their own substation. Close it as soon as the transformer is ready.',
  lvoff:'These customers were on a healthy feeder. After a repair or a trip, check the alarm list and close the breaker and mid-point switch to put everyone back.',
  risk:'Minutes at risk count while losing one more transformer would overload the rest. Use the look-ahead and move load onto the neighbours before the peak, not during it.',
  gsp:'Get under the National Grid limit before the deadline. Watts This and Volt Face take load off Steve Towers; Ampy Place is on the same grid supply, so moving load there doesn\'t help.',
  oop:'Watts This and Volt Face are on a different grid supply from Blackout Canyon and Ampy Place. When moving load between them, open the old supply before closing the new one: break before make.',
  par:'Make before break onto Ampy Place is fine, but open one side within '+PAR_MAX+' minutes of closing the other.',
  inc_mg:'A mobile generator can\'t be paralleled with anything. Disconnect it before closing any other supply onto its section.',
  inc_early:'Wait for the "repaired" or "finished" message before closing anything back onto faulted plant. Closing early trips it and adds 30 minutes.',
  trial:'Each close onto a fault costs '+TRIAL_PTS+' points. Open the mid-point switch first so only half the feeder is tried, and keep the faulted half isolated until the repair is done.',
  sp_arm:'Availability fees run for as long as flex is armed. Arm what the look-ahead says the peak needs, and disarm once it has passed.',
  sp_use:'Armed flex switched in because loading went past firm capacity. Moving load onto the neighbours first costs nothing.',
  sp_short:'Calling flex by hand costs 1.5 times the armed price. Arm it ahead of the peak instead.',
  sp_curt:'Curtailment compensation adds up quickly. Curtail only what is needed and release it as soon as loading allows.',
  sp_gen:'Generators on a substation that is off supply still get compensation. Restore those substations quickly.',
  lvcall:'Customers were calling before the trip alarm came through. When callers are off but their feeder breaker still shows closed, poll the RTU at that substation.',
  flood:'Before the water arrives, move every feeder at the flooded substation onto another supply, then open its feeder breakers and its transformer breaker so the switchboard is dead.',
  flood_close:'Leave the flooded switchgear dead until the "dried and tested" message. Closing anything onto it trips it and adds 30 minutes.',
  inc2:'Two switching incidents end the shift. Check each operation in the pop-up first: what it will parallel, what it closes onto, and whether the repair is finished.',
  lost:'Every substation was off at once. Keep a healthy route ready for each substation, and get transformers under their emergency rating before protection trips them.'};
const UNAVOID={repair:1,ar:1,prio_rep:1};// faulted sections and auto-recloses: nothing the player could have done
const tipOf=r=>{const b=r.split('_')[0],t=S.sc.tips||{};return t[r]||t[b]||DB_TIPS[r]||DB_TIPS[b]||'';};
function drawDebrief(){if(GAME!=='cr')return'';const all=S.loss||[],top=all.filter(e=>!UNAVOID[e.r]&&e.pts>=1).sort((a,b)=>b.pts-a.pts).slice(0,3);
  const un=Math.round(all.filter(e=>UNAVOID[e.r]).reduce((a,e)=>a+e.pts,0)),when=e=>fmtT(e.from)+(e.to>e.from?'–'+fmtT(e.to+1):'');
  const unl=un?`<p class="fine">Another ${nf(un)} points went on faulted sections waiting for repair and on auto-recloses: nothing to be done about those.</p>`:'';
  if(!top.length)return `<div class="debrief"><h3>Shift debrief</h3><p>Nothing cost you points that you could have saved. Textbook.</p>${unl}</div>`;
  return `<div class="debrief"><h3>Shift debrief</h3><p class="fine">The ${top.length===1?'moment':top.length+' moments'} that cost the most points, and what to try next time.</p><ol>${top.map(e=>`<li><div class="db-h"><b class="db-pts">−${nf(e.pts)}</b><span class="db-t">${when(e)}</span><span class="db-l">${esc(e.l)}</span></div><p class="db-tip">${esc(tipOf(e.r))}</p></li>`).join('')}</ol>${unl}</div>`;}
function showEnd(){
  const c=S.cost,F=S.final,L=S.lost,sg=v=>(v<0?'−':'+')+nf(Math.abs(v));
  const costs=NOGEN()?'':`<table class="sum"><tbody>
    <tr><td>Curtailment compensation (solar, wind)</td><td>${gbp(c.curt)}</td></tr>
    <tr><td>Availability fees (armed flex)</td><td>${gbp(c.arm)}</td></tr>
    <tr><td>Utilisation (armed response)</td><td>${gbp(c.use)}</td></tr>
    <tr><td>Short-notice dispatch</td><td>${gbp(c.short)}</td></tr>
    <tr><td>Generators disconnected (compensation)</td><td>${gbp(c.gen)}</td></tr>
    <tr class="tot"><td>Total spend</td><td>${gbp(F.spend)}</td></tr></tbody></table>`;
  const score=`<div class="score"><div class="score-big"><small>Score</small><b>${nf(F.total)}</b></div>
    <table class="sum"><tbody>
      <tr><td>Time on supply (${F.surv} min × 10)</td><td>${sg(F.parts.surv)}</td></tr>
      <tr><td>Full shift bonus</td><td>${sg(F.parts.bonus)}</td></tr>
      <tr><td>Minutes at risk (${S.insecureMin} × 20)</td><td>${sg(F.parts.risk)}</td></tr>
      <tr><td>Customer interruptions: ${nf(S.cust.ci)} CI, ${nf(S.cust.cml)} CML, ${nf(S.cust.si)} short (under 3 min)</td><td>${sg(F.parts.ens)}</td></tr>
      ${PRIO_ON?`<tr><td>Priority customers off (${nf(Object.values(S.cust.pmin||{}).reduce((a,b)=>a+b,0))} min${Object.keys(S.cust.pmin||{}).length?': '+esc(Object.entries(S.cust.pmin).map(([k,v])=>`${prioName(k)} ${v}`).join(', ')):''})</td><td>${sg(F.parts.prio)}</td></tr>`:''}
      <tr><td>Switching incidents (${S.incidents} × ${INCIDENT_PTS})</td><td>${sg(F.parts.inc)}</td></tr>
      ${LV_ON?`<tr><td>Closed onto a fault (${S.trial||0} × ${TRIAL_PTS})</td><td>${sg(F.parts.trial)}</td></tr>`:''}
      ${NOGEN()?'':`<tr><td>Spend (${gbp(F.spend)} ÷ 10)</td><td>${sg(F.parts.spend)}</td></tr>`}</tbody></table></div>`;
  const sub=`<div class="submit"><label for="pName">Add your score to the scoreboard (optional)</label>
    <div class="sub-row"><input id="pName" maxlength="20" autocomplete="nickname" placeholder="e.g. Sparky Sue" value="${esc(getName())}" ${S.submitted?'disabled':''}>
    <button id="submitScore" type="button" class="btn primary" ${S.submitted?'disabled':''}>${S.submitted?'Submitted':'Submit score'}</button></div>
    <p id="submitMsg" class="fine ${S.submitted?'ok':''}">${S.submitted?`Submitted. You're #${S.submitted.rank} of ${S.submitted.total} on ${esc(S.sc.title)}.`:''}</p></div>
  <div class="share-row"><button type="button" class="btn" id="shareBtn">Share my score</button><p class="fine" id="shareMsg">${esc(S.shareMsg||'')}</p></div>`;
  const lk=S.unlocked?'':' disabled';
  const CRn=S.careerRes,nextOk=S.mode==='career'&&CRn&&CRn.next&&unlockedK(career(),CRn.next);
  const btns=`<div class="go"><button type="button" class="btn" id="againBtn"${lk}>Choose another day</button><span style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="sheetBoardBtn"${lk}>Scoreboard</button><button type="button" class="btn${nextOk?'':' primary big'}" id="replayBtn"${lk}>${L?'Try again':'Replay '+esc(S.sc.title)}</button>${nextOk?`<button type="button" class="btn primary big" data-next="${CRn.next}">Start next day: ${esc(SCENARIOS[CRn.next].title)} →</button>`:''}</span></div>
  <p class="lock-note" id="lockNote" ${S.unlocked?'hidden':''}>Enter your name and submit your score to carry on.</p>
  <p class="fine">${S.mode==='daily'?"Today's challenge keeps the same faults if you try again.":S.mode==='career'?'Career shifts change the faults every game.':'Free play changes the faults every game.'}</p>
  <p class="fine">Spotted a bug or got an idea? <button type="button" class="linkish" data-feedback>Send feedback</button></p>`;
  const head=L&&L.kind?`<h2>${L.kind==='sacked'?'Dismissed':'Stood down'} at ${fmtT(L.m)}</h2>
    <div class="grade"><span class="lt alarm">✕</span><p style="margin:0;max-width:52ch">${L.kind==='sacked'?'That was the fourth switching error of your career, so you have been sacked. Your career starts again from Shift 1.':'A second switching incident ends the shift. Only one is allowed.'}</p></div>
    <p style="margin:0 0 14px">${L.kind==='sacked'?`<button type="button" class="linkish" data-letter="sacked">Read your letter</button>`:'Before each operation, read the switch pop-up: check what the switch will parallel or close onto, and open the old route first when the supplies are different.'}</p>`
   :L?`<h2>Blackout Canyon lost at ${fmtT(L.m)}</h2>
    <div class="grade"><span class="lt alarm">✕</span><p style="margin:0;max-width:52ch">After ${esc(L.why)}, all ${PIDS.length===5?'five':'four'} substations were off supply at once.</p></div>
    <p style="margin:0 0 14px">You held on for ${Math.floor((L.m-START)/60)} h ${(L.m-START)%60} min. Keep Blackout Canyon inside firm capacity${GAME==='fc'?', and arm flexibility so it switches in when a transformer trips':', and use the ties and interconnectors to keep substations on when things trip'}.</p>`
   :`<h2>Shift complete</h2><div class="grade"><span class="lt ${F.gl}">${F.grade}</span><p style="margin:0;max-width:44ch">${F.gd}</p></div>${nextBar()}`;
  const CR=S.careerRes,nr=CR&&nextRank(CR.stars),pr=CR?RANKS.filter(([t])=>t<=CR.stars).pop()[0]:0,pct=CR?(nr?Math.round((CR.stars-pr)/(nr[0]-pr)*100):100):0;
  const cbox=CR&&(S.mode==='career'||CR.newA.length)?`<div class="career end">${S.mode==='career'?`<div class="rankcard${CR.rankUp?' up':''}"><span class="k">${CR.rankUp?'Promoted! You are now':'Your rank'}</span><b>${esc(CR.rank)}</b>
        <div class="rankbar"><i style="width:${pct}%"></i></div><span class="s">${CR.stars} of ${CAREER.length*3} career stars${nr?` · ${nr[0]-CR.stars} more for ${esc(nr[1])}`:' · top rank reached'}</span></div>
      <p class="cstars">${starStr(CR.st)} <span>${CR.up?'New best for this shift':'Stars for this shift'}</span></p>`:''}
      ${CR.newUnl.length?`<p>Unlocked: <b>${CR.newUnl.map(k=>esc(SCENARIOS[k].title)).join(', ')}</b></p>`:''}
      ${CR.newA.length?`<div class="ach ach-new">${CR.newA.map(a=>badge(a,true)).join('')}</div>`:''}
      ${syncGet()||S.syncRes?`<p class="fine sync-end" id="endSync" role="status">${esc(endSyncTxt())}</p>`:''}
      ${S.mode!=='career'?'':CR.next?(unlockedK(career(),CR.next)?'':`<p class="fine">Finish this shift to unlock ${esc(SCENARIOS[CR.next].title)}. Press Try again below.</p>`):`<p><b>That's every career shift done${CR.runEnd?' again':''}.</b> Replay any of them to earn more stars, or <button type="button" class="linkish" data-restart="${careerKeys()[0]}">start your career again from shift 1</button>.</p>`}</div>`:'';
  $('overlay').classList.remove('start-ov');
  $('sheet').innerHTML=`${BAND}<p class="eyebrow">${esc(S.sc.title)}, ${esc(S.sc.when)} · ${S.mode==='daily'?"Today's challenge, "+fmtDate(S.date):S.mode==='career'?'Career · '+esc(CR?CR.rank:''):'Free play'}</p>${head}${cbox}${S.regLetter?`<p class="reg-cta"><button type="button" class="btn primary" data-regletter>Read Ofwatt's letter on week ${S.regLetter.w}</button></p>`:''}${drawDebrief()}${S.reg?regCard(S.reg):''}${drawReplay()}${score}${S.sc.noBoard?gkEnd():sub}${costs}${btns}`;
  $('overlay').hidden=false;if(S.sacked&&!S.sackShown){S.sackShown=1;showLetter('sacked',S.sacked);}else if(S.letterDue){const D=S.letterDue;S.letterDue=null;showLetter(D.kind,D);}else if(S.regLetter&&!S.regShown){S.regShown=1;showLetter('reg',S.regLetter);}
}

// Career: right under the grade, carry straight on to the next day
function nextBar(){const CR=S.careerRes;if(S.mode!=='career'||!CR||!CR.next||!SCENARIOS[CR.next]||!unlockedK(career(),CR.next))return '';const v=SCENARIOS[CR.next],i=careerKeys().indexOf(CR.next)+1;
  return `<div class="next-bar" style="--sc:${v.color}">${ico(sceneOf(CR.next),v.color)}<div><span class="k">Next in your career · Shift ${i}</span><b>${esc(v.title)}</b><span class="s">${esc(v.when)} · ${esc(v.focus)}</span></div><button type="button" class="btn primary big" data-next="${CR.next}">Continue to next day →</button></div>`;}
const gkEnd=()=>`<div class="submit gk-end"><p><b>Your Gatekeeper network.</b> This shift isn't on the scoreboard. Short of flexibility, or over firm capacity? Back in Gatekeeper, connect more flexible customers or reinforce, then bring the network back.</p><a class="btn" href="${GK_URL}" target="_top">Back to Gatekeeper →</a></div>`;
const GK_URL='../gatekeeper/';
function unlockEnd(){S.unlocked=true;['againBtn','sheetBoardBtn','replayBtn'].forEach(i=>{const b=$(i);if(b)b.disabled=false;});const n=$('lockNote');if(n)n.hidden=true;}
const endSyncTxt=()=>{const r=S.syncRes;return !r?'Saving your career online…':r.ok?`Career saved online as ${r.name}.`:syncNote||SYNC_ERR.net;};
function setMsg(t,cls){const m=$('submitMsg');if(m){m.textContent=t;m.className='fine '+(cls||'');}}
const MPRE=GAME==='cr'?'cr-':'',modeKey=(md,date)=>md==='daily'?MPRE+'daily-'+date:MPRE+'free';
async function submitScore(){
  const inp=$('pName'),btn=$('submitScore');if(!inp||S.submitted)return;
  const nm=inp.value.trim().replace(/\s+/g,' ').slice(0,20);if(!nm){setMsg('Enter a name first.','err');inp.focus();return;}
  if(rude(nm)){setMsg('Please choose a different name.','err');inp.focus();return;}
  saveName(nm);const F=S.final;btn.disabled=true;setMsg('Sending…');
  try{
    const r=await fetch(SCORE_URL,{method:'POST',body:JSON.stringify({game:GAME,site:location.hostname,name:nm,day:S.key,mode:modeKey(S.mode,S.date),result:F.result,survived:F.surv,spend:Math.round(F.spend),faults:S.faults,risk:S.insecureMin,ens:Math.round(S.ens),incidents:S.incidents,grade:F.grade})});
    const j=await r.json();
    if(!j.ok){if(j.error==='name'){btn.disabled=false;setMsg('Please choose a different name.','err');return;}
      if(j.error==='site'){setMsg(`Scores can only be saved on the original game at ${HOME_HOST}.`,'err');unlockEnd();return;}
      if(!(j.version>=(GAME==='cr'?3:1))){setMsg("The scoreboard isn't switched on yet, so this score wasn't saved.",'err');unlockEnd();return;}throw new Error(j.error||'rejected');}
    S.submitted={rank:j.rank,total:j.total};lastSubmit={name:j.name||nm,score:j.score,day:S.key,mode:S.mode};
    track('score_submitted',{scenario:S.key,mode:S.mode,score:j.score});
    inp.disabled=true;btn.textContent='Submitted';setMsg(`Submitted. You're #${j.rank} of ${j.total} on ${S.sc.title}.`,'ok');unlockEnd();
  }catch(e){btn.disabled=false;setMsg("Couldn't reach the scoreboard, so your score wasn't saved. Try again, or carry on without it.",'err');unlockEnd();}
}
async function shareScore(){
  const F=S.final,t=`I scored ${nf(F.total)} on ${CFG.share} (${S.sc.title}${S.mode==='daily'?", today's challenge":''}) for Watts Up${S.lost||GAME==='fc'?'':' with '+S.incidents+' switching incidents'}. Can you beat it?`;
  const msg=v=>{S.shareMsg=v;txt('shareMsg',v);};
  try{if(navigator.share){await navigator.share({title:CFG.share,text:t,url:SITE_URL});msg('Shared.');track('share',{method:'native'});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(t+' '+SITE_URL);msg('Copied. Paste it into a message or post.');track('share',{method:'copy'});return;}catch(e){}
  const row=$('shareBtn').parentNode;if(!$('shareTxt')){const ta=document.createElement('textarea');ta.id='shareTxt';ta.className='share-txt';ta.rows=3;ta.readOnly=true;ta.value=t+' '+SITE_URL;row.appendChild(ta);}
  $('shareTxt').select();msg('Copy this text to share it.');
}
function showBoard(day){
  boardDay=day||boardDay;
  const tabs=Object.entries(SCENARIOS).filter(([k,v])=>!v.hidden).map(([k,v])=>`<button type="button" data-board="${k}" style="--sc:${v.color}" aria-pressed="${k===boardDay}">${v.title}</button>`).join('');
  $('overlay').classList.remove('start-ov');
  $('sheet').innerHTML=`${BAND}<p class="eyebrow">Scoreboard · ${CFG.board}</p><h2>Top control engineers</h2>
    <div class="board-modes" role="group" aria-label="Mode"><button type="button" data-bmode="daily" aria-pressed="${boardMode==='daily'}">Today's challenge · ${esc(fmtDate(todayUK()))}</button><button type="button" data-bmode="free" aria-pressed="${boardMode==='free'}">Free play</button></div>
    <div class="board-tabs" role="group" aria-label="Day">${tabs}</div>
    <div class="board" id="boardList"></div>
    <div class="go"><span></span><button type="button" class="btn primary" id="boardBack">Back</button></div>
    <p class="fine">Each player's best score. Score = 10 per minute on supply, 5,000 for finishing the shift, minus 20 per minute at risk, customer interruptions (CI ÷ 100) and customer minutes lost (CML ÷ 500), with interruptions under 3 minutes counting far less, 500 per switching incident and 1 per £10 spent.</p>`;
  $('overlay').hidden=false;loadBoard();
}
async function loadBoard(){
  const el=$('boardList'),day=boardDay,bm=boardMode;if(!el)return;
  el.innerHTML='<p class="empty">Loading scores…</p>';
  try{
    const r=await fetch(SCORE_URL+'?game='+GAME+'&day='+encodeURIComponent(day)+'&mode='+encodeURIComponent(modeKey(bm,todayUK())));const j=await r.json();
    if(boardDay!==day||boardMode!==bm||!$('boardList'))return;if(!j.ok)throw new Error('bad');
    if(!(j.version>=(GAME==='cr'?3:1))){el.innerHTML="<p class=\"empty\">The scoreboard is coming soon.</p>";return;}
    const rows=j.scores;
    if(!rows.length){el.innerHTML=`<p class="empty">No scores for ${bm==='daily'?"today's challenge":'this day'} yet. Be the first.</p>`;return;}
    el.innerHTML=`<table class="board-t"><thead><tr><th>#</th><th>Name</th><th>Score</th><th>Result</th><th>Grade</th></tr></thead><tbody>${
      rows.slice(0,20).map((x,i)=>`<tr class="${i<3?'top':''}${lastSubmit&&lastSubmit.day===day&&lastSubmit.mode===bm&&x.name===lastSubmit.name?' me':''}"><td>${i+1}</td><td class="nm">${esc(x.name)}</td><td>${Number(x.score).toLocaleString('en-GB')}</td><td>${x.result==='complete'?'Full shift':'Lost at '+fmtT(spanOf(day).start+Number(x.survived))}</td><td>${esc(x.grade)}</td></tr>`).join('')}</tbody></table>`;
  }catch(e){if($('boardList'))el.innerHTML="<p class=\"empty\">Couldn't load the scoreboard. Check your connection and try again.</p>";}
}

/* ---------- Panels ---------- */
let collapsed={};try{collapsed=JSON.parse(ls('col')||'null')||{pLog:true};}catch(e){collapsed={pLog:true};}
function applyCollapsed(){Object.keys(collapsed).forEach(id=>{const p=$(id);if(p)p.classList.toggle('collapsed',!!collapsed[id]);});}
function applyZoom(){const svg=$('mimic');if(!svg)return;if(!svg.dataset.vb)svg.dataset.vb=svg.getAttribute('viewBox')||'0 0 1200 668';
  const z=PHONE&&zoomed,b=z?zoneBox(subZone):null,wide=z&&(!b||subZone==='bc'),sub=z&&!!b&&subZone!=='bc';
  setAttr(svg,'viewBox',b?b.map(v=>Math.round(v)).join(' '):svg.dataset.vb);svg.classList.toggle('zoom',wide);svg.classList.toggle('subv',sub);svg.style.width=wide&&b?Math.round(b[2]*.85)+'px':'';
  txt('zoomBtn',z?'Fit':'Zoom');setAttr($('zoomBtn'),'aria-pressed',String(z));chipState();
  const sc=$('mscroll');if(sc){if(wide)sc.scrollLeft=Math.max(0,(sc.scrollWidth-sc.clientWidth)*.3);else sc.scrollLeft=0;}}

/* ---------- Events ---------- */
function begin(){ls('played','1');$('overlay').hidden=true;hideHO();S.running=true;S.paused=false;acc=0;audio();if(MUS.on&&!MUS.timer)setMusic(true);track('shift_start',{scenario:S.key,mode:S.mode});render(true);}
document.addEventListener('click',e=>{
  if(e.target.closest('#kIntro')){endIntro();return;}
  if(e.target.closest('#kGames')){kgGo(kgI+1);return;}
  {const fd=e.target.closest('[data-find]');if(fd){openFind(fd.dataset.find);return;}if(e.target.id==='findClose'){closeFind(null);return;}}
  const adj=e.target.closest('[data-adj]');if(adj){nudge(adj.dataset.adj,+adj.dataset.d);return;}
  {const nb=e.target.closest('[data-noop]');if(nb){const s=nb.closest('.qp')&&nb.closest('.qp').querySelector('.qp-s');if(s){s.classList.add('noop-msg');const st=s.querySelector('.qp-st');if(st)st.textContent=`Already ${nb.dataset.noop}: no change`;}else{const o=nb.textContent;nb.textContent=`Already ${nb.dataset.noop}`;nb.classList.add('noop-now');setTimeout(()=>{if(nb.isConnected){nb.textContent=o;nb.classList.remove('noop-now');}},1600);}play('click');return;}}
  {const pl=e.target.closest('[data-plan]');if(pl&&S){const[k,a]=pl.dataset.plan.split('|');planAdd(k,a);return;}
   const pa=e.target.closest('[data-plan-act]');if(pa&&S){planAct(pa.dataset.planAct);return;}
   const pw=e.target.closest('[data-ptw]');if(pw&&S){const[a,id]=pw.dataset.ptw.split(':'),[p,i]=lfP(id);if(pw.closest('#qp'))S.qp=false;if(a==='issue')ptwIssue(p,i);else ptwCancel(p,i);return;}}
  const op=e.target.closest('[data-op]');if(op&&S&&S.plan&&S.plan.draft){const[t,i,a]=op.dataset.op.split(':');planAdd(t+':'+i,a);return;}
  if(op){if(op.disabled)return;const[t,i,a]=op.dataset.op.split(':');if(op.closest('#qp')&&S){S.qp=false;}issueOp(t+':'+i,a);return;}
  const st=e.target.closest('[data-f]');if(st){adjust(st.dataset.f,st.dataset.id,+st.dataset.d);return;}
  const pl=e.target.closest('[data-poll]');if(pl&&S){if(!pl.disabled)pollRtu(pl.dataset.poll);return;}
  {const rb=e.target.closest('[data-restart]')||(e.target.id==='restartBtn'?e.target:null);if(rb){const k=rb.dataset.restart||($('restartFrom')||{}).value;if(!k||!SCENARIOS[k])return;
    restartCareer(k);mode='career';chosen=k;ls('mode',mode);ls('day',chosen);newGame(chosen);startSheet();if(rb.hasAttribute('data-go-now'))$('startBtn').click();else{const b=$('careerBox');if(b)b.scrollIntoView({behavior:'smooth',block:'start'});}return;}}
  {const gz=e.target.closest('[data-mgsz]');if(gz&&S){if(gz.disabled)return;const h=mgAt(gz.dataset.mgfor);S.mgPick=gz.dataset.mgsz;S.mgSwap=!!(h&&!h.conn&&!h.pend);issueOp('mg:'+gz.dataset.mgfor,'close');return;}}
  {const pb=e.target.closest('[data-pick]');if(pb&&S){const k=pb.dataset.pick;hidePick();select(k,true);return;}if(e.target.closest('[data-pick-x]')){hidePick();return;}}
  {const zc=e.target.closest('[data-zone]');if(zc&&S){const z=zc.dataset.zone;if(z==='all'){hidePick();zoomed=false;applyZoom();const pm=$('pMimic'),bar=document.querySelector('.bar'),top=bar&&getComputedStyle(bar).position==='sticky'?bar.offsetHeight:0;if(pm)window.scrollTo({top:pm.getBoundingClientRect().top+window.scrollY-top-6,behavior:RMQ.matches?'auto':'smooth'});}else setZone(z);return;}}
  if(e.target.closest('#mimic')&&tapPick(e))return;
  if(!e.target.closest('#pick'))hidePick();
  if(e.target.closest('[data-letter-ok]')){closeLetter();return;}
  if(e.target.closest('[data-letter-restart]')){closeLetter();mode='career';ls('mode',mode);chosen=careerKeys()[0];ls('day',chosen);newGame(chosen);startSheet();return;}
  if(e.target.closest('[data-regletter]')&&S&&S.regLetter){showLetter('reg',S.regLetter);return;}
  {const fpl=e.target.closest('[data-fakepoll]');if(fpl&&S){fakePoll(fpl.dataset.fakepoll);return;}}
  {const lb=e.target.closest('[data-letter]');if(lb){const c=career();showLetter(lb.dataset.letter,lb.dataset.letter==='sacked'?(S&&S.sacked):{log:c.errLog||[],errs:c.errs||0});return;}}
  {const tm=e.target.closest('#tip.mini');if(tm&&tipActive&&!e.target.closest('button')){tipOpen(tipActive);return;}}
  {const bm=e.target.closest('#bannerMsg');if(bm&&PHONE&&$('banner').classList.contains('mini')&&!e.target.closest('button,a')){bannerMini(false);return;}}
  {const g=e.target.closest('[data-goto]');if(g&&S){if(alSheetOn)alSheet(false);if(g.dataset.bn&&PHONE)bannerMini(true);gotoDev(g.dataset.goto);return;}}
  {const al=e.target.closest('.al-list [data-al]');if(al&&S){alOpen=alOpen===al.dataset.al?null:al.dataset.al;lastAl='';renderAlarms();const b=document.querySelector(`[data-goto]`);if(b)b.focus({preventScroll:true});return;}}
  const sl=e.target.closest('[data-sel]');if(sl&&S){if(alSheetOn&&sl.closest('#alSheet')){alSheet(false);jumpTo(sl.dataset.sel);return;}select(sl.dataset.sel,!!sl.closest('#mimic'));return;}
  if(S&&S.sel&&e.target.closest&&e.target.closest('#mimic')){select('none');return;}
  const hg=e.target.closest('[data-go]');if(hg){heroGo(hg.dataset.go);return;}
  const tu=e.target.closest('[data-tut]');if(tu){if(tu.dataset.tut==='play')ls('played','1');tutClick(tu.dataset.tut);return;}
  const cw=e.target.closest('[data-crew]');if(cw&&S){if(cw.closest('#qp'))S.qp=false;dispatch(cw.dataset.crew,null);return;}
  const nx=e.target.closest('[data-next]');if(nx){chosen=nx.dataset.next;ls('day',chosen);newGame(chosen);if(S.mode==='career'&&HANDOVER[S.key]){handoverSheet();return;}begin();return;}
  const rnd=e.target.closest('[data-random]');if(rnd){const ks=Object.keys(SCENARIOS).filter(k=>!SCENARIOS[k].hidden&&k!==chosen),k=ks[Math.floor(Math.random()*ks.length)]||chosen,b=document.querySelector(`[data-scn="${k}"]`);if(b){b.click();b.scrollIntoView({block:'nearest',behavior:'smooth'});}return;}
  const sc=e.target.closest('[data-scn]');if(sc){if(sc.disabled)return;chosen=sc.dataset.scn;ls('day',chosen);document.querySelectorAll('[data-scn]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.scn===chosen));newGame(chosen);txt('startBtn','Start shift at '+fmtT(START));txt('runTxt',runText());return;}
  const md=e.target.closest('[data-mode]');if(md){mode=md.dataset.mode;ls('mode',mode);const sy=$('sheet').scrollTop;if(mode==='career'&&!unlockedK(career(),chosen))chosen=CAREER[0];newGame(chosen);startSheet();$('sheet').scrollTop=sy;return;}
  const sp=e.target.closest('[data-speed]');if(sp){speed=+sp.dataset.speed;document.querySelectorAll('[data-speed]').forEach(b=>b.setAttribute('aria-pressed',b===sp));txt('dSpeed',spdTxt(speed));return;}
  const tg=e.target.closest('[data-tog]');if(tg){const id=tg.dataset.tog;collapsed[id]=!collapsed[id];ls('col',JSON.stringify(collapsed));applyCollapsed();return;}
  const bb=e.target.closest('[data-board]');if(bb){boardDay=bb.dataset.board;document.querySelectorAll('[data-board]').forEach(x=>x.setAttribute('aria-pressed',x===bb));loadBoard();return;}
  const bmo=e.target.closest('[data-bmode]');if(bmo){boardMode=bmo.dataset.bmode;document.querySelectorAll('[data-bmode]').forEach(x=>x.setAttribute('aria-pressed',x===bmo));loadBoard();return;}
  const btn=e.target.closest('button');const id=btn?btn.id:'';
  if(id==='ackBtn'){ackAll();return;}
  if(id==='planBtn'){planToggle();return;}
  {const st=e.target.closest('[data-sytab]');if(st){syncTab=st.dataset.sytab;syncNote='';const b=$('syncBox');if(b)b.outerHTML=syncBox();const n=$('syName');if(n)n.focus();return;}}
  if(id==='syncBtn'){syncLink();return;}if(id==='syncNow'){syncNow();return;}
  if(id==='syncOff'){syncSet(null);syncNote='This device has stopped syncing. Your career stays saved here and online.';refreshStart(true);return;}
  if(id==='cookieYes'){setConsent(true);return;}if(id==='cookieNo'){setConsent(false);return;}if(id==='cookieSettings'){$('cookie').hidden=false;return;}
  if(id==='shareBtn'){shareScore();return;}
  if(id==='submitScore'){submitScore();return;}
  if(id==='boardBtn'||id==='sheetBoardBtn'){if(S.running&&!S.ended){S.paused=true;acc=0;}boardFrom=S.ended?'end':$('overlay').hidden?'game':'start';boardMode=S.mode;showBoard(SCENARIOS[S.key]&&!SCENARIOS[S.key].hidden?S.key:CFG.def);return;}
  if(id==='boardBack'){if(boardFrom==='end'&&S.ended)showEnd();else if(boardFrom==='game'){$('overlay').hidden=true;render(true);}else startSheet();return;}
  if(id==='muteBtn'){setSound(!SND.on);return;}
  if(id==='musicBtn'){if(!SND.on)setSound(true);setMusic(!MUS.on);return;}
  if(id==='zoomBtn'){zoomed=!zoomed;applyZoom();return;}
  if(id==='qpClose'){S.qp=false;S.sel=null;lastInsp='';render(true);return;}
  if(id==='qpMore'){S.qp=false;lastInsp='';if(PHONE)openSheet();else $('pInsp').scrollIntoView({block:'nearest',behavior:'smooth'});render(true);return;}
  if(id==='inspClose'){S.sel=null;lastInsp='';closeSheet();render(true);return;}
  if(id==='barMore'){setBar(!document.documentElement.classList.contains('bar-open'));return;}
  if(id==='dAl'&&S&&PHONE){alSheet(!alSheetOn);return;}
  if(id==='alsClose'){alSheet(false);return;}
  if(id==='bnMore'){bannerMini(!$('banner').classList.contains('mini'));return;}
  if(id==='dAl'&&S){const b=[...document.querySelectorAll('.al-list [data-alsel]')].find(x=>SELBOX[x.dataset.alsel]);if(b)jumpTo(b.dataset.alsel);else{const pa=$('pAlarm');if(pa)window.scrollTo({top:pa.getBoundingClientRect().top+window.scrollY-70,behavior:'smooth'});}return;}
  if(id==='dCtl'){if($('pInsp').classList.contains('open'))closeSheet();else{openSheet();render(true);}return;}
  if(id==='tipOk'){tipOk();return;}
  if(id==='tipSkip'){tipsOn=false;ls('tips','off');tipOk();return;}
  if(id==='dSpeed'){speed=speed===1?2:speed===2?3:speed===3?.5:1;document.querySelectorAll('[data-speed]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.speed===speed));txt('dSpeed',spdTxt(speed));return;}
  if(id==='dPlay'){$('playBtn').click();return;}
  if(id==='startBtn'){autoPause=$('ovPause').checked;$('autoPause').checked=autoPause;tipsOn=$('ovTips').checked;ls('tips',tipsOn?'on':'off');if(S.key!==chosen||S.t!==START||S.mode!==mode)newGame(chosen);if(S.mode==='career'&&HANDOVER[S.key]){handoverSheet();return;}begin();return;}
  if(id==='hoGo'){begin();return;}
  if(id==='hoBack'){hideHO();startSheet();return;}
  if(id==='replayBtn'){newGame(S.key);begin();return;}
  if(id==='againBtn'||id==='newBtn'){if(S.running)S.paused=true;hideTip();newGame(chosen);startSheet();return;}
  if(id==='playBtn'){if(S.ended)return;if(!S.running)begin();else{S.paused=!S.paused;if(!S.paused){hideBanner();if(tipActive)hideTip();}acc=0;render(true);}return;}
  if(id==='resumeBtn'){S.paused=false;acc=0;hideBanner();render(true);return;}
  if(id==='dismissBtn'){hideBanner();return;}
});
$('autoPause').addEventListener('change',e=>autoPause=e.target.checked);
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target&&e.target.id==='pName'){e.preventDefault();submitScore();return;}
  if(e.key==='Enter'&&e.target&&(e.target.id==='syName'||e.target.id==='syPin')){e.preventDefault();syncLink();return;}
  if(e.key==='Escape'&&S&&S.sel){S.sel=null;lastInsp='';closeSheet();render(true);if(kbFrom){const h=document.querySelector(`#mimic .hit[data-sel="${kbFrom}"][tabindex="0"]`);kbFrom=null;if(h)h.focus({preventScroll:true});}return;}
  const g=e.target.closest&&e.target.closest('[data-adj],[data-sel]');
  if(g&&g.tagName!=='BUTTON'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();g.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    // from the keyboard, go on into the switch pop-up (or the details panel), and come back here with Escape
    if(g.closest('#mimic')){kbFrom=g.dataset.sel;requestAnimationFrame(()=>{const q=$('qp');const b=q&&!q.hidden?q.querySelector('.op-btn:not([disabled])')||q.querySelector('button'):null;if(b)b.focus({preventScroll:true});});}
    return;}
  if(e.code==='Space'&&$('overlay').hidden&&!/INPUT|BUTTON|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();$('playBtn').click();}});
document.addEventListener('fc:pause',()=>{if(S&&S.running&&!S.ended&&!S.paused){S.paused=true;acc=0;render(true);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)humTo(0);});
addEventListener('resize',()=>{if(S)renderQP();});
// phones: swipe the diagram left or right for the next or previous substation (not on Blackout Canyon, which scrolls sideways)
{const ms=$('mscroll');let t0=null;if(ms){ms.addEventListener('touchstart',e=>{t0=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now()}:null;},{passive:true});
  ms.addEventListener('touchend',e=>{if(!t0||!S||!PHONE||!zoomed||subZone==='bc')return;const c=e.changedTouches[0],dx=c.clientX-t0.x,dy=c.clientY-t0.y;const ok=Math.abs(dx)>60&&Math.abs(dy)<50&&Date.now()-t0.t<700;t0=null;if(!ok)return;
    const zs=ZONES(),i=zs.indexOf(subZone),j=i+(dx<0?1:-1);if(j<0||j>=zs.length)return;S.sel=null;S.qp=false;setZone(zs[j],true);render(true);
    const ch=document.querySelector(`#zChips [data-zone="${zs[j]}"]`);if(ch&&ch.scrollIntoView)ch.scrollIntoView({block:'nearest',inline:'center'});},{passive:true});}}
MQ.addEventListener('change',()=>{PHONE=MQ.matches;applyZoom();if(!PHONE){closeSheet();alSheet(false);bannerMini(false);}if(S)render(true);});

/*%%DUEL%%*/
if(!SCENARIOS[chosen])chosen=CFG.def;
if(GAME==='cr'&&SCENARIOS.gk&&/(^|#)gk\b/.test(location.hash)){chosen='gk';mode='free';}
// older Gatekeeper links (and installed copies) open ?mode=gen#gk: your network is a control room shift now
if(GAME==='fc'&&!FORCE_GAME&&gkExport()&&/(^|#)gk\b/.test(location.hash)){location.replace(modeHref('cr')+'#gk');return;}
document.title=CFG.docTitle;document.querySelectorAll('.bar .mode-tag').forEach(e=>e.textContent=CFG.tag);
{const o=modeHref(GAME==='cr'?'fc':'cr'),h=$('hdrOther');if(h){h.href=o;h.textContent=CFG.other.hdr;}const f=$('otherGame');if(f){f.href=o;f.textContent=CFG.other.foot;}}
if(!CALLS_ON){const l=$('pCalls');if(l)l.remove();}if(!VF_ON){const l=$('lgVF');if(l)l.remove();}if(!CREW_ON){const l=$('lgMan');if(l)l.remove();}
txt('clock',fmtT(START));txt('dClock',fmtT(START));
setSound(SND.on);applyCollapsed();{const b=$('musicBtn');if(b){b.setAttribute('aria-pressed',String(MUS.on));b.classList.toggle('on',MUS.on);}}
txt('kTitle',GAME==='cr'?'Losing Control · Control room':'Losing Control · Generation');
if(GAME==='cr'&&/(^|[?&#])watch\b/.test(location.search+location.hash))setTimeout(()=>tutStart(true,false,true),300);
else if(GAME==='cr'&&/(^|[?&#])demo\b/.test(location.search+location.hash))setTimeout(()=>tutStart(true,true),300);else if(!/[?&]dc(=|&|$)/.test(location.search))splash();// Dual Circuit has its own start
if(!dcBoot()){newGame(chosen);startSheet();}initConsent();requestAnimationFrame(frame);
{const c=career();if(c.run&&!c.run.t){c.run.t=Date.now();saveCareer(c);}}// a restart made before runs were time-stamped
if(syncGet())syncQuiet().then(r=>{if(r)refreshStart(false);});
window.__fc={get SELBOX(){return SELBOX;},phone:()=>PHONE,zoomed:()=>zoomed,rare:on=>{RARE=!!on;},plan:{add:planAdd,issue:planIssue,stop:planStop,toggle:planToggle},ptw:{issue:ptwIssue,cancel:ptwCancel},get S(){return S;},run(n){for(let i=0;i<n&&S&&!S.ended;i++)step();render(true);},op(k,a){issueOp(k,a);},comps:(m,f)=>comps(m,f),tutGo:i=>tutGo(i),tutAct:()=>tutAct(),select};
})();
