/* Watt Plan: the page. The engine (engine.js, the WP object) is built into the same script before this. */
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>Math.round(n).toLocaleString('en-GB');
const f1=n=>(Math.round(n*10)/10).toFixed(1);
const money=m=>Math.abs(m)>=1?'£'+f1(m)+'m':'£'+nf(m*1000)+'k';
const pounds=m=>'£'+nf(m*1e6);
const ls=(k,v)=>{try{if(v===undefined)return localStorage.getItem('wp-'+k);if(v===null)localStorage.removeItem('wp-'+k);else localStorage.setItem('wp-'+k,v);}catch(e){return null;}};
const SCORE_URL='https://script.google.com/macros/s/AKfycbx_0hkrfzn5_ApQWr3UwqT-p7SuOf8ubJHBLxNGGQECIbDEJzfIRNRsWquE--FUOhmMNg/exec';
const HOME_HOST='www.wattsupelectricity.co.uk',SAVE_V=1;
const G=()=>WP.S;
function todayUK(){try{return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}catch(e){return new Date().toISOString().slice(0,10);}}
const daySeed=d=>WP.hashStr('wattplan|day|'+d);
const fmtDay=d=>{const[y,m,da]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1,da)).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});};
const IMP=['','Routine','Important','Essential'];
const CLS_T={green:'Secure',amber:'At risk',red:'Overloaded',none:'Normal running'};
let sel=null,jf='todo',timer=null,fast=false,openSheet=null;

/* ---------- Saving ---------- */
function save(){const S=G();if(!S)return;S.t=Date.now();ls('save',JSON.stringify(S));}
function load(){try{const s=JSON.parse(ls('save')||'null');if(s&&s.v===SAVE_V&&s.year>=1&&Array.isArray(s.jobs)){WP.S=s;return s;}}catch(e){}return null;}
function gkNet(){try{const x=JSON.parse(localStorage.getItem('gk-export')||'null');return x&&x.net&&x.net.prims?x.net:null;}catch(e){return null;}}

/* ---------- Toast and overlays ---------- */
let toastT=null;function toast(t){const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>el.hidden=true,3600);}
function ov(html,cls){closeSheet();const o=$('ov'),c=$('ovCard');c.className='card'+(cls?' '+cls:'');c.innerHTML=html;o.hidden=false;o.scrollTop=0;const f=c.querySelector('.btn.primary');if(f)f.focus();renderTut();}
function closeOv(){$('ov').hidden=true;render();renderTut();}
function closeSheet(){$('sheet').hidden=true;openSheet=null;}
function sheet(html,what){const s=$('sheet');s.innerHTML=html;s.hidden=false;s.scrollTop=0;openSheet=what;const x=s.querySelector('.sh-x');if(x)x.onclick=()=>{closeSheet();renderTut();};renderTut();}

/* ---------- Status and phase ---------- */
const canEdit=()=>{const S=G();return S.phase==='plan'||(S.phase==='run'&&!timer&&!S.pending);};
function planTotals(){const S=G(),P=WP.evalPlan();
  const spent=S.phase==='run'||S.phase==='report'||S.phase==='end'?(S.R?S.R.cover+S.R.contract+S.R.pay:0):0;
  // what the rest of the plan will cost: from next week on (or the whole year when planning)
  let rest=0;const from=S.phase==='run'?S.cur+1:0;
  if(S.phase==='plan'||S.phase==='run'){for(let w=from;w<WP.WEEKS;w++){const st=P.weeks[w];rest+=st.crew.over*WP.CON_C;}
    S.jobs.forEach(j=>{if(j.wk==null||j.def)return;for(let w=Math.max(j.wk,from);w<=WP.endWk(j);w++)rest+=WP.coverCost(j);});}
  return{P,spent,rest,left:WP.BUDGET-spent-rest};}
function render(){const S=G();if(!S)return;const T=planTotals();
  $('yrTag').textContent=S.mode==='daily'?`Today's plan · ${fmtDay(S.day)}`:`Year ${S.year} of ${S.years}`;
  $('stBudget').textContent=money(T.left);$('stBudgetBox').className=T.left<0?'bad':T.left<WP.BUDGET*.2?'warn':'';
  const placed=S.jobs.filter(j=>j.wk!=null&&!j.def).length;$('stJobs').textContent=`${placed}/${S.jobs.length}`;
  const risk=S.phase==='plan'?T.P.mw:S.R?S.R.mw:0;$('stRisk').innerHTML=`${nf(risk)} <small>MW·wk</small>`;$('stRiskBox').className=risk>60?'bad':risk>20?'warn':'';
  const last=S.hist[S.hist.length-1];$('stGrade').textContent=last?`${last.grade} · ${S.hist.reduce((t,h)=>t+WP.starsOf(h.grade),0)}★`:'–';
  const todo=S.jobs.filter(j=>j.wk==null&&!j.def).length;
  $('phase').innerHTML=S.phase==='plan'?(todo?`<b>Planning.</b> ${todo} job${todo===1?'':'s'} still need${todo===1?'s':''} a week. Tap a job, then a week on its row.`:`<b>Every job has a week.</b> Check anything amber or red, then <b>Run the year</b>.`)+(T.P.reds?` <span class="neg">${T.P.reds} overloaded week${T.P.reds===1?'':'s'} in the plan.</span>`:'')
    :S.phase==='run'?(timer?'<b>The year is playing out.</b> Pause to move jobs that haven\'t started.':S.pending?'<b>A decision is waiting.</b>':'<b>Paused.</b> You can move any job that hasn\'t started, to a week that hasn\'t happened yet.')
    :S.phase==='report'?'<b>The year is over.</b> Your report card is ready.':'<b>All done.</b>';
  $('calSub').textContent=S.gk?'· your Gatekeeper network':'';
  renderRun();renderCal(T.P);renderJobs();renderDock();renderPick();}
function renderDock(){const S=G(),b=$('goBtn');
  b.disabled=false;b.textContent=S.phase==='plan'?'Run the year':S.phase==='run'?(timer?'Pause':S.pending?'Decide':'Carry on'):S.phase==='report'?'Report card':'Final report';}

/* ---------- The calendar ---------- */
const rowsOf=S=>['gsp',...S.prims];
function lanes(items){const L=[];items.sort((a,b)=>a.s-b.s).forEach(it=>{let k=0;while(L[k]!=null&&L[k]>=it.s)k++;L[k]=it.e;it.lane=k;});return Math.max(1,L.length);}
function renderCal(P){const S=G(),el=$('cal'),j=sel?S.jobs.find(x=>x.id===sel):null;
  let h='<div class="cl hd">Week of</div><div class="cr hd">';
  for(let m=0;m<12;m++){const ws=[];for(let w=0;w<52;w++)if(WP.monthOf(w)===m)ws.push(w);if(ws.length)h+=`<div class="mo" style="grid-column:${ws[0]+1}/span ${ws.length}">${WP.MON[m]}</div>`;}
  h+='</div><div class="cl band"><small>Season</small></div><div class="cr band">';
  for(let w=0;w<52;w++){const c=[],g=[];if(WP.sD(w)>.88){c.push('win');}if(WP.nesting(w))c.push('nest');if(w>=WP.FREEZE)c.push('frz');
    if(w===0||w===45)g.push('❄️');if(w===WP.NEST[0])g.push('🐦');if(w===WP.AUG[0])g.push('🏖️');if(w===24)g.push('☀️');if(w===WP.FREEZE)g.push('🎄');if(w===WP.TREE_BY)g.push('🍂');
    h+=`<div class="bd ${c.join(' ')}" title="${esc(seasonNote(w))}">${g.join('')}</div>`;}
  h+='</div>';
  const pick=j&&canEdit()&&WP.movable(j)?pickMap(j):null;
  rowsOf(S).forEach(p=>{const items=S.jobs.filter(x=>x.site===p&&x.wk!=null&&!x.def).map(x=>({j:x,s:x.wk,e:WP.endWk(x)}));
    if(p==='gsp')S.nb.forEach(n=>items.push({nb:n,s:n.w0,e:n.w1}));
    const n=lanes(items),ht=Math.max(40,8+n*19),isPick=pick&&j.site===p;
    const lab=p==='gsp'?`<b>${esc(WP.GSP0.name)}</b><small>Grid supply · 3 × ${Math.round(S.sgt)} MW</small>`:`<b>${esc(S.sites[p].name)}</b><small>2 × ${Math.round(S.sites[p].F)} MW · ties ${Math.round(S.sites[p].X)}</small>`;
    h+=`<div class="cl${isPick?' sel':''}" style="min-height:${ht}px">${lab}</div><div class="cr${isPick?' pick':''}" data-site="${p}" style="min-height:${ht}px">`;
    for(let w=0;w<52;w++){const x=P.weeks[w][p];let cls='c';
      if(w>=WP.FREEZE)cls+=' frz';else if(x.cls!=='none')cls+=' c-'+x.cls;
      if(S.phase!=='plan'&&w<=S.cur)cls+=' past';
      let lab=`${p==='gsp'?WP.GSP0.name:S.sites[p].name}, week of ${WP.wc(w)}: ${CLS_T[x.cls]}${x.risk>.05?`, ${f1(x.risk)} MW at risk`:''}`;
      if(isPick){const t=pick[w];cls+=' '+(t.ok?'p-'+t.cls:'p-no')+(w===pick.best?' p-best':'');lab=`Start week of ${WP.wc(w)}: ${t.ok?CLS_T[t.cls]+(t.risk>.05?`, ${f1(t.risk)} MW·wk at risk`:'')+(t.late?', misses its date':'')+(t.over?', needs a contractor':''):t.why}`;}
      h+=`<button type="button" class="${cls}" data-w="${w}" data-site="${p}" aria-label="${esc(lab)}" title="${esc(lab)}"></button>`;}
    items.forEach(it=>{const top=4+it.lane*19,left=`calc(var(--cw)*${it.s})`,wd=`calc(var(--cw)*${it.e-it.s+1} - 2px)`;
      if(it.nb){const L=WP.LINKS[it.nb.link];h+=`<span class="jb nb" style="left:${left};width:${wd};top:${top}px" title="${esc(L.name+(it.nb.type==='need'?' needs the link in service':' has the link out'))}">${esc(L.name)}</span>`;return;}
      const x=it.j,r=WP.jobRisk(x);const c=['jb'];if(r&&r.cls!=='green')c.push('b-'+r.cls);if(x.ext)c.push('ext');if(x.done)c.push('done');if(sel===x.id)c.push('sel');
      h+=`<button type="button" class="${c.join(' ')}" data-j="${x.id}" style="left:${left};width:${wd};top:${top}px" aria-label="${esc(WP.jobTitle(x)+', week of '+WP.wc(x.wk)+(r?': '+CLS_T[r.cls]:''))}">${WP.JT[x.t].ic} ${esc(WP.jobName(x))}</button>`;});
    h+='</div>';});
  h+='<div class="cl crew"><b>Crews busy</b><small>2 a week, 1 in August</small></div><div class="cr crew">';
  for(let w=0;w<52;w++){const c=P.weeks[w].crew;const lab=`Week of ${WP.wc(w)}: ${c.used} of ${c.cap} crews busy${c.used>c.cap?', a contractor needed':''}`;h+=`<button type="button" class="c${c.used>c.cap?' over':c.used&&c.used===c.cap?' full':''}${w>=WP.FREEZE?' frz':c.cap===1?' lo':''}" data-w="${w}" data-site="crew" aria-label="${lab}" title="${lab}">${c.used||''}</button>`;}
  h+='</div>';
  if(S.phase==='run'||S.phase==='report')h+=`<span class="now" style="left:calc(var(--lab) + var(--cw)*${S.cur+1})"></span>`;
  el.innerHTML=h;el.classList.toggle('picking',!!pick);}
