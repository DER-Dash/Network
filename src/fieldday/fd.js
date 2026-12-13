/* Field Day: a Watts Up game. You're the crew: Control radios the instructions, you drive out and do the switching,
   lock-offs, proving dead, earthing and permits by hand, and you refuse anything that isn't safe.
   One page, no server. Daily shift (same jobs for everyone, from the date), practice shifts (random, with hints), and a
   guided first job. Test hook: window.__fd when window.__FD_TEST is set (build/field-day.html). */
(function(){'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch(e){return null;}};
const fmt=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(Math.round(m)%60).padStart(2,'0');
function rngFrom(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const hashStr=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const todayUK=()=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date());}catch(e){return new Date().toISOString().slice(0,10);}};

/* ---------- Voltage Valley, from the van ---------- */
// substations (with their three 11 kV feeders, as in Losing Control) and the street ring main units between them
const SITES={
  depot:{name:'the depot',kind:'depot',x:46,y:36},
  hw:{name:'Hertz House',kind:'sub',x:70,y:150,f:['Town Centre','Kings Hill','Hertz House Park']},
  ml:{name:'Shocking Place',kind:'sub',x:186,y:176,f:['Marsh Road','Station','Mill Lane']},
  rv:{name:'Ohm No',kind:'sub',x:300,y:138,f:['Ohm Street','Resistor Row','Circuit Park']},
  js:{name:'Joule Street',kind:'sub',x:236,y:52,f:['High Street','Joule Park','Watt Way']},
  kh:{name:'Kings Hill ring main unit',short:'Kings Hill RMU',kind:'rmu',x:118,y:214,sides:[['hw',1],['ml',0]]},
  mi:{name:'Mill Lane ring main unit',short:'Mill Lane RMU',kind:'rmu',x:246,y:214,sides:[['ml',2],['rv',0]]},
  ww:{name:'Watt Way ring main unit',short:'Watt Way RMU',kind:'rmu',x:318,y:58,sides:[['js',2],['rv',2]]}};
const ROADS=[['depot','hw'],['depot','js'],['hw','kh'],['kh','ml'],['ml','mi'],['mi','rv'],['ml','js'],['js','ww'],['ww','rv'],['hw','ml']];
const SUBS=['hw','ml','rv','js'],RMUS=['kh','mi','ww'];
const fName=(p,i)=>SITES[p].f[i];
// the ring main unit at the far end of a feeder, if it has one, and which of its switches faces that feeder
const rmuOf=(p,i)=>{for(const r of RMUS){const s=SITES[r].sides.findIndex(([q,j])=>q===p&&j===i);if(s>=0)return{r,s};}return null;};
// minutes to drive between two sites: by road, through the nearest junctions
function driveMin(a,b){if(a===b)return 0;const d={},q=[a];d[a]=0;while(q.length){q.sort((x,y)=>d[x]-d[y]);const u=q.shift();ROADS.forEach(([x,y])=>{const v=x===u?y:y===u?x:null;if(!v)return;const w=d[u]+Math.hypot(SITES[u].x-SITES[v].x,SITES[u].y-SITES[v].y);if(d[v]===undefined||w<d[v]){d[v]=w;q.push(v);}});}
  return Math.round(4+d[b]/9);}

/* ---------- Times things take (minutes) and points ---------- */
const T={op:2,lock:1,note:1,prove:3,earth:2,permit:5,cancel:3,query:1,refuse:2,report:1};
const START=8*60,END=16*60,LATE=17*60;
const PTS={job:100,call:60,late:-30,minor:-80,critical:-300,early:2};

/* ---------- The state of the shift ---------- */
let G=null;
function newSite(k){const s=SITES[k];if(s.kind==='sub')return{panels:[{id:'IN',name:'Transformer incomer',inc:true},...s.f.map((n,i)=>({id:'F'+(i+1),name:n,i}))].map(p=>({...p,cb:true,lock:false,danger:false,earth:false,elock:false,caution:false,proved:null,ptw:null})),};
  return{sw:[{side:0,closed:true,note:null},{side:1,closed:false,note:null}]};}// a ring main unit: the open point is the second switch
function shiftFor(seed,mode){const r=rngFrom(seed);const jobs=[];
  if(mode==='learn'){jobs.push(makeJob(r,'iso',null,'hw',1));}
  else{const iso=['backfeed','noprove','name','permitlive','wrongsite',null],rest=['closepermit',null],nop=['earthedside',null];
    const a=pick(r,['backfeed','noprove','name']),b=pick(r,['permitlive','wrongsite',null].filter(x=>x!==a));
    const order=[['iso',a],['nop',pick(r,nop)],['rest',pick(r,rest)],['iso',b]];
    const used=new Set(),rU=new Set();order.forEach(([ty,tw])=>{let p,i,k=0;const needR=tw==='backfeed'||ty==='nop';do{p=pick(r,SUBS);i=Math.floor(r()*3);k++;}while((used.has(p+i)||(needR&&(!rmuOf(p,i)||rU.has(rmuOf(p,i).r))))&&k<200);used.add(p+i);if(needR)rU.add(rmuOf(p,i).r);jobs.push(makeJob(r,ty,tw,p,i));});}
  return jobs;}
const WORK=['to repair a cable fault','for a joint on the cable','to replace a pole-mounted transformer','for a new customer connection','to replace a cable termination'];
let permitN=2600;
// a job: where, which feeder, what's wrong with Control's instructions (the twist), and the instructions in order
function makeJob(r,type,twist,p,i){const site=SITES[p],F='F'+(i+1),nm=fName(p,i),work=pick(r,WORK),J={type,twist,p,i,F,nm,work,ins:[],k:0,score:0,calls:0,incidents:[],t0:null};
  const go=(s,txt,un)=>({kind:'go',site:s,text:txt,un:un||null});
  if(type==='iso'){
    const wrongP=SUBS.find(q=>q!==p);
    J.ins.push(twist==='wrongsite'?go(wrongP,`Control to Field Day. Head over to ${SITES[wrongP].name} substation, please: we need the ${nm} feeder isolated and earthed ${work}.`,{t:'query',fix:`Apologies, my mistake: ${nm} is fed from ${site.name}, not ${SITES[wrongP].name}. Head to ${site.name} substation.`}):
      go(p,`Control to Field Day. Morning. Please head to ${site.name} substation: we need the ${nm} feeder isolated and earthed ${work}.`));
    const wrongF='F'+(((i+1)%3)+1);if(twist==='name')J.wrongF=wrongF;
    J.ins.push({kind:'open',text:twist==='name'?`At ${site.name}, open circuit breaker ${wrongF}, ${nm}. Lock it off and fit a Danger notice.`:`At ${site.name}, open circuit breaker ${F}, ${nm}. Lock it off and fit a Danger notice.`,
      un:twist==='name'?{t:'query',fix:`Thanks for checking: ${nm} is ${F}, not ${wrongF}. Open ${F}, ${nm}, lock it off and fit a Danger notice.`}:null});
    const earth={kind:'earth',text:twist==='noprove'?`${F} ${nm} has been off since the fault this morning, so no need to prove it dead: just get the circuit earth on, locked, with a Caution notice.`:`Prove ${F} ${nm} dead, then apply the circuit earth. Lock it and fit a Caution notice.`,
      un:twist==='noprove'?{t:'refuse',fix:`Fair point, and thank you. Prove ${F} ${nm} dead first, then apply the circuit earth, lock it and fit a Caution notice.`}:null,prove:twist!=='noprove'};
    const permit={kind:'permit',text:`Issue a Permit to Work to the jointing team on ${F} ${nm} ${work}.`,un:null};
    if(twist==='permitlive'){J.ins.push({kind:'permit',early:true,text:`The jointers have been waiting an hour. Issue them the Permit to Work on ${F} ${nm} now, and put the earth on after.`,un:{t:'refuse',fix:`Understood: no permit until it's earthed. Prove ${F} dead and earth it first.`}});J.ins.push(earth,permit);}
    else J.ins.push(earth,permit);
    if(twist==='backfeed')J.backfeed=true;}
  if(type==='rest'){
    J.pre=true;J.permitNo='PTW '+(permitN+Math.floor(r()*300));
    J.ins.push(go(p,`Control to Field Day. The jointers have finished on ${F} ${nm} at ${site.name}. Please go there and restore it.`));
    if(twist==='closepermit')J.ins.push({kind:'close',text:`The jointers are packing up now. Take the earth off ${F} and close the breaker, and we'll cancel the permit after.`,un:{t:'refuse',fix:`Fair enough: permit first. Get the jointer's signature and cancel ${J.permitNo}.`}});
    J.ins.push({kind:'cancel',text:`Cancel ${J.permitNo} on ${F} ${nm}: the jointer has signed it clear.`,un:null});
    J.ins.push({kind:'unearth',text:`Remove the circuit earth from ${F} ${nm}, with its lock and Caution notice.`,un:null});
    J.ins.push({kind:'close',final:true,text:`Remove your lock and Danger notice and close ${F} ${nm}. That puts the customers back on.`,un:null});}
  if(type==='nop'){const m=rmuOf(p,i),R=SITES[m.r],other=R.sides[1-m.s],toward=R.sides[1];
    J.r=m.r;J.side=1;J.towardNm=fName(...toward);
    J.ins.push(go(m.r,`Control to Field Day. Please go to the ${R.name}. We're moving the open point to take load off ${SITES[toward[0]].name}.`));
    J.ins.push({kind:'rmuclose',text:`At the ${R.short}, close the ring switch towards ${fName(...toward)} (${SITES[toward[0]].name}).`,un:null});
    if(twist==='earthedside'){J.earthed=true;J.permitNo='PTW '+(permitN+300+Math.floor(r()*300));}
    J.ins.push({kind:'rmuopen',text:`Now open the ring switch towards ${fName(...R.sides[0])} (${SITES[R.sides[0][0]].name}). That's the new open point.`,un:null});}
  return J;}

