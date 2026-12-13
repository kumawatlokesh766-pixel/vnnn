/* ═══════════════════════════════════════
   tm.js — Team Management inner views
   Squad      → existing pitch + subs + player info (squad.js)
   Tactics    → tactic carousel (pitch, roles, info, edit)
   Assignments→ set-piece duties list + squad pitch
   Everything reads the live sqLineup / sqBench
   state so changes made in Squad show up here.
═══════════════════════════════════════ */

var tmView = 'squad';

function tmById(id){ return document.getElementById(id); }

/* ─── Switch between the three Team Management views ─── */
function switchTmView(view){
  view = view || 'squad';
  tmView = view;
  var detail = tmById('squadDetailView');
  var tac    = tmById('tmTacticsView');
  var asg    = tmById('tmAssignView');

  if(detail) detail.classList.toggle('is-open', view === 'squad');
  if(tac)    tac.classList.toggle('is-open', view === 'tactics');
  if(asg)    asg.classList.toggle('is-open', view === 'assignments');

  if(view === 'tactics') renderTactics();
  if(view === 'assignments') renderAssignments();
}

/* ═══════════════════════════════════════
   TACTICS
═══════════════════════════════════════ */

var TAC_FORMATION_LABEL = {
  '433':'4-3-3 FLAT', '442':'4-4-2 FLAT', '4231':'4-2-3-1 WIDE', '352':'3-5-2',
  '532':'5-3-2', '4141':'4-1-4-1', '4222':'4-2-2-2', '41212':'4-1-2-1-2',
  '343':'3-4-3', '4312':'4-3-1-2', '4411':'4-4-1-1', '451':'4-5-1'
};

var tmTactics = null;      /* [{id,name,code,active,formation,buildUp,defensive,lineup}] */
var tmTacticIndex = 0;     /* index into tmTactics; tmTactics.length = "new tactic" slide */

function tacCode(){
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789';
  var out = '';
  for(var i=0;i<12;i++) out += chars.charAt(Math.floor(Math.random()*chars.length));
  return out;
}

function tacClubTag(){
  var name = (typeof selClub !== 'undefined' && selClub && selClub.name) ? selClub.name : 'Club';
  var words = name.replace(/[^A-Za-z0-9 ]/g,' ').split(/\s+/).filter(Boolean);
  var tag = words.map(function(w){ return w.charAt(0); }).join('').toUpperCase();
  return tag || 'CLUB';
}

function tacDefaultTactic(){
  return {
    id:'tac1',
    name:tacClubTag() + ' DEFAULT',
    code:tacCode(),
    active:true,
    formation:currentFormation,
    buildUp:'Counter',
    defensive:'Extreme',
    lineup:null            /* null → follow the live starting XI */
  };
}

/* Role + focus per slot, like the tactic cards in the reference */
function tacRole(slotKey){
  var base = String(slotKey).replace(/[0-9]/g,'');
  var map = {
    GK:['Goalkeeper','Balanced'],
    CB:['Defender','Defend'],
    LB:['Wingback','Balanced'], RB:['Wingback','Balanced'],
    LWB:['Wingback','Balanced'], RWB:['Wingback','Balanced'],
    CDM:['Holding','Defend'],
    CM:['Box-to-Box','Balanced'],
    CAM:['Playmaker','Attack'],
    LM:['Winger','Balanced'], RM:['Winger','Balanced'],
    LW:['Inside Forward','Balanced'], RW:['Inside Forward','Balanced'],
    ST:['Poacher','Attack'], CF:['Poacher','Attack']
  };
  return map[base] || ['Balanced','Balanced'];
}

function tacGroup(slotKey){
  var base = String(slotKey).replace(/[0-9]/g,'');
  if(base === 'GK') return 'gk';
  if(base === 'ST' || base === 'CF' || base === 'LW' || base === 'RW' ||
     base === 'LM' || base === 'RM' || base === 'CAM') return 'att';
  return 'def';
}

