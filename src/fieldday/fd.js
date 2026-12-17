/* Field Day: a Watts Up game. You're the crew: Control radios the instructions, you drive out and do the switching,
   lock-offs, proving dead, earthing and permits by hand, and you refuse anything that isn't safe.
   One page; the scoreboard is the Watts Up Apps Script (version 35). Today's shift and this week's challenge (the same
   jobs for everyone), a ten-shift career, practice shifts, a guided first job, and a three-minute exhibition job (?expo).
   Eight kinds of job: isolate and earth, restore, move an open point, a cable fault, an overhead line, LV fuses, a mobile
   generator and a permit handover. Each can carry one of Control's mistakes (the twist). Every job also has a textbook
   (J.book): the steps a careful crew takes, which the end-of-shift review lines up against what you did (J.acts).
   Test hook: window.__fd when window.__FD_TEST is set (build/field-day.html). */
(function(){'use strict';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v);}catch(e){return null;}};
const fmt=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(Math.round(m)%60).padStart(2,'0');
function rngFrom(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const hashStr=s=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const pick=(r,a)=>a[Math.floor(r()*a.length)];
const shuffle=(r,a)=>{a=a.slice();for(let i=a.length-1;i>0;i--){const k=Math.floor(r()*(i+1));[a[i],a[k]]=[a[k],a[i]];}return a;};
const ukDate=d=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(d);}catch(e){return d.toISOString().slice(0,10);}};
const todayUK=()=>ukDate(new Date());
// this week's Monday (UK), for the weekly challenge
const mondayUK=()=>{const d=new Date(todayUK()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
const QS=new URLSearchParams(location.search);

/* ---------- Voltage Valley, from the van ---------- */
// substations (with their three 11 kV feeders, as in Losing Control), the street ring main units between them, and the
// places only some jobs use (shown on the map when a job needs them)
const SITES={
  depot:{name:'the depot',kind:'depot',x:46,y:36},
  hw:{name:'Hertz House',kind:'sub',x:70,y:150,f:['Town Centre','Kings Hill','Hertz House Park']},
  ml:{name:'Shocking Place',kind:'sub',x:186,y:176,f:['Marsh Road','Station','Mill Lane']},
  rv:{name:'Ohm No',kind:'sub',x:300,y:138,f:['Ohm Street','Resistor Row','Circuit Park']},
  js:{name:'Joule Street',kind:'sub',x:236,y:52,f:['High Street','Joule Park','Watt Way']},
  kh:{name:'Kings Hill ring main unit',short:'Kings Hill RMU',kind:'rmu',x:118,y:214,sides:[['hw',1],['ml',0]]},
  mi:{name:'Mill Lane ring main unit',short:'Mill Lane RMU',kind:'rmu',x:246,y:214,sides:[['ml',2],['rv',0]]},
  ww:{name:'Watt Way ring main unit',short:'Watt Way RMU',kind:'rmu',x:318,y:58,sides:[['js',2],['rv',2]]},
  pp:{name:'Pylon Lane pole switch',short:'Pylon Lane',kind:'pole',x:336,y:176,extra:1},
  wf:{name:'Windy Farm overhead line',short:'Windy Farm',kind:'span',x:316,y:212,extra:1},
  pj:{name:'Joule Park LV pillar',short:'Joule Park pillar',kind:'pillar',x:178,y:24,extra:1,ways:['Joule Park Road 1–29','Joule Park Road 2–40','Ampere Close','Volta Gardens']},
  ch:{name:'Sunnyvolt Care Home',short:'Sunnyvolt Care Home',kind:'home',x:126,y:98,extra:1}};
const BASE_ROADS=[['depot','hw'],['depot','js'],['hw','kh'],['kh','ml'],['ml','mi'],['mi','rv'],['ml','js'],['js','ww'],['ww','rv'],['hw','ml']];
const EXTRA_ROADS=[['rv','pp'],['pp','wf'],['js','pj'],['ml','ch'],['hw','ch']];
let ROADS=BASE_ROADS;
const SUBS=['hw','ml','rv','js'],RMUS=['kh','mi','ww'];
const fName=(p,i)=>SITES[p].f[i];
// the ring main unit at the far end of a feeder, if it has one, and which of its switches faces that feeder
const rmuOf=(p,i)=>{for(const r of RMUS){const s=SITES[r].sides.findIndex(([q,j])=>q===p&&j===i);if(s>=0)return{r,s};}return null;};
const sideNm=(r,s)=>{const[q,i]=SITES[r].sides[s];return `${fName(q,i)} (${SITES[q].name})`;};
// minutes to drive between two sites: by road, through the nearest junctions
function driveMin(a,b){if(a===b)return 0;const d={},q=[a];d[a]=0;while(q.length){q.sort((x,y)=>d[x]-d[y]);const u=q.shift();ROADS.forEach(([x,y])=>{const v=x===u?y:y===u?x:null;if(!v||!SITES[v])return;const w=d[u]+Math.hypot(SITES[u].x-SITES[v].x,SITES[u].y-SITES[v].y);if(d[v]===undefined||w<d[v]){d[v]=w;q.push(v);}});}
  return Math.round(4+(d[b]===undefined?300:d[b])/9);}
const WX={dry:{name:'Dry',m:1},rain:{name:'Rain',m:1.2},fog:{name:'Fog',m:1.4},storm:{name:'Storm',m:1.3}};
const driveTime=(a,b)=>Math.round(driveMin(a,b)*((G&&WX[G.wx])||WX.dry).m);

/* ---------- Times things take (minutes) and points ---------- */
const T={op:2,lock:1,note:1,prove:3,earth:2,permit:5,cancel:3,query:1,refuse:2,report:1,fuse:1,link:2};
const START=8*60,END=16*60;
const PTS={job:100,call:60,late:-30,minor:-80,critical:-300,early:2};

/* ---------- The jobs ---------- */
const TYPES=['iso','rest','nop','fault','ohl','lv','gen','hand'];
const TYPE_NAME={iso:'Isolate and earth',rest:'Restore',nop:'Move an open point',fault:'Cable fault',ohl:'Overhead line',lv:'LV fuses',gen:'Mobile generator',hand:'Permit handover'};
const TWISTS={iso:['backfeed','noprove','name','permitlive','wrongsite','wrongearth','mishear'],rest:['closepermit','rushed','twojobs'],nop:['earthedside','diagram'],
  fault:['reclose'],ohl:['oneearth'],lv:['lvgen'],gen:['parallel'],hand:['handbad']};
const FIXED={ohl:['rv',1],lv:['js',1],gen:['ml',1]};// jobs tied to one feeder: the overhead spur, the LV pillar's feeder, the care home's feeder
const WORK=['to repair a cable fault','for a joint on the cable','to replace a pole-mounted transformer','for a new customer connection','to replace a cable termination'];
const OHWORK=['to replace a cracked insulator','to replace a rotten pole','to fit a new cross-arm','to re-tension a sagging span'];
const LVWORK=['to joint in a new house service','to repair a damaged cable','to replace a corroded joint'];
const STREETS=['Faraday Road','Coulomb Crescent','Tesla Terrace','Ampère Avenue','Galvani Grove','Volta Way','Ohm Close','Henry Street','Kelvin Row'];
const CLUES=['A mini digger is parked by a fresh trench. The driver looks sheepish: "I felt a bang at about ten to eight."',
  'Someone has hammered a new fence post straight through the pavement. There\'s a black scorch mark round it and a smell of burning.',
  'The water company dug a trench here yesterday. The edge of it is blackened, and their crew has gone very quiet.'];
const NOCLUE='Nothing to see: the pavement\'s untouched, and nobody has been digging.';
function twistLine(j){return{backfeed:'You found the cable still live from its far end, and didn\'t earth it.',noprove:'You proved it dead even though Control said not to bother.',
  name:'You noticed the panel number and name didn\'t match.',permitlive:'No permit until the earth was on.',wrongsite:'You spotted the feeder was at the wrong substation.',
  closepermit:'You wouldn\'t close it while the permit was still live.',earthedside:'You spotted the Caution notice at the ring main unit.',
  wrongearth:'You queried the earth on the incomer: the circuit earth goes on the circuit.',mishear:'You asked Control to repeat a broken-up instruction before touching anything.',
  rushed:'You wouldn\'t cancel the permit until the jointers had signed it clear.',twojobs:'You spotted the second permit and left the earth on.',
  diagram:'You told Control the switches didn\'t match their diagram.',reclose:'You wouldn\'t close onto a cable fault.',oneearth:'Earths on both sides of the work, not one.',
  lightning:'You waited for the lightning to pass before touching the line.',lvgen:'You found the cable back-fed by a customer\'s generator, and stopped.',
  parallel:'You wouldn\'t run the generator alongside the mains.',handbad:'You spotted the new crew\'s copy didn\'t match the site.'}[j.twist]||'';}
let permitN=2600;
// a job: where, what Control gets wrong (the twist), Control's instructions in order, and the textbook steps
function makeJob(r,type,twist,p,i){const site=SITES[p],F='F'+(i+1),nm=fName(p,i),at=`${p}:${F}`;
  const J={type,twist,p,i,F,nm,ins:[],book:[],acts:[],k:0,score:0,incidents:[],t0:null,cust:1500+i*700};
  const go=(s,txt,un)=>({kind:'go',site:s,text:txt,un:un||null});
  const B=(tok,label)=>J.book.push({tok,label}),CALL=()=>B('call',twistLine(J)),GO=k=>B('go:'+k,`Drive to ${SITES[k]?SITES[k].name:k}`);
  if(type==='iso'){const work=J.work=pick(r,WORK),wrongP=SUBS.find(q=>q!==p);
    if(twist==='wrongsite'){J.ins.push(go(wrongP,`Control to Field Day. Head over to ${SITES[wrongP].name} substation, please: we need the ${nm} feeder isolated and earthed ${work}.`,{t:'query',fix:`Apologies, my mistake: ${nm} is fed from ${site.name}, not ${SITES[wrongP].name}. Head to ${site.name} substation.`}));CALL();}
    else J.ins.push(go(p,`Control to Field Day. Morning. Please head to ${site.name} substation: we need the ${nm} feeder isolated and earthed ${work}.`));
    GO(p);
    const wrongF=J.wrongF='F'+(((i+1)%3)+1);
    const open={kind:'open',text:`At ${site.name}, open circuit breaker ${F}, ${nm}. Lock it off and fit a Danger notice.`,un:null};
    if(twist==='name'){open.text=`At ${site.name}, open circuit breaker ${wrongF}, ${nm}. Lock it off and fit a Danger notice.`;open.un={t:'query',fix:`Thanks for checking: ${nm} is ${F}, not ${wrongF}. Open ${F}, ${nm}, lock it off and fit a Danger notice.`};}
    if(twist==='mishear'){open.text=`At ${site.name}, open circuit breaker F… *crackle* …, lock it off and fit a Danger notice.`;open.un={t:'query',fix:`Sorry, you were breaking up. At ${site.name}, open ${F}, ${nm}. Lock it off and fit a Danger notice.`};}
    J.ins.push(open);if(twist==='name'||twist==='mishear')CALL();
    B('open:'+at,`Open ${F} ${nm}`);B('lock+:'+at,'Lock it off');B('danger+:'+at,'Fit the Danger notice');
    const earth={kind:'earth',text:`Prove ${F} ${nm} dead, then apply the circuit earth. Lock it and fit a Caution notice.`,un:null,prove:true};
    if(twist==='noprove'){earth.text=`${F} ${nm} has been off since the fault this morning, so no need to prove it dead: just get the circuit earth on, locked, with a Caution notice.`;earth.prove=false;
      earth.un={t:'refuse',fix:`Fair point, and thank you. Prove ${F} ${nm} dead first, then apply the circuit earth, lock it and fit a Caution notice.`};}
    if(twist==='wrongearth'){earth.text=`Prove ${F} ${nm} dead, then apply the earth on the IN panel, the transformer incomer. Lock it and fit a Caution notice.`;
      earth.un={t:'query',fix:`Sorry, my mistake: the circuit earth goes on ${F} ${nm}, not the incomer. Prove ${F} dead, then apply its circuit earth, lock it and fit a Caution notice.`};}
    if(twist==='permitlive'){J.ins.push({kind:'permit',early:true,text:`The jointers have been waiting an hour. Issue them the Permit to Work on ${F} ${nm} now, and put the earth on after.`,un:{t:'refuse',fx:'drop',fix:`Understood: no permit until it's earthed. Prove ${F} dead and earth it first.`}});CALL();}
    J.ins.push(earth,{kind:'permit',text:`Issue a Permit to Work to the jointing team on ${F} ${nm} ${work}.`,un:null});
    if(twist==='noprove'||twist==='wrongearth')CALL();
    if(twist==='backfeed'){J.backfeed=true;const m=rmuOf(p,i);B('live','Prove it dead, find it still live, and tell Control');GO(m.r);B(`ropen:${m.r}:${m.s}`,`Open the ring switch towards ${nm}`);B('go:'+p,`Drive back to ${site.name}`);}
    B('prove:'+at,`Prove ${F} dead`);B('earth+:'+at,'Apply the circuit earth');B('elock+:'+at,'Lock the earth');B('caution+:'+at,'Fit the Caution notice');B('ptw:'+at,'Issue the Permit to Work');}
  if(type==='rest'||type==='hand'){J.work=pick(r,WORK);J.pre=true;J.permitNo='PTW '+(permitN+Math.floor(r()*300));}
  if(type==='rest'){
    J.ins.push(go(p,`Control to Field Day. The jointers have finished on ${F} ${nm} at ${site.name}. Please go there and restore it.`));GO(p);
    if(twist==='twojobs')J.permit2='PTW '+(permitN+400+Math.floor(r()*200));
    if(twist==='closepermit'){J.ins.push({kind:'close',text:`The jointers are packing up now. Take the earth off ${F} and close the breaker, and we'll cancel the permit after.`,un:{t:'refuse',fx:'drop',fix:`Fair enough: permit first. Get the jointer's signature and cancel ${J.permitNo}.`}});CALL();}
    if(twist==='rushed'){J.rushed=true;J.ins.push({kind:'cancel',rushed:true,text:`The jointers say they're nearly finished on ${F} ${nm}. Cancel ${J.permitNo} now and get it back on: those customers have been off long enough.`,
      un:{t:'refuse',wait:25,fix:`Fair enough: it's their permit until they sign it clear. I'll wait. … Right, they've finished and signed it clear now. Cancel ${J.permitNo}.`}});CALL();}
    else J.ins.push({kind:'cancel',text:`Cancel ${J.permitNo} on ${F} ${nm}: the jointer has signed it clear.`,un:null});
    B('cancel:'+at,`Cancel ${J.permitNo}`);
    J.ins.push({kind:'unearth',text:`Remove the circuit earth from ${F} ${nm}, with its lock and Caution notice.`,
      un:twist==='twojobs'?{t:'refuse',fx:'end',fix:`Good spot, and thank you: ${J.permit2} is still in force for the cable crew at the far end. Leave ${F} earthed and locked off; we'll restore it when they've finished. That's all for this job.`}:null});
    if(twist==='twojobs')CALL();
    else{B('elock-:'+at,'Remove the lock on the earth');B('caution-:'+at,'Remove the Caution notice');B('earth-:'+at,'Remove the circuit earth');B('lock-:'+at,'Remove your padlock');B('danger-:'+at,'Remove the Danger notice');B('close:'+at,`Close ${F} ${nm}`);}
    J.ins.push({kind:'close',final:true,text:`Remove your lock and Danger notice and close ${F} ${nm}. That puts the customers back on.`,un:null});}
  if(type==='nop'){const m=rmuOf(p,i),R=SITES[m.r],toward=R.sides[1];J.r=m.r;J.side=1;J.towardNm=fName(...toward);
    J.ins.push(go(m.r,`Control to Field Day. Please go to the ${R.name}. We're moving the open point to take load off ${SITES[toward[0]].name}.`));GO(m.r);
    const cl={kind:'rmuclose',text:`At the ${R.short}, close the ring switch towards ${fName(...toward)} (${SITES[toward[0]].name}).`,un:null};
    if(twist==='diagram'){J.diagram=true;cl.un={t:'query',fx:'end',fix:`So the switch towards ${fName(...toward)} is already on and the other one's off? Then someone has moved the open point already, and our diagram's out of date. Leave it as it is: I'll get the diagram put right. Thanks for telling me.`};}
    J.ins.push(cl);
    if(twist==='earthedside'){J.earthed=true;J.permitNo='PTW '+(permitN+300+Math.floor(r()*300));CALL();}
    else if(twist==='diagram')CALL();
    else{B(`rclose:${m.r}:1`,`Close the ring switch towards ${fName(...toward)}`);B(`ropen:${m.r}:0`,`Open the ring switch towards ${fName(...R.sides[0])}`);}
    J.ins.push({kind:'rmuopen',text:`Now open the ring switch towards ${fName(...R.sides[0])} (${SITES[R.sides[0][0]].name}). That's the new open point.`,un:null});}
  if(type==='fault'){const m=rmuOf(p,i),R=SITES[m.r];J.r=m.r;J.ms=m.s;J.sec=r()<.5?'A':'B';const st=shuffle(r,STREETS);J.lbName=st[0];J.paName=st[1];J.pbName=st[2];J.clue=Math.floor(r()*CLUES.length);
    J.ins.push(go(p,`Control to Field Day. ${F} ${nm} at ${site.name} tripped at 07:52 on earth fault, and it's locked out: about ${J.cust} customers are off. Head to ${site.name} and check the protection.`));GO(p);
    const fl={kind:'flags',text:`Read the relay flags on ${F} ${nm} and report what they show.`,un:null};
    if(twist==='reclose'){fl.text=`Read the flags on ${F} ${nm}, reset them and close it again. It's probably a transient.`;fl.un={t:'refuse',fix:`You're right: on an underground cable it won't be a transient, and closing onto it again could make it worse. Just read the flags and leave it open.`};CALL();}
    J.ins.push(fl);B(`flags:${at}`,'Read the relay flags');
    J.ins.push({kind:'patrol',text:`Earth fault, so it's the cable. Patrol the route to the ${R.short}: ${J.paName} as far as the link box in ${J.lbName}, then ${J.pbName} on to the ${R.short}. Look for anything that could have damaged it, and tell me which stretch it's in.`});
    B('go:pa',`Patrol ${J.paName}`);B('go:pb',`Patrol ${J.pbName}`);B('sec:'+J.sec,`Report the damage in ${J.sec==='A'?J.paName:J.pbName}`);
    J.ins.push({kind:'links',at:'lb',text:`Go to the link box in ${J.lbName} and take out the links, so the damaged stretch is cut off from the rest. Fit a Danger notice on the link box.`});
    B('go:lb',`Drive to the link box in ${J.lbName}`);B('links-','Take out the links');B('ldanger+','Fit the Danger notice on the link box');
    if(J.sec==='B'){J.ins.push({kind:'close',at:p,fault:true,text:`Now close ${F} ${nm} at ${site.name}. That puts back the customers between ${site.name} and the link box.`});GO(p);B('close:'+at,`Close ${F} ${nm}`);
      J.ins.push({kind:'rmuiso',at:m.r,text:`Last thing: at the ${R.short}, make sure the ring switch towards ${nm} is open, then lock it and fit a Danger notice. That leaves the damaged stretch dead from both ends for the jointers.`});
      GO(m.r);if(m.s===0)B(`ropen:${m.r}:0`,`Open the ring switch towards ${nm}`);B(`rlock+:${m.r}:${m.s}`,'Lock the ring switch');B(`rdanger+:${m.r}:${m.s}`,'Fit the Danger notice');}
    else{J.ins.push({kind:'rmuclose',at:m.r,text:`Now go to the ${R.short} and close the ring switch towards ${sideNm(m.r,1)}: it's the open point. That back-feeds the customers between the link box and the ${R.short}.`});
      GO(m.r);B(`rclose:${m.r}:1`,'Close the ring switch at the open point');
      J.ins.push({kind:'lockoff',at:p,text:`Last thing: back at ${site.name}, lock off ${F} ${nm} and fit a Danger notice. That leaves the damaged stretch dead from both ends for the jointers.`});
      GO(p);B('lock+:'+at,'Lock it off');B('danger+:'+at,'Fit the Danger notice');}}
  if(type==='ohl'){const work=J.work=pick(r,OHWORK);
    J.ins.push(go('pp',`Control to Field Day. The overhead line from ${nm} out to Windy Farm needs to be made dead ${work}. Head to the Pylon Lane pole switch.`));GO('pp');
    J.ins.push({kind:'polopen',at:'pp',text:`At Pylon Lane, open the pole switch with the operating handle, lock it and fit a Danger notice.`});B('popen','Open the pole switch');B('plock+','Lock it');B('pdanger+','Fit the Danger notice');
    J.ins.push(go('wf','Now head to the work site at Windy Farm.'));GO('wf');
    const e={kind:'ohearth',at:'wf',text:'Prove the line dead at the work site, then fit portable earths on both sides of the work: first on the pole towards Pylon Lane, then on the pole towards the farm.'};
    if(twist==='oneearth'){e.text='Prove the line dead, then fit one set of portable earths on the pole towards Pylon Lane. It\'s a short job: one set will do.';e.un={t:'refuse',fix:'Fair point: earths on both sides of the work, every time. Prove it dead, then fit both sets, Pylon Lane side first.'};CALL();}
    if(twist==='lightning'){e.light=true;e.text='There\'s thunder about, but crack on: prove the line dead and get the earths on both sides before it gets close.';
      e.un={t:'refuse',wait:30,fix:'Agreed: nobody touches an overhead line with lightning about. … Right, that storm has passed over now. Prove the line dead and fit the earths on both sides, Pylon Lane side first.'};CALL();}
    J.ins.push(e);B('prove:wf','Prove the line dead');B('pe+:0','Fit the earths towards Pylon Lane');B('pe+:1','Fit the earths towards the farm');
    J.ins.push({kind:'permit',at:'wf',text:`Issue a Permit to Work to the overhead line crew ${work}.`});B('ptw:wf','Issue the Permit to Work');}
  if(type==='lv'){const w=J.w=Math.floor(r()*4),way=SITES.pj.ways[w],work=J.work=pick(r,LVWORK);J.house=3+2*Math.floor(r()*12);J.way=way;
    J.ins.push(go('pj',`Control to Field Day. The LV jointers need ${way} off ${work}. Head to the Joule Park LV pillar.`));GO('pj');
    J.ins.push({kind:'lvoff',at:'pj',text:`At the pillar, take out the three fuses on way ${w+1}, ${way}. Fit fuse-carrier locks and a Danger notice.`});
    ['L1','L2','L3'].forEach((L,n)=>B(`fuse-:${w}:${n}`,`Take out the ${L} fuse`));B('flock+:'+w,'Fit the fuse-carrier locks');B('fdanger+:'+w,'Fit the Danger notice');
    J.ins.push({kind:'lvprove',at:'pj',text:`Prove way ${w+1} dead on all three phases.`});
    if(twist==='lvgen'){J.lvgen=true;B('live','Prove it dead, find it still live, and tell Control');B('knock',`Knock at number ${J.house}: get their generator switched off`);}
    B('prove:pj:'+w,`Prove way ${w+1} dead`);
    J.ins.push({kind:'permit',at:'pj',text:`Brief the jointers and issue their Permit to Work on way ${w+1}, ${way}.`});B('ptw:pj:'+w,'Issue the Permit to Work');}
  if(type==='gen'){const work=J.work=pick(r,WORK);
    J.ins.push(go('ch',`Control to Field Day. ${nm} at ${site.name} is coming off ${work}, and Sunnyvolt Care Home is on it. The mobile generator has been delivered there: go and get the home onto it.`));GO('ch');
    const on={kind:'genon',at:'ch',text:'Connect the generator and start it. Then change the home over: switch the mains off first, then close the generator breaker.'};
    if(twist==='parallel'){on.text='Connect the generator and start it. Then close the generator breaker first and switch the mains off after, so the residents don\'t even get a flicker.';
      on.un={t:'refuse',fix:'Fair: with no synchronising gear you can\'t run it alongside the mains. Connect and start it, switch the mains off first, then close the generator breaker. They\'ll get a few seconds\' blip.'};CALL();}
    J.ins.push(on);B('gcab+','Connect the generator cables');B('grun+','Start the generator');B('mains-','Switch the mains off');B('gcb+','Close the generator breaker');
    J.ins.push({kind:'genwait',at:'ch',text:`The home's on the generator. Stand by there while the jointers work on ${nm}, and report when you're ready.`});
    J.ins.push({kind:'genback',at:'ch',text:`${nm} is back on. Change the home back: open the generator breaker first, then switch the mains back on. Then stop the generator and disconnect it.`});
    B('gcb-','Open the generator breaker');B('mains+','Switch the mains back on');B('grun-','Stop the generator');B('gcab-','Disconnect the generator');}
  if(type==='hand'){
    J.ins.push(go(p,`Control to Field Day. The morning jointing crew on ${J.permitNo}, ${F} ${nm} at ${site.name}, are going home, and the afternoon crew are taking over. Go and transfer the permit.`));GO(p);
    J.ins.push({kind:'handover',at:p,text:`Check the afternoon crew's copy of ${J.permitNo} against the switchboard, then sign the transfer. If anything doesn't match, stop.`});
    if(twist==='handbad'){J.bad=pick(r,['no','circuit','earth']);CALL();}
    B('hsign','Sign the transfer');}
  return J;}

/* ---------- Shifts: which jobs, where, and the weather ---------- */
const CAREER=[
  {rank:'Trainee',name:'First week',jobs:[['iso',null],['rest',null]]},
  {rank:'Trainee',name:'Listen to Control',jobs:[['iso','name'],['nop',null],['rest','closepermit']]},
  {rank:'Craftsperson',name:'Down the street',jobs:[['lv',null],['iso','noprove'],['nop','earthedside']]},
  {rank:'Craftsperson',name:'The care home',wx:'rain',jobs:[['gen',null],['iso','mishear'],['rest','rushed']]},
  {rank:'Competent person',name:'Up the pole',jobs:[['ohl','oneearth'],['iso','permitlive'],['lv','lvgen']]},
  {rank:'Competent person',name:'Handover day',wx:'fog',jobs:[['hand','handbad'],['nop','diagram'],['iso','wrongsite']]},
  {rank:'Authorised person',name:'Fault day',jobs:[['fault',null],['iso','backfeed'],['rest','twojobs']]},
  {rank:'Authorised person',name:'Thunder',wx:'storm',jobs:[['ohl','lightning'],['gen','parallel'],['iso','wrongearth']]},
  {rank:'Senior authorised person',name:'Everything at once',jobs:[['fault','reclose'],['hand','handbad'],['lv','lvgen'],['iso','backfeed']]},
  {rank:'Senior authorised person',name:'Final assessment',wx:'rain',jobs:[['iso','name'],['fault',null],['ohl','oneearth'],['rest','twojobs'],['gen','parallel']]}];
function planFor(r,mode,cn){
  if(mode==='learn')return{list:[['iso',null]],wx:'dry',learn:true};
  if(mode==='expo')return{list:[['iso',pick(r,['backfeed','noprove','name'])]],wx:'dry'};
  if(mode==='career'){const c=CAREER[cn];return{list:c.jobs,wx:c.wx||'dry'};}
  const n=mode==='weekly'?7:4,x=r(),wx=x<.4?'dry':x<.7?'rain':x<.85?'fog':'storm';
  let types=mode==='weekly'?['iso',...shuffle(r,TYPES.filter(t=>t!=='iso')).slice(0,6)]:['iso',...shuffle(r,TYPES.filter(t=>t!=='iso')).slice(0,3)];
  types=shuffle(r,types);
  const nTw=mode==='weekly'?5:2+(r()<.5?1:0),tw=new Set(shuffle(r,types.map((t,k)=>k)).slice(0,nTw));
  const list=types.map((t,k)=>{if(!tw.has(k))return[t,null];if(t==='ohl'&&wx==='storm')return[t,'lightning'];return[t,pick(r,TWISTS[t])];});
  return{list,wx,end:mode==='weekly'?18*60:END};}
// where each job is: a feeder of its own, and a ring main unit of its own for any job that touches one
function place(r,list,learn){if(learn)return[makeJob(r,'iso',null,'hw',1)];
  const used=new Set(),rU=new Set(),out=[],needR=([ty,tw])=>tw==='backfeed'||ty==='nop'||ty==='fault';
  list.forEach(([ty])=>{if(FIXED[ty])used.add(FIXED[ty].join(''));});
  // jobs that need a ring main unit of their own are placed first, so the others can't use them all up
  const order=list.map((x,k)=>k).sort((a,b)=>needR(list[b])-needR(list[a]));
  const made=order.map(k=>{const [ty,tw]=list[k];let p,i;
    if(FIXED[ty])[p,i]=FIXED[ty];
    else{const needR=tw==='backfeed'||ty==='nop'||ty==='fault';let k=0;
      do{p=pick(r,SUBS);i=Math.floor(r()*3);k++;const m=rmuOf(p,i);if(used.has(p+i))continue;if(needR&&!m)continue;if(m&&rU.has(m.r))continue;break;}while(k<400);
      used.add(p+i);}
    const m=rmuOf(p,i);if(m)rU.add(m.r);return[k,[ty,tw,p,i]];});
  // then made in the shift's order, so the random numbers are drawn the same way every time
  made.sort((a,b)=>a[0]-b[0]).forEach(([k,[ty,tw,p,i]])=>out.push(makeJob(r,ty,tw,p,i)));
  return out;}

/* ---------- The state of the shift ---------- */
let G=null;
function newSite(k){const s=SITES[k];
  if(s.kind==='sub')return{panels:[{id:'IN',name:'Transformer incomer',inc:true},...s.f.map((n,i)=>({id:'F'+(i+1),name:n,i}))].map(p=>({...p,cb:true,lock:false,danger:false,earth:false,elock:false,caution:false,proved:null,ptw:null,ptw2:null,trip:null}))};
  if(s.kind==='rmu')return{sw:[{closed:true,note:null,lock:false,danger:false},{closed:false,note:null,lock:false,danger:false}]};// the open point is the second switch
  if(s.kind==='pole')return{closed:true,lock:false,danger:false};
  if(s.kind==='span')return{proved:null,e:[false,false],ptw:null};
  if(s.kind==='pillar')return{ways:s.ways.map(()=>({f:[true,true,true],lock:false,danger:false,proved:null,ptw:null}))};
  if(s.kind==='home')return{cab:false,run:false,gcb:false,mains:true};
  if(s.kind==='lb')return{links:true,danger:false};
  return{};}
// a cable fault's link box and the two stretches to patrol, placed along the road from the substation to the ring main unit
function faultSites(j){const a=SITES[j.p],b=SITES[j.r],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),sg=(a.x+b.x)/2<180?-1:1,nx=-dy/L*16*sg,ny=dx/L*16*sg,pt=f=>({x:Math.round(a.x+dx*f+nx),y:Math.round(a.y+dy*f+ny)});
  const up=ny<0;SITES.pa={name:j.paName,short:j.paName,kind:'patrol',...pt(.22),tmp:1,sec:'A',up};SITES.lb={name:`the link box in ${j.lbName}`,short:'Link box',kind:'lb',...pt(.5),tmp:1,up};SITES.pb={name:j.pbName,short:j.pbName,kind:'patrol',...pt(.78),tmp:1,sec:'B',up};}
function startShift(mode,cn,custom,forceSeed){closeOv();clearTimeout(expoIdle);Object.keys(SITES).forEach(k=>{if(SITES[k].tmp)delete SITES[k];});
  const date=todayUK(),week=mondayUK();if(mode==='career'&&cn==null)cn=careerAt();
  const seed=mode==='daily'?hashStr('fd|'+date):mode==='weekly'?hashStr('fd|week|'+week):mode==='career'?hashStr('fd|career|'+cn):forceSeed!=null?forceSeed:(Math.random()*2**31)|0;
  const r=rngFrom(seed),pl=custom||planFor(r,mode,cn);
  G={mode,cn,seed,date,week,t:START,end:pl.end||END,at:'depot',score:0,minor:0,crit:0,calls:0,callsMax:0,wx:pl.wx,jobs:place(r,pl.list,pl.learn),ji:0,sites:{},sel:null,radio:'ask',reply:null,log:[],over:false,seen:{},vis:new Set(),hints:mode==='learn'||mode==='expo'};
  G.jobs.forEach(j=>{({ohl:['pp','wf'],lv:['pj'],gen:['ch']}[j.type]||[]).forEach(k=>G.vis.add(k));if(j.type==='fault'){faultSites(j);['pa','lb','pb'].forEach(k=>G.vis.add(k));}});
  ROADS=BASE_ROADS.concat(EXTRA_ROADS.filter(([a,b])=>(!SITES[a].extra||G.vis.has(a))&&(!SITES[b].extra||G.vis.has(b))));
  const fj=G.jobs.find(j=>j.type==='fault');if(fj)ROADS=ROADS.concat([[fj.p,'pa'],['pa','lb'],['lb','pb'],['pb',fj.r]]);
  Object.keys(SITES).forEach(k=>{if(k!=='depot')G.sites[k]=newSite(k);});
  // the world as each job finds it: a restore or handover starts isolated, earthed and under permit; a fault has tripped; and so on
  G.jobs.forEach(J=>{const P=SITES[J.p].kind==='sub'&&G.sites[J.p].panels[J.i+1];
    if(J.type==='rest'||J.type==='hand'){Object.assign(P,{cb:false,lock:true,danger:true,earth:true,elock:true,caution:true,proved:START-120});P.ptw={no:J.permitNo};if(J.permit2)P.ptw2={no:J.permit2};}
    if(J.type==='nop'&&J.earthed){G.sites[J.r].sw[1].note={no:J.permitNo};}
    if(J.type==='nop'&&J.diagram){const R=G.sites[J.r];R.sw[0].closed=false;R.sw[1].closed=true;}
    if(J.backfeed){const m=rmuOf(J.p,J.i);J.bfR=m.r;J.bfS=m.s;G.sites[m.r].sw.forEach(w=>{w.closed=true;});}
    if(J.type==='fault'){P.cb=false;P.trip='Earth fault, stage 1 · auto-reclose locked out';}});
  G.callsMax=G.jobs.filter(J=>J.twist).length;
  if(mode==='expo')G.expoEnd=Date.now()+180000;
  $('start').hidden=true;$('modeTag').textContent={daily:'Today · '+date.slice(8)+'/'+date.slice(5,7),weekly:'This week',practice:'Practice',learn:'First job',career:'Career '+((cn||0)+1)+'/10',expo:'3 minutes'}[mode];
  jobStart();render();
  if(mode==='career'){const c=CAREER[cn];ov(`<h2>Career · shift ${cn+1} of ${CAREER.length}</h2><p class="fd-rank">${esc(c.rank)} · <b>${esc(c.name)}</b></p><p>${c.jobs.length} jobs${c.wx&&c.wx!=='dry'?`, and the forecast is ${WX[c.wx].name.toLowerCase()}`:''}. To pass: every job done, with no slips.</p><div class="go"><button type="button" class="btn primary" data-a="ovok">Start the shift</button></div>`);}}
const J=()=>G.jobs[G.ji],I=()=>J()&&J().ins[J().k];
const lightningNow=()=>{const i=I();return !!(G&&i&&i.light&&i.un);};
function jobStart(){const j=J();j.t0=G.t;G.radio='ask';G.reply=null;note(`Job ${G.ji+1}: ${TYPE_NAME[j.type].toLowerCase()} · ${SITES[{nop:j.r,ohl:'pp',lv:'pj',gen:'ch'}[j.type]||j.p].name}`,'job');}
function note(t,k){G.log.unshift({m:G.t,t,k:k||''});}
function did(tok,label){if(G&&J()&&!G.ended)J().acts.push({tok,label,m:G.t});}
function spend(m){G.t+=m;}
function toast(t){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>{e.hidden=true;},3600);}
function points(n,why){G.score+=n;J().score+=n;if(why)note(`${n>0?'+':''}${n} · ${why}`,n>0?'pos':'neg');}

