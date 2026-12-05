// Dual Circuit: two-player Losing Control. Two pages (control engineer and fault-setter) paired through the relay,
// cards that land as the normal game's faults, budget, cooldowns and the two-outage limit, the fault-setter's view of
// the hidden truth, pausing when a player drops out, Trainer mode, the debrief, and the Apps Script copy of the relay.
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');const {makeAppsScript}=require('./appscript-mock');
const CR=fs.readFileSync(path.join(__dirname,'..','..','build','control-room.html'),'utf8');
let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};const wait=ms=>new Promise(r=>setTimeout(r,ms));
// one shared relay for both pages, on a clock the test moves
let clock=1.8e12;const store={},C={get:k=>k in store?store[k]:null,put:(k,v)=>{store[k]=String(v);}};let posts=0;
function page(q,name){const errs=[];const d=new JSDOM(CR,{url:'https://www.wattsupelectricity.co.uk/control-room/'+q,runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.matchMedia=()=>({matches:false,addEventListener(){}});w.Element.prototype.scrollIntoView=function(){};w.onerror=(m,s,l,c,e)=>{errs.push(e&&e.stack||m);};
  w.addEventListener('error',e=>errs.push(e.error&&e.error.stack||e.message));if(name)w.localStorage.setItem('fc-name',name);w.localStorage.setItem('fc-consent','no');}});
  return {w:d.window,doc:d.window.document,errs,G:()=>d.window.__fc,D:()=>d.window.__dc};}
const board=[];
function net(P){const D=P.D(),j=x=>JSON.parse(JSON.stringify(x));return{every:1e9,
  post:d=>{posts++;return Promise.resolve(j(D.core(C,j(d),clock)));},info:r=>Promise.resolve(j(D.info(C,r,clock))),
  score:d=>{board.push(d);return Promise.resolve({ok:true,scores:board.map(b=>({name:b.name,score:b.score,key:b.key,budget:b.budget}))});},board:()=>Promise.resolve({ok:true,scores:[]})};}
async function sync(A,B,n){for(let i=0;i<(n||2);i++){A.D().tick();await wait(2);B.D().tick();await wait(2);}}
async function pair(pick){
  const A=page('?dc','Steve');await wait(40);A.D().DC.net=net(A);
  Object.entries(pick||{}).forEach(([k,v])=>A.doc.querySelector(`[data-dc="${k}:${v}"]`).click());
  A.doc.querySelector('[data-dc="create"]').click();await wait(5);const room=A.D().DC.room;
  const B=page('?dc','Sam');await wait(40);B.D().DC.net=net(B);B.doc.getElementById('dcCode').value=room.toLowerCase();B.doc.querySelector('[data-dc="join"]').click();await wait(10);
  await sync(A,B);return{A,B,room};}
