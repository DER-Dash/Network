// Field Day: you're the crew. A safe, careful player gets every job done with no incidents and every good call made;
// each of Control's mistakes is caught by the right answer, and doing the unsafe thing is an incident.
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');
const HTML=fs.readFileSync(path.join(__dirname,'..','..','build','field-day.html'),'utf8');
let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};
function page(){const errs=[];const d=new JSDOM(HTML,{url:'https://www.wattsupelectricity.co.uk/field-day/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){w.matchMedia=()=>({matches:false});w.confirm=()=>true;w.onerror=(m,s,l,c,e)=>errs.push(e&&e.stack||m);}});
  return{w:d.window,doc:d.window.document,F:d.window.__fd,errs};}
const click=(doc,sel)=>{const e=doc.querySelector(sel);if(!e)throw new Error('no '+sel);e.dispatchEvent(new doc.defaultView.MouseEvent('click',{bubbles:true}));};
// the careful crew: answers Control correctly and does each job by the book
function careful(P,opts={}){const {F,doc}=P;let guard=0;
  while(!F.G.ended&&guard++<400){const ov=doc.getElementById('ov');
    if(!ov.hidden){const b=doc.querySelector('#ovCard [data-a="next"],#ovCard [data-a="end"],#ovCard [data-a="ovok"]');if(b){click(doc,'#ovCard [data-a="'+b.dataset.a+'"]');continue;}}
    const G=F.G,j=F.J(),ins=F.ins();if(!ins)break;
    if(G.radio==='ask'){const un=ins.un;F.answer(un?(un.t==='query'?'query':'refuse'):'do');continue;}
    const where=ins.kind==='go'?ins.site:ins.at||(j.type==='nop'?j.r:j.p);if(G.at!==where){F.drive(where);continue;}
    const pi=j.i+1;
    switch(ins.kind){
      case 'go':break;
      case 'open':F.sel(pi);['open','lock','danger'].forEach(a=>F.act(a));break;
      case 'earth':{F.sel(pi);F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));if(F.G.pv&&F.G.pv.sawLive){F.reportLive();continue;}F.pvDone();['earth','elock','caution'].forEach(a=>F.act(a));break;}
      case 'permit':F.sel(pi);F.permitBook();doc.querySelectorAll('[data-pt]').forEach(e=>{e.checked=true;});F.issue(pi);break;
      case 'cancel':F.permitBook();F.cancelPermit();break;
      case 'unearth':F.sel(pi);['elock','caution','earth'].forEach(a=>F.act(a));break;
      case 'close':F.sel(pi);['lock','danger','close'].forEach(a=>F.act(a));break;
      case 'rmuclose':if(j.earthed){F.answer('refuse');continue;}F.act('rclose1');break;
      case 'rmuopen':F.act('ropen0');break;
      case 'rmuopenbf':F.act('ropen'+j.bfS);break;}
    F.answer('report');}
  return F.G;}
