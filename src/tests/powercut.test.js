// Power Cut: the switching engine (src/powercut/sim.js) and the page (build/power-cut-exhibition.html, via jsdom).
const PC=require('../powercut/sim.js');
const fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};
const run=(seed,o={})=>{const S=PC.make({seed,n:o.n||4});let i=0;while(!S.ended){PC.step(S,.125);if(o.bot&&++i%(o.every||16)===0)PC.bot(S).forEach(c=>PC.act(S,c));}return S;};

// protection, indicators and isolation, by hand
{const S=PC.make({seed:1});S.sched=[];
  S.faults[4]={id:1,s:4,kind:'cable',cause:'test',seen:false};PC.act(S,{op:'tog',k:'s11'});PC.act(S,{op:'tog',k:'s11'});// re-close to trigger protection
  const cb=S.sw[S.ix.cb1];ok(!cb.closed&&!S.live[3]&&!S.live[4]&&!S.live[5],'a fault on Station Quarter trips the Station Road breaker and everything on it goes off');
  ok(S.sw[S.ix.s11].flag&&!S.sw[S.ix.s12].flag,'the indicator lights before the fault, not after it');
  ok(S.stats.onto===1&&S.pen===300,'closing onto the fault costs 300 points');
  PC.act(S,{op:'tog',k:'s11'});PC.act(S,{op:'tog',k:'s12'});ok(PC.isolated(S,4),'opening both switches isolates the section');
  PC.act(S,{op:'tog',k:'cb1'});ok(S.live[3]&&!S.live[4],'closing the breaker restores the section before the fault');
  PC.act(S,{op:'tog',k:'e1'});ok(S.live[5]&&S.own[5]===2,'closing the end NOP backfeeds Mill Lane from Ohm Street');
  PC.act(S,{op:'crew',s:4});for(let i=0;i<200&&S.faults[4];i++)PC.step(S,.5);
  ok(!S.faults[4]&&S.stats.fixed===1,'the crew finds and repairs the fault once it is isolated');
  ok(S.stats.short>=0&&S.ci===S.secs[3].c+S.secs[4].c+S.secs[5].c||S.ci>0,'customers interrupted are counted');}
// a crew can't work on a live section, and its switches lock while it works
{const S=PC.make({seed:2});S.sched=[];S.faults[7]={id:1,s:7,kind:'cable',cause:'test',seen:true,found:false};
  PC.act(S,{op:'crew',s:7});for(let i=0;i<40;i++)PC.step(S,.5);ok(S.crews[0].st==='wait','the crew waits while the section is live');
  PC.act(S,{op:'tog',k:'s21'});PC.act(S,{op:'tog',k:'s22'});PC.step(S,.5);ok(S.crews[0].st==='fix','once isolated, the repair starts');
  const r=PC.act(S,{op:'tog',k:'s22'});ok(!r.ok&&!S.sw[S.ix.s22].closed,'its switches are locked off during the repair');}
// auto-reclose: a transient fault on an overhead line clears; a permanent one locks out
{const S=PC.make({seed:3});S.sched=[{t:961,kind:'trans',c:[0],r:0,r2:0,done:false}];for(let i=0;i<40;i++)PC.step(S,.125);
  ok(S.live[0]&&S.sw[S.ix.cb0].closed&&!S.faults[0],'a transient fault on Kings Hill: the breaker recloses and stays in');
  const T=PC.make({seed:3});T.sched=[{t:961,kind:'perm',c:[0],r:0,r2:0,done:false}];for(let i=0;i<40;i++)PC.step(T,.125);
  ok(!T.sw[T.ix.cb0].closed&&T.faults[0]&&T.stats.trips===2,'a permanent fault: it recloses once, trips again and locks out');}
// overloads trip the breaker
{const S=PC.make({seed:4});S.sched=[];S.t=1080;PC.act(S,{op:'tog',k:'s12'});PC.act(S,{op:'tog',k:'m0'});PC.act(S,{op:'tog',k:'s11'});PC.act(S,{op:'tog',k:'e0'});PC.act(S,{op:'tog',k:'s01'});PC.act(S,{op:'tog',k:'m0'});
  // put all of Station Road onto Kings Hill (6 MW rating) at the peak
  const S2=PC.make({seed:4});S2.sched=[];S2.t=1080;PC.act(S2,{op:'tog',k:'m0'});PC.act(S2,{op:'tog',k:'s11'});PC.act(S2,{op:'tog',k:'e0'});PC.act(S2,{op:'tog',k:'s12'});
  ok(S2.load[0]/6>1,`Kings Hill overloaded carrying Station Road's far end (${Math.round(S2.load[0]/6*100)}%)`);
  for(let i=0;i<200&&S2.sw[S2.ix.cb0].closed;i++)PC.step(S2,.125);ok(!S2.sw[S2.ix.cb0].closed&&S2.stats.ovTrips===1,'and its breaker trips on overload');}
