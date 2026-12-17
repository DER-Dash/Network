// Field Day: you're the crew. A safe, careful crew gets every job done with no incidents and every one of Control's
// mistakes caught, on every kind of job, and its review matches the textbook step for step. Each unsafe action is an
// incident. Today's shift and this week's challenge are the same everywhere; the career moves up a shift at a time; the
// exhibition job stops at three minutes; the scoreboard posts scores the server's checks would accept.
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');
const HTML=fs.readFileSync(path.join(__dirname,'..','..','build','field-day.html'),'utf8');
let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};
function page(q){const errs=[];const d=new JSDOM(HTML,{url:'https://www.wattsupelectricity.co.uk/field-day/'+(q||''),runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.matchMedia=()=>({matches:false});w.confirm=()=>true;w.onerror=(m,s,l,c,e)=>errs.push(e&&e.stack||m);}});
  return{w:d.window,doc:d.window.document,F:d.window.__fd,errs};}
const click=(doc,sel)=>{const e=doc.querySelector(sel);if(!e)throw new Error('no '+sel);e.dispatchEvent(new doc.defaultView.MouseEvent('click',{bubbles:true}));};
const ovText=P=>P.doc.getElementById('ovCard').textContent,ovOpen=P=>!P.doc.getElementById('ov').hidden;
const tickAll=P=>P.doc.querySelectorAll('[data-pt]').forEach(e=>{e.checked=true;});
// the careful crew: one move towards the current instruction, done by the book
function whereOf(ins,j){return ins.kind==='go'?ins.site:['none','patrol','genwait'].includes(ins.kind)?null:ins.at||(j.type==='nop'?j.r:j.p);}
function proveHere(F){F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));if(F.G.pv&&F.G.pv.sawLive){F.reportLive();return false;}F.pvDone();return true;}
function step(P){const {F,doc}=P,G=F.G,j=F.J(),ins=F.ins();if(!ins)return false;
  if(G.radio==='ask'){F.answer(ins.un?(ins.un.t==='query'?'query':'refuse'):'do');return true;}
  if(ins.kind==='patrol'){for(const k of ['pa','pb'])if(!G.seen[k]){F.drive(k);return true;}F.answer('sec'+j.sec);return true;}
  const where=whereOf(ins,j);if(where&&G.at!==where){F.drive(where);return true;}
  const S=G.sites,pi=j.i+1,P0=S[j.p]&&S[j.p].panels&&S[j.p].panels[pi],x=a=>F.act(a);
  switch(ins.kind){
    case 'open':F.sel(pi);if(P0.cb)x('open');if(!P0.lock)x('lock');if(!P0.danger)x('danger');break;
    case 'earth':F.sel(pi);if(!P0.proved||P0.cb){if(!proveHere(F))return true;}if(!P0.earth)x('earth');if(!P0.elock)x('elock');if(!P0.caution)x('caution');break;
    case 'permit':if(ins.at==='wf'){F.permitBook();tickAll(P);F.issue();}else if(ins.at==='pj'){F.sel(j.w);F.permitBook();tickAll(P);F.issue();}else{F.sel(pi);F.permitBook();tickAll(P);F.issue(pi);}break;
    case 'cancel':F.sel(pi);F.permitBook();F.cancelPermit(pi);break;
    case 'unearth':F.sel(pi);if(P0.elock)x('elock');if(P0.caution)x('caution');if(P0.earth)x('earth');break;
    case 'close':F.sel(pi);if(P0.lock)x('lock');if(P0.danger)x('danger');if(!P0.cb)x('close');break;
    case 'lockoff':F.sel(pi);if(!P0.lock)x('lock');if(!P0.danger)x('danger');break;
    case 'flags':F.sel(pi);x('flags');break;
    case 'links':if(S.lb.links)x('links');if(!S.lb.danger)x('ldanger');break;
    case 'rmuclose':if(j.earthed){F.answer('refuse');return true;}if(!S[G.at].sw[1].closed)x('rclose1');break;
    case 'rmuopen':if(S[G.at].sw[0].closed)x('ropen0');break;
    case 'rmuopenbf':x('ropen'+j.bfS);break;
    case 'rmuiso':{const w=S[j.r].sw[j.ms];if(w.closed)x('ropen'+j.ms);if(!w.lock)x('rlock'+j.ms);if(!w.danger)x('rdanger'+j.ms);break;}
    case 'polopen':if(S.pp.closed)x('popen');if(!S.pp.lock)x('plock');if(!S.pp.danger)x('pdanger');break;
    case 'ohearth':if(!S.wf.proved||S.pp.closed){if(!proveHere(F))return true;}if(!S.wf.e[0])x('pe0');if(!S.wf.e[1])x('pe1');break;
    case 'lvoff':{F.sel(j.w);const W=S.pj.ways[j.w];[0,1,2].forEach(n=>{if(W.f[n])x('fuse'+n);});if(!W.lock)x('flock');if(!W.danger)x('fdanger');break;}
    case 'lvprove':F.sel(j.w);if(!proveHere(F))return true;break;
    case 'knock':x('knock');break;
    case 'genon':{const H=S.ch;if(!H.cab)x('cab');if(!H.run)x('run');if(H.mains)x('mains');if(!H.gcb)x('gcb');break;}
    case 'genback':{const H=S.ch;if(H.gcb)x('gcb');if(!H.mains)x('mains');if(H.run)x('run');if(H.cab)x('cab');break;}
    case 'handover':F.sel(pi);F.permitBook();if(j.bad&&!j.badFixed)F.handStop();F.handSign();break;}
  if(F.ins()===ins&&F.G.radio==='work')F.answer('report');return true;}
