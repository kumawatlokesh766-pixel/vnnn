/* ══════════════════════════════════════════════════════════════
   devplan.js — Squad → Development Plans (Growth / Position)

   Growth   : all squad players (left) + selected player's plan,
              progress, form, XP, bonus and attribute categories.
              Selecting a player opens the individual plan chooser.
   Position : all squad players + their available playing positions.
              A position change writes straight to the live player
              record (p.pos), so every other screen reflects it.

   Plan state stays in devTrainingPlans (player name → plan key) so
   a selection survives leaving the screen and reopening it.
══════════════════════════════════════════════════════════════ */

var devSelectedPlayer = null;
var devPlanView = 'growth';          /* growth | select | position */
var devPlayerPool = [];

/* ── Development plans ───────────────────────────────────────── */
var DEV_PLANS = {
  balanced:     { label:'Balanced',             color:'#48df8f', fam:'all', focus:['pac','pas','dri','def_','phy'], desc:'A rounded plan. Every area of the player\'s game receives a share of the development time.' },
  dynamic:      { label:'Dynamic',              color:'#7aa2ff', fam:'all', focus:['pac','dri','phy'],                desc:'Explosive movement and ball carrying. A dynamic plan builds the physical tools to change games.' },
  fullback:     { label:'Fullback',             color:'#5ad6e6', fam:'fb',  focus:['pac','def_','pas'],                desc:'Balanced wide defending. The fullback holds width, defends the flank and supports the attack.' },
  falseback:    { label:'Falseback',            color:'#8b6bf0', fam:'fb',  focus:['pas','dri','def_'],                desc:'Steps inside from fullback to create a central overload and help build play.' },
  attwingback:  { label:'Attacking Wingback',   color:'#62c7ff', fam:'fb',  focus:['pac','dri','pas'],                 desc:'High, aggressive width. The attacking wingback provides crosses and runs beyond the midfield.' },
  invwingback:  { label:'Inverted Wingback',    color:'#b57bff', fam:'fb',  focus:['pas','dri','def_'],                desc:'Moves into midfield when the team has the ball, giving the side an extra passing option centrally.' },
  wingback:     { label:'Wingback',             color:'#54d6b0', fam:'fb',  focus:['pac','def_','phy'],                desc:'Covers the whole flank. A demanding role that develops stamina as much as delivery.' },
  ballplaying:  { label:'Ball-Playing Defender', color:'#7f9cff', fam:'cb', focus:['pas','dri','def_'],                desc:'A defender who starts attacks. Builds confidence on the ball while keeping the defensive basics.' },
  stopper:      { label:'Stopper',              color:'#f0a24b', fam:'cb',  focus:['def_','phy','pac'],                desc:'Attacks the ball early and defends on the front foot. Physical and aggressive.' },
  widecb:       { label:'Wide Centre-Back',     color:'#66b8e8', fam:'cb',  focus:['def_','pac','pas'],                desc:'Defends wide spaces in a back three and carries the ball into midfield.' },
  sweeper:      { label:'Sweeper Keeper',       color:'#4fd2a0', fam:'gk',  focus:['dri','pas','phy'],                 desc:'A goalkeeper who plays high and joins the build-up. Comfortable with the ball at their feet.' },
  traditional:  { label:'Traditional Goalkeeper', color:'#e8c15a', fam:'gk', focus:['def_','phy'],                     desc:'Focuses on shot stopping, handling and commanding the penalty area.' },
  ballkeeper:   { label:'Ball-Playing Keeper',  color:'#5ad6e6', fam:'gk',  focus:['pas','dri'],                       desc:'Prioritises distribution and composure in possession from the goalkeeper position.' },
  anchor:       { label:'Anchor',               color:'#6f9fd8', fam:'dm',  focus:['def_','phy','pas'],                desc:'Holds the base of midfield, screens the defence and keeps possession moving.' },
  playmaker:    { label:'Deep-Lying Playmaker', color:'#9b8cff', fam:'dm',  focus:['pas','dri'],                       desc:'Drops deep to receive and dictates the tempo with progressive passing.' },
  ballwinner:   { label:'Ball Winner',          color:'#f08a5a', fam:'dm',  focus:['def_','phy'],                      desc:'Presses aggressively and wins the ball back. Builds defensive intensity and stamina.' },
  boxtobox:     { label:'Box-to-Box',           color:'#54d6b0', fam:'cm',  focus:['phy','pac','pas'],                 desc:'Covers ground from penalty area to penalty area, contributing at both ends.' },
  advplaymaker: { label:'Advanced Playmaker',   color:'#b57bff', fam:'am',  focus:['pas','dri'],                       desc:'Operates between the lines and creates chances with vision and close control.' },
  insideforward:{ label:'Inside Forward',       color:'#62c7ff', fam:'wing',focus:['dri','sho','pac'],                 desc:'Starts wide and attacks the box. Develops finishing and dribbling at speed.' },
  winger:       { label:'Winger',               color:'#5ad6e6', fam:'wing',focus:['pac','dri','pas'],                 desc:'Stays wide, beats their fullback and delivers. Pace and dribbling lead the plan.' },
  advforward:   { label:'Advanced Forward',     color:'#ff8a7a', fam:'st',  focus:['sho','pac','dri'],                 desc:'Leads the line and attacks every ball in behind. A complete goalscoring focus.' },
  target:       { label:'Target Forward',       color:'#e8a020', fam:'st',  focus:['phy','sho'],                       desc:'Holds the ball up and dominates defenders in the air. Physical development first.' },
  poacher:      { label:'Poacher',              color:'#ff6f91', fam:'st',  focus:['sho','pac'],                       desc:'Lives in the box. Sharp movement and finishing are the priorities of this plan.' },
  complete:     { label:'Complete Forward',     color:'#ffb45a', fam:'st',  focus:['sho','dri','phy','pas'],           desc:'Links play, runs in behind and finishes. The broadest striking development path.' }
};
var DEV_PLAN_META = DEV_PLANS;

