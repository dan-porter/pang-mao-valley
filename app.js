/* The page: map, forces, game report and organiser desk. All campaign rules live in rules.js (PM). */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NS = 'http://www.w3.org/2000/svg';
const mk = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a || {}) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const KEY = 'pmv-site-1';
const VIEWS = ['map','forces','report','desk'];

let D = null, store = null, sel = 'caldera-centre', saveState = '', saveBad = false;
const side = () => ({p:'', f:750, su:[], lg:0, fv:[0,0], ms:[['',0,3],['',0,3]], t:{}, c:'m', zp:[0,0], sd:''});
const blankReport = () => ({i:PM.rid(), z:'', s:[side(), side()], code:''});
const blankJoin = () => ({i:PM.rid(), n:'', pts:'', t:[[0,'',''],[0,'',''],[0,'','']], code:''});
const blankBuy = () => ({cls:0, n:'', rec:0, prin:'', ab:'', from:'', err:[]});
/* The organiser: ok once the database has let them read the club password. */
let org = {user:null, ok:false, pass:'', msg:''}, remote = [], stopInbox = null, sending = '', toDrop = [], none = false;
/* What this person has typed. Kept in their browser only, and across page updates. */
let ui = {me:'', rep:blankReport(), ord:{i:PM.rid(), p:'', l:[], code:''}, join:blankJoin(), joining:false, buy:blankBuy(), inbox:[], paste:'', msg:'', pass:'', sent:{g:'', o:'', j:''}};
function keep() { try { localStorage.setItem(KEY, JSON.stringify(ui)); } catch (e) {} }

