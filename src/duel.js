/* ---------- Dual Circuit: two-player Losing Control ----------
   One player is the control engineer and plays a normal shift; the other is the fault-setter, who plays cards from a
   second screen to make things go wrong. The control engineer's screen runs the shift and is the only copy of it: the
   fault-setter's screen sends instructions (cards, and in Trainer mode pause and notes) and draws the snapshots that come
   back. Messages go through a relay with one small interface (DC_NETS): the scoreboard's Apps Script, or, for testing
   with two tabs on one computer, the browser's own storage (&net=local). Built into src/game.js by build.py, so it shares
   the game's scope. Opened with ?dc (the lobby) or ?dc=ABCD (join room ABCD). */
const DC_CARDS={
  tx:{name:'Transformer trip',cost:3,cd:20,out:true,d:'Trip T1, T2 or T3 at Blackout Canyon, or a substation\'s 33/11 kV transformer.'},
  fd:{name:'Feeder fault',cost:2,cd:10,out:true,d:'A 33 kV or 11 kV feeder fault, transient or permanent, in the half you choose.'},
  ic:{name:'Interconnector cable fault',cost:2,cd:15,out:true,d:'Take an interconnector out with a cable fault.'},
  rtu:{name:'RTU offline',cost:2,cd:30,d:'A substation\'s telemetry and remote control go dark for 45 minutes.'},
  sw:{name:'Switch fails to operate',cost:1,cd:10,d:'The next time the control engineer operates the switch you pick, it fails.'},
  crew:{name:'Crew delayed',cost:1,cd:15,d:'The next crew sent out somewhere arrives 20 minutes late.'},
  cold:{name:'Cold snap',cost:2,cd:60,d:'Demand rises by about 12% for an hour.'},
  gen:{name:'Generator drops off',cost:1,cd:15,d:'A generator trips: the wind farm, the solar farm, the CHP plant or a mobile generator.'}};
const DC_ORDER=['tx','fd','ic','rtu','sw','crew','cold','gen'];
const DC_SHIFTS=['storm','snow','jan'],DC_BUDGETS={8:'Gentle',12:'Normal',16:'Wild'},DC_MAXOUT=2,DC_RTU_MIN=45,DC_GEN_MIN=60,DC_COLD_MIN=60;
const DC_AWAY=10000,DC_TAKEN=15000,DC_TTL=21600;
const DC_ROLE={ce:'Control engineer',fs:'Fault-setter'},DC_MODE={versus:'Versus',trainer:'Trainer'};
const DC_FS_PTS={cml:100,tx:250,inc:100,lost:2000};// fault-setter score: customer minutes lost / 100, plus these

/* ----- The relay core. Code.gs has the same logic (dcRelay_), so the two-tab version behaves like the real one. -----
   Each room has a box per role ('dcb:ROOM:ce' and 'dcb:ROOM:fs') written only by that player: their name, when they
   were last seen and their last 40 messages, each numbered n (a timestamp, so it keeps rising across reloads). A post
   adds the sender's new messages and returns the other player's messages after 'ack'. The room's settings ('dcc:ROOM')
   are set by the player who made it; the control engineer's snapshot ('dcs:ROOM') goes back to the fault-setter. */
const dcName=s=>String(s||'').replace(/[^\p{L}\p{N} '_.-]/gu,'').replace(/\s+/g,' ').trim().slice(0,16);
function dcCfgClean(c,id){const n=v=>Math.round(Number(v))||0;return{by:id,key:DC_SHIFTS.includes(c.key)?c.key:DC_SHIFTS[0],seed:n(c.seed)|0,mode:c.mode==='trainer'?'trainer':'versus',
  budget:DC_BUDGETS[n(c.budget)]?n(c.budget):12,first:c.first==='fs'?'fs':'ce',g:Math.max(1,n(c.g)||1)};}
function dcCore(C,d,now){
  const room=String(d.room||''),role=String(d.role||''),id=String(d.id||'');
  if(!/^[A-Z]{4}$/.test(room))return{ok:false,error:'room'};
  if(role!=='ce'&&role!=='fs')return{ok:false,error:'role'};
  if(!/^[a-z0-9]{6,20}$/.test(id))return{ok:false,error:'id'};
  const rd=k=>{try{return JSON.parse(C.get(k)||'null');}catch(e){return null;}},bk='dcb:'+room+':'+role;
  let b=rd(bk);
  if(b&&b.id!==id&&now-(b.seen||0)<DC_TAKEN)return{ok:false,error:'taken'};
  if(!b||b.id!==id)b={id,msgs:[],top:0};
  b.name=dcName(d.name);b.seen=now;
  (Array.isArray(d.msgs)?d.msgs:[]).slice(0,20).forEach(x=>{const n=Number(x&&x.n);if(!(n>b.top)||JSON.stringify(x).length>80000)return;b.top=n;b.msgs.push(x);});
  b.msgs=b.msgs.slice(-40);let js=JSON.stringify(b);while(js.length>90000&&b.msgs.length){b.msgs.shift();js=JSON.stringify(b);}
  C.put(bk,js,DC_TTL);
  let cfg=rd('dcc:'+room);
  if(d.cfg&&typeof d.cfg==='object'&&(!cfg||cfg.by===id)){cfg=dcCfgClean(d.cfg,id);C.put('dcc:'+room,JSON.stringify(cfg),DC_TTL);}
  if(role==='ce'&&typeof d.snap==='string'&&d.snap.length<=95000)C.put('dcs:'+room,d.snap,DC_TTL);
  const o=rd('dcb:'+room+':'+(role==='ce'?'fs':'ce')),ack=Number(d.ack)||0;
  const r={ok:true,now,cfg,other:o?{name:o.name,seen:o.seen,msgs:o.msgs.filter(x=>x.n>ack)}:null};
  if(role==='fs')r.snap=C.get('dcs:'+room)||null;
  return r;}
function dcInfoCore(C,room,now){if(!/^[A-Z]{4}$/.test(room))return{ok:false,error:'room'};
  const rd=k=>{try{return JSON.parse(C.get(k)||'null');}catch(e){return null;}},who=r=>{const b=rd('dcb:'+room+':'+r);return b?{name:b.name,seen:b.seen,id:b.id}:null;};
  return{ok:true,now,cfg:rd('dcc:'+room),ce:who('ce'),fs:who('fs')};}

/* ----- Transports ----- */
const dcStore={get:k=>{try{return localStorage.getItem('dcx:'+k);}catch(e){return null;}},put:(k,v)=>{try{localStorage.setItem('dcx:'+k,v);}catch(e){}}};
const DC_NETS={
  local:{every:400,post:d=>Promise.resolve(dcCore(dcStore,d,Date.now())),info:room=>Promise.resolve(dcInfoCore(dcStore,room,Date.now())),
    score(d){let L=[];try{L=JSON.parse(dcStore.get('board')||'[]');}catch(e){}if(!L.some(x=>x.id===d.id))L.push({name:dcName(d.name),score:Math.max(0,Math.round(+d.score||0)),key:d.key,budget:d.budget,id:d.id,at:Date.now()});
      L.sort((a,b)=>b.score-a.score);dcStore.put('board',JSON.stringify(L.slice(0,50)));return Promise.resolve({ok:true,scores:L.slice(0,20)});},
    board(){let L=[];try{L=JSON.parse(dcStore.get('board')||'[]');}catch(e){}return Promise.resolve({ok:true,scores:L.slice(0,20)});}},
  script:{every:1500,
    post:d=>dcFetch(SCORE_URL,{method:'POST',body:JSON.stringify({game:'dc',type:'relay',...d})}),
    info:room=>dcFetch(SCORE_URL+'?game=dc&room='+room),
    score:d=>dcFetch(SCORE_URL,{method:'POST',body:JSON.stringify({game:'dc',type:'score',...d})}),
    board:()=>dcFetch(SCORE_URL+'?game=dc&board=1')}};
function dcFetch(url,o){return Promise.race([fetch(url,o).then(r=>r.json()),new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),9000))]).catch(()=>({ok:false,error:'net'}));}

/* ----- State ----- */
const DC={on:false,role:null,room:null,net:null,netK:'script',cfg:null,id:'',ack:0,out:[],lastN:0,busy:false,timer:0,
  other:null,otherSeen:0,lastOk:0,them:false,meReady:false,themReady:false,started:false,ended:false,deb:null,
  tl:[],offs:[],lastT:-1,sent:'',sentAt:0,away:false,awayPaused:false,tPaused:false,card:null,tgt:null,opt:{tr:false,sec:0},
  snapKey:'',res:{},tab:'cards',pick:{role:'ce',mode:'versus',key:'storm',budget:12},msg:'',boardRes:null,submitted:false};