var DEV_POS_PLANS = {
  GK:  ['sweeper','traditional','ballkeeper','balanced'],
  CB:  ['ballplaying','stopper','widecb','fullback','dynamic','balanced'],
  LB:  ['fullback','falseback','attwingback','invwingback','wingback','dynamic','balanced'],
  RB:  ['fullback','falseback','attwingback','invwingback','wingback','dynamic','balanced'],
  LWB: ['wingback','attwingback','invwingback','falseback','dynamic','balanced'],
  RWB: ['wingback','attwingback','invwingback','falseback','dynamic','balanced'],
  CDM: ['anchor','playmaker','ballwinner','boxtobox','dynamic','balanced'],
  CM:  ['boxtobox','playmaker','ballwinner','dynamic','balanced'],
  CAM: ['advplaymaker','insideforward','dynamic','balanced'],
  LM:  ['winger','insideforward','wingback','dynamic','balanced'],
  RM:  ['winger','insideforward','wingback','dynamic','balanced'],
  LW:  ['winger','insideforward','advplaymaker','dynamic','balanced'],
  RW:  ['winger','insideforward','advplaymaker','dynamic','balanced'],
  ST:  ['advforward','poacher','target','complete','dynamic','balanced'],
  CF:  ['complete','advforward','target','dynamic','balanced']
};

/* Available positions depend on the player's current position. */
var DEV_POS_OPTIONS = {
  GK:  ['GK'],
  CB:  ['CB','RB','LB','CDM'],
  LB:  ['LB','LWB','LM','CB'],
  RB:  ['RB','RWB','RM','CB'],
  LWB: ['LWB','LB','LM'],
  RWB: ['RWB','RB','RM'],
  CDM: ['CDM','CM','CB'],
  CM:  ['CM','CDM','CAM'],
  CAM: ['CAM','CM','LW','RW','ST'],
  LM:  ['LM','LW','CAM','LB'],
  RM:  ['RM','RW','CAM','RB'],
  LW:  ['LW','LM','CAM','ST'],
  RW:  ['RW','RM','CAM','ST'],
  ST:  ['ST','CF','CAM','LW','RW'],
  CF:  ['CF','ST','CAM']
};