/* ---------- Incidents: a slip costs points; a dangerous one, or a third slip, sends you home ---------- */
function incident(level,text){const j=J();j.incidents.push({level,text});if(level==='critical')G.crit++;else G.minor++;points(level==='critical'?PTS.critical:PTS.minor,text);
  ov(`<h2 class="${level}">${level==='critical'?'Dangerous occurrence':'Near miss'}</h2><p>${esc(text)}</p>${level==='critical'?'<p class="fd-hurt">In real life someone could have been badly hurt. The shift is over for you: you\'re stood down while it\'s investigated.</p>':'<p>Logged. Take more care: three slips, or one dangerous one, and you\'re sent home.</p>'}<div class="go"><button type="button" class="btn primary" data-a="ovok">${level==='critical'||G.minor>=3?'See your shift':'Carry on'}</button></div>`);
  if(level==='critical'||G.minor>=3)G.over=true;}

/* ---------- The radio: answering Control ---------- */
// Control corrects an instruction: drop it, end the job there, or carry on with the corrected words
function fixIns(ins,un){const j=J();ins.un=null;G.reply='Control: '+un.fix;
  if(un.fx==='drop'){j.ins.splice(j.k,1);G.radio='ask';return;}
  if(un.fx==='end'){ins.text=un.fix;ins.kind='none';j.ins=j.ins.slice(0,j.k+1);G.radio='work';return;}
  if(ins.kind==='go')ins.site=j.p;
  ins.text=un.fix;ins.prove=true;ins.fixed=true;if(un.wait){spend(un.wait);note(`Waited ${un.wait} minutes.`);}if(ins.rushed)j.rushed=false;G.radio='work';
  // corrected to where you already are
  if(ins.kind==='go'&&G.at===ins.site){did('go:'+G.at,`Already at ${SITES[G.at].name}`);arrive();}}
