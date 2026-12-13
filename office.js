/* ═══════════════════════════════════════════════════════════
   office.js — Office / Club Management System
   ─────────────────────────────────────────────────────────
   Sub-systems (all data-driven from the real game state):
   • FIN ledger      — every euro in/out with categories + dates
   • GAME DATE       — derived from seasonSchedule (never stale)
   • Objectives      — live progress from table/academy/finances
   • Standings       — reads leagueTable (same data as League)
   • Calendar        — fixtures, windows, events on real dates
   • My Career       — managerProfile + milestones + records
═══════════════════════════════════════════════════════════ */

var officeView = 'hub';          /* hub|objectives|standings|calendar|finances|career */
var officeStdCompIdx = 0;        /* competition selected in Standings */
var finView = 'overview';        /* overview|transactions|budget */
var finTxSelected = null;        /* selected category in Transactions */
var officeCalSelectedDay = null; /* selected day in calendar */

/* ═══════════════ 1. GAME DATE (from seasonSchedule) ═══════════════ */

var MONTHS_ORDER = ['June','July','August','September','October','November','December','January','February','March','April','May'];
var MONTH_IDX = {}; MONTHS_ORDER.forEach(function(m,i){ MONTH_IDX[m] = i; });
var activeCalMonth = 'August';

function monthYear(m){
  return (m==='August'||m==='September'||m==='October'||m==='November'||m==='December') ? 2026 : 2027;
}
function monthIndex(m){ return MONTH_IDX[m] !== undefined ? MONTH_IDX[m] : 8; }

/* Today = the club's next fixture date (advances automatically as
   matches are played — always in sync with the game clock). */
function gameToday(){
  var fallback = { m:'August', d:15, y:2026 };
  if(typeof seasonSchedule === 'undefined' || !seasonSchedule || typeof selClub==='undefined' || !selClub) return fallback;
  var f = seasonSchedule.find(function(x){
    return !x.played && (x.home === selClub.name || x.away === selClub.name);
  });
  if(!f) return { m:'May', d:31, y:2027 };
  return { m:f.month, d:f.day, y:monthYear(f.month) };
}
function dateNum(d){ return Date.UTC(d.y, monthIndex(d.m), d.d); }
function daysBetween(a, b){ return Math.round((dateNum(b) - dateNum(a)) / 86400000); }
function fmtDate(d){ return d.m.slice(0,3).toUpperCase() + ' ' + d.d; }

/* Transfer windows */
function transferWindows(){ return [
  { label:'Summer Window', from:{m:'July',d:1,y:2026},    to:{m:'August',d:31,y:2026} },
  { label:'Winter Window', from:{m:'January',d:1,y:2027}, to:{m:'January',d:31,y:2027} }
];}
function windowState(today){
  var t = dateNum(today);
  var wins = transferWindows();
  for(var i=0;i<wins.length;i++){
    if(t >= dateNum(wins[i].from) && t <= dateNum(wins[i].to)){
      return { open:true, name:wins[i].label, days: daysBetween(today, wins[i].to) };
    }
  }
  /* next upcoming window */
  for(var j=0;j<wins.length;j++){
    if(dateNum(wins[j].from) > t){
      return { open:false, name:wins[j].label, days: daysBetween(today, wins[j].from) };
    }
  }
  return { open:false, name:'Window closed', days:0 };
}

/* ═══════════════ 2. FINANCE LEDGER ═══════════════ */

var FIN = {
  initial: 0,                 /* captured at career start */
  ledger: [],                 /* {date,type:'in'|'out',category,label,amount,budgetAfter} */
  monthly: {},                /* month name → net change (from ledger) */
  weeklySnap: [],             /* budget snapshots per week */
  milestones: [],             /* career milestones */
  seasons: []                 /* season summaries (future rollovers) */
};

var FIN_CATS = {
  initial:   { label:'Initial Budget',  kind:'in'  },
  prize:     { label:'Prize Money',     kind:'in'  },
  tickets:   { label:'Ticket Sales',    kind:'in'  },
  shirts:    { label:'Shirt Sales',     kind:'in'  },
  sponsor:   { label:'Sponsorship',     kind:'in'  },
  reward:    { label:'Objective Reward',kind:'in'  },
  sold:      { label:'Sold Players',    kind:'in'  },
  wages:     { label:'Player Wages',    kind:'out' },
  bought:    { label:'Bought Players',  kind:'out' },
  scouting:  { label:'Scouting Network',kind:'out' },
  facilities:{ label:'Facilities',      kind:'out' }
};

/* Record a real financial event. type 'in'|'out', category from FIN_CATS. */
function finLog(type, category, label, amount, date){
  var cat = FIN_CATS[category] || { label:category, kind:type };
  var d = date || gameToday();
  var budgetAfter = (typeof selClub !== 'undefined' && selClub) ? (typeof parseBudgetStr === 'function' ? parseBudgetStr(selClub.budget) : 0) : 0;
  var entry = {
    date: { m:d.m, d:d.d, y:d.y },
    week: (typeof matchDay !== 'undefined') ? matchDay : 0,
    type: type, category: category, catLabel: cat.label,
    label: label || cat.label,
    amount: Math.abs(Math.round(amount)),
    budgetAfter: budgetAfter
  };
  FIN.ledger.push(entry);
  /* the starting budget is not a "change" — keep monthly bars meaningful */
  if(category !== 'initial'){
    var sign = type === 'in' ? 1 : -1;
    FIN.monthly[d.m] = (FIN.monthly[d.m] || 0) + sign * entry.amount;
  }
  return entry;
}

/* Season totals from the real ledger — the starting budget is capital,
   not earnings, so 'initial' is excluded from operating profit */
function finTotals(){
  var earnings = 0, expenses = 0;
  FIN.ledger.forEach(function(e){
    if(e.category === 'initial') return;
    if(e.type === 'in') earnings += e.amount; else expenses += e.amount;
  });
  return { earnings: earnings, expenses: expenses, profit: earnings - expenses };
}
function finCatTotals(){
  var out = {};
  FIN.ledger.forEach(function(e){
    if(!out[e.category]) out[e.category] = { label: e.catLabel, kind: e.type, total: 0, count: 0, entries: [] };
    out[e.category].total += e.amount;
    out[e.category].count++;
    out[e.category].entries.push(e);
  });
  return out;
}

/* Money formatting (reference uses £) */
function finMoney(v){
  var neg = v < 0; v = Math.abs(Math.round(v));
  var s;
  if(v >= 1000000){
    var m = v/1000000;
    s = '£' + (m >= 10 ? m.toFixed(1) : m.toFixed(2)) + 'M';
  } else if(v >= 1000){
    s = '£' + Math.round(v/1000) + 'K';
  } else s = '£' + v;
  return (neg ? '-' : '') + s;
}
function finMoneyShort(v){
  var neg = v < 0; v = Math.abs(Math.round(v));
  var s;
  if(v >= 1000000){ var m=v/1000000; s = '£' + (m>=10?Math.round(m):m.toFixed(1)) + 'M'; }
  else if(v >= 1000) s = '£' + Math.round(v/1000) + 'K';
  else s = '£' + v;
  return (neg ? '-' : '') + s;
}

