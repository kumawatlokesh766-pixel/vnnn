/* ══════════════════════════════════════════════════════════════
   th.js — Transfers → Transfer History

   Three inner tabs (rendered by the nav focus strip):
     My Club   → every completed move involving the managed club
     All Clubs → every completed move in the game world
     Managers  → managerial appointments / transfers

   Data sources (real game state, never unrelated hardcoded lists):
     • transferNews + thLogTransfer() hooks in transfers.js /
       negotiations.js (real completed user + AI deals)
     • PLAYERS + LEAGUES + calcMarketValue (world transfer window
       simulated deterministically from the actual databases)
     • managerProfile + LEAGUES (managerial appointment records)
   ══════════════════════════════════════════════════════════════ */

var TH = {
  log: [],            /* player transfer records */
  mgr: [],            /* managerial records */
  inited: false,
  seededKey: null,
  tab: 'myclub',
  sortBy: 'date',     /* 'date' | 'fee' (player tabs) */
  sortDir: -1,        /* -1 newest first */
  sel: 0,
  selByTab: { myclub: 0, allclubs: 0, managers: 0 },
  actionsOpen: false
};

/* ── deterministic RNG so the seeded window never jumps around ── */
function thRng(seed){
  var h = 2166136261;
  for(var i = 0; i < seed.length; i++){ h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function(){
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= (h >>> 16)) >>> 0) / 4294967296;
  };
}

/* ── date helpers (game calendar runs June → May) ── */
var TH_MONTHS = ['June','July','August','September','October','November','December','January','February','March','April','May'];
function thToday(){
  if(typeof gameToday === 'function'){ try{ return gameToday(); }catch(e){} }
  return { m:'August', d:15, y:2026 };
}
function thMonthIdx(m){ var i = TH_MONTHS.indexOf(m); return i < 0 ? 8 : i; }
function thYearOf(m){ return (thMonthIdx(m) <= 6) ? 2026 : 2027; }
function thDateNum(d){
  var real = (thMonthIdx(d.m) + 5) % 12;   /* June → 5 … May → 4 */
  return Date.UTC(d.y || thYearOf(d.m), real, d.d || 1);
}
function thDaysAgo(today, n){
  var t = new Date(thDateNum(today) - n * 86400000);
  var real = t.getUTCMonth();
  var name = TH_MONTHS[(real + 7) % 12];
  return { m: name, d: t.getUTCDate(), y: (typeof thYearOf === 'function' ? thYearOf(name) : t.getUTCFullYear()) };
}
function thPad2(n){ return (n < 10 ? '0' : '') + n; }
function thCalMonth(m){ return ((thMonthIdx(m) + 5) % 12) + 1; }   /* June → 6 … May → 5 */
function thDateStr(d){
  if(!d) return '—';
  return thPad2(d.d) + '/' + thPad2(thCalMonth(d.m));
}

