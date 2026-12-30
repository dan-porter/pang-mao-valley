/* Campaign rules for the Pang Mao Valley. No page code here: every function takes a state and returns a new one.
   Codes refer to MISSIONS, SUPPORT, ABILITIES and CLASSES by position, so only ever add to the END of those lists. */
'use strict';
const PM = (() => {
const RES = {m:'Materiel', a:'Auxilia', r:'Renown'};
const SIDE = {L:'Loyalist', T:'Traitor'};
const INCOME = {m:3, a:1, r:0};
const START_POINTS = 1500, FREE_POINTS = 750, STEP_POINTS = 250, MAX_ZONE = 10, TURN_DAYS = 21;

const mission = (n, res, max, tier, open, goal, steps) => ({n, res, max, tier, open, goal, steps: steps || [0, max]});
const MISSIONS = [
 mission('Defend the Convoy','m',3,'Hard',1,'Get three vehicles off your opponent\'s edge. 1 each.',[0,1,2,3]),
 mission('Salvage Rights','m',2,'Standard',1,'Recover markers near the centreline. 1 each, up to 2.',[0,1,2]),
 mission('Hold the Depot','m',2,'Standard',1,'Keep your forward depot standing until the end.'),
 mission('Strip the Wreck','m',3,'Hard',0,'Strip destroyed Titans. 1, 2 or 3 by Scale, up to 3.',[0,1,2,3]),
 mission('Bring Them Home','m',2,'Standard',0,'Lose no Titans and end with two in the enemy half.'),
 mission('Raid the Stores','m',4,'Heroic',1,'Take the marker by the enemy edge and escape by another edge.'),
 mission('Secure the Ground','a',2,'Standard',0,'Hold two table quarters alone, one in the enemy half.'),
 mission('Rally the Garrison','a',3,'Hard',1,'Control three markers at the end. 1 each.',[0,1,2,3]),
 mission('Silence the Relays','a',3,'Hard',1,'Destroy three reinforced structures. 1 each.',[0,1,2,3]),
 mission('Land the Infantry','a',2,'Standard',1,'Land troops in the centre and keep enemies 6" away.'),
 mission('No Further','a',2,'Standard',1,'End with no enemy units in your half.'),
 mission('Break the Siege','a',4,'Heroic',0,'End with half your Scale within 12" of the enemy edge.'),
 mission('Headhunter','r',4,'Varies',0,'Destroy the largest enemy Titan. 1, 2 or 3 by Scale, plus 1 for a famous Princeps.'),
 mission('Honour Duel','r',3,'Hard',1,'Your champion destroys its named rival and survives.'),
 mission('First Blood','r',2,'Standard',0,'Cripple or destroy a Titan before losing one the same way.'),
 mission('Plant the Standard','r',3,'Hard',0,'Reach the enemy deployment zone by round four and survive.'),
 mission('Against the Odds','r',4,'Heroic',0,'Win the exchange with 250 points less than your opponent.'),
 mission('Lead from the Front','r',2,'Standard',0,'End with your Princeps Seniores in the enemy half, not crippled.')
];
const HEADHUNTER = 12;
const SUPPORT = [
 {n:'Artillery Battery',c:1},{n:'Smoke Screen',c:1},{n:'Minefield',c:1},{n:'Field Repair Crew',c:1},
 {n:'Forward Spotters',c:1},{n:'Gun Emplacement',c:2},{n:'Shield Relay',c:2},{n:'Allied Infantry',c:2}];
const ABILITIES = [
 {n:'Swift to Serve',t:'Interact with a marker and still attack with one weapon.'},
 {n:'Storm Runner',t:'Once per battle, boosted Speed without pushing the reactor.'},
 {n:'Cool Under Fire',t:'Once per battle, re-roll a Reactor dice.'},
 {n:'Iron Discipline',t:'Once per battle, re-roll a failed Command check.'},
 {n:'Giant Slayer',t:'Once per battle, +1 to one weapon\'s Armour rolls against a larger Titan.'},
 {n:'Too Stubborn to Die',t:'Once per campaign, Wrecked instead of Lost.'}];
const STUBBORN = 5;
const CLASSES = [{n:'Warhound',s:6},{n:'Reaver',s:8},{n:'Warlord',s:10},
 {n:'Other, Scale 6 or less',s:6},{n:'Other, Scale 7-9',s:8},{n:'Other, Scale 10+',s:10}];
const STATES = {ok:'Sound', dam:'Damaged', crip:'Crippled', wreck:'Wrecked', lost:'Lost'};
const CAN_FIGHT = ['ok','dam','crip'];
const ZONES = [
 ['northwest-approaches','Northwest Approaches',{a:1}],['northeast-approaches','Northeast Approaches',{a:1}],
 ['ironscar-west','Ironscar West',{m:1}],['ancient-ruins','Ancient Ruins',{r:1}],['caldera-north','Caldera North',{x:1}],
 ['caldera-centre','Pang Mao Caldera',{r:1,x:1}],['ironscar-east','Ironscar East',{m:1}],['caldera-south','Caldera South',{x:1}],
 ['southern-approaches','Southern Approaches',{a:1}]];

const clone = o => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rid = (n = 6) => Array.from({length:n}, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random()*31)]).join('');
const ymd = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const addDays = (s, n) => { const [y,m,d] = s.split('-').map(Number); return ymd(new Date(y, m-1, d+n)); };
const amount = (n, k) => n + ' ' + RES[k];
const list = o => ['m','a','r'].filter(k => o[k]).map(k => amount(o[k], k)).join(', ') || 'nothing';