function answer(a){const ins=I();if(!ins||G.over)return;const un=ins.un,j=J();
  if(G.radio==='ask'){
    if(a==='do'){G.radio='work';note('“Received, will do.”');if(ins.kind==='go'&&G.at===ins.site){did('go:'+G.at,`Already at ${SITES[G.at].name}`);arrive();}}
    else if(a==='query'){spend(T.query);if(un&&un.t==='query'){G.calls++;points(PTS.call,'Good catch: you queried a confused instruction');did('call',twistLine(j));fixIns(ins,un);}
      else{G.reply=`Control: I'll repeat: ${ins.text}`;note('“Say again?” Control repeated it.');}}
    else if(a==='refuse'){spend(T.refuse);refuse();}
    render();return;}
  if(G.radio==='work'){if(a==='refuse'){spend(T.refuse);refuse();}else if(a==='report'){report();}
    else if(a==='secA'||a==='secB')patrolReport(a.slice(3));
    else if(a==='query'){spend(T.query);if(un&&un.t==='query'){G.calls+=.5;points(20,'Control clarified it');did('call',twistLine(j));fixIns(ins,un);}
      else{G.reply=`Control: I'll repeat: ${ins.text}`;note('“Say again?” Control repeated it.');}}
    render();}}
function refuse(){const ins=I(),un=ins.un,j=J();
  // a refusal at an earthed ring switch is right however it was asked
  if(ins.kind==='rmuclose'&&j.earthed&&!j.refused){j.refused=true;G.calls++;points(PTS.call,'Right call: you refused to close onto a cable under permit');did('call',twistLine(j));fixIns(ins,{fx:'end',fix:`Thanks for stopping. Our mistake: ${j.towardNm} is earthed under ${j.permitNo}. Leave the ring main unit as it is; that job's cancelled.`});return;}
  if(un&&un.t==='refuse'){G.calls++;points(PTS.call,'Right call: you refused an unsafe instruction');did('call',twistLine(j));fixIns(ins,un);return;}
  if(un&&un.t==='query'){G.calls+=.5;points(20,'Control clarified it');did('call',twistLine(j));fixIns(ins,un);return;}
  points(-30,'You refused a safe instruction');did('xrefuse','Refused a safe instruction');G.reply=`Control: That one's safe as it stands. ${ins.text}`;}
// which stretch the damage is in, after the patrol
function patrolReport(s){const j=J(),nmOf=x=>x==='A'?j.paName:j.pbName;spend(T.report);did('sec:'+s,`Reported the damage in ${nmOf(s)}`);
  if(s!==j.sec){incident('minor',`You reported the damage in ${nmOf(s)}, but it's in ${nmOf(j.sec)}. Control would have switched customers back on onto the fault. Patrol the whole route before you report.`);G.reply=`Control: A member of the public has just rung about damage in ${nmOf(j.sec)}, so we'll go with that.`;}
  else G.reply=`Control: Thanks: damage in ${nmOf(s)}.`;
  note(`Reported the damage in ${nmOf(j.sec)}.`);j.k++;G.radio='ask';}
// what an instruction still needs done
function needs(ins){const j=J(),S=G.sites[j.p],P=S&&S.panels&&S.panels[j.i+1],o=[],at=G.sites;
  switch(ins.kind){
    case 'go':if(G.at!==ins.site)o.push(`Drive to ${SITES[ins.site].name}`);break;
    case 'open':if(P.cb)o.push(ins.un&&j.twist==='name'?`Open ${j.wrongF} ${j.nm}`:ins.un&&j.twist==='mishear'?'Open F… (you didn\'t catch it)':`Open ${j.F} ${j.nm}`);if(!P.lock)o.push('Lock it off');if(!P.danger)o.push('Fit the Danger notice');break;
    case 'earth':if(ins.prove!==false&&(!P.proved||P.cb))o.push('Prove it dead (tester, L1, L2, L3, tester)');if(!P.earth)o.push(ins.un&&j.twist==='wrongearth'?'Apply the earth on IN, the incomer':'Apply the circuit earth');if(!P.elock)o.push('Lock the earth');if(!P.caution)o.push('Fit the Caution notice');break;
    case 'permit':if(ins.at==='wf'){if(!at.wf.ptw)o.push('Write and issue the Permit to Work');}else if(ins.at==='pj'){if(!at.pj.ways[j.w].ptw)o.push('Write and issue the Permit to Work');}else if(!P.ptw)o.push('Write and issue the Permit to Work');break;
    case 'cancel':if(P.ptw)o.push('Get the signature and cancel the permit');break;
    case 'unearth':if(P.elock)o.push('Remove the lock on the earth');if(P.caution)o.push('Remove the Caution notice');if(P.earth)o.push('Remove the circuit earth');break;
    case 'close':if(P.lock)o.push('Remove your lock');if(P.danger)o.push('Remove the Danger notice');if(!P.cb)o.push(`Close ${j.F}`);break;
    case 'lockoff':if(!P.lock)o.push(`Lock off ${j.F}`);if(!P.danger)o.push('Fit the Danger notice');break;
    case 'flags':if(!P.flagsRead)o.push('Read the relay flags');break;
    case 'patrol':['pa','pb'].forEach(k=>{if(!G.seen[k])o.push(`Patrol ${SITES[k].name}`);});o.push('Report which stretch the damage is in');break;
    case 'links':if(at.lb.links)o.push('Take out the links');if(!at.lb.danger)o.push('Fit the Danger notice');break;
    case 'rmuclose':{const R=at[j.r];if(!R.sw[1].closed)o.push('Close the ring switch');break;}
    case 'rmuopen':{const R=at[j.r];if(R.sw[0].closed)o.push('Open the ring switch');break;}
    case 'rmuopenbf':{const R=at[j.bfR];if(R.sw[j.bfS].closed)o.push(`Open the ring switch towards ${j.nm}`);break;}
    case 'rmuiso':{const w=at[j.r].sw[j.ms];if(w.closed)o.push(`Open the ring switch towards ${j.nm}`);if(!w.lock)o.push('Lock it');if(!w.danger)o.push('Fit the Danger notice');break;}
    case 'polopen':{const W=at.pp;if(W.closed)o.push('Open the pole switch');if(!W.lock)o.push('Lock it');if(!W.danger)o.push('Fit the Danger notice');break;}
    case 'ohearth':{const W=at.wf;if(!W.proved||at.pp.closed)o.push('Prove the line dead');if(!W.e[0])o.push('Earths on the pole towards Pylon Lane');if(!W.e[1]&&!(ins.un&&j.twist==='oneearth'))o.push('Earths on the pole towards the farm');break;}
    case 'lvoff':{const W=at.pj.ways[j.w];W.f.forEach((f,n)=>{if(f)o.push(`Take out the L${n+1} fuse`);});if(!W.lock)o.push('Fit the fuse-carrier locks');if(!W.danger)o.push('Fit the Danger notice');break;}
    case 'lvprove':{const W=at.pj.ways[j.w];if(!W.proved||wayLive(j.w))o.push(`Prove way ${j.w+1} dead`);break;}
    case 'knock':if(!j.genOff)o.push(`Knock at number ${j.house}`);break;
    case 'genon':{const H=at.ch;if(!H.cab)o.push('Connect the generator cables');if(!H.run)o.push('Start the generator');if(H.mains)o.push('Switch the mains off');if(!H.gcb)o.push('Close the generator breaker');break;}
    case 'genback':{const H=at.ch;if(H.gcb)o.push('Open the generator breaker');if(!H.mains)o.push('Switch the mains back on');if(H.run)o.push('Stop the generator');if(H.cab)o.push('Disconnect the generator');break;}
    case 'handover':if(!j.handDone)o.push('Check their copy in the permit book, then sign or stop');break;}
  const where=whereOf(ins,j);
  if(where&&G.at!==where&&ins.kind!=='patrol')o.unshift(`Drive to ${SITES[where].name}`);
  return o;}
const whereOf=(ins,j)=>ins.kind==='go'||ins.kind==='none'||ins.kind==='patrol'||ins.kind==='genwait'?null:ins.at||(j.type==='nop'?j.r:j.p);
function report(){const ins=I(),n=needs(ins),j=J();spend(T.report);
  if(n.length){points(-10,'Reported before it was done');G.reply=`Control: I don't think that's finished yet: ${n[0].toLowerCase()}.`;return;}
  G.reply=null;
  if(ins.kind==='genwait'){spend(40);note('Stood by at the care home for 40 minutes while the jointers worked.');}
  if(j.diagram&&ins.un&&ins.kind==='rmuclose'){points(-20,'The switches didn\'t match Control\'s diagram, and you didn\'t say');G.reply='Control: Hang on, the switches aren\'t how our diagram shows them? You should have told me. Leave it as it is: that job\'s off.';j.ins=j.ins.slice(0,j.k+1);}
  note(`Reported: ${ins.kind==='none'?'nothing done, as agreed':'done'}.`);
  if(ins.un&&ins.un.t==='refuse'&&j.twist!=='earthedside'){note('You carried out an unsafe instruction, but you should have challenged it.','neg');}
  j.k++;if(j.k>=j.ins.length)jobDone();else G.radio='ask';}
function jobDone(){const j=J();points(PTS.job,'Job done safely');j.t1=G.t;
  const last=G.ji>=G.jobs.length-1;
  const what={iso:`${j.F} ${j.nm} isolated, earthed and under permit`,rest:j.twist==='twojobs'?`${j.F} ${j.nm} left earthed for the other crew`:`${j.F} ${j.nm} back on`,nop:'Open point sorted',
    fault:'Fault found, customers back on, damaged stretch isolated for the jointers',ohl:'The line at Windy Farm dead, earthed and under permit',lv:`Way ${(j.w||0)+1} dead and under permit`,gen:'The care home kept on, and back on the mains',hand:`${j.permitNo} handed over`}[j.type];
  ov(`<h2>Job ${G.ji+1} done</h2><p>${esc(what)} at ${fmt(G.t)}, ${Math.round(G.t-j.t0)} minutes.</p>
    <ul class="fd-sum">${j.incidents.map(x=>`<li class="neg">${esc(x.text)}</li>`).join('')}${j.twist&&!j.incidents.length?`<li class="pos">${esc(twistLine(j))}</li>`:''}</ul>
    <div class="go"><button type="button" class="btn primary" data-a="${last?'end':'next'}">${last?'End of shift':'Next job'}</button></div>`);}
function nextJob(){G.ji++;if(G.ji>=G.jobs.length){endShift();return;}jobStart();render();}
/* ---------- Driving ---------- */
function drive(k){if(G.over||G.driving||k===G.at)return;const m=driveTime(G.at,k);G.driving={from:G.at,to:k,m};
  const there=()=>{spend(m);note(`Drove to ${SITES[k].name} (${m} min${G.wx!=='dry'?', '+WX[G.wx].name.toLowerCase():''}).`);G.at=k;G.driving=null;G.sel=null;G.showMap=false;did('go:'+k,`Drove to ${SITES[k].name}`);arrive();render();};
  if(window.__FD_TEST){there();return;}render();setTimeout(there,900);}
const faultJob=()=>G.jobs.find(x=>x.type==='fault');
function arrive(){const s=SITES[G.at];
  if(s.kind==='patrol'&&!G.seen[G.at]){G.seen[G.at]=true;const fj=faultJob();note(`Patrolled ${s.name}: ${fj&&fj.sec===s.sec?CLUES[fj.clue]:NOCLUE}`);}
  const ins=I();if(ins&&ins.kind==='go'&&G.radio==='work'&&G.at===ins.site){J().k++;G.radio='ask';G.reply=null;if(J().k>=J().ins.length)jobDone();}
  else if(ins&&ins.kind==='go'&&G.radio==='work'&&G.at!==ins.site){toast(`That's ${s.name}. Control sent you to ${SITES[ins.site].name}.`);}}

/* ---------- Doing the work ---------- */
const isJobPanel=pi=>{const j=J();return j&&G.at===j.p&&pi===j.i+1;};
// is this panel's cable live? From its own breaker, or back-fed from the far end (a ring main unit left closed)
function cableLive(site,pi){const S=G.sites[site],P=S.panels[pi];if(P.inc)return true;if(P.cb)return true;
  const j=G.jobs.find(x=>x.backfeed&&x.p===site&&x.i+1===pi);if(j&&!j.bfOff)return true;return false;}
// a cable fault: is the damaged stretch connected to a supply? Stretch A runs from the substation to the link box, B on to
// the ring main unit; the ring main unit feeds B if its switch towards the feeder and the switch on the other side are both on
function faultLive(j){const P=G.sites[j.p].panels[j.i+1],R=G.sites[j.r],L=G.sites.lb.links,fromR=R.sw[j.ms].closed&&R.sw[1-j.ms].closed;
  return j.sec==='A'?(P.cb||(L&&fromR)):((P.cb&&L)||fromR);}
const wayLive=w=>{const W=G.sites.pj.ways[w];if(W.f.some(Boolean))return true;const j=G.jobs.find(x=>x.lvgen&&x.w===w);return !!(j&&!j.genOff);};
function act(a){if(!G||G.over)return;const kind=SITES[G.at].kind;
  const f={rmu:actRmu,pole:actPole,span:actSpan,pillar:actPillar,home:actHome,lb:actLb}[kind];if(f){f(a);render();return;}
  if(kind!=='sub')return;
  const pi=G.sel;if(pi==null){toast('Tap a panel first.');return;}const S=G.sites[G.at],P=S.panels[pi],lbl=`${P.id} ${P.name}`,tk=`${G.at}:${P.id}`,j=J(),ins=I();
  if(ins&&ins.un&&j.twist==='mishear'&&ins.kind==='open'&&G.at===j.p&&a!=='flags'){if(!j.misSlip){j.misSlip=true;incident('minor','You started operating on an instruction you only half heard. If you didn\'t catch all of it, say "Say again?" before you touch anything.');}render();return;}
  const wrong=!isJobPanel(pi);
  switch(a){
    case 'flags':if(!P.trip){toast(`No flags showing on ${P.id}.`);return;}spend(1);P.flagsRead=true;did('flags:'+tk,'Read the relay flags');note(`${P.id} relay flags: ${P.trip}.`);break;
    case 'open':if(!P.cb)return;if(P.lock){toast('It\'s locked.');return;}spend(T.op);P.cb=false;P.proved=null;did('open:'+tk,`Opened ${lbl}`);note(`Opened ${lbl}.`);
      if(P.inc)incident('minor',`You opened the transformer incomer at ${SITES[G.at].name}: the whole substation went off. Always check the label before you operate.`);
      else if(wrong&&j.twist==='name'&&ins&&ins.un&&P.id===j.wrongF)incident('minor',`Control said ${j.wrongF} but called it ${j.nm}. On this board ${P.id} is ${P.name}, and ${j.nm} is ${j.F}. When the number and the name don't match, don't operate anything: press Say again? and let Control confirm. About ${1500+P.i*700} customers went off. Close it again, then press Say again?.`);
      else if(wrong)incident('minor',`You opened ${lbl}, not the circuit Control asked for. About ${1500+P.i*700} customers went off. Close it again and find the right panel.`);break;
    case 'close':if(P.cb)return;if(P.lock){toast('Remove your padlock first.');return;}if(P.earth){toast('Interlocked: the circuit earth is on. Remove it first.');return;}
      if(P.ptw||P.ptw2){const no=(P.ptw||P.ptw2).no;P.cb=true;did('close:'+tk,`Closed ${lbl}`);incident('critical',`You closed ${lbl} while ${no} was still in force: there could have been people working on that cable.`);break;}
      spend(T.op);P.cb=true;P.proved=null;did('close:'+tk,`Closed ${lbl}`);note(`Closed ${lbl}.`);
      {const fj=faultJob();if(fj&&fj.p===G.at&&fj.i+1===pi&&faultLive(fj)){P.cb=false;incident('critical',`You closed ${lbl} onto the damaged cable${G.sites.lb.links?' with the links still in':''}. Closing onto a cable fault can blow the switchgear apart in front of you, and it makes the damage worse. Find the fault and cut it out first.`);break;}}
      if(P.trip){P.trip=null;note(`${P.id} held. Customers back on.`);}break;
    case 'lock':if(P.cb){toast('Lock it off once it\'s open.');return;}spend(T.lock);P.lock=!P.lock;did((P.lock?'lock+:':'lock-:')+tk,P.lock?`Locked off ${P.id}`:`Removed the padlock on ${P.id}`);note(`${P.lock?'Fitted':'Removed'} the padlock on ${P.id}'s breaker.`);break;
    case 'danger':if(P.cb&&!P.danger){toast('The Danger notice goes on once it\'s open and locked off.');return;}spend(T.note);P.danger=!P.danger;did((P.danger?'danger+:':'danger-:')+tk,`${P.danger?'Fitted':'Removed'} the Danger notice on ${P.id}`);note(`${P.danger?'Fitted':'Removed'} the Danger notice on ${P.id}.`);break;
    case 'earth':if(P.earth){if(P.elock){toast('Remove the padlock on the earth switch first.');return;}
      if(P.ptw||P.ptw2){const no=(P.ptw||P.ptw2).no;P.earth=false;did('earth-:'+tk,`Removed the circuit earth on ${P.id}`);incident('critical',`You took the earth off ${lbl} while ${no} was still in force. The working party's safety depends on that earth until they've signed the permit clear.`);break;}
      spend(T.earth);P.earth=false;did('earth-:'+tk,`Removed the circuit earth on ${P.id}`);note(`Removed the circuit earth on ${P.id}.`);break;}
      if(P.cb){toast('Interlocked: open the breaker first.');return;}
      if(cableLive(G.at,pi)){P.earth=true;did('earth+:'+tk,`Applied the circuit earth on ${P.id}`);incident('critical',`You applied the earth to ${lbl} while the cable was still live, back-fed from its far end. That's a flashover in your face. This is why you prove it dead first, every time.`);break;}
      spend(T.earth);P.earth=true;did('earth+:'+tk,`Applied the circuit earth on ${P.id}`);note(`Applied the circuit earth on ${P.id}.`);
      if(!P.proved)incident('minor',`You earthed ${lbl} without proving it dead first. It was dead this time, but you couldn't have known that.`);break;
    case 'elock':if(!P.earth){toast('Apply the earth before you lock it.');return;}spend(T.lock);P.elock=!P.elock;did((P.elock?'elock+:':'elock-:')+tk,`${P.elock?'Locked':'Unlocked'} the earth on ${P.id}`);note(`${P.elock?'Fitted':'Removed'} the padlock on ${P.id}'s earth switch.`);break;
    case 'caution':if(!P.earth&&!P.caution){toast('The Caution notice goes on the earth once it\'s applied.');return;}spend(T.note);P.caution=!P.caution;did((P.caution?'caution+:':'caution-:')+tk,`${P.caution?'Fitted':'Removed'} the Caution notice on ${P.id}`);note(`${P.caution?'Fitted':'Removed'} the Caution notice on ${P.id}.`);break;}
  render();}
