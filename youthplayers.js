/* ═══════════════════════════════════════════════════════════
   youthplayers.js — Youth Academy data + systems
   ─────────────────────────────────────────────────────────
   DATA CONTRACT (matches senior players.js records):
     { n:'First Last', pos:'ST', age:16, ovr:58, pot:85,
       pac:.., sho:.., pas:.., dri:.., def_:.., phy:..,
       nat:'England', joined:'Scouted', tm:'<club name>' }

   POPULATE `YOUTHPLAYERS` and every Academy screen works
   automatically: Youth Squad, Development Plans, scouting
   results — they all read from this one array. Nothing here
   duplicates the senior players.js database.
═══════════════════════════════════════════════════════════ */

var YOUTHPLAYERS = [];   /* ← populate this (contract documented above) */

/* ── Youth names / nations pools — ONLY used by the scout generator ── */
var YOUTH_NAME_FIRST = ['Oscar','Milo','Rafael','Diego','Luca','Noah','Emre','Kofi','Ivan','Tomas','Sergi','Arda','Jonas','Malik','Theo','Bruno','Enzo','Mateo','Andre','Kylian','Idris','Yusuf','Leon','Cody','Harvey','Marcus','Jude','Cole','Finley','Reece','Dante','Rui','Pau','Erik','Nico','Sami','Owen','Jesse','Tariq','Amir','Luka','Marko','Stefan','Ante','Milan','Rasmus','Emil','Viktor','Jorge','Alvaro'];
var YOUTH_NAME_LAST  = ['Rodriguez','Seymour','Drew','Karlsson','Lambert','Johnsen','Perkins','Malicki','Fontaine','Okafor','Silva','Costa','Marchetti','Vidal','Navarro','Weber','Yilmaz','Diallo','Petrov','Andersen','Mendes','Torres','Baptista','Kovac','Ferreira','Lindqvist','Moreau','Gallagher','Nkemdi','Hansen','Rossi','Castro','Duarte','Novak','Bauer','Keller','Osei','Traore','Kone','Zaha','Vlasic','Susic','Radu','Ilic','Barisic','Holm','Berg','Lindstrom','Ortega','Iglesias'];
var YOUTH_NATIONS    = ['England','France','Brazil','Spain','Germany','Argentina','Portugal','Netherlands','Italy','Belgium','Croatia','Denmark','Sweden','Nigeria','Ghana','Senegal','Morocco','Turkey','Serbia','Poland','Norway','Scotland','Wales','Ireland','Austria','Switzerland','Uruguay','Colombia','Japan','South Korea','USA','Mexico','Czechia','Ukraine','Greece','Algeria','Ivory Coast','Cameroon','Mali','DR Congo'];
var YOUTH_REGIONS    = ['Great Britain','Western Europe','Southern Europe','Northern Europe','Eastern Europe','West Africa','North Africa','South America','North America','Asia'];
var YOUTH_POS        = ['GK','CB','LB','RB','CDM','CM','CAM','LM','RM','LW','RW','ST','CF'];
var YOUTH_SCOUT_SOURCES = ['Academy Trial','Local Scouting','Youth Tournament','Scout Recommendation'];

/* ═══════════════════ ACADEMY STATE (one global object) ═════════════ */
var ACADEMY = {
  plans: {},        /* youth player n → 'balanced' | 'intense' | 'recovery' */
  xp: {},           /* youth player n → xp toward next level */
  weeksTrained: {}, /* youth player n → weeks under current plan */
  growth: {},       /* youth player n → {attrKey:true} attrs that grew this week */
  lastXpGain: {},   /* youth player n → xp gained in the last weekly tick */
  scouts: [],       /* hired youth staff — see hireAcademyScout() */
  assignments: [],  /* active scouting assignments */
  scoutPool: null,  /* hire market — built once per career */
  nextScoutId: 1,
  nextYouthId: 1,
  history: [],      /* scouted players log (newest first) */
  academyLevel: 1,  /* grows with development progress */
  tourOpponent: null,
  tourStage: 'Quarter-Final',
  tourDaysLeft: 61,
  tourEntered: false
};

/* ── Attribute key map — shared shape with senior players ── */
var YOUTH_ATTR_KEYS = ['pac','sho','pas','dri','def_','phy'];