// co-op patches
{const S=PC.make({seed:5,n:6});S.sched=[];S.patch={a:[0,1,2],b:[3,4,5]};
  ok(!PC.act(S,{op:'tog',k:'cb4'},'a').ok&&S.sw[S.ix.cb4].closed,'a player can\'t switch a teammate\'s feeder');
  ok(PC.act(S,{op:'tog',k:'m2'},'a').ok,'either neighbour can work the NOP between their patches');
  S.patchFree={4:true};ok(PC.act(S,{op:'tog',k:'cb4'},'a').ok,'a dropped-out player\'s patch is open to everyone');}
// whole games: nobody playing, and the bot
{const idle=[1,2,3].map(s=>run(s)),bot=[1,2,3,4,5,6].map(s=>run(s,{bot:true})),co=[1,2].map(s=>run(s,{bot:true,n:6}));
  ok(idle.every(S=>PC.grade(S)==='D'&&S.sup/S.maxSup<.6),'doing nothing gets a D');
  ok(bot.every(S=>S.stats.onto===0),'the bot never closes onto a fault');
  const avg=bot.reduce((a,S)=>a+S.sup/S.maxSup,0)/bot.length;ok(avg>.87,`the bot keeps most homes on (${(avg*100).toFixed(1)}%)`);
  ok(bot.filter(S=>'AB'.includes(PC.grade(S))).length>=2,'and gets As and Bs');
  ok(co.every(S=>S.ended&&S.stats.fixed>=5&&S.sup/S.maxSup>.85),'team games (six feeders, three crews) play through');
  const S=run(7,{bot:true});ok(Math.abs(S.sup+S.cml-S.maxSup)<1,'customer minutes supplied and lost add up to the whole shift');}
// the page
(async()=>{const file=path.join(__dirname,'..','..','build','power-cut-exhibition.html');
  const dom=new JSDOM(fs.readFileSync(file,'utf8'),{runScripts:'dangerously',pretendToBeVisual:true,url:'https://www.wattsupelectricity.co.uk/powercut/?nodemo',
    beforeParse(w){w.fetch=()=>Promise.reject(new Error('offline'));w.AudioContext=undefined;w.confirm=()=>true;}});
  const w=dom.window,doc=w.document;await new Promise(r=>setTimeout(r,300));
  ok(!doc.getElementById('attract').hidden,'the page opens on the start screen');
  w.__pc.newGame(5);w.__pc.step(8*40);
  ok(doc.querySelectorAll('#netbox [data-k]').length===4*3+6&&doc.querySelectorAll('#netbox [data-sec]').length===12,'the network is drawn: 12 sections, 18 switches');
  const S=w.__pc.S;const tripped=S.sw.filter(x=>x.type==='cb'&&!x.closed);ok(tripped.length>=1&&/fault|trip/i.test(doc.getElementById('advice').textContent+doc.getElementById('newsM').textContent),'a fault trips a breaker and the advice says so');
  const g=doc.querySelector('#netbox [data-sec="4"]');g.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));
  ok(/Station Quarter/.test(doc.getElementById('secBox').textContent)&&doc.getElementById('crewBtn'),'tapping a section shows it, with Send a crew');
  const k=doc.querySelector('#netbox [data-k="s01"]');k.dispatchEvent(new w.MouseEvent('pointerdown',{bubbles:true}));ok(!S.sw[S.ix.s01].closed,'tapping a switch opens it');
  w.__pc.end();await new Promise(r=>setTimeout(r,1200));ok(!doc.getElementById('results').hidden&&/\d/.test(doc.getElementById('rScore').textContent),'the shift ends with a results screen');
  w.close();console.log(fails?`${fails} FAILED`:'all passed');process.exit(fails?1:0);})();
