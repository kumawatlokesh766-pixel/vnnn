/* ═══════════════════════════════════════════════════════
   squadhub.js — Squad Hub (ref: status / stats / attributes / financial)

   Left half : squad list whose columns change per tab
               (Status → OVR/age/role · Stats → apps/goals/assists/CS
                Attributes → OVR/age/plan · Financial → age/value/wage/contract)
   Right half: selected player — blank figure area, OVR + name banner,
               quick row, then the tab's own detail block.

   Data is the live game state: PLAYERS / getClubPlayers / calcMarketValue /
   trPlayerCondition / getPlayerSeasonStat / devTrainingPlans / shContract.
═══════════════════════════════════════════════════════ */

var shPlayers = [];
var shSelected = null;      /* full player object */
var shTab = 'status';       /* status | stats | attributes | financial */
var shSortKey = 'pos';
var shSortDir = 1;          /* 1 asc, -1 desc */
var shContractSeed = {};    /* name → {yrs, rem, wage, bonus, signon} — stable per player */

var SH_NAV_TABS = [
  {key:'status',     label:'Status'},
  {key:'stats',      label:'Stats'},
  {key:'attributes', label:'Attributes'},
  {key:'financial',  label:'Financial'}
];

/* ── Column sets, exactly as in the reference screenshots ── */
var SHB_COLS = {
  status: [
    {k:'no',  l:'No.',  cls:'shb-c-no'},
    {k:'pos', l:'Pos',  cls:'shb-c-pos', sort:true},
    {k:'name',l:'Name', cls:'shb-c-name', sort:true},
    {k:'ovr', l:'OVR',  cls:'shb-c-ovr'},
    {k:'age', l:'Age',  cls:'shb-c-age', sort:true},
    {k:'role',l:'Role', cls:'shb-c-role'}
  ],
  stats: [
    {k:'no',  l:'No.',  cls:'shb-c-no'},
    {k:'pos', l:'Pos',  cls:'shb-c-pos', sort:true},
    {k:'name',l:'Name', cls:'shb-c-name', sort:true},
    {k:'app', l:'App',  cls:'shb-c-stat'},
    {k:'goals',l:'Goals',cls:'shb-c-stat'},
    {k:'assists',l:'Assists',cls:'shb-c-stat'},
    {k:'cs',  l:'CS',   cls:'shb-c-stat'}
  ],
  attributes: [
    {k:'no',  l:'No.',  cls:'shb-c-no'},
    {k:'pos', l:'Pos',  cls:'shb-c-pos', sort:true},
    {k:'name',l:'Name', cls:'shb-c-name', sort:true},
    {k:'ovr', l:'OVR',  cls:'shb-c-ovr'},
    {k:'age', l:'Age',  cls:'shb-c-age', sort:true},
    {k:'plan',l:'Plan', cls:'shb-c-plan'}
  ],
  financial: [
    {k:'no',  l:'No.',  cls:'shb-c-no'},
    {k:'pos', l:'Pos',  cls:'shb-c-pos', sort:true},
    {k:'name',l:'Name', cls:'shb-c-name', sort:true},
    {k:'age', l:'Age',  cls:'shb-c-age', sort:true},
    {k:'value',l:'Value (xTV)', cls:'shb-c-money', sort:true},
    {k:'wage',l:'Wage', cls:'shb-c-money', sort:true},
    {k:'contract',l:'Contract', cls:'shb-c-con', sort:true}
  ]
};

/* ── Stable per-player contract / wage data (derived once, kept in memory) ── */
function shContract(p){
  if(!shContractSeed[p.n]){
    var h = 0; for(var i=0;i<p.n.length;i++) h = (h*31 + p.n.charCodeAt(i)) % 997;
    var yrs = 1 + (h % 4);                              /* 1–4 years */
    var rem = Math.max(1, yrs * 12 - (h % 12));         /* months remaining */
    var mv  = calcMarketValue(p);
    var wage = Math.max(500, Math.round(mv * 0.00045 / 100) * 100); /* weekly */
    shContractSeed[p.n] = {
      yrs: yrs, rem: rem, wage: wage,
      bonus: Math.round(wage * ((h % 5) + 2) / 2) * 100, /* appearance bonus */
      signon: (h % 3 === 0) ? Math.round(mv * 0.02 / 1000) * 1000 : 0
    };
  }
  return shContractSeed[p.n];
}