const card=async(A,B,x)=>{const id='t'+Math.random().toString(36).slice(2,8);B.D().send('card',{id,...x});await sync(A,B,2);A.G().run(1);await sync(A,B,1);return B.D().DC.res[id];};
(async()=>{
 // ----- the relay: same answers from the page's copy and the Apps Script copy -----
 {const AS=makeAppsScript(),W=page('?dc','X');await wait(30);const D=W.D(),st={},LC={get:k=>k in st?st[k]:null,put:(k,v)=>{st[k]=String(v);}};
  const seq=[{room:'ABCD',role:'ce',id:'aaaaaa1',name:'Steve',ack:0,msgs:[{n:5,t:'hello'}],cfg:{key:'snow',seed:42,mode:'trainer',budget:16,first:'ce'},snap:'{"t":1}'},
    {room:'ABCD',role:'fs',id:'bbbbbb2',name:'Sam <b>',ack:0,msgs:[{n:7,t:'ready',on:true},{n:6,t:'old'}]},
    {room:'ABCD',role:'fs',id:'cccccc3',name:'Interloper',ack:0},
    {room:'ABCD',role:'ce',id:'aaaaaa1',name:'Steve',ack:7,msgs:[{n:5,t:'dup'},{n:9,t:'start'}]},
    {room:'ABCD',role:'fs',id:'bbbbbb2',name:'Sam',ack:5},{room:'abcd',role:'ce',id:'aaaaaa1'},{room:'ABCD',role:'xx',id:'aaaaaa1'}];
  const norm=o=>JSON.stringify(o,(k,v)=>k==='now'||k==='seen'?0:v);
  let same=true;seq.forEach((d,i)=>{const a=norm(D.core(LC,d,1000+i)),b=norm(AS.post({game:'dc',type:'relay',...d}));if(a!==b){same=false;console.log(' page',a,'\n script',b);}});
  ok(same,'the page and Apps Script relays give the same answers');
  const r=D.core(LC,{room:'ABCD',role:'fs',id:'bbbbbb2',name:'Sam',ack:0},2000);
  ok(r.other.msgs.map(m=>m.t).join()==='hello,start'&&r.snap==='{"t":1}'&&r.cfg.mode==='trainer'&&r.cfg.budget===16,'the fault-setter gets the messages once each, the snapshot and the settings');
  ok(D.core(LC,{room:'ABCD',role:'fs',id:'cccccc3',name:'X'},2001+14000).error==='taken'&&D.core(LC,{room:'ABCD',role:'fs',id:'cccccc3',name:'X'},2001+16000).ok,'a role is held for 15 s after its player was last seen, then free to rejoin');
  const g=AS.get({game:'dc',room:'ABCD'});ok(g.ok&&g.cfg.key==='snow'&&g.ce.name==='Steve'&&g.fs.name==='Sam','room look-up (GET ?game=dc&room=)');
  const s1=AS.post({game:'dc',type:'score',site:'www.wattsupelectricity.co.uk',name:'Gremlin',score:812,key:'storm',budget:12,cml:70000,tx:1,id:'abcd1x7k2m9'});
  AS.post({game:'dc',type:'score',site:'www.wattsupelectricity.co.uk',name:'Gremlin',score:812,key:'storm',budget:12,cml:70000,tx:1,id:'abcd1x7k2m9'});
  const s2=AS.post({game:'dc',type:'score',site:'www.wattsupelectricity.co.uk',name:'Zap',score:1200,key:'jan',budget:8,id:'efgh1x7k2m9'});
  ok(s1.ok&&s2.ok&&s2.scores.length===2&&s2.scores[0].name==='Zap'&&AS.sheets['Dual Circuit scores'].rows.length===3,'fault-setter scoreboard: saved once each, best first');
  ok(!AS.post({game:'dc',type:'score',site:'evil.example',name:'Zap',score:1,key:'jan',budget:8,id:'zzzz1x7k2m9'}).ok&&!AS.post({game:'dc',type:'score',site:'www.wattsupelectricity.co.uk',name:'Zap',score:9e9,key:'jan',budget:8,id:'zzzz1x7k2m8'}).ok,'scores from other sites, or impossible ones, are refused');
  ok(AS.get({game:'dc',board:'1'}).scores.length===2,'scoreboard (GET ?game=dc&board=1)');}

 // ----- pairing and starting -----
 const {A,B,room}=await pair({budget:12});
 ok(/^[A-Z]{4}$/.test(room)&&A.doc.querySelector('.dc-code').textContent===room,'a room code: '+room);
 ok(A.D().DC.role==='ce'&&B.D().DC.role==='fs','the other player takes the other role');
 ok(A.D().DC.them&&B.D().DC.them&&A.D().DC.otherName==='Sam'&&B.D().DC.otherName==='Steve','each sees the other arrive, by name');
 ok(/Waiting to join|Getting ready/.test(A.doc.getElementById('dcWho').textContent)&&!/Waiting to join/.test(A.doc.getElementById('dcWho').textContent),'waiting room shows both players');
 A.doc.getElementById('dcReadyBtn').click();await sync(A,B);ok(!A.G().S.running,'one player ready: the shift waits');
 B.doc.getElementById('dcReadyBtn').click();await sync(A,B,3);
 const SA=()=>A.G().S,SB=()=>B.G().S;
 ok(SA().running&&A.D().DC.started&&B.D().DC.started&&B.doc.getElementById('overlay').hidden,'both ready: the shift starts on both screens');
 ok(SA().key==='storm'&&SA().mode==='duel'&&SA().sched.length===0&&!SA().falseAl,'Storm day, with no random faults: everything comes from the fault-setter');
 SA().paused=true;// the test steps the shift itself
 ok(A.doc.documentElement.classList.contains('dc-ce')&&B.doc.documentElement.classList.contains('dc-fs'),'each screen knows its role');
 ok(!!B.doc.getElementById('pDuel')&&B.doc.querySelectorAll('#pDuel .dc-card').length===8,'the fault-setter has a hand of eight cards');
 ok(/Playing against Sam/.test(A.doc.getElementById('dcBar').textContent),'the control engineer sees who they are playing');
 ok(A.D().snap().length<20000,'snapshots are small: '+A.D().snap().length+' bytes');
 A.G().run(25);await sync(A,B);ok(SB().t===SA().t,'the fault-setter\'s clock follows the shift');

 // the fault-setter's diagram never operates anything
 {const before=JSON.stringify(SA().lf);const h=B.doc.querySelector('#mimic .hit[data-sel="lf:js1"]');h.dispatchEvent(new B.w.MouseEvent('click',{bubbles:true}));await sync(A,B);
  ok(JSON.stringify(SA().lf)===before&&B.doc.getElementById('qp').hidden!==false,'tapping the fault-setter\'s diagram switches nothing');
  B.doc.querySelector('[data-dc="card:sw"]').click();h.dispatchEvent(new B.w.MouseEvent('click',{bubbles:true}));
  ok(B.D().DC.tgt==='lf:js1'&&h.classList.contains('dc-tgt'),'with a card picked, a tap on the diagram picks the target');
  B.doc.querySelector('[data-dc="cancel"]').click();ok(!B.D().DC.card,'cancel');}
 // ----- cards -----
 let r=await card(A,B,{c:'fd',k:'lv:hw2',sec:1,tr:false});
 const F=SA().lff.hw[2];ok(r&&r.ok&&F&&F.sec===1&&SA().dc.spent===2,'feeder fault card: a permanent fault in the second half of the Hertz House Park feeder');
 await sync(A,B);
 ok(!F.found&&SB().lff.hw[2].found&&B.D().DC.hid.hw2,'the control engineer doesn\'t know which half; the fault-setter does');
 ok(!B.doc.getElementById('lfx1_hw2').hasAttribute('hidden'),'the fault-setter\'s diagram marks the faulted half');
 ok(/second half/.test(SA().dc.played[0].truth)&&A.D().DC.tl.some(e=>e.k==='card'),'the card goes on the timeline with the truth');
 r=await card(A,B,{c:'fd',k:'lv:ml2',sec:0,tr:false});ok(r&&!r.ok&&/Ready again/.test(r.why),'cooldown: '+(r&&r.why));
 r=await card(A,B,{c:'tx',k:'tx:1'});ok(r&&r.ok&&SA().tx[1].out&&SA().tx[1].out.kind==='fault'&&SA().dc.spent===5,'transformer trip card: T2 trips');
 r=await card(A,B,{c:'ic',k:'ic:mr'});ok(r&&!r.ok&&/Two outages/.test(r.why),'no more than two outages at once: '+(r&&r.why));
 r=await card(A,B,{c:'rtu',k:'rtu:js'});A.G().run(1);ok(r&&r.ok&&SA().comms.js&&SA().dc.spent===7,'RTU offline card: no comms to Joule Street');
 await sync(A,B);ok(!B.doc.getElementById('cmx_js').hasAttribute('hidden'),'NO COMMS drawn on both diagrams');
 r=await card(A,B,{c:'sw',k:'lf:rv0'});ok(r&&r.ok&&SA().dc.fail['lf:rv0'],'switch fails card: set on the Ohm Street breaker');
 A.G().op('lf:rv0','open');A.G().run(3);ok(SA().lf.rv[0]&&SA().log.some(l=>/failed to open/.test(l.text))&&!SA().dc.fail['lf:rv0'],'the next operation on it fails, then it works again');
 A.G().op('lf:rv0','open');A.G().run(3);ok(!SA().lf.rv[0],'second try opens it');
 r=await card(A,B,{c:'crew'});ok(r&&r.ok&&SA().dc.delay===1,'crew delayed card');
 r=await card(A,B,{c:'gen',k:'as:wind'});
 const wind=A.G().comps(SA().t+5,false).wind;ok(r&&r.ok&&wind<.01&&SA().log.some(l=>/Spinney Windy Things has tripped/.test(l.text)),'generator card: the wind farm trips off (output '+wind.toFixed(1)+' MW)');
 r=await card(A,B,{c:'cold'});ok(r&&r.ok&&SA().dc.spent===12&&SA().dc.cold,'cold snap card');
 r=await card(A,B,{c:'sw',k:'lf:js0'});ok(r&&!r.ok&&/budget/.test(r.why),'budget spent: '+(r&&r.why));
 ok(B.doc.querySelector('.dc-pips').getAttribute('aria-label')==='Budget: 0 of 12 left'&&B.doc.querySelectorAll('.dc-card.no').length===8,'the fault-setter sees the budget is gone');
 ok(B.errs.length===0&&A.errs.length===0,'no errors on either page '+A.errs.concat(B.errs).slice(0,2).join(' | '));

 // ----- a player drops out: the shift pauses, and carries on when they're back -----
 SA().paused=false;clock+=11000;A.D().tick();await wait(3);
 ok(SA().paused&&A.D().DC.away&&/dropped out/.test(A.doc.getElementById('dcBar').textContent),'the fault-setter drops out: the shift pauses');
 await sync(A,B,2);ok(!SA().paused&&!A.D().DC.away,'they\'re back: the shift carries on');
 SA().paused=true;

 // ----- the end: one debrief for both -----
 const cmlBefore=SA().cust.cml;SA().t=1199;A.G().run(2);await sync(A,B,3);
 const D=A.D().DC.deb;
 ok(SA().ended&&D&&B.D().DC.deb&&B.D().DC.deb.room===room,'the shift ends: both screens get the debrief');
 ok(D.cards.length===7&&D.fsScore&&D.fsScore.parts.cml===Math.round(SA().cust.cml/100)&&D.fsScore.total>0,'fault-setter scores customer minutes lost: '+D.fsScore.total);
 ok(/Dual Circuit/.test(A.doc.getElementById('sheet').textContent)&&A.doc.querySelectorAll('.dc-tl li').length>5,'the debrief replaces the end-of-shift report, with a timeline');
 ok(B.doc.querySelector('.dc-tl li.k-card')&&/Hertz House Park/.test(B.doc.querySelector('.dc-tab').textContent),'the cards are in it, with the truth');
 B.doc.querySelector('[data-dc="filter:card"]').click();ok([...B.doc.querySelectorAll('.dc-tl li')].every(l=>l.classList.contains('k-card')),'filter the timeline to the cards');
 B.doc.querySelector('[data-dc="submit"]').click();await wait(5);ok(board.length===1&&board[0].name==='Sam'&&B.doc.querySelector('.dc-bd'),'the fault-setter puts their score on the board');
 ok(A.D().fsScore().total===D.fsScore.total,'score is the same on both');
 // another shift, same room
 A.doc.querySelector('[data-dc="again"]').click();await sync(A,B,2);
 ok(!A.D().DC.started&&A.G().S.t<500&&A.G().S.dc.spent===0&&/Room code/.test(B.doc.getElementById('sheet').textContent),'play another shift: back to the waiting room on both screens');

 // ----- Trainer mode: pause, notes -----
 {const {A,B}=await pair({mode:'trainer',key:'snow',budget:16});A.doc.getElementById('dcReadyBtn').click();B.doc.getElementById('dcReadyBtn').click();await sync(A,B,3);
  const S=A.G().S;ok(S.running&&S.key==='snow'&&S.dc.budget===16&&B.doc.querySelector('.dc-trainer')&&!B.doc.querySelector('.dc-trainer').hidden,'Trainer mode: Snow day, budget 16, trainer controls');
  ok(/Trainer: Sam/.test(A.doc.getElementById('dcBar').textContent),'the control engineer sees who is training them');
  B.doc.querySelector('[data-dc="pause"]').click();await sync(A,B,2);ok(S.paused&&A.D().DC.tPaused&&/paused the shift/.test(A.doc.getElementById('dcBar').textContent),'the trainer pauses the shift');
  ok(/Resume/.test(B.doc.querySelector('[data-dc="pause"]').textContent),'and can resume it');
  B.doc.getElementById('dcNote').value='Check the next-loss panel here';B.doc.querySelector('.dc-note').dispatchEvent(new B.w.Event('submit',{cancelable:true}));await sync(A,B,2);
  ok(A.D().DC.tl.some(e=>e.k==='note'&&/next-loss/.test(e.t))&&/next-loss/.test(A.doc.getElementById('dcBar').textContent),'a note goes on the timeline, and the control engineer sees it');
  B.doc.querySelector('[data-dc="pause"]').click();await sync(A,B,2);ok(!S.paused,'resumed');
  S.paused=true;const r=await card(A,B,{c:'fd',k:'fd:hw',tr:true});ok(r&&r.ok&&S.recloses===1&&S.fd.hw.brk,'transient 33 kV fault: an auto-reclose, nothing locked out');
  const r2=await card(A,B,{c:'cold'});ok(r2&&r2.ok&&A.G().comps(S.t+20,false).demand>A.G().comps(S.t+20,false).demand/1.13,'cold snap');
  {const c0=S.dc.cold;S.dc.cold=null;const d0=A.G().comps(S.t+20,false).demand;S.dc.cold=c0;ok(A.G().comps(S.t+20,false).demand/d0>1.11,'cold snap: demand about 12% up');}
  S.t=1199;A.G().run(2);await sync(A,B,3);ok(A.D().DC.deb&&!A.D().DC.deb.fsScore&&/Trainer/.test(B.doc.getElementById('sheet').textContent)&&!B.doc.querySelector('[data-dc="submit"]'),'Trainer debrief: no fault-setter score');
  ok(A.D().DC.deb.tl.some(e=>e.k==='note'),'the note is in the debrief');}
 // ----- joining a full room, or a code that doesn't exist -----
 {const X=page('?dc','Max');await wait(30);X.D().DC.net=net(X);X.doc.getElementById('dcCode').value=room;X.doc.querySelector('[data-dc="join"]').click();await wait(10);
  ok(/already has two players/.test(X.doc.getElementById('dcMsg').textContent),'a third player can\'t join a full room');
  X.doc.getElementById('dcCode').value='QQQQ';X.doc.querySelector('[data-dc="join"]').click();await wait(10);ok(/No (room|game)/.test(X.doc.getElementById('dcMsg').textContent),'unknown code');}
 // ----- the normal game is unchanged without ?dc -----
 {const N=page('','Steve');await wait(30);ok(!N.D().DC.on&&N.doc.getElementById('startBtn')&&!N.doc.documentElement.classList.contains('dc'),'without ?dc, the normal start screen');}
 console.log(fails?`\n${fails} FAILED`:'\nall passed');process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL',e.stack);process.exit(1);});