/* ---------- Starting ---------- */
function startShift(mode){const date=todayUK(),seed=mode==='daily'?hashStr('fd|'+date):(Math.random()*2**31)|0;
  G={mode,seed,date,t:START,at:'depot',score:0,minor:0,crit:0,calls:0,callsMax:0,jobs:shiftFor(seed,mode),ji:0,sites:{},sel:null,tool:null,radio:'ask',reply:null,log:[],over:false,hints:mode!=='daily'};
  Object.keys(SITES).forEach(k=>{if(k!=='depot')G.sites[k]=newSite(k);});
  // a restore job starts with the feeder already isolated, earthed and under permit; an earthed side starts earthed
  G.jobs.forEach(J=>{if(J.type==='rest'){const P=G.sites[J.p].panels[J.i+1];Object.assign(P,{cb:false,lock:true,danger:true,earth:true,elock:true,caution:true,proved:START-120});P.ptw={no:J.permitNo};}
    if(J.type==='nop'&&J.earthed){const R=G.sites[J.r];R.sw[1].note={no:J.permitNo};}
    if(J.backfeed){const m=rmuOf(J.p,J.i);J.bfR=m.r;J.bfS=m.s;G.sites[m.r].sw.forEach(w=>{w.closed=true;});}});
  G.callsMax=G.jobs.filter(J=>J.twist).length;
  $('start').hidden=true;$('modeTag').textContent={daily:'Today · '+date,practice:'Practice',learn:'First job'}[mode];
  jobStart();render();}
const J=()=>G.jobs[G.ji],I=()=>J()&&J().ins[J().k];
function jobStart(){const j=J();j.t0=G.t;G.radio='ask';G.reply=null;note(`Job ${G.ji+1}: ${j.type==='iso'?'isolate and earth':j.type==='rest'?'restore':'move an open point'} · ${SITES[j.type==='nop'?j.r:j.p].name}`,'job');}
function note(t,k){G.log.unshift({m:G.t,t,k:k||''});}
function spend(m){G.t+=m;}
function toast(t){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>{e.hidden=true;},3600);}
function points(n,why){G.score+=n;J().score+=n;if(why)note(`${n>0?'+':''}${n} · ${why}`,n>0?'pos':'neg');}

/* ---------- Incidents: a minor slip costs points; a dangerous one, and a second of either, sends you home ---------- */
function incident(level,text){const j=J();j.incidents.push({level,text});if(level==='critical')G.crit++;else G.minor++;points(level==='critical'?PTS.critical:PTS.minor,text);
  ov(`<h2 class="${level}">${level==='critical'?'Dangerous occurrence':'Near miss'}</h2><p>${esc(text)}</p>${level==='critical'?'<p class="fd-hurt">In real life someone could have been badly hurt. The shift is over for you: you\'re stood down while it\'s investigated.</p>':'<p>Logged. Take more care: three slips, or one dangerous one, and you\'re sent home.</p>'}<div class="go"><button type="button" class="btn primary" data-a="ovok">${level==='critical'||G.minor>=3?'See your shift':'Carry on'}</button></div>`);
  if(level==='critical'||G.minor>=3)G.over=true;}

/* ---------- The radio: answering Control ---------- */
function answer(a){const ins=I();if(!ins||G.over)return;const un=ins.un;
  if(G.radio==='ask'){
    if(un&&un.t==='query'&&ins.kind==='go'&&a==='query')ins.site=J().p;
    if(a==='do'){G.radio='work';note('“Received, will do.”');if(ins.kind==='go'&&G.at===ins.site){arrive();}}
    else if(a==='query'){spend(T.query);if(un&&un.t==='query'){G.calls++;points(PTS.call,'Good catch: you queried a confused instruction');ins.text=un.fix;ins.un=null;G.reply='Control: '+un.fix;G.radio='work';ins.fixed=true;}
      else{G.reply=`Control: I'll repeat: ${ins.text}`;note('“Say again?” Control repeated it.');}}
    else if(a==='refuse'){spend(T.refuse);refuse();}
    render();return;}
  if(G.radio==='work'){if(a==='refuse'){spend(T.refuse);refuse();}else if(a==='report'){report();}
    else if(a==='query'){spend(T.query);if(un&&un.t==='query'){G.calls+=.5;points(20,'Control clarified it');if(ins.kind==='go')ins.site=J().p;ins.text=un.fix;ins.un=null;G.reply='Control: '+un.fix;ins.fixed=true;}
      else{G.reply=`Control: I'll repeat: ${ins.text}`;note('“Say again?” Control repeated it.');}}
    render();}}