function seasonNote(w){const n=[`Week of ${WP.wc(w)}`];if(WP.sD(w)>.88)n.push('winter peak demand');if(WP.nesting(w))n.push('bird nesting season: no tree cutting');
  if(WP.crewCap(w)===1)n.push('summer holidays: one crew');if(w>=WP.FREEZE)n.push('Christmas freeze: no planned work');if(WP.sS(w)>.75)n.push('high summer solar');return n.join(' · ');}
function pickMap(j){const m={};let best=null,bc=1e9;const b=WP.bestWeeks(j,undefined,G().phase==='run'?G().cur+1:0);if(b.length)best=b[0].wk;
  for(let w=0;w<52;w++)m[w]=WP.tryPlace(j,w);m.best=best;return m;}
function scrollCalTo(w,site){const wr=$('calWrap'),cw=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cw'))||21,lab=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lab'))||132;
  const x=Math.max(0,w*cw-(wr.clientWidth-lab)/3);if(wr.scrollTo)wr.scrollTo({left:x,behavior:'smooth'});else wr.scrollLeft=x;}

/* ---------- Placing ---------- */
function renderPick(){const S=G(),pb=$('pickBar'),j=sel?S.jobs.find(x=>x.id===sel):null;
  if(!j||!canEdit()||!WP.movable(j)){pb.hidden=true;return;}
  pb.hidden=false;pb.innerHTML=`<span><b>${j.wk==null?'Placing':'Moving'}:</b> ${esc(WP.jobTitle(j))} · ${esc(WP.siteName(j.site))}. Tap a start week on its row.</span><span class="step"><button type="button" class="btn sm" id="pkBest">Best week</button><button type="button" class="btn sm" id="pkInfo">Details</button><button type="button" class="btn sm" id="pkX">Cancel</button></span>`;
  $('pkX').onclick=()=>{sel=null;render();};$('pkInfo').onclick=()=>openJob(j.id);
  $('pkBest').onclick=()=>{const b=WP.bestWeeks(j,undefined,S.phase==='run'?S.cur+1:0)[0];if(!b){toast('No week works for this job this year. You could leave it for next year.');return;}doPlace(j,b.wk);};}
function selectJob(id){const S=G(),j=S.jobs.find(x=>x.id===id);if(!j)return;
  if(!canEdit()){openJob(id);return;}
  if(!WP.movable(j)){openJob(id);return;}
  sel=sel===id?null:id;closeSheet();render();
  if(sel){const b=WP.bestWeeks(j,undefined,S.phase==='run'?S.cur+1:0)[0];$('calWrap').scrollIntoView&&$('calWrap').scrollIntoView({block:'center',behavior:'smooth'});scrollCalTo(b?b.wk:j.wk||0);tut('select');}}
function doPlace(j,w,ok){const S=G(),t=WP.tryPlace(j,w);if(!t.ok){toast(t.why+'.');return;}
  if(!ok&&WP.lettersLate(j,w)){ov(`<h2>Too late for letters</h2><p>${esc(WP.jobTitle(j))} switches ${j.cust+(j.bus||0)} customers off for a day. Starting it next week leaves no time to give them 2 days' notice, so under the Guaranteed Standards you'd pay £${WP.GS.pi[0]} to each home and £${WP.GS.pi[1]} to each business: ${pounds((j.cust*WP.GS.pi[0]+(j.bus||0)*WP.GS.pi[1])/1e6)}.</p>
    <div class="row"><button type="button" class="btn" id="llNo">Pick another week</button><button type="button" class="btn primary" id="llGo">Do it anyway</button></div>`);
    $('llNo').onclick=closeOv;$('llGo').onclick=()=>{closeOv();doPlace(j,w,true);};return;}
  const e=WP.place(j,w);if(e){toast(e);return;}sel=null;save();render();
  const r=WP.jobRisk(j);
  toast(`${WP.jobTitle(j)}: week of ${WP.wc(w)}. ${r.cls==='green'?'The network stays secure.':r.cls==='amber'?`${f1(r.risk)} MW·wk at risk. Open it to book cover.`:'Overloaded: it won\'t be allowed to go ahead like this.'}${t.late?' It misses the customer\'s date.':''}${t.over?' Needs a contractor crew.':''}`);
  tut('place');}

/* ---------- Jobs ---------- */
function jobTags(j){const T=WP.JT[j.t],t=[];t.push(`<i class="imp">${'★'.repeat(j.imp)} ${IMP[j.imp]}</i>`);
  if(T.pi)t.push(`<i class="pi">✉ ${j.cust+(j.bus||0)} customers off</i>`);
  if(j.d!=null)t.push(`<i>⏰ done by ${WP.wc(j.d)}</i>`);
  if(j.e>0)t.push(`<i>from ${WP.wc(j.e)}</i>`);
  if(T.ban)t.push(`<i>🐦 not Mar–Aug · by end Oct</i>`);
  if(j.carried)t.push('<i>from last year</i>');return t.join('');}
function jobStatus(j){const S=G();if(j.done)return{c:'',t:`Done, week of ${WP.wc(j.doneWk)}`+(j.d!=null&&j.doneWk>j.d?' (late)':'')};
  if(j.def)return{c:'',t:'Left for next year'};if(j.wk==null)return{c:'',t:'Not planned yet'};
  const r=WP.jobRisk(j);return{c:'c-'+r.cls,t:`${j.started?'Under way':'Week of '+WP.wc(j.wk)}${j.len+(j.ext||0)>1?` for ${j.len+(j.ext||0)} weeks`:''} · ${r.cls==='amber'?f1(r.risk)+' MW·wk at risk':CLS_T[r.cls]}`};}