const dcRole2=r=>r==='ce'?'fs':'ce',dcMe=()=>DC.name||getName();// the name this tab joined with (two tabs in one browser share the saved name)
// one id per tab (sessionStorage), so two tabs in one browser are two players; a reload keeps it, to rejoin
function dcId(){let v='';try{v=sessionStorage.getItem('dc-id')||'';}catch(e){}if(!/^[a-z0-9]{6,20}$/.test(v)){v=Math.random().toString(36).slice(2,12).replace(/[^a-z0-9]/g,'x').padEnd(8,'0');try{sessionStorage.setItem('dc-id',v);}catch(e){}}return v;}
function dcSend(t,x){const n=DC.lastN=Math.max(DC.lastN+1,Date.now());DC.out.push({n,t,...(x||{})});}
const dcRoomCode=()=>{const A='BCDFGHJKLMNPQRSTVWXZ';let s='';for(let i=0;i<4;i++)s+=A[Math.floor(Math.random()*A.length)];return s;};
const dcUrl=room=>location.origin+location.pathname+'?dc='+room+(DC.netK==='local'?'&net=local':'');
const dcOff=()=>{let n=0;PIDS.forEach(p=>LF[p].forEach((v,i)=>[0,1].forEach(s=>{if(secFeed(p,i,s)===null)n+=custOf(p,i,s);})));return n;};

/* ----- Cards: what each can hit, whether it can be played now, and what it does (the control engineer's screen) ----- */
function dcLabel(x){const[t,id]=(x.k||'').split(':');
  if(x.c==='tx')return t==='tx'?`T${+id+1} at Blackout Canyon`:`${PR[id].name} 33/11 kV transformer`;
  if(x.c==='fd')return t==='fd'?`${PR[id].name} 33 kV feeder`:`${lfName(...lfP(id))} at ${PR[id.slice(0,2)].name}`;
  if(x.c==='ic')return ucfirst(devName('it:'+id));
  if(x.c==='rtu')return `${PR[id].name} RTU`;
  if(x.c==='sw')return ucfirst(devName(x.k));
  if(x.c==='gen')return t==='mg'?`Mobile generator ${id}`:id==='chp'?SV.chp.name:SV[id].name;
  return DC_CARDS[x.c].name;}
function dcTruth(x){const l=dcLabel(x);
  if(x.c==='fd')return `${x.tr?'Transient':'Permanent'} fault, ${l}${x.k.startsWith('lv:')?`, ${x.sec?'second':'first'} half`:''}`;
  const v={tx:'Trips',ic:'Cable fault',rtu:'Goes offline',sw:'Will fail to operate',gen:'Trips off'}[x.c];return v?`${l}: ${v.toLowerCase()}`:l;}
// the choices for a card: k for each target, and the options it takes
function dcTargets(c){const o=[];
  if(c==='tx'){[0,1,2].forEach(i=>o.push('tx:'+i));PIDS.forEach(p=>o.push('pt:'+p));}
  if(c==='fd'){PIDS.forEach(p=>{if(PR[p].fd)o.push('fd:'+p);LF[p].forEach((v,i)=>o.push('lv:'+p+i));});}
  if(c==='ic')ITIDS.forEach(k=>o.push('ic:'+k));
  if(c==='rtu')PIDS.forEach(p=>o.push('rtu:'+p));
  if(c==='gen'){if(!NOGEN()){o.push('as:wind','as:solar','as:chp');}(S.mgu||[]).forEach(u=>{if(u.conn)o.push('mg:'+u.n);});}
  return o;}
// a tap on the diagram, for a card: the target it means, or null
function dcFromSel(c,sel){if(!sel)return null;const[t,id]=sel.split(':');
  if(c==='tx'){if(t==='tx'||t==='pt')return sel;if(t==='cct')return 'tx:'+id;}
  if(c==='fd'){if(t==='bc'||t==='in')return PR[id]&&PR[id].fd?'fd:'+id:null;if(['lf','mid','nop'].includes(t))return 'lv:'+id;if(t==='mg'&&/\d$/.test(id))return 'lv:'+id;}
  if(c==='ic'&&t==='it')return 'ic:'+id;
  if(c==='rtu'){const p=t==='prim'?id:t==='as'&&id.startsWith('load_')?id.slice(5):siteOf(sel);return p&&PIDS.includes(p)?'rtu:'+p:null;}
  if(c==='sw')return isSw(sel)&&t!=='mg'?sel:null;
  if(c==='gen'&&t==='as'&&['wind','solar','chp'].includes(id))return sel;
  return null;}
// where a target is drawn, to light it up on the fault-setter's diagram
function dcSelOf(k){const[t,id]=(k||'').split(':');return t==='fd'?'bc:'+id:t==='lv'?'lf:'+id:t==='ic'?'it:'+id:t==='rtu'?'prim:'+id:k;}
function dcOutages(){let n=0;S.tx.forEach(t=>{if(t.out&&!t.out.ready&&t.out.kind==='fault')n++;});
  PIDS.forEach(p=>{const T=S.pt[p];if(T.fault&&!T.fault.ready)n++;const f=S.fd[p];if(f.fault&&!f.fault.ready&&!f.fault.planned)n++;LF[p].forEach((v,i)=>{if(S.lff[p][i])n++;});});
  ITIDS.forEach(k=>{const f=S.it[k].fault;if(f&&!f.ready)n++;});if(S.bb&&!S.bb.ready)n++;
  n+=(S.sched||[]).filter(f=>f.dc&&!f.done&&!f.tr&&!/^ar:/.test(f.k)).length;return n;}
// why a card can't be played now (null if it can). With no target, only the card itself is checked.
function dcCheck(x){const D=S.dc,C=DC_CARDS[x.c];if(!D||!C)return 'Unknown card.';
  if(S.ended)return 'The shift is over.';
  if(D.spent+C.cost>D.budget)return `Not enough budget left (${D.budget-D.spent} of ${D.budget}).`;
  if((D.cd[x.c]||0)>S.t)return `Ready again at ${fmtT(D.cd[x.c])}.`;
  const out=C.out&&!(x.c==='fd'&&x.tr);
  if(out&&x.k!==undefined&&dcOutages()>=DC_MAXOUT)return `Two outages are running already. Wait for one to be repaired.`;
  if(C.out&&x.k===undefined&&dcOutages()>=DC_MAXOUT&&x.c!=='fd')return `Two outages are running already.`;
  if(['crew','cold'].includes(x.c)){if(x.c==='cold'&&D.cold&&D.cold.to>S.t)return 'A cold snap is on already.';return null;}
  if(x.k===undefined)return null;
  const[t,id]=String(x.k).split(':');
  if(x.c==='tx'){if(t==='tx'){const T=S.tx[+id];if(!T)return 'Pick a transformer.';return T.out?`T${+id+1} is out already.`:null;}
    if(t==='pt'){if(!PIDS.includes(id))return 'Pick a transformer.';const T=S.pt[id];return T.fault?'That transformer is faulted already.':!T.closed?'That transformer is switched out already.':null;}return 'Pick a transformer.';}
  if(x.c==='fd'){if(t==='fd'){if(!PIDS.includes(id)||!PR[id].fd)return 'Pick a feeder.';const f=S.fd[id];if(f.fault)return 'That feeder is out already.';
      if(x.tr&&(!fdOn(id)||Math.abs(S.flows['bc:'+id]||0)<.5))return 'A transient fault needs the feeder in service and carrying load.';return null;}
    if(t==='lv'){const[p,i]=lfP(id);if(!PIDS.includes(p)||!(i>=0&&i<3))return 'Pick a feeder.';if(S.lff[p][i])return 'That feeder has a fault on it already.';
      if(x.tr&&!LF_OH[p][i])return 'That feeder is underground cable: faults on it are permanent.';
      const sec=x.sec?1:0;if(!srcDev(p,i,sec))return `The ${sec?'second':'first'} half of that feeder is off supply already.`;return null;}
    return 'Pick a feeder.';}
  if(x.c==='ic'){if(t!=='ic'||!ITIDS.includes(id))return 'Pick an interconnector.';return S.it[id].fault?'That interconnector is out already.':null;}
  if(x.c==='rtu'){if(t!=='rtu'||!PIDS.includes(id))return 'Pick a substation.';return commsOut(id)||(S.commsPlan||[]).some(c=>c.p===id&&!c.back&&c.to>S.t)?'That RTU is offline already.':null;}
  if(x.c==='sw'){if(!isSw(x.k)||t==='mg')return 'Pick a breaker or switch.';return D.fail[x.k]?'That switch is set to fail already.':null;}
  if(x.c==='gen'){if(t==='mg'){const u=(S.mgu||[]).find(u=>u.n===+id);return u&&u.conn?null:'That generator isn\'t connected.';}
    if(t!=='as'||!['wind','solar','chp'].includes(id)||NOGEN())return 'Pick a generator.';
    if(id==='chp')return S.fail.chp>S.t?'The CHP plant is out already.':null;
    const G=D.gens[id];if(G&&G.to>S.t)return 'It has tripped already.';const c=S.c||{};return (c[id]||0)<2?'It isn\'t generating much right now.':null;}
  return null;}