/* ── Stable squad number ── */
function shbNumber(p){
  if(p.__shbNo) return p.__shbNo;
  var h = 0; for(var i=0;i<p.n.length;i++) h = (h*37 + p.n.charCodeAt(i)) % 997;
  p.__shbNo = 1 + (h % 30);
  return p.__shbNo;
}

/* ── Squad role, like the reference's Crucial / Important / Rotation / Prospect ── */
function shSquadRole(p){
  var starter = false;
  if(typeof sqLineup !== 'undefined'){
    for(var k in sqLineup){ if(sqLineup[k] && sqLineup[k].n === p.n){ starter = true; break; } }
  }
  if(p.age <= 21 && p.ovr < 76) return 'Prospect';
  if(p.ovr >= 86) return 'Crucial';
  if(p.ovr >= 82) return 'Important';
  if(p.ovr >= 78) return starter ? 'Important' : 'Rotation';
  if(p.ovr >= 74) return 'Rotation';
  return p.age <= 23 ? 'Prospect' : 'Reserve';
}

function shNegStatus(p){
  var c = (typeof fbCondition === 'function') ? fbCondition(p) : ((typeof trPlayerCondition !== 'undefined') ? trPlayerCondition[p.n] : null);
  if(c && c.injured) return {label:c.injuryType + ' (' + c.injuryDaysLeft + 'd)', color:'#f87171'};
  if(c && c.resting) return {label:'Resting', color:'#93c5fd'};
  return {label:'Available', color:'#4ade80'};
}

function shFormatWage(w){
  if(w >= 1000) return '£' + (Math.round(w/100)/10).toFixed(1) + 'K';
  return '£' + w;
}

/* Reference money style: 12.0M / 288.5K */
function shMoney(v){
  if(v >= 1000000) return '$' + (v/1000000).toFixed(1) + 'M';
  if(v >= 1000) return '$' + Math.round(v/1000) + 'K';
  return '$' + v;
}

function shContractLabel(c){
  var y = Math.floor(c.rem / 12), m = c.rem % 12;
  return y > 0 ? (y + 'y ' + m + 'm') : (m + 'm');
}

function shPotential(p){
  return (typeof getPlayerPotential === 'function') ? getPlayerPotential(p) : p.ovr;
}

function shSeasonStat(p){
  if(typeof getPlayerSeasonStat === 'function'){
    var s = getPlayerSeasonStat(p.n);
    if(s) return s;
  }
  return {apps:0, goals:0, assists:0, cleanSheets:0, yellowCards:0, redCards:0, avgRating:null};
}

function shFormVal(p){
  var s = shSeasonStat(p);
  return (s.avgRating !== null && s.avgRating !== undefined) ? s.avgRating.toFixed(1) : '—';
}

function shFlag(nat){
  if(typeof youthFlag === 'function') return youthFlag(nat);
  return '';
}

/* ══════════════ BUILD ══════════════ */
function buildSquadHub(){
  if(typeof selClub === 'undefined' || !selClub) return;
  shPlayers = getClubPlayers(selClub.name);
  shPlayers.forEach(function(p){
    if(typeof ensureCondition === 'function') ensureCondition(p);
    if(typeof devTrainingPlans !== 'undefined' && !devTrainingPlans[p.n]) devTrainingPlans[p.n] = 'balanced';
  });
  shSortPlayers();
  renderShTable();
  renderShHead();
  if(!shSelected || shPlayers.indexOf(shSelected) === -1){
    shSelected = shPlayers.length ? shPlayers[0] : null;
  }
  renderShInfo();
}

function shbSortVal(p, k){
  if(k === 'pos') return p.pos;
  if(k === 'name') return p.n;
  if(k === 'age') return p.age;
  if(k === 'ovr') return p.ovr;
  if(k === 'app') return shSeasonStat(p).apps || 0;
  if(k === 'goals') return shSeasonStat(p).goals || 0;
  if(k === 'assists') return shSeasonStat(p).assists || 0;
  if(k === 'cs') return shSeasonStat(p).cleanSheets || 0;
  if(k === 'value') return calcMarketValue(p);
  if(k === 'wage') return shContract(p).wage;
  if(k === 'contract') return shContract(p).rem;
  return p.ovr;
}

function shSortPlayers(){
  var k = shSortKey, d = shSortDir;
  shPlayers.sort(function(a,b){
    var va = shbSortVal(a,k), vb = shbSortVal(b,k);
    if(typeof va === 'string' || typeof vb === 'string'){
      return d * String(va).localeCompare(String(vb));
    }
    return d * (va - vb);
  });
}

function shSortBy(key){
  if(shSortKey === key) shSortDir *= -1;
  else { shSortKey = key; shSortDir = 1; }
  shSortPlayers();
  renderShTable();
  renderShHead();
}