var DEV_POS_ORDER = { GK:0, RB:1, LB:2, CB:3, RWB:4, LWB:5, CDM:6, CM:7, CAM:8, RM:9, LM:10, RW:11, LW:12, CF:13, ST:14 };

/* ── Helpers ─────────────────────────────────────────────────── */
function devHash(s){
  var h = 0;
  for(var i=0;i<s.length;i++) h = (h*31 + s.charCodeAt(i)) % 1000003;
  return h;
}
function devPlansFor(pos){
  var list = DEV_POS_PLANS[pos] || DEV_POS_PLANS.CM;
  return list.map(function(k){ return { key:k, meta:DEV_PLANS[k] }; });
}
function devPlanKey(p){
  var avail = devPlansFor(p.pos).map(function(o){ return o.key; });
  var cur = devTrainingPlans[p.n];
  if(cur === 'intense') cur = 'dynamic';
  if(cur === 'recovery') cur = 'balanced';
  if(!cur || avail.indexOf(cur) < 0){
    cur = (p.pos === 'GK') ? 'traditional' : 'dynamic';
    if(avail.indexOf(cur) < 0) cur = 'balanced';
    devTrainingPlans[p.n] = cur;
  }
  return cur;
}
function devPlanOf(p){
  var key = devPlanKey(p);
  return { key:key, meta:DEV_PLANS[key] || DEV_PLANS.balanced };
}
function devSquadPlayers(){
  if(typeof selClub === 'undefined' || !selClub) return [];
  var players = (typeof getClubPlayers === 'function') ? getClubPlayers(selClub.name) : [];
  players.forEach(function(p){
    if(typeof ensureCondition === 'function') ensureCondition(p);
    devPlanKey(p);
  });
  players.sort(function(a,b){
    var pa = (DEV_POS_ORDER[a.pos] !== undefined) ? DEV_POS_ORDER[a.pos] : 20;
    var pb = (DEV_POS_ORDER[b.pos] !== undefined) ? DEV_POS_ORDER[b.pos] : 20;
    if(pa !== pb) return pa - pb;
    return b.ovr - a.ovr;
  });
  return players;
}
function devPlayerByName(name){
  for(var i=0;i<devPlayerPool.length;i++) if(devPlayerPool[i].n === name) return devPlayerPool[i];
  return null;
}
function devPlayerIndex(p){
  for(var i=0;i<devPlayerPool.length;i++) if(devPlayerPool[i].n === p.n) return i;
  return 0;
}
function devAttr(p, k){
  if(k === 'def_') return p.def_ !== undefined ? p.def_ : (p.def || 0);
  return p[k] || 0;
}
function devForm(p){
  var c = (typeof ensureCondition === 'function') ? ensureCondition(p) : null;
  var sharp = (c && c.sharpness !== undefined) ? c.sharpness : 50;
  return sharp >= 72 ? 'Good' : sharp >= 45 ? 'Ok' : 'Poor';
}
function devMatchXp(p){
  var v = devHash(p.n + 'xp') % 100;
  return v >= 66 ? 'High' : v >= 33 ? 'Average' : 'Low';
}
function devBonus(p){
  var v = devHash(p.n + 'bonus') % 100;
  return v >= 60 ? 'High' : v >= 30 ? 'Medium' : 'Low';
}
function devEtaWeeks(p){
  var age = p.age || 24;
  var weeks = Math.round((90 - p.ovr) * 0.55 + Math.max(0, age - 23) * 1.1 + 3);
  return Math.max(2, Math.min(48, weeks));
}
function devProgress(p){
  return Math.max(8, Math.min(94, (devHash(p.n + 'progress') % 82) + 8));
}
function devAttrMarkup(p, key, label){
  var v = devAttr(p, key);
  var col = v >= 80 ? '#48df8f' : v >= 65 ? '#e8c15a' : '#e88a5a';
  return '<div class="dp-attr">' +
    '<span class="dp-attr-lbl">' + label + '</span>' +
    '<b class="dp-attr-val">' + v + '</b>' +
    '<i class="dp-attr-bar"><i style="width:' + v + '%;background:' + col + '"></i></i>' +
  '</div>';
}