const DC_DUR={tx:[150,60],pt:[120,60],fd:[120,60],lv:[90,40],ic:[120,60]};
const dcDur=t=>{const d=DC_DUR[t];return d[0]+Math.round(Math.random()*d[1]);};
function dcCause(t,p,i){if(t==='tx')return pick(Math.random,['Transformer winding fault','Bushing flashover','Tap changer fault','Cable sealing end failure']);
  if(t==='pt')return pick(Math.random,PT_CAUSES);if(t==='lv')return pick(Math.random,LF_OH[p][i]?OH_CAUSES:CABLE_CAUSES);if(t==='ic')return pick(Math.random,CABLE_CAUSES);
  return pick(Math.random,S.sc.causes||FAULTS);}
// play a card on the control engineer's screen. Returns null, or why not.
function dcPlay(x){const D=S.dc;if(D.done[x.id])return D.done[x.id]===true?null:D.done[x.id];
  if(!S.running&&!S.ended)return 'The shift hasn\'t started yet.';
  const why=dcCheck(x);if(why){D.done[x.id]=why;return why;}
  const C=DC_CARDS[x.c],m=S.t,[t,id]=String(x.k||'').split(':'),dc=x.id;D.spent+=C.cost;D.cd[x.c]=m+C.cd;D.done[x.id]=true;
  if(x.c==='tx'||x.c==='ic')S.sched.push({k:t==='pt'?'pt:'+id:t==='tx'?'tx:'+id:'ic:'+id,m,dur:dcDur(t==='pt'?'pt':x.c),cause:dcCause(t==='pt'?'pt':x.c),done:false,dc});
  else if(x.c==='fd'){if(t==='fd')S.sched.push({k:(x.tr?'ar:':'fd:')+id,m,dur:dcDur('fd'),cause:dcCause('fd'),done:false,dc,tr:!!x.tr});
    else{const[p,i]=lfP(id);S.sched.push({k:'lv:'+id,m,sec:x.sec?1:0,tr:!!x.tr,dur:dcDur('lv'),cause:dcCause('lv',p,i),done:false,dc});}}
  else if(x.c==='rtu')S.commsPlan.push({p:id,from:m,to:m+DC_RTU_MIN,cause:pick(Math.random,['RTU power supply failure','Comms link down','RTU processor fault']),done:false,back:false,dc});
  else if(x.c==='sw')D.fail[x.k]=true;
  else if(x.c==='crew')D.delay=(D.delay||0)+1;
  else if(x.c==='cold'){D.cold={from:m,to:m+DC_COLD_MIN};const s=`The temperature is dropping fast: demand will run about 12% higher than forecast for the next hour, until about ${fmtT(m+DC_COLD_MIN)}.`;logE(m,s,'warn');queueAlert(s,'warn',false);play('warn');}
  else if(x.c==='gen'){const why0=pick(Math.random,['a protection trip','loss of mains protection operated','a control system fault']);
    if(t==='mg'){const u=S.mgu.find(u=>u.n===+id);u.conn=false;S.trips++;const sn=siteFn(u.site),s=`The ${mgName(u)} at ${sn} tripped (${why0}). The customers it was supplying are off.`;mark(m,'trip','Generator trip');logE(m,s,'alarm');alEv(m,'trip',`Mobile generator at ${sn}`,'mg:'+u.site,'tripped');queueAlert(s,'alarm',true);play('fault');}
    else if(id==='chp'){S.fail.chp=m+DC_GEN_MIN;const s=`${SV.chp.name} has tripped (${why0}) and won't respond until about ${fmtT(m+DC_GEN_MIN)}.`;mark(m,'fail',SV.chp.name);logE(m,s,'alarm');alEv(m,'trip',SV.chp.name,'as:chp','tripped');queueAlert(s,'alarm',true);play('warn');}
    else{D.gens[id]={from:m,to:m+DC_GEN_MIN};const P=PR[SV[id].prim].name,s=`${SV[id].name} has tripped off (${why0}). Its output is lost until about ${fmtT(m+DC_GEN_MIN)}, so the load at ${P} goes up.`;mark(m,'fail',SV[id].name);logE(m,s,'alarm');alEv(m,'trip',SV[id].name,'as:'+id,'tripped');queueAlert(s,'alarm',true);play('warn');}}
  const L={id:x.id,c:x.c,k:x.k||'',tr:!!x.tr,sec:x.sec?1:0,m,off0:dcOff(),truth:dcTruth(x)};D.played.push(L);
  DC.tl.push({m,k:'card',t:`${C.name}: ${L.truth}`});return null;}

/* ----- Snapshots: the shift without its history, generators of random numbers or scenario code ----- */
const DC_SKIP=new Set(['sc','N','rng2','rngE','rngC','full','hist','log','sched','marks','loss','lossOpen','chain','tipShown','plan']);
function dcSnap(){const o={};for(const k in S){if(DC_SKIP.has(k)||typeof S[k]==='function')continue;o[k]=S[k];}
  o.log=S.log.slice(0,24);o.dsched=S.sched.filter(f=>f.dc&&!f.done);o.key=S.key;o.seed=S.seed;
  o.dcx={run:DC.run,ce:dcMe(),room:DC.room,away:DC.away,tp:DC.tPaused,started:DC.started,offs:DC.offs.slice(-1)[0]||null};return JSON.stringify(o);}
// the fault-setter's copy: build the same shift locally (for the diagram), then lay each snapshot over it
function dcViewGame(key,seed){const m0=mode;mode='free';newGame(key,{seed,dc:dcNewDc(DC.cfg)});mode=m0;S.mode='duel';GFX.intro=true;DC.snapKey=key+'|'+seed;}
function dcView(js){let o;try{o=JSON.parse(js);}catch(e){return;}if(!o||!o.dc)return;
  if(DC.started&&!DC.ended&&o.dcx&&!o.dcx.started&&o.dcx.run!==DC.run){DC.started=false;DC.view=false;DC.meReady=false;DC.themReady=false;dcSend('ready',{on:false});
    dcToast('The control engineer\'s screen restarted, so the shift starts again.');dcWait();return;}
  if(DC.snapKey!==o.key+'|'+o.seed)dcViewGame(o.key,o.seed);
  const keep={sc:S.sc,N:S.N,rng2:S.rng2,rngE:S.rngE,rngC:S.rngC,full:S.full,hist:S.hist,marks:S.marks,loss:S.loss||[],lossOpen:{},chain:[],tipShown:{},plan:S.plan};
  const hid={};
  S=Object.assign(o,keep);S.sched=o.dsched||[];S.tele={};S.commsSnap={};S.qp=false;S.sel=null;
  PIDS.forEach(p=>LF[p].forEach((v,i)=>{const f=S.lff[p][i];if(f){if(!f.found)hid[p+i]=1;f.found=true;}}));DC.hid=hid;
  DC.ce=o.dcx||{};render(true);dcMark();dcPanel();}