/* ---------- small helpers ---------- */
function flag(t) { const f = $('#flag'); f.hidden = !t; f.textContent = t || ''; }
const opt = (v, t, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(t)}</option>`;
const field = (label, html) => `<label class="f">${label}${html}</label>`;
const pick = (id, path, opts, num) => `<select id="${id}" data-set="${path}"${num ? ' data-num' : ''}>${opts}</select>`;
const tick = (id, path, on, label, val) => `<label class="ck"><input type="checkbox" id="${id}" data-tick="${path}"${val != null ? ` data-val="${val}"` : ''}${on ? ' checked' : ''}><span>${label}</span></label>`;
const setPath = (o, path, v) => { const k = path.split('.'), last = k.pop(); k.reduce((a, x) => a[x], o)[last] = v; };
const getPath = (o, path) => path.split('.').reduce((a, x) => a[x], o);
const badge = s => `<span class="st st-${s}">${PM.STATES[s]}</span>`;
const player = id => D.players.find(p => p.id === id);
const problems = c => (c.errors.length ? `<div class="box" role="alert"><ul class="sum">${c.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '')
 + (c.short.length ? `<div class="box soft"><ul class="sum">${c.short.map(e => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '');
const summary = c => c.lines.map(l => `<div><h4>${esc(l.head)}</h4>${l.notes.length ? `<ul class="sum">${l.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}</div>`).join('');
const codeBox = (code, id) => `<div class="f"><label for="${id}">Code</label><textarea id="${id}" class="code" readonly>${esc(code)}</textarea></div><div class="acts"><button class="btn q" data-copy="${id}">Copy code</button></div><p class="n" id="${id}-m" role="status">If sending doesn't work, message this code to your organiser.</p>`;
/* Send straight to the organiser, or make a code as a fallback. k: g game, o orders, j joining */
const sendBox = (k, make, off, code) => `<div class="row">${field('Club password', `<input id="pw-${k}" data-set="pass" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(ui.pass)}">`)}<button class="btn" data-do="send" data-kind="${k}"${off || sending ? ' disabled' : ''}>Send to organiser</button></div>
 ${ui.sent[k] ? `<div class="banner" role="status">${esc(ui.sent[k])}</div>` : ''}<div class="acts"><button class="btn q" data-do="${make}"${off ? ' disabled' : ''}>Get a code instead</button></div>${code ? codeBox(code, k + '-code') : ''}`;
const gone = what => { ui.sent[what] = ''; };
/* Redraw a section without losing the person's place in it. */
function draw(el, html) {
 const a = document.activeElement, id = a && el.contains(a) ? a.id : '', at = id && a.selectionStart != null ? [a.selectionStart, a.selectionEnd] : null;
 const open = [...el.querySelectorAll('details[open]')].map(d => d.id);
 el.innerHTML = html; open.forEach(i => { const d = document.getElementById(i); if (d) d.open = true; });
 if (id) { const b = document.getElementById(id); if (b) { b.focus({preventScroll:true}); if (at) try { b.setSelectionRange(...at); } catch (e) {} } }
}

/* ---------- saving ---------- */
let saving = false, again = false;
async function flush() {
 if (saving) { again = true; return; }
 saving = true; saveState = 'Saving'; saveBad = false; paintSave();
 try { const ids = toDrop; await store.save(PM.clone(D)); saveState = 'Saved'; toDrop = toDrop.filter(x => !ids.includes(x)); if (ids.length) store.drop(ids).catch(() => {}); }
 catch (e) { saveState = 'Not saved. Only organisers can make changes. ' + ((e && e.message) || ''); saveBad = true; }
 saving = false; paintSave(); if (again) { again = false; flush(); }
}
function paintSave() { const e = $('#saved'); if (e) { e.textContent = saveState; e.className = saveBad ? 'err' : 'n'; } }
function commit(next, undoable) {
 const prev = PM.clone(D), rev = (D.rev || 0) + 1; D = next; D.rev = rev;
 if (undoable) { undo = prev; store.saveUndo(prev).catch(() => {}); }
 flush();
 paint();
}
let undo = null;

/* ---------- map ---------- */
const ZV = {}; let mapOK = false, v_sel = null;
function layoutLabel(d,name){
 const sv=mk('svg',{width:10,height:10},document.body);sv.style.cssText='position:absolute;left:-9999px;top:0';
 const tm=mk('text',{'font-size':100,style:'font-family:var(--display)'},sv);tm.textContent=name;const em=(tm.getComputedTextLength()||name.length*48)/100;
 const p=mk('path',{d},sv),len=p.getTotalLength(),n=200,pts=[];
 for(let i=0;i<n;i++){const q=p.getPointAtLength(len*i/n);pts.push([q.x,q.y])}
 sv.remove();
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;pts.forEach(([x,y])=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)});
 const inside=(x,y)=>{let c=false;for(let i=0,j=n-1;i<n;j=i++){const a=pts[i],b=pts[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
 const dist=(x,y)=>{let m=1e9;for(let i=0,j=n-1;i<n;j=i++){const a=pts[j],b=pts[i],dx=b[0]-a[0],dy=b[1]-a[1];let t=((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1);t=Math.max(0,Math.min(1,t));m=Math.min(m,Math.hypot(x-(a[0]+t*dx),y-(a[1]+t*dy)))}return m};
 const step=Math.max(x1-x0,y1-y0)/60;
 for(const fs of [38,34,30,26,22,18,16]){
  const bh=Math.max(10,fs*.42),bw=Math.min(210,Math.max(110,fs*5.6)),W=Math.max(em*fs,bw)+22,top=-(bh*.3+fs*.8)-6,bot=bh*1.5+13;
  let best=null;
  for(let x=x0;x<=x1;x+=step)for(let y=y0;y<=y1;y+=step){
   let ok=true;
   for(const dx of[0,-W/2,W/2]){for(const dy of[(top+bot)/2,top,bot]){if(!inside(x+dx,y+dy)){ok=false;break}}if(!ok)break}
   if(ok){const r=dist(x,y);if(!best||r>best.r)best={x,y,r}}
  }
  if(best)return{x:best.x,y:best.y,fs,bw,bh};
 }
 const cx=(x0+x1)/2,cy=(y0+y1)/2;return{x:cx,y:cy,fs:16,bw:110,bh:10};
}

async function buildMap(){
 const svg=$('#map');
 try{
  const r=await fetch(D.map);if(!r.ok)throw new Error('map file '+r.status);
  const doc=new DOMParser().parseFromString(await r.text(),'image/svg+xml'),root=doc.documentElement;
  if(root.nodeName!=='svg')throw new Error('map is not an SVG');
  svg.setAttribute('viewBox',root.getAttribute('viewBox')||'0 0 1920 1080');
  svg.textContent='';
  const defs=mk('defs',{},svg),pat=mk('pattern',{id:'hatch',width:20,height:20,patternUnits:'userSpaceOnUse',patternTransform:'rotate(45)'},defs);
  mk('rect',{width:10,height:20,fill:'var(--L)','fill-opacity':.7},pat);mk('rect',{x:10,width:10,height:20,fill:'var(--T)','fill-opacity':.7},pat);
  const gp=mk('pattern',{id:'grid',width:80,height:80,patternUnits:'userSpaceOnUse'},defs);
  mk('path',{d:'M80 0H0V80',fill:'none',stroke:'#4dff7c','stroke-opacity':.13,'stroke-width':1.5},gp);
  const bg=mk('g',{class:'bgl'},svg);
  [...root.children].forEach(c=>{if(c.id!=='zones'&&!/^(script|style|defs)$/i.test(c.nodeName))bg.appendChild(document.importNode(c,true))});
  const vb=(root.getAttribute('viewBox')||'0 0 1920 1080').split(/[\s,]+/).map(Number);
  mk('rect',{x:vb[0],y:vb[1],width:vb[2],height:vb[3],fill:'url(#grid)','pointer-events':'none'},svg);
  const gz=mk('g',{},svg),missing=[];
  for(const k in ZV)delete ZV[k];
  D.zones.forEach(z=>{
   const src=root.querySelector('[id="'+z.svg+'"]');
   if(!src||!src.getAttribute('d')){missing.push(z.name);return}
   const d=src.getAttribute('d');
   const anc=root.querySelector('[id="anchor-'+z.id+'"]');
   const L=anc&&anc.getAttribute('cx')?{x:+anc.getAttribute('cx'),y:+anc.getAttribute('cy'),fs:26,bw:170,bh:11}:layoutLabel(d,z.name);
   const a={x:L.x,y:L.y},g=mk('g',{class:'zn',tabindex:0,role:'button'},gz),v={g,d,a};
   v.title=mk('title',{},g);
   v.shape=mk('path',{class:'shape',d},g);
   v.hatch=mk('path',{class:'hatch',d,fill:'url(#hatch)'},g);
   const fs=L.fs,bw=L.bw,bh=L.bh;
   v.name=mk('text',{x:a.x,y:a.y-bh*.3,'font-size':fs},g);
   const by=a.y+bh*.5;
   mk('rect',{class:'bk',x:a.x-bw/2,y:by,width:bw,height:bh},g);
   v.bl=mk('rect',{class:'bl',x:a.x-bw/2,y:by,width:bw/2,height:bh},g);
   v.br=mk('rect',{class:'br',x:a.x,y:by,width:bw/2,height:bh},g);
   mk('rect',{class:'mid',x:a.x-1,y:by-3,width:2,height:bh+6},g);
   g.addEventListener('click',()=>choose(z.id));
   g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(z.id)}});
   ZV[z.id]=v;
  });
  v_sel=mk('path',{class:'selbox',d:''},svg);
  mapOK=true;
  if(missing.length)flag('These zones have no matching shape in the map file: '+missing.join(', ')+'. Check the shape ids.',true);
 }catch(e){mapOK=false;svg.textContent='';flag('The map file could not be loaded ('+e.message+').',true)}
}

const zoneState = PM.zoneState;
const zoneLine = v => zoneState(v) + (v ? `, ${PM.zoneText(v)} of 10` : ', at 0');
const bonusText = b => [b.m && '1 Materiel', b.a && '1 Auxilia', b.r && '1 Renown', b.x && '1 Materiel or Auxilia'].filter(Boolean).join(', plus ');
const tug = v => `<i class="fl" style="width:${Math.max(0,-v)*5}%"></i><i class="fr" style="width:${Math.max(0,v)*5}%"></i><b></b>`;
function choose(id) { sel = id; paintMap(); }

function paintAssessment() {
 const el = $('#assess'); el.hidden = !D.over; if (!D.over) return;
 const a = PM.assess(D), row = (label, zones, cls) => `<div><h3 class="${cls}">${label}</h3><p>${zones.length ? zones.map(z => `${esc(z.name)}${cls ? ` <span class="n">${Math.abs(D.z[z.id])} of 10</span>` : ''}`).join('<br>') : 'None'}</p></div>`;
 el.innerHTML = `<h2>Final Strategic Assessment</h2><p class="al">${esc(a.lead)}</p>${a.lines.map(l => `<p>${esc(l)}</p>`).join('')}<div class="az">${row('Loyalist', a.L, 'sL')}${row('Traitor', a.T, 'sT')}${row('Contested', a.C, '')}</div>${a.legend ? `<p>Legend of the Valley: <b>${esc(a.legend)}</b>.</p>` : ''}`;
}
function paintMap() {
 paintAssessment();
 const c = {L:0,T:0,C:0}; let sum = 0;
 D.zones.forEach(z => { const v = D.z[z.id]; sum += v; c[Math.abs(v) < 3 ? 'C' : v < 0 ? 'L' : 'T']++; });
 $('#bLs').textContent = `${c.L} of ${D.zones.length} zones`; $('#bTs').textContent = `${c.T} of ${D.zones.length} zones${c.C ? `, ${c.C} contested` : ''}`;
 $('#bt').innerHTML = tug(sum / D.zones.length);
 const z = D.zones.find(z => z.id === sel) || D.zones[0], v = D.z[z.id];
 $('#hud').innerHTML = `<div class="hn">${esc(z.name)}</div><div class="tug">${tug(v)}</div><div class="hs">${zoneLine(v)}</div><div class="hf"><span>Bonus: ${bonusText(z.bonus)}</span></div>`;
 $('#detail').innerHTML = `<h2>${esc(z.name)}</h2><div class="tug">${tug(v)}</div><div class="ends"><span>Loyalist 10</span><span>Traitor 10</span></div><div class="state">${zoneLine(v)}</div><p style="margin:0">Fighting here earns ${bonusText(z.bonus)}.</p><h3>Zone history</h3><ul class="feed">${D.log.filter(l => l.zone === z.id).map(l => `<li><em>Turn ${esc(l.turn)}</em> ${esc(l.text)}</li>`).join('') || '<li><em>No battles here yet.</em></li>'}</ul>`;
 draw($('#zlist'), D.zones.map(q => `<button class="zrow" id="zr-${esc(q.id)}" data-zone="${esc(q.id)}" aria-current="${q.id === z.id}"><span class="zname"><span>${esc(q.name)}</span><span>${zoneState(D.z[q.id])}</span></span><span class="tug sm">${tug(D.z[q.id])}</span></button>`).join(''));
 $('#feed').innerHTML = D.log.slice(0, 12).map(l => `<li><em>Turn ${esc(l.turn)}</em><br>${esc(l.text)}</li>`).join('') || '<li><em>Nothing has happened yet.</em></li>';
 if (!mapOK) return;
 D.zones.forEach(q => {
  const g = ZV[q.id]; if (!g) return;
  const v = D.z[q.id], a = Math.abs(v), cont = a < 3, s = v < 0 ? 'L' : 'T';
  g.shape.style.fill = cont ? 'var(--zone)' : `var(--${s})`; g.shape.style.stroke = cont ? 'var(--g)' : `var(--${s})`;
  g.g.style.setProperty('--glow', cont ? 'var(--g)' : `var(--${s})`);
  g.shape.style.fillOpacity = cont ? 1 : (.25 + .045*a).toFixed(2); g.hatch.style.opacity = cont ? 1 : 0;
  g.name.textContent = q.name;
  g.bl.style.transform = `scaleX(${Math.max(0,-v)/10})`; g.br.style.transform = `scaleX(${Math.max(0,v)/10})`;
  const t = `${q.name}: ${zoneLine(v)}`; g.title.textContent = t; g.g.setAttribute('aria-label', t);
 });
 v_sel.setAttribute('d', ZV[z.id] ? ZV[z.id].d : '');
}

/* ---------- forces ---------- */
function paintForces() {
 const rows = [...D.players].sort((a, b) => PM.legend(b) - PM.legend(a)).map(p => `<tr><td>${esc(p.name)}</td><td>${p.res.m}</td><td>${p.res.a}</td><td>${p.res.r}</td><td>${p.titans.filter(t => t.state === 'ok').length}/${p.titans.length}</td><td>${PM.legend(p)}</td></tr>`).join('');
 let mine = '';
 if (D.used.includes(ui.join.i)) { ui.me = 'p' + ui.join.i; ui.join = blankJoin(); ui.joining = false; ui.msg = 'You have joined the campaign.'; gone('j'); }
 const p0 = player(ui.me);
 if (ui.joining) mine = joinForm();
 else if (p0) {
  if (ui.ord.p !== p0.id) ui.ord = {i:PM.rid(), p:p0.id, l:[], code:''};
  if (D.used.includes(ui.ord.i)) { ui.ord = {i:PM.rid(), p:p0.id, l:[], code:''}; ui.msg = 'Your last orders were approved.'; gone('o'); }
  const c = PM.applyOrders(D, {...ui.ord, l:ui.ord.l}), p = ui.ord.l.length ? c.D.players.find(x => x.id === p0.id) : p0;
  mine = `<div class="pan"><h3>${esc(p.name)}</h3><div class="res">${['m','a','r'].map(k => `<span><b>${p.res[k]}</b>${PM.RES[k]}</span>`).join('')}</div>${ui.ord.l.length ? '<p class="n">These figures include the orders below.</p>' : ''}${ui.msg ? `<p role="status">${esc(ui.msg)}</p>` : ''}</div>
  <div class="cards">${p.titans.map(t => titanCard(p, t)).join('')}</div>
  ${buyForm(p)}
  ${ui.ord.l.length ? `<div class="pan" id="orders"><h3>Your orders</h3>${summary(c)}${problems(c)}<div class="acts"><button class="btn q" data-do="oundo">Remove last order</button><button class="btn q" data-do="oclear">Clear orders</button></div>${sendBox('o', 'ocode', c.errors.length, ui.ord.code)}</div>` : ''}`;
 }
 draw($('#v-forces'), `<div class="pan"><h2>Standings</h2>${rows ? `<div class="scroll"><table class="tb"><thead><tr><th>Player</th><th>Mat.</th><th>Aux.</th><th>Ren.</th><th>Ready</th><th>Legend</th></tr></thead><tbody>${rows}</tbody></table></div><p class="n">Legend adds each player's best single-game Renown from every turn. Ready counts Sound Titans.</p>` : '<p>No players have joined yet.</p>'}</div>
 <div class="pan"><h2>Your roster</h2><div class="row">${field('Player', `<select id="me">${opt('', 'Choose your name', ui.me)}${D.players.map(p => opt(p.id, p.name, ui.me)).join('')}</select>`)}<button class="btn q" data-do="join">${ui.joining ? 'Cancel' : 'Join the campaign'}</button></div></div>${mine}`);
}
function titanCard(p, t) {
 const cost = PM.restoreCost(t), id = `t-${t.id}`, a = [], verb = {dam:'Repair', crip:'Repair', wreck:'Rebuild', lost:'Replace'}[t.state];
 const b = (act, text, off) => a.push(`<button class="btn q" data-ord="${act}" data-t="${esc(t.id)}"${off ? ' disabled' : ''}>${text}</button>`);
 if (t.state !== 'ok') {
  b('r0', `${verb}: ${PM.list(cost)}`);
  if (!p.crew) b('r1', `${verb} with Auxilia crew: ${PM.list({...cost, m:cost.m-1, a:1})}`);
  if (['dam','crip'].includes(t.state)) b('f', 'Favour repair: 2 Renown');
  if (t.state === 'wreck' && PM.needsNet(p)) b('n', 'Safety net: return free as Crippled');
 }
 if (PM.CAN_FIGHT.includes(t.state)) b('w', 'Swap a weapon: 1 Materiel');
 const learn = t.state !== 'lost' && t.abil.length < 2 && !p.abilTurn;
 return `<article class="card"><header><h4>${esc(t.name)}</h4>${badge(t.state)}</header><p>${PM.CLASSES[t.cls].n}${t.prin ? `<br><span class="n">Princeps ${esc(t.prin)}${t.state === 'lost' ? (t.surv ? ', survived' : ', killed') : ''}</span>` : ''}</p>
 ${t.abil.length ? `<ul class="sum">${t.abil.map(k => `<li>${PM.ABILITIES[k].n}${k === 5 && t.stub ? ' (used)' : ''}<br><span class="n">${esc(PM.ABILITIES[k].t)}</span></li>`).join('')}</ul>` : ''}
 <div class="acts">${a.join('')}</div>
 ${learn ? field(`New ability: ${PM.abilityCost(t)} Renown`, `<select id="${id}-ab" data-learn="${esc(t.id)}">${opt('', 'Choose an ability', '')}${PM.ABILITIES.map((x, k) => t.abil.includes(k) ? '' : opt(k, `${x.n}: ${x.t}`, '')).join('')}</select>`) : ''}
 ${field(t.state === 'lost' && !t.surv ? 'New Princeps, after replacing' : 'Princeps name', `<input id="${id}-pr" data-prin="${esc(t.id)}" maxlength="40" value="${esc(t.prin)}"${t.state === 'lost' ? ' disabled' : ''}>`)}</article>`;
}
/* p is the player with any orders waiting below already counted. */
function buyForm(p) {
 if (p.bought) return `<div class="pan" id="buy"><h3>Add a Titan</h3><p>${esc(p.name)} has added a Titan this campaign turn. The next can join next turn.</p></div>`;
 const b = ui.buy, sv = PM.survivors(p), cost = {...PM.buyCost(b.cls), r:PM.RECRUITS[b.rec].r};
 return `<div class="pan" id="buy"><h3>Add a Titan</h3><p class="n">One new Titan per campaign turn. Your roster can grow past ${PM.START_POINTS.toLocaleString('en-GB')} points.</p>
 <div class="row">${field('Class', pick('b-c', 'buy.cls', PM.CLASSES.map((x, i) => opt(i, `${x.n}: ${PM.list(PM.buyCost(i))}`, b.cls)).join(''), 1))}${field('Titan name', `<input id="b-n" data-set="buy.n" maxlength="40" value="${esc(b.n)}">`)}</div>
 <div class="row">${field('Princeps', pick('b-r', 'buy.rec', PM.RECRUITS.map((x, i) => i === 2 && !sv.length && b.rec !== 2 ? '' : opt(i, `${x.n}: ${x.r ? PM.amount(x.r, 'r') : 'free'}`, b.rec)).join(''), 1))}
 ${b.rec === 2 ? field('Who takes command', pick('b-f', 'buy.from', opt('', 'Choose a survivor', b.from) + sv.map(t => opt(t.id, `${t.prin || 'Princeps'}, from ${t.name}`, b.from)).join(''))) : field('Princeps name', `<input id="b-p" data-set="buy.prin" maxlength="40" value="${esc(b.prin)}">`)}</div>
 ${b.rec === 1 ? field('Veteran\'s ability', pick('b-a', 'buy.ab', opt('', 'Choose an ability', b.ab) + PM.ABILITIES.map((x, i) => opt(i, `${x.n}: ${x.t}`, b.ab)).join(''))) : ''}
 ${b.err.length ? problems({errors:b.err, short:[]}) : ''}<div class="acts"><button class="btn q" data-do="buy">Add to your orders: ${PM.list(cost)}</button></div></div>`;
}
const joinCode = j => ({k:'j', i:j.i, n:j.n.trim(), pts:Math.round(+j.pts) || 0, t:j.t});
function joinForm() {
 const j = ui.join, c = PM.applyJoin(D, joinCode(j));
 return `<div class="pan"><h3>Join the campaign</h3><div class="row">${field('Your name', `<input id="j-n" data-set="join.n" maxlength="40" value="${esc(j.n)}">`)}${field(`Roster points, up to ${PM.START_POINTS.toLocaleString('en-GB')}`, `<input id="j-pts" type="number" inputmode="numeric" min="1" max="${PM.START_POINTS}" step="5" data-set="join.pts" data-num value="${esc(j.pts ?? '')}">`)}</div><p class="n">Add up your Titans and their weapons.</p>
 <h4>Your Titans</h4>${j.t.map((t, k) => `<div class="card"><div class="row">${field('Class', pick(`j-c${k}`, `join.t.${k}.0`, PM.CLASSES.map((x, i) => opt(i, x.n, t[0])).join(''), 1))}${field('Titan name', `<input id="j-t${k}" data-set="join.t.${k}.1" maxlength="40" value="${esc(t[1])}">`)}${field('Princeps', `<input id="j-p${k}" data-set="join.t.${k}.2" maxlength="40" value="${esc(t[2])}">`)}<button class="btn q" data-do="jdel" data-k="${k}">Remove</button></div></div>`).join('')}
 <div class="acts"><button class="btn q" data-do="jadd">Add a Titan</button></div>${j.tried ? problems(c) : ''}
 ${sendBox('j', 'jcode', false, j.code)}</div>`;
}

/* ---------- game report ---------- */
const worth = foe => { const p = player(foe.p); return Math.max(1, ...Object.keys(foe.t).filter(k => foe.t[k][0]).map(k => p && p.titans.find(t => t.id === k)).filter(Boolean).map(PM.bounty)); };
function gameOf(r) {
 return {k:'g', i:r.i, z:r.z === '' ? -1 : +r.z, s:r.s.map(s => ({p:s.p, f:Math.round(+s.f) || 0, su:s.su, lg:s.lg, fv:s.fv, ms:s.ms.map(m => [m[0] === '' ? -1 : +m[0], m[1], m[0] === PM.HEADHUNTER ? m[2] : 0]),
  t:Object.keys(s.t).filter(k => s.t[k][0]).map(k => [k, s.t[k][0], s.t[k][1]]), c:s.c, zp:s.zp, sd:s.sd || ''}))};
}
function sidePanel(r, i) {
 const s = r.s[i], p = player(s.p), w = `rep.s.${i}`, id = `g${i}`, z = r.z === '' ? null : D.zones[r.z];
 const head = `<h3>${p ? esc(p.name) : `Player ${i+1}`}</h3>${field('Player', pick(`${id}-p`, `${w}.p`, opt('', 'Choose a player', s.p) + D.players.map(q => opt(q.id, q.name, s.p)).join('')))}`;
 if (!p) return `<div class="pan">${head}</div>`;
 const fc = PM.forceCost(+s.f || 0), sup = s.su.reduce((n, k) => n + PM.SUPPORT[k].c, 0), left = 3 - s.zp[0] - s.zp[1];
 const nums = (max, cur, f) => Array.from({length:max+1}, (_, n) => opt(n, f(n), cur)).join('');
 const ms = s.ms.map((m, k) => {
  const M = m[0] === '' ? null : PM.MISSIONS[m[0]], hh = m[0] === PM.HEADHUNTER, steps = M ? (hh ? [0, m[2]] : M.steps) : [];
  return `<div class="card">${field(`Mission ${k+1}`, pick(`${id}-m${k}`, `${w}.ms.${k}.0`, opt('', 'Choose a mission', m[0]) + ['m','a','r'].map(q => `<optgroup label="${PM.RES[q]}">${PM.MISSIONS.map((x, n) => x.res === q ? opt(n, `${x.n} (${x.tier})`, m[0]) : '').join('')}</optgroup>`).join(''), 1))}
  ${M ? `<p class="n">${esc(M.goal)}</p>${hh ? field('Full reward for this target', pick(`${id}-w${k}`, `${w}.ms.${k}.2`, [1,2,3,4].map(n => opt(n, PM.amount(n,'r'), m[2])).join(''), 1)) : ''}${field('Reward claimed', pick(`${id}-c${k}`, `${w}.ms.${k}.1`, steps.map(n => opt(n, n ? PM.amount(n, M.res) : 'Nothing', m[1])).join(''), 1))}` : ''}</div>`; }).join('');
 const ts = p.titans.map(t => { const x = s.t[t.id] || ['', 0]; return `<div class="line"><span>${esc(t.name)} <span class="n">${PM.CLASSES[t.cls].n}${t.state === 'ok' ? '' : `, ${PM.STATES[t.state]} before`}</span></span><select id="${id}-t${esc(t.id)}" data-titan="${i}" data-t="${esc(t.id)}" aria-label="${esc(t.name)} after the battle" style="width:170px">${opt('', 'Not fielded', x[0])}${Object.keys(PM.STATES).map(k => opt(k, PM.STATES[k], x[0])).join('')}</select></div>${x[0] === 'lost' ? tick(`${id}-sv${t.id}`, 'surv', x[1], `${esc(t.prin || 'Its Princeps')} survived (D6 roll of 4+)`, `${i}.${t.id}`) : ''}`; }).join('');
 return `<div class="pan${PM.SIDE[s.sd] ? ' b' + s.sd : ''}">${head}
 <h4>Before the battle</h4><div class="row">${field('Points fielded', `<input id="${id}-f" type="number" inputmode="numeric" min="1" step="5" data-set="${w}.f" data-num value="${esc(s.f)}">`)}<p class="n">${fc ? `Costs ${PM.amount(fc,'m')}.` : 'Free, up to 750 points.'}</p></div>
 ${tick(`${id}-fv0`, `${w}.fv.0`, s.fv[0], 'Paid 1 Renown for a new mission hand')}${tick(`${id}-fv1`, `${w}.fv.1`, s.fv[1], 'Paid 1 Renown to choose the zone')}${tick(`${id}-lg`, `${w}.lg`, s.lg, 'Used Titan Legion rules')}
 <details id="${id}-sup" class="card"${s.su.length ? ' open' : ''}><summary>Battle support: ${s.su.length ? `${sup} Auxilia${r.s[1-i].lg ? ', less 1 free' : ''}` : 'none'}</summary>${PM.SUPPORT.map((x, k) => tick(`${id}-su${k}`, `${w}.su`, s.su.includes(k), `${x.n} (${x.c})`, k)).join('')}</details>
 <h4>Missions</h4>${ms}
 <h4>Titans after the battle</h4><p class="n">Destroyed: Catastrophic Damage 1-7 is Wrecked, 8-9 is Wrecked on a D6 roll of 4+, and 10+ is Lost.</p>${ts || '<p>This player has no Titans on their roster.</p>'}
 ${z && z.bonus.x ? `<h4>Zone bonus</h4>${field('Take 1', pick(`${id}-b`, `${w}.c`, opt('m','Materiel',s.c) + opt('a','Auxilia',s.c)))}` : ''}
 <h4>Zone control</h4><p class="n">Buy up to 3 points for either side. Decide in secret, then enter both.</p><div class="row">${field('Points count for', pick(`${id}-sd`, `${w}.sd`, opt('', 'Choose a side', s.sd) + opt('L', 'Loyalist', s.sd) + opt('T', 'Traitor', s.sd)))}${field('With Auxilia', pick(`${id}-z0`, `${w}.zp.0`, nums(Math.min(3, s.zp[0]+left), s.zp[0], n => n ? `${n} point${n > 1 ? 's' : ''}: ${n} Auxilia` : 'None'), 1))}${field('With Materiel', pick(`${id}-z1`, `${w}.zp.1`, nums(Math.min(3, s.zp[1]+left), s.zp[1], n => n ? `${n} point${n > 1 ? 's' : ''}: ${n*2} Materiel` : 'None'), 1))}</div></div>`;
}
function paintReport() {
 const r = ui.rep, ready = r.z !== '' && r.s.every(s => player(s.p));
 if (D.used.includes(r.i)) { ui.rep = blankReport(); ui.rep.done = true; gone('g'); keep(); return paintReport(); }
 const c = ready ? PM.applyGame(D, gameOf(r)) : null;
 draw($('#v-report'), `<div class="head"><h2>Report a game</h2><p class="lead">One player fills this in at the table for both players, then sends it to the organiser.</p></div>
 ${r.done ? '<div class="banner" role="status">Your last report was approved. This is a new one.</div>' : ''}
 <div class="pan">${field('Zone', pick('g-z', 'rep.z', opt('', 'Choose the zone you fought in', r.z) + D.zones.map((z, i) => opt(i, `${z.name} (${bonusText(z.bonus)})`, r.z)).join('')))}</div>
 <div class="two">${sidePanel(r, 0)}${sidePanel(r, 1)}</div>
 <div class="pan" id="check"><h3>Check and send</h3>${c ? (c.errors.length ? problems({errors:c.errors, short:[]}) : `<div class="two">${summary(c).replace(/<div>/g, '<div class="card">')}</div>${problems(c)}${c.short.length ? '<p class="n">That\'s fine if an earlier report is still waiting for approval.</p>' : ''}`) : '<p>Choose the zone and both players to begin.</p>'}
 ${sendBox('g', 'gcode', !c || c.errors.length, r.code)}<div class="acts"><button class="btn warn" data-do="gclear">Clear the form</button></div></div>`);
}

/* ---------- organiser desk ---------- */
/* Sent reports first, then pasted codes. A corrected version of the same report replaces the earlier one. */
function waitingList() {
 const list = [], by = {};
 for (const x of [...remote, ...ui.inbox.map(code => ({code}))]) {
  let o = null, err = ''; try { o = PM.decode(x.code); } catch (e) { err = e.message; }
  const key = o ? o.i : 'x' + x.code.slice(0, 60); let it = by['k' + key];
  if (it) { it.newer = it.newer || it.code !== x.code; Object.assign(it, {code:x.code, o, err}); } else list.push(it = by['k' + key] = {key, code:x.code, o, err, ids:[]});
  if (x.id) it.ids.push(x.id);
 }
 return list;
}
const tryApply = o => { try { return PM.apply(D, o); } catch (e) { return {D, lines:[], short:[], errors:['This report could not be read.']}; } };
const discard = it => { ui.inbox = ui.inbox.filter(c => { try { return PM.decode(c).i !== it.key; } catch (e) { return c !== it.code; } }); };
function signInPan() {
 return `<div class="pan"><h2>Organiser desk</h2><p>${org.user ? `You're signed in as ${esc(org.user.email || 'someone else')}, which isn't the organiser's account.` : 'This page is for the campaign organiser. Players don\'t need to sign in.'}</p>${org.msg ? `<div class="box" role="alert">${esc(org.msg)}</div>` : ''}<div class="acts">${org.user ? '<button class="btn" data-do="signout">Sign out</button>' : '<button class="btn" data-do="signin">Sign in with Google</button>'}</div></div>`;
}
function paintDesk() {
 if (!org.ok) { draw($('#v-desk'), signInPan()); return; }
 const over = D.ends <= PM.ymd(new Date());
 let first = true;
 const inbox = waitingList().map(({key, code, o, err, newer}) => {
  const k = esc(key);
  if (!o) return `<div class="card"><h4>Unreadable code</h4><p class="code n">${esc(code.slice(0, 40))}...</p><div class="box">${esc(err)}</div><div class="acts"><button class="btn q" data-do="drop" data-k="${k}">Remove</button></div></div>`;
  const c = tryApply(o), title = {g:'Game report', o:'Orders', j:'New player'}[o.k], now = first; if (!c.errors.length) first = false;
  return `<div class="card"><h4>${title}</h4>${newer ? '<p class="n">Sent more than once. This is the latest version.</p>' : ''}${summary(c)}${problems(c)}${c.short.length && !c.errors.length ? '<p class="n">Check for an earlier report first. Approving anyway takes resources down to 0, never below.</p>' : ''}<div class="acts"><button class="btn${c.short.length || !now ? ' q' : ''}" data-do="approve" data-k="${k}"${c.errors.length ? ' disabled' : ''}>${c.short.length ? 'Approve anyway' : 'Approve'}</button><button class="btn q" data-do="drop" data-k="${k}">Remove</button></div></div>`; }).join('');
 const num = (id, path, v, min, max) => `<input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" data-ed="${path}" data-num value="${v}">`;
 const edit = D.players.map((p, i) => `<details class="pan" id="e-${esc(p.id)}"><summary>${esc(p.name)}</summary>
  <div class="row">${field('Name', `<input id="e${i}-n" data-ed="players.${i}.name" maxlength="40" value="${esc(p.name)}">`)}${['m','a','r'].map(k => field(PM.RES[k], num(`e${i}-${k}`, `players.${i}.res.${k}`, p.res[k], 0, 999))).join('')}${field('Legend, past turns', num(`e${i}-s`, `players.${i}.score`, p.score, 0, 999))}${field('Legend, this turn', num(`e${i}-b`, `players.${i}.best`, p.best, 0, 99))}</div>
  ${p.titans.map((t, k) => { const q = `players.${i}.titans.${k}`, d = `e${i}-${k}`; return `<div class="card"><div class="row">${field('Titan', `<input id="${d}n" data-ed="${q}.name" maxlength="40" value="${esc(t.name)}">`)}${field('Class', `<select id="${d}c" data-ed="${q}.cls" data-num>${PM.CLASSES.map((x, n) => opt(n, x.n, t.cls)).join('')}</select>`)}${field('State', `<select id="${d}s" data-ed="${q}.state">${Object.keys(PM.STATES).map(x => opt(x, PM.STATES[x], t.state)).join('')}</select>`)}${field('Princeps', `<input id="${d}p" data-ed="${q}.prin" maxlength="40" value="${esc(t.prin)}">`)}${[0,1].map(n => field(`Ability ${n+1}`, `<select id="${d}a${n}" data-abil="${i}.${k}.${n}">${opt('', 'None', t.abil[n] ?? '')}${PM.ABILITIES.map((x, m) => opt(m, x.n, t.abil[n] ?? '')).join('')}</select>`)).join('')}</div><div class="acts"><button class="btn warn" data-do="tdel" data-sure="Remove for good?" data-p="${i}" data-k="${k}">Remove Titan</button></div></div>`; }).join('')}
  <div class="acts"><button class="btn q" data-do="tadd" data-p="${i}">Add a Titan</button><button class="btn warn" data-do="pdel" data-sure="Remove for good?" data-p="${i}">Remove player</button></div></details>`).join('');
 draw($('#v-desk'), `<div class="line" style="border:0;padding:0"><h2>Organiser desk</h2><span id="saved" class="${saveBad ? 'err' : 'n'}" role="status">${esc(saveState)}</span></div>
 ${org.pass ? '' : '<div class="banner">Set a club password below. Until you do, players can\'t send you anything.</div>'}
 ${D.sample ? '<div class="pan"><h3>This is sample data</h3><p>Try things out here. When you\'re ready, start the real campaign: it clears the sample players, zones and history.</p><div class="acts"><button class="btn" data-do="fresh" data-sure="Clear the sample and start?">Start the real campaign</button></div></div>' : ''}
 <div class="two"><div class="pan"><h3>Waiting for approval</h3>${ui.dmsg ? `<p role="status">${esc(ui.dmsg)}</p>` : ''}${inbox || '<p>Nothing is waiting. New reports appear here by themselves.</p>'}<div class="acts"><button class="btn q" data-do="undo"${undo ? '' : ' disabled'}>Undo last change</button></div>
 <details id="d-p" class="card"><summary>Paste a code instead</summary>${field('Paste one or more codes. Whole chat messages are fine.', `<textarea id="paste" data-set="paste">${esc(ui.paste)}</textarea>`)}<div class="acts"><button class="btn q" data-do="check">Check codes</button></div></details></div>
 <div class="pan">${D.over ? `<h3>The campaign has ended</h3><p>The Final Strategic Assessment is on the map page. Late reports can still be approved and will update it.</p>
  <div class="acts"><button class="btn q" data-do="reopen" data-sure="Reopen the campaign?">Reopen the campaign</button></div>`
  : `<h3>Turn ${D.turn} of ${D.turns}</h3><p>${over ? 'This turn has ended.' : `Ends on ${longDate(D.ends)}.`} ${PM.lastTurn(D) ? 'This is the last turn. Ending the campaign shows everyone the Final Strategic Assessment. To play on, raise the number of turns.' : 'Starting the next turn gives every player 3 Materiel and 1 Auxilia.'}</p>
  <div class="acts">${PM.lastTurn(D) ? `<button class="btn${over ? '' : ' q'}" data-do="end" data-sure="End the campaign now?">End the campaign</button>` : `<button class="btn${over ? '' : ' q'}" data-do="turn" data-sure="Start turn ${D.turn+1} now?">Start turn ${D.turn+1}</button>`}</div>`}
  <div class="row">${field('Turn ends', `<input id="d-e" type="date" data-ed="ends" value="${esc(D.ends)}">`)}${field('Number of turns', num('d-t', 'turns', D.turns, D.turn, 99))}</div></div></div>
 <h2>Players</h2>${edit || '<p class="lead">No players yet. They can join from the Forces page.</p>'}
 <div class="pan"><h3>Club password and sign-in</h3><p class="n">Players need this password to send you anything. Change it here if it gets out.</p><div class="row">${field('Club password, at least 6 characters', `<input id="d-pw" maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(org.typed ?? org.pass)}">`)}<button class="btn q" data-do="setpass">Save password</button></div>${org.msg ? `<p role="status">${esc(org.msg)}</p>` : ''}<div class="acts"><button class="btn q" data-do="signout">Sign out</button></div></div>
 <details class="pan" id="d-z"><summary>Correct a zone</summary><p class="n">From -10 (Loyalist) to 10 (Traitor).</p><div class="row">${D.zones.map((z, i) => field(esc(z.name), num(`d-z${i}`, `z.${z.id}`, D.z[z.id], -10, 10))).join('')}</div></details>
 <details class="pan" id="d-d"><summary>Back up or restart</summary>${field('Copy this to back up. Paste a backup here to restore it.', `<textarea id="backup" spellcheck="false">${esc(JSON.stringify(D))}</textarea>`)}<div class="acts"><button class="btn q" data-copy="backup">Copy backup</button><button class="btn q" data-do="restore" data-sure="Replace everything?">Restore backup</button><button class="btn warn" data-do="fresh" data-sure="Erase players, zones and history?">Start a new campaign</button></div><p class="n" id="backup-m" role="status"></p></details>`);
}
const longDate = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d).toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'}); };

/* ---------- events ---------- */
function touched(path) { /* a changed form needs a new code */
 if (path.startsWith('rep.')) { gone('g'); ui.rep.code = ''; ui.rep.done = false; }
 if (path.startsWith('join.')) { gone('j'); ui.join.code = ''; }
 if (path.startsWith('buy.')) ui.buy.err = [];
}
document.addEventListener('change', e => {
 const t = e.target, d = t.dataset;
 if (!D) return;
 if (t.id === 'me') { ui.me = t.value; ui.buy = blankBuy(); ui.joining = false; ui.msg = ''; }
 else if (d.set) {
  setPath(ui, d.set, d.num != null && t.value !== '' ? Number(t.value) : t.value); touched(d.set);
  const m = /^rep\.s\.(\d)\.(p|ms\.(\d)\.([02]))$/.exec(d.set);
  if (m) { const s = ui.rep.s[m[1]]; if (m[2] === 'p') { s.t = {}; } else { const q = s.ms[m[3]]; q[1] = 0; if (m[4] === '0' && q[0] === PM.HEADHUNTER) q[2] = worth(ui.rep.s[1-m[1]]); } }
 } else if (d.titan) { const s = ui.rep.s[d.titan]; if (t.value) s.t[d.t] = [t.value, 0]; else delete s.t[d.t]; touched('rep.');
  const f = ui.rep.s[1-d.titan]; f.ms.forEach(q => { if (q[0] === PM.HEADHUNTER) { const w = worth(s); if (q[1]) q[1] = w; q[2] = w; } });
 } else if (d.tick === 'surv') { const [i, k] = d.val.split('.'); ui.rep.s[i].t[k][1] = t.checked ? 1 : 0; touched('rep.'); }
 else if (d.tick) { if (d.val != null) { const a = getPath(ui, d.tick), v = +d.val; setPath(ui, d.tick, t.checked ? [...a, v].sort((x, y) => x-y) : a.filter(x => x !== v)); } else setPath(ui, d.tick, t.checked ? 1 : 0); touched(d.tick); }
 else if (d.learn) { if (t.value !== '') order(['b', d.learn, +t.value]); }
 else if (d.prin) { const v = t.value.trim(); if (v) order(['p', d.prin, v]); }
 else if (d.ed) {
  const n = PM.clone(D), old = getPath(D, d.ed); let v = t.value;
  if (d.num != null) { v = Math.round(Number(v)); if (!Number.isFinite(v) || t.value === '') v = old; if (t.min !== '' && t.min != null) v = Math.max(+t.min, Math.min(+t.max, v)); } else if (!v.trim() && !d.ed.endsWith('prin')) v = old;
  setPath(n, d.ed, v); if (v !== old) commit(n); else paint(); return;
 } else if (d.abil) { const [i, k, n] = d.abil.split('.').map(Number), x = PM.clone(D), T = x.players[i].titans[k], a = [T.abil[0], T.abil[1]]; a[n] = t.value === '' ? undefined : +t.value; T.abil = [...new Set(a.filter(q => q != null))]; commit(x); return; }
 else return;
 keep(); setTimeout(paint); /* after Tab has moved on, so draw() keeps the new place */
});
document.addEventListener('input', e => { if (e.target.id === 'paste') { ui.paste = e.target.value; keep(); } if (e.target.id === 'd-pw') org.typed = e.target.value; });
function order(l) { if (l[0] === 'p') ui.ord.l = ui.ord.l.filter(x => !(x[0] === 'p' && x[1] === l[1])); ui.ord.l.push(l); gone('o'); ui.ord.code = ''; ui.msg = ''; }
document.addEventListener('click', async e => {
 const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
 if (d.copy) { const x = document.getElementById(d.copy), m = document.getElementById(d.copy + '-m'); try { await navigator.clipboard.writeText(x.value); m.textContent = 'Copied.' + (d.copy === 'backup' ? '' : ' Send it to your organiser.'); } catch (err) { x.focus(); x.select(); m.textContent = 'Selected. Now copy it with your keyboard or the pop-up menu.'; } return; }
 if (!D) { if (d.do === 'begin' || d.do === 'try') { D = d.do === 'try' ? PM.sample() : PM.newCampaign(); D.rev = 0; none = false; await boot(); commit(D); } else if (d.do === 'signin') signIn(); else if (d.do === 'signout') store.leave(); return; }
 if (d.zone) { choose(d.zone); return; }
 if (d.ord) { const k = d.ord; order(k[0] === 'r' ? ['r', d.t, +k[1]] : [k, d.t]); keep(); paint(); return; }
 if (!d.do) return;
 if (d.sure && b.dataset.armed !== '1') { const text = b.textContent; b.dataset.armed = '1'; b.textContent = d.sure; setTimeout(() => { if (b.isConnected) { b.dataset.armed = ''; b.textContent = text; } }, 4000); return; }
 const k = +d.k, act = {
  join() { ui.joining = !ui.joining; }, jadd() { gone('j'); ui.join.t.push([0,'','']); ui.join.code = ''; }, jdel() { gone('j'); ui.join.t.splice(k, 1); ui.join.code = ''; },
  jcode() { ui.join.code = makeCode('j'); }, send() { sendIt(d.kind); }, signin() { signIn(); }, signout() { store.leave(); },
  setpass() { const v = $('#d-pw').value.trim(); if (v.length < 6) { org.msg = 'Use at least 6 characters.'; return; } org.msg = 'Saving'; store.savePass(v).then(() => { org.pass = v; org.typed = null; org.msg = 'Password saved. Share it with your players.'; paint(); }, () => { org.msg = 'The password could not be saved. Try again.'; paint(); }); },
  buy() { const b = ui.buy, l = ['u', b.cls, b.n.trim(), b.rec, b.rec === 2 ? '' : b.prin.trim(), b.rec === 1 && b.ab !== '' ? +b.ab : -1, b.rec === 2 ? b.from : ''];
   const was = PM.applyOrders(D, ui.ord).errors, now = PM.applyOrders(D, {...ui.ord, l:[...ui.ord.l, l]}).errors;
   b.err = ui.ord.l.length ? now.slice(was.length) : now; if (!b.err.length) { order(l); ui.buy = blankBuy(); } },
  ocode() { ui.ord.code = makeCode('o'); }, oundo() { gone('o'); ui.ord.l.pop(); ui.ord.code = ''; }, oclear() { gone('o'); ui.ord = {i:PM.rid(), p:ui.ord.p, l:[], code:''}; },
  gcode() { ui.rep.code = makeCode('g'); }, gclear() { gone('g'); ui.rep = blankReport(); },
  check() { const f = PM.findCodes(ui.paste); ui.inbox = [...new Set([...ui.inbox, ...f])]; ui.dmsg = f.length ? '' : 'No codes found in that text. They start with PMV.'; if (f.length) ui.paste = ''; },
  drop() { const it = waitingList().find(x => x.key === d.k); if (!it) return; discard(it); remote = remote.filter(x => !it.ids.includes(x.id)); store.drop(it.ids).catch(() => {}); },
  approve() { const it = waitingList().find(x => x.key === d.k), c = it && it.o && tryApply(it.o); if (!c || c.errors.length) return; discard(it); remote = remote.filter(x => !it.ids.includes(x.id)); toDrop.push(...it.ids); ui.dmsg = 'Approved. The campaign is up to date.'; if (c.zone) sel = c.zone; commit(c.D, true); },
  undo() { if (!undo) return; const u = undo; undo = null; store.saveUndo(null).catch(() => {}); ui.dmsg = 'The last change was undone.'; commit(u); },
  turn() { ui.dmsg = ''; commit(PM.nextTurn(D), true); }, end() { ui.dmsg = ''; commit(PM.endCampaign(D), true); }, reopen() { ui.dmsg = ''; commit(PM.reopen(D), true); }, fresh() { ui.inbox = []; ui.me = ''; ui.dmsg = 'New campaign started. Players can now join.'; commit(PM.newCampaign(), true); },
  tadd() { const n = PM.clone(D), T = n.players[+d.p].titans, id = 't' + (Math.max(0, ...T.map(t => +t.id.slice(1) || 0)) + 1); T.push(PM.newTitan(id, 0, 'New Titan', '')); commit(n); },
  tdel() { const n = PM.clone(D); n.players[+d.p].titans.splice(k, 1); commit(n); }, pdel() { const n = PM.clone(D); n.players.splice(+d.p, 1); commit(n); },
  restore() { try { const x = JSON.parse($('#backup').value); if (x.v !== 2 || !Array.isArray(x.players) || !x.z || !Array.isArray(x.zones)) throw 0; ui.dmsg = 'Backup restored.'; commit(x, true); } catch (err) { ui.dmsg = 'That backup could not be read. Paste all of the copied text.'; } }
 }[d.do];
 if (act) { act(); keep(); paint(); }
});

/* ---------- sending and signing in ---------- */
function makeCode(k) {
 if (k === 'j') { const j = ui.join; j.tried = true; return PM.applyJoin(D, joinCode(j)).errors.length ? '' : PM.encode(joinCode(j)); }
 if (k === 'o') return ui.ord.l.length ? PM.encode({k:'o', i:ui.ord.i, p:ui.ord.p, l:ui.ord.l}) : '';
 const g = gameOf(ui.rep); return PM.applyGame(D, g).errors.length ? '' : PM.encode(g);
}
async function sendIt(k) {
 const code = makeCode(k), pass = ui.pass.trim(); if (!code || sending) return;
 if (!pass) { ui.sent[k] = 'Enter the club password first. Your organiser can tell you what it is.'; return; }
 sending = k; ui.sent[k] = 'Sending'; let text;
 const slow = setTimeout(() => { ui.sent[k] = 'Still trying. Check your connection and keep this page open.'; paint(); }, 8000);
 try { await store.send(code, pass); text = 'Sent. The map and rosters update once your organiser approves it.'; }
 catch (e) { text = e && e.code === 'permission-denied' ? 'Not sent. Check the club password and try again.' : 'Not sent. Check your connection and try again, or get a code instead.'; }
 clearTimeout(slow); sending = ''; if (makeCode(k) === code) ui.sent[k] = text; else gone(k); keep(); paint();
}
function signIn() {
 org.msg = '';
 store.signIn().catch(e => { const c = (e && e.code) || ''; if (/closed-by-user|cancelled/.test(c)) return;
  org.msg = c === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.' : c === 'auth/unauthorized-domain' ? 'This web address isn\'t on the Firebase list of authorised domains yet.' : c === 'auth/operation-not-allowed' ? 'Google sign-in isn\'t switched on in Firebase yet.' : 'Sign-in didn\'t work. ' + c; refresh(); });
}
async function userChanged(user) {
 if (stopInbox) { stopInbox(); stopInbox = null; } remote = []; undo = null; org = {user, ok:false, pass:'', msg:''};
 if (user) try {
  const pass = await store.loadPass(); if (org.user !== user) return;
  org.ok = true; org.pass = pass; undo = await store.loadUndo().catch(() => null);
  if (org.user !== user) return;
  stopInbox = store.watchInbox(list => { remote = list.filter(x => !toDrop.includes(x.id)); refresh(); }, () => { ui.dmsg = 'New reports could not be loaded. Refresh the page.'; refresh(); });
 } catch (e) { if (org.user !== user) return; if (!e || e.code !== 'permission-denied') org.msg = 'The organiser\'s details could not be loaded. Check your connection and refresh the page.'; }
 refresh();
}
/* Before the first campaign exists there is nothing to draw, only a way in for the organiser. */
function paintEmpty() {
 const B = $('#banner'); B.hidden = false; $('#sub').textContent = 'The campaign hasn\'t started yet';
 B.innerHTML = org.ok ? 'You\'re signed in as the organiser. <div class="acts" style="margin-top:8px"><button class="btn" data-do="begin">Start the campaign</button><button class="btn q" data-do="try">Try it with sample data</button></div>'
  : `${org.user ? `${esc(org.user.email || 'This account')} isn't the organiser's account.` : 'The campaign hasn\'t started yet.'} ${esc(org.msg)}<div class="acts" style="margin-top:8px"><button class="btn q" data-do="${org.user ? 'signout">Sign out' : 'signin">Organiser sign-in'}</button></div>`;
}
/* Redraw after news from the database, but never under someone who is typing. */
function refresh() {
 if (!D) { if (none) paintEmpty(); return; }
 const a = document.activeElement;
 if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { a.removeEventListener('blur', later); a.addEventListener('blur', later, {once:true}); paintNav(); } else paint();
}
const later = () => setTimeout(paint);
function paintNav() { const n = org.ok ? waitingList().length : 0; $('nav a[href="#desk"]').textContent = n ? `Organiser (${n})` : 'Organiser'; }