function newCampaign(today) {
 return {v:2, rev:1, sample:false, title:'The Pang Mao Valley', sub:'Adeptus Titanicus campaign for Leicester Phat Cats',
  map:'map.svg', turn:1, turns:6, ends:addDays(today || ymd(new Date()), TURN_DAYS),
  zones:ZONES.map(([id,name,bonus]) => ({id, name, svg:'zone-'+id, bonus})),
  z:Object.fromEntries(ZONES.map(z => [z[0],0])), players:[], log:[], used:[]};
}
const newTitan = (id, cls, name, prin) => ({id, cls, name, prin, abil:[], state:'ok', stub:false, surv:false});
/* Players have no faction. Older saves still carry a player's side, which nothing reads except reports sent before the change. */
const newPlayer = (id, name) => ({id, name, res:{...INCOME}, score:0, best:0, abilTurn:false, crew:false, bought:false, titans:[]});
const legend = p => p.score + p.best;
const scale = t => CLASSES[t.cls].s;
const wreckCost = t => scale(t) <= 6 ? 4 : scale(t) <= 9 ? 5 : 6;
const restoreCost = t => ({ok:{}, dam:{m:2}, crip:{m:3}, wreck:{m:wreckCost(t)}, lost:{m:wreckCost(t), r:1}})[t.state];
const abilityCost = t => t.abil.length ? 3 : 2;
/* A new Titan costs more than replacing a Lost one, so growing is a choice and not a shortcut. */
const buyCost = cls => CLASSES[cls].s <= 6 ? {m:4, a:2} : CLASSES[cls].s <= 9 ? {m:6, a:3} : {m:8, a:4};
const RECRUITS = [{n:'Newly promoted', r:1}, {n:'Veteran', r:3}, {n:'Survivor', r:0}];
const survivors = p => p.titans.filter(t => t.state === 'lost' && t.surv);
const forceCost = pts => Math.max(0, Math.ceil((pts - FREE_POINTS) / STEP_POINTS));
const bounty = t => (scale(t) <= 6 ? 1 : scale(t) <= 9 ? 2 : 3) + (t.abil.length ? 1 : 0);
const say = (D, zone, text) => { D.log.unshift({turn:D.turn, zone, text}); D.log.length = Math.min(D.log.length, 200); };