/* ----- The loop: post what's waiting, take what comes back ----- */
function dcTick(){if(!DC.on||DC.busy)return;DC.busy=true;
  const ce=DC.role==='ce',body={room:DC.room,role:DC.role,id:DC.id,name:dcMe(),ack:DC.ack,msgs:DC.out.slice(0,20)};
  if(DC.mine&&!DC.cfgSent)body.cfg=DC.cfg;
  if(ce&&S&&S.dc){if(S.t!==DC.lastT){DC.lastT=S.t;DC.offs.push([S.t,dcOff()]);if(DC.offs.length>2000)DC.offs.splice(0,500);}
    const sn=dcSnap();if(sn!==DC.sent||Date.now()-DC.sentAt>5000){body.snap=sn;}}
  const sentN=body.msgs.length?body.msgs[body.msgs.length-1].n:0,sn=body.snap;
  DC.net.post(body).then(r=>{DC.busy=false;if(!DC.on)return;
    if(!r||!r.ok){if(r&&r.error==='taken'){dcFail(`Someone else is already playing as the ${DC_ROLE[DC.role].toLowerCase()} in room ${DC.room}.`);return;}dcPresence(null);return;}
    DC.lastOk=Date.now();if(body.cfg)DC.cfgSent=true;
    if(sentN)DC.out=DC.out.filter(x=>x.n>sentN);if(sn){DC.sent=sn;DC.sentAt=Date.now();}
    if(r.cfg&&!DC.cfg)DC.cfg=r.cfg;
    const O=r.other;if(O){DC.otherName=O.name||'';(O.msgs||[]).forEach(x=>{if(x.n>DC.ack){DC.ack=x.n;dcMsg(x);}});try{sessionStorage.setItem('dc-ack-'+DC.room+DC.role,String(DC.ack));}catch(e){}}
    dcPresence(O?r.now-O.seen:null);
    if(!ce&&r.snap&&r.snap!==DC.lastSnap){DC.lastSnap=r.snap;if(DC.started||DC.view)dcView(r.snap);}
    if(!DC.started)dcLobbyRender();}).catch(()=>{DC.busy=false;dcPresence(null);});}
function dcPresence(age){const here=age!==null&&age<DC_AWAY,was=DC.them;DC.them=here;
  const lost=Date.now()-DC.lastOk>DC_AWAY;DC.away=DC.started&&!DC.ended&&(!here||lost);
  if(DC.role==='ce'&&S&&DC.started&&!S.ended){
    if(DC.away&&S.running&&!S.paused){S.paused=true;acc=0;DC.awayPaused=true;render(true);}
    if(!DC.away&&DC.awayPaused){DC.awayPaused=false;if(!DC.tPaused){S.paused=false;acc=0;}render(true);}}
  if(was!==here&&!DC.started)dcLobbyRender();dcBar();if(DC.role==='fs')dcPanel();}
function dcFail(t){DC.on=false;clearInterval(DC.timer);DC.msg=t;dcLobby();}
function dcMsg(x){const ce=DC.role==='ce';
  if(x.t==='ready'){DC.themReady=!!x.on;if(ce)dcMaybeStart();dcLobbyRender();return;}
  if(ce){
    if(x.t==='card'){const why=dcPlay(x);dcSend('res',{id:x.id,ok:!why,why:why||'',m:S.t});render(true);return;}
    if(x.t==='pause'&&DC.cfg.mode==='trainer'&&S.running&&!S.ended){DC.tPaused=true;S.paused=true;acc=0;DC.tl.push({m:S.t,k:'pause',t:'The trainer paused the shift.'});dcBar('The trainer has paused the shift.');render(true);return;}
    if(x.t==='resume'&&DC.cfg.mode==='trainer'&&DC.tPaused){DC.tPaused=false;if(!DC.awayPaused){S.paused=false;acc=0;}DC.tl.push({m:S.t,k:'pause',t:'The trainer resumed the shift.'});dcBar('');render(true);return;}
    if(x.t==='note'&&DC.cfg.mode==='trainer'){const t=String(x.text||'').slice(0,300);if(!t)return;DC.tl.push({m:S.t,k:'note',t});dcBar('Trainer\'s note: '+t,8000);return;}
    if(x.t==='again'){dcAgain(false);return;}
    return;}
  if(x.t==='start'){DC.started=true;DC.view=true;DC.run=x.run;$('overlay').hidden=true;if(DC.lastSnap)dcView(DC.lastSnap);dcPanel();return;}
  if(x.t==='res'){DC.res[x.id]=x;if(!x.ok)dcToast(x.why||'That card couldn\'t be played.');dcPanel();return;}
  if(x.t==='end'){DC.ended=true;DC.deb=x.deb;dcDebrief();return;}
  if(x.t==='again'){DC.ended=false;DC.deb=null;DC.started=false;DC.meReady=false;DC.themReady=false;DC.cfg=x.cfg||DC.cfg;DC.lastSnap='';DC.snapKey='';dcWait();return;}}

/* ----- Starting: the lobby, the waiting room, both ready ----- */
function dcNewDc(cfg){return{g:cfg.g||1,mode:cfg.mode,budget:cfg.budget,spent:0,cd:{},played:[],fail:{},delay:0,cold:null,gens:{},done:{}};}
function dcGame(){const c=DC.cfg,m0=mode;mode='free';newGame(c.key,{seed:c.seed,dc:dcNewDc(c)});mode=m0;S.mode='duel';DC.snapKey=c.key+'|'+c.seed;
  DC.tl=[];DC.offs=[];DC.lastT=-1;DC.sent='';DC.run=Math.random().toString(36).slice(2,8);}
function dcMaybeStart(){if(DC.role!=='ce'||DC.started||!DC.meReady||!DC.themReady)return;
  DC.started=true;DC.ended=false;dcSend('start',{run:DC.run});DC.tl.push({m:S.t,k:'ev',t:`Shift starts: ${S.sc.title}, ${DC_MODE[DC.cfg.mode]}, fault budget ${DC.cfg.budget}.`});begin();dcBar();}
function dcJoin(room,role,cfg,mine){DC.on=true;DC.room=room;DC.role=role;DC.cfg=cfg;DC.mine=!!mine;DC.cfgSent=false;DC.out=[];DC.started=false;DC.ended=false;DC.deb=null;
  DC.meReady=false;DC.themReady=false;DC.res={};DC.lastSnap='';DC.view=false;DC.submitted=false;
  try{DC.ack=+sessionStorage.getItem('dc-ack-'+room+role)||0;}catch(e){DC.ack=0;}
  document.documentElement.classList.toggle('dc-ce',role==='ce');document.documentElement.classList.toggle('dc-fs',role==='fs');
  DC_HOOK=role==='ce'?dcHook:null;DC_VIEW=role==='fs';tipsOn=role==='ce'&&tipsOn;
  try{history.replaceState(null,'','?dc='+room+(DC.netK==='local'?'&net=local':''));}catch(e){}
  if(role==='ce')dcGame();else dcViewGame(cfg.key,cfg.seed);
  dcSend('hello');clearInterval(DC.timer);DC.timer=setInterval(dcTick,DC.net.every);dcTick();dcWait();dcPanel();dcBar();}
function dcCreate(){const P=DC.pick,name=dcName(($('dcName')||{}).value||getName());if(!name){dcSay('Type your name first.');return;}saveName(name);DC.name=name;
  const cfg=dcCfgClean({key:P.key,seed:(Math.random()*2**31)|0,mode:P.mode,budget:P.budget,first:P.role,g:1},DC.id);dcJoin(dcRoomCode(),P.role,cfg,true);}
function dcTryJoin(){const room=String(($('dcCode')||{}).value||'').toUpperCase().replace(/[^A-Z]/g,''),name=dcName(($('dcName')||{}).value||getName());
  if(!name){dcSay('Type your name first.');return;}if(room.length!==4){dcSay('The room code is 4 letters.');return;}saveName(name);DC.name=name;dcSay('Looking for room '+room+'…');
  DC.net.info(room).then(r=>{if(!r||!r.ok){dcSay(r&&r.error==='net'?'Couldn\'t reach the game server. Check the connection and try again.':'No room with that code.');return;}
    if(!r.cfg){dcSay('No game in room '+room+'. Check the code.');return;}
    const now=r.now,free=k=>!r[k]||r[k].id===DC.id||now-r[k].seen>=DC_TAKEN;
    const mine=['ce','fs'].find(k=>r[k]&&r[k].id===DC.id),role=mine||(free(dcRole2(r.cfg.first))?dcRole2(r.cfg.first):free(r.cfg.first)?r.cfg.first:null);
    if(!role){dcSay('Room '+room+' already has two players.');return;}
    dcJoin(room,role,r.cfg,r.cfg.by===DC.id);});}
function dcSay(t){DC.msg=t;const e=$('dcMsg');if(e)e.textContent=t;}
function dcReady(){DC.meReady=!DC.meReady;dcSend('ready',{on:DC.meReady});dcMaybeStart();dcLobbyRender();}
// after the debrief: same room, same roles, a new shift (the control engineer's screen starts it)
function dcAgain(local){if(DC.role!=='ce'){dcSend('again');dcToast('Asked the control engineer for another shift.');return;}
  DC.cfg={...DC.cfg,seed:(Math.random()*2**31)|0,g:(DC.cfg.g||1)+1};if(DC.mine)DC.cfgSent=false;
  DC.started=false;DC.ended=false;DC.deb=null;DC.meReady=false;DC.themReady=false;dcGame();dcSend('again',{cfg:DC.cfg});dcWait();}