/* Pitch used by Tactics and Assignments — same shared artwork as every screen */
function tacPitchSVG(){
  return (typeof fbPitchArtHTML === 'function') ? fbPitchArtHTML() : '';
}

function tacRowInset(idx){ return 3 + idx * 6; }

function tacPitchHTML(tactic){
  var fmn = FORMATIONS[tactic.formation] || FORMATIONS[currentFormation];
  var lineup = tactic.lineup || sqLineup;
  var html = '<div class="tac-pitch">' + tacPitchSVG();
  fmn.rows.forEach(function(row, ri){
    var inset = tacRowInset(ri);
    html += '<div class="tac-row" style="margin-left:' + inset + '%;margin-right:' + inset + '%">';
    row.forEach(function(sk){
      var pl = lineup[sk];
      var role = tacRole(sk);
      var pos = String(sk).replace(/[0-9]/g,'');
      html += '<div class="tac-card grp-' + tacGroup(sk) + '">' +
        '<div class="tac-card-name">' + (pl ? shortName(pl.n) : '—') + '</div>' +
        '<div class="tac-card-role">' + role[0] + '</div>' +
        '<div class="tac-card-focus">' + role[1] + '</div>' +
        '<div class="tac-card-pos">' + pos + '</div>' +
      '</div>';
    });
    html += '</div>';
  });
  return html + '</div>';
}

function tacSlideHTML(tactic){
  var fmn = TAC_FORMATION_LABEL[tactic.formation] || tactic.formation;
  return '<div class="tac-slide">' +
    '<div class="tac-head">' +
      '<div class="tac-name">' + tactic.name + '</div>' +
      '<div class="tac-meta">Code: ' + tactic.code +
        (tactic.active ? '<span class="tac-badge">● Active</span>' : '') +
      '</div>' +
    '</div>' +
    '<div class="tac-pitch-wrap">' + tacPitchHTML(tactic) + '</div>' +
    '<div class="tac-info">' +
      '<div class="tac-info-col"><span>Formation</span><strong>' + fmn + '</strong></div>' +
      '<div class="tac-info-col"><span>Build-Up Style</span><strong>' + tactic.buildUp + '</strong></div>' +
      '<div class="tac-info-col"><span>Defensive Approach</span><strong>' + tactic.defensive + '</strong></div>' +
    '</div>' +
    '<button class="tac-edit" type="button" onclick="tacEdit()">Edit Tactic</button>' +
  '</div>';
}

function tacCreateSlideHTML(){
  return '<div class="tac-slide">' +
    '<div class="tac-head">' +
      '<div class="tac-name tac-name-empty">New Tactic</div>' +
      '<div class="tac-meta">No tactic created yet</div>' +
    '</div>' +
    '<div class="tac-pitch-wrap">' +
      '<div class="tac-pitch tac-pitch-empty" onclick="tacCreate()">' + tacPitchSVG() +
        '<div class="tac-plus">+</div>' +
      '</div>' +
    '</div>' +
    '<div class="tac-info tac-info-empty">Tap the + to create a tactic</div>' +
  '</div>';
}

function renderTactics(){
  if(!tmTactics) tmTactics = [tacDefaultTactic()];
  var track = tmById('tacTrack');
  if(!track) return;
  var html = '';
  tmTactics.forEach(function(t){ html += tacSlideHTML(t); });
  html += tacCreateSlideHTML();
  track.innerHTML = html;
  if(tmTacticIndex > tmTactics.length) tmTacticIndex = tmTactics.length;
  tacGo(tmTacticIndex, true);
}

