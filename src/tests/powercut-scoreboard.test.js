// Scoreboard version 30: Power Cut scores ('pc'), Power Cut and generation tiles on the live wall, races for a game,
// and the co-op relay. Run against the in-memory Apps Script stand-in.
const {makeAppsScript}=require('./appscript-mock');
const PC=require('../powercut/sim.js');
let fails=0;const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};
const A=makeAppsScript(),site='www.wattsupelectricity.co.uk';
const d=new Date().toISOString().slice(0,10),mode='pc-daily-'+d;
// a real game, played by the bot, so the figures add up as the game sends them
const S=PC.make({seed:11});let i=0;while(!S.ended){PC.step(S,.125);if(++i%16===0)PC.bot(S).forEach(c=>PC.act(S,c));}
const base={game:'pc',site,mode,sup:Math.round(S.sup),pen:Math.round(S.pen),norm:S.normalBonus?1:0,ci:S.ci,cml:Math.round(S.cml),t:Date.now()};
const id=()=>Math.random().toString(36).slice(2,10);
let r=A.post({...base,id:'abc12345',name:'Sparky Sue'});
ok(r.ok&&r.version>=30&&r.score===PC.score(S)&&r.rank===1,`score worked out on the server matches the game (${r.score} vs ${PC.score(S)})`);
r=A.post({...base,id:'abc12345',name:'Sparky Sue'});ok(r.ok&&r.repeat&&A.sheets['Power Cut exhibition scores'].rows.length===2,'the same score sent twice is saved once');
r=A.post({...base,id:id(),name:'Volt Val',sup:base.sup-50000,cml:base.cml+50000});ok(r.ok&&r.rank===2,'a lower score ranks below');
r=A.post({...base,id:id(),name:'Cheat',sup:base.sup+100000});ok(!r.ok,'figures that don\'t add up to the whole shift are refused');
r=A.post({...base,id:id(),name:'Cheat',site:'evil.example'});ok(!r.ok&&r.error==='site','other sites are refused');
r=A.post({...base,id:id(),name:'Fileguy',site:'file'});ok(r.ok,'the standalone file at a stand is accepted');
r=A.post({...base,id:id(),name:'X',mode:'pc-daily-2020-01-01'});ok(!r.ok,'old days are refused');
let g=A.get({game:'pc',mode});ok(g.ok&&g.scores.length===3&&g.scores[0].name==='Sparky Sue'&&g.scores[0].pct>0,'board: best first, with % kept on');
// version 31: levels (easy 0.8, pro 1.2), anonymous play records and the day's totals, the opt-in sign-up
{const S2=PC.make({seed:11,level:'pro',mult:1.2});let j=0;while(!S2.ended){PC.step(S2,.125);if(++j%16===0)PC.bot(S2).forEach(c=>PC.act(S2,c));}
  const b2={game:'pc',site,mode,sup:Math.round(S2.sup),pen:Math.round(S2.pen),norm:S2.normalBonus?1:0,ci:S2.ci,cml:Math.round(S2.cml),t:Date.now()};
  const r2=A.post({...b2,id:'pro12345',name:'Pro Pam',level:'pro'});
  ok(r2.ok&&r2.score===PC.score(S2),`a pro score is worked out at 1.2 times on the server too (${r2.score} vs ${PC.score(S2)})`);
  const gb=A.get({game:'pc',mode});ok(gb.scores.some(x=>x.name==='Pro Pam'&&x.level==='pro'),'the board says which level');
  // put the board back as it was for the checks below
  const sh=A.sheets['Power Cut exhibition scores'];sh.rows.splice(sh.rows.findIndex(x=>x.includes('Pro Pam')),1);}
{let q=A.post({type:'play',site,game:'se',level:'normal',score:6000,pct:88,gameover:false,mwh:120,cost:15000,secure:70,dynamic:50,id:'play0001'});
  q=A.post({type:'play',site,game:'se',level:'normal',score:6000,pct:88,gameover:false,mwh:120,cost:15000,secure:70,dynamic:50,id:'play0001'});
  A.post({type:'play',site,game:'pc',level:'easy',score:4000,pct:90,ci:5000,fixed:3,id:'play0002'});
  const t=A.get({game:'day'});
  ok(t.ok&&t.version>=31&&t.stats.se.games===1&&t.stats.pc.games===1&&t.stats.se.secure===70,'plays are counted once each in the day\'s totals');
  ok(!A.post({type:'interest',site,name:'A',email:'a@b.co',as:'battery'}).ok,'the sign-up needs the consent box');
  ok(A.post({type:'interest',site,name:'A',email:'a@b.co',as:'Battery or storage',consent:true}).ok,'and is saved with it');}