/* ── Screen renderer ─────────────────────────────────────────── */
function renderDevelopmentPlan(view){
  if(typeof selClub === 'undefined' || !selClub) return;
  devPlayerPool = devSquadPlayers();
  if(!devPlayerPool.length) return;

  if(view === 'growth' || view === 'position' || view === 'select') devPlanView = view;

  var selected = null;
  if(devSelectedPlayer) selected = devPlayerByName(devSelectedPlayer.n);
  if(!selected) selected = devPlayerPool[0];
  devSelectedPlayer = selected;

  var growth = document.getElementById('dpGrowthView');
  var select = document.getElementById('dpPlanSelectView');
  var position = document.getElementById('dpPositionView');
  if(growth) growth.classList.toggle('is-open', devPlanView === 'growth');
  if(select) select.classList.toggle('is-open', devPlanView === 'select');
  if(position) position.classList.toggle('is-open', devPlanView === 'position');

  renderDpGrowthList();
  renderDpGrowthInfo();
  renderDpPositionList();
  renderDpPositionInfo();
  if(devPlanView === 'select') renderDpPlanSelect();
}

function renderDpGrowthList(){
  var host = document.getElementById('dpGrowthList');
  if(!host) return;
  if(!devPlayerPool.length){ host.innerHTML = '<div class="dp-empty">No squad players</div>'; return; }
  var html = '';
  devPlayerPool.forEach(function(p, i){
    var plan = devPlanOf(p);
    var sel = devSelectedPlayer && devSelectedPlayer.n === p.n;
    html += '<div class="dp-row' + (sel ? ' is-sel' : '') + '" data-i="' + i + '" role="button" tabindex="0">' +
      '<span class="dp-row-pos">' + p.pos + '</span>' +
      '<span class="dp-row-photo">' + initials(p.n) + '</span>' +
      '<span class="dp-row-name"><b>' + p.n + '</b><small style="color:' + plan.meta.color + '">' + plan.meta.label + '</small></span>' +
      '<span class="dp-row-ovr">' + p.ovr + '</span>' +
    '</div>';
  });
  host.innerHTML = html;
  Array.prototype.forEach.call(host.querySelectorAll('.dp-row'), function(row){
    var open = function(){
      var p = devPlayerPool[parseInt(row.getAttribute('data-i'), 10)];
      if(!p) return;
      devSelectedPlayer = p;
      devPlanView = 'select';
      if(typeof playClick === 'function') playClick();
      renderDevelopmentPlan();
    };
    row.onclick = open;
    row.onkeydown = function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open(); } };
  });
}

function renderDpGrowthInfo(){
  var host = document.getElementById('dpGrowthInfo');
  if(!host) return;
  var p = devSelectedPlayer;
  if(!p){ host.innerHTML = '<div class="dp-empty">Select a player</div>'; return; }
  var plan = devPlanOf(p);
  var eta = devEtaWeeks(p);
  var progress = devProgress(p);
  host.innerHTML =
    '<div class="dp-d-head">' +
      '<div class="dp-d-ident">' +
        '<span class="dp-d-photo">' + initials(p.n) + '</span>' +
        '<div><div class="dp-d-plan" style="color:' + plan.meta.color + '">' + plan.meta.label + '</div>' +
        '<div class="dp-d-sub">' + p.pos + ' &middot; ' + p.n + '</div></div>' +
      '</div>' +
      '<div class="dp-d-ovr"><b>' + p.ovr + '</b><span>OVR</span></div>' +
    '</div>' +
    '<div class="dp-d-stats">' +
      '<div><span>Form</span><b>' + devForm(p) + '</b></div>' +
      '<div><span>Match XP</span><b>' + devMatchXp(p) + '</b></div>' +
      '<div><span>Dev. Bonus</span><b>' + devBonus(p) + '</b></div>' +
      '<div><span>Age</span><b>' + (p.age || '--') + '</b></div>' +
      '<div><span>Nation</span><b>' + (p.nat || '--') + '</b></div>' +
      '<div><span>Foot</span><b>' + (p.ft || '--') + '</b></div>' +
    '</div>' +
    '<div class="dp-prog-wrap">' +
      '<div class="dp-prog-top"><span>Development progress</span><b>' + progress + '%</b></div>' +
      '<i class="dp-prog"><i style="width:' + progress + '%"></i></i>' +
      '<div class="dp-prog-meta"><span>ETA <b>' + eta + ' weeks</b></span>' +
      '<span class="dp-role">Role Growth <b>' + plan.meta.label + '</b> <em>++</em></span></div>' +
    '</div>' +
    '<div class="dp-attrs">' +
      devAttrMarkup(p, 'pac', 'Pace') + devAttrMarkup(p, 'sho', 'Shooting') +
      devAttrMarkup(p, 'pas', 'Passing') + devAttrMarkup(p, 'dri', 'Dribbling') +
      devAttrMarkup(p, 'def_', 'Defending') + devAttrMarkup(p, 'phy', 'Physical') +
    '</div>' +
    '<button class="dp-primary" type="button" data-name="' + encodeURIComponent(p.n) + '" onclick="devOpenPlayerByName(decodeURIComponent(this.getAttribute(\'data-name\')))">Change Development Plan</button>';
}