function tacGo(index, instant){
  var track = tmById('tacTrack');
  if(!track) return;
  tmTacticIndex = Math.max(0, Math.min(tmTactics.length, index));
  track.style.transition = instant ? 'none' : 'transform .42s cubic-bezier(.22,.61,.36,1)';
  /* slide 0 sits at 19% so it is centred; each step is one 62% slide */
  track.style.transform = 'translateX(' + (19 - tmTacticIndex * 62) + '%)';
  var prev = document.querySelector('.tac-arrow.tac-prev');
  var next = document.querySelector('.tac-arrow.tac-next');
  if(prev) prev.classList.toggle('is-off', tmTacticIndex === 0);
  if(next) next.classList.toggle('is-off', tmTacticIndex === tmTactics.length);
}

function tacCycle(dir){
  if(!tmTactics) return;
  var target = tmTacticIndex + dir;
  if(target < 0 || target > tmTactics.length) return;
  if(typeof playClick === 'function') playClick();
  tacGo(target);
}

function tacCreate(){
  if(!tmTactics) tmTactics = [tacDefaultTactic()];
  var base = tmTactics[tmTactics.length - 1];
  var n = tmTactics.length + 1;
  var snapshot = {};
  Object.keys(sqLineup).forEach(function(k){ snapshot[k] = sqLineup[k]; });
  tmTactics.push({
    id:'tac' + n,
    name:'NEW TACTIC ' + n,
    code:tacCode(),
    active:false,
    formation:base.formation,
    buildUp:'Balanced',
    defensive:'Balanced',
    lineup:snapshot
  });
  if(typeof playClick === 'function') playClick();
  renderTactics();
  tacGo(tmTactics.length - 1);
}

/* Placeholder until the tactic editor is built */
function tacEdit(){
  if(typeof showToast === 'function') showToast('Tactic editor coming soon');
}

/* ═══════════════════════════════════════
   ASSIGNMENTS
   Add or reorder duties here — the list,
   the picker and the pitch all follow it.
═══════════════════════════════════════ */

var TM_ASSIGNMENTS = [
  { id:'captain',  label:'Captain',              icon:'©' },
  { id:'vice',     label:'Vice Captain',         icon:'Ⓥ' },
  { id:'lshort',   label:'Left Short Free Kick', icon:'⚑' },
  { id:'rshort',   label:'Right Short Free Kick',icon:'⚑' },
  { id:'llong',    label:'Long Free Kick',       icon:'⚐' },
  { id:'penalties',label:'Penalties',            icon:'⚽' },
  { id:'lcorner',  label:'Left Corner Taker',    icon:'⤴' },
  { id:'rcorner',  label:'Right Corner Taker',   icon:'⤴' }
];

var tmAssign = {};          /* assignment id → player name */
var tmAssignSel = 'captain';

function tmAllPlayers(){
  var out = [];
  Object.keys(sqLineup).forEach(function(k){ if(sqLineup[k]) out.push(sqLineup[k]); });
  sqBench.forEach(function(p){ if(p) out.push(p); });
  return out;
}

function tmFindPlayer(name){
  var all = tmAllPlayers();
  for(var i=0;i<all.length;i++){ if(all[i].n === name) return all[i]; }
  return null;
}

function tmInitAssignments(){
  if(tmAssign.captain) return;
  var xi = [];
  Object.keys(sqLineup).forEach(function(k){ if(sqLineup[k]) xi.push(sqLineup[k]); });
  xi.sort(function(a,b){ return b.ovr - a.ovr; });
  var best = function(attr){
    var pick = null;
    xi.forEach(function(p){ if(!pick || (p[attr]||0) > (pick[attr]||0)) pick = p; });
    return pick;
  };
  tmAssign = {
    captain:   xi[0] ? xi[0].n : null,
    vice:      xi[1] ? xi[1].n : null,
    lshort:    (best('sho') || {}).n || null,
    rshort:    (best('pas') || {}).n || null,
    llong:     (best('sho') || {}).n || null,
    penalties: (best('sho') || {}).n || null,
    lcorner:   (best('pas') || {}).n || null,
    rcorner:   (best('pas') || {}).n || null
  };
}