/* ═══════════════ 3. WEEKLY ECONOMY TICK (called by match engine) ═══════════════ */

function officeWeeklyTick(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var rating = selClub.rating || 75;

  /* — Player wages (weekly, from the real squad) — */
  var wage = 0;
  if(typeof getClubPlayers === 'function' && typeof shContract === 'function'){
    getClubPlayers(selClub.name).forEach(function(p){ wage += shContract(p).wage; });
  }
  if(wage > 0) finLog('out','wages','Weekly player wages', wage);

  /* — Shirt / merchandise sales (weekly, rating-driven) — */
  var shirts = Math.round(((rating-60)*900000 + 4000000) / 38 * (0.8 + Math.random()*0.4));
  finLog('in','shirts','Weekly shirt & merchandise sales', Math.max(20000, shirts));

  /* — Match income from the game just played — */
  if(typeof seasonSchedule !== 'undefined' && seasonSchedule && typeof matchDay !== 'undefined'){
    var f = seasonSchedule.find(function(x){
      return x.played && x.score && x.round === matchDay && (x.home === selClub.name || x.away === selClub.name);
    });
    if(f){
      var isHome = f.home === selClub.name;
      var my = isHome ? f.score.homeScore : f.score.awayScore;
      var op = isHome ? f.score.awayScore : f.score.homeScore;
      var res = my > op ? 'W' : my === op ? 'D' : 'L';
      /* Prize money by result */
      var prize = Math.round((150000 + (rating-70)*10000) * (res==='W' ? 1 : res==='D' ? 0.6 : 0.3));
      finLog('in','prize','Matchday ' + matchDay + ' prize money (' + res + ')', Math.max(20000, prize));
      /* Ticket sales for home fixtures */
      if(isHome){
        var gate = 200000 + (rating-70)*30000 + my*15000;
        finLog('in','tickets','Matchday ' + matchDay + ' ticket sales', Math.max(50000, gate));
      }
    }
  }

  /* — Weekly budget snapshot for the trend — */
  var cur = typeof parseBudgetStr === 'function' ? parseBudgetStr(selClub.budget) : 0;
  FIN.weeklySnap.push({ week: matchDay||0, budget: cur });

  /* — Objective completion check (rewards) — */
  checkObjectives();
}

/* ═══════════════ 4. OBJECTIVES ═══════════════ */

var OFFICE = { objectives: [] };

function officeCareerInit(){
  if(typeof selClub === 'undefined' || !selClub) return;
  /* capture the real starting budget */
  FIN.initial = (typeof parseBudgetStr === 'function') ? parseBudgetStr(selClub.budget) : 0;
  FIN.ledger = []; FIN.monthly = {}; FIN.weeklySnap = []; FIN.milestones = [];
  finLog('in','initial','Season starting budget', FIN.initial);
  generateObjectives();
  addMilestone('Appointed as manager of ' + selClub.name);
}

/* Objectives derive from club stature — progress is computed live */
function generateObjectives(){
  var rating = selClub.rating || 75;
  var clubs = (typeof LEAGUES !== 'undefined' && typeof selLeague !== 'undefined' && LEAGUES[selLeague]) ? LEAGUES[selLeague].clubs : [];
  var rank = 1; clubs.forEach(function(c){ if(c.rating > rating) rank++; });
  var total = clubs.length || 20;
  /* Board target: elite clubs → title/top4, mid → top half, small → survival */
  var posTarget = Math.max(1, Math.min(total, Math.round(rank * 0.6)));
  OFFICE.objectives = [
    { id:'pos',    short:true,  label:'Finish ' + (posTarget <= 4 ? 'in the top ' + posTarget : 'above position ' + posTarget),
      detail:'League position target set by the board.', target:1, progress:0, done:false, reward:4000000, board:true },
    { id:'wins',   short:true,  label:'Win 5 matches', detail:'Collect 5 wins in any competition.',
      target:5, progress:0, done:false, reward:1500000 },
    { id:'scout',  short:false, label:'Sign ' + (rating >= 82 ? 3 : 2) + ' youth players', detail:'Discover talents through the Academy scouting network.',
      target: rating >= 82 ? 3 : 2, progress:0, done:false, reward:1000000 },
    { id:'finance',short:false, label:'Keep the club profitable', detail:'Positive balance across the season ledger.',
      target:1, progress:0, done:false, reward:2000000 }
  ];
}

/* Live progress — computed from the actual game state every check */
function objectiveProgress(o){
  var done = 0;
  if(o.id === 'pos'){
    var pos = myLeaguePosition();
    var rating = selClub ? selClub.rating : 75;
    var rank = 1;
    var clubs = (typeof LEAGUES !== 'undefined' && typeof selLeague !== 'undefined' && LEAGUES[selLeague]) ? LEAGUES[selLeague].clubs : [];
    clubs.forEach(function(c){ if(c.rating > rating) rank++; });
    var posTarget = Math.max(1, Math.min(clubs.length||20, Math.round(rank*0.6)));
    return { val: (pos > 0 && pos <= posTarget) ? 1 : 0, txt: pos > 0 ? 'Pos ' + pos : '—' };
  }
  if(o.id === 'wins'){
    var w = (typeof leagueTable !== 'undefined' && typeof selClub!=='undefined' && selClub && leagueTable[selClub.name]) ? (leagueTable[selClub.name].w||0) : 0;
    return { val: Math.min(w, o.target), txt: w + '/' + o.target + ' wins' };
  }
  if(o.id === 'scout'){
    var n = (typeof ACADEMY !== 'undefined') ? ACADEMY.history.length : 0;
    return { val: Math.min(n, o.target), txt: n + '/' + o.target + ' signed' };
  }
  if(o.id === 'finance'){
    var t = finTotals();
    var op = t.earnings - t.expenses;
    return { val: op > 0 ? 1 : 0, txt: finMoneyShort(op) + ' (operating)' };
  }
  return { val: done, txt: '' };
}

function checkObjectives(){
  OFFICE.objectives.forEach(function(o){
    if(o.done) return;
    var p = objectiveProgress(o);
    o.progress = p.val;
    o.progressTxt = p.txt;
    if(p.val >= o.target){
      o.done = true;
      if(typeof selClub !== 'undefined' && selClub){
        var budget = typeof parseBudgetStr === 'function' ? parseBudgetStr(selClub.budget) : 0;
        selClub.budget = budget + o.reward;
        finLog('in','reward','Objective complete: ' + o.label, o.reward);
        if(typeof showToast === 'function') showToast('Objective complete: ' + o.label + ' (+' + finMoneyShort(o.reward) + ')');
        if(typeof _updateBudgetDisplays === 'function') _updateBudgetDisplays();
      }
      addMilestone('Achieved: ' + o.label);
    }
  });
}

function myLeaguePosition(){
  if(typeof leagueTable === 'undefined' || typeof selClub==='undefined' || !selClub || !leagueTable[selClub.name]) return 0;
  var sorted = Object.keys(leagueTable).map(function(n){ return { n:n, t:leagueTable[n] }; });
  sorted.sort(function(a,b){
    if(b.t.pts !== a.t.pts) return b.t.pts - a.t.pts;
    return (b.t.gf - b.t.ga) - (a.t.gf - a.t.ga);
  });
  var idx = sorted.findIndex(function(x){ return x.n === selClub.name; });
  return idx + 1;
}