/* Every apply function returns {D, lines, errors, short}.
   errors: the report breaks a rule and can't be approved. short: the tracker shows too few resources or a Titan that
   can't fight, which is normal when an earlier code hasn't been approved yet. */
function start(D0, id) {
 const D = clone(D0), errors = [], short = [], lines = [];
 if (id && D.used.includes(id)) errors.push('This code has already been approved.');
 return {D, errors, short, lines};
}
function pay(ctx, p, k, n, why) {
 if (!n) return;
 if (p.res[k] < n) ctx.short.push(`${p.name} needs ${amount(n,k)} for ${why} but has ${p.res[k]}.`);
 p.res[k] = Math.max(0, p.res[k] - n);
}
function finish(ctx, id) { if (id) ctx.D.used = [id, ...ctx.D.used].slice(0, 500); return ctx; }

function applyGame(D0, g) {
 const ctx = start(D0, g.i), {D, errors, short, lines} = ctx;
 const zone = D.zones[g.z], P = g.s.map(s => D.players.find(p => p.id === s.p));
 if (!zone) errors.push('Choose a zone.');
 if (P.some(p => !p)) errors.push('Choose both players.');
 else if (P[0] === P[1]) errors.push('Choose two different players.');
 if (!zone || P.some(p => !p) || P[0] === P[1]) return ctx;

 const gain = [{m:0,a:0,r:0},{m:0,a:0,r:0}], notes = [[],[]];
 g.s.forEach((s, i) => {
  const p = P[i], foe = g.s[1-i];
  if (!(s.f > 0)) errors.push(`Enter the points ${p.name} fielded.`);
  /* before the battle */
  pay(ctx, p, 'm', forceCost(s.f), `a ${s.f}-point force`);
  if (forceCost(s.f)) notes[i].push(`Paid ${amount(forceCost(s.f),'m')} for a ${s.f}-point force.`);
  const total = s.su.reduce((n, k) => n + SUPPORT[k].c, 0), free = foe.lg ? 1 : 0, cost = Math.max(0, total - free);
  if (new Set(s.su).size !== s.su.length) errors.push(`${p.name} took the same support twice.`);
  if (cost > 2) errors.push(`${p.name} spent ${cost} Auxilia on support. The limit is 2.`);
  pay(ctx, p, 'a', cost, 'battle support');
  if (s.su.length) notes[i].push(`Support: ${s.su.map(k => SUPPORT[k].n).join(', ')} (${cost} Auxilia).`);
  const fav = s.fv[0] + s.fv[1];
  pay(ctx, p, 'r', fav, 'favours from command');
  if (fav) notes[i].push(`Favours: ${[s.fv[0] && 'new mission hand', s.fv[1] && 'chose the zone'].filter(Boolean).join(', ')} (${fav} Renown).`);
  /* zone bonus */
  const b = zone.bonus, got = {m:b.m||0, a:b.a||0, r:b.r||0};
  if (b.x) got[s.c === 'a' ? 'a' : 'm'] += 1;
  for (const k in got) gain[i][k] += got[k];
  notes[i].push(`Zone bonus: ${list(got)}.`);
  /* missions and jeopardy */
  if (s.ms.some(m => !MISSIONS[m[0]])) errors.push(`Choose two missions for ${p.name}.`);
  else {
   if (s.ms[0][0] === s.ms[1][0]) errors.push(`${p.name} has the same mission twice.`);
   s.ms.forEach(([k, claimed, worth]) => {
    const M = MISSIONS[k], full = k === HEADHUNTER ? clamp(worth || 1, 1, 4) : M.max;
    const ok = k === HEADHUNTER ? [0, full] : M.steps;
    if (!ok.includes(claimed)) { errors.push(`${M.n} can't pay ${claimed}.`); return; }
    const jeopardy = Math.floor((full - claimed) / 2);
    gain[i][M.res] += claimed; gain[1-i][M.res] += jeopardy;
    notes[i].push(`${M.n}: ${claimed} of ${full} ${RES[M.res]}.` + (jeopardy ? ` ${P[1-i].name} gains ${jeopardy}.` : ''));
   });
  }
 });
 P.forEach((p, i) => { for (const k in RES) p.res[k] += gain[i][k]; p.best = Math.max(p.best, gain[i].r); });

 const before = D.z[zone.id]; let move = 0;
 g.s.forEach((s, i) => {
  const p = P[i], pts = s.zp[0] + s.zp[1];
  /* Titans */
  if (!s.t.length) errors.push(`Mark which Titans ${p.name} fielded.`);
  s.t.forEach(([id, state, surv]) => {
   const t = p.titans.find(t => t.id === id);
   if (!t) { errors.push(`${p.name} has a Titan that isn't on the roster.`); return; }
   if (!STATES[state]) { errors.push(`${t.name} has no result.`); return; }
   if (!CAN_FIGHT.includes(t.state)) short.push(`${t.name} was ${STATES[t.state]} before this battle.`);
   let end = state, extra = '';
   if (end === 'lost' && t.abil.includes(STUBBORN) && !t.stub) { end = 'wreck'; t.stub = true; extra = ' (Too Stubborn to Die used)'; }
   t.state = end; t.surv = end === 'lost' && !!surv;
   if (end !== 'ok') notes[i].push(`${t.name} is ${STATES[end]}${extra}.` + (end === 'lost' && t.prin ? ` ${t.prin} ${t.surv ? 'survived' : 'was killed'}.` : ''));
  });
  /* zone spending, after rewards are banked. Each player picks the side their points count for, game by game. */
  const to = s.sd === undefined ? p.side : s.sd;
  if (pts && !SIDE[to]) errors.push(`Choose Loyalist or Traitor for ${p.name}'s zone points.`);
  if (s.zp.some(n => n < 0) || pts > 3) errors.push(`${p.name} bought ${pts} zone points. The limit is 3.`);
  pay(ctx, p, 'a', s.zp[0], 'zone control'); pay(ctx, p, 'm', s.zp[1]*2, 'zone control');
  if (pts && SIDE[to]) notes[i].push(`Zone control: ${pts} point${pts > 1 ? 's' : ''} to the ${SIDE[to]}s, for ${list({a:s.zp[0], m:s.zp[1]*2})}.`);
  move += to === 'L' ? -pts : to === 'T' ? pts : 0;
 });
 D.z[zone.id] = clamp(before + move, -MAX_ZONE, MAX_ZONE);
 P.forEach((p, i) => lines.push({head:`${p.name} gains ${list(gain[i])}`, notes:notes[i]}));
 const zt = before === D.z[zone.id] ? `${zone.name} stays at ${zoneText(before)}.` : `${zone.name} moves from ${zoneText(before)} to ${zoneText(D.z[zone.id])}.`;
 lines.push({head:zt, notes:[]});
 say(D, zone.id, `${P[0].name} fought ${P[1].name}. ${zt}`);
 ctx.zone = zone.id;
 return finish(ctx, g.i);
}
const zoneText = v => v ? `${SIDE[v < 0 ? 'L' : 'T']} ${Math.abs(v)}` : '0';