function asgAvatar(p, cls){
  if(!p) return '<span class="asg-av ' + (cls||'') + '">--</span>';
  return '<span class="asg-av ' + (cls||'') + '" style="background:' + avatarStyle(p.n) + '">' + initials(p.n) + '</span>';
}

function renderAssignments(){
  tmInitAssignments();
  var list = tmById('asgList');
  if(!list) return;

  var html = '';
  TM_ASSIGNMENTS.forEach(function(a){
    var p = tmFindPlayer(tmAssign[a.id]);
    html += '<div class="asg-row' + (a.id === tmAssignSel ? ' is-sel' : '') + '" data-asg="' + a.id + '">' +
      '<span class="asg-icon">' + a.icon + '</span>' +
      '<span class="asg-label">' + a.label + '</span>' +
      '<span class="asg-who">' + asgAvatar(p) + '<span class="asg-name">' + (p ? shortName(p.n) : '—') + '</span></span>' +
    '</div>';
  });
  list.innerHTML = html;

  list.querySelectorAll('.asg-row').forEach(function(row){
    row.onclick = function(){
      if(typeof playClick === 'function') playClick();
      tmAssignSel = row.getAttribute('data-asg');
      renderAssignments();
    };
  });

  renderAssignPlayer();
  renderAssignPitch();
}

function renderAssignPlayer(){
  var host = tmById('asgPlayer');
  if(!host) return;
  var a = null;
  TM_ASSIGNMENTS.forEach(function(x){ if(x.id === tmAssignSel) a = x; });
  var p = tmFindPlayer(tmAssign[a.id]);
  if(!p){
    host.innerHTML = '<div class="asg-player-empty">No player assigned</div>';
    return;
  }
  var s = (typeof trPlayerStats !== 'undefined' && trPlayerStats[p.n]) ? trPlayerStats[p.n] : null;
  host.innerHTML =
    '<div class="asg-p-av" style="background:' + avatarStyle(p.n) + '">' + initials(p.n) + '</div>' +
    '<div class="asg-p-ovr">' + (s ? s.ovr : p.ovr) + '</div>' +
    '<div class="asg-p-name">' + p.n + '</div>' +
    '<div class="asg-p-meta">' +
      '<div><span>Age</span><strong>' + p.age + '</strong></div>' +
      '<div><span>Overall Rating</span><strong>' + (s ? s.ovr : p.ovr) + '</strong></div>' +
      '<div><span>Pref. Foot</span><strong>' + (p.ft || '—') + '</strong></div>' +
    '</div>';
}

function renderAssignPitch(){
  var host = tmById('asgPitch');
  if(!host) return;
  var fmn = FORMATIONS[currentFormation];
  var picked = tmAssign[tmAssignSel];
  var html = tacPitchSVG();
  fmn.rows.forEach(function(row, ri){
    var inset = tacRowInset(ri);
    html += '<div class="asg-row-line" style="margin-left:' + inset + '%;margin-right:' + inset + '%">';
    row.forEach(function(sk){
      var pl = sqLineup[sk];
      var pos = String(sk).replace(/[0-9]/g,'');
      html += '<div class="asg-tile' + (pl && pl.n === picked ? ' is-picked' : '') + '" data-slot="' + sk + '">' +
        (pl ? '<span class="asg-t-av" style="background:' + avatarStyle(pl.n) + '">' + pl.ovr + '</span>' +
              '<span class="asg-t-name">' + shortName(pl.n) + '</span>' : '<span class="asg-t-av">--</span>') +
        '<span class="asg-t-pos">' + pos + '</span>' +
      '</div>';
    });
    html += '</div>';
  });
  host.innerHTML = html;

  host.querySelectorAll('.asg-tile').forEach(function(tile){
    tile.onclick = function(){
      var sk = tile.getAttribute('data-slot');
      var pl = sqLineup[sk];
      if(!pl) return;
      if(typeof playClick === 'function') playClick();
      tmAssign[tmAssignSel] = pl.n;
      renderAssignments();
    };
  });
}