function addMilestone(txt){
  var d = gameToday();
  FIN.milestones.unshift({ txt: txt, date: fmtDate(d) + ' ' + d.y });
  if(FIN.milestones.length > 20) FIN.milestones.pop();
}

/* ═══════════════ 5. OFFICE NAVIGATION / VIEWS ═══════════════ */

function buildOfficeScreen(){
  if(typeof selClub === 'undefined' || !selClub) return;
  if(!FIN.initial && typeof parseBudgetStr === 'function') officeCareerInit();
  showOfficeHub();
}

function _officeShow(v){
  officeView = v;
  ['hub','objectives','standings','calendar','finances','career'].forEach(function(k){
    var el = document.getElementById('office' + k.charAt(0).toUpperCase() + k.slice(1) + 'View');
    if(el) el.classList.toggle('is-open', k === v);
  });
  ofSyncNavChips();
}

/* Return-to-hub entry point (used by the unified nav + the Office chip) */
function openOfficeHub(){
  if(typeof selClub === 'undefined' || !selClub) return;
  _officeShow('hub');
  renderOfficeHub();
  var st = (typeof unifiedNav !== 'undefined') ? unifiedNav.state() : null;
  if(st && st.section === 'office' && st.sub) unifiedNav.sub('office','hub','Office');
}

function showOfficeHub(){
  _officeShow('hub');
  renderOfficeHub();
  if(typeof unifiedNav !== 'undefined' && unifiedNav.state().section === 'office'){
    /* stay on hub — clear sub state */
    if(unifiedNav.state().sub) unifiedNav.sub('office','hub','Office');
  }
}
function openOfficeObjectives(){ playClick(); _officeShow('objectives'); renderOfficeObjectives(); unifiedSub('office','objectives','Objectives'); }
function openOfficeStandings(){ playClick(); _officeShow('standings'); renderOfficeStandings(); unifiedSub('office','standings','Standings'); }
function openOfficeCalendar(){ playClick(); _officeShow('calendar'); renderOfficeCalendar(); unifiedSub('office','calendar','Calendar'); }
function openOfficeFinances(){ playClick(); _officeShow('finances'); switchFinTab(finView); unifiedSub('office','finances','Finances'); }
function openOfficeCareer(){ playClick(); _officeShow('career'); renderOfficeCareer(); unifiedSub('office','career','My Career'); }

function openOfficeCard(view){
  if(view === 'objectives') openOfficeObjectives();
  else if(view === 'standings') openOfficeStandings();
  else if(view === 'calendar') openOfficeCalendar();
  else if(view === 'finances') openOfficeFinances();
  else if(view === 'career') openOfficeCareer();
}

/* ═══════════════ 6. OFFICE HUB (ref: office1.jpg / office2.jpg) ═══════════════ */

function renderOfficeHub(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var t = finTotals();
  var budget = typeof parseBudgetStr === 'function' ? parseBudgetStr(selClub.budget) : 0;
  var spent = t.expenses;
  var total = budget + spent;
  var week = (typeof matchDay !== 'undefined') ? matchDay : 1;

  /* Objectives card — live short-term counter */
  var shorts = OFFICE.objectives.filter(function(o){ return o.short; });
  var shortDone = shorts.filter(function(o){ return o.done; }).length;
  setTxt('ofHubObjCount', shortDone + '/' + shorts.length);
  var objSec = document.getElementById('ofHubObjBoard');
  if(objSec) objSec.textContent = OFFICE.objectives.some(function(o){ return o.board; }) ? 'Board: ' + (OFFICE.objectives.find(function(o){return o.board;}).progressTxt || 'In progress') : 'Short Term';

  /* Standings card — 4 clubs around my position */
  var wrap = document.getElementById('ofHubStandings');
  if(wrap){
    var rows = standingsAround(2);
    if(rows.length){
      wrap.innerHTML = '<div class="of-mini-head"><span>Pos</span><span>Club</span><span>Pts</span></div>' +
        rows.map(function(r){
          return '<div class="of-mini-row'+(r.me?' me':'')+'"><span>'+r.pos+'</span><span class="of-mini-club">'+(r.me? '&#9654; ':'')+r.name+'</span><span>'+r.t.pts+'</span></div>';
        }).join('');
    } else {
      wrap.innerHTML = '<div class="of-hub-empty">Season not started</div>';
    }
  }

  /* Calendar card — next fixture */
  var calNext = document.getElementById('ofHubNextFix');
  if(calNext){
    var next = null;
    if(typeof seasonSchedule !== 'undefined' && seasonSchedule){
      next = seasonSchedule.find(function(x){ return !x.played && (x.home === selClub.name || x.away === selClub.name); });
    }
    calNext.innerHTML = next
      ? '<span class="of-next-line">' + (next.home === selClub.name ? 'vs ' : 'at ') + getShortClubName(next.home === selClub.name ? next.away : next.home) + '</span><span class="of-next-date">' + next.month + ' ' + next.day + '</span>'
      : '<span class="of-next-line">Season complete</span>';
  }

  /* Budget card — donut + numbers */
  setTxt('ofHubTotal', finMoneyShort(budget));
  setTxt('ofHubWeek', 'Week ' + week);
  setTxt('ofHubCurrent', finMoneyShort(budget));
  setTxt('ofHubSpent', finMoneyShort(spent));
  var donut = document.getElementById('ofHubDonut');
  if(donut){
    var frac = total > 0 ? Math.max(0.04, Math.min(0.96, budget/total)) : 0.5;
    var C = 2 * Math.PI * 15.9155;
    donut.innerHTML =
      '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="#e87040" stroke-width="3.2"/>' +
      '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="#3ddc84" stroke-width="3.2" stroke-dasharray="' + (C*frac) + ' ' + C + '" stroke-linecap="round" transform="rotate(-90 21 21)"/>';
  }

  /* Career card — live trophy count */
  var careerLine = document.getElementById('ofHubCareer');
  if(careerLine){
    var trophies = (typeof managerProfile !== 'undefined' && managerProfile.trophies) ? managerProfile.trophies.length : 0;
    var rec = (typeof managerProfile !== 'undefined' && managerProfile.history) ? managerProfile.history : {wins:0,draws:0,losses:0};
    careerLine.innerHTML = trophies > 0
      ? '<span class="of-career-big">' + trophies + ' Trophy' + (trophies>1?'ies':'') + '</span><span class="of-career-sub">' + rec.wins + 'W · ' + rec.draws + 'D · ' + rec.losses + 'L</span>'
      : '<span class="of-career-sub">Look back at what you\'ve achieved so far. Your trophies and records are here.</span>';
  }
}

/* Legacy no-ops — cards now open their screen directly on tap */
function selectOfficeCard(el, view){ if(view) openOfficeCard(view); }
function enterOfficeSelected(){ openOfficeCard(window.__ofSelCard || 'objectives'); }