/* ----- The control engineer's side: hooks from the game ----- */
function dcHook(ev,m,text,lvl){
  if(ev==='log'){if(!DC.started||S.silent)return;const act=lvl==='info'&&/^(Operating|Crew \d+ (sent|is collecting))/.test(text);DC.tl.push({m,k:act?'act':lvl==='alarm'?'alarm':'ev',t:text});if(DC.tl.length>600)DC.tl.splice(1,100);return;}
  if(ev==='end'){if(!DC.started)return false;DC.ended=true;DC.offs.push([S.t,dcOff()]);DC.deb=dcFit(dcMakeDeb());dcSend('end',{deb:DC.deb});dcTick();dcDebrief();return true;}
  return false;}
function dcFsScore(){const C=S.cust,parts={cml:Math.round((C.cml||0)/DC_FS_PTS.cml),tx:(S.txLost||0)*DC_FS_PTS.tx,inc:S.incidents*DC_FS_PTS.inc,lost:S.lost?DC_FS_PTS.lost:0};
  return{total:Object.values(parts).reduce((a,b)=>a+b,0),parts};}
function dcMakeDeb(){const D=S.dc,F=S.final||{},offs=DC.offs;
  const cards=D.played.map(p=>{let peak=p.off0,back=null;for(const[m,n]of offs){if(m<p.m)continue;if(n>peak)peak=n;if(m>p.m+1&&n<=p.off0&&back===null&&peak>p.off0){back=m;break;}}
    return{m:p.m,c:p.c,name:DC_CARDS[p.c].name,truth:p.truth,hit:peak-p.off0,back:back!==null?back-p.m:null};});
  return{v:1,room:DC.room,mode:DC.cfg.mode,key:S.key,title:S.sc.title,budget:D.budget,spent:D.spent,ce:dcMe(),fs:DC.otherName||'',
    end:S.lost?S.lost.m:S.t,lost:!!S.lost,start:START,
    ceScore:{total:F.total||0,grade:F.grade||''},fsScore:DC.cfg.mode==='versus'?dcFsScore():null,
    stats:{cml:Math.round(S.cust.cml||0),ci:Math.round(S.cust.ci||0),txLost:S.txLost||0,inc:S.incidents,risk:S.insecureMin},
    cards,tl:DC.tl.slice(-400).map(e=>({m:e.m,k:e.k,t:clip(String(e.t),420)}))};}
// the debrief goes to the fault-setter as one message: keep it under the relay's limit by dropping the oldest lines
function dcFit(D){while(JSON.stringify(D).length>72000&&D.tl.length>20)D.tl.splice(1,Math.ceil(D.tl.length/10));return D;}

/* ----- Screens ----- */
function dcCardsTable(){return `<table class="dc-tab"><thead><tr><th>Card</th><th>What it does</th><th>Cost</th><th>Cooldown</th></tr></thead><tbody>${DC_ORDER.map(c=>{const C=DC_CARDS[c];return `<tr><td><b>${C.name}</b></td><td>${C.d}</td><td>${C.cost}</td><td>${C.cd} min</td></tr>`;}).join('')}</tbody></table>`;}
const dcSeg=(k,opts,cur)=>`<div class="dc-seg" role="group">${opts.map(([v,l,s])=>`<button type="button" data-dc="${k}:${v}" aria-pressed="${String(v)===String(cur)}"><b>${l}</b>${s?`<span>${s}</span>`:''}</button>`).join('')}</div>`;
const dcTop=()=>`<div class="st-top"><div class="st-logo"><svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22" fill="#0B1F3A" stroke="#FFD23F" stroke-width="2"/><circle cx="50" cy="50" r="38" fill="none" stroke="#FFD23F" stroke-width="5"/><path d="M56 20 L32 55 H47 L42 80 L68 45 H53 L60 20 Z" fill="#FFD23F"/></svg><span>Watts <b>Up</b></span></div>
  <a class="st-all" href="${location.pathname}" target="_top"><b>Losing Control</b><span>One player, the normal game</span></a></div>`;
function dcLobby(){const P=DC.pick;$('overlay').classList.add('start-ov');$('overlay').hidden=false;
  $('sheet').innerHTML=`${dcTop()}<div class="dc-lobby">
  <p class="st-eye">Losing Control · Two players</p><h2 class="st-h">Dual <span>Circuit</span></h2>
  <p class="st-lede">One of you runs the Blackout Canyon control room. The other sets the faults from a second screen, and sees everything the control engineer can't: where each fault really is, and what's about to go wrong.</p>
  <label class="dc-name">Your name <input id="dcName" maxlength="16" autocomplete="nickname" value="${esc(getName())}"></label>
  <p class="dc-msg" id="dcMsg" role="status">${esc(DC.msg||'')}</p>
  <div class="dc-cols"><section class="dc-box"><h3>Start a game</h3>
    <p class="dc-q">I'll play as</p>${dcSeg('role',[['ce','Control engineer','Run the shift'],['fs','Fault-setter','Play the cards']],P.role)}
    <p class="dc-q">Mode</p>${dcSeg('mode',[['versus','Versus','The fault-setter scores customer minutes lost'],['trainer','Trainer','No score: pause, notes and a debrief']],P.mode)}
    <p class="dc-q">Shift</p>${dcSeg('key',DC_SHIFTS.map(k=>[k,SCENARIOS[k].title,SCENARIOS[k].when]),P.key)}
    <p class="dc-q">Fault budget</p>${dcSeg('budget',Object.entries(DC_BUDGETS).map(([v,l])=>[v,l,v+' points']),P.budget)}
    <button type="button" class="btn primary big" data-dc="create">Create a room</button></section>
  <section class="dc-box"><h3>Join a game</h3><p>Got a room code from the other player? Type it here, or scan their QR code.</p>
    <div class="dc-join"><input id="dcCode" maxlength="4" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD" aria-label="Room code" value="${esc(DC.joinCode||'')}"><button type="button" class="btn primary" data-dc="join">Join</button></div>
    ${DC.netK==='local'?'<p class="fine">Two-tab test mode: both players in this browser, no server.</p>':''}</section></div>
  <details class="rules-d"><summary>How Dual Circuit works</summary><ul class="rules">
    <li>The <b>control engineer</b> plays a normal Losing Control shift. There are no random faults: everything that goes wrong comes from the fault-setter.</li>
    <li>The <b>fault-setter</b> sees the same network, plus the truth: which half of a feeder is really faulted, whether a fault is transient, and what's about to happen. They play cards from a budget for the shift. Each card has a cost and a cooldown, and no more than ${DC_MAXOUT} outages can run at once.</li>
    <li><b>Versus:</b> the fault-setter scores the customer minutes lost (1 point per ${DC_FS_PTS.cml}), ${DC_FS_PTS.tx} for each transformer that trips on overload, ${DC_FS_PTS.inc} for each switching incident and ${DC_FS_PTS.lost} if Blackout Canyon is lost. The control engineer scores as normal. <b>Trainer:</b> no score for the fault-setter, who can pause the shift and add notes to the debrief.</li>
    <li>If either player drops out, the shift pauses until they're back. Rejoin with the same room code.</li></ul>${dcCardsTable()}</details></div>`;
  const n=$('dcName');if(n)n.addEventListener('change',()=>{const v=dcName(n.value);if(v)saveName(v);});
  const c=$('dcCode');if(c)c.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();dcTryJoin();}});}
function dcQr(){if(window.qrcode){dcQrDraw();return;}if($('dcQrLib'))return;const s=document.createElement('script');s.id='dcQrLib';s.src='dc-qr.js';s.onload=dcQrDraw;document.head.appendChild(s);}
function dcQrDraw(){const box=$('dcQr');if(!box||!window.qrcode||!DC.room)return;try{const q=window.qrcode(0,'M');q.addData(dcUrl(DC.room));q.make();box.innerHTML=q.createSvgTag({cellSize:4,margin:2,scalable:true});}catch(e){}}
function dcWait(){$('overlay').classList.add('start-ov');$('overlay').hidden=false;
  $('sheet').innerHTML=`${dcTop()}<div class="dc-lobby dc-wait"><p class="st-eye">Dual Circuit · ${esc(DC_MODE[DC.cfg.mode])}</p>
  <div class="dc-room"><div><p class="dc-q">Room code</p><p class="dc-code">${DC.room}</p><p class="dc-url">${esc(dcUrl(DC.room).replace(/^https?:\/\//,''))}</p>
    <p>The other player opens Losing Control's Dual Circuit page and types this code, or scans the QR code.</p></div><div class="dc-qr" id="dcQr" aria-label="QR code to join room ${DC.room}"></div></div>
  <div id="dcWho"></div>
  <p class="dc-msg" id="dcMsg" role="status"></p>
  <div class="go"><a class="btn" href="${location.pathname}?dc${DC.netK==='local'?'&net=local':''}" target="_top">Leave</a><button type="button" class="btn primary big" data-dc="ready" id="dcReadyBtn">I'm ready</button></div></div>`;
  dcLobbyRender();dcQr();}