// live tiles
const v=PC.view(S);
r=A.post({game:'se',type:'live',g:'pc',room:'ABCD',id:'dev00001',name:'Tab 1',state:'play',race:0,t:1000,score:5000,firm:98,n:3,zone:'warn',nw:{live:v.live,sw:v.sw,fl:v.fl,ld:v.ld,ff:v.ff,off:700,cml:1234}});
ok(r.ok,'a Power Cut tile is accepted');
r=A.post({game:'se',type:'live',g:'gn',room:'ABCD',id:'dev00002',name:'Tab 2',state:'play',race:0,t:400,score:100,firm:90,n:3,zone:'ok',h:[1,2],hn:'33',hz:'oo',t0:300,t1:1380,R:60,day:'Sunny Sunday'});
r=A.post({game:'se',type:'live',room:'ABCD',id:'dev00003',name:'Tab 3',state:'play',race:0,t:500,score:100,firm:90,n:3,zone:'ok',h:[1],hn:'3',hz:'o'});
g=A.get({game:'se',live:'ABCD'});const P=Object.fromEntries(g.players.map(p=>[p.id,p]));
ok(P.dev00001.g==='pc'&&P.dev00001.nw.sw===v.sw&&P.dev00001.nw.live===v.live&&P.dev00001.nw.off===700,'the wall gets the Power Cut network back');
ok(P.dev00002.g==='gn'&&P.dev00002.t0===300&&P.dev00002.R===60&&P.dev00002.day==='Sunny Sunday','the wall gets a generation shift with its times');
ok(P.dev00003.g==='se','older Storm Day games count as Storm Day');
// races for a game
r=A.post({game:'se',type:'race',room:'ABCD',action:'open',g:'coop'});ok(r.ok&&r.race.g==='coop'&&r.race.state==='open','a co-op game opens');
r=A.post({game:'se',type:'race',room:'ABCD',action:'go'});ok(r.race.state==='go'&&r.race.g==='coop','and starts');
r=A.post({game:'se',type:'race',room:'ABCD',action:'open'});ok(r.race.g==='se','a race with no game is Storm Day');
// co-op relay
r=A.post({game:'se',type:'coop',action:'cmd',room:'ABCD',id:'phone001',seq:2,name:'Ann',cmds:[{n:1,op:'tog',k:'cb1'},{n:2,op:'crew',s:4},{n:3,op:'tog',k:'drop table'},{n:4,op:'nope'}]});
ok(r.ok,'a phone posts its commands');
r=A.post({game:'se',type:'coop',action:'state',room:'ABCD',ids:['phone001','phone002','bad id!'],st:{seq:2,v,patch:{phone001:[0,1]}}});
ok(r.ok&&r.cmds.phone001&&r.cmds.phone001.cmds.length===2&&r.cmds.phone001.cmds[0].k==='cb1'&&r.cmds.phone001.cmds[1].s===4&&!r.cmds.phone002,'the wall gets the commands, cleaned');
g=A.get({game:'se',coop:'ABCD'});ok(g.ok&&g.st&&g.st.seq===2&&g.st.v.sw===v.sw,'a phone reads the state');
g=A.get({game:'se',coop:'abcd'});ok(!g.ok,'bad room codes are refused');
r=A.post({game:'se',type:'coop',action:'state',room:'ABCD',st:{big:'x'.repeat(95000)}});ok(!r.ok,'oversized states are refused');
console.log(fails?`${fails} FAILED`:'all passed');process.exit(fails?1:0);