(async()=>{
 // ---- the first job, step by step ----
 {const P=page();ok(!P.doc.getElementById('start').hidden&&/Field Day/.test(P.doc.body.textContent),'start page');
  click(P.doc,'#gsLearn');const G=P.F.G;ok(G.mode==='learn'&&G.jobs.length===1&&!G.jobs[0].twist,'first job: one isolation, nothing tricky');
  ok(/Will do/.test(P.doc.querySelector('.fd-hint').textContent),'a hint at the first answer');
  careful(P);ok(G.ended&&G.score>0&&!G.minor&&!G.crit,'done safely by the book: '+G.score+' points');
  ok(G.log.some(l=>/Proved F2 dead/.test(l.t))&&G.log.some(l=>/Issued PTW/.test(l.t)),'proved dead and a permit issued');
  ok(!P.errs.length,'no errors '+P.errs.slice(0,1));}

 // ---- today's shift: the same four jobs for everyone today, two or three of Control's mistakes ----
 {const A=page(),B=page();A.F.start('daily');B.F.start('daily');const ja=A.F.G.jobs.map(j=>j.type+j.p+j.i+j.twist).join(),jb=B.F.G.jobs.map(j=>j.type+j.p+j.i+j.twist).join();
  ok(ja===jb&&A.F.G.jobs.length===4,'today\'s shift is the same on every device: '+ja);
  ok(A.F.G.callsMax>=2,'with '+A.F.G.callsMax+' of Control\'s mistakes to catch');}

 // ---- a careful crew on 40 random shifts: every job, no incidents, every mistake caught, home by 17:00 ----
 {let all=true,why='',tw={};for(let n=0;n<40;n++){const P=page();P.F.start('practice');P.F.G.jobs.forEach(j=>{tw[j.twist||'none']=(tw[j.twist||'none']||0)+1;});const G=careful(P);
    const done=G.jobs.filter(j=>j.t1).length;if(!(G.ended&&done===4&&!G.minor&&!G.crit&&Math.floor(G.calls)===G.callsMax&&G.stars===3&&G.t<17*60)||P.errs.length){all=false;why=`seed ${G.seed}: done ${done}, minor ${G.minor}, crit ${G.crit}, calls ${G.calls}/${G.callsMax}, ${G.t} ${P.errs[0]||''} ${G.log.slice(0,3).map(l=>l.t).join(' | ')}`;break;}}
  ok(all,'40 practice shifts played safely: all jobs, three stars '+why);ok(Object.keys(tw).length>=8,'every kind of mistake turns up: '+JSON.stringify(tw));}

 // ---- doing the unsafe thing ----
 const shiftWith=twist=>{for(let n=0;n<300;n++){const P=page();P.F.start('practice');const k=P.F.G.jobs.findIndex(j=>j.twist===twist);if(k<0)continue;
    // play safely up to that job
    while(P.F.G.ji<k){careful1(P);}return P;}};
 function careful1(P){const ji=P.F.G.ji;let g=0;while(P.F.G.ji===ji&&g++<200&&!P.F.G.ended){const doc=P.doc;if(!doc.getElementById('ov').hidden){const b=doc.querySelector('#ovCard [data-a="next"]');if(b){click(doc,'#ovCard [data-a="next"]');return;}}
    const F=P.F,j=F.J(),ins=F.ins();if(F.G.radio==='ask'){F.answer(ins.un?(ins.un.t==='query'?'query':'refuse'):'do');continue;}
    const where=ins.kind==='go'?ins.site:ins.at||(j.type==='nop'?j.r:j.p);if(F.G.at!==where){F.drive(where);continue;}const pi=j.i+1;
    ({open:()=>{F.sel(pi);['open','lock','danger'].forEach(a=>F.act(a));},earth:()=>{F.sel(pi);F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));if(F.G.pv.sawLive){F.reportLive();return;}F.pvDone();['earth','elock','caution'].forEach(a=>F.act(a));},
      permit:()=>{F.sel(pi);F.permitBook();doc.querySelectorAll('[data-pt]').forEach(e=>{e.checked=true;});F.issue(pi);},cancel:()=>{F.permitBook();F.cancelPermit();},unearth:()=>{F.sel(pi);['elock','caution','earth'].forEach(a=>F.act(a));},
      close:()=>{F.sel(pi);['lock','danger','close'].forEach(a=>F.act(a));},rmuclose:()=>{if(j.earthed){F.answer('refuse');}else F.act('rclose1');},rmuopen:()=>F.act('ropen0'),rmuopenbf:()=>F.act('ropen'+j.bfS),go:()=>{}})[ins.kind]();
    if(F.ins()===ins&&F.G.radio==='work')F.answer('report');}}
 const goTo=(P,kind)=>{const F=P.F;let g=0;while(F.ins()&&F.ins().kind!==kind&&g++<50){const ins=F.ins(),j=F.J();if(F.G.radio==='ask'){F.answer(ins.un?(ins.un.t==='query'?'query':'refuse'):'do');continue;}
    const where=ins.kind==='go'?ins.site:ins.at||(j.type==='nop'?j.r:j.p);if(F.G.at!==where){F.drive(where);continue;}const pi=j.i+1;
    if(ins.kind==='open'){F.sel(pi);['open','lock','danger'].forEach(a=>F.act(a));}F.answer('report');}};
 // back-fed from the far end: earth it without proving dead
 {const P=shiftWith('backfeed'),F=P.F,j=F.J();goTo(P,'earth');F.answer('do');F.sel(j.i+1);F.act('earth');ok(F.G.crit===1&&F.G.over,'earthing a back-fed cable without proving it dead: dangerous, stood down');}
 {const P=shiftWith('backfeed'),F=P.F,j=F.J();goTo(P,'earth');F.answer('do');F.sel(j.i+1);F.prove();['P','L1','L2','L3','P'].forEach(k=>F.pvTap(k));
  ok(F.G.pv.sawLive&&/LIVE/.test(P.doc.getElementById('ovCard').textContent),'proving dead finds it live');F.reportLive();
  ok(F.ins().kind==='go'&&F.ins().site===j.bfR&&F.G.calls>=1,'tell Control: they send you to open the ring main unit at the far end');}
 // "no need to prove it dead"
 {const P=shiftWith('noprove'),F=P.F,j=F.J();goTo(P,'earth');ok(/no need to prove/.test(F.ins().text),'Control: no need to prove it dead');F.answer('do');F.sel(j.i+1);F.act('earth');
  ok(F.G.minor===1&&!F.G.crit,'earthing without proving dead (it happened to be dead): a near miss');}
 {const P=shiftWith('noprove'),F=P.F;goTo(P,'earth');const s0=F.G.score;F.answer('refuse');ok(F.G.score===s0+60&&/Prove/.test(F.ins().text)&&F.needs().some(x=>/Prove/.test(x)),'refusing it: points, and Control says prove it first');}
 // the panel number and name don't match
 {const P=shiftWith('name'),F=P.F,j=F.J();goTo(P,'open');const wrong=+(F.ins().text.match(/breaker F(\d)/)[1]);ok(wrong!==j.i+1,'Control gives the wrong panel number for the name');
  F.answer('do');F.sel(wrong);F.act('open');ok(F.G.minor===1,'opening the panel by number alone: wrong circuit, customers off');}
 {const P=shiftWith('name'),F=P.F,j=F.J();goTo(P,'open');F.answer('query');ok(new RegExp('F'+(j.i+1)+', '+j.nm).test(F.ins().text),'saying "say again" gets the right panel');}
 {const P=shiftWith('name'),F=P.F,j=F.J();goTo(P,'open');F.answer('do');
  const chips=P.doc.querySelector('.fd-need').textContent;ok(chips.includes(j.wrongF+' '+j.nm)&&!chips.includes(j.F+' '+j.nm),'the checklist repeats what Control said, not the answer');
  ok(P.doc.querySelector('[data-r="query"]'),'Say again? is still there after Will do');
  const wi=+j.wrongF.slice(1);F.sel(wi);F.act('open');ok(/don't match/.test(P.doc.getElementById('ovCard').textContent),'the near miss explains the mix-up');
  click(P.doc,'#ovCard [data-a="ovok"]');F.sel(wi);F.act('close');F.answer('query');ok(!F.ins().un&&new RegExp(j.F+', '+j.nm).test(F.ins().text),'Say again? after Will do still gets the right panel');}
 // a permit before the earth is on
 {const P=shiftWith('permitlive'),F=P.F,j=F.J();goTo(P,'permit');F.answer('do');F.sel(j.i+1);F.permitBook();P.doc.querySelectorAll('[data-pt]').forEach(e=>{e.checked=true;});F.issue(j.i+1);
  ok(F.G.crit===1,'signing a permit that says it\'s earthed when it isn\'t: dangerous');}
 // the wrong substation
 {const P=shiftWith('wrongsite'),F=P.F,j=F.J();ok(F.ins().site!==j.p,'sent to the wrong substation');F.answer('query');ok(F.ins().site===j.p,'"Say again" corrects it');}
 // closing before the permit's cancelled
 {const P=shiftWith('closepermit'),F=P.F,j=F.J();F.answer('do');F.drive(j.p);F.answer('do');F.sel(j.i+1);F.act('elock');F.act('earth');ok(F.G.crit===1,'taking the earth off while the permit is in force: dangerous');}
 // closing onto an earthed cable at a ring main unit
 {const P=shiftWith('earthedside'),F=P.F,j=F.J();F.answer('do');F.drive(j.r);ok(/CAUTION/.test(P.doc.getElementById('scene').textContent),'the Caution notice is on the ring main unit');F.answer('do');F.act('rclose1');ok(F.G.crit===1,'closing onto it: dangerous');}
 {const P=shiftWith('earthedside'),F=P.F,j=F.J();F.answer('do');F.drive(j.r);F.answer('do');const s0=F.G.score;F.answer('refuse');ok(F.G.score===s0+60,'refusing once you\'ve seen the notice: the right call');}
 // refusing a safe instruction costs
 {const P=page();P.F.start('learn');const s0=P.F.G.score;P.F.answer('refuse');ok(P.F.G.score===s0-30&&/safe/.test(P.F.G.reply),'refusing a safe instruction costs points');}
 // the wrong panel, the incomer
 {const P=page();P.F.start('learn');const F=P.F;F.answer('do');F.drive('hw');F.answer('do');F.sel(0);F.act('open');ok(F.G.minor===1&&/whole substation/.test(P.doc.getElementById('ovCard').textContent),'opening the transformer incomer by mistake');}
 // three near misses and you're sent home
 {const P=page();P.F.start('practice');const F=P.F;F.answer('do');const j=F.J();F.drive(j.p);
  for(let k=0;k<3;k++){F.sel(0);F.act('open');click(P.doc,'#ovCard [data-a="ovok"]');if(F.G.ended)break;F.sel(0);F.act('close');}
  ok(F.G.ended&&F.G.minor===3&&/Stood down|End of shift/.test(P.doc.getElementById('ovCard').textContent),'three near misses and the shift is over');}
 // the start page remembers today's best
 {const P=page();P.F.start('daily');careful(P);const s=P.F.G.score;click(P.doc,'#ovCard [data-a="home"]');ok(new RegExp("Today's best: "+s).test(P.doc.getElementById('gsBest').textContent),'today\'s best on the start page: '+s);}
 // today's scoreboard: the start page lists the top five, the end of today's shift posts a score the server would accept
 await (async()=>{const P=page(),w=P.w,posts=[];const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date());
  w.__fdFetch=(u,o)=>{if(o&&o.method==='POST'){posts.push(JSON.parse(o.body));return Promise.resolve({json:()=>({ok:true,version:34,score:1,best:1,rank:2,total:7})});}
    ok(u.includes('game=fd&mode=fd-daily-'+day),'the board asks for today\'s shift');return Promise.resolve({json:()=>({ok:true,version:34,scores:[{name:'Sparky Sue',score:900,stars:3},{name:'Volt <b>',score:700,stars:2}]})});};
  P.F.start('daily');careful(P);ok(P.doc.getElementById('pName'),'the end of today\'s shift offers the scoreboard');
  P.doc.getElementById('pName').value='Test Crew';click(P.doc,'#ovCard [data-a="submit"]');await new Promise(r=>setTimeout(r,20));
  const b=posts[0]||{};ok(b.game==='fd'&&b.mode==='fd-daily-'+day&&b.name==='Test Crew','the score is posted for today');
  const seed=(s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;})('fd|'+day);
  const most=b.jobs*100+b.calls*80+40+(b.jobs===4&&!b.crit?Math.max(0,960-b.t)*2:0),starsOk=b.crit?b.stars===0:b.minor?b.stars===1:b.stars>=2;
  ok(b.seed===seed&&b.score<=most&&starsOk&&b.jobs===4&&Number.isInteger(b.calls),'the server\'s checks would accept it: '+b.score+' of at most '+most);
  ok(/#2 of 7/.test(P.doc.getElementById('subMsg').textContent),'it shows your place');
  click(P.doc,'#ovCard [data-a="board"]');await new Promise(r=>setTimeout(r,20));ok(/Sparky Sue/.test(P.doc.getElementById('boardBody').textContent)&&!P.doc.querySelector('#boardBody b'),'the full board lists names safely');
  click(P.doc,'#ovCard [data-a="boardclose"]');ok(P.doc.querySelector('#ovCard [data-a="submit"]').disabled,'back to the shift summary, already submitted');
  click(P.doc,'#ovCard [data-a="home"]');await new Promise(r=>setTimeout(r,20));ok(P.doc.querySelectorAll('#gsBoard li').length===2&&/Sparky Sue/.test(P.doc.getElementById('gsBoard').textContent),'the start page shows today\'s top scores');
  // practice shifts don't go on the board
  P.F.start('practice');careful(P);ok(!P.doc.getElementById('pName'),'practice shifts have no scoreboard');
  ok(!P.errs.length,'no script errors: '+P.errs.join(' | '));})();
 console.log(fails?`\n${fails} FAILED`:'\nall passed');process.exit(fails?1:0);})();