/* Orders: [type, titanId, value].  r repair (value 1 = Auxilia crew helps) · b ability · w weapon swap · f favour repair
   n safety net · p rename Princeps
   u buy a Titan: ['u', class, name, recruit, princeps name, ability, id of the survivor's Lost Titan] */
function applyOrders(D0, o) {
 const ctx = start(D0, o.i), {D, errors, lines} = ctx, p = D.players.find(p => p.id === o.p);
 if (!p) { errors.push('That player is not in the campaign.'); return ctx; }
 const notes = [], done = [];
 o.l.forEach(([type, id, val, ...more]) => {
  if (type === 'u') { buyTitan(ctx, p, o.i, notes, done, id, val, ...more); return; }
  const t = p.titans.find(t => t.id === id);
  if (!t) { errors.push('That Titan is not on the roster.'); return; }
  if (type === 'r') {
   const c = {m:0, a:0, r:0, ...restoreCost(t)}, was = t.state;
   if (was === 'ok') { errors.push(`${t.name} doesn't need repairs.`); return; }
   if (val) { if (p.crew) errors.push('Auxilia crews can help once per campaign turn.'); p.crew = true; c.m -= 1; c.a += 1; }
   for (const k in RES) pay(ctx, p, k, c[k], `restoring ${t.name}`);
   if (was === 'lost' && !t.surv) { t.prin = ''; t.abil = []; t.stub = false; }
   t.state = 'ok'; t.surv = false;
   notes.push(`${t.name}: ${STATES[was]} to Sound for ${list(c)}.`); done.push(`${was === 'lost' ? 'replaced' : was === 'wreck' ? 'rebuilt' : 'repaired'} ${t.name}`);
  } else if (type === 'b') {
   if (!ABILITIES[val]) { errors.push('Unknown ability.'); return; }
   if (t.state === 'lost') errors.push(`${t.name} is Lost.`);
   if (p.abilTurn) errors.push('Only one ability can be bought per campaign turn.');
   if (t.abil.includes(val)) errors.push(`${t.prin || t.name} already has ${ABILITIES[val].n}.`);
   if (t.abil.length >= 2) errors.push(`${t.prin || t.name} already has two abilities.`);
   const c = abilityCost(t); pay(ctx, p, 'r', c, ABILITIES[val].n); t.abil.push(val); p.abilTurn = true;
   notes.push(`${t.prin || t.name} learns ${ABILITIES[val].n} for ${amount(c,'r')}.`); done.push(`${t.prin || t.name} learned ${ABILITIES[val].n}`);
  } else if (type === 'w') {
   pay(ctx, p, 'm', 1, 'a weapon swap'); notes.push(`${t.name} swaps a weapon for 1 Materiel.`);
  } else if (type === 'f') {
   if (!['dam','crip'].includes(t.state)) { errors.push(`Command can only repair Damaged or Crippled Titans.`); return; }
   pay(ctx, p, 'r', 2, 'a favour repair'); t.state = 'ok'; notes.push(`Command repairs ${t.name} for 2 Renown.`); done.push(`repaired ${t.name}`);
  } else if (type === 'n') {
   if (!needsNet(p)) errors.push(`${p.name} can still field two Titans.`);
   if (t.state !== 'wreck') { errors.push(`${t.name} isn't Wrecked.`); return; }
   t.state = 'crip'; notes.push(`${t.name} returns free as Crippled.`); done.push(`patched up ${t.name}`);
  } else if (type === 'p') { t.prin = String(val).slice(0, 40); notes.push(`${t.name} is now commanded by ${t.prin}.`); }
  else errors.push('Unknown order.');
 });
 if (!o.l.length) errors.push('There are no orders.');
 lines.push({head:`${p.name} ends with ${['m','a','r'].map(k => amount(p.res[k], k)).join(', ')}`, notes});
 if (done.length) say(D, '', `${p.name} ${done.join(', ')}.`);
 return finish(ctx, o.i);
}
function buyTitan(ctx, p, code, notes, done, cls, name, recruit, prin, ab, from) {
 const {errors} = ctx, R = RECRUITS[recruit];
 if (!CLASSES[cls] || !R) { errors.push('Choose a class and a Princeps for the new Titan.'); return; }
 if (p.bought) { errors.push('Only one new Titan can be added per campaign turn.'); return; }
 /* the id comes from the code, so later orders still point at this Titan if the roster changes before approval */
 const t = newTitan('nt' + code, cls, String(name || '').trim().slice(0,40) || `New ${CLASSES[cls].n}`, String(prin || '').trim().slice(0,40));
 if (recruit === 1) {
  if (!ABILITIES[ab]) { errors.push('Choose the veteran\'s ability.'); return; }
  if (p.abilTurn) { errors.push('Only one ability can be bought per campaign turn, and a veteran\'s counts.'); return; }
  t.abil = [ab]; p.abilTurn = true;
 } else if (recruit === 2) {
  const old = survivors(p).find(x => x.id === from);
  if (!old) { errors.push('Choose a Princeps who survived a Lost Titan.'); return; }
  Object.assign(t, {prin:old.prin, abil:old.abil, stub:old.stub}); Object.assign(old, {prin:'', abil:[], stub:false, surv:false});
 }
 const c = {...buyCost(cls), r:R.r};
 for (const k in RES) pay(ctx, p, k, c[k], `adding ${t.name}`);
 p.titans.push(t); p.bought = true;
 notes.push(`${t.name} (${CLASSES[cls].n}) joins the roster for ${list(c)}.`, `${R.n} Princeps${t.prin ? ` ${t.prin}` : ''}${t.abil.length ? `: ${t.abil.map(k => ABILITIES[k].n).join(', ')}` : ''}.`);
 done.push(`added ${t.name}`);
}
const needsNet = p => p.titans.filter(t => CAN_FIGHT.includes(t.state)).length < 2 && p.titans.some(t => t.state === 'wreck');