function renderJobs(){const S=G(),el=$('jobs');let list=S.jobs.slice();
  const todo=list.filter(j=>j.wk==null&&!j.def&&!j.done);
  $('jCount').textContent=`${S.jobs.filter(j=>j.wk!=null&&!j.def).length} of ${S.jobs.length} planned`;
  let f=jf;if(f==='todo'&&!todo.length)f='all';
  document.querySelectorAll('[data-jf]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.jf===f)));
  if(f==='todo')list=todo;
  const ord=j=>j.done?3:j.def?4:j.wk==null?0:1;
  list.sort((a,b)=>ord(a)-ord(b)||(a.wk==null?0:a.wk)-(b.wk==null?0:b.wk)||b.imp-a.imp);
  el.innerHTML=(f==='all'&&!todo.length&&S.phase==='plan'?'<p class="tip">Every job has a week. Anything amber leaves customers at risk: open it to book cover, or move it.</p>':'')+list.map(j=>{const T=WP.JT[j.t],st=jobStatus(j);
    return `<button type="button" class="jc${sel===j.id?' sel':''}${j.done?' done':''}${j.def?' def':''}" data-jc="${j.id}"><span class="ic" aria-hidden="true">${T.ic}</span><span><b>${esc(WP.jobTitle(j))}</b><small>${esc(WP.siteName(j.site))} · ${j.len} week${j.len>1?'s':''} · ${j.cr} crew${j.cr>1?'s':''}</small><span class="tags">${jobTags(j)}</span></span><span class="st ${st.c}">${esc(st.t)}</span></button>`;}).join('');}

/* ---------- A job's details ---------- */
function openJob(id){const S=G(),j=S.jobs.find(x=>x.id===id);if(!j)return;const T=WP.JT[j.t],ed=canEdit()&&WP.movable(j);
  const r=j.wk!=null&&!j.def?WP.jobRisk(j):null;
  let wt='';if(r){wt=`<table class="wt"><tr><th>Week of</th><th>Load</th><th>Can carry</th><th>Backup</th><th>At risk</th></tr>`;
    for(let w=j.wk;w<=WP.endWk(j);w++){const x=WP.weekState(w)[j.site];const load=j.site==='gsp'?x.D:Math.max(x.Ld,x.Le);
      wt+=`<tr><td>${WP.wc(w)}</td><td>${f1(load)} MW${j.site!=='gsp'&&x.Le>x.Ld?' ☀️':''}</td><td>${f1(x.F)} MW</td><td>${f1(x.X)} MW</td><td class="c-${x.cls}">${x.cls==='red'?'Over':x.risk>.05?f1(x.risk)+' MW':'None'}</td></tr>`;}
    wt+='</table><p class="fine">Load is the week\'s peak demand (or ☀️ sunny-day solar export, if bigger), after any cover. Can carry: what the transformer left in service can take. Backup: what the 11 kV ties to neighbouring substations'+(j.site==='gsp'?' (here, the interconnectors to Ampy Place and Watts This)':'')+' and any generators could pick up if it failed too.</p>';}
  const mx=WP.coverMax(j),cost=WP.coverCost(j);
  const cv=(k,name,unit,price,help)=>mx[k]>0?`<div class="cv"><span><b>${name}</b><small>${help} ${price}</small></span><span class="step"><button type="button" data-cv="${k}" data-d="-1" ${!ed||j.m[k]<=0?'disabled':''} aria-label="Less ${name}">−</button><output>${j.m[k]} ${unit}</output><button type="button" data-cv="${k}" data-d="1" ${!ed||j.m[k]>=mx[k]?'disabled':''} aria-label="More ${name}">+</button></span></div>`:'';
  const cover=r&&(r.cls!=='green'||cost>0||T.pi)?`<h3>Cover</h3><div class="cover">
    ${T.pi?cv('gn','Mobile generator','','£15k a week.','Keeps the spur\'s customers on, so no letters and no interruption.'):''}
    ${cv('fx','Flexibility',`MW`,'£6k per MW a week.',j.site==='gsp'?'Customers across the network turn down at peak times.':'Local customers turn down at peak times.')}
    ${cv('cu','Solar curtailment','MW','£5k per MW a week.','Solar farms here are turned down on sunny days.')}
    ${!T.pi?cv('gn','Mobile generators','','£15k each a week.',`Each holds ${WP.GEN_MW} MW of customers on if the worst happens. You have two.`):''}
    </div><p class="fine">This job's cover: <b>${money(cost)} a week</b>, ${money(cost*(j.len+(j.ext||0)))} in all.${ed&&r.cls==='amber'?' <button type="button" class="link" id="jSug">Suggest cover</button>':''}</p>`:'';
  const win=[];if(j.e>0)win.push(`Materials arrive ${WP.wc(j.e)}`);if(j.d!=null)win.push(`${j.t==='conn'?j.name+' needs it':'Must be'} done by the week of ${WP.wc(j.d)}`);if(T.ban)win.push('Not March to August (nesting), and by the end of October (storms)');
  sheet(`<div class="sh-h"><div><p class="eyebrow">${esc(WP.siteName(j.site))}</p><b style="font-size:17px">${T.ic} ${esc(WP.jobTitle(j))}</b></div><button type="button" class="sh-x" aria-label="Close">×</button></div>
    <p class="sh-s">${esc(T.d)}</p>
    <dl class="facts"><dt>How long</dt><dd>${j.len} week${j.len>1?'s':''}${j.ext?` (+${j.ext} overrun)`:''}</dd><dt>Crews</dt><dd>${j.cr}</dd><dt>Importance</dt><dd>${'★'.repeat(j.imp)} ${IMP[j.imp]}${j.carried?', put off last year':''}</dd>
    ${win.length?`<dt>When</dt><dd>${win.map(esc).join('<br>')}</dd>`:''}${T.pi?`<dt>Customers</dt><dd>${j.cust} homes and ${j.bus||0} businesses${j.m.gn?': kept on by a generator':' off for one day, with letters the week before'}</dd>`:''}
    ${j.t==='ict'?`<dt>Link</dt><dd>To ${esc(WP.LINKS[j.link].name)} (${WP.LINKS[j.link].mw} MW)</dd>`:''}</dl>
    ${r?`<div class="why c-${r.cls}"><b>${j.done?'Done':j.started?'Under way':'Week of '+WP.wc(j.wk)}: ${CLS_T[r.cls]}.</b> ${esc(r.why||'The network can lose another circuit and keep everyone on.')}${r.over?' Short of crews: a contractor will be hired (£30k a week).':''}</div>`:`<div class="why">${j.def?'Left for next year. It comes back more urgent, and the kit is more likely to fail meanwhile.':'Not planned yet.'}</div>`}
    ${wt}${cover}
    <div class="sh-btns">${ed?`<button type="button" class="btn primary" id="jMove">${j.wk==null?'Place it':'Move it'}</button><button type="button" class="btn" id="jBest">Best week</button>${j.wk!=null?'<button type="button" class="btn" id="jOff">Take off the plan</button>':''}${G().phase==='plan'?`<button type="button" class="btn" id="jDef">${j.def?'Plan it after all':'Leave for next year'}</button>`:''}`:''}<button type="button" class="btn" id="jClose">Close</button></div>`,'job'+id);
  $('jClose').onclick=()=>{closeSheet();renderTut();};
  const q=s=>$('sheet').querySelector(s);
  if(q('#jMove'))q('#jMove').onclick=()=>{closeSheet();sel=j.id;render();$('calWrap').scrollIntoView&&$('calWrap').scrollIntoView({block:'center',behavior:'smooth'});scrollCalTo(j.wk!=null?j.wk:0);tut('select');};
  if(q('#jBest'))q('#jBest').onclick=()=>{const b=WP.bestWeeks(j,undefined,S.phase==='run'?S.cur+1:0)[0];if(!b){toast('No week works for this job this year.');return;}closeSheet();doPlace(j,b.wk);};
  if(q('#jOff'))q('#jOff').onclick=()=>{WP.unplace(j);save();closeSheet();render();toast(`${WP.jobTitle(j)} is off the plan.`);};
  if(q('#jDef'))q('#jDef').onclick=()=>{if(j.def){j.def=false;}else{WP.unplace(j);j.def=true;}save();closeSheet();render();toast(j.def?`${WP.jobTitle(j)} left for next year.`:`${WP.jobTitle(j)} back on the list.`);};
  if(q('#jSug'))q('#jSug').onclick=()=>{WP.suggestCover(j);save();render();openJob(j.id);tut('cover');};
  $('sheet').querySelectorAll('[data-cv]').forEach(b=>b.onclick=()=>{const k=b.dataset.cv;j.m[k]=Math.max(0,Math.min(mx[k],j.m[k]+(+b.dataset.d)));
    if(k==='gn'&&j.m.gn>0){for(let w=j.wk;w<=WP.endWk(j);w++){if(WP.weekState(w).gen>2){j.m.gn--;toast('Both mobile generators are already booked that week.');break;}}}
    save();render();openJob(j.id);tut('cover');});}

/* ---------- A week's details ---------- */
function openWeek(w){const S=G(),st=WP.weekState(w);
  const rows=rowsOf(S).map(p=>{const x=st[p],nm=p==='gsp'?WP.GSP0.name:S.sites[p].name;
    const load=p==='gsp'?x.D:Math.max(x.Ld,x.Le),cap=p==='gsp'?x.F*(x.n):x.F*x.n;
    return `<tr><td>${esc(nm)}</td><td>${f1(load)}${p!=='gsp'&&x.Le>x.Ld?' ☀️':''}</td><td>${x.n}/${p==='gsp'?3:2}</td><td>${f1(x.X)}</td><td class="c-${x.cls}">${x.cls==='red'?'Over':x.risk>.05?f1(x.risk)+' MW':x.cls==='green'?'Secure':'–'}</td></tr>`;}).join('');
  const jobs=S.jobs.filter(j=>WP.active(j,w));
  const nb=S.nb.filter(n=>w>=n.w0&&w<=n.w1).map(n=>`${WP.LINKS[n.link].name} ${n.type==='need'?'needs the link in service':'has the link out for its own work'}.`);
  sheet(`<div class="sh-h"><div><p class="eyebrow">Week ${w+1} of 52</p><b style="font-size:17px">Week of ${WP.wc(w)}</b></div><button type="button" class="sh-x" aria-label="Close">×</button></div>
    <p class="sh-s">${esc(seasonNote(w).split(' · ').slice(1).join(' · ')||'An ordinary week.')}${nb.length?' '+esc(nb.join(' ')):''}</p>
    <table class="wt"><tr><th>Substation</th><th>Load MW</th><th>In service</th><th>Backup MW</th><th>At risk</th></tr>${rows}</table>
    <p class="fine">Crews busy: <b>${st.crew.used} of ${st.crew.cap}</b>${st.crew.over?`: ${st.crew.over} contractor crew${st.crew.over>1?'s':''} needed`:''}. Generators booked: ${st.gen} of 2.</p>
    ${jobs.length?`<h3>Work this week</h3><div class="sh-btns">${jobs.map(j=>`<button type="button" class="btn sm" data-oj="${j.id}">${WP.JT[j.t].ic} ${esc(WP.jobTitle(j))}</button>`).join('')}</div>`:'<p class="fine">No work planned this week.</p>'}`,'week'+w);
  $('sheet').querySelectorAll('[data-oj]').forEach(b=>b.onclick=()=>openJob(+b.dataset.oj));}

/* ---------- Running the year ---------- */
function renderRun(){const S=G(),rb=$('runBar');rb.hidden=!(S.phase==='run'||S.phase==='report');if(rb.hidden)return;const R=S.R||{};
  const w=Math.max(0,S.cur);$('runWk').textContent=S.phase==='report'?'The year is over':S.cur<0?'The year begins':`Week ${w+1} of 52 · ${WP.wc(w)}`;
  $('runProg').style.width=((S.cur+1)/52*100)+'%';
  $('rnCust').textContent=nf((R.ci||0)+(R.ciP||0));$('rnPay').textContent=pounds(R.pay||0);$('rnSpend').textContent=money((R.cover||0)+(R.contract||0)+(R.pay||0));$('rnRisk').textContent=nf(R.mw||0)+' MW·wk';
  $('ticker').innerHTML=S.log.slice(0,12).map(l=>`<li class="${l.k}"><span class="tm">${l.w<0?'Start':WP.wc(l.w)}</span>${esc(l.t)}</li>`).join('');
  $('pauseBtn').textContent=timer?'Pause':'Carry on';$('pauseBtn').disabled=S.phase!=='run';$('speedBtn').textContent=fast?'Slower':'Faster';$('speedBtn').disabled=S.phase!=='run';}
function stopTimer(){if(timer){clearInterval(timer);timer=null;}}
function play(){const S=G();if(S.phase!=='run')return;stopTimer();sel=null;closeSheet();timer=setInterval(tick,window.__WP_FAST?1:fast?110:450);render();}
function pause(){stopTimer();render();tut('pause');}
function tick(){const r=WP.runWeek();save();
  if(r==='prompt'){stopTimer();render();showPrompt();return;}
  if(r==='done'){stopTimer();render();showReport();syncQuiet();return;}
  render();if(G().cur%4===0)scrollCalTo(Math.max(0,G().cur-2));}
function runYear(){const S=G();if(S.phase!=='plan')return;const left=S.jobs.filter(j=>j.wk==null&&!j.def),T=planTotals();
  const reds=S.jobs.filter(j=>j.wk!=null&&!j.def&&WP.jobRisk(j).cls==='red');
  if((left.length||reds.length)&&!runYear.ok){ov(`<h2>Run the year?</h2>${left.length?`<p>${left.length} job${left.length===1?' hasn\'t':'s haven\'t'} got a week: ${left.map(j=>esc(WP.jobTitle(j))).join(', ')}. ${left.length===1?'It':'They'}'ll be left for next year, more urgent, and the kit ${left.length===1?'it was':'they were'} for is more likely to fail.</p>`:''}${reds.length?`<p><b>${reds.length} job${reds.length===1?' is':'s are'} red</b>: control won't release ${reds.length===1?'it':'them'} as planned, and you'll have to move ${reds.length===1?'it':'them'} when the time comes.</p>`:''}
    <div class="row"><button type="button" class="btn" id="ryNo">Back to the plan</button><button type="button" class="btn primary" id="ryGo">Run the year</button></div>`);
    $('ryNo').onclick=closeOv;$('ryGo').onclick=()=>{closeOv();runYear.ok=true;runYear();runYear.ok=false;};return;}
  WP.startRun();save();tut('run');play();}
function showPrompt(){const S=G(),p=S.pending;if(!p)return;const j=S.jobs.find(x=>x.id===p.job);
  ov(`<p class="eyebrow">Week of ${WP.wc(S.cur+1)}</p><h2>${esc(p.title)}</h2><p>${esc(p.text)}</p>
    ${j&&WP.JT[j.t].pi&&j.notified!=null?`<p class="fine">Its customers have had their letters. Move it and they'll get new ones the week before the new date.</p>`:''}
    <div class="opts levels">${(p.opts||[]).map(o=>`<button type="button" class="btn lv" data-pc="${o.wk}"><b>Move it to the week of ${WP.wc(o.wk)}</b><small>${CLS_T[o.cls]}${o.risk>.05?`, ${f1(o.risk)} MW·wk at risk`:''}${j&&WP.lettersLate(j,o.wk)?'. Too late for letters: Guaranteed Standards payments':''}</small></button>`).join('')}
    ${p.keep?`<button type="button" class="btn lv" data-pc="keep"><b>${esc(p.keep)}</b><small>The regulator will hear about it.</small></button>`:''}
    ${p.defer?`<button type="button" class="btn lv" data-pc="defer"><b>Leave it for next year</b><small>It comes back more urgent, and the kit is more likely to fail meanwhile.</small></button>`:''}
    <button type="button" class="btn lv" data-pc="pick"><b>Choose a week myself</b><small>Pause and move it on the calendar.</small></button></div>`);
  $('ovCard').querySelectorAll('[data-pc]').forEach(b=>b.onclick=()=>{const c=b.dataset.pc;
    if(c==='pick'){WP.resolve('keep');if(j&&WP.movable(j)){if(p.not&&p.not.includes(j.wk)){WP.unplace(j);}sel=j.id;}save();closeOv();pause();toast('Paused. Tap a week on its row, then Carry on.');return;}
    WP.resolve(c);save();closeOv();play();});}
function goBtn(){const S=G();if(S.phase==='plan')runYear();else if(S.phase==='run'){if(S.pending)showPrompt();else if(timer)pause();else play();}else if(S.phase==='report')showReport();else showEnd();}

/* ---------- The report ---------- */
function letter(r){const R=r.R,bits=[];
  const g={A:'An excellent year. Blackout Canyon\'s maintenance programme is exactly where it should be, and customers barely noticed it happening.',B:'A good year. The work got done with only a little more risk than we would like.',C:'A satisfactory year, though we note some exposure that better planning could have avoided.',D:'We are concerned. Work was put off or carried out with the network exposed, and customers paid the price.',E:'This year falls well short of what we expect of a licensed network operator. We will be asking for an explanation.'}[r.grade];
  bits.push(g);
  if(R.faults)bits.push(`${R.faults} fault${R.faults===1?'':'s'} struck while the network was on reduced supply. Planned outages should leave enough backup for exactly that.`);
  if(R.gs12)bits.push('Customers were switched off without the 2 days\' notice the Guaranteed Standards require.');
  if(R.gs5)bits.push('Some customers waited more than 12 hours for their supply to come back.');
  if(r.connMissed)bits.push(`${r.connMissed} new customer${r.connMissed===1?'':'s'} did not get connected by the agreed date.`);
  if(r.treeMiss)bits.push('Tree cutting was left too late for the storm season.');
  if(r.missed3)bits.push('Essential work was put off. Deferring maintenance stores up risk for later years.');
  return bits.join(' ');}
function showReport(){const S=G(),r=S.report;if(!r)return;const s=r.sc,R=r.R,gsN=R.gs12+R.gs5+R.gs10;
  const rows=[['work','Work done',`${r.done} of ${r.n} jobs finished${r.def?`, ${r.def} left for next year`:''}${r.connMissed?`, ${r.connMissed} connection date${r.connMissed===1?'':'s'} missed`:''}`],
    ['cust','Customers',`${nf(R.ci)} off in faults, ${nf(R.ciP)} in planned interruptions (counted at half). ${f1(r.mpc)} minutes lost per customer`],
    ['risk','Risk carried',`${nf(R.mw)} MW·weeks of load at risk${R.faults?`, ${R.faults} fault${R.faults===1?'':'s'} while exposed`:', and no faults while exposed'}`],
    ['cost','Cost',`${money(R.spend)} of ${money(WP.BUDGET)}: cover ${money(R.cover)}, contractors ${money(R.contract)}, payments ${money(R.pay)}`],
    ['reg','Regulator',gsN?`${gsN} Guaranteed Standards failure${gsN===1?'':'s'}`:'No Guaranteed Standards failures']];
  const end=S.phase==='end';
  ov(`<div class="end-h"><span class="grade g-${r.grade}">${r.grade}</span><div><p class="eyebrow">${S.mode==='daily'?`Today's plan · ${fmtDay(S.day)}`:`Year ${r.year} of ${S.years}`}</p><h2>Year-end report</h2></div></div>
    <ul class="res">${rows.map(([k,n,d])=>`<li><span>${n}</span><b>${s[k]}</b><i class="gbar"><s class="${s[k]>=70?'ok':s[k]>=40?'warn':'alarm'}" style="width:${s[k]}%"></s></i><em>${esc(d)}</em></li>`).join('')}</ul>
    <h3>Guaranteed Standards</h3><table class="gst"><tr><td>Planned interruptions without 2 days' notice</td><td>${R.gs12}</td></tr><tr><td>Customers off more than 12 hours</td><td>${R.gs5}</td></tr><tr><td>Spurs off 4 or more times</td><td>${R.gs10}</td></tr><tr><td><b>Payments to customers</b></td><td><b>${pounds(R.pay)}</b></td></tr></table>
    <h3>From Ofgem</h3><blockquote class="letter">${esc(letter(r))}</blockquote>
    ${!end&&S.carry.length?`<p class="fine">${S.carry.length} job${S.carry.length===1?'':'s'} carr${S.carry.length===1?'ies':'y'} over to next year.</p>`:''}
    <div class="row"><button type="button" class="btn" id="repClose">Back to the calendar</button><button type="button" class="btn primary" id="repGo">${end?(S.mode==='daily'?'Your result':'Career verdict'):`Plan year ${r.year+1}`}</button></div>`);
  $('repClose').onclick=closeOv;$('repGo').onclick=()=>{if(end)showEnd();else{WP.nextYear();sel=null;save();closeOv();render();toast(`Year ${G().year}: ${G().jobs.length} jobs to plan.`);syncQuiet();}};
  tut('report');}
function showEnd(){const S=G(),h=S.hist,avg=h.reduce((t,x)=>t+x.avg,0)/h.length,g=WP.gradeOf(avg),stars=h.reduce((t,x)=>t+WP.starsOf(x.grade),0),sc=WP.careerScore(),daily=S.mode==='daily';
  const V={A:'Ofgem holds Blackout Canyon\'s outage planning up as an example to every network in the country.',B:'A solid record. The network is well maintained and customers hardly noticed the work.',C:'Ofgem is satisfied, just. There is room to plan the work more safely.',D:'Ofgem asks for a review of how Blackout Canyon plans its outages.',E:'Ofgem opens an investigation. Expect a lot of meetings.'};
  ov(`<div class="end-h"><span class="grade g-${g}">${g}</span><div><p class="eyebrow">${daily?`Today's plan · ${fmtDay(S.day)}`:`${S.years} years at Blackout Canyon`}</p><h2>${daily?'Your result':'The Ofgem verdict'}</h2></div></div>
    <p>${V[g]}</p>${daily?'':`<p class="stars">${'★'.repeat(stars)}${'☆'.repeat(S.years*3-stars)}<br><small>${stars} of ${S.years*3} stars</small></p>
    <table class="hist"><tr><th>Year</th>${h.map(x=>`<td>${x.year}</td>`).join('')}</tr><tr><th>Grade</th>${h.map(x=>`<td class="g-${x.grade}">${x.grade}</td>`).join('')}</tr></table>`}
    <p class="score-big"><small>${daily?'Score':'Career score'}</small><b>${nf(sc)}</b><span class="fine">Out of 10,000.</span></p>
    ${submitBox()}
    <div class="row"><button type="button" class="btn" id="eBack">Back to the calendar</button><button type="button" class="btn primary" id="eNew">${daily?'A five-year career':'New career'}</button></div>`);
  $('eBack').onclick=closeOv;$('eNew').onclick=()=>showNew();wireSubmit();
  const key=daily?'bestDaily':'best',b=bestGet(key);if(!b||sc>b.score)ls(key,JSON.stringify({score:sc,grade:g,stars,day:S.day||null}));}

/* ---------- Help, menu, new games ---------- */
function showHelp(){ov(`<h2>Watt Plan</h2>
  <p>You're the outage planner for Blackout Canyon. Every year brings a list of jobs: maintaining transformers, refurbishing lines, cutting trees, connecting new customers. Each job takes kit out of service. Give every job a start week so the work gets done, the customers stay on and the money lasts.</p>
  <ol><li><b>Tap a job, then a week</b> on its substation's row. The row shows where it could start: <b>green</b> is secure, <b>amber</b> means that if something else failed, some customers would go off, <b>red</b> means the network would be overloaded and control won't release the outage, and hatched isn't allowed.</li>
  <li><b>Mind the seasons.</b> Winter demand is high everywhere. On sunny summer days the solar farms at Shocking Place and Ohm No push power back up the network. No tree cutting in the nesting season (March to August), but it must be done before the storms (end of October). Only one crew in August, and nothing over Christmas.</li>
  <li><b>Watch your neighbours.</b> Two outages side by side weaken each other, because the 11 kV ties you'd lean on are already busy. Ampy Place and Watts This publish their own outages: dashed on the Steve Towers row.</li>
  <li><b>Book cover</b> where amber can't be avoided: flexibility (customers turn down), solar curtailment, or a mobile generator. It costs money from your ${money(WP.BUDGET)} budget, which also pays for contractor crews and any Guaranteed Standards payments.</li>
  <li><b>Run the year.</b> Faults, storms, cold snaps, heatwaves, overruns, contractors who pull out and customers who want connecting sooner. Pause any time to move jobs that haven't started.</li></ol>
  <h3>The Guaranteed Standards</h3><p class="fine">Planned interruptions need at least 2 days' notice, so letters go out the week before: miss it and pay £${WP.GS.pi[0]} a home and £${WP.GS.pi[1]} a business. Customers off for more than 12 hours after a fault get £${WP.GS.res[0]} (homes) or £${WP.GS.res[1]} (businesses), plus £${WP.GS.res12} for each further 12 hours. Customers off 4 or more times in a year for 3 hours or more get £${WP.GS.multi}. These are the GB amounts from April 2026; the game simplifies who qualifies.</p>
  <p class="fine">Your report card scores work done, customers, risk carried, cost and the regulator's view. ${G()&&G().mode==='daily'?'Today\'s plan is one year.':'A career is five years: anything you put off comes back more urgent.'} Close to how GB distribution networks plan outages, with some artistic licence.</p>
  <div class="row"><button type="button" class="btn primary" id="hGo">Got it</button></div>`);
  $('hGo').onclick=()=>{ls('seen','1');closeOv();};}
function showMenu(){const S=G(),L=syncGet(),b=bestGet('best');
  ov(`<h2>Watt Plan</h2><p class="fine">${S.mode==='daily'?`Today's plan (${fmtDay(S.day)})`:`Year ${S.year} of ${S.years}`}${b?` · your best career ${nf(b.score)}`:''}</p>
    <div class="menu">
      <button type="button" class="btn" id="mHelp">How to play</button>
      <button type="button" class="btn" id="mTut">Replay the tutorial</button>
      <button type="button" class="btn" id="mBoard">Scoreboard</button>
      <button type="button" class="btn" id="mNew">New game</button>
      <button type="button" class="btn" id="mAgain">Start again</button>
      <button type="button" class="btn" id="mQuit">Quit to the start page</button>
    </div>${syncBox()}
    <div class="row"><button type="button" class="btn primary" id="mClose">Back to the game</button></div>`);
  $('mClose').onclick=closeOv;$('mHelp').onclick=showHelp;$('mAgain').onclick=startAgain;$('mQuit').onclick=quitToStart;$('mBoard').onclick=()=>showBoard();$('mNew').onclick=()=>showNew();
  if(!$('start').hidden){$('mAgain').hidden=true;$('mQuit').hidden=true;}
  $('mTut').onclick=()=>{ls('tut',null);closeOv();if(G().year===1&&G().phase==='plan'){tutI=0;renderTut();}else showNew(true);};
  wireSync();}
function showNew(fromTut){const S=G(),inProg=started();
  ov(`<h2>New game</h2><p>${fromTut?'The tutorial runs in the first year of a new game. ':''}${inProg?`<b>Your current game (${S.mode==='daily'?'today\'s plan':'year '+S.year}) will be lost.</b>`:''}</p>
    <div class="levels"><button type="button" class="btn lv" id="nFree"><b>Five-year career</b><small>A new set of jobs every year. Put work off and it comes back worse.</small></button>
    <button type="button" class="btn lv" id="nDay"><b>Today's plan</b><small>One year, the same jobs and events for everyone today, with its own scoreboard.</small></button>
    ${gkNet()?'<button type="button" class="btn lv" id="nGk"><b>Five years on your Gatekeeper network</b><small>The transformers you uprated, your demand and Kilowatt Close if you built it.</small></button>':''}</div>
    <div class="row"><button type="button" class="btn" id="nNo">${inProg?'Keep playing':'Back'}</button></div>`);
  const go=(m,gk)=>{hideStart();if(fromTut)ls('tut',null);newGame(m,gk);ls('seen','1');closeOv();tutI=0;render();renderTut();syncQuiet();};
  $('nFree').onclick=()=>go('free');$('nDay').onclick=()=>go('daily');if($('nGk'))$('nGk').onclick=()=>go('free',true);$('nNo').onclick=closeOv;}
function newGame(mode,gk){stopTimer();sel=null;const d=todayUK();
  if(mode==='daily')WP.newState(daySeed(d),'daily',{day:d});else WP.newState(Date.now(),'free',gk?{gk:gkNet()}:{});save();}
function startAgain(){const S=G();
  ov(`<h2>Start again?</h2><p>Back to the start of ${S.mode==='daily'?'today\'s plan':'this career, year 1'}: the same jobs and events.${started()?' <b>Your progress will be lost.</b>':''}</p>
    <div class="row"><button type="button" class="btn" id="saNo">Keep playing</button><button type="button" class="btn primary" id="saGo">Start again</button></div>`);
  $('saNo').onclick=closeOv;$('saGo').onclick=()=>{stopTimer();sel=null;const g=S.gk?gkNet():null;WP.newState(S.seed,S.mode,{day:S.day,gk:g});save();closeOv();render();toast('Back to the start. Good luck.');};}
function quitToStart(){stopTimer();save();showStart();}

/* ---------- The start page ---------- */
const started=()=>{const S=G();return !!(S&&S.phase!=='end'&&(S.hist.length>0||S.phase!=='plan'||S.jobs.some(j=>j.wk!=null||j.def)));};
let gsMode='free',gsArm=false;
function showStart(){closeSheet();$('ov').hidden=true;stopTimer();$('coach').hidden=true;gsArm=false;if(G())gsMode=G().mode==='daily'?'daily':'free';
  $('start').hidden=false;document.documentElement.classList.add('gs-on');$('start').scrollTop=0;renderStart();fetchStartBoard();}
function hideStart(){$('start').hidden=true;document.documentElement.classList.remove('gs-on');$('gsWarn').hidden=true;gsArm=false;}
function renderStart(){const S=G(),go=started(),d=todayUK();
  $('gsDay').textContent=`${fmtDay(d)} · the same for everyone`;
  $('start').querySelectorAll('[data-gm]').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.gm===gsMode)));
  $('gsGkRow').hidden=!(gkNet()&&gsMode==='free');
  const c=$('gsCont');c.hidden=!go;
  if(go){const last=S.hist[S.hist.length-1];c.innerHTML=`<b>Your game</b><span>${S.mode==='daily'?`Today's plan (${fmtDay(S.day)})`:`Year ${S.year} of ${S.years}`}${S.phase==='run'?' · the year is under way':''}${last?` · last report ${last.grade}`:''}</span>`;}
  const cont=go&&gsMode===(S.mode==='daily'?'daily':'free')&&(S.mode!=='daily'||S.day===d);
  $('gsGo').firstChild.textContent=cont?(S.mode==='daily'?'Carry on with today\'s plan ':`Carry on: year ${S.year} `):gsArm==='new'?'Yes, start a new game ':gsMode==='daily'?'Plan today\'s year ':'Start a career ';
  $('gsNew').hidden=!cont;$('gsNew').textContent=gsArm?'Yes, start again':'New game';
  const b=bestGet(gsMode==='daily'?'bestDaily':'best');
  $('gsBest').innerHTML=b?`Your best ${gsMode==='daily'?'daily plan':'career'}: <b>${nf(b.score)}</b> · grade ${esc(b.grade)}`:gsMode==='daily'?'One year, one report card, up to 10,000 points.':'Five years, a report card each year. Up to 10,000 points.';}
function gsStart(fresh,learn){const S=G(),d=todayUK();if(learn)ls('tut',null);
  const reuse=!fresh&&S&&S.phase!=='end'&&(S.mode==='daily'?'daily':'free')===gsMode&&(gsMode!=='daily'||S.day===d)&&(started()||!(gsMode==='free'&&$('gsGk').checked!==!!S.gk));
  if(!reuse){newGame(gsMode,gsMode==='free'&&$('gsGk').checked);tutI=0;syncQuiet();}
  ls('seen','1');hideStart();render();
  const S2=G();if(S2.phase==='report'&&S2.report)showReport();else if(S2.phase==='end')showEnd();else if(S2.phase==='run'&&S2.pending)showPrompt();
  if(learn){tutI=0;}renderTut();}
function wireStart(){
  $('start').querySelectorAll('[data-gm]').forEach(t=>t.onclick=()=>{gsMode=t.dataset.gm;gsArm=false;$('gsWarn').hidden=true;renderStart();fetchStartBoard();});
  $('gsGo').onclick=()=>{const S=G(),cont=started()&&gsMode===(S.mode==='daily'?'daily':'free')&&(S.mode!=='daily'||S.day===todayUK());if(started()&&!cont){gsNewTry();return;}gsStart(false);};
  $('gsNew').onclick=gsNewTry;
  $('gsLearn').onclick=()=>{if(started()&&!gsArm){gsArm='learn';$('gsWarn').hidden=false;$('gsWarn').textContent='Learning to play starts a new game, and your current one will be lost. Tap again to go ahead.';renderStart();return;}gsStart(true,true);};
  $('gsHelp').onclick=showHelp;$('gsScore').onclick=()=>showBoard(gsMode==='daily'?'wp-daily-'+todayUK():'wp-free');$('gsSync').onclick=showMenu;}
function gsNewTry(){if(started()&&!gsArm){gsArm='new';$('gsWarn').hidden=false;$('gsWarn').textContent='Your current game will be lost. Tap again to start a new one.';renderStart();return;}gsStart(true);}
async function fetchStartBoard(){const key=gsMode==='daily'?'wp-daily-'+todayUK():'wp-free',el=$('gsBoard');
  $('gsBoardT').textContent=gsMode==='daily'?"Today's plan":'Five-year careers';el.innerHTML='<li class="gs-none">Loading…</li>';
  try{const r=await fetch(SCORE_URL+'?game=wp&mode='+encodeURIComponent(key));const j=await r.json();if((gsMode==='daily'?'wp-daily-'+todayUK():'wp-free')!==key)return;
    if(!j.ok||!(j.version>=33)){el.innerHTML='<li class="gs-none">The scoreboard is coming soon.</li>';return;}
    el.innerHTML=j.scores.length?j.scores.slice(0,5).map((x,i)=>`<li><i>${i+1}</i><span class="nm">${esc(x.name)}</span><span class="sc">${nf(x.score)}</span><span class="gr">${esc(x.grade)}</span></li>`).join(''):'<li class="gs-none">No scores yet. Be the first.</li>';}
  catch(e){el.innerHTML=`<li class="gs-none">${location.hostname.endsWith('wattsupelectricity.co.uk')?"Couldn't reach the scoreboard just now.":`The scoreboard works on the game's own website, ${HOME_HOST}.`}</li>`;}}

/* ---------- Scoreboard ---------- */
const modeKey=()=>G().mode==='daily'?'wp-daily-'+G().day:'wp-free';
let boardMode=null;
async function showBoard(m){boardMode=m||boardMode||modeKey();const d=todayUK(),tabs=[['wp-daily-'+d,"Today's plan"],['wp-free','Five-year careers']];
  if(G()&&G().mode==='daily'&&G().day!==d)tabs.unshift(['wp-daily-'+G().day,fmtDay(G().day)]);
  ov(`<h2>Scoreboard</h2><p class="fine">Up to 10,000 points: today's plan is one report card, a career the sum of five. Each player's best.</p>
    <div class="sync-tabs" role="group" aria-label="Board">${tabs.map(([k,t])=>`<button type="button" class="sync-t" data-bm="${k}" aria-pressed="${k===boardMode}">${t}</button>`).join('')}</div>
    <div id="boardBody"><p class="fine">Loading…</p></div>
    <div class="row"><button type="button" class="btn primary" id="bClose">Close</button></div>`);
  $('bClose').onclick=closeOv;$('ovCard').querySelectorAll('[data-bm]').forEach(b=>b.onclick=()=>showBoard(b.dataset.bm));
  const me=(syncGet()||{}).name||getName(),key=boardMode;
  try{const r=await fetch(SCORE_URL+'?game=wp&mode='+encodeURIComponent(key));const j=await r.json();if(key!==boardMode||!$('boardBody'))return;
    if(!j.ok||!(j.version>=33)){$('boardBody').innerHTML='<p class="fine">The Watt Plan scoreboard is coming soon.</p>';return;}
    $('boardBody').innerHTML=j.scores.length?`<table class="board-t"><tr><th>#</th><th>Name</th><th>Score</th><th>Grade</th></tr>${j.scores.map((x,i)=>`<tr class="${me&&x.name.toLowerCase()===me.toLowerCase()?'me':''}"><td>${i+1}</td><td class="nm">${esc(x.name)}</td><td>${nf(x.score)}</td><td>${esc(x.grade)}</td></tr>`).join('')}</table>`:'<p class="fine">No scores yet. Be the first.</p>';}
  catch(e){if($('boardBody'))$('boardBody').innerHTML=`<p class="fine">Couldn't reach the scoreboard. ${location.hostname.endsWith('wattsupelectricity.co.uk')?'Check your connection and try again.':`It works on the game's own website, ${HOME_HOST}.`}</p>`;}}
function getName(){try{return localStorage.getItem('fc-name')||'';}catch(e){return '';}}
function saveName(n){try{localStorage.setItem('fc-name',n);}catch(e){}}
const bestGet=k=>{try{return JSON.parse(ls(k||'best')||'null');}catch(e){return null;}};
const r13=s=>s.replace(/[a-z]/g,c=>String.fromCharCode((c.charCodeAt(0)-84)%26+97));
const BAD_SUB=r13('shpx,fuvg,phag,jnax,gjng,obyybpx,onfgneq,ovgpu,avtt,snttbg,ergneq,juber,fyhg,chffl,anmv,uvgyre,zbgures,nffubyr,nefrubyr,qvyqb,wvmm,fcnfgvp,oryyraq,abapr,cnrqb,crqb').split(',');
const BAD_TOK=r13('qvpx,pbpx,cevpx,nefr,nff,gvgf,gvg,cvff,penc,xabo,abo,encr,snt,cnxv,pbba,puvax,xvxr,genaal,fcnm,phz,cbea,frk,nany,cbb,gheq').split(',');
function rude(n){const s=n.toLowerCase().replace(/[@4]/g,'a').replace(/3/g,'e').replace(/[1!|]/g,'i').replace(/0/g,'o').replace(/[5$]/g,'s').replace(/7/g,'t');
  const flat=s.replace(/[^a-z]/g,'').replace(/scunthorpe|snigger|shiitake|shitake|penistone/g,'');if(BAD_SUB.some(w=>flat.includes(w)))return true;
  return s.split(/[^a-z]+/).some(t=>BAD_TOK.includes(t));}
function submitBox(){const d=G().submitted;
  return `<div class="submit"><label for="pName">Put your score on the scoreboard</label><div class="sub-row"><input id="pName" maxlength="20" autocomplete="nickname" placeholder="e.g. Sparky Sue" value="${esc(getName())}" ${d?'disabled':''}>
    <button type="button" class="btn primary" id="subBtn" ${d?'disabled':''}>${d?'Submitted':'Submit'}</button></div>
    <p class="fine ${d?'ok':''}" id="subMsg">${d?`Submitted. You're #${d.rank} of ${d.total}.`:''}</p><p class="fine"><button type="button" class="link" id="seeBoard">See the scoreboard</button></p></div>`;}
function wireSubmit(){const b=$('subBtn');if(b)b.onclick=submitScore;const sb=$('seeBoard');if(sb)sb.onclick=()=>showBoard(modeKey());}
async function submitScore(){const S=G(),inp=$('pName'),btn=$('subBtn'),msg=(t,c)=>{const m=$('subMsg');if(m){m.textContent=t;m.className='fine '+(c||'');}};
  const nm=inp.value.trim().replace(/\s+/g,' ').slice(0,20);if(nm.length<2||rude(nm)){msg('Please choose a different name: 2 to 20 letters or numbers, nothing rude.','err');inp.focus();return;}
  saveName(nm);btn.disabled=true;msg('Sending…');
  try{const r=await fetch(SCORE_URL,{method:'POST',body:JSON.stringify({game:'wp',site:location.hostname,name:nm,mode:modeKey(),seed:S.seed,gk:!!S.gk,years:S.hist.map(h=>h.sc)})});const j=await r.json();
    if(!j.ok){btn.disabled=false;msg(j.error==='name'?'Please choose a different name.':j.error==='site'?`Scores can only be saved on the game's own website, ${HOME_HOST}.`:!(j.version>=33)?'The Watt Plan scoreboard isn\'t switched on yet, so this score wasn\'t saved.':'The scoreboard didn\'t accept that score.','err');return;}
    S.submitted={rank:j.rank,total:j.total};save();inp.disabled=true;btn.textContent='Submitted';msg(`Submitted. You're #${j.rank} of ${j.total}${j.best>j.score?` (your best is ${nf(j.best)})`:''}.`,'ok');}
  catch(e){btn.disabled=false;msg(`Couldn't reach the scoreboard, so your score wasn't saved.${location.hostname.endsWith('wattsupelectricity.co.uk')?' Try again.':` It works on the game's own website, ${HOME_HOST}.`}`,'err');}}

/* ---------- Saving online: the same name and PIN as the other Watts Up games ---------- */
const SYNC_KEY='fc-sync';
function syncGet(){try{const v=JSON.parse(localStorage.getItem(SYNC_KEY)||'null');return v&&v.name&&/^\d{4}$/.test(v.pin)?v:null;}catch(e){return null;}}
function syncSet(v){try{if(v)localStorage.setItem(SYNC_KEY,JSON.stringify(v));else localStorage.removeItem(SYNC_KEY);}catch(e){}}
const SYNC_ERR={name:'Please choose a different name: 2 to 20 letters or numbers, nothing rude.',pin_format:'The PIN must be 4 digits.',
  pin:'That name is already saved with a different PIN. If it\'s yours, check the PIN. If not, pick another name.',locked:'Too many wrong PINs for that name. Try again in 15 minutes.',
  site:`Saving online only works on the game's own website, ${HOME_HOST}.`,net:'Couldn\'t reach the scoreboard. Check your connection and try again.',
  none:'Nothing is saved under that name. Check the spelling, or choose Save this game.',big:'This game is too big to save online.',
  old:'The scoreboard hasn\'t been updated for Watt Plan yet. Try again later.'};
let syncBusy=false,syncNote='',syncTab='';
async function syncGame(name,pin,intent){if(syncBusy)return{ok:false,error:'busy'};syncBusy=true;
  try{const b=bestGet('best'),S=G();const r=await fetch(SCORE_URL,{method:'POST',body:JSON.stringify({type:'career',intent:intent||'sync',game:'wp',site:location.hostname,name,pin,career:intent==='load'?{save:'',t:0,best:b}:{save:JSON.stringify(S),t:S.t||0,best:b}})});const j=await r.json();
    if(!j||!j.ok){const e=(j&&j.error)||'net';return{ok:false,error:SYNC_ERR[e]?e:'old',triesLeft:j&&j.triesLeft};}
    if(!(j.version>=33)||!j.career||!('save' in j.career))return{ok:false,error:'old'};
    syncSet({name:j.name,pin,at:Date.now()});const c=j.career;let loaded=false;
    if(c.best&&(!b||c.best.score>b.score))ls('best',JSON.stringify(c.best));
    if(c.save&&(intent==='load'||c.t>(S.t||0)+1000)){try{const g=JSON.parse(c.save);if(g&&g.v===SAVE_V&&g.year>=1){stopTimer();WP.S=g;ls('save',JSON.stringify(g));loaded=true;}}catch(e){}}
    return{ok:true,created:!!j.created,loaded,name:j.name};}
  catch(e){return{ok:false,error:'net'};}finally{syncBusy=false;}}
async function syncQuiet(){const L=syncGet();if(!L||!G())return null;const r=await syncGame(L.name,L.pin);
  if(r.ok){syncNote='';if(r.loaded){closeOv();closeSheet();render();toast(`Carried on from your other device: ${G().mode==='daily'?'today\'s plan':'year '+G().year}.`);}}
  else if(r.error==='pin'||r.error==='name'){syncSet(null);syncNote=`Saving stopped: the saved PIN no longer matches the name ${L.name}. Save online again from the menu.`;}
  else if(r.error!=='busy')syncNote=r.error==='net'?'Not saved online just now: couldn\'t reach the scoreboard. It will try again after the next year.':SYNC_ERR[r.error]||'';
  return r;}
function syncBox(){const L=syncGet(),note=`<p class="fine" id="syncMsg" role="status">${esc(syncNote)}</p>`;
  if(L)return `<div class="sync on"><h3>Saved online</h3><p class="fine">As <b>${esc(L.name)}</b>. Your game saves after every year. On another phone or computer, open the menu and load it with the same name and PIN.</p>
    <div class="sub-row"><button type="button" class="btn" id="syNow">Save now</button><button type="button" class="btn" id="syOff">Stop saving on this device</button></div>${note}</div>`;
  const ld=syncTab==='load';
  return `<div class="sync"><h3>Play on any device</h3><div class="sync-tabs" role="group"><button type="button" class="sync-t" data-sy="save" aria-pressed="${!ld}">Save this game</button><button type="button" class="sync-t" data-sy="load" aria-pressed="${ld}">Load a saved game</button></div>
    <p class="fine">${ld?'Saved a game on another device? Enter the same name and PIN to carry on here.':'Save it online with a name and a 4-digit PIN: the same name and PIN as your other Watts Up games.'}</p>
    <div class="sub-row sy"><input id="syName" maxlength="20" autocomplete="nickname" placeholder="Name" value="${esc(getName())}" aria-label="Name"><input id="syPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="PIN" aria-label="4-digit PIN"><button type="button" class="btn primary" id="syGo">${ld?'Load':'Save'}</button></div>${note}</div>`;}
function wireSync(){const q=s=>$('ovCard').querySelector(s);
  $('ovCard').querySelectorAll('[data-sy]').forEach(b=>b.onclick=()=>{syncTab=b.dataset.sy;syncNote='';showMenu();});
  if(q('#syNow'))q('#syNow').onclick=async()=>{syncNote='Saving…';const r=await syncQuiet();if(r&&r.ok)syncNote='Saved.';if(!$('ov').hidden)showMenu();};
  if(q('#syOff'))q('#syOff').onclick=()=>{syncSet(null);syncNote='This device no longer saves online. Your saved game is still there.';showMenu();};
  if(q('#syGo'))q('#syGo').onclick=async()=>{const n=q('#syName').value.trim(),p=q('#syPin').value.trim();
    if(n.length<2||rude(n)){syncNote=SYNC_ERR.name;showMenu();return;}if(!/^\d{4}$/.test(p)){syncNote=SYNC_ERR.pin_format;showMenu();return;}
    saveName(n);syncNote=syncTab==='load'?'Loading…':'Saving…';const m=$('syncMsg');if(m)m.textContent=syncNote;
    const r=await syncGame(n,p,syncTab==='load'?'load':'sync');
    syncNote=r.ok?(r.loaded?'Loaded.':r.created?'Saved. Use the same name and PIN on your other devices.':'Saved.'):(SYNC_ERR[r.error]||'')+(r.error==='pin'&&r.triesLeft!=null?` ${r.triesLeft} tries left.`:'');
    if(r.loaded){closeOv();render();toast(`Loaded: ${G().mode==='daily'?'today\'s plan':'year '+G().year}.`);return;}showMenu();};}

/* ---------- First-year tutorial ---------- */
const TUT=[
  {id:'jobs',t:'Welcome to Watt Plan. These are this year\'s jobs, and every one takes some kit out of service. Tap one to plan it.',el:'#jobs',on:'select',when:()=>!sel},
  {id:'place',t:'Its substation\'s row now shows where it could start. <b>Green</b>: secure. <b>Amber</b>: some customers would go off if something else failed. <b>Red</b>: overloaded. Hatched: not allowed. The yellow outline is the best week. Tap a week on the highlighted row.',el:'#calWrap',on:'place',when:()=>!!sel,low:1},
  {id:'season',t:'The strip above the calendar is the year: ❄️ winter peaks, 🐦 nesting season (no tree cutting), 🏖️ one crew in August, 🎄 the Christmas freeze. The bottom row counts crews: more than you have means paying a contractor.',el:'#calWrap',ok:true,low:1},
  {id:'cover',t:'Some jobs are amber whatever you do. Tap a bar on the calendar (or a job card) to open it, then book <b>cover</b>: flexibility, solar curtailment or a mobile generator. Try <b>Suggest cover</b>.',el:'#calWrap',on:'cover',ok:true},
  {id:'gs',t:'Jobs marked <b>✉</b> switch customers off for a day. Letters go out the week before, as the Guaranteed Standards require: at least 2 days\' notice, or £40 a home and £80 a business. A mobile generator avoids the interruption altogether.',el:'#jobs',ok:true},
  {id:'run',t:'Give every job a week (or leave some for next year), then press <b>Run the year</b>.',el:'#goBtn',on:'run'},
  {id:'pause',t:'The year plays out week by week. Watch the news here. Faults, storms and contractors will get in the way: <b>Pause</b> to move any job that hasn\'t started.',el:'#runBar',ok:true,low:1,when:()=>G().phase==='run'},
  {id:'report',t:'Your report card: five scores, a grade and a letter from Ofgem. Next year brings new jobs, plus anything you put off. Good luck.',el:'.res',ok:true,last:true,when:()=>!$('ov').hidden&&!!document.querySelector('.res')}];
let tutI=0,tutScrolled=-1;
const tutOn=()=>{const S=G();return S&&S.year===1&&!ls('tut')&&!!ls('seen')&&$('start').hidden;};
function tut(ev){if(!tutOn())return;const st=TUT[tutI];if(!st)return;if(st.on===ev)tutNext();else renderTut();}
function tutNext(){tutI++;if(!TUT[tutI])ls('tut','done');renderTut();}
function renderTut(){const el=$('coach');document.querySelectorAll('.tut-hl').forEach(x=>x.classList.remove('tut-hl'));
  if(!tutOn()||!TUT[tutI]){el.hidden=true;return;}
  const st=TUT[tutI];
  if(st.id==='run'&&G().phase!=='plan'){tutI++;return renderTut();}
  if((st.when&&!st.when())||(!$('ov').hidden&&st.id!=='report')||(!$('sheet').hidden&&st.id!=='cover')){el.hidden=true;return;}
  const t=document.querySelector(st.el);if(t)t.classList.add('tut-hl');
  el.innerHTML=`<p><span class="coach-n">${tutI+1}/${TUT.length}</span> ${st.t}</p><div class="coach-b"><button type="button" class="link" id="tSkip">Skip the tutorial</button>${st.ok?`<button type="button" class="btn sm primary" id="tOk">${st.last?'Done':'Got it'}</button>`:''}</div>`;
  el.classList.toggle('low',!!st.low);el.hidden=false;
  if(t&&t.scrollIntoView&&tutScrolled!==tutI&&st.el!=='#goBtn'&&st.el!=='.res'){tutScrolled=tutI;t.scrollIntoView({block:'center',behavior:'smooth'});}
  $('tSkip').onclick=()=>{ls('tut','done');renderTut();};const ok=$('tOk');if(ok)ok.onclick=()=>tutNext();}

/* ---------- Wiring ---------- */
function init(){
  if(!load()){const d=todayUK();WP.newState(daySeed(d),'daily',{day:d});}
  const S=G();if(S.phase==='run'&&!S.pending){/* reopened mid-year: stay paused */}
  $('cal').addEventListener('click',e=>{const b=e.target.closest('.jb[data-j]');if(b){const id=+b.dataset.j;if(sel&&sel===id){sel=null;render();return;}
      const j=G().jobs.find(x=>x.id===id);if(sel&&j&&j.site===G().jobs.find(x=>x.id===sel).site){/* tapping a bar on the row you're placing on: place at that week */}openJob(id);return;}
    const c=e.target.closest('.c[data-w]');if(!c)return;const w=+c.dataset.w,site=c.dataset.site;
    if(sel){const j=G().jobs.find(x=>x.id===sel);if(j&&site===j.site){doPlace(j,w);return;}if(j&&site!=='crew'){toast(`Tap a week on ${WP.siteName(j.site)}'s row.`);return;}}
    openWeek(w);});
  $('jobs').addEventListener('click',e=>{const c=e.target.closest('[data-jc]');if(!c)return;const id=+c.dataset.jc,j=G().jobs.find(x=>x.id===id);
    if(j&&j.wk==null&&!j.def&&canEdit())selectJob(id);else openJob(id);});
  document.querySelectorAll('[data-jf]').forEach(b=>b.onclick=()=>{jf=b.dataset.jf;renderJobs();});
  document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>scrollCalTo(+b.dataset.q+3));
  $('goBtn').onclick=goBtn;$('menuBtn').onclick=showMenu;$('jobsBtn').onclick=()=>$('jobsPanel').scrollIntoView({behavior:'smooth',block:'start'});
  $('pauseBtn').onclick=()=>{if(timer)pause();else if(G().pending)showPrompt();else play();};
  $('speedBtn').onclick=()=>{fast=!fast;if(timer)play();else renderRun();};
  $('againBtn').onclick=startAgain;$('quitBtn').onclick=quitToStart;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('sheet').hidden){closeSheet();renderTut();}else if(sel){sel=null;render();}}});
  wireStart();render();
  if(window.__WP_TEST&&window.__WP_NOSTART)return;
  showStart();
  if(location.hostname===HOME_HOST||location.hostname.endsWith('github.io'))syncQuiet();}
if(typeof window!=='undefined'&&window.__WP_TEST)window.__wp={WP,get S(){return WP.S;},render,renderCal,selectJob,doPlace,openJob,openWeek,runYear,play,pause,tick,showReport,showEnd,showStart,hideStart,gsStart,newGame,showPrompt,showMenu,showBoard,syncGame,stopTimer,get sel(){return sel;},get tutI(){return tutI;},planTotals};
init();