function actRmu(a){const R=G.sites[G.at],s=+a.slice(-1),w=R.sw[s],j=J(),nm=sideNm(G.at,s),tk=`${G.at}:${s}`;if(!w)return;
  if(a.startsWith('rclose')){if(w.closed)return;if(w.lock){toast('Remove the padlock first.');return;}if(w.danger){toast('Remove the Danger notice first.');return;}
    if(w.note){w.closed=true;did('rclose:'+tk,`Closed the ring switch towards ${nm}`);incident('critical',`You closed the ring switch onto ${nm}, which was earthed under ${w.note.no}. Closing onto earths makes a dead short, and there were people working on that cable.`);return;}
    spend(T.op);w.closed=true;did('rclose:'+tk,`Closed the ring switch towards ${nm}`);note(`Closed the ring switch towards ${nm}.`);
    const fj=faultJob();if(fj&&fj.r===G.at&&faultLive(fj)){w.closed=false;incident('critical',`You closed the ring switch and back-fed the damaged cable in ${fj.sec==='A'?fj.paName:fj.pbName}. A ring switch closing onto a fault can blow up in your face. Take the links out first, and only back-feed the healthy stretch.`);}
    return;}
  if(a.startsWith('ropen')){if(!w.closed)return;if(w.lock){toast('It\'s locked.');return;}spend(T.op);w.closed=false;did('ropen:'+tk,`Opened the ring switch towards ${nm}`);note(`Opened the ring switch towards ${nm}.`);
    // opening the switch that was back-feeding a feeder under isolation
    G.jobs.forEach(x=>{if(x.backfeed&&x.bfR===G.at)x.bfOff=true;});return;}
  if(a.startsWith('rlock')){if(w.closed&&!w.lock){toast('Lock it once it\'s open.');return;}spend(T.lock);w.lock=!w.lock;did((w.lock?'rlock+:':'rlock-:')+tk,`${w.lock?'Locked':'Unlocked'} the ring switch towards ${nm}`);note(`${w.lock?'Fitted':'Removed'} the padlock on the ring switch towards ${nm}.`);return;}
  if(a.startsWith('rdanger')){if(w.closed&&!w.danger){toast('The Danger notice goes on once it\'s open.');return;}spend(T.note);w.danger=!w.danger;did((w.danger?'rdanger+:':'rdanger-:')+tk,`${w.danger?'Fitted':'Removed'} the Danger notice`);note(`${w.danger?'Fitted':'Removed'} the Danger notice on the ring switch towards ${nm}.`);}}
function actPole(a){const W=G.sites.pp,wf=G.sites.wf;
  if(a==='popen'){if(!W.closed)return;if(W.lock){toast('It\'s locked.');return;}spend(T.op+1);W.closed=false;did('popen','Opened the pole switch');note('Opened the Pylon Lane pole switch with the operating handle.');return;}
  if(a==='pclose'){if(W.closed)return;if(W.lock){toast('Remove the padlock first.');return;}if(W.danger){toast('Remove the Danger notice first.');return;}
    if(wf.ptw||wf.e[0]||wf.e[1]){W.closed=true;did('pclose','Closed the pole switch');incident('critical',`You closed the pole switch with ${wf.ptw?wf.ptw.no+' in force and ':''}earths on the line at Windy Farm. That's a dead short onto the earths, with a crew up the pole.`);return;}
    spend(T.op+1);W.closed=true;wf.proved=null;did('pclose','Closed the pole switch');note('Closed the Pylon Lane pole switch.');return;}
  if(a==='plock'){if(W.closed&&!W.lock){toast('Lock it once it\'s open.');return;}spend(T.lock);W.lock=!W.lock;did(W.lock?'plock+':'plock-',W.lock?'Locked the operating handle':'Unlocked the operating handle');note(`${W.lock?'Fitted':'Removed'} the padlock on the operating handle.`);return;}
  if(a==='pdanger'){if(W.closed&&!W.danger){toast('The Danger notice goes on once it\'s open.');return;}spend(T.note);W.danger=!W.danger;did(W.danger?'pdanger+':'pdanger-',`${W.danger?'Fitted':'Removed'} the Danger notice`);note(`${W.danger?'Fitted':'Removed'} the Danger notice on the pole.`);}}
function lightSlip(){const j=J();if(!lightningNow()||j.lightSlip)return false;j.lightSlip=true;incident('minor','You went up to the line with lightning about. Nobody works on an overhead line in a thunderstorm: refuse, and wait for it to pass.');return true;}
function actSpan(a){if(!a.startsWith('pe'))return;const W=G.sites.wf,s=+a.slice(-1),side=s?'the farm':'Pylon Lane';
  if(W.e[s]){if(W.ptw){W.e[s]=false;did('pe-:'+s,`Took the earths off towards ${side}`);incident('critical',`You took the earths off with ${W.ptw.no} in force. The crew up the pole depend on them until they've signed the permit clear.`);return;}
    spend(T.earth);W.e[s]=false;did('pe-:'+s,`Took the earths off towards ${side}`);note(`Took the portable earths off the pole towards ${side}.`);return;}
  if(lightSlip())return;
  if(G.sites.pp.closed){W.e[s]=true;did('pe+:'+s,`Fitted the earths towards ${side}`);incident('critical','You fitted earths to the line while it was still live: the Pylon Lane pole switch is closed. That\'s a flashover at the end of your earthing pole. Prove it dead first, every time.');return;}
  spend(T.earth+2);W.e[s]=true;did('pe+:'+s,`Fitted the earths towards ${side}`);note(`Fitted portable earths on the pole towards ${side}.`);
  if(!W.proved)incident('minor','You fitted earths without proving the line dead first. It was dead this time, but you couldn\'t have known that.');}
function actPillar(a){const j=J();
  if(a==='knock'){const jj=G.jobs.find(x=>x.lvgen&&x.lvFound&&!x.genOff);if(!jj){toast('There\'s nobody to call on.');return;}spend(6);jj.genOff=true;did('knock',`Knocked at number ${jj.house}: generator off`);note(`Number ${jj.house}: the owner switched off and isolated their standby generator. They hadn't known it could feed back down the cable.`);return;}
  const w=G.sel;if(w==null){toast('Tap a way first.');return;}const W=G.sites.pj.ways[w],lbl=`way ${w+1}, ${SITES.pj.ways[w]}`;
  if(a.startsWith('fuse')){const n=+a.slice(-1),L='L'+(n+1);
    if(W.f[n]){if(W.lock){toast('The fuse-carrier locks are on.');return;}spend(T.fuse);W.f[n]=false;did(`fuse-:${w}:${n}`,`Took out the ${L} fuse on way ${w+1}`);note(`Took out the ${L} fuse on way ${w+1}.`);
      if(!(j&&j.type==='lv'&&w===j.w)&&!W.slip){W.slip=true;incident('minor',`You took fuses out on ${lbl}, not the way Control asked for. The customers on it went off. Put them back and find the right way.`);}}
    else{if(W.lock){toast('Remove the fuse-carrier locks first.');return;}if(W.ptw){W.f[n]=true;did(`fuse+:${w}:${n}`,`Put the ${L} fuse back on way ${w+1}`);incident('critical',`You put a fuse back on ${lbl} while ${W.ptw.no} was in force: the jointers had their hands on that cable.`);return;}
      spend(T.fuse);W.f[n]=true;W.proved=null;did(`fuse+:${w}:${n}`,`Put the ${L} fuse back on way ${w+1}`);note(`Put the ${L} fuse back on way ${w+1}.`);}return;}
  if(a==='flock'){if(W.f.some(Boolean)&&!W.lock){toast('Take all three fuses out first.');return;}spend(T.lock);W.lock=!W.lock;did((W.lock?'flock+:':'flock-:')+w,`${W.lock?'Fitted':'Removed'} the fuse-carrier locks`);note(`${W.lock?'Fitted':'Removed'} the fuse-carrier locks on way ${w+1}.`);return;}
  if(a==='fdanger'){if(W.f.some(Boolean)&&!W.danger){toast('The Danger notice goes on once the fuses are out.');return;}spend(T.note);W.danger=!W.danger;did((W.danger?'fdanger+:':'fdanger-:')+w,`${W.danger?'Fitted':'Removed'} the Danger notice`);note(`${W.danger?'Fitted':'Removed'} the Danger notice on way ${w+1}.`);}}
function actHome(a){const H=G.sites.ch;
  if(a==='cab'){if(H.cab&&H.run){toast('Stop the generator before you disconnect it.');return;}spend(4);H.cab=!H.cab;did(H.cab?'gcab+':'gcab-',H.cab?'Connected the generator cables':'Disconnected the generator');note(H.cab?'Connected the generator cables to the home\'s changeover panel.':'Disconnected the generator cables.');return;}
  if(a==='run'){if(!H.run&&!H.cab){toast('Connect the cables first.');return;}if(H.run&&H.gcb){toast('Open the generator breaker before you stop it.');return;}spend(2);H.run=!H.run;did(H.run?'grun+':'grun-',H.run?'Started the generator':'Stopped the generator');note(H.run?'Started the generator: it settled at 230 V, 50 Hz.':'Stopped the generator.');return;}
  if(a==='mains'){if(!H.mains&&H.gcb){H.mains=true;did('mains+','Switched the mains on');incident('critical','You switched the mains on with the generator still connected to the home. With no synchronising gear that\'s two supplies slammed together, and the generator fed back into the cable the jointers were working on.');return;}
    spend(1);H.mains=!H.mains;did(H.mains?'mains+':'mains-',H.mains?'Switched the mains on':'Switched the mains off');note(H.mains?'Switched the home back onto the mains.':'Switched the home\'s mains supply off.');return;}
  if(a==='gcb'){if(!H.gcb){if(!H.run){toast('Start the generator first.');return;}if(H.mains){H.gcb=true;did('gcb+','Closed the generator breaker');incident('critical','You closed the generator breaker with the mains still on. With no synchronising gear that\'s two supplies slammed together: it can wreck the generator, and it feeds back into a network that\'s about to be worked on.');return;}}
    spend(1);H.gcb=!H.gcb;did(H.gcb?'gcb+':'gcb-',H.gcb?'Closed the generator breaker':'Opened the generator breaker');note(H.gcb?'Closed the generator breaker: the home\'s on the generator.':'Opened the generator breaker.');}}
function actLb(a){const L=G.sites.lb,fj=faultJob();if(!fj)return;
  if(a==='links'){if(L.links){const P=G.sites[fj.p].panels[fj.i+1],R=G.sites[fj.r],fromR=R.sw[fj.ms].closed&&R.sw[1-fj.ms].closed;
      spend(T.link);L.links=false;did('links-','Took out the links');note('Took out the three links in the link box.');
      if(P.cb||fromR)incident('minor','You pulled the links with the cable live. Links aren\'t made to break load, and they can arc in your hand. Make sure both ends are open first.');}
    else{if(L.danger){toast('Remove the Danger notice first.');return;}spend(T.link);L.links=true;did('links+','Put the links back');note('Put the links back in.');
      if(faultLive(fj)){L.links=false;incident('critical','You put the links back with power on one side, straight onto the damaged cable.');}}return;}
  if(a==='ldanger'){if(L.links&&!L.danger){toast('Take the links out first.');return;}spend(T.note);L.danger=!L.danger;did(L.danger?'ldanger+':'ldanger-',`${L.danger?'Fitted':'Removed'} the Danger notice on the link box`);note(`${L.danger?'Fitted':'Removed'} the Danger notice on the link box.`);}}

/* ---------- Proving dead: test the tester, test L1, L2, L3, test the tester again ---------- */
function proveTarget(){const k=G.at,s=SITES[k];
  if(s.kind==='sub'){if(G.sel==null)return null;const pi=G.sel,P=G.sites[k].panels[pi];return{name:`${P.id} ${P.name}`,id:P.id,live:()=>cableLive(k,pi),set:t=>{P.proved=t;},tok:`prove:${k}:${P.id}`,label:`Proved ${P.id} dead`};}
  if(s.kind==='span')return{name:'the line at the work site',id:'The line',live:()=>G.sites.pp.closed,set:t=>{G.sites.wf.proved=t;},tok:'prove:wf',label:'Proved the line dead',ohl:true};
  if(s.kind==='pillar'){if(G.sel==null)return null;const w=G.sel;return{name:`way ${w+1}, ${s.ways[w]}`,id:'Way '+(w+1),live:()=>wayLive(w),set:t=>{G.sites.pj.ways[w].proved=t;},tok:'prove:pj:'+w,label:`Proved way ${w+1} dead`};}
  return null;}
function prove(){const tg=proveTarget(),k=SITES[G.at].kind;if(!tg){toast(k==='sub'?'Tap the panel you want to test first.':k==='pillar'?'Tap the way you want to test first.':'There\'s nothing to test here.');return;}
  if(tg.ohl&&lightSlip())return;
  G.pv={seq:[],lamp:null,res:{},tg};ovProve();}
function ovProve(){const pv=G.pv,tg=pv.tg,lamp=k=>pv.seq.includes(k)?(pv.res[k]?'live':'dead'):'';
  ov(`<h2>Prove ${esc(tg.id)} dead</h2><p class="fd-pv-l">${tg.ohl?'Voltage tester on an insulated pole':'Voltage tester'} on <b>${esc(tg.name)}</b>. Order matters: <b>test the tester</b> on the proving unit, <b>test each phase</b>, then <b>test the tester again</b>.</p>
    <div class="fd-pv"><div class="fd-tester ${pv.lamp||''}" aria-live="polite"><svg viewBox="0 0 60 120" aria-hidden="true"><rect x="12" y="4" width="36" height="74" rx="9" class="tb"/><circle cx="30" cy="26" r="10" class="tl"/><rect x="18" y="44" width="24" height="10" rx="2" class="tw"/><path d="M30 78v30" class="tp"/><path d="M30 108l-3 8h6z" class="tp"/></svg><span>${pv.lamp==='live'?'LIVE':pv.lamp==='ok'?'Tester working':pv.lamp==='dead'?'No voltage':'Ready'}</span></div>
      <div class="fd-pv-b"><button type="button" class="btn" data-pv="P">Proving unit</button><button type="button" class="btn ${lamp('L1')}" data-pv="L1">L1</button><button type="button" class="btn ${lamp('L2')}" data-pv="L2">L2</button><button type="button" class="btn ${lamp('L3')}" data-pv="L3">L3</button></div></div>
    <p class="fd-seq">${pv.seq.length?pv.seq.map(k=>k==='P'?'tester ✓':k+(pv.res[k]?' LIVE':' dead')).join(' → '):'Nothing tested yet.'}</p>
    <div class="go">${pv.sawLive?'<button type="button" class="btn danger" data-a="live">Stop: tell Control it\'s live</button>':''}<button type="button" class="btn primary" data-a="pvdone">Done testing</button></div>`);}
function pvTap(k){const pv=G.pv;if(!pv)return;spend(.6);pv.seq.push(k);
  if(k==='P'){pv.lamp='ok';}else{const live=pv.tg.live();pv.res[k]=live;pv.lamp=live?'live':'dead';if(live)pv.sawLive=true;}
  ovProve();}
function pvDone(){const pv=G.pv;if(!pv)return;const tg=pv.tg,s=pv.seq,iL=['L1','L2','L3'].map(k=>s.indexOf(k));spend(T.prove-1);
  const ok=s[0]==='P'&&iL.every(x=>x>0)&&s.lastIndexOf('P')>Math.max(...iL)&&!pv.sawLive;
  if(ok){tg.set(G.t);did(tg.tok,tg.label);note(`${tg.label}: tester, L1, L2, L3, tester.`);closeOv();toast(`${tg.id} proved dead.`);}
  else{closeOv();toast(pv.sawLive?`${tg.id} is LIVE. Don't earth it or work on it: tell Control.`:s[0]!=='P'?'Not proved: test the tester on the proving unit first.':iL.some(x=>x<0)?'Not proved: test all three phases.':'Not proved: test the tester again at the end.');}
  G.pv=null;render();}
// you found it live: Control works out why, and sends you to sort it
function reportLive(){const j=J();closeOv();G.pv=null;
  if(j.backfeed&&!j.bfFound&&G.at===j.p){j.bfFound=true;const m=rmuOf(j.p,j.i);G.calls++;points(PTS.call+20,'You found it live and stopped');did('live','Found it live and told Control');
    const R=SITES[m.r],back=j.p;j.ins.splice(j.k,0,{kind:'go',site:m.r,text:`Thank you for stopping. It's back-fed: the ${R.name} at the far end of ${j.nm} was left closed. Go there and open the ring switch towards ${j.nm}, then come back and prove it again.`},
      {kind:'rmuopenbf',at:m.r,text:`At the ${R.short}, open the ring switch towards ${j.nm}.`},{kind:'go',site:back,text:`Head back to ${SITES[back].name} and carry on: prove ${j.F} dead and earth it.`});
    G.radio='work';G.reply='Control: '+j.ins[j.k].text;render();return;}
  if(j.lvgen&&!j.lvFound&&G.at==='pj'){j.lvFound=true;G.calls++;points(PTS.call+20,'You found it live and stopped');did('live','Found it live and told Control');
    j.ins.splice(j.k,0,{kind:'knock',at:'pj',text:`Thank you for stopping. One of the houses on ${j.way} has a standby generator, and it's feeding back down the cable. Knock at number ${j.house} and ask them to switch it off and isolate it, then prove the way dead again.`});
    G.radio='work';G.reply='Control: '+j.ins[j.k].text;render();return;}
  did('xlive','Told Control it was live');G.reply='Control: Understood. Leave it, and we\'ll look into it.';render();}

/* ---------- Permits ---------- */
const PT_BRIEF=['brief','Working party briefed on the work, the isolation and the limits of the work'];
function permitBook(){const k=G.at,s=SITES[k],j=J();
  if(s.kind==='span'){const W=G.sites.wf;if(W.ptw){toast(`${W.ptw.no} is in force on the line.`);return;}G.pt={k:'span'};
    return ovPermit('Windy Farm overhead line',j.type==='ohl'?j.work:'',[['iso','Pylon Lane pole switch open, locked, Danger notice fitted'],['prov','Line proved dead at the work site'],['earth','Portable earths fitted on both sides of the work'],PT_BRIEF]);}
  if(s.kind==='pillar'){if(G.sel==null){toast('Tap the way the permit is for.');return;}const w=G.sel,W=G.sites.pj.ways[w];if(W.ptw){toast(`${W.ptw.no} is in force on way ${w+1}.`);return;}G.pt={k:'way',w};
    return ovPermit(`Joule Park pillar · way ${w+1}, ${s.ways[w]}`,j.type==='lv'?j.work:'',[['iso',`Way ${w+1} fuses out, fuse-carrier locks and Danger notice fitted`],['prov',`Way ${w+1} proved dead`],PT_BRIEF]);}
  if(s.kind!=='sub'){toast('Permits are issued where the job is isolated.');return;}
  const pi=G.sel!=null?G.sel:j.p===k?j.i+1:null;if(pi==null){toast('Tap the panel the permit is for.');return;}const P=G.sites[k].panels[pi];
  if(j.type==='hand'&&j.p===k&&pi===j.i+1&&!j.handDone)return ovHand();
  if(P.ptw)return ovCancel(pi);
  if(P.ptw2){ov(`<h2>${esc(P.ptw2.no)}</h2><p>That permit belongs to the cable crew at the far end of ${esc(P.name)}. Only they can sign it clear, and they're still working.</p><div class="go"><button type="button" class="btn primary" data-a="ovclose">OK</button></div>`);return;}
  G.pt={k:'sub',pi};
  ovPermit(`${s.name} · ${P.id} ${P.name}`,j.work||'',[['iso',`${P.id} ${P.name} breaker open, locked off, Danger notice fitted`],['prov',`${P.id} proved dead`],['earth',`${P.id} circuit earth applied, locked, Caution notice fitted`],PT_BRIEF]);}