function renderShHead(){
  var el = document.getElementById('shbHead');
  if(!el) return;
  var cols = SHB_COLS[shTab] || SHB_COLS.status;
  var html = '';
  cols.forEach(function(c){
    var sorted = (shSortKey === c.k);
    var arrow = sorted ? (shSortDir === 1 ? ' ▲' : ' ▼') : '';
    html += '<span class="' + c.cls + (sorted ? ' is-sorted' : '') + '"' +
            (c.sort ? ' data-k="' + c.k + '"' : '') + '>' + c.l + arrow + '</span>';
  });
  el.innerHTML = html;
  el.querySelectorAll('[data-k]').forEach(function(sp){
    sp.onclick = function(){ shSortBy(sp.getAttribute('data-k')); };
  });
}

function shbCellHTML(p, k){
  var c = shContract(p);
  if(k === 'no')   return '<span class="shb-c-no">' + shbNumber(p) + '</span>';
  if(k === 'pos')  return '<span class="shb-c-pos">' + p.pos + '</span>';
  if(k === 'name') return '<span class="shb-c-name">' +
      '<span class="shb-av" style="background:' + avatarStyle(p.n) + '">' + initials(p.n) + '</span>' +
      '<span class="shb-nm">' + p.n + '</span>' +
      '<span class="shb-flag">' + shFlag(p.nat) + '</span></span>';
  if(k === 'ovr')  return '<span class="shb-c-ovr">' + p.ovr + '</span>';
  if(k === 'age')  return '<span class="shb-c-age">' + p.age + '</span>';
  if(k === 'role') return '<span class="shb-c-role">' + shSquadRole(p) + '</span>';
  if(k === 'app')  return '<span class="shb-c-stat">' + (shSeasonStat(p).apps || 0) + '</span>';
  if(k === 'goals')return '<span class="shb-c-stat">' + (shSeasonStat(p).goals || 0) + '</span>';
  if(k === 'assists')return '<span class="shb-c-stat">' + (shSeasonStat(p).assists || 0) + '</span>';
  if(k === 'cs')   return '<span class="shb-c-stat">' + (shSeasonStat(p).cleanSheets || 0) + '</span>';
  if(k === 'plan'){
    var meta = (typeof DEV_PLAN_META !== 'undefined') ? DEV_PLAN_META[devTrainingPlans[p.n]] : null;
    return '<span class="shb-c-plan" style="color:' + (meta ? meta.color : '') + '">' + (meta ? meta.label : 'BALANCED') + '</span>';
  }
  if(k === 'value')return '<span class="shb-c-money">' + shMoney(calcMarketValue(p)) + '</span>';
  if(k === 'wage') return '<span class="shb-c-money">' + shFormatWage(c.wage) + '</span>';
  if(k === 'contract') return '<span class="shb-c-con">' + shContractLabel(c) + '</span>';
  return '';
}

function renderShTable(){
  var body = document.getElementById('shbBody');
  if(!body) return;
  var cols = SHB_COLS[shTab] || SHB_COLS.status;
  if(!shPlayers.length){
    body.innerHTML = '<div class="shb-empty-side">No players found</div>';
    return;
  }
  var html = '';
  shPlayers.forEach(function(p){
    var cells = '';
    cols.forEach(function(c){ cells += shbCellHTML(p, c.k); });
    html += '<div class="shb-row' + (shSelected === p ? ' is-sel' : '') + '">' + cells + '</div>';
  });
  body.innerHTML = html;
  var rows = body.querySelectorAll('.shb-row');
  rows.forEach(function(row, i){
    row.onclick = function(){ selectShPlayer(shPlayers[i], row); };
  });
}

function selectShPlayer(p, rowEl){
  shSelected = p;
  document.querySelectorAll('#shbBody .shb-row').forEach(function(r){ r.classList.remove('is-sel'); });
  if(rowEl) rowEl.classList.add('is-sel');
  renderShInfo();
  if(typeof playClick === 'function') playClick();
}