function renderDpPositionList(){
  var host = document.getElementById('dpPosList');
  if(!host) return;
  if(!devPlayerPool.length){ host.innerHTML = '<div class="dp-empty">No squad players</div>'; return; }
  var html = '';
  devPlayerPool.forEach(function(p, i){
    var plan = devPlanOf(p);
    var sel = devSelectedPlayer && devSelectedPlayer.n === p.n;
    html += '<div class="dp-row' + (sel ? ' is-sel' : '') + '" data-i="' + i + '" role="button" tabindex="0">' +
      '<span class="dp-row-pos">' + p.pos + '</span>' +
      '<span class="dp-row-photo">' + initials(p.n) + '</span>' +
      '<span class="dp-row-name"><b>' + p.n + '</b><small style="color:' + plan.meta.color + '">' + plan.meta.label + '</small></span>' +
      '<span class="dp-row-ovr">' + p.ovr + '</span>' +
    '</div>';
  });
  host.innerHTML = html;
  Array.prototype.forEach.call(host.querySelectorAll('.dp-row'), function(row){
    row.onclick = function(){
      var p = devPlayerPool[parseInt(row.getAttribute('data-i'), 10)];
      if(!p) return;
      devSelectedPlayer = p;
      if(typeof playClick === 'function') playClick();
      renderDpPositionList();
      renderDpPositionInfo();
      renderDpGrowthInfo();
    };
  });
}

function renderDpPositionInfo(){
  var host = document.getElementById('dpPositionInfo');
  if(!host) return;
  var p = devSelectedPlayer;
  if(!p){ host.innerHTML = '<div class="dp-empty">Select a player</div>'; return; }
  var opts = DEV_POS_OPTIONS[p.pos] || [p.pos];
  var rows = opts.map(function(pos){
    var current = pos === p.pos;
    return '<button class="dp-pos-opt' + (current ? ' is-on' : '') + '" type="button" data-pos="' + pos + '">' +
      '<span class="dp-pos-badge">' + pos + '</span>' +
      '<span class="dp-pos-txt"><b>' + devPositionName(pos) + '</b><small>' + (current ? 'Current position' : 'Available position') + '</small></span>' +
      '<span class="dp-pos-check">' + (current ? '&#10003;' : '') + '</span>' +
    '</button>';
  }).join('');
  host.innerHTML =
    '<div class="dp-d-head">' +
      '<div class="dp-d-ident">' +
        '<span class="dp-d-photo">' + initials(p.n) + '</span>' +
        '<div><div class="dp-d-plan">Position</div><div class="dp-d-sub">' + p.n + ' &middot; Age ' + (p.age || '--') + '</div></div>' +
      '</div>' +
      '<div class="dp-d-ovr"><b>' + p.pos + '</b><span>POS</span></div>' +
    '</div>' +
    '<div class="dp-pos-current">Current position <b>' + p.pos + '</b><span>' + devPositionName(p.pos) + '</span></div>' +
    '<div class="dp-pos-list">' + rows + '</div>' +
    '<p class="dp-pos-note">Only positions relevant to the player\'s current role are listed. Selecting a position updates the player everywhere in the game, including the squad list and match engine.</p>';
  Array.prototype.forEach.call(host.querySelectorAll('.dp-pos-opt'), function(btn){
    btn.onclick = function(){ devChoosePosition(btn.getAttribute('data-pos')); };
  });
}