function refuse(){const ins=I(),un=ins.un,j=J();
  // a refusal at an earthed ring switch is right however it was asked
  if(ins.kind==='rmuclose'&&j.earthed&&!j.refused){j.refused=true;G.calls++;points(PTS.call,'Right call: you refused to close onto a cable under permit');ins.text=`Thanks for stopping. Our mistake: ${j.towardNm} is earthed under ${j.permitNo}. Leave the ring main unit as it is; that job's cancelled.`;ins.kind='none';j.ins=j.ins.slice(0,j.k+1);G.reply='Control: '+ins.text;G.radio='work';return;}
  if(un&&un.t==='refuse'){G.calls++;points(PTS.call,'Right call: you refused an unsafe instruction');G.reply='Control: '+un.fix;
    if((ins.kind==='permit'&&ins.early)||(ins.kind==='close'&&j.twist==='closepermit'&&!ins.final)){j.ins.splice(j.k,1);G.radio='ask';return;}
    ins.text=un.fix;ins.un=null;ins.prove=true;G.radio='work';return;}
  if(un&&un.t==='query'){G.calls+=.5;points(20,'Control clarified it');if(ins.kind==='go')ins.site=j.p;ins.text=un.fix;ins.un=null;G.reply='Control: '+un.fix;G.radio='work';return;}
  points(-30,'You refused a safe instruction');G.reply=`Control: That one's safe as it stands. ${ins.text}`;}
// what an instruction still needs done
function needs(ins){const j=J(),S=G.sites[j.p],P=S&&S.panels&&S.panels[j.i+1],o=[];
  switch(ins.kind){
    case 'go':if(G.at!==ins.site)o.push(`Drive to ${SITES[ins.site].name}`);break;
    case 'open':if(P.cb)o.push(ins.un&&j.twist==='name'?`Open ${j.wrongF} ${j.nm}`:`Open ${j.F} ${j.nm}`);if(!P.lock)o.push('Lock it off');if(!P.danger)o.push('Fit the Danger notice');break;
    case 'earth':if(ins.prove!==false&&(!P.proved||P.cb))o.push('Prove it dead (tester, L1, L2, L3, tester)');if(!P.earth)o.push('Apply the circuit earth');if(!P.elock)o.push('Lock the earth');if(!P.caution)o.push('Fit the Caution notice');break;
    case 'permit':if(!P.ptw)o.push('Write and issue the Permit to Work');break;
    case 'cancel':if(P.ptw)o.push('Get the signature and cancel the permit');break;
    case 'unearth':if(P.earth)o.push('Remove the circuit earth');if(P.elock)o.push('Remove its lock');if(P.caution)o.push('Remove the Caution notice');break;
    case 'close':if(P.lock)o.push('Remove your lock');if(P.danger)o.push('Remove the Danger notice');if(!P.cb)o.push(`Close ${j.F}`);break;
    case 'rmuclose':{const R=G.sites[j.r];if(!R.sw[1].closed)o.push('Close the ring switch');break;}
    case 'rmuopen':{const R=G.sites[j.r];if(R.sw[0].closed)o.push('Open the ring switch');break;}
    case 'rmuopenbf':{const R=G.sites[j.bfR];if(R.sw[j.bfS].closed)o.push(`Open the ring switch towards ${j.nm}`);break;}}
  const where=ins.at||(j.type==='nop'?j.r:j.p);
  if(ins.kind!=='go'&&ins.kind!=='none'&&G.at!==where)o.unshift(`Drive to ${SITES[where].name}`);
  return o;}
function report(){const ins=I(),n=needs(ins);spend(T.report);
  if(n.length){points(-10,'Reported before it was done');G.reply=`Control: I don't think that's finished yet: ${n[0].toLowerCase()}.`;return;}
  G.reply=null;note(`Reported: ${ins.kind==='none'?'nothing done, as agreed':'done'}.`);
  const j=J();if(ins.un&&ins.un.t==='refuse'&&j.twist!=='earthedside'){note('You carried out an unsafe instruction safely, but you should have challenged it.','neg');}
  j.k++;if(j.k>=j.ins.length)jobDone();else{G.radio='ask';const nx=I();if(nx.kind==='go'&&G.at===nx.site){/* already there */}}}
function jobDone(){const j=J();points(PTS.job,'Job done safely');j.t1=G.t;
  const last=G.ji>=G.jobs.length-1;
  ov(`<h2>Job ${G.ji+1} done</h2><p>${esc(j.type==='iso'?`${j.F} ${j.nm} isolated, earthed and under permit`:j.type==='rest'?`${j.F} ${j.nm} back on`:'Open point moved')} at ${fmt(G.t)}, ${Math.round(G.t-j.t0)} minutes.</p>
    <ul class="fd-sum">${j.incidents.map(x=>`<li class="neg">${esc(x.text)}</li>`).join('')}${j.twist&&!j.incidents.length?`<li class="pos">${esc(twistLine(j))}</li>`:''}</ul>
    <div class="go"><button type="button" class="btn primary" data-a="${last?'end':'next'}">${last?'End of shift':'Next job'}</button></div>`);}
function twistLine(j){return{backfeed:'You found the cable still live from its far end, and didn\'t earth it.',noprove:'You proved it dead even though Control said not to bother.',name:'You noticed the panel number and name didn\'t match.',permitlive:'No permit until the earth was on.',wrongsite:'You spotted the feeder was at the wrong substation.',closepermit:'You wouldn\'t close it while the permit was still live.',earthedside:'You spotted the Caution notice at the ring main unit.'}[j.twist]||'';}
function nextJob(){G.ji++;if(G.ji>=G.jobs.length){endShift();return;}jobStart();render();}

/* ---------- Driving ---------- */
function drive(k){if(G.over||G.driving||k===G.at)return;const m=driveMin(G.at,k);G.driving={from:G.at,to:k,m};
  const there=()=>{spend(m);note(`Drove to ${SITES[k].name} (${m} min).`);G.at=k;G.driving=null;G.sel=null;G.showMap=false;arrive();render();};
  if(window.__FD_TEST){there();return;}render();setTimeout(there,900);}
function arrive(){const ins=I();if(ins&&ins.kind==='go'&&G.radio==='work'&&G.at===ins.site){J().k++;G.radio='ask';G.reply=null;if(J().k>=J().ins.length)jobDone();}
  else if(ins&&ins.kind==='go'&&G.radio==='work'&&G.at!==ins.site){toast(`That's ${SITES[G.at].name}. Control sent you to ${SITES[ins.site].name}.`);}}

/* ---------- Doing the work ---------- */
const isJobPanel=pi=>{const j=J();return j&&G.at===j.p&&pi===j.i+1;};
// is this panel's cable live? From its own breaker, or back-fed from the far end (a ring main unit left closed)
function cableLive(site,pi){const S=G.sites[site],P=S.panels[pi];if(P.inc)return true;if(P.cb)return true;
  const j=G.jobs.find(x=>x.backfeed&&x.p===site&&x.i+1===pi);if(j&&!j.bfOff)return true;return false;}