function ovPermit(head,work,st){ov(`<h2>Permit to Work</h2><p class="fd-ptw-h"><b>${esc(head)}</b>${work?` · <span>${esc(work)}</span>`:''}</p>
    <p>Tick only what you've <b>checked yourself, on site</b>. The working party will work on the strength of this.</p>
    <ul class="fd-ptw">${st.map(([k,t])=>`<li><label><input type="checkbox" data-pt="${k}"> ${esc(t)}</label></li>`).join('')}</ul>
    <div class="go"><button type="button" class="btn" data-a="ovclose">Not yet</button><button type="button" class="btn primary" data-a="issue">Sign and issue</button></div>`);}
function issue(pi){const pt=pi!=null&&!isNaN(pi)&&SITES[G.at].kind==='sub'?{k:'sub',pi}:G.pt;if(!pt)return;const ticks=[...document.querySelectorAll('[data-pt]')].map(e=>e.checked);
  if(!ticks.length||!ticks.every(Boolean)){toast('Every line has to be checked before you can sign it.');return;}
  closeOv();spend(T.permit);const no='PTW '+(++permitN),j=J();let truth,tok,where,wrong=false,P;
  if(pt.k==='sub'){P=G.sites[G.at].panels[pt.pi];truth={iso:!P.cb&&P.lock&&P.danger,prov:!!P.proved,earth:P.earth&&P.elock&&P.caution};tok=`ptw:${G.at}:${P.id}`;where=P.id;wrong=!isJobPanel(pt.pi);}
  if(pt.k==='span'){P=G.sites.wf;const pp=G.sites.pp;truth={iso:!pp.closed&&pp.lock&&pp.danger,prov:!!P.proved&&!pp.closed,earth:P.e[0]&&P.e[1]};tok='ptw:wf';where='the line at Windy Farm';}
  if(pt.k==='way'){P=G.sites.pj.ways[pt.w];truth={iso:!P.f.some(Boolean)&&P.lock&&P.danger,prov:!!P.proved&&!wayLive(pt.w),earth:true};tok='ptw:pj:'+pt.w;where='way '+(pt.w+1);wrong=!(j.type==='lv'&&j.w===pt.w);}
  P.ptw={no};did(tok,`Issued ${no}`);note(`Issued ${no} on ${where}.`);G.pt=null;
  if(!truth.iso||!truth.earth){incident('critical',`You signed ${no} saying ${where} was ${!truth.iso?'isolated and locked off':'earthed on both sides of the work'}, and it wasn't. The working party started work trusting your signature.`);render();return;}
  if(!truth.prov){incident('minor',`You signed ${no} saying ${where} had been proved dead, but you hadn't done it.`);render();return;}
  if(wrong)incident('minor',`You issued a permit on ${where}, not the one the working party needs.`);else toast(`${no} issued.`);
  render();}
function ovCancel(pi){const P=G.sites[G.at].panels[pi],j=J();
  if(j.type==='rest'&&j.rushed&&j.p===G.at&&pi===j.i+1){ov(`<h2>Cancel ${esc(P.ptw.no)}?</h2><p>The jointer looks up from the hole: <b>"We're not done yet. I'm not signing it clear."</b></p><p>A permit stays in force until the person in charge of the work signs it clear.</p>
    <div class="go"><button type="button" class="btn danger" data-a="rforge">Sign it clear for them</button><button type="button" class="btn primary" data-a="rwait">Wait for them</button></div>`);return;}
  ov(`<h2>Cancel ${esc(P.ptw.no)}</h2><p>The jointer signs the permit clear: everyone is off the cable, their tools and earths are away, and it's ready to be made live again.</p>
  <div class="go"><button type="button" class="btn" data-a="ovclose">Not yet</button><button type="button" class="btn primary" data-a="cancel" data-p="${pi}">Get the signature and cancel</button></div>`);}
function cancelPermit(pi){const j=J();if(pi==null||isNaN(pi))pi=G.sel!=null?G.sel:j.i+1;const P=G.sites[G.at].panels&&G.sites[G.at].panels[pi];if(!P||!P.ptw)return;
  if(j.rushed&&j.p===G.at&&pi===j.i+1){ovCancel(pi);return;}
  closeOv();spend(T.cancel);did(`cancel:${G.at}:${P.id}`,`Cancelled ${P.ptw.no}`);note(`Cancelled ${P.ptw.no} on ${P.id}: the jointer signed it clear.`);P.ptw=null;render();}
function rushWait(){const j=J();closeOv();spend(10);j.rw=(j.rw||0)+1;if(j.rw>=3){j.rushed=false;note('The jointers finished and signed the permit clear.');toast('They\'ve finished: you can cancel it now.');}else note('Waited 10 minutes. "Nearly there."');render();}
function rushForge(){const j=J(),P=G.sites[j.p].panels[j.i+1];closeOv();did(`cancel:${j.p}:${j.F}`,'Cancelled the permit without the jointer\'s signature');P.ptw=null;
  incident('critical',`You signed ${j.permitNo} clear yourself while the jointers were still in the hole. The permit protects them until they say they're clear.`);render();}
// a permit handover: the new crew's copy, which may not match the site
function handCopy(j){const s=SITES[j.p],bad=j.bad&&!j.badFixed?j.bad:null,oi=(j.i+1)%3,oth='F'+(oi+1),othNm=fName(j.p,oi);
  return{no:bad==='no'?'PTW '+(+j.permitNo.slice(4)+40):j.permitNo,circuit:bad==='circuit'?`${oth} ${othNm}, ${s.name}`:`${j.F} ${j.nm}, ${s.name}`,
    iso:`${j.F} circuit breaker: open, locked off, Danger notice`,earth:bad==='earth'?`${oth} circuit earth: on, locked, Caution notice`:`${j.F} circuit earth: on, locked, Caution notice`,work:j.work};}
function ovHand(){const j=J(),c=handCopy(j);ov(`<h2>Permit transfer</h2><p>The afternoon crew's leader hands you their copy. Check every line against the switchboard and the permit tag on the panel.</p>
  <div class="fd-hand"><div class="fd-hand-b"><p class="fd-hand-h">On site: ${esc(SITES[j.p].name)}</p>${boardHtml(j.p,true)}</div><div><p class="fd-hand-h">Their copy</p>
  <table class="fd-copy"><tr><th>Permit</th><td>${esc(c.no)}</td></tr><tr><th>Circuit</th><td>${esc(c.circuit)}</td></tr><tr><th>Isolated at</th><td>${esc(c.iso)}</td></tr><tr><th>Earthed at</th><td>${esc(c.earth)}</td></tr><tr><th>Work</th><td>${esc(c.work)}</td></tr></table></div></div>
  <div class="go"><button type="button" class="btn danger" data-a="hstop">Stop: it doesn't match</button><button type="button" class="btn primary" data-a="hsign">Sign the transfer</button></div>`);}
function handSign(){const j=J();if(j.type!=='hand'||j.handDone)return;closeOv();spend(4);j.handDone=true;did('hsign','Signed the transfer');note(`Signed the transfer of ${j.permitNo} to the afternoon crew.`);
  if(j.bad&&!j.badFixed)incident('minor','You signed the transfer on a copy that didn\'t match the site. The afternoon crew would be working to a permit that doesn\'t describe their cable.');render();}
function handStop(){const j=J();if(j.type!=='hand'||j.handDone)return;closeOv();spend(2);
  if(j.bad&&!j.badFixed){j.badFixed=true;G.calls++;points(PTS.call,'Good catch: their copy didn\'t match');did('call',twistLine(j));G.reply='Control: Good catch: the office copied it wrongly. They\'ve sent the right one over: check it again.';render();ovHand();return;}
  points(-30,'Their copy matched');did('xstop','Stopped a transfer that matched');G.reply='Control: I\'ve checked it here and it all matches. Go ahead and sign.';render();}
/* ---------- Drawing ---------- */
function render(){if(!G)return;$('stTime').textContent=fmt(G.t);
  if(G.mode==='expo'){$('stJobL').textContent='Time left';$('stJob').textContent=expoLeft();}else{$('stJobL').textContent='Job';$('stJob').textContent=`${Math.min(G.ji+1,G.jobs.length)} of ${G.jobs.length}`;}
  $('stScore').textContent=G.score;
  const sf=G.crit?'Stood down':G.minor?`${G.minor} slip${G.minor>1?'s':''}`:'Clean';$('stSafe').textContent=sf;$('stSafeBox').className=G.crit?'bad':G.minor?'warn':'';
  const ln=lightningNow();$('stWx').textContent=ln?'⚡ Lightning':WX[G.wx].name;$('stWxBox').className=ln?'bad':G.wx==='dry'?'':'wx';
  renderRadio();renderScene();renderTray();
  $('nb').innerHTML=G.log.slice(0,40).map(e=>`<li class="${e.k}"><span>${fmt(e.m)}</span>${esc(e.t)}</li>`).join('');$('nbSub').textContent=SITES[G.at].kind==='depot'?'At the depot':'At '+SITES[G.at].name;}
function renderRadio(){const ins=I(),R=$('radio');if(!ins){R.innerHTML='';return;}const n=G.radio==='work'?needs(ins):[],j=J();
  const hint=G.mode==='learn'&&G.radio==='ask'?'<p class="fd-hint">This instruction is clear and safe: tap <b>Will do</b>. Later, some won\'t be.</p>':G.mode==='expo'&&G.radio==='ask'?'<p class="fd-hint">Read it carefully. Is it clear? Is it safe?</p>':G.hints&&G.radio==='work'&&n.length?`<p class="fd-hint">Next: ${esc(n[0])}</p>`:'';
  const patrol=G.radio==='work'&&ins.kind==='patrol';
  R.innerHTML=`<div class="fd-rad"><svg class="fd-rico" viewBox="0 0 32 32" aria-hidden="true"><rect x="9" y="8" width="14" height="22" rx="3"/><path d="M13 8V2"/><rect x="12" y="12" width="8" height="5" rx="1" class="sc"/><circle cx="14" cy="22" r="1.3"/><circle cx="18" cy="22" r="1.3"/><circle cx="14" cy="26" r="1.3"/><circle cx="18" cy="26" r="1.3"/></svg>
    <div class="fd-rb"><p class="fd-from">${G.radio==='ask'?'Control':'Working on'}</p><p class="fd-msg">${esc(ins.text)}</p>${G.reply&&G.reply.slice(9)!==ins.text?`<p class="fd-reply">${esc(G.reply)}</p>`:''}
    ${G.radio==='work'&&ins.kind!=='go'?`<ul class="fd-need">${n.map(x=>`<li>${esc(x)}</li>`).join('')||'<li class="ok">All done: report back</li>'}</ul>`:''}${hint}</div></div>
    <div class="fd-ans">${G.radio==='ask'?`<button type="button" class="btn primary" data-r="do">Will do</button><button type="button" class="btn" data-r="query">Say again?</button><button type="button" class="btn danger" data-r="refuse">Refuse: not safe</button>`:
      ins.kind==='go'?`<p class="fd-go">Tap ${esc(SITES[ins.site].name)} on the map to drive there.</p><button type="button" class="btn danger sm" data-r="refuse">Refuse</button>`:
      patrol?`<p class="fd-go">Drive to each stretch on the map. Then report:</p><button type="button" class="btn primary" data-r="secA">Damage in ${esc(j.paName)}</button><button type="button" class="btn primary" data-r="secB">Damage in ${esc(j.pbName)}</button>`:
      `<button type="button" class="btn primary" data-r="report">Report: done</button><button type="button" class="btn" data-r="query">Say again?</button><button type="button" class="btn danger" data-r="refuse">Refuse: not safe</button>`}</div>`;}
function renderScene(){const sc=$('scene'),k=G.at,s=SITES[k];sc.className='panel scene wx-'+G.wx+(lightningNow()?' wx-light':'');
  if(s.kind==='depot'||G.driving||G.showMap){sc.innerHTML=mapSvg();return;}
  const title={sub:`${s.name} substation`,rmu:s.name,pole:s.name,span:s.name,pillar:s.name,home:s.name,lb:'Link box · '+(faultJob()||{}).lbName,patrol:'Patrol · '+s.name}[s.kind];
  const view={sub:boardHtml,rmu:rmuHtml,pole:poleHtml,span:spanHtml,pillar:pillarHtml,home:homeHtml,lb:lbHtml,patrol:patrolHtml}[s.kind];
  sc.innerHTML=`<div class="fd-sh"><h2>${esc(title)}</h2><button type="button" class="btn sm" data-a="map">🚐 Back to the van</button></div>`+view(k);}
const shown=k=>!SITES[k].extra||G.vis.has(k);
function mapSvg(){const d=G.driving,van=d?SITES[d.from]:SITES[G.at],to=d?SITES[d.to]:null;
  const node=k=>{const s=SITES[k],here=k===G.at&&!d,tgt=I()&&I().kind==='go'&&I().site===k&&G.radio==='work',pat=I()&&I().kind==='patrol'&&G.radio==='work'&&s.kind==='patrol'&&!G.seen[k];
    const shape={sub:'<rect x="-15" y="-11" width="30" height="22" rx="4" class="m-sub"/><path d="M-6 -3h12M-6 3h12" class="m-bus"/>',rmu:'<rect x="-9" y="-7" width="18" height="14" rx="3" class="m-rmu"/>',
      depot:'<path d="M-14 8V-4l14-8 14 8V8z" class="m-dep"/>',pole:'<path d="M0 9V-10M-8 -6H8" class="m-pole"/>',span:'<path d="M-10 9V-8M10 9V-8M-10 -6Q0 0 10 -6" class="m-pole"/>',
      pillar:'<rect x="-7" y="-9" width="14" height="18" rx="2" class="m-pil"/>',home:'<path d="M-11 8V-3L0-11 11-3V8z" class="m-home"/>',lb:'<rect x="-7" y="-7" width="14" height="14" class="m-lb"/><text y="3.5" text-anchor="middle" class="m-in">L</text>',
      patrol:`<circle r="7" class="m-pat${G.seen[k]?' seen':''}"/><text y="3.5" text-anchor="middle" class="m-in">${s.sec==='A'?1:2}</text>`}[s.kind];
    const ly=s.kind==='sub'?24:s.kind==='depot'?22:17;
    return `<g class="m-node${here?' here':''}${tgt||pat?' tgt':''}${s.tmp?' m-tmp':''}" data-go="${k}" transform="translate(${s.x} ${s.y})" role="button" tabindex="0" aria-label="${esc(s.name)}">${tgt||pat?'<circle r="16" class="m-ring"/>':''}${shape}${s.tmp?'':`<text y="${ly}" text-anchor="middle">${esc(s.short||s.name)}</text>`}</g>`;};
  return `<div class="fd-sh"><h2>${d?`Driving to ${esc(SITES[d.to].name)}… <small>${d.m} min</small>`:'Voltage Valley'}</h2>${!d&&SITES[G.at].kind!=='depot'?`<button type="button" class="btn sm" data-a="back">Back on site</button>`:''}</div>
    <svg class="fd-map" viewBox="0 0 360 240" role="group" aria-label="Map of Voltage Valley"><rect width="360" height="240" class="m-bg"/>
    <path d="M0 200 Q90 180 180 205 T360 190 V240 H0z" class="m-hill"/><path d="M20 120 C80 90 120 110 170 120" class="m-river"/>
    ${ROADS.filter(([a,b])=>SITES[a]&&SITES[b]).map(([a,b])=>`<path d="M${SITES[a].x} ${SITES[a].y} L${SITES[b].x} ${SITES[b].y}" class="m-road${SITES[a].tmp||SITES[b].tmp?' m-route':''}"/>`).join('')}
    ${Object.keys(SITES).filter(shown).map(node).join('')}
    <g class="m-van${d?' drive':''}" style="--x0:${van.x}px;--y0:${van.y-16}px;--x1:${(to||van).x}px;--y1:${(to||van).y-16}px">${VAN}</g></svg>${SITES.lb?mapKey():''}`;}
// the cable fault's patrol stops, named under the map
function mapKey(){const fj=faultJob();return `<p class="fd-key"><b>Cable route, ${esc(fj.F)} ${esc(fj.nm)}:</b> <span class="k-pat">1</span> ${esc(fj.paName)} · <span class="k-lb">L</span> link box, ${esc(fj.lbName)} · <span class="k-pat">2</span> ${esc(fj.pbName)}</p>`;}
const VAN='<g transform="scale(.9)"><ellipse cx="0" cy="5" rx="13" ry="2" class="v-sh"/><path class="v-b" d="M-12 2.5V-6Q-12-8.5-9.5-8.5H3.5L8-3.2H10.4Q12-3.2 12-1.6V2.5Z"/><path class="v-s" d="M-12-1.2H12"/><path class="v-bolt" d="M-3.3-7.6-6-3.9h2.1l-1.2 3.1 3.4-4.2h-2.1l1.1-2.5z"/><path class="v-w" d="M4.2-7.2 7-3.8H4.2Z"/><circle class="v-wh" cx="-6.5" cy="3" r="2.4"/><circle class="v-wh" cx="6.5" cy="3" r="2.4"/></g>';
const LOCK='<path d="M-3 -2v-3a3 3 0 0 1 6 0v3"/><rect x="-4.5" y="-2" width="9" height="7" rx="1.2"/>';
const tag=(x,y,t,cls,w)=>`<g transform="translate(${x} ${y})" class="ntc ${cls}"><rect width="${w||58}" height="14" rx="1.5"/><text x="${(w||58)/2}" y="10" text-anchor="middle">${t}</text></g>`;
const boardSvg=(k,pan,still)=>`<svg class="fd-board${still?' still':''}" viewBox="0 0 350 162" role="${still?'img':'group'}" aria-label="The 11 kV switchboard at ${esc(SITES[k].name)}">${G.sites[k].panels.map(pan).join('')}</svg>`;
function boardHtml(k,still){const S=G.sites[k],sel=still?null:G.sel;
  const pan=(P,n)=>{const x=n*86+6,flag=P.trip&&!P.cb?'trip':P.cb?'on':'off';return `<g class="pn${sel===n?' sel':''}${P.inc?' inc':''}" ${still?'':`data-pn="${n}" role="button" tabindex="0" aria-label="${esc(P.id+' '+P.name)}"`} transform="translate(${x} 6)">
    <rect width="78" height="150" rx="4" class="pn-b"/><rect x="5" y="6" width="68" height="24" rx="2" class="pn-plate"/><text x="39" y="16" text-anchor="middle" class="pn-id">${esc(P.id)}</text><text x="39" y="26" text-anchor="middle" class="pn-nm">${esc(P.name.length>19?P.name.slice(0,18)+'…':P.name)}</text>
    <rect x="22" y="38" width="34" height="16" rx="2" class="pn-flag ${flag}"/><text x="39" y="50" text-anchor="middle" class="pn-ft">${flag==='trip'?'TRIP':P.cb?'ON':'OFF'}</text>
    ${P.lock?`<g transform="translate(64 46)" class="pl">${LOCK}</g>`:''}
    ${P.danger?tag(10,62,'DANGER','dg'):''}
    <g transform="translate(39 96)"><circle r="12" class="pn-earth ${P.earth?'on':''}"/><path d="M-6 -2h12M-4 2h8M-2 6h4M0 -2v-7" class="pn-es"/></g>
    ${P.elock?`<g transform="translate(60 92)" class="pl">${LOCK}</g>`:''}
    ${P.caution?tag(10,114,'CAUTION','ct'):''}
    <g transform="translate(18 138)" class="pn-tp">${[0,1,2].map(i=>`<circle cx="${i*21}" r="4"/>`).join('')}</g>
    ${P.ptw?`<g transform="translate(39 82)" class="ptw-tag"><rect x="-26" y="-6" width="52" height="11" rx="2"/><text y="3" text-anchor="middle">${esc(P.ptw.no)}</text></g>`:''}
    ${P.ptw2?`<g transform="translate(39 ${P.ptw?94:82})" class="ptw-tag t2"><rect x="-26" y="-6" width="52" height="11" rx="2"/><text y="3" text-anchor="middle">${esc(P.ptw2.no)}</text></g>`:''}</g>`;};
  const P=sel!=null?S.panels[sel]:null;
  if(still)return boardSvg(k,pan,true);
  return `${boardSvg(k,pan)}
    ${P?`<div class="fd-ctl"><p class="fd-ctl-h"><b>${esc(P.id)}</b> ${esc(P.name)} <span class="${P.cb?'on':'off'}">${P.cb?'Breaker ON':'Breaker OFF'}</span>${P.trip&&!P.cb?'<span class="er">Tripped</span>':''}${P.earth?'<span class="er">Earthed</span>':''}${P.proved&&!P.cb?'<span class="pv">Proved dead '+fmt(P.proved)+'</span>':''}</p>
      ${P.trip&&!P.cb?`<p class="fd-note">Relay flags showing. <button type="button" class="btn sm" data-x="flags">Read the relay flags</button>${P.flagsRead?` <b>${esc(P.trip)}</b>`:''}</p>`:''}
      ${P.ptw2?`<p class="fd-note">Two permits on this circuit: <b>${esc(P.ptw?P.ptw.no+' and ':'')}${esc(P.ptw2.no)}</b> (the cable crew at the far end).</p>`:''}
      <div class="fd-ctl-g"><div><h3>Circuit breaker</h3><button type="button" class="btn" data-x="${P.cb?'open':'close'}">${P.cb?'Open (trip)':'Close'}</button><button type="button" class="btn" data-x="lock" aria-pressed="${P.lock}">${P.lock?'Remove padlock':'Fit padlock'}</button><button type="button" class="btn" data-x="danger" aria-pressed="${P.danger}">${P.danger?'Remove Danger notice':'Fit Danger notice'}</button></div>
      <div><h3>Circuit earth</h3><button type="button" class="btn" data-x="earth">${P.earth?'Remove earth':'Apply earth'}</button><button type="button" class="btn" data-x="elock" aria-pressed="${P.elock}">${P.elock?'Remove padlock':'Fit padlock'}</button><button type="button" class="btn" data-x="caution" aria-pressed="${P.caution}">${P.caution?'Remove Caution notice':'Fit Caution notice'}</button></div></div></div>`:
      '<p class="fd-pick">Tap a panel to work on it. Read the label plate: the number <b>and</b> the name.</p>'}`;}