function applyJoin(D0, j) {
 const ctx = start(D0, j.i), {D, errors, lines} = ctx, name = String(j.n || '').trim().slice(0, 40);
 if (!name) errors.push('Enter a name.');
 if (D.players.some(p => p.name.toLowerCase() === name.toLowerCase())) errors.push(`${name} is already in the campaign.`);
 if (!j.t.length) errors.push('Add at least one Titan.');
 if (!(j.pts > 0)) errors.push('Enter the total points for the roster.');
 else if (j.pts > START_POINTS) errors.push(`The roster is ${j.pts} points. The starting limit is ${START_POINTS}.`);
 if (j.t.some(t => !CLASSES[t[0]])) { errors.push('Choose a class for every Titan.'); return ctx; }
 const p = newPlayer('p' + j.i, name);
 p.titans = j.t.map(([cls, n, prin], k) => newTitan('t' + (k+1), cls, String(n || '').trim().slice(0,40) || `${CLASSES[cls].n} ${k+1}`, String(prin || '').trim().slice(0,40)));
 D.players.push(p);
 lines.push({head:`${name} joins the campaign with ${list(p.res)}`, notes:[`Starting roster: ${j.pts} of ${START_POINTS} points.`, ...p.titans.map(t => `${t.name}: ${CLASSES[t.cls].n}` + (t.prin ? `, commanded by ${t.prin}` : ''))]});
 say(D, '', `${name} joined the campaign.`);
 return finish(ctx, j.i);
}
const apply = (D, c) => c.k === 'g' ? applyGame(D, c) : c.k === 'o' ? applyOrders(D, c) : applyJoin(D, c);