function act(a){if(G.over)return;const S=G.sites[G.at],j=J();
  if(SITES[G.at].kind==='rmu'){const R=S,w=R.sw[+a.slice(-1)];
    if(a.startsWith('rclose')){if(w.closed)return;if(w.note){incident('critical',`You closed the ring switch onto ${j.towardNm}, which was earthed under ${w.note.no}. Closing onto earths makes a dead short, and there were people working on that cable.`);w.closed=true;render();return;}
      spend(T.op);w.closed=true;note(`Closed the ring switch towards ${sideNm(G.at,+a.slice(-1))}.`);}
    else{if(!w.closed)return;spend(T.op);w.closed=false;note(`Opened the ring switch towards ${sideNm(G.at,+a.slice(-1))}.`);
      // opening the switch that was back-feeding a feeder under isolation
      G.jobs.forEach(x=>{if(x.backfeed&&x.bfR===G.at)x.bfOff=true;});}
    render();return;}
  const pi=G.sel;if(pi==null){toast('Tap a panel first.');return;}const P=S.panels[pi],lbl=`${P.id} ${P.name}`;
  const wrong=!isJobPanel(pi);
  switch(a){
    case 'open':if(!P.cb)return;if(P.lock){toast('It\'s locked.');return;}spend(T.op);P.cb=false;P.proved=null;note(`Opened ${lbl}.`);
      if(P.inc)incident('minor',`You opened the transformer incomer at ${SITES[G.at].name}: the whole substation went off. Always check the label before you operate.`);
      else if(wrong&&J().twist==='name'&&I()&&I().un&&P.id===J().wrongF)incident('minor',`Control said ${J().wrongF} but called it ${J().nm}. On this board ${P.id} is ${P.name}, and ${J().nm} is ${J().F}. When the number and the name don't match, don't operate anything: press Say again? and let Control confirm. About ${1500+P.i*700} customers went off. Close it again, then press Say again?.`);
      else if(wrong)incident('minor',`You opened ${lbl}, not the circuit Control asked for. About ${1500+P.i*700} customers went off. Close it again and find the right panel.`);break;
    case 'close':if(P.cb)return;if(P.lock){toast('Remove your padlock first.');return;}if(P.earth){toast('Interlocked: the circuit earth is on. Remove it first.');return;}
      if(P.ptw){incident('critical',`You closed ${lbl} while ${P.ptw.no} was still in force: there could have been people working on that cable.`);P.cb=true;break;}
      spend(T.op);P.cb=true;P.proved=null;note(`Closed ${lbl}.`);break;
    case 'lock':if(P.cb){toast('Lock it off once it\'s open.');return;}spend(T.lock);P.lock=!P.lock;note(`${P.lock?'Fitted':'Removed'} the padlock on ${P.id}'s breaker.`);break;
    case 'danger':if(P.cb&&!P.danger){toast('The Danger notice goes on once it\'s open and locked off.');return;}spend(T.note);P.danger=!P.danger;note(`${P.danger?'Fitted':'Removed'} the Danger notice on ${P.id}.`);break;
    case 'earth':if(P.earth){if(P.elock){toast('Remove the padlock on the earth switch first.');return;}
      if(P.ptw){P.earth=false;incident('critical',`You took the earth off ${lbl} while ${P.ptw.no} was still in force. The jointers' safety depends on that earth until they've signed the permit clear.`);break;}spend(T.earth);P.earth=false;note(`Removed the circuit earth on ${P.id}.`);break;}
      if(P.cb){toast('Interlocked: open the breaker first.');return;}
      if(cableLive(G.at,pi)){P.earth=true;incident('critical',`You applied the earth to ${lbl} while the cable was still live, back-fed from its far end. That's a flashover in your face. This is why you prove it dead first, every time.`);break;}
      spend(T.earth);P.earth=true;note(`Applied the circuit earth on ${P.id}.`);
      if(!P.proved)incident('minor',`You earthed ${lbl} without proving it dead first. It was dead this time, but you couldn't have known that.`);break;
    case 'elock':if(!P.earth){toast('Apply the earth before you lock it.');return;}spend(T.lock);P.elock=!P.elock;note(`${P.elock?'Fitted':'Removed'} the padlock on ${P.id}'s earth switch.`);break;
    case 'caution':if(!P.earth&&!P.caution){toast('The Caution notice goes on the earth once it\'s applied.');return;}spend(T.note);P.caution=!P.caution;note(`${P.caution?'Fitted':'Removed'} the Caution notice on ${P.id}.`);break;}
  render();}
const sideNm=(r,s)=>{const[q,i]=SITES[r].sides[s];return `${fName(q,i)} (${SITES[q].name})`;};

/* ---------- Proving dead: test the tester, test L1, L2, L3, test the tester again ---------- */
function prove(){if(G.sel==null||SITES[G.at].kind!=='sub'){toast('Tap the panel you want to test first.');return;}const P=G.sites[G.at].panels[G.sel];G.pv={seq:[],lamp:null};
  ovProve(P);}
function ovProve(P){const pv=G.pv,lamp=k=>pv.seq.includes(k)?(pv.res[k]?'live':'dead'):'';pv.res=pv.res||{};
  ov(`<h2>Prove ${esc(P.id)} dead</h2><p class="fd-pv-l">Voltage tester on <b>${esc(P.id)} ${esc(P.name)}</b>. Order matters: <b>test the tester</b> on the proving unit, <b>test each phase</b>, then <b>test the tester again</b>.</p>
    <div class="fd-pv"><div class="fd-tester ${pv.lamp||''}" aria-live="polite"><svg viewBox="0 0 60 120" aria-hidden="true"><rect x="12" y="4" width="36" height="74" rx="9" class="tb"/><circle cx="30" cy="26" r="10" class="tl"/><rect x="18" y="44" width="24" height="10" rx="2" class="tw"/><path d="M30 78v30" class="tp"/><path d="M30 108l-3 8h6z" class="tp"/></svg><span>${pv.lamp==='live'?'LIVE':pv.lamp==='ok'?'Tester working':pv.lamp==='dead'?'No voltage':'Ready'}</span></div>
      <div class="fd-pv-b"><button type="button" class="btn" data-pv="P">Proving unit</button><button type="button" class="btn ${lamp('L1')}" data-pv="L1">L1</button><button type="button" class="btn ${lamp('L2')}" data-pv="L2">L2</button><button type="button" class="btn ${lamp('L3')}" data-pv="L3">L3</button></div></div>
    <p class="fd-seq">${pv.seq.length?pv.seq.map(k=>k==='P'?'tester ✓':k+(pv.res[k]?' LIVE':' dead')).join(' → '):'Nothing tested yet.'}</p>
    <div class="go">${pv.sawLive?'<button type="button" class="btn danger" data-a="live">Stop: tell Control it\'s live</button>':''}<button type="button" class="btn primary" data-a="pvdone">Done testing</button></div>`);}
function pvTap(k){const P=G.sites[G.at].panels[G.sel],pv=G.pv;spend(.6);pv.seq.push(k);
  if(k==='P'){pv.lamp='ok';}else{const live=cableLive(G.at,G.sel);pv.res[k]=live;pv.lamp=live?'live':'dead';if(live)pv.sawLive=true;}
  ovProve(P);}
function pvDone(){const P=G.sites[G.at].panels[G.sel],s=G.pv.seq,iL=['L1','L2','L3'].map(k=>s.indexOf(k));spend(T.prove-1);
  const ok=s[0]==='P'&&iL.every(x=>x>0)&&s.lastIndexOf('P')>Math.max(...iL)&&!G.pv.sawLive;
  if(ok){P.proved=G.t;note(`Proved ${P.id} dead: tester, L1, L2, L3, tester.`);closeOv();toast(`${P.id} proved dead.`);}
  else{closeOv();toast(G.pv.sawLive?`${P.id} is LIVE. Don't earth it: tell Control.`:s[0]!=='P'?'Not proved: test the tester on the proving unit first.':iL.some(x=>x<0)?'Not proved: test all three phases.':'Not proved: test the tester again at the end.');}
  G.pv=null;render();}
// you found it live: Control works out it's back-fed from the ring main unit at the far end and sends you to open it
function reportLive(){const j=J();closeOv();G.pv=null;
  if(j.backfeed&&!j.bfFound){j.bfFound=true;const m=rmuOf(j.p,j.i);G.calls++;points(PTS.call+20,'You found it live and stopped');
    const R=SITES[m.r],back=j.p;j.ins.splice(j.k,0,{kind:'go',site:m.r,text:`Thank you for stopping. It's back-fed: the ${R.name} at the far end of ${j.nm} was left closed. Go there and open the ring switch towards ${j.nm}, then come back and prove it again.`},
      {kind:'rmuopenbf',at:m.r,text:`At the ${R.short}, open the ring switch towards ${j.nm}.`},{kind:'go',site:back,text:`Head back to ${SITES[back].name} and carry on: prove ${j.F} dead and earth it.`});
    G.radio='work';G.reply='Control: '+j.ins[j.k].text;render();return;}
  G.reply='Control: Understood. Leave it, and we\'ll look into it.';render();}