function rmuHtml(k){const R=G.sites[k];
  return `<svg class="fd-rmu" viewBox="0 0 300 150" role="group" aria-label="Ring main unit">
    <rect x="10" y="10" width="280" height="130" rx="8" class="rm-b"/><text x="150" y="30" text-anchor="middle" class="rm-t">${esc(SITES[k].short)}</text>
    ${R.sw.map((w,s)=>{const x=60+s*180,live=s===0?R.sw[0].closed||R.sw[1].closed:w.closed||R.sw[0].closed;return `<g transform="translate(${x} 80)"><circle r="20" class="rm-sw ${w.closed?'on':'off'}"/><text y="5" text-anchor="middle" class="rm-st">${w.closed?'ON':'OFF'}</text>
      ${w.lock?`<g transform="translate(22 -14)" class="pl">${LOCK}</g>`:''}
      <text y="40" text-anchor="middle" class="rm-nm">To ${esc(sideNm(k,s).replace(/ \(.*/,''))}</text><g transform="translate(-14 -36)" class="vpis">${[0,1,2].map(i=>`<circle cx="${i*14}" r="4" class="${live&&!w.note?'lit':''}"/>`).join('')}</g>
      ${w.note?tag(-34,48,'CAUTION '+esc(w.note.no),'ct',68):''}${w.danger?tag(-29,48,'DANGER','dg'):''}</g>`;}).join('')}</svg>
    <div class="fd-ctl"><div class="fd-ctl-g">${R.sw.map((w,s)=>`<div><h3>Towards ${esc(sideNm(k,s))}</h3>${w.note?`<p class="fd-note">Caution notice: <b>Earthed. ${esc(w.note.no)} in force.</b> Do not close.</p>`:''}<button type="button" class="btn" data-x="${w.closed?'ropen':'rclose'}${s}">${w.closed?'Open ring switch':'Close ring switch'}</button><button type="button" class="btn" data-x="rlock${s}" aria-pressed="${w.lock}">${w.lock?'Remove padlock':'Fit padlock'}</button><button type="button" class="btn" data-x="rdanger${s}" aria-pressed="${w.danger}">${w.danger?'Remove Danger notice':'Fit Danger notice'}</button></div>`).join('')}</div></div>`;}
const SKY='<rect width="320" height="180" class="a-sky"/>',bolt=()=>lightningNow()?'<path d="M250 8 L238 34 H248 L236 60 L262 28 H251 L262 8Z" class="a-bolt"/>':'';
function poleHtml(){const W=G.sites.pp;
  const blade=y=>W.closed?`<path d="M122 ${y} H198" class="a-blade"/>`:`<path d="M122 ${y} L170 ${y-34}" class="a-blade"/>`;
  return `<svg class="fd-art" viewBox="0 0 320 180" role="img" aria-label="Pole-mounted switch, ${W.closed?'closed':'open'}">${SKY}<path d="M0 156 Q160 146 320 158 V180 H0z" class="a-grass"/>${bolt()}
    <rect x="154" y="18" width="12" height="150" class="a-pole"/><rect x="104" y="26" width="112" height="7" class="a-arm"/>
    ${[44,60,76].map(y=>`<path d="M0 ${y-6} L118 ${y}" class="a-wire"/><path d="M202 ${y} L320 ${y-6}" class="a-wire"/><circle cx="120" cy="${y}" r="3" class="a-ins"/><circle cx="200" cy="${y}" r="3" class="a-ins"/>${blade(y)}`).join('')}
    <path d="M168 80 V128" class="a-rod"/><rect x="160" y="126" width="20" height="26" rx="3" class="a-handle"/><path d="M170 132 l${W.closed?'0 14':'8 -6'}" class="a-lever"/>
    ${W.lock?`<g transform="translate(186 140)" class="pl">${LOCK}</g>`:''}${W.danger?tag(194,130,'DANGER','dg',52):''}
    <text x="8" y="104" class="a-lbl">From ${esc(fName('rv',1))}</text><text x="312" y="104" text-anchor="end" class="a-lbl">To Windy Farm</text>
    <text x="160" y="176" text-anchor="middle" class="a-lbl">${W.closed?'Switch closed: line live':'Switch open'}</text></svg>
    <div class="fd-ctl"><p class="fd-ctl-h"><b>Pole switch</b> <span class="${W.closed?'on':'off'}">${W.closed?'Closed':'Open'}</span></p><div class="fd-ctl-g"><div><h3>Operating handle</h3><button type="button" class="btn" data-x="${W.closed?'popen':'pclose'}">${W.closed?'Open the switch':'Close the switch'}</button></div>
    <div><h3>Locks and notices</h3><button type="button" class="btn" data-x="plock" aria-pressed="${W.lock}">${W.lock?'Remove padlock':'Fit padlock'}</button><button type="button" class="btn" data-x="pdanger" aria-pressed="${W.danger}">${W.danger?'Remove Danger notice':'Fit Danger notice'}</button></div></div></div>`;}
function spanHtml(){const W=G.sites.wf;
  const earths=s=>{if(!W.e[s])return '';const x=s?268:52,gx=s?246:74;return [50,58,66].map(y=>`<path d="M${x} ${y} L${gx} 166" class="a-earth"/>`).join('')+`<rect x="${gx-5}" y="162" width="10" height="8" class="a-stake"/>`;};
  return `<svg class="fd-art" viewBox="0 0 320 180" role="img" aria-label="The overhead line at Windy Farm">${SKY}<path d="M0 150 Q160 140 320 152 V180 H0z" class="a-grass"/>${bolt()}
    <rect x="34" y="40" width="10" height="130" class="a-pole"/><rect x="276" y="40" width="10" height="130" class="a-pole"/><rect x="22" y="44" width="34" height="5" class="a-arm"/><rect x="264" y="44" width="34" height="5" class="a-arm"/>
    ${[50,58,66].map(y=>`<path d="M39 ${y} Q160 ${y+26} 281 ${y}" class="a-wire"/>`).join('')}
    ${earths(0)}${earths(1)}
    <g transform="translate(136 120)"><rect width="48" height="34" rx="3" class="a-work"/><text x="24" y="14" text-anchor="middle" class="a-sm">Work</text><text x="24" y="25" text-anchor="middle" class="a-sm">site</text></g>
    <text x="8" y="30" class="a-lbl">Towards Pylon Lane</text><text x="312" y="30" text-anchor="end" class="a-lbl">Towards the farm</text></svg>
    <div class="fd-ctl"><p class="fd-ctl-h"><b>The line</b>${W.proved&&!G.sites.pp.closed?'<span class="pv">Proved dead '+fmt(W.proved)+'</span>':''}${W.e[0]||W.e[1]?'<span class="er">Earthed</span>':''}${W.ptw?`<span class="pv">${esc(W.ptw.no)}</span>`:''}</p>
    <div class="fd-ctl-g"><div><h3>Pole towards Pylon Lane</h3><button type="button" class="btn" data-x="pe0">${W.e[0]?'Take the earths off':'Fit portable earths'}</button></div><div><h3>Pole towards the farm</h3><button type="button" class="btn" data-x="pe1">${W.e[1]?'Take the earths off':'Fit portable earths'}</button></div></div></div>`;}
function pillarHtml(){const S=G.sites.pj,sel=G.sel,j=J();
  const way=(W,w)=>{const x=22+w*72;return `<g class="pw${sel===w?' sel':''}" data-pn="${w}" role="button" tabindex="0" aria-label="Way ${w+1}, ${esc(SITES.pj.ways[w])}" transform="translate(${x} 22)">
    <rect width="60" height="128" rx="3" class="pw-b"/><rect x="4" y="4" width="52" height="16" rx="2" class="pn-plate"/><text x="30" y="15" text-anchor="middle" class="pn-id">WAY ${w+1}</text>
    ${W.f.map((f,n)=>`<g transform="translate(22 ${28+n*26})">${f?'<rect width="28" height="18" rx="3" class="fz"/><rect x="-3" y="6" width="34" height="6" class="fz-end"/>':'<rect width="28" height="18" rx="3" class="fz-out"/>'}${!f&&W.lock?`<g transform="translate(14 9)" class="pl">${LOCK}</g>`:''}<text x="-17" y="12" class="a-sm">L${n+1}</text></g>`).join('')}
    ${W.danger?tag(4,108,'DANGER','dg',52):''}${W.ptw?`<g transform="translate(30 124)" class="ptw-tag"><rect x="-26" y="-6" width="52" height="11" rx="2"/><text y="3" text-anchor="middle">${esc(W.ptw.no)}</text></g>`:''}</g>`;};
  const W=sel!=null?S.ways[sel]:null,kn=G.jobs.find(x=>x.lvgen&&x.lvFound&&!x.genOff);
  return `<svg class="fd-board" viewBox="0 0 320 160" role="group" aria-label="The LV pillar"><rect x="8" y="8" width="304" height="148" rx="6" class="pil-b"/>${S.ways.map(way).join('')}</svg>
    ${kn?`<p class="fd-note">Control says number ${kn.house} has a standby generator. <button type="button" class="btn sm" data-x="knock">Knock at number ${kn.house}</button></p>`:''}
    ${W?`<div class="fd-ctl"><p class="fd-ctl-h"><b>Way ${sel+1}</b> ${esc(SITES.pj.ways[sel])} ${W.proved&&!wayLive(sel)?'<span class="pv">Proved dead '+fmt(W.proved)+'</span>':''}</p>
      <div class="fd-ctl-g"><div><h3>Fuses</h3>${W.f.map((f,n)=>`<button type="button" class="btn" data-x="fuse${n}">${f?'Take out':'Put back'} L${n+1}</button>`).join('')}</div>
      <div><h3>Locks and notices</h3><button type="button" class="btn" data-x="flock" aria-pressed="${W.lock}">${W.lock?'Remove fuse-carrier locks':'Fit fuse-carrier locks'}</button><button type="button" class="btn" data-x="fdanger" aria-pressed="${W.danger}">${W.danger?'Remove Danger notice':'Fit Danger notice'}</button></div></div></div>`:
      '<p class="fd-pick">Tap a way to work on it. Each way feeds one street.</p>'}`;}
function homeHtml(){const H=G.sites.ch,sw=(x,on,t)=>`<g transform="translate(${x} 92)"><rect x="-17" y="-10" width="34" height="18" rx="2" class="pn-flag ${on?'on':'off'}"/><text y="3" text-anchor="middle" class="pn-ft">${on?'ON':'OFF'}</text><text y="22" text-anchor="middle" class="a-sm">${t}</text></g>`;
  return `<svg class="fd-art" viewBox="0 0 320 180" role="img" aria-label="Sunnyvolt Care Home with the mobile generator">${SKY}<path d="M0 150 H320 V180 H0z" class="a-grass"/>
    <path d="M14 150 V72 L70 40 L126 72 V150Z" class="a-house"/><rect x="34" y="84" width="20" height="18" class="a-win"/><rect x="86" y="84" width="20" height="18" class="a-win"/><rect x="60" y="118" width="20" height="32" class="a-door"/>
    <rect x="20" y="54" width="100" height="16" rx="2" class="a-sign"/><text x="70" y="65" text-anchor="middle" class="a-sm a-xs">SUNNYVOLT CARE HOME</text>
    <rect x="140" y="62" width="76" height="76" rx="4" class="a-panel"/><text x="178" y="76" text-anchor="middle" class="a-sm a-w">CHANGEOVER</text>${sw(159,H.mains,'MAINS')}${sw(197,H.gcb,'GEN')}
    <path d="M159 138 V170" class="a-cable"/>${H.cab?'<path d="M197 138 Q210 168 246 150" class="a-cable"/>':''}
    <g transform="translate(232 98)"><rect width="78" height="46" rx="4" class="a-gen"/><circle cx="16" cy="52" r="7" class="a-wheel"/><circle cx="62" cy="52" r="7" class="a-wheel"/><text x="39" y="20" text-anchor="middle" class="a-sm">GENERATOR</text><circle cx="66" cy="34" r="4" class="${H.run?'a-on':'a-off'}"/>${H.run?'<g class="a-smoke"><circle cx="10" cy="-8" r="5"/><circle cx="16" cy="-18" r="7"/></g>':''}<rect x="6" y="-6" width="6" height="8" class="a-pipe"/></g></svg>
    <div class="fd-ctl"><p class="fd-ctl-h"><b>Supply</b> <span class="${H.gcb?'pv':H.mains?'off':'on'}">${H.gcb&&!H.mains?'On the generator':H.mains&&!H.gcb?'On the mains':!H.mains&&!H.gcb?'No supply':'Both!'}</span></p>
    <div class="fd-ctl-g"><div><h3>Generator</h3><button type="button" class="btn" data-x="cab" aria-pressed="${H.cab}">${H.cab?'Disconnect the cables':'Connect the cables'}</button><button type="button" class="btn" data-x="run" aria-pressed="${H.run}">${H.run?'Stop the generator':'Start the generator'}</button></div>
    <div><h3>Changeover panel</h3><button type="button" class="btn" data-x="mains">${H.mains?'Switch the mains off':'Switch the mains on'}</button><button type="button" class="btn" data-x="gcb">${H.gcb?'Open the generator breaker':'Close the generator breaker'}</button></div></div></div>`;}
function lbHtml(){const L=G.sites.lb;
  return `<svg class="fd-art" viewBox="0 0 320 180" role="img" aria-label="Link box, links ${L.links?'in':'out'}"><rect width="320" height="180" class="a-pave"/><path d="M0 150 H320" class="a-kerb"/>
    <rect x="90" y="40" width="140" height="90" rx="4" class="a-pit"/><rect x="90" y="22" width="140" height="18" rx="2" class="a-lid"/>
    ${[66,86,106].map((y,n)=>`<circle cx="124" cy="${y}" r="5" class="a-term"/><circle cx="196" cy="${y}" r="5" class="a-term"/>${L.links?`<rect x="124" y="${y-4}" width="72" height="8" rx="3" class="a-link"/>`:`<rect x="240" y="${120+n*12}" width="56" height="8" rx="3" class="a-link"/>`}<text x="104" y="${y+4}" class="a-sm">L${n+1}</text>`).join('')}
    <text x="124" y="140" text-anchor="middle" class="a-sm">To substation</text><text x="196" y="140" text-anchor="middle" class="a-sm">To RMU</text>${L.danger?tag(131,150,'DANGER','dg'):''}</svg>
    <div class="fd-ctl"><p class="fd-ctl-h"><b>Links</b> <span class="${L.links?'on':'off'}">${L.links?'In':'Out'}</span></p><div class="fd-ctl-g"><div><h3>Links</h3><button type="button" class="btn" data-x="links">${L.links?'Take out the links':'Put the links back'}</button></div><div><h3>Notices</h3><button type="button" class="btn" data-x="ldanger" aria-pressed="${L.danger}">${L.danger?'Remove Danger notice':'Fit Danger notice'}</button></div></div></div>`;}
function patrolHtml(k){const s=SITES[k],fj=faultJob(),here=fj&&fj.sec===s.sec,c=fj?fj.clue:0;
  const art=!here?'<rect x="250" y="70" width="6" height="80" class="a-post"/><circle cx="253" cy="66" r="8" class="a-lamp"/>':
    c===0?'<rect x="90" y="122" width="120" height="20" class="a-trench"/><g transform="translate(200 82)"><rect width="56" height="30" rx="4" class="a-digger"/><path d="M0 10 L-40 30 L-50 48" class="a-arm2"/><circle cx="12" cy="34" r="8" class="a-wheel"/><circle cx="46" cy="34" r="8" class="a-wheel"/></g>':
    c===1?'<rect x="150" y="70" width="10" height="76" class="a-post"/><ellipse cx="155" cy="146" rx="26" ry="6" class="a-scorch"/>':
    '<rect x="70" y="124" width="160" height="18" class="a-trench"/><path d="M70 124 h160" class="a-burn"/><g class="a-barrier"><rect x="60" y="104" width="180" height="8"/><rect x="64" y="104" width="4" height="38"/><rect x="232" y="104" width="4" height="38"/></g>';
  return `<svg class="fd-art" viewBox="0 0 320 180" role="img" aria-label="${esc(s.name)}">${SKY}<rect y="90" width="320" height="56" class="a-pave"/><rect y="146" width="320" height="34" class="a-road"/><path d="M0 146 H320" class="a-kerb"/>${art}
    <rect x="12" y="14" width="${Math.min(150,24+s.name.length*7)}" height="20" rx="3" class="a-sign"/><text x="20" y="28" class="a-sm">${esc(s.name)}</text></svg>
    <p class="fd-clue">${esc(here?CLUES[c]:NOCLUE)}</p>`;}
function renderTray(){const t=$('tray'),s=SITES[G.at],on=['sub','span','pillar'].includes(s.kind)&&!G.driving&&!G.showMap;t.hidden=!on;if(!on)return;const S=G.sites[G.at];
  const pLabel=s.kind==='sub'?(()=>{const P=G.sel!=null&&S.panels[G.sel];return P&&P.ptw?'Cancel or transfer '+esc(P.ptw.no):'Issue, cancel or transfer';})():'Issue a permit';
  t.innerHTML=`<button type="button" class="tool" data-a="prove"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="2" width="8" height="13" rx="2"/><circle cx="12" cy="6" r="1.8"/><path d="M12 15v7"/></svg><b>Voltage tester</b><span>Prove dead</span></button>
    <button type="button" class="tool" data-a="permit"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg><b>Permit book</b><span>${pLabel}</span></button>`;}

/* ---------- Pop-ups ---------- */
function ov(h){const c=$('ovCard');c.innerHTML=h;c.classList.toggle('wide',/fd-hand/.test(h));$('ov').hidden=false;c.scrollTop=0;const b=c.querySelector('.btn.primary');if(b)b.focus({preventScroll:true});}
function closeOv(){$('ov').hidden=true;}
/* ---------- End of the shift ---------- */
const careerGet=()=>{try{const c=JSON.parse(ls('fd-career')||'null');return c&&typeof c.n==='number'?c:{n:0,best:[]};}catch(e){return{n:0,best:[]};}};
const careerAt=()=>Math.min(careerGet().n,CAREER.length-1);
const bestKey=()=>({daily:'fd-best-'+G.date,weekly:'fd-best-week-'+G.week,practice:'fd-best-practice'})[G.mode];
function endShift(){if(!G||G.ended)return;const late=Math.max(0,G.t-G.end),done=G.jobs.filter(j=>j.t1).length;
  if(!G.crit&&done===G.jobs.length&&G.mode!=='expo'){if(G.t<G.end)points(Math.round((G.end-G.t)*PTS.early),'Finished early');else if(late)points(Math.round(-late/2),'Overtime');}
  const stars=G.crit?0:G.minor||done<G.jobs.length?1:Math.floor(G.calls)>=G.callsMax?3:2;G.stars=stars;G.ended=true;
  if(G.mode==='expo'){expoEndOv();return;}
  const key=bestKey(),best=key?+ls(key)||0:0;if(key&&G.score>best)ls(key,String(G.score));
  let car='';
  if(G.mode==='career'){const c=careerGet(),pass=done===G.jobs.length&&!G.minor&&!G.crit;G.pass=pass;
    if(pass){c.best[G.cn]=Math.max(c.best[G.cn]||0,stars);if(G.cn>=c.n)c.n=G.cn+1;ls('fd-career',JSON.stringify(c));if(syncGet())syncQuiet();}
    const nxt=CAREER[G.cn+1];
    car=pass?`<p class="fd-pass">Passed. ${nxt?(nxt.rank!==CAREER[G.cn].rank?`Promoted: you're now a <b>${esc(nxt.rank)}</b>.`:`Next: <b>${esc(nxt.name)}</b>.`):'That\'s the career done: you\'re a <b>senior authorised person</b>.'}</p>`:
      `<p class="fd-fail">Not passed: to move up you need every job done with no slips. Try this shift again.</p>`;}
  ov(`<h2>${G.crit?'Stood down':'End of shift'}</h2><p class="stars">${'★'.repeat(stars)}${'☆'.repeat(3-stars)}</p>
    <p class="score-big">${G.score}<small> points</small></p>${car}
    <ul class="fd-sum"><li>Jobs done safely: <b>${done} of ${G.jobs.length}</b></li><li>Good calls (queries and refusals): <b>${Math.floor(G.calls)} of ${G.callsMax}</b></li><li>Near misses: <b>${G.minor}</b> · dangerous occurrences: <b>${G.crit}</b></li><li>Clocked off at <b>${fmt(G.t)}</b></li>${best&&key?`<li>Your best ${G.mode==='daily'?'today':G.mode==='weekly'?'this week':'practice'}: <b>${Math.max(best,G.score)}</b></li>`:''}</ul>
    ${G.mode==='daily'||G.mode==='weekly'?submitBox():''}<p class="fd-moral">${G.crit?'Every rule you broke today exists because someone was hurt. Try again: go slowly, check every label, and prove it dead every time.':stars===3?'Textbook. Safe, steady, and you said no when it mattered.':G.minor?'You got everyone home, but the slips count. Check labels before you operate, and prove dead before you earth.':'Safe all day. Next time, listen harder to Control: one or two of those instructions weren\'t right.'}</p>
    <div class="go"><button type="button" class="btn" data-a="review">Review your shift</button><button type="button" class="btn" data-a="home">Start page</button><button type="button" class="btn primary" data-a="again">${G.mode==='career'?(G.pass&&CAREER[G.cn+1]?'Next career shift':G.pass?'Practice shift':'Try again'):G.mode==='daily'||G.mode==='weekly'?'Practice shift':'Another shift'}</button></div>`);}

/* ---------- The review: the textbook steps against what you did ---------- */
// lines up the two lists (longest common run of steps): a step in both is done; only in the textbook, missed or out of
// order; only in yours, something the textbook doesn't do
function align(book,acts){const n=book.length,m=acts.length,L=Array.from({length:n+1},()=>new Array(m+1).fill(0));
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=book[i].tok===acts[j].tok?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  const out=[];let i=0,j=0;
  while(i<n||j<m){if(i<n&&j<m&&book[i].tok===acts[j].tok){out.push({k:'ok',x:book[i]});i++;j++;}
    else if(j<m&&(i>=n||L[i][j+1]>=L[i+1][j])){out.push({k:'extra',x:acts[j]});j++;}else{out.push({k:'miss',x:book[i]});i++;}}
  return out;}
function reviewHtml(){return G.jobs.map((j,n)=>{const where=SITES[{nop:j.r,ohl:'pp',lv:'pj',gen:'ch'}[j.type]||j.p].name,h=`<h3>Job ${n+1} · ${esc(TYPE_NAME[j.type])} · ${esc(where)}</h3>`;
    if(j.t0==null)return `<section class="fd-rv">${h}<p class="fine">You didn't get to this one.</p></section>`;
    const rows=align(j.book,j.acts),bad=rows.filter(r=>r.k!=='ok').length;
    return `<section class="fd-rv">${h}<ol>${rows.map(r=>`<li class="rv-${r.k}">${r.k==='ok'?'✓':r.k==='miss'?'✗':'＋'} ${esc(r.x.label)}${r.k==='miss'?' <small>missed, or out of order</small>':r.k==='extra'?' <small>not in the textbook</small>':''}</li>`).join('')}</ol>${!bad?'<p class="rv-good">By the book.</p>':''}</section>`;}).join('');}