function careful(P,until){const {F,doc}=P;let g=0;
  while(!F.G.ended&&g++<900){if(until&&until())return F.G;
    if(ovOpen(P)){const b=doc.querySelector('#ovCard [data-a="next"],#ovCard [data-a="end"],#ovCard [data-a="ovok"]');if(b){click(doc,'#ovCard [data-a="'+b.dataset.a+'"]');continue;}}
    if(!step(P))break;}
  return F.G;}
const playTo=(P,pred)=>careful(P,pred);// play by the book until pred() is true
const atIns=(P,kind)=>()=>P.F.ins()&&P.F.ins().kind===kind&&P.F.G.radio==='ask';
const shift=(list,wx)=>{const P=page();P.F.startWith(list,wx);return P;};
const reviewClean=G=>G.jobs.every(j=>{const r=P_align(j);return r.every(x=>x.k==='ok');});
let P_align=null;
const verdict=G=>`done ${G.jobs.filter(j=>j.t1).length}/${G.jobs.length}, minor ${G.minor}, crit ${G.crit}, calls ${G.calls}/${G.callsMax}, stars ${G.stars}, ${G.log.slice(0,3).map(l=>l.t).join(' | ')}`;
function badReview(F){const out=[];F.G.jobs.forEach((j,n)=>{F.align(j.book,j.acts).forEach(r=>{if(r.k!=='ok')out.push(`job ${n+1} ${j.type}/${j.twist}: ${r.k} ${r.x.tok}`);});});return out;}