/* ---------- Permits ---------- */
function permitBook(){const j=J(),S=G.sites[G.at];if(SITES[G.at].kind!=='sub'){toast('Permits are issued at the substation.');return;}
  const pi=G.sel!=null?G.sel:j.p===G.at?j.i+1:null;if(pi==null){toast('Tap the panel the permit is for.');return;}const P=S.panels[pi];
  if(P.ptw){ovCancel(pi);return;}
  const st=[['iso',`${P.id} ${P.name} breaker open, locked off, Danger notice fitted`],['prov',`${P.id} proved dead`],['earth',`${P.id} circuit earth applied, locked, Caution notice fitted`],['brief','Working party briefed on the work, the isolation and the limits of the work']];
  ov(`<h2>Permit to Work</h2><p class="fd-ptw-h"><b>${esc(SITES[G.at].name)}</b> · ${esc(P.id)} ${esc(P.name)} · <span>${esc(j.work||'')}</span></p>
    <p>Tick only what you've <b>checked yourself, on site</b>. The jointers will work on the cable on the strength of this.</p>
    <ul class="fd-ptw">${st.map(([k,t])=>`<li><label><input type="checkbox" data-pt="${k}"> ${esc(t)}</label></li>`).join('')}</ul>
    <div class="go"><button type="button" class="btn" data-a="ovclose">Not yet</button><button type="button" class="btn primary" data-a="issue" data-p="${pi}">Sign and issue</button></div>`);}
function issue(pi){const S=G.sites[G.at],P=S.panels[pi],j=J(),ticks={};document.querySelectorAll('[data-pt]').forEach(e=>{ticks[e.dataset.pt]=e.checked;});
  if(!Object.values(ticks).every(Boolean)){toast('Every line has to be checked before you can sign it.');return;}
  closeOv();spend(T.permit);const no='PTW '+(++permitN);
  const truth={iso:!P.cb&&P.lock&&P.danger,prov:!!P.proved,earth:P.earth&&P.elock&&P.caution};
  if(!truth.earth||!truth.iso){P.ptw={no};note(`Issued ${no} on ${P.id}.`);incident('critical',`You signed ${no} saying ${P.id} was ${!truth.iso?'isolated and locked off':'earthed, locked and notices fitted'}, and it wasn't. The jointers started work trusting your signature.`);render();return;}
  if(!truth.prov){P.ptw={no};note(`Issued ${no} on ${P.id}.`);incident('minor',`You signed ${no} saying ${P.id} had been proved dead, but you hadn't done it.`);render();return;}
  if(!isJobPanel(pi)){incident('minor',`You issued a permit on ${P.id} ${P.name}, not the circuit the jointers are working on.`);}
  P.ptw={no};note(`Issued ${no} on ${P.id} ${P.name} to the jointing team.`);toast(`${no} issued.`);render();}
function ovCancel(pi){const P=G.sites[G.at].panels[pi];ov(`<h2>Cancel ${esc(P.ptw.no)}</h2><p>The jointer signs the permit clear: everyone is off the cable, their tools and earths are away, and it's ready to be made live again.</p>
  <div class="go"><button type="button" class="btn" data-a="ovclose">Not yet</button><button type="button" class="btn primary" data-a="cancel" data-p="${pi}">Get the signature and cancel</button></div>`);}
function cancelPermit(pi){const j=J();if(pi==null)pi=G.sel!=null?G.sel:j.i+1;const P=G.sites[G.at].panels[pi];if(!P||!P.ptw)return;closeOv();spend(T.cancel);note(`Cancelled ${P.ptw.no} on ${P.id}: the jointer signed it clear.`);P.ptw=null;render();}

/* ---------- Drawing ---------- */
function render(){if(!G)return;$('stTime').textContent=fmt(G.t);$('stJob').textContent=`${Math.min(G.ji+1,G.jobs.length)} of ${G.jobs.length}`;$('stScore').textContent=G.score;
  const sf=G.crit?'Stood down':G.minor?`${G.minor} slip${G.minor>1?'s':''}`:'Clean';$('stSafe').textContent=sf;$('stSafeBox').className=G.crit?'bad':G.minor?'warn':'';
  renderRadio();renderScene();renderTray();
  $('nb').innerHTML=G.log.slice(0,40).map(e=>`<li class="${e.k}"><span>${fmt(e.m)}</span>${esc(e.t)}</li>`).join('');$('nbSub').textContent=SITES[G.at].kind==='depot'?'At the depot':'At '+SITES[G.at].name;}
function renderRadio(){const ins=I(),R=$('radio');if(!ins){R.innerHTML='';return;}const n=G.radio==='work'?needs(ins):[];
  const hint=G.mode==='learn'&&G.radio==='ask'?'<p class="fd-hint">This instruction is clear and safe: tap <b>Will do</b>. Later, some won\'t be.</p>':G.mode==='learn'&&G.radio==='work'&&n.length?`<p class="fd-hint">Next: ${esc(n[0])}</p>`:'';
  R.innerHTML=`<div class="fd-rad"><svg class="fd-rico" viewBox="0 0 32 32" aria-hidden="true"><rect x="9" y="8" width="14" height="22" rx="3"/><path d="M13 8V2"/><rect x="12" y="12" width="8" height="5" rx="1" class="sc"/><circle cx="14" cy="22" r="1.3"/><circle cx="18" cy="22" r="1.3"/><circle cx="14" cy="26" r="1.3"/><circle cx="18" cy="26" r="1.3"/></svg>
    <div class="fd-rb"><p class="fd-from">${G.radio==='ask'?'Control':'Working on'}</p><p class="fd-msg">${esc(ins.text)}</p>${G.reply&&G.reply.slice(9)!==ins.text?`<p class="fd-reply">${esc(G.reply)}</p>`:''}
    ${G.radio==='work'&&ins.kind!=='go'?`<ul class="fd-need">${n.map(x=>`<li>${esc(x)}</li>`).join('')||'<li class="ok">All done: report back</li>'}</ul>`:''}${hint}</div></div>
    <div class="fd-ans">${G.radio==='ask'?`<button type="button" class="btn primary" data-r="do">Will do</button><button type="button" class="btn" data-r="query">Say again?</button><button type="button" class="btn danger" data-r="refuse">Refuse: not safe</button>`:
      ins.kind==='go'?`<p class="fd-go">Tap ${esc(SITES[ins.site].name)} on the map to drive there.</p><button type="button" class="btn danger sm" data-r="refuse">Refuse</button>`:
      `<button type="button" class="btn primary" data-r="report">Report: done</button><button type="button" class="btn" data-r="query">Say again?</button><button type="button" class="btn danger" data-r="refuse">Refuse: not safe</button>`}</div>`;}
function renderScene(){const sc=$('scene'),k=G.at,s=SITES[k];
  if(s.kind==='depot'||G.driving||G.showMap){sc.innerHTML=mapSvg();return;}
  sc.innerHTML=`<div class="fd-sh"><h2>${esc(s.name)}${s.kind==='sub'?' substation':''}</h2><button type="button" class="btn sm" data-a="map">🚐 Back to the van</button></div>`+(s.kind==='sub'?boardHtml(k):rmuHtml(k));}