/* ══════════════ RIGHT PANEL ══════════════ */
function renderShInfo(){
  var host = document.getElementById('shbInfo');
  if(!host) return;
  if(!shSelected){
    host.innerHTML = '<div class="shb-empty-side">Select a player</div>';
    return;
  }
  var p = shSelected;
  var pot = shPotential(p);
  var up = Math.max(0, pot - p.ovr);
  var s = shSeasonStat(p);

  var html =
    '<div class="shb-banner">' +
      '<div class="shb-ovr-wrap"><span class="shb-ovr">' + p.ovr + '</span></div>' +
      '<div class="shb-who">' +
        '<div class="shb-who-pos">' + p.pos + '</div>' +
        '<div class="shb-who-name">' + shFlag(p.nat) + ' ' + p.n + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="shb-quick">' +
      '<span class="shb-qi">OVR <b>' + p.ovr + '</b></span>' +
      '<span class="shb-qi">POT <b>' + pot + '</b></span>' +
      (up > 0 ? '<span class="shb-qi up">+' + up + ' OVR</span>' : '<span class="shb-qi">MAX</span>') +
      '<span class="shb-qi">FORM <b>' + shFormVal(p) + '</b></span>' +
    '</div>' +
    '<div class="shb-detail">' + shbDetailHTML(p, s) + '</div>';

  host.innerHTML = html;
}

function shbDetailHTML(p, s){
  if(shTab === 'stats') return shbStatsHTML(p, s);
  if(shTab === 'attributes') return shbAttributesHTML(p);
  if(shTab === 'financial') return shbFinancialHTML(p);
  return shbStatusHTML(p, s);
}

/* ── STATUS ── */
function shbStatusHTML(p, s){
  var c = (typeof ensureCondition === 'function') ? ensureCondition(p) : null;
  var neg = shNegStatus(p);
  var fit = c ? c.fitness : 85;
  var playtime = s.apps ? (s.apps * 90) : 0;
  var h = Math.floor(playtime / 60), m = playtime % 60;
  var trait = (p.ovr >= 88) ? "One of the World's Best"
            : (p.ovr >= 83) ? 'Key First Team Player'
            : (p.age <= 21) ? 'Emerging Talent'
            : (p.ovr >= 76) ? 'Squad Player'
            : 'Fringe Player';
  var condition = neg.label === 'Available'
      ? (fit >= 80 ? 'Ready to Play' : (fit >= 60 ? 'Tired' : 'Needs Rest'))
      : neg.label;

  return '<div class="shb-grid">' +
      cell('Age', p.age) +
      cell('Height &amp; Weight', (p.ht || '--') + ' / ' + (p.wt || '--')) +
      cell('Condition', condition, condition === 'Ready to Play' ? 'green' : 'blue') +
    '</div>' +
    '<div class="shb-grid" style="margin-top:4px;">' +
      cell('Status', trait) +
      cell('Squad Role', shSquadRole(p)) +
      cell('Recent Playtime', h + ':' + ('0' + m).slice(-2) + ':00') +
    '</div>';
}

/* ── STATS ── */
function shbStatsHTML(p, s){
  var apps = s.apps || 0, goals = s.goals || 0, assists = s.assists || 0;
  var cs = s.cleanSheets || 0, yel = s.yellowCards || 0, red = s.redCards || 0;
  var league = (typeof selLeague !== 'undefined' && selLeague) ? selLeague.toUpperCase() : 'LEAGUE';
  function share(total, f){ return Math.max(0, Math.round(total * f)); }
  var rows = [
    {name:'Invitational Cup', app:share(apps,.1), g:share(goals,.1), a:share(assists,.1), cs:share(cs,.1), y:0, r:0, avg:(s.avgRating || 0).toFixed(2)},
    {name:league, app:share(apps,.7), g:share(goals,.7), a:share(assists,.7), cs:share(cs,.7), y:yel, r:red, avg:(s.avgRating || 0).toFixed(2)},
    {name:'UEFA Champions League', app:share(apps,.2), g:share(goals,.2), a:share(assists,.2), cs:share(cs,.2), y:0, r:0, avg:(s.avgRating || 0).toFixed(2)}
  ];
  var html = '<div class="shb-comp-head"><span>Competitions</span><span>APP</span><span>GLS</span><span>AST</span><span>CS</span><span>Y</span><span>R</span><span>AVG</span></div>';
  rows.forEach(function(r){
    html += '<div class="shb-comp-row">' +
      '<span class="shb-comp-name">' + r.name + '</span>' +
      '<span>' + r.app + '</span><span>' + r.g + '</span><span>' + r.a + '</span><span>' + r.cs + '</span>' +
      '<span>' + (r.y ? '<i class="shb-card-pill y"></i>' : '0') + '</span>' +
      '<span>' + (r.r ? '<i class="shb-card-pill r"></i>' : '0') + '</span>' +
      '<span>' + (s.apps ? r.avg : '0.00') + '</span>' +
    '</div>';
  });
  return html;
}