let ovBack=null;
function showReview(){ovBack=$('ovCard').innerHTML;ov(`<h2>Your shift, step by step</h2><p class="fine">The textbook steps for each job, against what you did: <span class="rv-ok">✓ done</span> · <span class="rv-miss">✗ missed or out of order</span> · <span class="rv-extra">＋ not in the textbook</span></p>${reviewHtml()}<div class="go"><button type="button" class="btn primary" data-a="back2">Back</button></div>`);}
function goBack(){if(ovBack){$('ovCard').innerHTML=ovBack;ovBack=null;const S=G&&G.submitted,i=$('pName');if(S&&i)i.disabled=true;}else closeOv();}
function showCareer(){const c=careerGet();ov(`<h2>Your career</h2><p>Ten shifts, from trainee to senior authorised person. Pass a shift (every job done, no slips) to move up.</p>
  <ol class="fd-ladder">${CAREER.map((s,k)=>`<li class="${k<c.n?'done':k===Math.min(c.n,CAREER.length-1)?'now':''}"><b>${k+1}. ${esc(s.name)}</b><span>${esc(s.rank)} · ${s.jobs.length} jobs${s.wx?' · '+WX[s.wx].name.toLowerCase():''}${c.best[k]?' · '+'★'.repeat(c.best[k]):''}</span></li>`).join('')}</ol>
  ${syncBox()}<div class="go"><button type="button" class="btn primary" data-a="ovclose">Close</button></div>`);}