function dcLobbyRender(){const w=$('dcWho');if(!w||DC.started)return;const c=DC.cfg,me=DC.role,th=dcRole2(me);
  const row=(r,name,here,ready,you)=>`<li class="${here?'on':''}"><span class="dc-dot" aria-hidden="true"></span><span><b>${DC_ROLE[r]}</b>${name?' · '+esc(name):''}${you?' (you)':''}</span><span class="dc-st">${!here?'Waiting to join…':ready?'Ready':'Getting ready'}</span></li>`;
  w.innerHTML=`<ul class="dc-who">${row(me,dcMe(),true,DC.meReady,true)}${row(th,DC.otherName,DC.them,DC.themReady,false)}</ul>
   <p class="dc-sum">${esc(SCENARIOS[c.key].title)} · ${esc(SCENARIOS[c.key].when)} · ${DC_MODE[c.mode]} · fault budget ${c.budget} (${DC_BUDGETS[c.budget]})</p>`;
  const b=$('dcReadyBtn');if(b){b.textContent=DC.meReady?'Not ready':'I\'m ready';b.classList.toggle('primary',!DC.meReady);}
  const m=$('dcMsg');if(m)m.textContent=!DC.them?'Waiting for the other player…':DC.meReady&&!DC.themReady?'Waiting for the other player to be ready…':!DC.meReady?'Press I\'m ready when you are.':'Starting…';}
// a line under the header: who you're playing, and why the shift is paused
let dcBarT=0,dcBarMsg='';
function dcBar(t,ms){let b=$('dcBar');if(!DC.on){if(b)b.hidden=true;return;}
  if(!b){b=document.createElement('div');b.id='dcBar';b.className='dc-bar';b.setAttribute('role','status');const h=document.querySelector('header.bar');if(h)h.appendChild(b);else document.body.prepend(b);}
  if(t!==undefined){dcBarMsg=t;clearTimeout(dcBarT);if(ms)dcBarT=setTimeout(()=>{dcBarMsg='';dcBar();},ms);}
  const other=DC.otherName||DC_ROLE[dcRole2(DC.role)].toLowerCase(),vs=DC.cfg&&DC.cfg.mode==='trainer'?(DC.role==='ce'?`Trainer: ${esc(other)}`:`Training ${esc(other)}`):`Playing against ${esc(other)}`;
  const st=DC.away?(DC.role==='ce'?`The ${DC_ROLE.fs.toLowerCase()} has dropped out: the shift is paused until they're back (room ${DC.room}).`:`Waiting for the control engineer: the shift is paused until they're back.`):dcBarMsg;
  b.hidden=false;b.className='dc-bar'+(DC.away?' away':st?' note':'');
  b.innerHTML=`<span class="dc-b-t"><b>Dual Circuit</b> · ${DC_ROLE[DC.role]} · ${vs} · room ${DC.room}</span>${st?`<span class="dc-b-m">${esc(st)}</span>`:''}`;}
let dcToastT=0;function dcToast(t){let e=$('dcToast');if(!e){e=document.createElement('div');e.id='dcToast';e.className='dc-toast';e.setAttribute('role','status');document.body.appendChild(e);}e.textContent=t;e.hidden=false;clearTimeout(dcToastT);dcToastT=setTimeout(()=>{e.hidden=true;},4200);}

/* ----- The fault-setter's panel ----- */
function dcPanel(){if(!DC.on||DC.role!=='fs'||!S||!S.dc)return;let el=$('pDuel');
  if(!el){el=document.createElement('section');el.id='pDuel';el.className='panel p-duel';el.setAttribute('aria-label','Fault-setter');const d=document.querySelector('main.desk .col-r')||document.querySelector('main.desk');if(d)d.prepend(el);else document.body.appendChild(el);
    el.innerHTML=`<div class="dc-p-head"></div><div class="dc-tabs" role="tablist"><button type="button" role="tab" data-dc="tab:cards">Cards</button><button type="button" role="tab" data-dc="tab:truth">Truth</button><button type="button" role="tab" data-dc="tab:feed">Feed</button></div>
      <div class="dc-p-body"></div><div class="dc-trainer" hidden><button type="button" class="btn" data-dc="pause"></button><form class="dc-note" data-dc-note><input id="dcNote" maxlength="300" placeholder="Add a note to the debrief" aria-label="Note for the debrief"><button type="submit" class="btn">Add note</button></form></div>`;
    el.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const i=$('dcNote'),t=i.value.trim();if(!t)return;dcSend('note',{text:t});i.value='';dcToast('Note added to the debrief.');});}
  const D=S.dc,left=D.budget-D.spent,vs=D.mode==='versus',sc=vs?dcFsScore():null,outs=dcOutages();
  el.querySelector('.dc-p-head').innerHTML=`<div class="dc-pips" aria-label="Budget: ${left} of ${D.budget} left">${Array.from({length:D.budget},(_,i)=>`<i class="${i<left?'on':''}"></i>`).join('')}</div>
    <p class="dc-stat"><b>${left}</b> of ${D.budget} left · outages <b>${outs}</b>/${DC_MAXOUT}${vs?` · your score <b>${nf(sc.total)}</b>`:''}${DC.away||!DC.them?` · <span class="dc-warn">${DC.away?'shift paused':'waiting'}</span>`:S.paused&&S.running?' · <span class="dc-warn">paused</span>':''}</p>`;
  el.querySelectorAll('[data-dc^="tab:"]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.dc==='tab:'+DC.tab)));
  const tr=el.querySelector('.dc-trainer');tr.hidden=D.mode!=='trainer';if(!tr.hidden){const pb=tr.querySelector('[data-dc="pause"]');pb.textContent=DC.ce&&DC.ce.tp?'Resume the shift':'Pause the shift';}
  const body=el.querySelector('.dc-p-body'),h=DC.tab==='truth'?dcTruthHtml():DC.tab==='feed'?dcFeedHtml():dcHandHtml();
  if(body.dataset.h!==h){body.dataset.h=h;body.innerHTML=h;}
  el.classList.toggle('picking',!!DC.card);}
function dcHandHtml(){const D=S.dc;
  if(DC.card){const c=DC.card,C=DC_CARDS[c],k=DC.tgt,x={c,k:k||undefined,tr:DC.opt.tr,sec:DC.opt.sec},why=dcCheck(x),ts=dcTargets(c),needT=!['crew','cold'].includes(c);
    const isLv=k&&k.startsWith('lv:'),isFd=c==='fd'&&k;const ok=!why&&(!needT||k);
    const opts=c==='fd'?`<div class="dc-opts">${dcSeg('tr',[['0','Permanent'],['1','Transient']],DC.opt.tr?1:0)}${!k||isLv?dcSeg('sec',[['0','First half (11 kV)'],['1','Second half (11 kV)']],DC.opt.sec):''}</div>`:'';
    return `<div class="dc-play"><p class="dc-pl-h"><b>${C.name}</b> <span class="dc-cost">${C.cost}</span></p><p class="dc-pl-d">${C.d}</p>
      ${needT?`<p class="dc-q">${k?'Target: <b>'+esc(dcLabel(x))+'</b>':c==='sw'?'Tap the breaker or switch on the diagram.':'Tap the target on the diagram, or pick one:'}</p>`:''}
      ${opts}
      ${needT&&ts.length?`<div class="dc-tg">${ts.map(t=>{const w=dcCheck({c,k:t,tr:DC.opt.tr,sec:DC.opt.sec});return `<button type="button" data-dc="tgt:${t}" aria-pressed="${t===k}"${w?` class="no" title="${esc(w)}"`:''}>${esc(dcLabel({c,k:t}))}</button>`;}).join('')}</div>`:''}${why&&(k||!needT)?`<p class="dc-why">${esc(why)}</p>`:''}
      <div class="dc-go"><button type="button" class="btn" data-dc="cancel">Cancel</button><button type="button" class="btn primary" data-dc="play"${ok?'':' disabled'}>Play card</button></div></div>`;}
  const pend=Object.values(DC.res);
  return `<div class="dc-hand">${DC_ORDER.map(c=>{const C=DC_CARDS[c],why=dcCheck({c}),cd=(D.cd[c]||0)>S.t;
    return `<button type="button" class="dc-card${why?' no':''}" data-dc="card:${c}"${why?` aria-disabled="true" title="${esc(why)}"`:''}><span class="dc-c-top"><b>${C.name}</b><span class="dc-cost" aria-label="cost ${C.cost}">${C.cost}</span></span><span class="dc-c-d">${C.d}</span><span class="dc-c-st">${cd?'Ready at '+fmtT(D.cd[c]):why?esc(why):'Ready'} · ${C.cd} min cooldown</span></button>`;}).join('')}</div>
    ${D.played.length?`<p class="dc-q">Played</p><ol class="dc-played">${D.played.slice().reverse().map(p=>`<li><span class="dc-t">${fmtT(p.m)}</span> ${esc(DC_CARDS[p.c].name)}: ${esc(p.truth)}</li>`).join('')}</ol>`:''}`;}