/* The organiser sets how many turns there are. After the last one the campaign can only be ended. */
const lastTurn = D => D.turn >= D.turns;
function nextTurn(D0) {
 const D = clone(D0), today = ymd(new Date());
 if (D.over || lastTurn(D)) return D;
 D.players.forEach(p => { p.score += p.best; p.best = 0; p.abilTurn = false; p.crew = false; p.bought = false; for (const k in INCOME) p.res[k] += INCOME[k]; });
 D.turn += 1; D.ends = addDays(D.ends > today ? today : D.ends, TURN_DAYS);
 if (D.ends <= today) D.ends = addDays(today, TURN_DAYS);
 say(D, '', `Turn ${D.turn} began. Every player received ${list(INCOME)}.`);
 return D;
}

/* Ending only sets a flag, so late reports still count and the campaign can be reopened with nothing lost. */
function endCampaign(D0) { const D = clone(D0); D.over = true; say(D, '', `The campaign ended after ${plural(D.turn, 'turn')}.`); return D; }
function reopen(D0) { const D = clone(D0); D.over = false; say(D, '', 'The campaign was reopened.'); return D; }

/* ---------- the state of the valley ---------- */
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const names = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length-1];
const zoneState = v => { const a = Math.abs(v); return a < 3 ? 'Contested' : (a >= 9 ? 'Secured' : a >= 6 ? 'Held' : 'Leaning') + (a >= 6 ? ' by ' : ' ') + SIDE[v < 0 ? 'L' : 'T']; };
/* Final Strategic Assessment: describes the valley and declares no winning side. */
function assess(D) {
 const at = z => D.z[z.id], L = D.zones.filter(z => at(z) <= -3), T = D.zones.filter(z => at(z) >= 3), C = D.zones.filter(z => Math.abs(at(z)) < 3);
 const fights = D.zones.map(z => ({z, n:D.log.filter(l => l.zone === z.id).length})), games = fights.reduce((n, f) => n + f.n, 0), most = Math.max(...fights.map(f => f.n));
 const gap = L.length - T.length, big = SIDE[gap > 0 ? 'L' : 'T'];
 const verdict = C.length > D.zones.length / 2 ? 'the valley is still a battleground that neither side controls' : !gap ? 'the valley is split evenly between Loyalist and Traitor'
  : Math.abs(gap) > D.zones.length / 2 ? `the valley is largely in ${big} hands` : `the valley is divided, with ${big} forces holding more ground`;
 const heart = D.zones.find(z => z.id === 'caldera-centre'), h = heart ? at(heart) : 0, lines = [];
 if (heart) lines.push(Math.abs(h) < 3 ? `The fight for the ${heart.name} was never settled.` : `The ${heart.name} is ${Math.abs(h) >= 9 ? 'secured by' : Math.abs(h) >= 6 ? 'held by' : 'leaning towards'} the ${SIDE[h < 0 ? 'L' : 'T']}s.`);
 if (most) { const top = fights.filter(f => f.n === most).map(f => f.z.name); if (top.length < 4) lines.push(`${top.length > 1 ? 'The most fought-over zones were' : 'The most fought-over zone was'} ${names(top)}, with ${plural(most, 'battle')}${top.length > 1 ? ' each' : ''}.`); }
 const best = Math.max(0, ...D.players.map(legend)), who = D.players.filter(p => legend(p) === best).map(p => p.name);
 return {lead:`After ${plural(D.turn, 'turn')} and ${plural(games, 'battle')}, ${verdict}.`, lines, L, T, C, legend:best ? `${names(who)}, with ${best} Renown` : ''};
}