function mapSvg(){const d=G.driving,van=d?SITES[d.from]:SITES[G.at],to=d?SITES[d.to]:null;
  const node=k=>{const s=SITES[k],here=k===G.at&&!d,tgt=I()&&I().kind==='go'&&I().site===k&&G.radio==='work';
    const shape=s.kind==='sub'?`<rect x="-15" y="-11" width="30" height="22" rx="4" class="m-sub"/><path d="M-6 -3h12M-6 3h12" class="m-bus"/>`:s.kind==='rmu'?`<rect x="-9" y="-7" width="18" height="14" rx="3" class="m-rmu"/>`:`<path d="M-14 8V-4l14-8 14 8V8z" class="m-dep"/>`;
    return `<g class="m-node${here?' here':''}${tgt?' tgt':''}" data-go="${k}" transform="translate(${s.x} ${s.y})" role="button" tabindex="0" aria-label="${esc(s.name)}">${tgt?'<circle r="22" class="m-ring"/>':''}${shape}<text y="${s.kind==='rmu'?19:24}" text-anchor="middle">${esc(s.short||s.name)}</text></g>`;};
  return `<div class="fd-sh"><h2>${d?`Driving to ${esc(SITES[d.to].name)}… <small>${d.m} min</small>`:'Voltage Valley'}</h2>${!d&&SITES[G.at].kind!=='depot'?`<button type="button" class="btn sm" data-a="back">Back on site</button>`:''}</div>
    <svg class="fd-map" viewBox="0 0 360 240" role="group" aria-label="Map of Voltage Valley"><rect width="360" height="240" class="m-bg"/>
    <path d="M0 200 Q90 180 180 205 T360 190 V240 H0z" class="m-hill"/><path d="M20 120 C80 90 120 110 170 120" class="m-river"/>
    ${ROADS.map(([a,b])=>`<path d="M${SITES[a].x} ${SITES[a].y} L${SITES[b].x} ${SITES[b].y}" class="m-road"/>`).join('')}
    ${Object.keys(SITES).map(node).join('')}
    <g class="m-van${d?' drive':''}" style="--x0:${van.x}px;--y0:${van.y-16}px;--x1:${(to||van).x}px;--y1:${(to||van).y-16}px">${VAN}</g></svg>`;}
const VAN='<g transform="scale(.9)"><ellipse cx="0" cy="5" rx="13" ry="2" class="v-sh"/><path class="v-b" d="M-12 2.5V-6Q-12-8.5-9.5-8.5H3.5L8-3.2H10.4Q12-3.2 12-1.6V2.5Z"/><path class="v-s" d="M-12-1.2H12"/><path class="v-bolt" d="M-3.3-7.6-6-3.9h2.1l-1.2 3.1 3.4-4.2h-2.1l1.1-2.5z"/><path class="v-w" d="M4.2-7.2 7-3.8H4.2Z"/><circle class="v-wh" cx="-6.5" cy="3" r="2.4"/><circle class="v-wh" cx="6.5" cy="3" r="2.4"/></g>';
function boardHtml(k){const S=G.sites[k],sel=G.sel;
  const pan=(P,n)=>{const x=n*86+6;return `<g class="pn${sel===n?' sel':''}${P.inc?' inc':''}" data-pn="${n}" role="button" tabindex="0" aria-label="${esc(P.id+' '+P.name)}" transform="translate(${x} 6)">
    <rect width="78" height="150" rx="4" class="pn-b"/><rect x="5" y="6" width="68" height="24" rx="2" class="pn-plate"/><text x="39" y="16" text-anchor="middle" class="pn-id">${esc(P.id)}</text><text x="39" y="26" text-anchor="middle" class="pn-nm">${esc(P.name.length>19?P.name.slice(0,18)+'…':P.name)}</text>
    <rect x="22" y="38" width="34" height="16" rx="2" class="pn-flag ${P.cb?'on':'off'}"/><text x="39" y="50" text-anchor="middle" class="pn-ft">${P.cb?'ON':'OFF'}</text>
    ${P.lock?'<g transform="translate(64 46)" class="pl"><path d="M-3 -2v-3a3 3 0 0 1 6 0v3"/><rect x="-4.5" y="-2" width="9" height="7" rx="1.2"/></g>':''}
    ${P.danger?'<g transform="translate(10 62)" class="ntc dg"><rect width="58" height="14" rx="1.5"/><text x="29" y="10" text-anchor="middle">DANGER</text></g>':''}
    <g transform="translate(39 96)"><circle r="12" class="pn-earth ${P.earth?'on':''}"/><path d="M-6 -2h12M-4 2h8M-2 6h4M0 -2v-7" class="pn-es"/></g>
    ${P.elock?'<g transform="translate(60 92)" class="pl"><path d="M-3 -2v-3a3 3 0 0 1 6 0v3"/><rect x="-4.5" y="-2" width="9" height="7" rx="1.2"/></g>':''}
    ${P.caution?'<g transform="translate(10 114)" class="ntc ct"><rect width="58" height="14" rx="1.5"/><text x="29" y="10" text-anchor="middle">CAUTION</text></g>':''}
    <g transform="translate(18 138)" class="pn-tp">${[0,1,2].map(i=>`<circle cx="${i*21}" r="4"/>`).join('')}</g>
    ${P.ptw?`<g transform="translate(39 84)" class="ptw-tag"><rect x="-26" y="-6" width="52" height="11" rx="2"/><text y="3" text-anchor="middle">${esc(P.ptw.no)}</text></g>`:''}</g>`;};
  const P=sel!=null?S.panels[sel]:null;
  return `<svg class="fd-board" viewBox="0 0 350 162" role="group" aria-label="The 11 kV switchboard">${S.panels.map(pan).join('')}</svg>
    ${P?`<div class="fd-ctl"><p class="fd-ctl-h"><b>${esc(P.id)}</b> ${esc(P.name)} <span class="${P.cb?'on':'off'}">${P.cb?'Breaker ON':'Breaker OFF'}</span>${P.earth?'<span class="er">Earthed</span>':''}${P.proved&&!P.cb?'<span class="pv">Proved dead '+fmt(P.proved)+'</span>':''}</p>
      <div class="fd-ctl-g"><div><h3>Circuit breaker</h3><button type="button" class="btn" data-x="${P.cb?'open':'close'}">${P.cb?'Open (trip)':'Close'}</button><button type="button" class="btn" data-x="lock" aria-pressed="${P.lock}">${P.lock?'Remove padlock':'Fit padlock'}</button><button type="button" class="btn" data-x="danger" aria-pressed="${P.danger}">${P.danger?'Remove Danger notice':'Fit Danger notice'}</button></div>
      <div><h3>Circuit earth</h3><button type="button" class="btn" data-x="earth">${P.earth?'Remove earth':'Apply earth'}</button><button type="button" class="btn" data-x="elock" aria-pressed="${P.elock}">${P.elock?'Remove padlock':'Fit padlock'}</button><button type="button" class="btn" data-x="caution" aria-pressed="${P.caution}">${P.caution?'Remove Caution notice':'Fit Caution notice'}</button></div></div></div>`:
      '<p class="fd-pick">Tap a panel to work on it. Read the label plate: the number <b>and</b> the name.</p>'}`;}