function dcTruthHtml(){const o=[];
  (S.sched||[]).forEach(f=>o.push(`<li class="soon"><b>Next minute</b> · ${esc(f.k.startsWith('lv:')?`${f.tr?'Transient':'Permanent'} fault, ${lfName(...lfP(f.k.slice(3)))}, ${f.sec?'second':'first'} half`:f.k)}</li>`));
  PIDS.forEach(p=>LF[p].forEach((v,i)=>{const f=S.lff[p][i];if(!f)return;o.push(`<li class="${DC.hid[p+i]?'hid':''}"><b>${esc(lfName(p,i))}</b> at ${esc(PR[p].name)}: fault in the <b>${f.sec?'second':'first'} half</b>${DC.hid[p+i]?' · the control engineer hasn\'t found it yet':f.until?' · repair due '+fmtT(f.until):' · found, waiting for a permit'}</li>`);}));
  S.tx.forEach((t,i)=>{if(t.out&&!t.out.ready&&t.out.kind!=='open')o.push(`<li><b>T${i+1}</b> out: ${esc(t.out.label||'')} · back ${fmtT(t.out.until)}</li>`);});
  PIDS.forEach(p=>{const T=S.pt[p].fault;if(T&&!T.ready)o.push(`<li><b>${esc(PR[p].name)} transformer</b> faulted · repair due ${fmtT(T.until)}</li>`);const f=S.fd[p].fault;if(f&&!f.ready)o.push(`<li><b>${esc(PR[p].name)} 33 kV feeder</b> ${f.planned?'out for planned work':'faulted'} · back ${fmtT(f.until)}</li>`);if(commsOut(p))o.push(`<li><b>${esc(PR[p].name)} RTU</b> offline until ${fmtT(S.comms[p].until)}: the control engineer can't see it</li>`);});
  ITIDS.forEach(k=>{const f=S.it[k].fault;if(f&&!f.ready)o.push(`<li><b>${esc(ucfirst(devName('it:'+k)))}</b> faulted · repair due ${fmtT(f.until)}</li>`);});
  Object.keys(S.dc.fail||{}).forEach(k=>o.push(`<li class="trap"><b>${esc(ucfirst(devName(k)))}</b> will fail next time it's operated</li>`));
  if(S.dc.delay)o.push(`<li class="trap">The next crew sent out will be 20 minutes late</li>`);
  if(S.dc.cold&&S.dc.cold.to>S.t)o.push(`<li>Cold snap until ${fmtT(S.dc.cold.to)}</li>`);
  Object.entries(S.dc.gens||{}).forEach(([id,G])=>{if(G.to>S.t)o.push(`<li>${esc(SV[id].name)} off until ${fmtT(G.to)}</li>`);});
  return `<p class="dc-q">What only you can see</p>${o.length?`<ul class="dc-truth">${o.join('')}</ul>`:'<p class="dc-none">Nothing wrong yet. Play a card.</p>'}
    <p class="dc-q">Customers off now: <b>${nf(dcOff())}</b> · customer minutes lost: <b>${nf(Math.round(S.cust.cml||0))}</b></p>`;}
function dcFeedHtml(){const L=S.log||[];return `<p class="dc-q">The control engineer's log</p><ol class="dc-feed">${L.map(e=>`<li class="${e.lvl||''}"><span class="dc-t">${fmtT(e.m)}</span> ${esc(e.text)}</li>`).join('')}</ol>`;}
// light up the card's target on the diagram
function dcMark(){const svg=$('mimic');if(!svg)return;svg.querySelectorAll('.dc-tgt').forEach(e=>e.classList.remove('dc-tgt'));if(!DC.tgt)return;
  const h=svg.querySelector(`.hit[data-sel="${dcSelOf(DC.tgt)}"]`);if(h)h.classList.add('dc-tgt');}
function dcPick(sel){if(!DC.card)return false;const k=dcFromSel(DC.card,sel);if(!k){dcToast(DC.card==='sw'?'Tap a breaker or switch.':'That isn\'t a target for this card.');return true;}
  DC.tgt=k;dcMark();dcPanel();return true;}
// the fault-setter's diagram only picks targets: no switching, no pop-ups
function dcViewClick(e){if(!DC.on||DC.role!=='fs'||!DC_VIEW)return;const t=e.target;
  if(t.closest('#pDuel,#overlay,#dcToast,[data-zone],#zoomBtn,.zchips,#barMore,#cookie,#fbWrap,#zChips,.cookie'))return;
  if(t.closest('#mimic')){e.stopPropagation();e.preventDefault();let s=t.closest('[data-sel]');let sel=s?s.dataset.sel:null;
    if(!sel&&DC.card){const svg=$('mimic'),m=svg.getScreenCTM&&svg.getScreenCTM();if(m){const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;const q=pt.matrixTransform(m.inverse());let best=null,bd=40;
      Object.entries(SELBOX).forEach(([k,b])=>{if(!dcFromSel(DC.card,k))return;const d=Math.hypot(b[0]+b[2]/2-q.x,b[1]+b[3]/2-q.y);if(d<bd){bd=d;best=k;}});sel=best;}}
    if(sel)dcPick(sel);else if(!DC.card)dcToast('Pick a card first, then tap its target.');return;}
  if(t.closest('main.desk,header.bar .kpis')){e.stopPropagation();e.preventDefault();}}
function dcClick(e){const b=e.target.closest('[data-dc]');if(!b||!DC)return;const[a,v]=b.dataset.dc.split(/:(.*)/s);
  if(a==='role'||a==='mode'||a==='key'||a==='budget'){DC.pick[a]=a==='budget'?+v:v;const n=$('dcName');if(n&&dcName(n.value))saveName(dcName(n.value));const jc=$('dcCode');if(jc)DC.joinCode=jc.value;dcLobby();return;}
  if(a==='create'){dcCreate();return;}if(a==='join'){dcTryJoin();return;}if(a==='ready'){dcReady();return;}
  if(a==='tab'){DC.tab=v;dcPanel();return;}
  if(a==='card'){DC.tab='cards';if(b.getAttribute('aria-disabled')==='true'){dcToast(b.title||'You can\'t play that card now.');return;}DC.card=v;DC.tgt=null;DC.opt={tr:false,sec:0};const ts=dcTargets(v);dcMark();dcPanel();return;}
  if(a==='tgt'){DC.tgt=v;dcMark();dcPanel();return;}
  if(a==='tr'){DC.opt.tr=v==='1';dcPanel();return;}if(a==='sec'){DC.opt.sec=+v;dcPanel();return;}
  if(a==='cancel'){DC.card=null;DC.tgt=null;dcMark();dcPanel();return;}
  if(a==='play'){const x={c:DC.card,k:DC.tgt||undefined,tr:DC.opt.tr,sec:DC.opt.sec},why=dcCheck(x);if(why){dcToast(why);return;}
    const id='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);dcSend('card',{id,...x});DC.res[id]={id,pending:true};dcToast(`${DC_CARDS[x.c].name} played.`);
    DC.card=null;DC.tgt=null;dcMark();dcPanel();dcTick();return;}
  if(a==='pause'){if(DC.cfg.mode!=='trainer')return;dcSend(DC.ce&&DC.ce.tp?'resume':'pause');dcTick();return;}
  if(a==='again'){dcAgain();return;}
  if(a==='dl'){dcDownload();return;}
  if(a==='submit'){dcSubmit();return;}
  if(a==='filter'){DC.filter=v;dcDebrief();return;}}