/* ---------- codes: letters and numbers only, so chat apps can't mangle them ---------- */
const check = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36).padStart(7,'0').slice(-5); };
function encode(o) {
 const bytes = new TextEncoder().encode(JSON.stringify(o)); let b = ''; bytes.forEach(x => b += String.fromCharCode(x));
 const s = btoa(b).replace(/=+$/, '').replace(/[Z+/]/g, c => ({Z:'ZZ', '+':'Za', '/':'Zb'})[c]);
 return 'PMV' + s + check(s);
}
function decode(code) {
 const m = /^PMV([A-Za-z0-9]+)$/.exec(code), body = m && m[1].slice(0, -5);
 if (!m || check(body) !== m[1].slice(-5)) throw new Error('This code is incomplete or was changed. Ask for it to be copied again.');
 const s = body.replace(/Z([Zab])/g, (_, c) => ({Z:'Z', a:'+', b:'/'})[c]);
 const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0))));
 const arr = Array.isArray, int = Number.isInteger, str = x => typeof x === 'string';
 const okSide = s => s && str(s.p) && int(s.f) && arr(s.su) && s.su.every(k => int(k) && SUPPORT[k]) && arr(s.fv) && s.fv.length === 2 && s.fv.every(x => x === 0 || x === 1)
  && arr(s.ms) && s.ms.length === 2 && s.ms.every(m => arr(m) && m.every(int)) && arr(s.t) && s.t.every(arr) && new Set(s.t.map(t => t[0])).size === s.t.length
  && arr(s.zp) && s.zp.length === 2 && s.zp.every(n => int(n) && n >= 0);
 const good = o && str(o.i) && /^[a-z0-9]{4,12}$/.test(o.i) && (o.k === 'g' ? int(o.z) && arr(o.s) && o.s.length === 2 && o.s.every(okSide)
  : o.k === 'o' ? str(o.p) && arr(o.l) && o.l.length < 60 && o.l.every(l => arr(l) && l.every(x => int(x) || str(x)) && (l[0] === 'b' ? int(l[2]) : l[0] !== 'u' || (int(l[1]) && int(l[3]) && int(l[5])))) : o.k === 'j' ? arr(o.t) && o.t.length < 40 && o.t.every(t => arr(t) && int(t[0])) && int(o.pts) : false);
 if (!good) throw new Error('This code is not a campaign code this tracker understands.');
 return o;
}
const findCodes = text => [...new Set(String(text).match(/PMV[A-Za-z0-9]{20,}/g) || [])];