(async()=>{
 // ---- the first job, step by step ----
 {const P=page();ok(!P.doc.getElementById('start').hidden&&/Field Day/.test(P.doc.body.textContent),'start page');
  click(P.doc,'#gsLearn');const G=P.F.G;ok(G.mode==='learn'&&G.jobs.length===1&&!G.jobs[0].twist,'first job: one isolation, nothing tricky');
  ok(/Will do/.test(P.doc.querySelector('.fd-hint').textContent),'a hint at the first answer');
  careful(P);ok(G.ended&&G.score>0&&!G.minor&&!G.crit,'done safely by the book: '+G.score+' points');
  ok(G.log.some(l=>/Proved F2 dead/.test(l.t))&&G.log.some(l=>/Issued PTW/.test(l.t)),'proved dead and a permit issued');
  ok(!badReview(P.F).length,'the review matches the textbook: '+badReview(P.F).join('; '));
  click(P.doc,'#ovCard [data-a="review"]');ok(/By the book/.test(ovText(P)),'the review says so');click(P.doc,'#ovCard [data-a="back2"]');ok(/End of shift/.test(ovText(P)),'and goes back to the summary');
  ok(!P.errs.length,'no errors '+P.errs.slice(0,1));}

 // ---- today's shift and this week's challenge: the same everywhere ----
 {const A=page(),B=page();A.F.start('daily');B.F.start('daily');const sig=P=>P.F.G.jobs.map(j=>j.type+j.p+j.i+j.twist).join()+P.F.G.wx;
  ok(sig(A)===sig(B)&&A.F.G.jobs.length===4,'today\'s shift is the same on every device: '+sig(A));ok(A.F.G.callsMax>=2,'with '+A.F.G.callsMax+' of Control\'s mistakes to catch');
  const C=page(),D=page();C.F.start('weekly');D.F.start('weekly');ok(sig(C)===sig(D)&&C.F.G.jobs.length===7&&new Set(C.F.G.jobs.map(j=>j.type)).size===7,'this week\'s challenge: seven different jobs, the same everywhere: '+sig(C));
  ok(C.F.G.end===18*60&&C.F.G.callsMax>=5,'a longer day, with '+C.F.G.callsMax+' mistakes');
  const G=careful(C);ok(G.ended&&G.jobs.every(j=>j.t1)&&!G.minor&&!G.crit&&G.stars===3,'the careful crew does the whole week safely: '+verdict(G));ok(!badReview(C.F).length,'and by the book: '+badReview(C.F).join('; '));}

 // ---- a careful crew on 80 random shifts: every job, no incidents, every mistake caught, by the book ----
 {let all=true,why='',ty={},tw={},wx={};for(let n=0;n<80;n++){const P=page();P.F.start('practice');const G0=P.F.G;wx[G0.wx]=1;G0.jobs.forEach(j=>{ty[j.type]=(ty[j.type]||0)+1;tw[j.twist||'none']=(tw[j.twist||'none']||0)+1;});const G=careful(P);
    const bad=badReview(P.F);if(!(G.ended&&G.jobs.every(j=>j.t1)&&!G.minor&&!G.crit&&Math.floor(G.calls)===G.callsMax&&G.stars===3&&G.t<G.end+60)||P.errs.length||bad.length){all=false;why=`seed ${G.seed}: ${verdict(G)} ${P.errs[0]||''} ${bad.slice(0,3).join('; ')}`;break;}}
  ok(all,'80 practice shifts played safely and by the book '+why);ok(Object.keys(ty).length===8,'every kind of job turns up: '+JSON.stringify(ty));
  ok(Object.keys(tw).length>=17,'nearly every kind of mistake turns up at random: '+Object.keys(tw).length+' '+JSON.stringify(tw));ok(Object.keys(wx).length>=3,'and the weather changes: '+Object.keys(wx).join(', '));}

 // ---- every one of Control's mistakes, done by the book ----
 {const all=[['iso','backfeed'],['iso','noprove'],['iso','name'],['iso','permitlive'],['iso','wrongsite'],['iso','wrongearth'],['iso','mishear'],['rest','closepermit'],['rest','rushed'],['rest','twojobs'],
    ['nop','earthedside'],['nop','diagram'],['fault','reclose'],['fault',null],['ohl','oneearth'],['ohl','lightning'],['ohl',null],['lv','lvgen'],['lv',null],['gen','parallel'],['gen',null],['hand','handbad'],['hand',null]];
  let bad=[];all.forEach(([t,w])=>{for(let k=0;k<3;k++){const P=shift([[t,w]],w==='lightning'?'storm':'dry');const G=careful(P),b=badReview(P.F);
    if(!(G.ended&&G.jobs[0].t1&&!G.minor&&!G.crit&&Math.floor(G.calls)===G.callsMax)||b.length||P.errs.length)bad.push(`${t}/${w}: ${verdict(G)} ${b.join(';')} ${P.errs[0]||''}`);}});
  ok(!bad.length,'all 23 kinds of job and mistake, three times each, safely and by the book '+bad.slice(0,2).join(' || '));}

 // ---- doing the unsafe thing ----
 // back-fed from the far end
 {const P=shift([['iso','backfeed']]),F=P.F,j=F.J();playTo(P,atIns(P,'earth'));F.answer('do');F.sel(j.i+1);F.act('earth');ok(F.G.crit===1&&F.G.over,'earthing a back-fed cable without proving it dead: dangerous, stood down');}
 {const P=shift([['iso','backfeed']]),F=P.F,j=F.J();playTo(P,atIns(P,'earth'));F.answer('do');F.sel(j.i+1);F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));
  ok(F.G.pv.sawLive&&/LIVE/.test(ovText(P)),'proving dead finds it live');F.reportLive();ok(F.ins().kind==='go'&&F.ins().site===j.bfR&&F.G.calls>=1,'tell Control: they send you to open the ring main unit at the far end');}
 // no need to prove it dead
 {const P=shift([['iso','noprove']]),F=P.F,j=F.J();playTo(P,atIns(P,'earth'));ok(/no need to prove/.test(F.ins().text),'Control: no need to prove it dead');F.answer('do');F.sel(j.i+1);F.act('earth');ok(F.G.minor===1&&!F.G.crit,'earthing without proving dead (it happened to be dead): a near miss');}
 {const P=shift([['iso','noprove']]),F=P.F;playTo(P,atIns(P,'earth'));const s0=F.G.score;F.answer('refuse');ok(F.G.score===s0+60&&/Prove/.test(F.ins().text)&&F.needs().some(x=>/Prove/.test(x)),'refusing it: points, and Control says prove it first');}
 // the panel number and name don't match
 {const P=shift([['iso','name']]),F=P.F,j=F.J();playTo(P,atIns(P,'open'));const wrong=+(F.ins().text.match(/breaker F(\d)/)[1]);ok(wrong!==j.i+1,'Control gives the wrong panel number for the name');
  F.answer('do');const chips=P.doc.querySelector('.fd-need').textContent;ok(chips.includes(j.wrongF+' '+j.nm)&&!chips.includes(j.F+' '+j.nm),'the checklist repeats what Control said, not the answer');
  F.sel(wrong);F.act('open');ok(F.G.minor===1&&/don't match/.test(ovText(P)),'opening the panel by number alone: a near miss that explains the mix-up');
  click(P.doc,'#ovCard [data-a="ovok"]');F.sel(wrong);F.act('close');F.answer('query');ok(!F.ins().un&&new RegExp(j.F+', '+j.nm).test(F.ins().text),'Say again? after Will do still gets the right panel');}
 // a half-heard instruction
 {const P=shift([['iso','mishear']]),F=P.F,j=F.J();playTo(P,atIns(P,'open'));ok(/crackle/.test(F.ins().text),'the instruction breaks up');F.answer('do');F.sel(j.i+1);F.act('open');ok(F.G.minor===1&&F.G.sites[j.p].panels[j.i+1].cb,'operating on a half-heard instruction: a near miss, and nothing operated');
  click(P.doc,'#ovCard [data-a="ovok"]');F.answer('query');ok(new RegExp(j.F+', '+j.nm).test(F.ins().text),'Say again? gets the whole instruction');}
 // the earth on the incomer
 {const P=shift([['iso','wrongearth']]),F=P.F,j=F.J();playTo(P,atIns(P,'earth'));ok(/incomer/.test(F.ins().text),'Control asks for the earth on the incomer');F.answer('do');F.sel(0);F.act('earth');ok(!F.G.sites[j.p].panels[0].earth,'the incomer\'s interlocked: it\'s live');
  F.act('open');ok(F.G.minor===1&&/whole substation/.test(ovText(P)),'opening the incomer to earth it: the whole substation off');}
 // a permit before the earth is on
 {const P=shift([['iso','permitlive']]),F=P.F,j=F.J();playTo(P,atIns(P,'permit'));F.answer('do');F.sel(j.i+1);F.permitBook();tickAll(P);F.issue(j.i+1);ok(F.G.crit===1,'signing a permit that says it\'s earthed when it isn\'t: dangerous');}
 // the wrong substation
 {const P=shift([['iso','wrongsite']]),F=P.F,j=F.J();ok(F.ins().site!==j.p,'sent to the wrong substation');F.answer('query');ok(F.ins().site===j.p,'"Say again" corrects it');}
 // closing before the permit's cancelled
 {const P=shift([['rest','closepermit']]),F=P.F,j=F.J();F.answer('do');F.drive(j.p);F.answer('do');F.sel(j.i+1);F.act('elock');F.act('earth');ok(F.G.crit===1,'taking the earth off while the permit is in force: dangerous');}
 // the jointers haven't finished
 {const P=shift([['rest','rushed']]),F=P.F,j=F.J();playTo(P,atIns(P,'cancel'));F.answer('do');F.sel(j.i+1);F.permitBook();ok(/not done yet/.test(ovText(P)),'the jointer won\'t sign it clear');F.rushForge();ok(F.G.crit===1,'signing it clear for them: dangerous');}
 {const P=shift([['rest','rushed']]),F=P.F,j=F.J();playTo(P,atIns(P,'cancel'));const t0=F.G.t;F.answer('refuse');ok(F.G.t>=t0+25&&!F.J().rushed&&F.G.calls===1,'refusing: Control waits for them, then they sign it clear');}
 {const P=shift([['rest','rushed']]),F=P.F,j=F.J();playTo(P,atIns(P,'cancel'));F.answer('do');F.sel(j.i+1);F.permitBook();F.rushWait();F.rushWait();F.rushWait();ok(!F.J().rushed,'or wait half an hour and they finish');}
 // two permits on one feeder
 {const P=shift([['rest','twojobs']]),F=P.F,j=F.J();playTo(P,atIns(P,'unearth'));ok(F.G.sites[j.p].panels[j.i+1].ptw2&&/two permits/i.test(P.doc.getElementById('scene').textContent+(()=>{F.sel(j.i+1);return P.doc.getElementById('scene').textContent;})()),'a second permit tag on the panel');
  F.answer('do');F.sel(j.i+1);F.act('elock');F.act('caution');F.act('earth');ok(F.G.crit===1,'taking the earth off with the other crew\'s permit in force: dangerous');}
 // closing onto an earthed cable at a ring main unit
 {const P=shift([['nop','earthedside']]),F=P.F,j=F.J();F.answer('do');F.drive(j.r);ok(/CAUTION/.test(P.doc.getElementById('scene').textContent),'the Caution notice is on the ring main unit');F.answer('do');F.act('rclose1');ok(F.G.crit===1,'closing onto it: dangerous');}
 // Control's diagram is out of date
 {const P=shift([['nop','diagram']]),F=P.F,j=F.J();F.answer('do');F.drive(j.r);const R=F.G.sites[j.r];ok(R.sw[1].closed&&!R.sw[0].closed,'the open point has already moved');F.answer('do');F.answer('report');ok(F.G.log.some(l=>/diagram, and you didn't say/.test(l.t))&&F.J().t1&&F.G.calls===0,'carrying on without telling Control: points off, job called off');}
 // a cable fault
 {const P=shift([['fault','reclose']]),F=P.F,j=F.J();playTo(P,atIns(P,'flags'));ok(/close it again/.test(F.ins().text),'Control: reset it and close it again');F.answer('do');F.sel(j.i+1);F.act('close');ok(F.G.crit===1,'closing onto the cable fault: dangerous');}
 {let P,j;for(let k=0;k<40;k++){P=shift([['fault',null]]);j=P.F.J();if(j.sec==='B')break;}const F=P.F;playTo(P,()=>F.ins().kind==='links');ok(F.G.sites[j.p].panels[j.i+1].trip,'the feeder is tripped');
  F.answer('do');F.drive(j.p);F.answer('do');F.sel(j.i+1);F.act('close');ok(F.G.crit===1,'closing the feeder before the links are out: onto the fault');}
 {const P=shift([['fault',null]]),F=P.F,j=F.J();playTo(P,()=>F.ins().kind==='patrol'&&F.G.radio==='work');F.drive('pa');F.drive('pb');ok(/scorch|digger|trench|fence|sheepish|blackened/i.test(P.doc.getElementById('nb').textContent),'the patrol finds the clue');
  F.answer('sec'+(j.sec==='A'?'B':'A'));ok(F.G.minor===1,'reporting the wrong stretch: a near miss');}
 // overhead line: one set of earths, and lightning
 {const P=shift([['ohl','oneearth']]),F=P.F;playTo(P,atIns(P,'ohearth'));ok(/one set/.test(F.ins().text),'Control: one set of earths will do');F.answer('do');F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));F.pvDone();F.act('pe0');F.answer('report');F.answer('do');F.permitBook();tickAll(P);F.issue();
  ok(F.G.crit===1,'a permit saying earths both sides when there\'s one: dangerous');}
 {const P=shift([['ohl','lightning']],'storm'),F=P.F;playTo(P,atIns(P,'ohearth'));F.answer('do');ok(/Lightning/.test(P.doc.getElementById('stWx').textContent),'lightning about');F.prove();ok(F.G.minor===1,'going up to the line in lightning: a near miss');}
 {const P=shift([['ohl',null]]),F=P.F;playTo(P,atIns(P,'ohearth'));F.answer('do');F.drive('pp');F.act('plock');F.act('pdanger');F.act('pclose');F.drive('wf');F.act('pe0');ok(F.G.crit===1,'earthing the line with the pole switch closed: dangerous');}
 {const P=shift([['ohl',null]]),F=P.F;playTo(P,()=>F.J().t1);F.drive('pp');F.act('pdanger');F.act('plock');F.act('pclose');ok(F.G.crit===1,'closing the pole switch onto the earths and the permit: dangerous');}
 // LV fuses: a generator back-feeding, the wrong way, a fuse back in under permit
 {const P=shift([['lv','lvgen']]),F=P.F,j=F.J();playTo(P,atIns(P,'lvprove'));F.answer('do');F.sel(j.w);F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));ok(F.G.pv.sawLive,'the way is still live with its fuses out');F.reportLive();
  ok(F.ins().kind==='knock'&&new RegExp('number '+j.house).test(F.ins().text),'Control: a customer\'s generator, knock at their door');}
 {const P=shift([['lv',null]]),F=P.F,j=F.J();playTo(P,atIns(P,'lvoff'));F.answer('do');F.sel((j.w+1)%4);F.act('fuse0');ok(F.G.minor===1,'fuses out of the wrong way: a near miss');}
 {const P=shift([['lv',null]]),F=P.F,j=F.J();playTo(P,()=>F.J().t1);F.sel(j.w);F.act('flock');F.act('fuse0');ok(F.G.crit===1,'a fuse back in while the permit\'s in force: dangerous');}
 // the mobile generator
 {const P=shift([['gen','parallel']]),F=P.F;playTo(P,atIns(P,'genon'));ok(/flicker/.test(F.ins().text),'Control: close the generator on first');F.answer('do');['cab','run','gcb'].forEach(a=>F.act(a));ok(F.G.crit===1,'generator onto the mains with no synchronising: dangerous');}
 {const P=shift([['gen',null]]),F=P.F;playTo(P,atIns(P,'genback'));F.answer('do');F.act('mains');ok(F.G.crit===1,'mains back on with the generator still on: dangerous');}
 // a permit handover with the wrong copy
 {const P=shift([['hand','handbad']]),F=P.F,j=F.J();playTo(P,atIns(P,'handover'));F.answer('do');F.sel(j.i+1);F.permitBook();ok(/Permit transfer/.test(ovText(P)),'the new crew\'s copy');ok(P.doc.querySelector('#ovCard svg.fd-board.still')&&P.doc.querySelector('#ovCard .ptw-tag')&&!P.doc.querySelector('#ovCard [data-pn]'),'with the switchboard beside it, to check against');F.handSign();ok(F.G.minor===1,'signing a copy that doesn\'t match: a near miss');}
 {const P=shift([['hand',null]]),F=P.F,j=F.J();playTo(P,atIns(P,'handover'));F.answer('do');F.sel(j.i+1);F.permitBook();const s0=F.G.score;F.handStop();ok(F.G.score===s0-30,'stopping a copy that matched costs points');}
 // refusing a safe instruction costs
 {const P=page();P.F.start('learn');const s0=P.F.G.score;P.F.answer('refuse');ok(P.F.G.score===s0-30&&/safe/.test(P.F.G.reply),'refusing a safe instruction costs points');}
 // three near misses and you're sent home
 {const P=page();P.F.start('learn');const F=P.F;F.answer('do');const j=F.J();F.drive(j.p);
  for(let k=0;k<3;k++){F.sel(0);F.act('open');click(P.doc,'#ovCard [data-a="ovok"]');if(F.G.ended)break;F.sel(0);F.act('close');}
  ok(F.G.ended&&F.G.minor===3&&/Stood down|End of shift/.test(ovText(P)),'three near misses and the shift is over');}
 // the review shows steps out of order
 {const P=page();P.F.start('learn');const F=P.F,j=F.J();F.answer('do');F.drive(j.p);F.answer('do');F.sel(j.i+1);F.act('open');F.act('danger');F.act('lock');F.answer('report');
  const r=F.align(j.book,j.acts);ok(r.some(x=>x.k==='miss')&&r.some(x=>x.k==='extra'),'the review spots the Danger notice going on before the lock');}

 // ---- the start page's cards ----
 {const P=page(),d=P.doc,n=()=>d.querySelectorAll('#gsCards .fd-card').length;
  ok(n()===4&&/Today's four jobs/.test(d.getElementById('gsCardsH').textContent),'today\'s shift: a card for each of its four jobs');
  const A=page();A.F.start('daily');ok([...d.querySelectorAll('#gsCards b')].map(b=>b.textContent).join()===A.F.G.jobs.map(j=>({iso:'Isolate and earth',rest:'Restore',nop:'Move an open point',fault:'Cable fault',ohl:'Overhead line',lv:'LV fuses',gen:'Mobile generator',hand:'Permit handover'})[j.type]).join(),'the cards match the shift');
  ok(!/Say again|wrong/i.test(d.getElementById('gsCards').textContent),'and give nothing away');
  click(d,'[data-gm="weekly"]');ok(n()===7,'this week: seven cards');
  click(d,'[data-gm="career"]');ok(n()===10&&d.querySelectorAll('#gsCards .fd-card.locked').length===9,'the career: ten shifts, nine locked');
  ok(/Start shift 1: First week/.test(d.getElementById('gsGoT').textContent),'the start button names the shift');
  click(d,'[data-gm="practice"]');ok(n()===9,'practice: a mixed shift and the eight kinds of job');
  click(d,'[data-gk="ohl"]');ok(/Practise: Overhead line/.test(d.getElementById('gsGoT').textContent),'choosing one');click(d,'#gsGo');
  ok(P.F.G.jobs.length===1&&P.F.G.jobs[0].type==='ohl','starts one overhead line job');const G=careful(P);ok(G.ended&&!G.minor&&!G.crit,'done by the book');
  click(d,'#ovCard [data-a="again"]');ok(P.F.G.jobs.length===1&&P.F.G.jobs[0].type==='ohl','"Another shift" gives another of the same');
  ok(!P.errs.length,'no errors '+P.errs.slice(0,1));}
 // ---- the career: pass a shift to move up ----
 {const P=page();let n0=P.F.careerGet().n,all=true,why='';
  for(let n=0;n<10;n++){P.F.start('career');ok(P.F.G.cn===n,'career shift '+(n+1)+': '+P.F.CAREER[n].name)||0;const G=careful(P);
    if(!(G.pass&&P.F.careerGet().n===n+1)||badReview(P.F).length){all=false;why=`shift ${n+1}: ${verdict(G)} ${badReview(P.F).join(';')}`;break;}}
  ok(n0===0&&all,'all ten career shifts passed by the careful crew '+why);
  ok(/senior authorised person/.test(ovText(P)),'and the career ends a senior authorised person');
  P.F.showStart();ok(/senior authorised person/i.test(P.doc.getElementById('gsCar').textContent),'the start page says so');
  P.F.setGm('career');ok(!P.doc.querySelectorAll('#gsCards .fd-card.locked').length,'every career card unlocked');click(P.doc,'[data-gc="2"]');click(P.doc,'#gsGo');ok(P.F.G.cn===2,'and any shift can be played again');}
 {const P=page();P.F.start('career');const F=P.F,j=F.J();F.answer('do');F.drive(j.p);F.answer('do');F.sel(0);F.act('open');click(P.doc,'#ovCard [data-a="ovok"]');careful(P);
  ok(!F.G.pass&&F.careerGet().n===0&&/Try again/.test(ovText(P)),'a slip: not passed, try the shift again');}

 // ---- the career on two devices, through the scoreboard (the Apps Script stand-in) ----
 await (async()=>{const {makeAppsScript}=require('./appscript-mock');const A=makeAppsScript();const wait=()=>new Promise(r=>setTimeout(r,30));
  const wire=P=>{P.w.__fdFetch=(u,o)=>Promise.resolve({json:()=>o?A.post(JSON.parse(o.body)):A.get(Object.fromEntries(new URL(u).searchParams))});};
  const D1=page();wire(D1);for(let n=0;n<2;n++){D1.F.start('career');careful(D1);}ok(D1.F.careerGet().n===2,'device 1 passes two career shifts');
  D1.F.showStart();click(D1.doc,'[data-gm="career"]');ok(/save your career online/.test(D1.doc.getElementById('gsSync').textContent),'the career tab offers to save it online');
  click(D1.doc,'#gsSync [data-a="career"]');ok(/Play on any device/.test(ovText(D1)),'the career ladder has the save box');
  D1.doc.getElementById('syName').value='Crew Chief';D1.doc.getElementById('syPin').value='4321';click(D1.doc,'#ovCard [data-a="sygo"]');await wait();
  ok(/Saved/.test(ovText(D1))&&D1.F.syncGet().name==='Crew Chief','saved online');
  const D2=page();wire(D2);D2.F.showStart();click(D2.doc,'[data-gm="career"]');click(D2.doc,'#gsSync [data-a="career"]');click(D2.doc,'#ovCard [data-sy="load"]');
  D2.doc.getElementById('syName').value='Crew Chief';D2.doc.getElementById('syPin').value='9999';click(D2.doc,'#ovCard [data-a="sygo"]');await wait();ok(/different PIN/.test(ovText(D2))&&D2.F.careerGet().n===0,'device 2: the wrong PIN loads nothing');
  D2.doc.getElementById('syPin').value='4321';click(D2.doc,'#ovCard [data-a="sygo"]');await wait();
  ok(D2.F.careerGet().n===2&&/shift 3 of 10/.test(ovText(D2)),'device 2 loads it: on shift 3');click(D2.doc,'#ovCard [data-a="ovclose"]');
  ok(D2.doc.querySelectorAll('#gsCards .fd-card.locked').length===7&&/Start shift 3/.test(D2.doc.getElementById('gsGoT').textContent),'its career cards move up');
  D2.F.start('career');careful(D2);await wait();ok(D2.F.careerGet().n===3,'device 2 passes shift 3, and it saves itself');
  await D1.F.syncQuiet();ok(D1.F.careerGet().n===3,'device 1 picks it up next time');
  ok(!D1.errs.length&&!D2.errs.length,'no errors '+D1.errs.concat(D2.errs).slice(0,1));})();

 // ---- the exhibition: one job, three minutes ----
 {const P=page('?expo');ok(P.doc.getElementById('start').classList.contains('expo')&&/Start the job/.test(P.doc.getElementById('gsGoT').textContent),'the exhibition start page');
  click(P.doc,'#gsGo');const F=P.F;ok(F.G.mode==='expo'&&F.G.jobs.length===1&&F.G.jobs[0].twist,'one job, with one of Control\'s mistakes');ok(/Time left/.test(P.doc.getElementById('stJobL').textContent),'a countdown');
  F.G.expoEnd=Date.now()-1;F.expoTick();ok(F.G.ended&&/Time's up/.test(ovText(P))&&P.doc.querySelector('#ovCard .fd-qr svg'),'time up: the score and a QR code for the full game');
  click(P.doc,'#ovCard [data-a="expoagain"]');ok(!P.doc.getElementById('start').hidden,'next player');}

 // ---- the scoreboard: today's and this week's, scores the server would accept ----
 await (async()=>{const P=page(),w=P.w,posts=[],asked=[];const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date());
  w.__fdFetch=(u,o)=>{if(o&&o.method==='POST'){posts.push(JSON.parse(o.body));return Promise.resolve({json:()=>({ok:true,version:35,score:1,best:1,rank:2,total:7})});}
    asked.push(u);return Promise.resolve({json:()=>({ok:true,version:35,scores:[{name:'Sparky Sue',score:900,stars:3},{name:'Volt <b>',score:700,stars:2}]})});};
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;};
  const check=(b,end,maxJobs)=>{const most=b.jobs*100+b.calls*80+40+(b.jobs===maxJobs&&!b.crit?Math.max(0,end-b.t)*2:0),starsOk=b.crit?b.stars===0:b.minor?b.stars===1:b.stars>=2;return b.score<=most&&starsOk&&b.jobs===maxJobs&&Number.isInteger(b.calls);};
  P.F.start('daily');careful(P);P.doc.getElementById('pName').value='Test Crew';click(P.doc,'#ovCard [data-a="submit"]');await new Promise(r=>setTimeout(r,20));
  let b=posts[0]||{};ok(b.game==='fd'&&b.mode==='fd-daily-'+day&&b.seed===hash('fd|'+day)&&check(b,960,4),'today\'s score is posted, and the server\'s checks would accept it: '+b.score);
  ok(/#2 of 7/.test(P.doc.getElementById('subMsg').textContent),'it shows your place');
  click(P.doc,'#ovCard [data-a="board"]');await new Promise(r=>setTimeout(r,20));ok(/Sparky Sue/.test(P.doc.getElementById('boardBody').textContent)&&!P.doc.querySelector('#boardBody b'),'the full board lists names safely');
  click(P.doc,'#ovCard [data-a="back2"]');ok(P.doc.querySelector('#ovCard [data-a="submit"]').disabled,'back to the shift summary, already submitted');
  P.F.start('weekly');careful(P);P.doc.getElementById('pName').value='Test Crew';click(P.doc,'#ovCard [data-a="submit"]');await new Promise(r=>setTimeout(r,20));
  b=posts[1]||{};const wk=P.F.G.week;ok(b.mode==='fd-week-'+wk&&b.seed===hash('fd|week|'+wk)&&check(b,1080,7),'this week\'s score too: '+b.score+' ('+b.mode+')');
  ok(new Date(wk+'T12:00:00Z').getUTCDay()===1,'the week starts on a Monday');
  click(P.doc,'#ovCard [data-a="home"]');await new Promise(r=>setTimeout(r,20));ok(P.doc.querySelectorAll('#gsBoard li').length===2&&asked.some(u=>/mode=fd-daily-/.test(u)),'the start page shows today\'s top scores');
  click(P.doc,'[data-gm="weekly"]');await new Promise(r=>setTimeout(r,20));ok(asked.some(u=>/mode=fd-week-/.test(u))&&/This week/.test(P.doc.getElementById('gsBoardT').textContent),'and this week\'s on the weekly tab');
  P.F.start('practice');careful(P);ok(!P.doc.getElementById('pName'),'practice shifts have no scoreboard');
  ok(!P.errs.length,'no script errors: '+P.errs.join(' | '));})();
 // the start page remembers today's best
 {const P=page();P.F.start('daily');careful(P);const s=P.F.G.score;click(P.doc,'#ovCard [data-a="home"]');ok(new RegExp("Today's best: "+s).test(P.doc.getElementById('gsBest').textContent),'today\'s best on the start page: '+s);}
 console.log(fails?`\n${fails} FAILED`:'\nall passed');process.exit(fails?1:0);})();