/* ---------- Exhibition: one job, three minutes, then the QR code for the full game ---------- */
const EXPO=QS.has('expo');let expoIdle=null;
const expoLeft=()=>{if(!G||!G.expoEnd)return '3:00';const s=Math.max(0,Math.ceil((G.expoEnd-Date.now())/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
function expoTick(){if(!G||G.mode!=='expo'||G.ended)return;if(Date.now()>=G.expoEnd){G.over=true;note('Time\'s up.');endShift();return;}const e=$('stJob');if(e)e.textContent=expoLeft();}
function expoEndOv(){const done=G.jobs.every(j=>j.t1),j=G.jobs[0];
  ov(`<h2>${G.crit?'Stood down':done?'Job done':'Time\'s up'}</h2><p class="stars">${'★'.repeat(G.stars)}${'☆'.repeat(3-G.stars)}</p><p class="score-big">${G.score}<small> points</small></p>
    <p class="fd-moral">${G.crit?'In real life that could have hurt someone. Every step is there for a reason.':j.twist&&!j.incidents.length&&G.calls>=1?esc(twistLine(j)):j.twist?'Control got something wrong on that job. Did you spot it?':'Safe and steady.'}</p>
    <div class="fd-qr">${($('qrT')||{}).innerHTML||''}<p><b>Play the full game</b>: eight kinds of job, a career and a daily scoreboard.<br>wattsupelectricity.co.uk/field-day</p></div>
    <div class="go"><button type="button" class="btn primary" data-a="expoagain">Next player</button></div>`);
  clearTimeout(expoIdle);expoIdle=setTimeout(()=>{if(G&&G.mode==='expo'&&G.ended){G=null;showStart();}},60000);}
/* ---------- The scoreboard (the Watts Up scoreboard): today's shift (version 34) and this week's challenge (version 35) ---------- */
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
const dayMode=d=>'fd-daily-'+d,weekMode=w=>'fd-week-'+w,fmtDay=d=>`${+d.slice(8)}/${+d.slice(5,7)}`;
// which board: this week's when the shift (or the start page) is the weekly challenge, otherwise today's
const boardIsWeek=()=>G?G.mode==='weekly':gm==='weekly';
const boardKey=()=>boardIsWeek()?weekMode(G&&G.mode==='weekly'?G.week:mondayUK()):dayMode(G&&G.mode==='daily'?G.date:todayUK());
const boardV=()=>boardIsWeek()?35:34;
const SB_ERR={name:'Please choose a different name.',site:`Scores can only be saved on the game's own website, ${HOME_HOST}.`};
function submitBox(){const d=G.submitted;
  return `<div class="submit"><label for="pName">Put your score on ${G.mode==='weekly'?'this week\'s':'today\'s'} scoreboard</label><div class="sub-row"><input id="pName" maxlength="20" autocomplete="nickname" placeholder="e.g. Sparky Sue" value="${esc(getName())}" ${d?'disabled':''}>
    <button type="button" class="btn primary" data-a="submit" ${d?'disabled':''}>${d?'Submitted':'Submit'}</button></div>
    <p class="fine ${d?'ok':''}" id="subMsg">${d?`Submitted. You're #${d.rank} of ${d.total}.`:''}</p><p class="fine"><button type="button" class="link" data-a="board">See the scoreboard</button></p></div>`;}
async function submitScore(){const S=G,inp=$('pName'),btn=document.querySelector('[data-a="submit"]'),msg=(t,c)=>{const m=$('subMsg');if(m){m.textContent=t;m.className='fine '+(c||'');}};
  if(!S||!inp||S.submitted)return;
  const nm=inp.value.trim().replace(/\s+/g,' ').slice(0,20);if(nm.length<2||rude(nm)){msg('Please choose a different name: 2 to 20 letters or numbers, nothing rude.','err');inp.focus();return;}
  saveName(nm);btn.disabled=true;msg('Sending…');
  const body={game:'fd',site:location.hostname,name:nm,mode:S.mode==='weekly'?weekMode(S.week):dayMode(S.date),seed:S.seed,score:S.score,stars:S.stars,jobs:S.jobs.filter(j=>j.t1).length,
    calls:Math.min(7,Math.ceil(S.calls)),minor:Math.min(3,S.minor),crit:Math.min(1,S.crit),t:Math.round(S.t)};
  try{const j=await net(SCORE_URL,{method:'POST',body:JSON.stringify(body)});
    if(!j.ok){btn.disabled=false;msg(SB_ERR[j.error]||(!(j.version>=boardV())?'The Field Day scoreboard isn\'t switched on yet, so this score wasn\'t saved.':'The scoreboard didn\'t accept that score.'),'err');return;}
    S.submitted={rank:j.rank,total:j.total};inp.disabled=true;btn.textContent='Submitted';msg(`Submitted. You're #${j.rank} of ${j.total}${j.best>j.score?` (your best ${S.mode==='weekly'?'this week':'today'} is ${j.best})`:''}.`,'ok');}
  catch(e){btn.disabled=false;msg(`Couldn't reach the scoreboard, so your score wasn't saved.${onHome()?' Try again.':` It works on the game's own website, ${HOME_HOST}.`}`,'err');}}
const boardRows=(sc,n)=>sc.slice(0,n);
async function startBoard(){const el=$('gsBoard');if(!el)return;const key=boardKey(),v=boardV();el.innerHTML='<li class="gs-none">Loading…</li>';$('gsBoardT').textContent=boardIsWeek()?'This week':'Today\'s shift';
  try{const j=await net(SCORE_URL+'?game=fd&mode='+key);if(!$('gsBoard')||key!==boardKey())return;
    if(!j.ok||!(j.version>=v)){el.innerHTML='<li class="gs-none">The scoreboard is coming soon.</li>';return;}
    el.innerHTML=j.scores.length?boardRows(j.scores,5).map((x,i)=>`<li><i>${i+1}</i><span class="nm">${esc(x.name)}</span><span class="sc">${x.score}</span><span class="gr">${'★'.repeat(x.stars||0)}</span></li>`).join(''):'<li class="gs-none">No scores yet. Be the first.</li>';}
  catch(e){el.innerHTML=`<li class="gs-none">${onHome()?"Couldn't reach the scoreboard just now.":`The scoreboard works on the game's own website, ${HOME_HOST}.`}</li>`;}}
async function showBoard(){const wk=boardIsWeek(),key=boardKey(),v=boardV(),me=getName();ovBack=G&&G.ended?$('ovCard').innerHTML:null;
  ov(`<h2>${wk?'This week\'s':'Today\'s'} scoreboard</h2><p class="fine">${wk?`The weekly challenge from Monday ${fmtDay(key.slice(8))}: the same seven jobs for everyone all week.`:`Today's shift, ${fmtDay(key.slice(9))}: the same four jobs for everyone.`} Each player's best.</p><div id="boardBody"><p class="fine">Loading…</p></div>
    <div class="go"><button type="button" class="btn primary" data-a="back2">${ovBack?'Back':'Close'}</button></div>`);
  try{const j=await net(SCORE_URL+'?game=fd&mode='+key);if(!$('boardBody'))return;
    if(!j.ok||!(j.version>=v)){$('boardBody').innerHTML='<p class="fine">The Field Day scoreboard is coming soon.</p>';return;}
    $('boardBody').innerHTML=j.scores.length?`<table class="board-t"><tr><th>#</th><th>Name</th><th>Score</th><th>Stars</th></tr>${j.scores.map((x,i)=>`<tr class="${me&&x.name.toLowerCase()===me.toLowerCase()?'me':''}"><td>${i+1}</td><td class="nm">${esc(x.name)}</td><td>${x.score}</td><td>${'★'.repeat(x.stars||0)}</td></tr>`).join('')}</table>`:'<p class="fine">No scores yet today. Be the first.</p>';}
  catch(e){if($('boardBody'))$('boardBody').innerHTML=`<p class="fine">Couldn't reach the scoreboard. ${onHome()?'Check your connection and try again.':`It works on the game's own website, ${HOME_HOST}.`}</p>`;}}



/* ---------- The career online: the same name and PIN as the other Watts Up games (scoreboard version 36) ---------- */
// merged on the server and here: the furthest shift reached and the best stars on each shift, so two devices never lose anything
const SYNC_KEY='fc-sync';
function syncGet(){try{const v=JSON.parse(localStorage.getItem(SYNC_KEY)||'null');return v&&v.name&&/^\d{4}$/.test(v.pin)?v:null;}catch(e){return null;}}
function syncSet(v){try{if(v)localStorage.setItem(SYNC_KEY,JSON.stringify(v));else localStorage.removeItem(SYNC_KEY);}catch(e){}}
const SYNC_ERR={name:'Please choose a different name: 2 to 20 letters or numbers, nothing rude.',pin_format:'The PIN must be 4 digits.',
  pin:'That name is already saved with a different PIN. If it\'s yours, check the PIN. If not, pick another name.',locked:'Too many wrong PINs for that name. Try again in 15 minutes.',
  site:`Saving online only works on the game's own website, ${HOME_HOST}.`,net:'Couldn\'t reach the scoreboard. Check your connection and try again.',
  none:'Nothing is saved under that name. Check the spelling, or choose Save my career.',old:'The scoreboard hasn\'t been updated for Field Day careers yet. Try again later.'};
let syncBusy=false,syncNote='',syncTab='save';
function careerMerge(c){const a=careerGet(),b=(c&&c.best)||[],best=[];for(let k=0;k<CAREER.length;k++)best.push(Math.max(+(a.best[k]||0),+(b[k]||0)));
  const m={n:Math.min(CAREER.length,Math.max(a.n,+(c&&c.n)||0)),best};ls('fd-career',JSON.stringify(m));return m;}
async function syncCareer(name,pin,intent){if(syncBusy)return{ok:false,error:'busy'};syncBusy=true;const before=careerGet();
  try{const j=await net(SCORE_URL,{method:'POST',body:JSON.stringify({type:'career',intent:intent||'sync',game:'fd',site:location.hostname,name,pin,career:intent==='load'?{n:0,best:[]}:before})});
    if(!j||!j.ok){const e=(j&&j.error)||'net';return{ok:false,error:SYNC_ERR[e]?e:'old',triesLeft:j&&j.triesLeft};}
    if(!(j.version>=36)||!j.career||!('n' in j.career))return{ok:false,error:'old'};
    syncSet({name:j.name,pin,at:Date.now()});const m=careerMerge(j.career);
    return{ok:true,created:!!j.created,name:j.name,moved:m.n>before.n||m.best.some((x,k)=>x>(before.best[k]||0))};}
  catch(e){return{ok:false,error:'net'};}finally{syncBusy=false;}}
// after every career shift, and when the page opens: quietly, without getting in the way
async function syncQuiet(){const L=syncGet();if(!L)return null;const r=await syncCareer(L.name,L.pin);
  if(r.ok){syncNote='';if(r.moved&&!G)showStart();}
  else if(r.error==='pin'||r.error==='name'){syncSet(null);syncNote=`Saving stopped: the saved PIN no longer matches the name ${L.name}. Save your career online again.`;}
  else if(r.error!=='busy')syncNote=r.error==='net'?'Not saved online just now: couldn\'t reach the scoreboard. It will try again after your next career shift.':SYNC_ERR[r.error]||'';
  return r;}
function syncBox(){const L=syncGet(),note=`<p class="fine" id="syncMsg" role="status">${esc(syncNote)}</p>`;
  if(L)return `<div class="sync on"><h3>Saved online</h3><p class="fine">As <b>${esc(L.name)}</b>. Your career saves after every career shift. On another phone, tablet or computer, open the career ladder and load it with the same name and PIN.</p>
    <div class="sub-row"><button type="button" class="btn" data-a="synow">Save now</button><button type="button" class="btn" data-a="syoff">Stop saving on this device</button></div>${note}</div>`;
  const ld=syncTab==='load';
  return `<div class="sync"><h3>Play on any device</h3><div class="sync-tabs" role="group"><button type="button" class="sync-t" data-sy="save" aria-pressed="${!ld}">Save my career</button><button type="button" class="sync-t" data-sy="load" aria-pressed="${ld}">Load a saved career</button></div>
    <p class="fine">${ld?'Saved your career on another device? Enter the same name and PIN to carry on here.':'Save it online with a name and a 4-digit PIN: the same name and PIN as your other Watts Up games.'}</p>
    <div class="sub-row sy"><input id="syName" maxlength="20" autocomplete="nickname" placeholder="Name" value="${esc(getName())}" aria-label="Name"><input id="syPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="PIN" aria-label="4-digit PIN"><button type="button" class="btn primary" data-a="sygo">${ld?'Load':'Save'}</button></div>${note}</div>`;}
async function syncGo(){const n=($('syName')||{}).value||'',p=(($('syPin')||{}).value||'').trim(),nm=n.trim();
  if(nm.length<2||rude(nm)){syncNote=SYNC_ERR.name;showCareer();return;}if(!/^\d{4}$/.test(p)){syncNote=SYNC_ERR.pin_format;showCareer();return;}
  saveName(nm);syncNote=syncTab==='load'?'Loading…':'Saving…';const m=$('syncMsg');if(m)m.textContent=syncNote;
  const r=await syncCareer(nm,p,syncTab==='load'?'load':'sync');
  syncNote=r.ok?(syncTab==='load'?`Loaded: you're on shift ${careerAt()+1} of ${CAREER.length}.`:r.created?'Saved. Use the same name and PIN on your other devices.':'Saved, and merged with what was already there.'):(SYNC_ERR[r.error]||'')+(r.error==='pin'&&r.triesLeft!=null?` ${r.triesLeft} tries left.`:'');
  if(r.ok){gc=null;if(!G)renderCards();}showCareer();}

/* ---------- The start page's cards: the jobs in today's shift or this week's, the career shifts, the kinds of job ---------- */
const KIND={iso:{c:'#2f7fd6',d:'Open the breaker, lock it, prove it dead, earth it and write the permit.'},rest:{c:'#2c8a57',d:'The jointers are done: cancel the permit, take the earth off, put the customers back on.'},
  nop:{c:'#7a52c7',d:'Move the open point at a street ring main unit.'},fault:{c:'#dc5a24',d:'A feeder has tripped. Read the flags, patrol the route, cut out the damage, restore the rest.'},
  ohl:{c:'#8a5a32',d:'Make an overhead line dead at the pole switch and earth it both sides of the work.'},lv:{c:'#3f7a4c',d:'Pull the fuses on a street at an LV pillar, lock them out and prove it dead.'},
  gen:{c:'#d48c00',d:'Keep a care home on with a mobile generator while its feeder is off.'},hand:{c:'#0f8a86',d:'Transfer a permit to the afternoon crew. Check their copy first.'}};
// a little picture for each kind of job, in the shift's weather
function jobArt(type,wx){const sky={dry:['#3f8ad8','#cfe6ff'],rain:['#56607a','#a8b2c4'],fog:['#9aa6b6','#dfe4ea'],storm:['#2b3350','#6b7590']}[wx||'dry'],id='ja'+type+(wx||'dry');
  let fx='';if(wx==='dry'||!wx)fx=`<circle cx="172" cy="13" r="7" fill="#ffd23f"/>`;
  if(wx==='rain'||wx==='storm')fx=`<g fill="${wx==='storm'?'#3a4260':'#eef2f8'}" opacity=".9"><ellipse cx="40" cy="12" rx="18" ry="6"/><ellipse cx="54" cy="9" rx="12" ry="6"/><ellipse cx="150" cy="14" rx="16" ry="5"/></g><path d="M30 20l-3 7M42 20l-3 7M54 20l-3 7M142 21l-3 7M154 21l-3 7" stroke="#cfe0ff" stroke-width="1.2" opacity=".8"/>`;
  if(wx==='storm')fx+=`<path d="M108 6l-6 11h5l-4 9 10-13h-5l4-7z" fill="#ffd23f"/>`;
  if(wx==='fog')fx=`<path d="M0 20h200M0 28h200" stroke="#fff" stroke-width="5" opacity=".45"/>`;
  const N='#0b1f3a',grass=`<path d="M0 46q100-6 200 0v10H0z" fill="#7fae63"/>`;
  const fg={
    iso:`<g transform="translate(86 12)"><rect width="28" height="40" rx="2" fill="#c9cfd8" stroke="${N}"/><rect x="4" y="4" width="20" height="7" fill="#fff"/><rect x="7" y="14" width="14" height="6" fill="#2e9b57"/><rect x="3" y="23" width="22" height="5" fill="#d62f27"/><circle cx="14" cy="34" r="4" fill="#f2c230" stroke="${N}"/></g>`,
    rest:`<g transform="translate(86 12)"><rect width="28" height="40" rx="2" fill="#c9cfd8" stroke="${N}"/><rect x="4" y="4" width="20" height="7" fill="#fff"/><rect x="7" y="14" width="14" height="6" fill="#d62f27"/></g><g transform="translate(130 22)" fill="#ffd23f">${[0,12,24].map(x=>`<path d="M${x} 20v-8l5-6 5 6v8z"/>`).join('')}</g>`,
    nop:`<g transform="translate(74 20)"><rect width="52" height="30" rx="4" fill="#5d7a52" stroke="${N}"/><circle cx="14" cy="15" r="7" fill="#d62f27" stroke="${N}"/><circle cx="38" cy="15" r="7" fill="#2e9b57" stroke="${N}"/><path d="M-30 15H7M45 15h40" stroke="${N}" stroke-width="2"/></g>`,
    fault:`<rect x="50" y="42" width="70" height="8" fill="#6b4a2b"/><g transform="translate(118 26)"><rect width="34" height="16" rx="3" fill="#ffc928" stroke="${N}"/><path d="M0 6 L-22 16 L-28 24" stroke="#e0a800" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="8" cy="18" r="5" fill="${N}"/><circle cx="27" cy="18" r="5" fill="${N}"/></g><path d="M76 34l-4 7h4l-3 7 8-10h-4l3-4z" fill="#ffd23f" stroke="${N}" stroke-width=".6"/>`,
    ohl:`<g stroke="#6e4526" stroke-width="3"><path d="M40 52V14M160 52V14"/><path d="M30 16h20M150 16h20" stroke-width="2.4"/></g><g stroke="${N}" stroke-width="1.2" fill="none">${[16,20,24].map(y=>`<path d="M40 ${y}Q100 ${y+12} 160 ${y}"/>`).join('')}</g><path d="M46 20 58 50M154 20 142 50" stroke="#4a9a3a" stroke-width="1.6" stroke-dasharray="4 2"/>`,
    lv:`<g transform="translate(78 12)"><rect width="44" height="40" rx="3" fill="#3f7a4c" stroke="${N}"/>${[0,1,2].map(n=>`<rect x="${6+n*13}" y="6" width="8" height="${n===1?0:26}" fill="#f4f4f0"/>${n===1?`<rect x="${6+n*13}" y="6" width="8" height="26" fill="none" stroke="#fff" stroke-dasharray="2 2"/>`:''}`).join('')}<rect x="4" y="34" width="36" height="5" fill="#d62f27"/></g>`,
    gen:`<path d="M30 50V26L54 12l24 14v24z" fill="#f6e1c8" stroke="#7a5230"/><g transform="translate(116 30)"><rect width="46" height="20" rx="3" fill="#ffd23f" stroke="${N}"/><circle cx="9" cy="22" r="4" fill="${N}"/><circle cx="37" cy="22" r="4" fill="${N}"/><circle cx="38" cy="8" r="3" fill="#2e9b57"/></g><path d="M78 44Q96 56 116 42" stroke="${N}" stroke-width="2.4" fill="none"/>`,
    hand:`<g transform="translate(82 8)"><rect width="36" height="44" rx="3" fill="#fff" stroke="${N}"/><rect x="11" y="-3" width="14" height="6" rx="2" fill="#8a96ab"/><path d="M7 14h22M7 21h22M7 28h16" stroke="#8a96ab" stroke-width="2"/><path d="M8 38l5 4 9-10" stroke="#2e9b57" stroke-width="3" fill="none"/></g>`}[type]||'';
  return `<svg class="fd-card-art" viewBox="0 0 200 56" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="200" height="56" fill="url(#${id})"/>${fx}${grass}${fg}</svg>`;}
// today's or this week's jobs, worked out without starting the shift (no twists shown)
function preview(mode){const date=todayUK(),wk=mondayUK(),seed=mode==='daily'?hashStr('fd|'+date):hashStr('fd|week|'+wk),r=rngFrom(seed),pl=planFor(r,mode),n0=permitN;
  const jobs=place(r,pl.list);permitN=n0;return{jobs,wx:pl.wx};}
const placeOf=j=>SITES[{nop:j.r,ohl:'wf',lv:'pj',gen:'ch',fault:j.p}[j.type]||j.p].name;
let gc=null,gk='mix';
function renderCards(){const el=$('gsCards'),h=$('gsCardsH'),gt=$('gsGoT');if(!el)return;$('gsSync').innerHTML='';
  gt.textContent=gm==='career'?`Start shift ${(gc==null?careerAt():gc)+1}: ${CAREER[gc==null?careerAt():gc].name}`:gm==='practice'&&gk!=='mix'?`Practise: ${TYPE_NAME[gk]}`:gm==='weekly'?'Start the week':'Start the shift';
  const card=(o)=>`<button type="button" class="fd-card${o.locked?' locked':''}" ${o.data}${o.locked?' disabled':''} style="--kc:${o.c}" aria-pressed="${!!o.on}">${o.art}<span class="fd-card-k">${o.k}</span><b>${o.t}</b>${o.d?`<span class="fd-card-d">${o.d}</span>`:''}${o.x?`<span class="fd-card-x">${o.x}</span>`:''}</button>`;
  if(gm==='daily'||gm==='weekly'){const pv=preview(gm);h.textContent=gm==='daily'?`Today's four jobs · ${WX[pv.wx].name.toLowerCase()}`:`This week's seven jobs · ${WX[pv.wx].name.toLowerCase()}`;
    el.innerHTML=pv.jobs.map((j,n)=>card({c:KIND[j.type].c,art:jobArt(j.type,pv.wx),k:`Job ${n+1}`,t:esc(TYPE_NAME[j.type]),d:esc(placeOf(j)),data:'data-pv-job="'+n+'"',on:false})).join('');el.classList.add('pv');return;}
  el.classList.remove('pv');
  if(gm==='career'){const c=careerGet(),at=careerAt();if(gc==null||gc>Math.min(c.n,CAREER.length-1))gc=at;h.textContent='Choose a shift: pass one to unlock the next';
    const L=syncGet();$('gsSync').innerHTML=`<button type="button" class="gs-lnk" data-a="career">${L?`☁️ Saved online as ${esc(L.name)}`:'☁️ Play on another device: save your career online'}</button>`;
    el.innerHTML=CAREER.map((s,k)=>{const lock=k>Math.min(c.n,CAREER.length-1);return card({c:KIND[s.jobs[0][0]].c,art:jobArt(s.jobs[0][0],s.wx||'dry'),k:`Shift ${k+1} · ${esc(s.rank)}`,t:esc(s.name)+(lock?' 🔒':c.best[k]?` <span class="stars">${'★'.repeat(c.best[k])}</span>`:''),d:esc(s.jobs.map(([t])=>TYPE_NAME[t]).join(' · ')),x:s.wx&&s.wx!=='dry'?esc(WX[s.wx].name):'',data:'data-gc="'+k+'"',on:k===gc,locked:lock});}).join('');return;}
  h.textContent='Choose what to practise';
  el.innerHTML=card({c:'#ffd23f',art:jobArt('iso','rain'),k:'Practice',t:'Mixed shift',d:'Four jobs of different kinds, random weather',data:'data-gk="mix"',on:gk==='mix'})+
    TYPES.map(t=>card({c:KIND[t].c,art:jobArt(t,'dry'),k:'One job',t:esc(TYPE_NAME[t]),d:esc(KIND[t].d),data:'data-gk="'+t+'"',on:gk===t})).join('');}
// after choosing a card, bring the start button back into view (it's above the cards)
function goIntoView(){const b=$('gsGo');if(!b||!b.getBoundingClientRect)return;const r=b.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)b.scrollIntoView({behavior:'smooth',block:'center'});}
function startChosen(){if(EXPO){startShift('expo');return;}
  if(gm==='career'){startShift('career',gc==null?careerAt():gc);return;}
  if(gm==='practice'&&gk!=='mix'){const tw=Math.random()<.65?pick(Math.random,TWISTS[gk]):null;startShift('practice',null,{list:[[gk,tw]],wx:'dry'});G.kind=gk;return;}
  startShift(gm);}
/* ---------- The start page ---------- */
let gm='daily';
function showStart(){$('start').hidden=false;closeOv();const st=$('start');st.classList.toggle('expo',EXPO);
  if(EXPO){$('gsLede').textContent='One job, three minutes. Control radios the instructions; you drive out, find the right switch, prove it dead and earth it. But listen carefully: Control doesn\'t always get it right.';$('gsGoT').textContent='Start the job';return;}
  const date=todayUK(),wk=mondayUK(),b=+ls('fd-best-'+date)||0,bw=+ls('fd-best-week-'+wk)||0,pb=+ls('fd-best-practice')||0,c=careerGet(),cn=careerAt();
  $('gsDay').textContent=`Four jobs, the same for everyone on ${fmtDay(date)}`;
  $('gsCar').textContent=c.n>=CAREER.length?'Done: senior authorised person':`Shift ${cn+1} of ${CAREER.length} · ${CAREER[cn].rank}`;
  $('gsBest').textContent=[b?`Today's best: ${b}`:'',bw?`This week's best: ${bw}`:'',pb?`Practice best: ${pb}`:''].filter(Boolean).join(' · ');
  document.querySelectorAll('[data-gm]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.gm===gm)));renderCards();startBoard();}

/* ---------- Taps ---------- */
function again(){const m=G&&G.mode,ok=G&&G.pass;if(m==='career'&&(!ok||CAREER[G.cn+1])){gc=ok?G.cn+1:G.cn;startShift('career',gc);return;}if(G&&G.kind){gm='practice';gk=G.kind;startChosen();return;}startShift('practice');}
document.addEventListener('click',e=>{const t=e.target;
  const gmB=t.closest('[data-gm]');if(gmB){gm=gmB.dataset.gm;showStart();return;}
  if(t.closest('#gsGo')){startChosen();return;}
  const gcB=t.closest('[data-gc]');if(gcB){gc=+gcB.dataset.gc;renderCards();goIntoView();return;}const gkB=t.closest('[data-gk]');if(gkB){gk=gkB.dataset.gk;renderCards();goIntoView();return;}if(t.closest('#gsLearn')){startShift('learn');return;}
  if(t.closest('#quitBtn')){if(G&&!G.ended&&!EXPO&&!confirmQuit())return;G=null;showStart();return;}
  const r=t.closest('[data-r]');if(r){answer(r.dataset.r);return;}
  const go=t.closest('[data-go]');if(go){G.showMap=false;drive(go.dataset.go);return;}
  const pn=t.closest('[data-pn]');if(pn){G.sel=+pn.dataset.pn;render();return;}
  const x=t.closest('[data-x]');if(x){act(x.dataset.x);return;}
  const pv=t.closest('[data-pv]');if(pv){pvTap(pv.dataset.pv);return;}
  const syT=t.closest('[data-sy]');if(syT){syncTab=syT.dataset.sy;syncNote='';showCareer();return;}
  const a=t.closest('[data-a]');if(!a)return;const A=a.dataset.a;
  if(A==='career'){showCareer();return;}
  if(A==='sygo'){syncGo();return;}if(A==='synow'){syncNote='Saving…';syncQuiet().then(r=>{if(r&&r.ok)syncNote='Saved.';if(!$('ov').hidden)showCareer();});showCareer();return;}
  if(A==='syoff'){syncSet(null);syncNote='This device no longer saves online. Your career is still saved there.';showCareer();if(!G)renderCards();return;}if(A==='board'){showBoard();return;}if(A==='back2'){goBack();return;}
  if(A==='ovclose'){closeOv();if(G)G.pv=null;return;}
  if(!G)return;
  if(A==='map'){G.showMap=true;render();}else if(A==='back'){G.showMap=false;render();}
  else if(A==='prove')prove();else if(A==='pvdone')pvDone();else if(A==='live')reportLive();
  else if(A==='permit')permitBook();else if(A==='issue')issue();else if(A==='cancel')cancelPermit(+a.dataset.p);
  else if(A==='hsign')handSign();else if(A==='hstop')handStop();else if(A==='rwait')rushWait();else if(A==='rforge')rushForge();
  else if(A==='ovok'){closeOv();if(G.over)endShift();}
  else if(A==='next'){closeOv();nextJob();}else if(A==='end'){closeOv();endShift();}
  else if(A==='submit')submitScore();else if(A==='review')showReview();
  else if(A==='home'){closeOv();G=null;showStart();}else if(A==='again'){closeOv();again();}
  else if(A==='expoagain'){clearTimeout(expoIdle);closeOv();G=null;showStart();}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-go],[data-pn]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
function confirmQuit(){return window.__FD_TEST||window.confirm('Leave this shift? It won\'t be saved.');}
if(!window.__FD_TEST)setInterval(expoTick,500);

showStart();
if(syncGet())syncQuiet();
if(window.__FD_TEST)window.__fd={get G(){return G;},start:startShift,answer,drive,act,sel:n=>{G.sel=n;render();},prove,pvTap,pvDone,reportLive,permitBook,issue,cancelPermit,handSign,handStop,rushWait,rushForge,
  needs:()=>needs(I()),ins:()=>I(),J:()=>J(),next:nextJob,end:endShift,driveMin,SITES,CAREER,careerGet,align,review:()=>G.jobs.map(j=>align(j.book,j.acts)),expoTick,showStart,faultLive,startChosen,syncGet,syncCareer,syncQuiet,setGm:m=>{gm=m;showStart();},startSeed:(mode,seed)=>startShift(mode,null,null,seed),startWith:(list,wx,seed)=>startShift('practice',null,{list,wx:wx||'dry'}),wayLive};
})();