function sample() {
 const D = newCampaign(); D.sample = true;
 const add = (id, name, res, titans) => { const p = newPlayer(id, name); p.res = res; p.titans = titans.map(([c,n,q,s,ab], i) => ({...newTitan('t'+(i+1), c, n, q), state:s||'ok', abil:ab||[]})); D.players.push(p); return p; };
 add('ps1','Aurelian',{m:5,a:3,r:2},[[1,'Ferrum Rex','Cassia Vorn'],[0,'Swift Oath','Ilan Dray'],[0,'Grey Hound','Petra Sol','dam']]).score = 3;
 add('ps2','Kessa',{m:4,a:2,r:4},[[2,'Aeterna Lux','Orsolya Kane','crip',[3]],[0,'Pale Runner','Tomas Reeve']]).score = 4;
 add('ps3','Voss',{m:6,a:2,r:1},[[1,'Iron Tithe','Maren Holt'],[1,'Cinder King','Dace Uhl','wreck'],[0,'Gutterwolf','Sil Ankar']]).score = 2;
 add('ps4','Marrick',{m:3,a:4,r:3},[[2,'Black Sermon','Jorah Pell','ok',[4]],[0,'Ash Jackal','Nin Corvo'],[0,'Bone Whistle','Hester Quill','dam']]).score = 5;
 Object.assign(D.z, {'northwest-approaches':-6,'northeast-approaches':-3,'ironscar-west':2,'ancient-ruins':-1,'caldera-north':4,'caldera-centre':0,'ironscar-east':7,'caldera-south':-4,'southern-approaches':9});
 D.turn = 2;
 D.log = [{turn:2,zone:'ironscar-east',text:'Marrick fought Aurelian. Ironscar East moves from Traitor 5 to Traitor 7.'},{turn:1,zone:'northwest-approaches',text:'Kessa fought Voss. Northwest Approaches moves from Loyalist 4 to Loyalist 6.'}];
 return D;
}
return {START_POINTS,RECRUITS,buyCost,survivors,RES,SIDE,MISSIONS,HEADHUNTER,SUPPORT,ABILITIES,CLASSES,STATES,CAN_FIGHT,INCOME,TURN_DAYS,clone,clamp,rid,ymd,addDays,amount,list,newCampaign,newTitan,newPlayer,
 legend,scale,restoreCost,abilityCost,forceCost,bounty,needsNet,zoneText,apply,applyGame,applyOrders,applyJoin,nextTurn,lastTurn,endCampaign,reopen,assess,zoneState,encode,decode,findCodes,sample};
})();
if (typeof module !== 'undefined') module.exports = PM;