/* ═══════════════════ CORE DATA HELPERS ═══════════════ */

/* The single source of truth — every screen calls this.
   Populating YOUTHPLAYERS instantly feeds the whole Academy. */
function getYouthPlayers(){
  var clubName = (typeof selClub !== 'undefined' && selClub) ? selClub.name : null;
  if(!clubName) return [];
  return YOUTHPLAYERS.filter(function(p){ return !p.tm || p.tm === clubName; });
}

/* Normalise any record (from file, save or scout generator) so the
   UI can always rely on the documented contract. */
function normalizeYouthPlayer(p){
  if(!p) return null;
  if(!p.n) p.n = 'Youth Player';
  if(!p.pos) p.pos = 'CM';
  if(!p.age) p.age = 16;
  if(p.ovr === undefined){
    var sum = 0, cnt = 0;
    YOUTH_ATTR_KEYS.forEach(function(k){ if(p[k] !== undefined){ sum += p[k]; cnt++; } });
    p.ovr = cnt ? Math.round(sum/cnt) : 55;
  }
  if(p.pot === undefined) p.pot = Math.min(99, p.ovr + 10);
  if(p.pac === undefined) p.pac = p.ovr;
  if(p.sho === undefined) p.sho = p.ovr;
  if(p.pas === undefined) p.pas = p.ovr;
  if(p.dri === undefined) p.dri = p.ovr;
  if(p.def_ === undefined) p.def_ = Math.max(35, p.ovr - 5);
  if(p.phy === undefined) p.phy = p.ovr;
  if(!p.nat) p.nat = 'England';
  if(!p.joined) p.joined = 'Academy Trial';
  if(!p.tm && typeof selClub !== 'undefined' && selClub) p.tm = selClub.name;
  return p;
}

/* Register a youth player into the academy (used by the scout system).
   Returns the stored record. */
function addYouthPlayer(rec, source){
  rec = normalizeYouthPlayer(rec);
  if(source) rec.joined = source;
  if(!rec.tm && typeof selClub !== 'undefined' && selClub) rec.tm = selClub.name;
  YOUTHPLAYERS.push(rec);
  if(typeof selClub !== 'undefined' && selClub && typeof officeWeeklyTick === 'function'){
    /* keep an office-side trace: every discovered youth player is a career event */
    if(typeof addMilestone === 'function') addMilestone('Youth player joined: ' + rec.n + ' (' + rec.pos + ')');
  }
  return rec;
}

/* Youth condition records reuse the SAME structure the senior squad
   and match engine already use (trPlayerCondition), namespaced to
   avoid collisions: every youth record lives under 'YOUTH::' + name. */
function youthCondKey(p){ return 'YOUTH::' + p.n; }

function ensureYouthCondition(p){
  if(typeof trPlayerCondition === 'undefined') return null;
  var k = youthCondKey(p);
  if(!trPlayerCondition[k]){
    trPlayerCondition[k] = {
      fitness: 85 + Math.floor(Math.random()*11),
      sharpness: 45 + Math.floor(Math.random()*15),
      morale: 'Happy', moraleColor: '#34d399', moraleScore: 75,
      injured: false, injuryType: null, injuryDaysLeft: 0
    };
  }
  return trPlayerCondition[k];
}

/* Weekly XP needed to level up — tuned so a high-potential teen
   reaches ~+5 OVR per season on Balanced, faster on Intense. */
function youthXpNeeded(p){
  var headroom = Math.max(1, (p.pot||p.ovr) - p.ovr);
  var ageF = p.age <= 16 ? 0.8 : p.age <= 18 ? 1.0 : p.age <= 21 ? 1.3 : 1.7;
  return Math.round(30 * ageF * (1 + headroom * 0.12));
}

/* ═══════════════════ DEVELOPMENT ENGINE (weekly) ═══════════════
   Runs once per game week (driven by the match engine's matchDay
   counter). XP accumulates from the plan; on level-up the player's
   2-3 weakest attributes relative to position grow +1 (never past
   potential), OVR recomputes, potential narrows as OVR rises. */