/* ── small formatting helpers ── */
function thEsc(s){
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function thMoney(v){
  if(v === null || v === undefined || isNaN(v)) return '—';
  v = Math.round(v);
  if(v <= 0) return 'Free';
  if(v >= 1000000000) return '€' + (v/1000000000).toFixed(2) + 'B';
  if(v >= 1000000)    return '€' + (v/1000000).toFixed(1) + 'M';
  if(v >= 1000)       return '€' + Math.round(v/1000) + 'K';
  return '€' + v;
}
function thInitials(name){
  var parts = String(name || '?').split(/\s+/).filter(Boolean);
  var a = (parts[0] || '?').charAt(0);
  var b = parts.length > 1 ? parts[parts.length-1].charAt(0) : ((parts[0] || '?').charAt(1) || '');
  return (a + b).toUpperCase();
}
function thAvaBg(name){
  var h = 0;
  for(var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return 'linear-gradient(150deg,hsl(' + h + ',34%,38%) 0%,hsl(' + ((h+22)%360) + ',30%,20%) 100%)';
}
function thFlag(nat){
  if(!nat) return '🏳️';
  if(typeof youthFlag === 'function'){ try{ return youthFlag(nat); }catch(e){} }
  return '🏳️';
}
var TH_CODES = {
  'Manchester City':'MCI','Arsenal':'ARS','Liverpool':'LIV','Chelsea':'CHE','Man Utd':'MUN','Spurs':'TOT',
  'Newcastle Utd':'NEW','Aston Villa':'AVL','Brighton':'BHA','West Ham':'WHU','Wolves':'WOL','Everton':'EVE',
  'Crystal Palace':'CRY','Fulham':'FUL','Brentford':'BRE','AFC Bournemouth':'BOU',"Nott'm Forest":'NFO',
  'Ipswich':'IPS','Leicester City':'LEI','Southampton':'SOU','Real Madrid':'RMA','FC Barcelona':'BAR',
  'Atlético de Madrid':'ATM','Sevilla FC':'SEV','Valencia CF':'VAL','Villarreal CF':'VIL','Real Sociedad':'RSO',
  'Real Betis':'BET','Athletic Club':'ATH','Getafe CF':'GET','RCD Mallorca':'MLL','CA Osasuna':'OSA',
  'RC Celta':'CEL','Girona FC':'GIR','UD Las Palmas':'LPA','D. Alavés':'ALA','Rayo Vallecano':'RAY',
  'RCD Espanyol':'ESP','R. Valladolid CF':'VLL','CD Leganés':'LEG','Lombardia FC':'INT','Milano FC':'MIL',
  'Juventus':'JUV','SSC Napoli':'NAP','AS Roma':'ROM','Latium':'LAZ','Bergamo Calcio':'ATA','Fiorentina':'FIO',
  'Bologna':'BOL','Torino':'TOR','Udinese':'UDI','Genoa':'GEN','Lecce':'LEC','Empoli':'EMP','Verona':'VER',
  'Cagliari':'CAG','Como':'COM','Parma':'PAR','Monza':'MON','AC Milan':'MIL','Inter':'INT'
};
function thClubCode(name){
  if(!name) return '—';
  if(TH_CODES[name]) return TH_CODES[name];
  var clean = name.replace(/\b(FC|CF|SSC|AC|AS|RC|RCD|UD|CA|CD|SV|VfB|VfL)\b/gi,'').trim();
  var words = clean.split(/\s+/).filter(Boolean);
  if(words.length === 1) return words[0].slice(0,3).toUpperCase();
  return (words[0].charAt(0) + words[1].slice(0,2)).toUpperCase();
}
function thCrestCell(club){
  if(!club || club === 'Unknown Club' || club === 'Free Agent' || club === 'Unattached'){
    return '<div class="th-cell th-c-club"><span class="th-crest th-crest-empty">?</span><span class="th-code th-code-empty">—</span></div>';
  }
  var crest = '';
  if(typeof fbClubCrest === 'function'){ try{ crest = fbClubCrest(club); }catch(e){} }
  return '<div class="th-cell th-c-club">' +
    '<span class="th-crest">' + crest + '</span>' +
    '<span class="th-code">' + thEsc(thClubCode(club)) + '</span>' +
  '</div>';
}

/* ══════════════════════════════════════════════════════════════
   DATA COLLECTION
   ══════════════════════════════════════════════════════════════ */
function thEnsure(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var key = selClub.name + '|' + (typeof selLeague !== 'undefined' ? selLeague : '');
  if(TH.seededKey !== key){
    /* fresh career (or first open): build the data window for this club */
    TH.seededKey = key;
    TH.log = [];
    TH.mgr = [];
    TH.sel = 0;
    TH.selByTab = { myclub:0, allclubs:0, managers:0 };
    thSeedWorld();
    thSeedManagers();
    TH.inited = true;
    thSortAll();
    return;
  }
  if(TH.inited) return;
  TH.inited = true;
  thSortAll();
}

/* Real completed deal logging — called from transfers.js / negotiations.js */
function thLogTransfer(rec){
  if(!rec || !rec.player) return;
  var p = rec.player;
  var d = thToday();
  var entry = {
    d: d,
    t: thDateNum(d),
    md: (typeof matchDay !== 'undefined' ? matchDay : 0),
    player: p,
    name: p.n,
    from: rec.from || 'Unknown Club',
    to: rec.to || 'Unknown Club',
    fee: rec.fee || 0,
    kind: rec.kind || 'transfer'
  };
  /* ignore exact duplicates (hook + legacy caller could both fire) */
  var dup = TH.log.some(function(e){
    return e.name === entry.name && e.from === entry.from && e.to === entry.to && e.md === entry.md;
  });
  if(dup) return;
  TH.log.push(entry);
  if(TH.inited) thSortAll();
}

/* Simulated world transfer window — built from the REAL player and
   club databases, so every row is a genuine player in the game world.
   Each record ends at the player's actual current club (to = p.tm). */
function thSeedWorld(){
  if(typeof PLAYERS === 'undefined' || !PLAYERS.length) return;
  if(typeof LEAGUES === 'undefined' || typeof selClub === 'undefined' || !selClub) return;
  var me = selClub.name;
  var today = thToday();
  var rng = thRng(me + '|' + (typeof selLeague !== 'undefined' ? selLeague : '') + '|th-window');
  var used = {};
  var log = [];

  function otherClub(fromName){
    var clubs = [];
    for(var ln in LEAGUES){
      LEAGUES[ln].clubs.forEach(function(c){
        if(c.name !== fromName && c.name !== me) clubs.push(c);
      });
    }
    if(!clubs.length) return null;
    return clubs[Math.floor(rng() * clubs.length)];
  }
  function push(player, fromClub, toClub, fee){
    if(!player || used[player.n]) return;
    used[player.n] = true;
    log.push({
      d: thDaysAgo(today, Math.floor(rng() * 28)),
      t: 0,
      md: 0,
      player: player,
      name: player.n,
      from: fromClub || 'Unknown Club',
      to: toClub || 'Unknown Club',
      fee: Math.max(0, Math.round((fee || 0) / 100000) * 100000),
      kind: 'transfer'
    });
  }

  /* 1. Incoming deals at the managed club — players currently at OUR club */
  var mine = PLAYERS.filter(function(p){ return p.tm === me; });
  mine.sort(function(a,b){ return b.ovr - a.ovr; });
  var picks = mine.slice(1, 5);
  picks.forEach(function(p){
    var from = otherClub(me);
    if(!from) return;
    var mv = (typeof calcMarketValue === 'function') ? calcMarketValue(p) : 0;
    push(p, from.name, me, mv * (0.85 + rng() * 0.45));
  });

  /* 2. Outgoing deals — players who left OUR club and now play elsewhere */
  var others = PLAYERS.filter(function(p){
    return p.tm && p.tm !== me && p.tm !== 'Free Agent' && p.ovr >= 66;
  });
  for(var s = 0; s < 2 && others.length; s++){
    var sale = others[Math.floor(rng() * others.length)];
    if(used[sale.n]) continue;
    var mvS = (typeof calcMarketValue === 'function') ? calcMarketValue(sale) : 0;
    push(sale, me, sale.tm, mvS * (0.85 + rng() * 0.4));
  }

  /* 2. World deals — player's CURRENT club is the destination */
  var pool = PLAYERS.filter(function(p){
    return p.tm && p.tm !== me && p.tm !== 'Free Agent' && p.ovr >= 68;
  });
  var attempts = 0;
  while(log.length < 27 && attempts < 400 && pool.length){
    attempts++;
    var p = pool[Math.floor(rng() * pool.length)];
    if(used[p.n]) continue;
    var from = otherClub(p.tm);
    if(!from) continue;
    var mv2 = (typeof calcMarketValue === 'function') ? calcMarketValue(p) : 0;
    push(p, from.name, p.tm, mv2 * (0.82 + rng() * 0.5));
  }

  log.forEach(function(e){ e.t = thDateNum(e.d); });
  TH.log = TH.log.concat(log);
  thSortAll();
}

/* Managerial appointments — deterministic names per real club identity,
   because the game has no manager database for AI clubs. */
var TH_MGR_FIRST = ['Marco','Diego','Thomas','Julian','Andre','Rafael','Luis','Stefan','Paulo','Nuno',
  'Erik','Vincenzo','Javier','Hansi','Roberto','Bruno','Carlo','Graham','Steve','Yuri','Peter','Miguel'];
var TH_MGR_LAST = ['Rossi','Silva','Müller','Keller','Dubois','Moreno','Sousa','Novak','Pereira','Larsen',
  'Berg','Conti','Navarro','Weber','Marino','Costa','Bianchi','Hughes','Clarke','Petrov','Olsen','Santos'];

function thManagerName(clubName){
  var h = 0;
  for(var i = 0; i < clubName.length; i++) h = (h * 31 + clubName.charCodeAt(i)) % 99991;
  return TH_MGR_FIRST[h % TH_MGR_FIRST.length] + ' ' + TH_MGR_LAST[(h >> 3) % TH_MGR_LAST.length];
}
function thCountryOfClub(clubName){
  if(typeof LEAGUES === 'undefined') return '';
  for(var ln in LEAGUES){
    var hit = LEAGUES[ln].clubs.some(function(c){ return c.name === clubName; });
    if(hit) return LEAGUES[ln].country || '';
  }
  return '';
}

function thSeedManagers(){
  if(typeof LEAGUES === 'undefined' || typeof selClub === 'undefined' || !selClub) return;
  var me = selClub.name;
  var today = thToday();
  var rng = thRng(me + '|th-managers');
  var clubs = [];
  for(var ln in LEAGUES){
    LEAGUES[ln].clubs.forEach(function(c){ if(c.name !== me) clubs.push(c.name); });
  }
  if(!clubs.length) return;

  var mp = (typeof managerProfile !== 'undefined') ? managerProfile : null;

  /* The user's own appointment is a real record */
  TH.mgr.push({
    d: thDaysAgo(today, 34),
    t: thDateNum(thDaysAgo(today, 34)),
    name: (mp && mp.name) ? mp.name : 'Your Manager',
    nat: (mp && mp.nationality) ? mp.nationality : '',
    from: 'Unattached',
    to: me,
    role: 'Appointed Manager',
    note: 'Career start',
    user: true
  });

  /* 10 world appointments — manager moves between real clubs (unique clubs) */
  var pool = clubs.slice();
  var dests = [];
  var wantDests = Math.min(10, pool.length);
  while(dests.length < wantDests){
    var di = Math.floor(rng() * pool.length);
    dests.push(pool.splice(di, 1)[0]);
  }
  dests.forEach(function(toClub){
    var fromPool = clubs.filter(function(c){ return c !== toClub; });
    var fromClub = fromPool.length ? fromPool[Math.floor(rng() * fromPool.length)] : 'Unattached';
    var d = thDaysAgo(today, 2 + Math.floor(rng() * 26));
    TH.mgr.push({
      d: d,
      t: thDateNum(d),
      name: thManagerName(toClub),
      nat: thCountryOfClub(toClub),
      from: fromClub,
      to: toClub,
      role: 'Appointed',
      note: 'Contract to ' + (2027 + Math.floor(rng() * 4))
    });
  });
  TH.mgr.sort(function(a,b){ return b.t - a.t; });
}

function thSortAll(){
  var dir = TH.sortDir;
  TH.log.sort(function(a,b){
    if(TH.sortBy === 'fee' && (a.fee !== b.fee)) return (a.fee - b.fee) * dir;
    return (a.t - b.t) * dir;
  });
  TH.mgr.sort(function(a,b){ return (a.t - b.t) * dir; });
}

/* ══════════════════════════════════════════════════════════════
   ROW SETS
   ══════════════════════════════════════════════════════════════ */
function thRows(tab){
  thEnsure();
  var list;
  if(tab === 'managers'){
    list = TH.mgr.slice();
  } else if(tab === 'allclubs'){
    list = TH.log.slice();
  } else {
    var me = (typeof selClub !== 'undefined' && selClub) ? selClub.name : '';
    list = TH.log.filter(function(r){ return r.from === me || r.to === me; });
  }
  var dir = TH.sortDir;
  var key = (tab === 'managers') ? 'date' : TH.sortBy;
  list.sort(function(a,b){
    if(key === 'fee' && (a.fee || 0) !== (b.fee || 0)) return ((a.fee||0) - (b.fee||0)) * dir;
    return ((a.t||0) - (b.t||0)) * dir;
  });
  return list;
}

/* ══════════════════════════════════════════════════════════════
   MARKUP
   ══════════════════════════════════════════════════════════════ */
function thHeadHTML(tab){
  var sortable = (tab !== 'managers');
  var dateArrow = (TH.sortBy === 'date') ? (TH.sortDir === -1 ? '▼' : '▲') : '';
  var feeArrow  = (TH.sortBy === 'fee' && sortable) ? (TH.sortDir === -1 ? '▼' : '▲') : '';
  return '<div class="th-hc th-c-date' + (TH.sortBy === 'date' ? ' is-sorted' : '') + '" onclick="thSortBy(\'date\')">' +
      'Date <span class="th-arrow">' + dateArrow + '</span></div>' +
    '<div class="th-hc th-c-name">Name</div>' +
    '<div class="th-hc th-c-club">From</div>' +
    '<div class="th-hc th-c-arrow"></div>' +
    '<div class="th-hc th-c-club">To</div>' +
    '<div class="th-hc th-c-fee' + (sortable && TH.sortBy === 'fee' ? ' is-sorted' : '') + '"' +
      (sortable ? ' onclick="thSortBy(\'fee\')"' : '') + '>' +
      (tab === 'managers' ? 'Details' : 'Details') + ' <span class="th-arrow">' + feeArrow + '</span></div>';
}

function thPlayerRowHTML(r, i){
  var p = r.player || { n: r.name || 'Unknown', nat: '' };
  var parts = String(p.n || 'Unknown').split(' ');
  var first = parts.length > 1 ? parts[0] : '';
  var last = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
  return '<div class="th-row' + (i === TH.sel ? ' is-sel' : '') + '" data-i="' + i + '" onclick="thSelectRow(' + i + ')">' +
    '<div class="th-cell th-c-date">' + thDateStr(r.d) + '</div>' +
    '<div class="th-cell th-c-name">' +
      '<span class="th-ava" style="background:' + thAvaBg(p.n || 'Unknown') + '">' + thInitials(p.n) + '</span>' +
      '<span class="th-nb">' +
        '<span class="th-first">' + thEsc(first || '&nbsp;') + '</span>' +
        '<span class="th-last"><span class="th-flag">' + thFlag(p.nat) + '</span>' + thEsc(last) + '</span>' +
      '</span>' +
    '</div>' +
    thCrestCell(r.from) +
    '<div class="th-cell th-c-arrow">›</div>' +
    thCrestCell(r.to) +
    '<div class="th-cell th-c-fee">' + (r.kind === 'loan' ? '<span class="th-loan">Loan</span>' : thMoney(r.fee)) + '</div>' +
  '</div>';
}

function thManagerRowHTML(r, i){
  var parts = String(r.name || 'Manager').split(' ');
  var first = parts.length > 1 ? parts[0] : '';
  var last = parts.length > 1 ? parts.slice(1).join(' ') : parts[0];
  return '<div class="th-row' + (i === TH.sel ? ' is-sel' : '') + '" data-i="' + i + '" onclick="thSelectRow(' + i + ')">' +
    '<div class="th-cell th-c-date">' + thDateStr(r.d) + '</div>' +
    '<div class="th-cell th-c-name">' +
      '<span class="th-ava" style="background:' + thAvaBg(r.name || 'Manager') + '">' + thInitials(r.name) + '</span>' +
      '<span class="th-nb">' +
        '<span class="th-first">' + (r.user ? 'Your Manager' : 'Manager') + '</span>' +
        '<span class="th-last"><span class="th-flag">' + thFlag(r.nat) + '</span>' + thEsc(last) + '</span>' +
      '</span>' +
    '</div>' +
    thCrestCell(r.from) +
    '<div class="th-cell th-c-arrow">›</div>' +
    thCrestCell(r.to) +
    '<div class="th-cell th-c-fee th-c-role">' + thEsc(r.role || 'Appointed') +
      (r.note ? '<span class="th-role-note">' + thEsc(r.note) + '</span>' : '') +
    '</div>' +
  '</div>';
}

function thEmptyHTML(tab){
  var me = (typeof selClub !== 'undefined' && selClub) ? selClub.name : 'your club';
  var msg = tab === 'managers'
    ? 'No managerial appointments recorded yet.'
    : (tab === 'allclubs'
        ? 'No completed transfers yet — they appear here as deals are done.'
        : 'No completed transfers involving ' + me + ' yet — sign or sell a player and the deal will appear here.');
  return '<div class="th-empty">' + thEsc(msg) + '</div>';
}

function thFootHTML(){
  return '<div class="th-foot">' +
    '<div class="th-shortcuts">' +
      '<button class="th-short" onclick="thToggleActions()"><span class="th-key">←</span>Show Actions</button>' +
      '<button class="th-short" onclick="thBack()"><span class="th-key">Esc</span>Back</button>' +
      '<button class="th-short" onclick="thSortToggle()"><span class="th-key">S</span>Sort</button>' +
      '<button class="th-short" onclick="thFullProfile()"><span class="th-key">d</span>Full Profile</button>' +
      '<button class="th-short" onclick="thSearchPlayers()"><span class="th-key">q</span>Search Players</button>' +
      '<button class="th-short" onclick="thGlobalNetwork()"><span class="th-key">z</span>Global Transfer Network</button>' +
      '<button class="th-short" onclick="thShowShortcuts()"><span class="th-key">w</span>(Hold) Shortcuts</button>' +
    '</div>' +
    '<div class="th-actions" id="thActions">' +
      '<button class="th-action" onclick="thFullProfile()">Full Profile</button>' +
      '<button class="th-action" onclick="thSearchPlayers()">Search Players</button>' +
      '<button class="th-action" onclick="thGlobalNetwork()">Global Transfer Network</button>' +
    '</div>' +
  '</div>';
}

function thPane(tab){
  TH.tab = tab || TH.tab || 'myclub';
  thEnsure();
  var rows = thRows(TH.tab);
  var body;
  if(!rows.length){
    body = thEmptyHTML(TH.tab);
  } else if(TH.tab === 'managers'){
    body = rows.map(thManagerRowHTML).join('');
  } else {
    body = rows.map(thPlayerRowHTML).join('');
  }
  return '<div class="th-root" data-th-tab="' + TH.tab + '">' +
    '<div class="th-table">' +
      '<div class="th-head">' + thHeadHTML(TH.tab) + '</div>' +
      '<div class="th-body" id="thBody">' + body + '</div>' +
    '</div>' +
    thFootHTML() +
  '</div>';
}

/* ══════════════════════════════════════════════════════════════
   AFTER-RENDER WIRING
   ══════════════════════════════════════════════════════════════ */
function thAfter(tab){
  TH.tab = tab || TH.tab || 'myclub';
  var gen = document.getElementById('fbGenView');
  if(gen) gen.classList.add('th-open');
  TH.sel = TH.selByTab[TH.tab] || 0;
  var rows = document.querySelectorAll('#thBody .th-row');
  if(rows.length && TH.sel >= rows.length) TH.sel = 0;
  thApplySelection();
  thBindKeyboard();
}

function thIsActive(){
  var gen = document.getElementById('fbGenView');
  return !!(gen && gen.classList.contains('is-open') && gen.classList.contains('th-open'));
}

function thApplySelection(){
  var rows = document.querySelectorAll('#thBody .th-row');
  rows.forEach(function(row, i){
    row.classList.toggle('is-sel', i === TH.sel);
  });
  var sel = rows[TH.sel];
  if(sel && sel.scrollIntoView){
    try{ sel.scrollIntoView({ block:'nearest' }); }catch(e){}
  }
}

function thSelectRow(i){
  var rows = document.querySelectorAll('#thBody .th-row');
  if(i < 0 || i >= rows.length) return;
  TH.sel = i;
  TH.selByTab[TH.tab] = i;
  thApplySelection();
  try{ if(typeof playClick === 'function') playClick(); }catch(e){}
}

function thCurrentRecord(){
  var rows = thRows(TH.tab);
  return rows[TH.sel] || null;
}

function thRerender(){
  if(typeof window.fbRenderPane === 'function'){
    window.fbRenderPane(thPane(TH.tab));
    thAfter(TH.tab);
  }
}

/* ── header sorting ── */
function thSortBy(key){
  if(TH.tab === 'managers' && key === 'fee') return;
  if(TH.sortBy === key) TH.sortDir = -TH.sortDir;
  else { TH.sortBy = key; TH.sortDir = -1; }
  thSortAll();
  thRerender();
  try{ if(typeof playClick === 'function') playClick(); }catch(e){}
}
function thSortToggle(){
  TH.sortDir = -TH.sortDir;
  thSortAll();
  thRerender();
  if(typeof showToast === 'function'){
    showToast('Sorted by ' + (TH.sortBy === 'fee' ? 'fee' : 'date') + ' — ' + (TH.sortDir === -1 ? 'newest first' : 'oldest first'));
  }
}

/* ── footer shortcuts ── */
function thBack(){
  if(window.fbNav && typeof fbNav.back === 'function') fbNav.back();
}
function thFullProfile(){
  var r = thCurrentRecord();
  if(!r){ return; }
  if(r.player && typeof openPlayerInfo === 'function'){
    openPlayerInfo(r.player);
    return;
  }
  if(typeof showToast === 'function'){
    showToast(r.name + ' — ' + r.from + ' → ' + r.to + (r.role ? ' · ' + r.role : ''));
  }
}
function thSearchPlayers(){
  if(window.fbNav && typeof fbNav.openCard === 'function') fbNav.openCard('scouting','search');
}
function thGlobalNetwork(){
  if(window.fbNav && typeof fbNav.go === 'function') fbNav.go('transfers');
}
function thToggleActions(){
  TH.actionsOpen = !TH.actionsOpen;
  var el = document.getElementById('thActions');
  if(el) el.classList.toggle('is-open', TH.actionsOpen);
}
function thShowShortcuts(){
  if(typeof showToast === 'function'){
    showToast('Esc Back · S Sort · d Full Profile · q Search Players · z Global Transfer Network');
  }
}

/* ── keyboard ── */
var thKeysBound = false;
function thBindKeyboard(){
  if(thKeysBound) return;
  thKeysBound = true;
  document.addEventListener('keydown', function(e){
    if(!thIsActive()) return;
    var t = e.target;
    if(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    var k = (e.key || '').toLowerCase();
    if(k === 'escape'){ e.preventDefault(); thBack(); }
    else if(k === 's'){ e.preventDefault(); thSortToggle(); }
    else if(k === 'd'){ e.preventDefault(); thFullProfile(); }
    else if(k === 'q'){ e.preventDefault(); thSearchPlayers(); }
    else if(k === 'z'){ e.preventDefault(); thGlobalNetwork(); }
    else if(k === 'arrowdown'){ e.preventDefault(); thSelectRow(TH.sel + 1); }
    else if(k === 'arrowup'){ e.preventDefault(); thSelectRow(TH.sel - 1); }
  });
}

/* globals used by inline handlers + other modules */
window.thPane = thPane;
window.thAfter = thAfter;
window.thLogTransfer = thLogTransfer;