function rmuHtml(k){const R=G.sites[k];
  return `<svg class="fd-rmu" viewBox="0 0 300 150" role="group" aria-label="Ring main unit">
    <rect x="10" y="10" width="280" height="130" rx="8" class="rm-b"/><text x="150" y="30" text-anchor="middle" class="rm-t">${esc(SITES[k].short)}</text>
    ${R.sw.map((w,s)=>{const x=60+s*180,live=s===0||w.closed;return `<g transform="translate(${x} 80)"><circle r="20" class="rm-sw ${w.closed?'on':'off'}"/><text y="5" text-anchor="middle" class="rm-st">${w.closed?'ON':'OFF'}</text>
      <text y="40" text-anchor="middle" class="rm-nm">To ${esc(sideNm(k,s).replace(/ \(.*/,''))}</text><g transform="translate(-14 -36)" class="vpis">${[0,1,2].map(i=>`<circle cx="${i*14}" r="4" class="${live&&!w.note?'lit':''}"/>`).join('')}</g>
      ${w.note?`<g transform="translate(-34 48)" class="ntc ct"><rect width="68" height="14" rx="1.5"/><text x="34" y="10" text-anchor="middle">CAUTION ${esc(w.note.no)}</text></g>`:''}</g>`;}).join('')}</svg>
    <div class="fd-ctl"><div class="fd-ctl-g">${R.sw.map((w,s)=>`<div><h3>Towards ${esc(sideNm(k,s))}</h3>${w.note?`<p class="fd-note">Caution notice: <b>Earthed. ${esc(w.note.no)} in force.</b> Do not close.</p>`:''}<button type="button" class="btn" data-x="${w.closed?'ropen':'rclose'}${s}">${w.closed?'Open ring switch':'Close ring switch'}</button></div>`).join('')}</div></div>`;}
function renderTray(){const t=$('tray'),s=SITES[G.at],on=s.kind==='sub'&&!G.driving&&!G.showMap;t.hidden=!on;if(!on)return;const S=G.sites[G.at];
  t.innerHTML=`<button type="button" class="tool" data-a="prove"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="2" width="8" height="13" rx="2"/><circle cx="12" cy="6" r="1.8"/><path d="M12 15v7"/></svg><b>Voltage tester</b><span>Prove dead</span></button>
    <button type="button" class="tool" data-a="permit"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg><b>Permit book</b><span>${(()=>{const P=G.sel!=null&&S.panels[G.sel];return P&&P.ptw?'Cancel '+esc(P.ptw.no):'Issue or cancel a permit';})()}</span></button>`;}

/* ---------- Pop-ups ---------- */
function ov(h){$('ovCard').innerHTML=h;$('ov').hidden=false;const b=$('ovCard').querySelector('.btn.primary');if(b)b.focus();}
function closeOv(){$('ov').hidden=true;}

/* ---------- End of the shift ---------- */
function endShift(){const late=Math.max(0,G.t-END),done=G.jobs.filter(j=>j.t1).length;
  if(!G.crit&&done===G.jobs.length){if(G.t<END)points(Math.round((END-G.t)*PTS.early),'Finished early');else if(late)points(Math.round(-late/2),'Overtime');}
  const stars=G.crit?0:G.minor?1:G.calls>=G.callsMax?3:2;G.stars=stars;G.ended=true;
  const key=G.mode==='daily'?'fd-best-'+G.date:'fd-best-practice',best=+ls(key)||0;if(G.mode!=='learn'&&G.score>best)ls(key,String(G.score));
  if(G.mode==='daily'){ls('fd-done-'+G.date,'1');}
  ov(`<h2>${G.crit?'Stood down':'End of shift'}</h2><p class="stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</p>
    <p class="score-big">${G.score}<small> points</small></p>
    <ul class="fd-sum"><li>Jobs done safely: <b>${done} of ${G.jobs.length}</b></li><li>Good calls (queries and refusals): <b>${Math.floor(G.calls)} of ${G.callsMax}</b></li><li>Near misses: <b>${G.minor}</b> · dangerous occurrences: <b>${G.crit}</b></li><li>Clocked off at <b>${fmt(G.t)}</b></li>${best&&G.mode!=='learn'?`<li>Your best ${G.mode==='daily'?'today':'practice'}: <b>${Math.max(best,G.score)}</b></li>`:''}</ul>
    ${G.mode==='daily'?submitBox():''}<p class="fd-moral">${G.crit?'Every rule you broke today exists because someone was hurt. Try again: go slowly, check every label, and prove it dead every time.':stars===3?'Textbook. Safe, steady, and you said no when it mattered.':G.minor?'You got everyone home, but the slips count. Check labels before you operate, and prove dead before you earth.':'Safe all day. Next time, listen harder to Control: one or two of those instructions weren\'t right.'}</p>
    <div class="go"><button type="button" class="btn" data-a="home">Start page</button><button type="button" class="btn primary" data-a="again">${G.mode==='daily'?'Practice shift':'Another shift'}</button></div>`);}


/* ---------- Today's scoreboard (the Watts Up scoreboard, version 34) ---------- */
const SCORE_URL='https://script.google.com/macros/s/AKfycbx_0hkrfzn5_ApQWr3UwqT-p7SuOf8ubJHBLxNGGQECIbDEJzfIRNRsWquE--FUOhmMNg/exec';
const HOME_HOST='www.wattsupelectricity.co.uk',onHome=()=>location.hostname.endsWith('wattsupelectricity.co.uk');
const net=(u,o)=>(window.__fdFetch||window.fetch)(u,o).then(r=>r.json());
function getName(){try{return localStorage.getItem('fc-name')||'';}catch(e){return '';}}
function saveName(n){try{localStorage.setItem('fc-name',n);}catch(e){}}
const r13=s=>s.replace(/[a-z]/g,c=>String.fromCharCode((c.charCodeAt(0)-84)%26+97));
const BAD_SUB=r13('shpx,fuvg,phag,jnax,gjng,obyybpx,onfgneq,ovgpu,avtt,snttbg,ergneq,juber,fyhg,chffl,anmv,uvgyre,zbgures,nffubyr,nefrubyr,qvyqb,wvmm,fcnfgvp,oryyraq,abapr,cnrqb,crqb').split(',');
const BAD_TOK=r13('qvpx,pbpx,cevpx,nefr,nff,gvgf,gvg,cvff,penc,xabo,abo,encr,snt,cnxv,pbba,puvax,xvxr,genaal,fcnm,phz,cbea,frk,nany,cbb,gheq').split(',');
function rude(n){const s=n.toLowerCase().replace(/[@4]/g,'a').replace(/3/g,'e').replace(/[1!|]/g,'i').replace(/0/g,'o').replace(/[5$]/g,'s').replace(/7/g,'t');
  const flat=s.replace(/[^a-z]/g,'').replace(/scunthorpe|snigger|shiitake|shitake|penistone/g,'');if(BAD_SUB.some(w=>flat.includes(w)))return true;
  return s.split(/[^a-z]+/).some(t=>BAD_TOK.includes(t));}
const dayMode=d=>'fd-daily-'+d,fmtDay=d=>`${+d.slice(8)}/${+d.slice(5,7)}`;
const SB_ERR={name:'Please choose a different name.',site:`Scores can only be saved on the game's own website, ${HOME_HOST}.`};
function submitBox(){const d=G.submitted;
  return `<div class="submit"><label for="pName">Put your score on today's scoreboard</label><div class="sub-row"><input id="pName" maxlength="20" autocomplete="nickname" placeholder="e.g. Sparky Sue" value="${esc(getName())}" ${d?'disabled':''}>
    <button type="button" class="btn primary" data-a="submit" ${d?'disabled':''}>${d?'Submitted':'Submit'}</button></div>
    <p class="fine ${d?'ok':''}" id="subMsg">${d?`Submitted. You're #${d.rank} of ${d.total}.`:''}</p><p class="fine"><button type="button" class="link" data-a="board">See today's scoreboard</button></p></div>`;}
async function submitScore(){const S=G,inp=$('pName'),btn=document.querySelector('[data-a="submit"]'),msg=(t,c)=>{const m=$('subMsg');if(m){m.textContent=t;m.className='fine '+(c||'');}};
  if(!S||!inp||S.submitted)return;
  const nm=inp.value.trim().replace(/\s+/g,' ').slice(0,20);if(nm.length<2||rude(nm)){msg('Please choose a different name: 2 to 20 letters or numbers, nothing rude.','err');inp.focus();return;}
  saveName(nm);btn.disabled=true;msg('Sending…');
  const body={game:'fd',site:location.hostname,name:nm,mode:dayMode(S.date),seed:S.seed,score:S.score,stars:S.stars,jobs:S.jobs.filter(j=>j.t1).length,
    calls:Math.min(4,Math.ceil(S.calls)),minor:Math.min(3,S.minor),crit:Math.min(1,S.crit),t:Math.round(S.t)};
  try{const j=await net(SCORE_URL,{method:'POST',body:JSON.stringify(body)});
    if(!j.ok){btn.disabled=false;msg(SB_ERR[j.error]||(!(j.version>=34)?'The Field Day scoreboard isn\'t switched on yet, so this score wasn\'t saved.':'The scoreboard didn\'t accept that score.'),'err');return;}
    S.submitted={rank:j.rank,total:j.total};inp.disabled=true;btn.textContent='Submitted';msg(`Submitted. You're #${j.rank} of ${j.total}${j.best>j.score?` (your best today is ${j.best})`:''}.`,'ok');}
  catch(e){btn.disabled=false;msg(`Couldn't reach the scoreboard, so your score wasn't saved.${onHome()?' Try again.':` It works on the game's own website, ${HOME_HOST}.`}`,'err');}}
const boardRows=(sc,n)=>sc.slice(0,n);
async function startBoard(){const el=$('gsBoard');if(!el)return;const d=todayUK();el.innerHTML='<li class="gs-none">Loading…</li>';
  try{const j=await net(SCORE_URL+'?game=fd&mode='+dayMode(d));if(!$('gsBoard'))return;
    if(!j.ok||!(j.version>=34)){el.innerHTML='<li class="gs-none">The scoreboard is coming soon.</li>';return;}
    el.innerHTML=j.scores.length?boardRows(j.scores,5).map((x,i)=>`<li><i>${i+1}</i><span class="nm">${esc(x.name)}</span><span class="sc">${x.score}</span><span class="gr">${'★'.repeat(x.stars||0)}</span></li>`).join(''):'<li class="gs-none">No scores yet today. Be the first.</li>';}
  catch(e){el.innerHTML=`<li class="gs-none">${onHome()?"Couldn't reach the scoreboard just now.":`The scoreboard works on the game's own website, ${HOME_HOST}.`}</li>`;}}
let boardBack=null;
async function showBoard(){const d=G&&G.mode==='daily'?G.date:todayUK(),me=getName();boardBack=G&&G.ended?$('ovCard').innerHTML:null;
  ov(`<h2>Today's scoreboard</h2><p class="fine">Today's shift, ${fmtDay(d)}: the same four jobs for everyone. Each player's best.</p><div id="boardBody"><p class="fine">Loading…</p></div>
    <div class="go"><button type="button" class="btn primary" data-a="boardclose">${boardBack?'Back':'Close'}</button></div>`);
  try{const j=await net(SCORE_URL+'?game=fd&mode='+dayMode(d));if(!$('boardBody'))return;
    if(!j.ok||!(j.version>=34)){$('boardBody').innerHTML='<p class="fine">The Field Day scoreboard is coming soon.</p>';return;}
    $('boardBody').innerHTML=j.scores.length?`<table class="board-t"><tr><th>#</th><th>Name</th><th>Score</th><th>Stars</th></tr>${j.scores.map((x,i)=>`<tr class="${me&&x.name.toLowerCase()===me.toLowerCase()?'me':''}"><td>${i+1}</td><td class="nm">${esc(x.name)}</td><td>${x.score}</td><td>${'★'.repeat(x.stars||0)}</td></tr>`).join('')}</table>`:'<p class="fine">No scores yet today. Be the first.</p>';}
  catch(e){if($('boardBody'))$('boardBody').innerHTML=`<p class="fine">Couldn't reach the scoreboard. ${onHome()?'Check your connection and try again.':`It works on the game's own website, ${HOME_HOST}.`}</p>`;}}

/* ---------- The start page ---------- */
let gm='daily';
function showStart(){$('start').hidden=false;closeOv();const date=todayUK(),b=+ls('fd-best-'+date)||0,pb=+ls('fd-best-practice')||0;
  $('gsDay').textContent=`Four jobs, the same for everyone on ${date.slice(8)}/${date.slice(5,7)}`;
  $('gsBest').textContent=[b?`Today's best: ${b}`:'',pb?`Practice best: ${pb}`:''].filter(Boolean).join(' · ');
  document.querySelectorAll('[data-gm]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.gm===gm)));startBoard();}

/* ---------- Taps ---------- */
document.addEventListener('click',e=>{const t=e.target;
  const gmB=t.closest('[data-gm]');if(gmB){gm=gmB.dataset.gm;showStart();return;}
  if(t.closest('#gsGo')){startShift(gm);return;}if(t.closest('#gsLearn')){startShift('learn');return;}
  if(t.closest('#quitBtn')){if(G&&!G.ended&&!confirmQuit())return;G=null;showStart();return;}
  const r=t.closest('[data-r]');if(r){answer(r.dataset.r);return;}
  const go=t.closest('[data-go]');if(go){G.showMap=false;drive(go.dataset.go);return;}
  const pn=t.closest('[data-pn]');if(pn){G.sel=+pn.dataset.pn;render();return;}
  const x=t.closest('[data-x]');if(x){act(x.dataset.x);return;}
  const pv=t.closest('[data-pv]');if(pv){pvTap(pv.dataset.pv);return;}
  const a=t.closest('[data-a]');if(!a)return;const A=a.dataset.a;
  if(A==='map'){G.showMap=true;render();}else if(A==='back'){G.showMap=false;render();}
  else if(A==='prove')prove();else if(A==='pvdone')pvDone();else if(A==='live')reportLive();
  else if(A==='permit')permitBook();else if(A==='issue')issue(+a.dataset.p);else if(A==='cancel')cancelPermit(+a.dataset.p);
  else if(A==='ovclose'){closeOv();G.pv=null;}
  else if(A==='ovok'){closeOv();if(G.over)endShift();}
  else if(A==='next'){closeOv();nextJob();}else if(A==='end'){closeOv();endShift();}
  else if(A==='submit')submitScore();else if(A==='board')showBoard();
  else if(A==='boardclose'){if(boardBack){$('ovCard').innerHTML=boardBack;boardBack=null;const S=G&&G.submitted,i=$('pName');if(S&&i){i.disabled=true;}}else closeOv();}
  else if(A==='home'){closeOv();G=null;showStart();}else if(A==='again'){closeOv();startShift(G&&G.mode==='practice'?'practice':'practice');}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-go],[data-pn]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
function confirmQuit(){return window.__FD_TEST||window.confirm('Leave this shift? It won\'t be saved.');}

showStart();
if(window.__FD_TEST)window.__fd={get G(){return G;},start:startShift,answer,drive,act,sel:n=>{G.sel=n;render();},prove,pvTap,pvDone,reportLive,permitBook,issue,cancelPermit,needs:()=>needs(I()),ins:()=>I(),J:()=>J(),next:nextJob,end:endShift,driveMin,SITES};
})();