function devPositionName(pos){
  var names = {
    GK:'Goalkeeper', CB:'Centre-Back', LB:'Left-Back', RB:'Right-Back', LWB:'Left Wing-Back', RWB:'Right Wing-Back',
    CDM:'Defensive Midfielder', CM:'Central Midfielder', CAM:'Attacking Midfielder',
    LM:'Left Midfielder', RM:'Right Midfielder', LW:'Left Winger', RW:'Right Winger',
    CF:'Centre Forward', ST:'Striker'
  };
  return names[pos] || pos;
}

/* ── Individual plan selection ───────────────────────────────── */
function renderDpPlanSelect(){
  var p = devSelectedPlayer;
  var left = document.getElementById('dpSelPlayer');
  var list = document.getElementById('dpPlanList');
  var detail = document.getElementById('dpPlanDetail');
  if(!p){ if(left) left.innerHTML = ''; if(list) list.innerHTML = ''; if(detail) detail.innerHTML = ''; return; }
  var current = devPlanOf(p);
  var cond = (typeof ensureCondition === 'function') ? ensureCondition(p) : null;
  var sharp = (cond && cond.sharpness !== undefined) ? cond.sharpness : 50;

  if(left){
    left.innerHTML =
      '<div class="dp-sp-top">' +
        '<span class="dp-sp-ovr">' + p.ovr + '</span>' +
        '<span class="dp-sp-photo">' + initials(p.n) + '</span>' +
      '</div>' +
      '<div class="dp-sp-name">' + p.n + '</div>' +
      '<div class="dp-sp-nat">' +
        (typeof shFlag === 'function' ? '<span>' + shFlag(p.nat) + '</span>' : '') +
        '<span>' + (p.nat || 'Unknown') + '</span>' +
      '</div>' +
      '<div class="dp-sp-meta">' +
        '<span>' + p.pos + '</span><span>Age ' + (p.age || '--') + '</span>' +
        '<span>Foot ' + (p.ft || '--') + '</span><span>Sharp ' + sharp + '</span>' +
      '</div>';
  }

  if(list){
    var html = '';
    devPlansFor(p.pos).forEach(function(o){
      var on = o.key === current.key;
      html += '<button class="dp-plan-opt' + (on ? ' is-on' : '') + '" type="button" data-plan="' + o.key + '">' +
        '<span class="dp-plan-dot' + (on ? ' is-check' : '') + '">' + (on ? '&#10003;' : '') + '</span>' +
        '<span class="dp-plan-pos">' + p.pos + '</span>' +
        '<span class="dp-plan-lbl">' + o.meta.label + '</span>' +
      '</button>';
    });
    list.innerHTML = html;
    Array.prototype.forEach.call(list.querySelectorAll('.dp-plan-opt'), function(btn){
      btn.onclick = function(){ devAssignPlan(btn.getAttribute('data-plan')); };
    });
  }

  if(detail){
    var eta = devEtaWeeks(p);
    var progress = devProgress(p);
    detail.innerHTML =
      '<div class="dp-d-head">' +
        '<div><div class="dp-d-plan">' + current.meta.label + '</div>' +
        '<div class="dp-d-sub">' + p.pos + ' &middot; ' + p.n + '</div></div>' +
        '<div class="dp-d-ovr"><b>' + p.ovr + '</b><span>OVR</span></div>' +
      '</div>' +
      '<div class="dp-d-stats">' +
        '<div><span>Form</span><b>' + devForm(p) + '</b></div>' +
        '<div><span>Match XP</span><b>' + devMatchXp(p) + '</b></div>' +
        '<div><span>Dev. Bonus</span><b>' + devBonus(p) + '</b></div>' +
      '</div>' +
      '<div class="dp-prog-wrap">' +
        '<div class="dp-prog-top"><span>Estimated progression</span><b>' + progress + '%</b></div>' +
        '<i class="dp-prog"><i style="width:' + progress + '%"></i></i>' +
        '<div class="dp-prog-meta"><span>Next OVR in <b>' + eta + ' weeks</b></span>' +
        '<span class="dp-role">Role Growth <b>' + current.meta.label + '</b> <em>++</em></span></div>' +
      '</div>' +
      '<p class="dp-plan-desc">' + current.meta.desc + '</p>' +
      '<div class="dp-attrs">' +
        devAttrMarkup(p, 'pac', 'Pace') + devAttrMarkup(p, 'sho', 'Shooting') +
        devAttrMarkup(p, 'pas', 'Passing') + devAttrMarkup(p, 'dri', 'Dribbling') +
        devAttrMarkup(p, 'def_', 'Defending') + devAttrMarkup(p, 'phy', 'Physical') +
      '</div>' +
      '<div class="dp-focus">Focus: ' + current.meta.focus.map(function(k){
        return '<span>' + ({pac:'Pace',sho:'Shooting',pas:'Passing',dri:'Dribbling',def_:'Defending',phy:'Physical'}[k] || k) + '</span>';
      }).join('') + '</div>';
  }
}