/* ----- The debrief: one timeline for both players ----- */
const DC_K={card:'Card',act:'Action',alarm:'Alarm',ev:'Event',note:'Note',pause:'Pause'};
function dcDebHtml(D,full){const sc=SCENARIOS[D.key]||{},f=full?'all':DC.filter||'all';
  const head=D.lost?`Blackout Canyon was lost at ${fmtT(D.end)}`:`${esc(D.ce||'The control engineer')} kept Blackout Canyon on`;
  const tl=D.tl.filter(e=>f==='all'||e.k===f||(f==='act'&&e.k==='note'));
  return `<p class="st-eye">Dual Circuit · ${esc(DC_MODE[D.mode])} · room ${esc(D.room)} · ${esc(D.title)}</p><h2 class="dc-h">${head}</h2>
  <div class="dc-scores"><div><span>${DC_ROLE.ce}${D.ce?' · '+esc(D.ce):''}</span><b>${nf(D.ceScore.total)}</b><small>Grade ${esc(D.ceScore.grade)}</small></div>
    ${D.fsScore?`<div class="fs"><span>${DC_ROLE.fs}${D.fs?' · '+esc(D.fs):''}</span><b>${nf(D.fsScore.total)}</b><small>${nf(D.fsScore.parts.cml)} for customer minutes lost · ${nf(D.fsScore.parts.tx)} for transformers tripped · ${nf(D.fsScore.parts.inc)} for incidents${D.fsScore.parts.lost?' · '+nf(D.fsScore.parts.lost)+' for losing the site':''}</small></div>`:`<div class="fs"><span>Trainer${D.fs?' · '+esc(D.fs):''}</span><b>${D.cards.length}</b><small>cards played</small></div>`}</div>
  <dl class="dc-stats"><div><dt>Cards played</dt><dd>${D.cards.length} · ${D.spent} of ${D.budget} budget</dd></div><div><dt>Customer minutes lost</dt><dd>${nf(D.stats.cml)}</dd></div><div><dt>Customers interrupted</dt><dd>${nf(D.stats.ci)}</dd></div><div><dt>Transformers tripped on overload</dt><dd>${D.stats.txLost}</dd></div><div><dt>Switching incidents</dt><dd>${D.stats.inc}</dd></div><div><dt>Minutes at risk</dt><dd>${D.stats.risk}</dd></div></dl>
  ${D.cards.length?`<h3>The cards</h3><table class="dc-tab"><thead><tr><th>Time</th><th>Card</th><th>Customers off</th><th>All back after</th></tr></thead><tbody>${D.cards.map(c=>`<tr><td>${fmtT(c.m)}</td><td><b>${esc(c.name)}</b><br>${esc(c.truth)}</td><td>${c.hit>0?nf(c.hit):'None'}</td><td>${c.hit>0?(c.back!==null?c.back+' min':'Not by the end'):'–'}</td></tr>`).join('')}</tbody></table>`:''}
  <h3>Timeline</h3>${full?'':`<div class="dc-seg dc-filter" role="group" aria-label="Show">${[['all','Everything'],['card','Cards'],['act','Actions and notes'],['alarm','Alarms']].map(([k,l])=>`<button type="button" data-dc="filter:${k}" aria-pressed="${f===k}">${l}</button>`).join('')}</div>`}
  <ol class="dc-tl">${tl.map(e=>`<li class="k-${e.k}"><span class="dc-t">${fmtT(e.m)}</span><span class="dc-k">${DC_K[e.k]||''}</span><span>${esc(e.t)}</span></li>`).join('')||'<li>Nothing happened.</li>'}</ol>`;}
function dcDebrief(){const D=DC.deb;if(!D)return;$('overlay').classList.add('start-ov');$('overlay').hidden=false;
  const fs=DC.role==='fs'&&D.fsScore;
  $('sheet').innerHTML=`${dcTop()}<div class="dc-lobby dc-deb">${dcDebHtml(D)}
   ${fs?`<div class="dc-board"><h3>Fault-setter scoreboard</h3><div id="dcBoard">${DC.submitted?'':`<p>Put ${nf(D.fsScore.total)} on the board as <b>${esc(dcMe()||'you')}</b>?</p><button type="button" class="btn primary" data-dc="submit">Add my score</button>`}</div></div>`:''}
   <div class="go"><button type="button" class="btn" data-dc="dl">Download the debrief</button><button type="button" class="btn primary big" data-dc="again">Play another shift</button><a class="btn" href="${location.pathname}?dc${DC.netK==='local'?'&net=local':''}" target="_top">New room</a></div></div>`;
  if(DC.boardRes)dcBoardRender();}
function dcDownload(){const D=DC.deb;if(!D)return;const css='body{font:15px/1.45 system-ui,sans-serif;max-width:880px;margin:24px auto;padding:0 16px;color:#13233b}h2{margin:.2em 0}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccd;padding:6px;text-align:left;vertical-align:top}.dc-scores{display:flex;gap:24px}.dc-scores b{display:block;font-size:28px}.dc-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.dc-stats dt{font-size:12px;color:#556}.dc-stats dd{margin:0;font-weight:600}.dc-tl{list-style:none;padding:0}.dc-tl li{display:grid;grid-template-columns:52px 70px 1fr;gap:8px;padding:4px 0;border-bottom:1px solid #eef}.k-card{background:#fff4d6}.k-note{background:#e6f4ff}.k-alarm .dc-k{color:#b02a20}.dc-t{font-family:monospace}';
  const html=`<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>Dual Circuit debrief · room ${esc(D.room)}</title><style>${css}</style></head><body>${dcDebHtml(D,true)}<p style="color:#667;font-size:12px">Losing Control · Dual Circuit · Watts Up · www.wattsupelectricity.co.uk</p></body></html>`;
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));a.download=`dual-circuit-${D.room}-${todayUK()}.html`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);}catch(e){dcToast('Couldn\'t download here.');}}
function dcSubmit(){const D=DC.deb;if(!D||!D.fsScore||DC.submitted)return;const name=dcMe();if(!name){dcToast('Set your name in the lobby first.');return;}DC.submitted=true;
  const b=$('dcBoard');if(b)b.innerHTML='<p>Saving…</p>';
  DC.net.score({name,score:D.fsScore.total,key:D.key,budget:D.budget,cml:D.stats.cml,tx:D.stats.txLost,id:(D.room+(DC.cfg.g||1)+DC.id).toLowerCase().slice(0,24),site:location.hostname||'file'}).then(r=>{DC.boardRes=r&&r.ok?r:{ok:false};dcBoardRender();});}
function dcBoardRender(){const b=$('dcBoard'),r=DC.boardRes;if(!b||!r)return;if(!r.ok){b.innerHTML='<p>Couldn\'t reach the scoreboard. Try again later.</p>';DC.submitted=false;return;}
  b.innerHTML=`<ol class="dc-bd">${(r.scores||[]).map(s=>`<li${s.name===dcMe()?' class="me"':''}><span>${esc(s.name)}</span><span>${esc((SCENARIOS[s.key]||{}).title||'')} · ${esc(DC_BUDGETS[s.budget]||'')}</span><b>${nf(s.score)}</b></li>`).join('')}</ol>`;}

/* ----- Boot: ?dc opens the lobby, ?dc=ABCD joins room ABCD. &net=local: two tabs, no server. ----- */
function dcBoot(){if(GAME!=='cr')return false;const q=new URLSearchParams(location.search);if(!q.has('dc'))return false;
  DC.netK=q.get('net')==='local'||location.protocol==='file:'?'local':'script';DC.net=DC_NETS[DC.netK];DC.id=dcId();
  document.documentElement.classList.add('dc');document.title='Dual Circuit · Losing Control';
  addEventListener('click',dcViewClick,true);document.addEventListener('click',dcClick);
  const m0=mode;mode='free';newGame(DC_SHIFTS[0],{seed:1,dc:dcNewDc({mode:'versus',budget:12})});mode=m0;
  const room=String(q.get('dc')||'').toUpperCase();DC.joinCode=/^[A-Z]{4}$/.test(room)?room:'';dcLobby();
  if(DC.joinCode&&getName())dcTryJoin();
  return true;}
window.__dc={DC,core:dcCore,info:dcInfoCore,play:x=>dcPlay(x),check:x=>dcCheck(x),snap:()=>dcSnap(),view:js=>dcView(js),outages:()=>dcOutages(),tick:()=>dcTick(),
  targets:c=>dcTargets(c),fromSel:(c,s)=>dcFromSel(c,s),send:(t,x)=>dcSend(t,x),fsScore:()=>dcFsScore(),deb:()=>dcMakeDeb()};