/* ── ATTRIBUTES ── */
function shbAttributesHTML(p){
  var isGk = p.pos === 'GK';
  var def = (p.def_ !== undefined) ? p.def_ : (p.def || 0);
  var cols = isGk
    ? [['DIV', Math.round((p.def_ || def) * 1.02)], ['HAN', Math.round((p.phy || 60) * 1.02)],
       ['KIC', p.pas], ['REF', Math.round(p.ovr * 1.03)], ['SPE', p.pac], ['POS', p.ovr]]
    : [['PAC', p.pac], ['SHO', p.sho], ['PAS', p.pas], ['DRI', p.dri], ['DEF', def], ['PHY', p.phy]];
  var pot = shPotential(p);
  var html = '<div class="shb-stars-row">' +
      '<div class="shb-stars"><span class="shb-lbl">Skill Moves</span><span class="shb-star-val">' + starString(p.sm !== undefined ? p.sm : 3) + '</span></div>' +
      '<div class="shb-stars"><span class="shb-lbl">Weak Foot</span><span class="shb-star-val">' + starString(p.wf !== undefined ? p.wf : 3) + '</span></div>' +
      '<div class="shb-stars"><span class="shb-lbl">Preferred Foot</span><span class="shb-star-val" style="color:#eef6ff;letter-spacing:0;font-size:9px;font-weight:800;">' + (p.ft || '--') + '</span></div>' +
    '</div>' +
    '<div class="shb-attr-cols">';
  cols.forEach(function(c){
    var val = Math.max(0, Math.min(99, c[1] || 0));
    var grow = Math.max(0, Math.min(9, pot - p.ovr));
    html += '<div class="shb-acol"><div class="shb-acol-lbl">' + c[0] + '</div>' +
      '<div class="shb-acol-val">' + val + (grow ? '<sup>' + grow + '</sup>' : '') + '</div></div>';
  });
  return html + '</div>';
}

/* ── FINANCIAL ── */
function shbFinancialHTML(p){
  var c = shContract(p);
  var mv = calcMarketValue(p);
  var rc = calcReleaseClause(p, mv);
  var negStatus = c.rem <= 12 ? 'Contract Expiry' : 'Contract Active';
  return '<div class="shb-grid">' +
      cell('Negotiation Status', negStatus) +
      cell('Wage', shFormatWage(c.wage)) +
      cell('Market Value (xTV)', shMoney(mv)) +
    '</div>' +
    '<div class="shb-grid" style="margin-top:4px;">' +
      cell('Contract Length', shContractLabel(c)) +
      cell('Release Clause', rc > mv ? shMoney(rc) : 'None') +
      cell('Sell-On Clause', 'None') +
    '</div>' +
    '<div class="shb-fin-foot">Enhanced by <b>TransferRoom</b></div>';
}

function cell(lbl, val, cls){
  return '<div class="shb-cell"><span class="shb-lbl">' + lbl + '</span>' +
    '<span class="shb-val' + (cls ? ' ' + cls : '') + '">' + val + '</span></div>';
}

/* ══════════════ TABS ══════════════ */
function switchShTab(key){
  shTab = SH_NAV_TABS.some(function(t){ return t.key === key; }) ? key : 'status';
  document.querySelectorAll('.sh-nav-tab').forEach(function(t){
    t.classList.toggle('is-on', t.getAttribute('data-sh') === shTab);
  });
  shSortKey = (shTab === 'financial') ? 'value' : (shTab === 'stats' ? 'app' : 'pos');
  shSortDir = -1;
  shSortPlayers();
  renderShHead();
  renderShTable();
  renderShInfo();
}

/* ══════════════ OPEN / CLOSE ══════════════ */
function openSquadHub(){
  var cardView = document.getElementById('squadCardView');
  var detailView = document.getElementById('squadDetailView');
  var developmentView = document.getElementById('squadDevelopmentView');
  var hubView = document.getElementById('squadHubView');
  var tac = document.getElementById('tmTacticsView');
  var asg = document.getElementById('tmAssignView');
  if(cardView) cardView.style.display = 'none';
  if(detailView) detailView.classList.remove('is-open');
  if(developmentView) developmentView.classList.remove('is-open');
  if(tac) tac.classList.remove('is-open');
  if(asg) asg.classList.remove('is-open');
  if(hubView) hubView.classList.add('is-open');
  buildSquadHub();
  switchShTab(shTab || 'status');
}

function closeSquadHub(){
  var hubView = document.getElementById('squadHubView');
  if(hubView) hubView.classList.remove('is-open');
}