function youthWeeklyProgress(){
  var list = getYouthPlayers();
  list.forEach(function(p){
    if(p.age >= 19 && p.ovr >= p.pot) return;         /* fully grown */
    ensureYouthCondition(p);
    var k = youthCondKey(p);
    var c = trPlayerCondition[k];
    if(c.injured){ c.injuryDaysLeft = Math.max(0, c.injuryDaysLeft - 1); if(c.injuryDaysLeft === 0) c.injured = false; return; }

    var plan = ACADEMY.plans[p.n] || 'balanced';
    var M = YOUTH_DEV_PLANS[plan];
    ACADEMY.weeksTrained[p.n] = (ACADEMY.weeksTrained[p.n]||0) + 1;
    ACADEMY.growth[p.n] = {};

    /* Sharpness / fitness drift from the plan (same semantics as devplan.js) */
    c.fitness   = Math.max(10, Math.min(100, Math.round((c.fitness||85) + M.energy)));
    c.sharpness = Math.max(0,  Math.min(100, Math.round((c.sharpness||50) + M.sharp)));

    /* XP gain — small random swing keeps progress organic */
    var xpGain = Math.max(2, Math.round(M.xp * (0.85 + Math.random()*0.3)));
    ACADEMY.xp[p.n] = (ACADEMY.xp[p.n]||0) + xpGain;
    ACADEMY.lastXpGain[p.n] = xpGain;

    /* Level up while enough XP banked (handles big gains gracefully) */
    var guard = 0;
    while(ACADEMY.xp[p.n] >= youthXpNeeded(p) && p.ovr < p.pot && guard++ < 3){
      ACADEMY.xp[p.n] -= youthXpNeeded(p);
      _youthLevelUp(p);
    }
    if(p.ovr >= p.pot) ACADEMY.xp[p.n] = 0;
  });
  /* Scouting assignments advance with the same weekly tick */
  _youthScoutTick();
}

function _youthLevelUp(p){
  /* Grow the 2–3 priority attributes (+2 for young players so the
     OVR average reliably rises) up to position-aware caps */
  var prio = _youthAttrPriority(p);
  var step = p.age <= 17 ? 2 : 1;
  var grown = 0;
  if(!ACADEMY.growth[p.n]) ACADEMY.growth[p.n] = {};
  prio.forEach(function(k){
    if(grown >= 3) return;
    var cap = _youthAttrCap(p, k);
    if(p[k] < cap){ p[k] = Math.min(cap, p[k] + step); grown++; ACADEMY.growth[p.n][k] = true; }
  });
  p.ovr = _youthOvr(p);

  /* Potential narrows as the player matures (63-87 → 84-87 → 87) */
  if(p.age >= 18 || p.ovr >= p.pot - 3){
    p.potMin = Math.min(p.pot, (p.potMin||Math.max(p.ovr, (p.pot||p.ovr) - 8)) + 1);
  }
  /* Youth contract: happy players renew, stagnant ones may leave at 19 */
  if(p.age >= 19 && p.ovr >= p.pot - 1 && Math.random() < 0.25 && typeof showToast === 'function'){
    showToast(p.n + ' is ready for first-team football');
  }
}