/* ---------- start-up ---------- */
const view = () => { const v = location.hash.slice(1); return VIEWS.includes(v) ? v : 'map'; };
/* Leaving a text box fires "change" as the mouse goes down on a button. Redrawing then would swap the button out
   from under the click, so wait until the click has landed. */
let down = false, waiting = false;
addEventListener('pointerdown', () => { down = true; }, true);
for (const x of ['pointerup','pointercancel']) addEventListener(x, () => setTimeout(() => { down = false; if (waiting) { waiting = false; paint(); } }, 40), true);
function paint() {
 if (!D) return;
 if (down) { waiting = true; return; }
 $('#ttl').textContent = D.title; $('#sub').textContent = D.sub;
 const T = $('#turn'); T.hidden = false; T.textContent = D.over ? 'Campaign ended' : `Turn ${D.turn} of ${D.turns}, ${D.ends <= PM.ymd(new Date()) ? 'ended' : 'ends ' + longDate(D.ends)}`;
 const B = $('#banner'), text = D.sample ? 'Sample data, for trying things out. The real campaign hasn\'t started yet.' : '';
 B.hidden = !text; B.textContent = text;
 paintNav();
 const v = view(); VIEWS.forEach(x => { $('#v-' + x).hidden = x !== v; const a = $(`nav a[href="#${x}"]`); if (x === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
 ({map:paintMap, forces:paintForces, report:paintReport, desk:paintDesk})[v]();
}
addEventListener('hashchange', () => { paint(); scrollTo(0, 0); });
async function boot() { $('#flag').hidden = true; try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]); } catch (e) {} await buildMap(); paint(); }
async function start() {
 try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.rep) { ui = {...ui, ...s}; ui.rep.s.forEach(x => { x.sd = x.sd || ''; }); } } catch (e) {}
 try { store = await import('./store.js'); } catch (e) { flag('The campaign could not be loaded. Check your connection and refresh the page.'); return; }
 const timer = setTimeout(() => { if (!D && !none) flag('The campaign has not loaded yet. Check your connection and refresh the page.'); }, 10000);
 store.watchUser(userChanged);
 store.watch(async (d, cached) => {
  if (!d) { if (cached || D) return; clearTimeout(timer); flag(''); none = true; paintEmpty(); return; }
  clearTimeout(timer); d = PM.clone(d); none = false;
  if (D && (d.rev || 0) <= (D.rev || 0)) return;
  const first = !D; D = d; if (first) await boot(); else refresh();
 }, () => { clearTimeout(timer); flag('The campaign could not be read. Refresh the page to try again.'); });
}
start();