/* Clubs around my league position for the mini standings */
function standingsAround(perSide){
  if(typeof leagueTable === 'undefined' || typeof selClub==='undefined' || !selClub) return [];
  var entries = Object.keys(leagueTable).map(function(n){ return { n:n, t:leagueTable[n] }; });
  if(!entries.length) return [];
  entries.sort(function(a,b){
    if(b.t.pts !== a.t.pts) return b.t.pts - a.t.pts;
    return (b.t.gf - b.t.ga) - (a.t.gf - a.t.ga);
  });
  var myIdx = entries.findIndex(function(x){ return x.n === selClub.name; });
  if(myIdx < 0) myIdx = 0;
  var lo = Math.max(0, myIdx - perSide), hi = Math.min(entries.length - 1, myIdx + perSide);
  var out = [];
  for(var i = lo; i <= hi; i++){
    out.push({ pos:i+1, name:getShortClubName(entries[i].n), t:entries[i].t, me:entries[i].n === selClub.name });
  }
  return out;
}

/* ═══════════════ 7. OBJECTIVES VIEW ═══════════════ */

function renderOfficeObjectives(){
  var wrap = document.getElementById('ofObjList');
  if(!wrap) return;
  checkObjectives();
  var shorts = OFFICE.objectives.filter(function(o){ return o.short; });
  var longs  = OFFICE.objectives.filter(function(o){ return !o.short; });

  function card(o, kind){
    var p = objectiveProgress(o);
    var pct = Math.min(100, Math.round(p.val / o.target * 100));
    return '<div class="of-obj-card'+(o.done?' done':'')+'">' +
      '<div class="of-obj-top"><span class="of-obj-kind">'+kind+'</span>' +
      '<span class="of-obj-status" style="color:'+(o.done?'#3ddc84':'rgba(214,225,239,.5)')+'">'+(o.done?'✓ Complete':'In Progress')+'</span></div>' +
      '<div class="of-obj-label">'+o.label+'</div>' +
      '<div class="of-obj-detail">'+o.detail+'</div>' +
      '<div class="of-obj-bar"><div class="of-obj-fill" style="width:'+pct+'%"></div></div>' +
      '<div class="of-obj-meta"><span>'+p.txt+'</span><span style="color:#3ddc84;">Reward '+finMoneyShort(o.reward)+'</span></div>' +
    '</div>';
  }
  wrap.innerHTML =
    '<div class="of-obj-sect">Short Term</div>' + shorts.map(function(o){ return card(o,'SHORT'); }).join('') +
    '<div class="of-obj-sect">Long Term</div>' + longs.map(function(o){ return card(o,'LONG'); }).join('');
}

/* ═══════════════ 8. STANDINGS VIEW (competition switcher) ═══════════════
   Every competition comes from real game data:
   • domestic leagues      → LEAGUES, with the live leagueTable for selLeague
   • UEFA Champions League → real UCL fixtures in seasonSchedule
   Competitions the save does not simulate yet show their real club list
   with zeroed records — no invented results. */

function officeStandingsComps(){
  var out = [];
  if(typeof LEAGUES !== 'undefined'){
    var keys = Object.keys(LEAGUES);
    keys.sort(function(a,b){
      if(a === selLeague) return -1;
      if(b === selLeague) return 1;
      return 0;
    });
    keys.forEach(function(k){
      out.push({ key:'league:'+k, name:k, short:getShortCompName(k), kind:'league', league:k });
    });
  }
  if(typeof seasonSchedule !== 'undefined' && seasonSchedule &&
     seasonSchedule.some(function(f){ return f.type === 'ucl'; })){
    out.push({ key:'ucl', name:'UEFA Champions League', short:'UCL', kind:'ucl' });
  }
  return out;
}

function officeCycleCompetition(dir){
  var comps = officeStandingsComps();
  if(!comps.length) return;
  officeStdCompIdx = (officeStdCompIdx + dir + comps.length) % comps.length;
  playClick();
  renderOfficeStandings();
}