function _youthAttrPriority(p){
  var posOrder = {
    GK:['def_','phy','pas'], CB:['def_','phy','pac'], LB:['pac','def_','pas'], RB:['pac','def_','pas'],
    CDM:['def_','pas','phy'], CM:['pas','dri','phy'], CAM:['pas','dri','sho'],
    LM:['pac','pas','dri'], RM:['pac','pas','dri'], LW:['pac','dri','sho'], RW:['pac','dri','sho'],
    ST:['sho','pac','phy'], CF:['sho','dri','pas']
  }[p.pos] || ['pac','sho','pas','dri','def_','phy'];
  /* Sort by (priority rank, then growth headroom vs potential) */
  return YOUTH_ATTR_KEYS.slice().sort(function(a,b){
    var ia = posOrder.indexOf(a), ib = posOrder.indexOf(b);
    if(ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    return (p.pot - p[b]) - (p.pot - p[a]);
  });
}

function _youthAttrCap(p, k){
  /* Defenders rarely push pace/shooting to the cap; GKs capped lower */
  if(p.pos === 'GK') return Math.min(p.pot, k==='def_'||k==='phy' ? p.pot : Math.round(p.pot*0.6));
  if((k==='sho' && (p.pos==='CB'||p.pos==='GK')) || (k==='def_' && (p.pos==='ST'||p.pos==='LW'||p.pos==='RW'))){
    return Math.round(p.pot * 0.72);
  }
  return p.pot;
}

function _youthOvr(p){
  /* GK OVR is defence-weighted, like the senior game */
  if(p.pos === 'GK') return Math.round((p['def_']*0.5 + p.phy*0.3 + p.pas*0.2));
  return Math.round((p.pac + p.sho + p.pas + p.dri + p['def_'] + p.phy) / 6);
}

/* Estimated weeks until next level-up under the current plan —
   derived from real engine numbers, never faked. */
function youthWeeksToLevel(p){
  var need = youthXpNeeded(p);
  var have = ACADEMY.xp[p.n]||0;
  var plan = YOUTH_DEV_PLANS[ACADEMY.plans[p.n]] || YOUTH_DEV_PLANS.balanced;
  var perWeek = Math.max(1, Math.round(plan.xp * 0.97)); /* expected gain incl. variance */
  return Math.max(1, Math.ceil((need - have) / perWeek));
}

/* Development plan meta — mirrors devplan.js semantics, tuned for youth */
var YOUTH_DEV_PLANS = {
  balanced: { label:'Balanced', color:'#3ddc84', xp:10, energy:-2, sharp:4,
              desc:'Steady all-round schooling. Solid XP with minimal fatigue cost.' },
  intense:  { label:'Intense',  color:'#e8a020', xp:18, energy:-7, sharp:8,
              desc:'Hard sessions focused on rapid growth. Higher injury and fatigue risk.' },
  recovery: { label:'Recovery', color:'#4aa8ff', xp:3,  energy:14, sharp:-4,
              desc:'Light programme that restores energy. Very slow development.' }
};
var YOUTH_PLAN_ORDER = ['balanced','intense','recovery'];

function setYouthPlan(p, planKey){
  if(!YOUTH_DEV_PLANS[planKey]) return;
  ACADEMY.plans[p.n] = planKey;
  ACADEMY.weeksTrained[p.n] = 0;
  var c = ensureYouthCondition(p);
  if(planKey === 'intense' && c && Math.random() < 0.10){
    c.injured = true;
    c.injuryType = 'Training Strain';
    c.injuryDaysLeft = 7 + Math.floor(Math.random()*7);
    if(typeof showToast === 'function') showToast(p.n + ' picked up a training strain!');
  }
}

/* ═══════════════════ YOUTH SCOUT SYSTEM ═══════════════ */

/* Dev-weighted rating: potential matters more than current OVR */
function _youthRating(p){ return Math.round(p.ovr * 0.45 + p.pot * 0.55); }

function buildScoutPool(){
  if(ACADEMY.scoutPool) return;
  var defs = [
    { f:'Nassim', l:'Denis',    nat:'France',      exp:1, jud:2, cost:16000 },
    { f:'Mika',   l:'Naumann',  nat:'Germany',     exp:2, jud:3, cost:163000 },
    { f:'Max',    l:'Bakker',   nat:'Netherlands', exp:5, jud:3, cost:1400000 },
    { f:'Leon',   l:'Clements', nat:'England',     exp:5, jud:3, cost:1400000 },
    { f:'Gavril', l:'Antonov',  nat:'Bulgaria',    exp:5, jud:5, cost:3400000 },
    { f:'Tariq',  l:'Haddad',   nat:'Morocco',     exp:3, jud:4, cost:620000 },
    { f:'Owen',   l:'Bryce',    nat:'Scotland',    exp:2, jud:2, cost:95000 },
    { f:'Paulo',  l:'Ribeiro',  nat:'Brazil',      exp:4, jud:4, cost:1850000 },
    { f:'Kenji',  l:'Watanabe', nat:'Japan',       exp:3, jud:3, cost:540000 },
    { f:'Dario',  l:'Kovacic',  nat:'Croatia',     exp:4, jud:2, cost:890000 }
  ];
  ACADEMY.scoutPool = defs.map(function(d, i){
    return {
      id: 'scout' + (i+1),
      f: d.f, l: d.l, nat: d.nat,
      exp: d.exp, jud: d.jud,
      cost: d.cost,
      hired: false,
      region: null,
      criteria: 'Any'
    };
  });
}

function _scoutName(s){ return s.f + ' ' + s.l; }

function academyBudgetNumber(){
  if(typeof selClub === 'undefined' || !selClub) return 0;
  if(typeof parseBudgetStr === 'function') return parseBudgetStr(selClub.budget);
  return 0;
}

/* € / £ formatting that matches the game's money style */
function academyMoney(v){
  if(v >= 1000000){
    var m = v/1000000;
    return (m >= 10 ? Math.round(m) : m.toFixed(1)) + 'M';
  }
  if(v >= 1000) return Math.round(v/1000) + 'K';
  return '' + v;
}

function _updateBudgetDisplays(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var els = [document.getElementById('hBudget'), document.getElementById('trBudgetDisplay')];
  els.forEach(function(el){
    if(el && typeof formatBudgetDisplay === 'function') el.textContent = formatBudgetDisplay(selClub.budget);
  });
}

/* Hire: checks funds, deducts from the REAL club budget, logs it */
function hireAcademyScout(id){
  buildScoutPool();
  var s = ACADEMY.scoutPool.find(function(x){ return x.id === id; });
  if(!s || s.hired) return;
  var budget = academyBudgetNumber();
  if(s.cost > budget){
    if(typeof showToast === 'function') showToast('Not enough budget to hire ' + _scoutName(s));
    return;
  }
  selClub.budget = budget - s.cost;
  _updateBudgetDisplays();
  if(typeof logFinanceTransaction === 'function'){
    logFinanceTransaction('buy', 'Youth Scout ' + _scoutName(s), 'Youth Network', s.cost, selClub.budget, 'Scout hiring');
  }
  s.hired = true;
  s.staffId = 'staff' + (ACADEMY.nextScoutId++);
  s.region = null; s.criteria = 'Any'; s.status = 'idle';
  ACADEMY.scouts.push(s);
  if(typeof playClick === 'function') playClick();
  if(typeof showToast === 'function') showToast(_scoutName(s) + ' hired as Youth Scout');
  if(typeof refreshAcademyAll === 'function') refreshAcademyAll();
}

/* Release a hired scout back into the market (no refund) */
function releaseAcademyScout(id){
  var i = ACADEMY.scouts.findIndex(function(s){ return s.id === id; });
  if(i < 0) return;
  var s = ACADEMY.scouts[i];
  if(s.status === 'scouting'){ ACADEMY.assignments = ACADEMY.assignments.filter(function(a){ return a.scoutId !== id; }); }
  s.hired = false; s.status = 'idle'; s.region = null; s.criteria = 'Any';
  ACADEMY.scouts.splice(i,1);
  if(typeof showToast === 'function') showToast(_scoutName(s) + ' released from youth staff');
  if(typeof refreshAcademyAll === 'function') refreshAcademyAll();
}

/* Assign region + criteria to a hired scout */
function assignYouthScout(id, region, criteria){
  var s = ACADEMY.scouts.find(function(x){ return x.id === id; });
  if(!s) return;
  if(s.status === 'scouting'){ if(typeof showToast === 'function') showToast('Scout is mid-assignment'); return; }
  if(region) s.region = region;
  if(criteria) s.criteria = criteria;
  if(typeof showToast === 'function') showToast(_scoutName(s) + ' → ' + (s.region||'Global') + ' (' + s.criteria + ')');
  if(typeof refreshAcademyAll === 'function') refreshAcademyAll();
}

/* Start a 4–6 week scouting assignment */
function startYouthScouting(id, weeks){
  var s = ACADEMY.scouts.find(function(x){ return x.id === id; });
  if(!s || s.status === 'scouting') return;
  var region = s.region || YOUTH_REGIONS[Math.floor(Math.random()*YOUTH_REGIONS.length)];
  var w = weeks || (4 + Math.floor(Math.random()*3));
  ACADEMY.assignments.push({
    scoutId: id, region: region, criteria: s.criteria || 'Any',
    total: w, left: w, found: []
  });
  s.status = 'scouting';
  if(typeof showToast === 'function') showToast(_scoutName(s) + ' scouting ' + region + ' for ' + w + ' weeks');
  if(typeof refreshAcademyAll === 'function') refreshAcademyAll();
}

/* Weekly assignment progress — the real generator. Quality scales
   with experience (more finds) and judgement (higher ceiling). */
function _youthScoutTick(){
  if(ACADEMY.assignments.length === 0) return;
  var finished = [];
  ACADEMY.assignments.forEach(function(a){
    var s = ACADEMY.scouts.find(function(x){ return x.id === a.scoutId; });
    if(!s) return;
    a.left--;
    /* Weekly find chance: 25% + 15% per experience star */
    if(Math.random() < 0.25 + s.exp * 0.15){
      var p = _generateYouthPlayer(a.region, a.criteria, s);
      a.found.push(p);
      addYouthPlayer(p, 'Scouted (' + a.region + ')');
      ACADEMY.history.unshift({ n: p.n, pos: p.pos, age: p.age, ovr: p.ovr, pot: p.pot, region: a.region, by: _scoutName(s) });
      if(ACADEMY.history.length > 30) ACADEMY.history.pop();
      if(typeof showToast === 'function') showToast('Scout found ' + p.n + ' (' + p.pos + ', Pot ' + p.pot + ')');
    }
    if(a.left <= 0) finished.push(a);
  });
  finished.forEach(function(a){
    ACADEMY.assignments = ACADEMY.assignments.filter(function(x){ return x !== a; });
    var s = ACADEMY.scouts.find(function(x){ return x.id === a.scoutId; });
    if(s){ s.status = 'idle'; s.lastRegion = a.region; }
    if(typeof showToast === 'function') showToast('Scouting complete: ' + a.found.length + ' player(s) found');
  });
}

/* The real youth-player generator — feeds addYouthPlayer → YOUTHPLAYERS */
function _generateYouthPlayer(region, criteria, scout){
  var exp = scout ? scout.exp : 2, jud = scout ? scout.jud : 2;
  var pos = YOUTH_POS[Math.floor(Math.random()*YOUTH_POS.length)];
  /* Judgement lifts the potential ceiling (72–92 band) */
  var potBase = 74 + jud * 2 + Math.floor(Math.random()*6);
  var pot = Math.max(70, Math.min(93, potBase));
  var ovr = Math.max(46, Math.min(pot - 4, 50 + Math.floor(Math.random()*9) + Math.floor(exp/2)));
  var age = 15 + Math.floor(Math.random()*3);
  var first = YOUTH_NAME_FIRST[Math.floor(Math.random()*YOUTH_NAME_FIRST.length)];
  var last  = YOUTH_NAME_LAST [Math.floor(Math.random()*YOUTH_NAME_LAST.length)];
  var p = {
    n: first + ' ' + last,
    pos: pos, age: age, ovr: ovr, pot: pot,
    nat: YOUTH_NATIONS[Math.floor(Math.random()*YOUTH_NATIONS.length)],
    region: region || 'Global',
    joined: YOUTH_SCOUT_SOURCES[Math.floor(Math.random()*YOUTH_SCOUT_SOURCES.length)],
    scoutedBy: scout ? _scoutName(scout) : 'Academy'
  };
  YOUTH_ATTR_KEYS.forEach(function(k){
    var base = ovr + Math.floor(Math.random()*7) - 3;
    if(k === 'def_' && (pos==='ST'||pos==='LW'||pos==='RW')) base = ovr - 8 - Math.floor(Math.random()*6);
    if(k === 'sho' && (pos==='CB'||pos==='GK')) base = ovr - 8 - Math.floor(Math.random()*6);
    p[k] = Math.max(30, Math.min(70, base));
  });
  p.ovr = _youthOvr(p);
  return normalizeYouthPlayer(p);
}

/* ═══════════════════ YOUTH TOURNAMENT ═══════════════ */
function setupYouthTournament(){
  if(typeof selLeague === 'undefined' || !selLeague) return;
  var clubs = (typeof LEAGUES !== 'undefined') ? LEAGUES[selLeague].clubs : [];
  var others = clubs.filter(function(c){ return typeof selClub==='undefined' || !selClub || c.name !== selClub.name; });
  if(others.length === 0) return;
  var opp = others[Math.floor(Math.random()*others.length)];
  var stages = ['Quarter-Final','Semi-Final','Final'];
  ACADEMY.tourOpponent = opp;
  ACADEMY.tourStage = stages[Math.floor(Math.random()*Math.min(3, stages.length))];
  ACADEMY.tourDaysLeft = 45 + Math.floor(Math.random()*30);
  ACADEMY.tourEntered = false;
}

function enterYouthTournament(){
  if(ACADEMY.tourEntered) return;
  ACADEMY.tourEntered = true;
  if(typeof showToast === 'function') showToast('Youth squad entered the ' + ACADEMY.tourStage);
  if(typeof refreshAcademyAll === 'function') refreshAcademyAll();
}

/* Weekly: countdown; on match week the youth XI plays a simulated tie.
   Winning develops players faster (big XP bonus), losing still teaches. */
function _youthTournamentTick(){
  if(!ACADEMY.tourOpponent) return;
  ACADEMY.tourDaysLeft--;
  if(ACADEMY.tourDaysLeft > 0) return;

  var squad = getYouthPlayers();
  var xi = squad.slice().sort(function(a,b){ return _youthRating(b) - _youthRating(a); }).slice(0, 11);
  if(xi.length < 5){ _youthTournamentReset(); return; }

  var myStr = 0; xi.forEach(function(p){ myStr += _youthRating(p); }); myStr /= xi.length;
  var oppStr = (ACADEMY.tourOpponent.rating || 75) * 0.72;
  var diff = myStr - oppStr;
  /* Poisson goals with the same feel as the senior engine */
  var myXg = Math.max(0.2, 1.35 * (1 + diff/50));
  var opXg = Math.max(0.2, 1.35 * (1 - diff/50));
  var myG = _poisson(myXg), opG = _poisson(opXg);

  var msg;
  if(myG > opG){
    msg = 'Youth ' + ACADEMY.tourStage + ' won ' + myG + '-' + opG + ' vs ' + (ACADEMY.tourOpponent.name||'Opponent');
    xi.forEach(function(p){ ACADEMY.xp[p.n] = (ACADEMY.xp[p.n]||0) + 30; });
  } else if(myG === opG){
    msg = 'Youth ' + ACADEMY.tourStage + ' drawn ' + myG + '-' + opG + ' vs ' + (ACADEMY.tourOpponent.name||'Opponent');
    xi.forEach(function(p){ ACADEMY.xp[p.n] = (ACADEMY.xp[p.n]||0) + 15; });
  } else {
    msg = 'Youth ' + ACADEMY.tourStage + ' lost ' + myG + '-' + opG + ' vs ' + (ACADEMY.tourOpponent.name||'Opponent');
    xi.forEach(function(p){ ACADEMY.xp[p.n] = (ACADEMY.xp[p.n]||0) + 8; });
  }
  if(typeof showToast === 'function') showToast(msg);
  _youthTournamentReset();
}

function _youthTournamentReset(){
  ACADEMY.tourEntered = false;
  setupYouthTournament();
}

function _poisson(L){
  var k=0, p=Math.exp(-L), c=p, r=Math.random();
  while(r > c && k < 8){ k++; p *= L/k; c += p; }
  return k;
}

/* ═══════════════════ SEASON ROLLOVER ═══════════════ */
function youthSeasonRollover(){
  var list = getYouthPlayers();
  var ready = [], leaving = [];
  list.forEach(function(p){
    p.age++;
    if(p.ovr >= p.pot - 1 && p.pot >= 72) ready.push(p);
    else if(p.age >= 19 && p.pot < 70) leaving.push(p);
  });
  /* Graduate: older players near potential leave the academy.
     Returning them to a club roster would need a senior-DB write —
     out of scope here, so they simply leave with a message. */
  ready.forEach(function(p){
    if(typeof showToast === 'function') showToast(p.n + ' graduated from the Academy (OVR ' + p.ovr + ')');
    var i = YOUTHPLAYERS.indexOf(p); if(i > -1) YOUTHPLAYERS.splice(i,1);
  });
  leaving.forEach(function(p){
    if(typeof showToast === 'function') showToast(p.n + ' was released by the Academy');
    var i = YOUTHPLAYERS.indexOf(p); if(i > -1) YOUTHPLAYERS.splice(i,1);
  });
  setupYouthTournament();
}

/* ── Default assignment on career start (hooked from main.js) ── */
function academyCareerInit(){
  buildScoutPool();
  setupYouthTournament();
}

/* ═══ THE one weekly tick — called by the match engine after every
   match (1 match ≈ 1 week). Drives development, scouting and the
   youth tournament together. ═══ */
function academyWeeklyTick(){
  youthWeeklyProgress();
  _youthTournamentTick();
}