/* ── Actions ─────────────────────────────────────────────────── */
function devOpenPlayerByName(name){
  var p = devPlayerByName(name);
  if(!p) return;
  devSelectedPlayer = p;
  devPlanView = 'select';
  if(typeof playClick === 'function') playClick();
  renderDevelopmentPlan();
}
function devAssignPlan(key){
  if(!devSelectedPlayer || !DEV_PLANS[key]) return;
  devTrainingPlans[devSelectedPlayer.n] = key;
  if(typeof playClick === 'function') playClick();
  if(navigator.vibrate) navigator.vibrate(18);
  if(typeof showToast === 'function') showToast(devSelectedPlayer.n.split(' ').slice(-1)[0] + ' set to ' + DEV_PLANS[key].label);
  renderDevelopmentPlan();
}
function devChoosePosition(pos){
  var p = devSelectedPlayer;
  if(!p || !pos) return;
  if(p.pos === pos) return;
  p.pos = pos;
  /* A plan must remain valid for the new position. */
  var avail = devPlansFor(pos).map(function(o){ return o.key; });
  if(avail.indexOf(devTrainingPlans[p.n]) < 0){
    devTrainingPlans[p.n] = (pos === 'GK') ? 'traditional' : 'dynamic';
    if(avail.indexOf(devTrainingPlans[p.n]) < 0) devTrainingPlans[p.n] = avail[0] || 'balanced';
  }
  if(typeof playClick === 'function') playClick();
  if(navigator.vibrate) navigator.vibrate(18);
  if(typeof showToast === 'function') showToast(p.n.split(' ').slice(-1)[0] + ' moved to ' + pos);
  renderDevelopmentPlan('position');
}
function devPlanBack(){
  if(typeof playClick === 'function') playClick();
  devPlanView = 'growth';
  renderDevelopmentPlan('growth');
}
function devPlanTab(tab){
  devPlanView = (tab === 'position') ? 'position' : 'growth';
  renderDevelopmentPlan(devPlanView);
  if(typeof fbNav !== 'undefined' && fbNav.setTab) fbNav.setTab(tab === 'position' ? 'position' : 'growth');
}

/* Legacy entry points used elsewhere in the game. */
function switchDevPlan(){ devAssignPlan(devPlanOf(devSelectedPlayer).key); }
function applyDevPlanToXI(){
  if(typeof sqLineupPlayers !== 'function') return;
  var xi = sqLineupPlayers();
  if(!xi.length){ if(typeof showToast === 'function') showToast('No starting XI yet!'); return; }
  xi.forEach(function(p){
    var c = (typeof ensureCondition === 'function') ? ensureCondition(p) : null;
    if(!c || c.injured) return;
    c.fitness = Math.max(10, Math.min(100, Math.round((c.fitness || 85) - 2)));
    c.sharpness = Math.max(0, Math.min(100, Math.round((c.sharpness !== undefined ? c.sharpness : 50) + 3)));
  });
  if(typeof showToast === 'function') showToast('Development plans applied to the starting XI');
  renderDevelopmentPlan(devPlanView);
}