/* UCL table from played Champions League fixtures only. */
function officeUclTable(){
  var t = {};
  if(typeof seasonSchedule === 'undefined' || !seasonSchedule) return t;
  function ensure(n){
    if(!t[n]) t[n] = { p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0 };
  }
  seasonSchedule.forEach(function(f){
    if(f.type !== 'ucl' || !f.played || !f.score) return;
    ensure(f.home); ensure(f.away);
    var hg = f.score.homeScore, ag = f.score.awayScore;
    var h = t[f.home], a = t[f.away];
    h.p++; a.p++; h.gf += hg; h.ga += ag; a.gf += ag; a.ga += hg;
    if(hg > ag){ h.w++; a.l++; h.pts += 3; }
    else if(hg < ag){ a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  });
  return t;
}

/* Domestic table: live leagueTable for selLeague, real club list otherwise. */
function officeLeagueTable(leagueName){
  var t = {};
  var lg = (typeof fbGetLeague === 'function') ? fbGetLeague(leagueName) : null;
  var lgId = lg ? String(lg.id) : leagueName;
  var clubs = lg ? lg.clubs : ((typeof LEAGUES !== 'undefined' && LEAGUES[leagueName]) ? LEAGUES[leagueName].clubs : []);
  var live = (lgId === selLeague && typeof leagueTable !== 'undefined') ? leagueTable : null;
  clubs.forEach(function(c){
    t[c.name] = (live && live[c.name]) ? live[c.name] : { p:0, w:0, d:0, l:0, gf:0, ga:0, pts:0 };
  });
  return t;
}

/* Next unplayed opponent in this competition (for the crest column). */
function officeNextOpponent(clubName, comp){
  if(typeof seasonSchedule === 'undefined' || !seasonSchedule) return '';
  var f = seasonSchedule.find(function(x){
    if(x.played) return false;
    if(x.home !== clubName && x.away !== clubName) return false;
    if(comp.kind === 'ucl') return x.type === 'ucl';
    return x.type === 'league' && x.competition === comp.league;
  });
  if(!f) return '';
  return f.home === clubName ? f.away : f.home;
}

function renderOfficeStandings(){
  var wrap = document.getElementById('ofStdList');
  if(!wrap) return;

  var comps = officeStandingsComps();
  if(!comps.length){ wrap.innerHTML = '<div class="of-hub-empty">No competitions available.</div>'; return; }
  if(officeStdCompIdx < 0 || officeStdCompIdx >= comps.length) officeStdCompIdx = 0;
  var comp = comps[officeStdCompIdx];

  var table = comp.kind === 'ucl' ? officeUclTable() : officeLeagueTable(comp.league);
  var entries = Object.keys(table).map(function(n){ return { n:n, t:table[n] }; });
  entries.sort(function(a,b){
    if((b.t.pts||0) !== (a.t.pts||0)) return (b.t.pts||0) - (a.t.pts||0);
    var gdA = (a.t.gf||0) - (a.t.ga||0), gdB = (b.t.gf||0) - (b.t.ga||0);
    if(gdB !== gdA) return gdB - gdA;
    return (b.t.w||0) - (a.t.w||0);
  });

  var head = document.getElementById('ofStdLeague');
  if(head) head.textContent = comp.name;
  var logo = document.getElementById('ofStdLogo');
  if(logo) logo.textContent = comp.short;
  var season = document.getElementById('ofStdSeason');
  if(season){
    var y1 = monthYear('August'), y2 = monthYear('May');
    season.textContent = y1 + '/' + String(y2).slice(-2);
  }

  if(entries.length === 0){
    wrap.innerHTML = '<div class="of-hub-empty">No standings yet — play a match.</div>';
    return;
  }

  var total = entries.length;
  var html = '';
  entries.forEach(function(e, i){
    var pos = i + 1;
    var me = typeof selClub !== 'undefined' && selClub && e.n === selClub.name;
    var gd = (e.t.gf||0) - (e.t.ga||0);
    var opp = officeNextOpponent(e.n, comp);

    if(comp.kind === 'league'){
      if(pos === 1) html += '<div class="of-std-sect">Champions</div>';
      if(pos === 5) html += '<div class="of-std-sect">UEFA Champions League</div>';
      if(pos === 6) html += '<div class="of-std-sect">UEFA Europa League</div>';
      if(pos === 7) html += '<div class="of-std-sect">UEFA Conference League</div>';
      if(pos === total - 2) html += '<div class="of-std-sect">Relegation</div>';
    } else {
      if(pos === 1) html += '<div class="of-std-sect">Knockout Phase</div>';
      if(pos === Math.min(9, total)) html += '<div class="of-std-sect">Eliminated</div>';
    }

    html += '<div class="of-std-row'+(me?' is-me':'')+'">' +
      '<span class="of-std-poscell">'+pos+'</span>' +
      '<span class="of-std-club">' +
        '<span class="of-std-crest">'+fbClubCrest(e.n)+'</span>' +
        '<span class="of-std-clubname">'+e.n+'</span>' +
      '</span>' +
      '<span class="of-std-num">'+(e.t.p||0)+'</span>' +
      '<span class="of-std-num">'+(e.t.w||0)+'</span>' +
      '<span class="of-std-num">'+(e.t.d||0)+'</span>' +
      '<span class="of-std-num">'+(e.t.l||0)+'</span>' +
      '<span class="of-std-num">'+(e.t.gf||0)+'</span>' +
      '<span class="of-std-num">'+(e.t.ga||0)+'</span>' +
      '<span class="of-std-num '+(gd>0?'of-std-gdpos':gd<0?'of-std-gdneg':'')+'">'+(gd>0?'+':'')+gd+'</span>' +
      '<span class="of-std-pts">'+(e.t.pts||0)+'</span>' +
      '<span class="of-std-next">'+(opp?'<span class="of-std-crest">'+fbClubCrest(opp)+'</span>':'<span class="of-std-none">—</span>')+'</span>' +
    '</div>';
  });
  wrap.innerHTML = html;
  wrap.scrollTop = 0;
}

/* ═══════════════ 9. CALENDAR (ref: office_calender.jpg) ═══════════════ */

/* All events on a given day (fixtures for my club + windows + tournaments) */
function eventsOnDay(m, d){
  var evs = [];
  var y = monthYear(m);
  if(typeof seasonSchedule !== 'undefined' && seasonSchedule && typeof selClub !== 'undefined' && selClub){
    seasonSchedule.forEach(function(f){
      if(f.month === m && f.day === d && (f.home === selClub.name || f.away === selClub.name)){
        evs.push({ kind:'fixture', f:f });
      }
    });
    /* league-wide matchday dots */
    var anyLeague = seasonSchedule.some(function(f){ return f.month === m && f.day === d && f.type === 'league'; });
    if(anyLeague && !evs.some(function(e){ return e.kind==='fixture'; })){
      evs.push({ kind:'league' });
    }
  }
  transferWindows().forEach(function(w){
    if(w.from.m === m && w.from.d === d) evs.push({ kind:'window-open', label:w.label });
    if(w.to.m === m && w.to.d === d) evs.push({ kind:'window-close', label:w.label });
  });
  if(typeof ACADEMY !== 'undefined' && ACADEMY.tourOpponent && ACADEMY.tourDaysLeft !== undefined){
    /* youth tournament roughly lands on its countdown end within the current month */
    var today = gameToday();
    if(m === today.m && d === today.d && daysBetween(today, {m:m,d:d,y:monthYear(m)}) === 0 && ACADEMY.tourDaysLeft <= 1){
      evs.push({ kind:'youth', label:'Youth ' + ACADEMY.tourStage });
    }
  }
  return evs;
}

function renderOfficeCalendar(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var today = gameToday();
  if(!activeCalMonth) activeCalMonth = today.m;
  if(!officeCalSelectedDay) officeCalSelectedDay = { m:today.m, d:today.d, y:monthYear(today.m) };

  /* — Month navigation (reference: months across the top) — */
  renderOfficeCalendarMonths();

  var sel = officeCalSelectedDay;
  var selYear = sel.y || monthYear(sel.m);

  /* — Left information panel — */
  var dEl = document.getElementById('ofCalDate');
  if(dEl){
    var dow = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'][(new Date(selYear, monthIndex(sel.m), sel.d).getDay())];
    dEl.innerHTML = '<span class="of-cal-dow">'+dow+', '+sel.m.toUpperCase()+' '+sel.d+'</span><span class="of-cal-year">'+selYear+'</span>';
  }
  setTxt('ofCalLeague', (typeof selLeague !== 'undefined') ? (typeof CS_LEAGUE_DISPLAY !== 'undefined' && CS_LEAGUE_DISPLAY[selLeague] ? CS_LEAGUE_DISPLAY[selLeague] : selLeague) : '—');
  setTxt('ofCalClub', typeof getShortClubName === 'function' ? getShortClubName(selClub.name) : selClub.name);
  var crest = document.getElementById('ofCalCrest');
  if(crest) crest.innerHTML = (typeof fbClubCrest === 'function') ? fbClubCrest(selClub.name) : '';

  var ws = windowState({ m:sel.m, d:sel.d, y:selYear });
  var winEl = document.getElementById('ofCalWindow');
  if(winEl){
    winEl.innerHTML = ws.open
      ? '<span class="of-win-open">'+ws.name+' Open</span><span class="of-win-days">'+ws.days+' Days</span><span class="of-win-sub">Until Window Closes</span>'
      : '<span class="of-win-closed">Transfer Window Closed</span><span class="of-win-days">'+ws.days+' Days</span><span class="of-win-sub">Until '+ws.name+' Opens</span>';
  }

  /* — Seven-column month grid — */
  var grid = document.getElementById('ofCalGrid');
  if(!grid) return;
  var y = monthYear(activeCalMonth);
  var mIdx = monthIndex(activeCalMonth);
  var numDays = new Date(y, mIdx + 1, 0).getDate();
  var startOffset = (new Date(y, mIdx, 1).getDay() + 6) % 7; /* Monday start */
  var prevMIdx = (mIdx + 11) % 12;
  var prevMonth = MONTHS_ORDER[prevMIdx];
  var nextMonth = MONTHS_ORDER[(mIdx + 1) % 12];
  var prevDays = new Date(y, prevMIdx + 1, 0).getDate();
  var cells = [];
  for(var p = startOffset; p > 0; p--) cells.push({ d: prevDays - p + 1, out:true, m:prevMonth, y:monthYear(prevMonth) });
  for(var dd = 1; dd <= numDays; dd++) cells.push({ d: dd, out:false, m:activeCalMonth, y:y });
  var nextD = 1;
  while(cells.length % 7 !== 0) cells.push({ d: nextD++, out:true, m:nextMonth, y:monthYear(nextMonth) });

  var html = '';
  cells.forEach(function(c){
    var cls = 'of-day' + (c.out ? ' out' : '');
    var inner = '<span class="of-day-num">'+c.d+'</span>';
    if(!c.out){
      var evs = eventsOnDay(c.m, c.d);
      if(evs.length){
        cls += ' has-ev';
        var myFix = evs.find(function(e){ return e.kind==='fixture'; });
        if(myFix){
          var f = myFix.f;
          var isH = f.home === selClub.name;
          var opp = isH ? f.away : f.home;
          if(f.played && f.score){
            var my = isH ? f.score.homeScore : f.score.awayScore;
            var op = isH ? f.score.awayScore : f.score.homeScore;
            cls += my > op ? ' res-w' : my === op ? ' res-d' : ' res-l';
            inner += '<span class="of-day-event">'+(typeof fbClubCrest==='function'?fbClubCrest(opp):'')+
              '<span class="of-day-score '+(my>op?'w':my===op?'d':'l')+'">'+(my>op?'W':my===op?'D':'L')+' '+my+'-'+op+'</span></span>';
          } else {
            inner += '<span class="of-day-event">'+(typeof fbClubCrest==='function'?fbClubCrest(opp):'')+
              '<span class="of-day-fix">'+(isH?'H':'A')+' '+getShortClubName(opp).slice(0,8)+'</span></span>';
            if(f.round === (typeof matchDay !== 'undefined' ? matchDay : -1)) cls += ' is-next';
          }
          inner += '<span class="of-day-comp">'+(f.competition||'LEAGUE').toString().toUpperCase().indexOf('UEFA')===0?'UCL':(f.competition||'League').slice(0,12).toUpperCase()+'</span>';
        } else if(evs.some(function(e){ return e.kind==='window-open' || e.kind==='window-close'; })){
          inner += '<span class="of-day-ev">✉ Window</span>';
          cls += ' ev-window';
        } else {
          inner += '<span class="of-day-comp">EVENT</span>';
        }
      }
      if(today.m === c.m && today.d === c.d && today.y === c.y) cls += ' is-today';
      if(officeCalSelectedDay && officeCalSelectedDay.d === c.d && officeCalSelectedDay.m === c.m) cls += ' is-sel';
    }
    html += '<div class="'+cls+'" onclick="selectOfficeDay(\''+c.m+'\','+c.d+','+c.y+')">'+inner+'</div>';
  });
  grid.innerHTML = html;

  renderOfficeNavChips();
  showOfficeDayInfo(sel.m, sel.d);
}

function renderOfficeCalendarMonths(){
  var bar = document.getElementById('ofCalMonths');
  if(!bar) return;
  bar.innerHTML = MONTHS_ORDER.map(function(m){
    return '<span class="of-cal-month'+(m === activeCalMonth ? ' is-on' : '')+'" onclick="officeSwitchMonth(\''+m+'\')">'+m+'</span>';
  }).join('');
  var on = bar.querySelector('.of-cal-month.is-on');
  if(on && on.scrollIntoView) { try{ on.scrollIntoView({ block:'nearest', inline:'center' }); }catch(e){} }
}

function selectOfficeDay(m, d, y){
  playClick();
  officeCalSelectedDay = { m:m, d:d, y:(y || monthYear(m)) };
  if(m !== activeCalMonth) activeCalMonth = m;
  renderOfficeCalendar();
}

function showOfficeDayInfo(m, d){
  var panel = document.getElementById('ofCalEvent');
  if(!panel) return;
  var evs = eventsOnDay(m, d);
  if(evs.length === 0){
    panel.innerHTML = '<div class="of-ev-empty">No events on ' + m + ' ' + d + '</div>';
    return;
  }
  panel.innerHTML = evs.map(function(e){
    if(e.kind === 'fixture'){
      var f = e.f;
      var isH = f.home === selClub.name;
      var score = (f.played && f.score) ? f.score.homeScore + ' - ' + f.score.awayScore : 'VS';
      return '<div class="of-ev-card"><div class="of-ev-kind">FIXTURE · ' + (f.competition||'League') + '</div>' +
        '<div class="of-ev-title">' + getShortClubName(f.home) + ' ' + score + ' ' + getShortClubName(f.away) + '</div>' +
        '<div class="of-ev-sub">' + (isH ? 'Home' : 'Away') + ' · ' + (f.stadium||'') + '</div></div>';
    }
    if(e.kind === 'window-open')  return '<div class="of-ev-card win"><div class="of-ev-kind">TRANSFER WINDOW</div><div class="of-ev-title">' + e.label + ' Opens</div></div>';
    if(e.kind === 'window-close') return '<div class="of-ev-card win"><div class="of-ev-kind">TRANSFER WINDOW</div><div class="of-ev-title">' + e.label + ' Closes</div></div>';
    if(e.kind === 'youth')        return '<div class="of-ev-card youth"><div class="of-ev-kind">ACADEMY</div><div class="of-ev-title">' + e.label + '</div></div>';
    return '<div class="of-ev-card"><div class="of-ev-kind">LEAGUE</div><div class="of-ev-title">Matchday fixtures</div></div>';
  }).join('');
}

function calendarAdvanceToSelected(){
  var sel = officeCalSelectedDay || gameToday();
  if(typeof seasonSchedule === 'undefined' || !seasonSchedule){ showToast('No schedule available'); return; }
  var next = seasonSchedule.find(function(x){
    return !x.played && (x.home === selClub.name || x.away === selClub.name);
  });
  if(!next){ showToast('Season complete'); return; }
  if(next.month === sel.m && next.day === sel.d){
    playClick();
    if(typeof homeTap === 'function') homeTap('nextmatch');
    else if(typeof openMatch === 'function') openMatch();
    return;
  }
  showToast('Next fixture: '+next.month+' '+next.day+' — advance one fixture at a time');
  officeSwitchMonth(next.month);
  selectOfficeDay(next.month, next.day, monthYear(next.month));
}

function officeSwitchMonth(m){
  playClick();
  activeCalMonth = m;
  /* Keep the selected date visible (and the left panel in sync) after a month jump. */
  if(!officeCalSelectedDay || officeCalSelectedDay.m !== m){
    var today = gameToday();
    officeCalSelectedDay = { m:m, d:(today.m === m ? today.d : 1), y:monthYear(m) };
  }
  renderOfficeCalendar();
  ofSyncNavChips();
}

/* Calendar/finance sub-navigation — same mechanism as Squad Hub's temporary
   nav options: `Office | Calendar | Jun Jul Aug…` / `Office | Finances | Overview…` */
function ofClearNavTabs(){
  document.querySelectorAll('#homeScreen .fc26-nav-tabs .of-nav-tab').forEach(function(c){ c.remove(); });
}
function ofBuildNavTabs(){
  ofClearNavTabs();
  var bar = document.querySelector('#homeScreen .fc26-nav-tabs');
  if(!bar) return;
  var items = [];
  if(officeView === 'finances'){
    [['overview','Overview'],['transactions','Transactions'],['budget','Budget']].forEach(function(t){
      items.push({ label:t[1], on:finView===t[0], tap:"switchFinTab('"+t[0]+"')" });
    });
  }
  items.forEach(function(t){
    var chip = document.createElement('span');
    chip.className = 'fc26-nav-tab of-nav-tab' + (t.on ? ' is-on' : '');
    chip.textContent = t.label;
    chip.setAttribute('onclick', t.tap);
    bar.appendChild(chip);
  });
}
function ofSyncNavChips(){
  if(officeView === 'calendar' || officeView === 'finances') ofBuildNavTabs();
  else ofClearNavTabs();
}
function buildOfficeNavChips(){ return ''; }
function renderOfficeNavChips(){ ofSyncNavChips(); }

/* ═══════════════ 10. FINANCES (refs: finances_*.jpg) ═══════════════ */

function switchFinTab(tab){
  finView = tab;
  ['overview','transactions','budget'].forEach(function(t){
    var pane = document.getElementById('ofFinPane-' + t);
    if(pane) pane.classList.toggle('is-open', t === tab);
  });
  if(tab === 'overview')     renderFinOverview();
  if(tab === 'transactions') renderFinTransactions();
  if(tab === 'budget')       renderFinBudget();
  ofSyncNavChips();
}

/* — Overview: profit / earnings / expenses + expense donut — */
function renderFinOverview(){
  var t = finTotals();
  setTxt('ofFinProfit', (t.profit >= 0 ? '+ ' : '- ') + finMoney(Math.abs(t.profit)).replace('£','£'));
  var pEl = document.getElementById('ofFinProfit');
  if(pEl) pEl.style.color = t.profit >= 0 ? '#3ddc84' : '#f87171';
  setTxt('ofFinEarnings', '+ ' + finMoney(t.earnings));
  setTxt('ofFinExpenses', '- ' + finMoney(t.expenses));

  /* Donut: expense breakdown by category */
  var cats = finCatTotals();
  var outs = Object.keys(cats).map(function(k){ return { k:k, v:cats[k] }; })
    .filter(function(x){ return x.v.kind === 'out' && x.v.total > 0; })
    .sort(function(a,b){ return b.v.total - a.v.total; });
  var svg = document.getElementById('ofFinDonut');
  var legL = document.getElementById('ofFinLegL');
  var legR = document.getElementById('ofFinLegR');
  if(svg){
    if(outs.length === 0){
      svg.innerHTML = '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="6"/>';
      setTxt('ofFinDonutVal', finMoney(0));
      if(legL) legL.innerHTML = '<span class="of-leg-name">No expenses yet</span>';
      if(legR) legR.innerHTML = '';
    } else {
      var total = outs.reduce(function(s,x){ return s + x.v.total; }, 0);
      var C = 2 * Math.PI * 15.9155;
      var offset = 0;
      var palette = ['#f25555','#e87040','#e8a020','#c05be0','#5b7ce0'];
      var segs = outs.slice(0,5).map(function(x, i){
        var frac = x.v.total / total;
        var seg = '<circle cx="21" cy="21" r="15.9155" fill="none" stroke="'+palette[i%palette.length]+'" stroke-width="6" stroke-dasharray="'+(C*frac - 0.6)+' '+(C - C*frac + 0.6)+'" stroke-dashoffset="'+(-C*offset)+'" transform="rotate(-90 21 21)"/>';
        offset += frac;
        return seg;
      }).join('');
      svg.innerHTML = segs;
      setTxt('ofFinDonutVal', finMoney(total));
      var lab = function(i){
        var x = outs[i]; if(!x) return '';
        return '<span class="of-leg-name">'+x.v.label+'</span><span class="of-leg-val">'+finMoneyShort(x.v.total)+'</span>';
      };
      if(legL) legL.innerHTML = lab(0);
      if(legR) legR.innerHTML = lab(1);
    }
  }
}

/* — Transactions: category list + detail panel — */
function renderFinTransactions(){
  var wrap = document.getElementById('ofFinTxList');
  if(!wrap) return;
  var cats = finCatTotals();
  var keys = Object.keys(cats);
  if(keys.length === 0){
    wrap.innerHTML = '<div class="of-hub-empty">No transactions yet.</div>';
    var detail = document.getElementById('ofFinTxDetail');
    if(detail) detail.innerHTML = '<div class="of-hub-empty">Financial events appear here as the game progresses.</div>';
    return;
  }
  /* sort: income first then by total */
  keys.sort(function(a,b){
    if(cats[a].kind !== cats[b].kind) return cats[a].kind === 'in' ? -1 : 1;
    return cats[b].total - cats[a].total;
  });
  if(!finTxSelected || !cats[finTxSelected]) finTxSelected = keys[0];
  wrap.innerHTML = keys.map(function(k){
    var c = cats[k];
    var col = c.kind === 'in' ? '#3ddc84' : '#f87171';
    return '<div class="of-tx-cat'+(k===finTxSelected?' is-sel':'')+'" onclick="selectFinCat(\''+k+'\')">' +
      '<span class="of-tx-ico" style="color:'+col+';">'+(c.kind==='in'?'⬆':'⬇')+'</span>' +
      '<span class="of-tx-name">'+c.label.toUpperCase()+'</span>' +
      '<span class="of-tx-total" style="color:'+col+';">'+(c.kind==='in'?'+':'-')+finMoneyShort(c.total)+'</span></div>';
  }).join('');
  renderFinCatDetail();
}

function selectFinCat(k){ playClick(); finTxSelected = k; renderFinTransactions(); }

function renderFinCatDetail(){
  var detail = document.getElementById('ofFinTxDetail');
  if(!detail || !finTxSelected) return;
  var cats = finCatTotals();
  var c = cats[finTxSelected];
  if(!c){ detail.innerHTML = ''; return; }
  var kind = c.kind === 'in' ? 'EARNINGS' : 'SPENDING';
  var recent = c.entries.slice(-4).reverse();
  detail.innerHTML =
    '<div class="of-txd-head">' + c.label.toUpperCase() + '</div>' +
    '<div class="of-txd-grid">' +
      '<div><span class="of-txd-lbl">SEASON TOTAL</span><span class="of-txd-big" style="color:'+(c.kind==='in'?'#3ddc84':'#f87171')+';">'+(c.kind==='in'?'+':'-')+finMoney(c.total)+'</span></div>' +
      '<div><span class="of-txd-lbl">ENTRIES</span><span class="of-txd-big">'+c.count+'</span></div>' +
    '</div>' +
    '<div class="of-txd-sub">' + kind + ' — LAST ENTRIES</div>' +
    recent.map(function(e){
      return '<div class="of-txd-row"><span class="of-txd-date">'+fmtDate(e.date)+'</span><span class="of-txd-label">'+e.label+'</span><span class="of-txd-amt" style="color:'+(e.type==='in'?'#3ddc84':'#f87171')+';">'+(e.type==='in'?'+':'-')+finMoneyShort(e.amount)+'</span></div>';
    }).join('');
}

/* — Budget: category breakdown + monthly bars — */
function renderFinBudget(){
  var t = finTotals();
  var budget = (typeof selClub !== 'undefined' && selClub && typeof parseBudgetStr === 'function') ? parseBudgetStr(selClub.budget) : 0;
  setTxt('ofFinCurBudget', finMoney(budget));

  /* left: income & expense categories from the real ledger */
  var cats = finCatTotals();
  var incWrap = document.getElementById('ofFinIncome');
  var expWrap = document.getElementById('ofFinExpensesList');
  function rowHTML(k, c){
    var col = c.kind === 'in' ? '#3ddc84' : '#f87171';
    return '<div class="of-bud-row"><span class="of-bud-dot" style="background:'+col+';"></span><span class="of-bud-name">'+c.label+'</span><span class="of-bud-val" style="color:'+col+';">'+(c.kind==='in'?'+':'-')+finMoneyShort(c.total)+'</span></div>';
  }
  var incRows = '', expRows = '';
  ['initial','prize','tickets','shirts','sponsor','reward','sold'].forEach(function(k){
    if(cats[k]) incRows += rowHTML(k, cats[k]);
  });
  ['wages','bought','scouting','facilities'].forEach(function(k){
    if(cats[k]) expRows += rowHTML(k, cats[k]);
  });
  if(incWrap){
    incWrap.innerHTML = (incRows || '<div class="of-bud-zero">£0</div>') +
      '<div class="of-bud-row total"><span class="of-bud-dot" style="background:#3ddc84;"></span><span class="of-bud-name">Total Income</span><span class="of-bud-val" style="color:#3ddc84;">+'+finMoneyShort(t.earnings)+'</span></div>';
  }
  if(expWrap){
    expWrap.innerHTML = (expRows || '<div class="of-bud-zero">£0</div>') +
      '<div class="of-bud-row total"><span class="of-bud-dot" style="background:#f87171;"></span><span class="of-bud-name">Total Expenses</span><span class="of-bud-val" style="color:#f87171;">-'+finMoneyShort(t.expenses)+'</span></div>';
  }

  /* right: monthly net-change bars across the season (Jul → Jun) */
  var area = document.getElementById('ofFinBars');
  if(area){
    var seasonMonths = ['July','August','September','October','November','December','January','February','March','April','May','June'];
    var vals = seasonMonths.map(function(m){ return FIN.monthly[m] || 0; });
    var maxAbs = Math.max.apply(null, vals.map(Math.abs).concat([1]));
    area.innerHTML = vals.map(function(v, i){
      var h = Math.max(2, Math.round(Math.abs(v)/maxAbs*100));
      var col = v >= 0 ? '#3ddc84' : '#f87171';
      return '<div class="of-bar-col"><div class="of-bar-val">'+(v!==0?finMoneyShort(v):'')+'</div>' +
        '<div class="of-bar-track"><div class="of-bar-fill" style="height:'+h+'%;background:'+col+';"></div></div>' +
        '<div class="of-bar-month">'+seasonMonths[i].slice(0,3).toUpperCase()+'</div></div>';
    }).join('');
  }

  /* footer: change vs initial + weekly average */
  var change = FIN.initial > 0 ? Math.round((budget - FIN.initial) / FIN.initial * 100) : 0;
  var chEl = document.getElementById('ofFinChange');
  if(chEl){
    chEl.textContent = change + '%';
    chEl.style.color = change >= 0 ? '#3ddc84' : '#f87171';
  }
  var wk = document.getElementById('ofFinWeekly');
  if(wk){
    var snaps = FIN.weeklySnap;
    if(snaps.length >= 2){
      var diffs = 0;
      for(var i=1;i<snaps.length;i++) diffs += snaps[i].budget - snaps[i-1].budget;
      wk.textContent = finMoney(Math.round(diffs/(snaps.length-1)));
    } else wk.textContent = '£0';
  }
}

/* ═══════════════ 11. MY CAREER ═══════════════ */

function renderOfficeCareer(){
  if(typeof managerProfile === 'undefined') return;
  var h = managerProfile.history || {wins:0,draws:0,losses:0,goalsFor:0,goalsAgainst:0};
  setTxt('ofCarName', managerProfile.name ? 'Coach ' + managerProfile.name : 'Manager');
  setTxt('ofCarNat', (managerProfile.nationality || '—') + ' · Age ' + managerProfile.age);
  setTxt('ofCarRating', managerProfile.rating);
  setTxt('ofCarSecurity', managerProfile.security || 'Stable');
  var secEl = document.getElementById('ofCarSecurity');
  if(secEl) secEl.style.color = managerProfile.security === 'Under Pressure' || managerProfile.security === 'Board Alert' ? '#f87171' : '#3ddc84';
  setTxt('ofCarW', h.wins); setTxt('ofCarD', h.draws); setTxt('ofCarL', h.losses);
  setTxt('ofCarGF', h.goalsFor); setTxt('ofCarGA', h.goalsAgainst);

  /* trophies */
  var tWrap = document.getElementById('ofCarTrophies');
  if(tWrap){
    var trophies = managerProfile.trophies || [];
    tWrap.innerHTML = trophies.length === 0
      ? '<div class="of-hub-empty">No trophies won yet. Win your league to claim one!</div>'
      : trophies.map(function(t){ return '<div class="of-trophy"><span>🏆</span><div><strong>'+t.name+'</strong><span>'+t.year+'</span></div></div>'; }).join('');
  }

  /* milestones (auto-recorded career events) */
  var mWrap = document.getElementById('ofCarMilestones');
  if(mWrap){
    mWrap.innerHTML = FIN.milestones.length === 0
      ? '<div class="of-hub-empty">Career milestones appear here as you play.</div>'
      : FIN.milestones.map(function(m){ return '<div class="of-ms-row"><span class="of-ms-date">'+m.date+'</span><span class="of-ms-txt">'+m.txt+'</span></div>'; }).join('');
  }

  /* club record */
  var clubEl = document.getElementById('ofCarClub');
  if(clubEl && typeof selClub !== 'undefined' && selClub){
    clubEl.textContent = selClub.name + ' · ' + (typeof selLeague !== 'undefined' ? selLeague : '');
  }
}

/* helper */
function setTxt(id, v){ var el = document.getElementById(id); if(el) el.textContent = v; }

/* Leave Office: clear the temporary months/tabs nav rail (same as Squad Hub) */
function officeLeaveCleanup(){
  ofClearNavTabs();
  officeView = 'hub';
  finView = 'overview';
}

/* Legacy compat: openFinancesScreen used to exist — route into Office */
function openFinancesScreen(){ if(typeof selClub !== 'undefined' && selClub) openOfficeFinances(); }

/* Legacy compat bridge: transfers.js + youthplayers.js still call
   logFinanceTransaction for buy/sell deals — feed the unified ledger. */
function logFinanceTransaction(type, playerName, club, amount, budgetAfter, label){
  var isBuy = type === 'buy';
  finLog(isBuy ? 'out' : 'in', isBuy ? 'bought' : 'sold',
    (isBuy ? 'Signed ' : 'Sold ') + playerName + (isBuy ? ' from ' : ' to ') + club,
    amount);
}
