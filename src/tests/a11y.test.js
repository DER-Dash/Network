// Accessibility: the Losing Control and Fault Lines diagrams can be used from the keyboard and read by a screen reader.
// Every selectable item is a focusable button with a name; switches say open or closed; Enter selects; Escape goes back.
const {JSDOM}=require('jsdom');const fs=require('fs'),path=require('path');
const CR=fs.readFileSync(path.join(__dirname,'..','..','build','control-room.html'),'utf8'),FL=fs.readFileSync(path.join(__dirname,'..','..','build','fault-lines.html'),'utf8');
let errs=[],fails=0;const wait=ms=>new Promise(r=>setTimeout(r,ms));const ok=(c,m)=>{if(!c)fails++;console.log((c?'ok ':'FAIL ')+m);};
const base=w=>{w.FL_FAST=true;w.matchMedia=()=>({matches:false,addEventListener(){}});w.Element.prototype.scrollIntoView=function(){};w.onerror=(m,s,l,c)=>errs.push(m+' @'+l+':'+c);};
const key=(w,el,k)=>el.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true}));
(async()=>{
 {const d=new JSDOM(CR,{url:'https://www.wattsupelectricity.co.uk/control-room/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse:base}),w=d.window,doc=w.document;await wait(30);const G=w.__fc;
  doc.querySelector('[data-mode="free"]').click();doc.querySelector('[data-scn="grid"]').click();doc.getElementById('ovTips').checked=false;doc.getElementById('ovPause').checked=false;doc.getElementById('startBtn').click();
  {const h=doc.getElementById('hoGo');if(h&&!doc.getElementById('hoOverlay').hidden)h.click();}G.S.sched.length=0;G.run(2);G.S.paused=true;await wait(500);
  const hits=[...doc.querySelectorAll('#mimic .hit[data-sel]')];
  ok(hits.length>50&&hits.every(h=>h.getAttribute('role')==='button'&&h.getAttribute('aria-label')),'Losing Control: every diagram item is a named button ('+hits.length+')');
  const keys=new Set(hits.filter(h=>h.getAttribute('tabindex')==='0').map(h=>h.dataset.sel));ok(keys.size===new Set(hits.map(h=>h.dataset.sel)).size,'one tab stop for each item');
  const b=doc.querySelector('#mimic .hit[data-sel="bc:hw"]');ok(/Hertz House breaker, closed/.test(b.getAttribute('aria-label')),'a breaker says it is closed: '+b.getAttribute('aria-label'));
  b.focus();key(w,b,'Enter');await wait(80);ok(G.S.sel==='bc:hw'&&!doc.getElementById('qp').hidden,'Enter selects it and opens the switch pop-up');
  key(w,doc.activeElement||doc.body,'Escape');await wait(50);ok(!G.S.sel,'Escape closes it');}
 {const d=new JSDOM(FL,{url:'https://www.wattsupelectricity.co.uk/fault-lines/',runScripts:'dangerously',pretendToBeVisual:true,beforeParse:base}),w=d.window,doc=w.document;await wait(60);
  const it=[...doc.querySelectorAll('#diagram [data-sel]')];
  ok(it.length>5&&it.every(h=>h.getAttribute('tabindex')==='0'&&h.getAttribute('role')==='button'&&h.getAttribute('aria-label')),'Fault Lines: every switch and section is a named button ('+it.length+')');
  const cb=doc.querySelector('#diagram [data-sel="cb"]');ok(/breaker, (open|closed)/.test(cb.getAttribute('aria-label')),'the breaker says open or closed: '+cb.getAttribute('aria-label'));
  cb.focus();key(w,cb,'Enter');await wait(80);ok(!doc.getElementById('sheet').hidden,'Enter opens its controls');}
 ok(!errs.length,'no script errors '+errs.join(' | '));process.exit(fails?1:0);})();
