/* ══════════════════════════════════════════════════════════════
   squadideal.js — Squad → Ideal Quality / Coach Management

   LEFT  : four department panels (Attack, Midfield, Defence,
           Goalkeeping) with achieved vs ideal quality stars and the
           assigned coach slot. No coach data exists in the game yet,
           so the coach area reads "No coach assigned" rather than
           inventing ratings.
   RIGHT : Development Boost — players who develop through the
           selected department. Rows connect to the real Development
           Plans screen.

   Achieved quality is derived from the live squad's average OVR.
   Ideal quality is the club rating the board expects, also derived
   from existing game data.
══════════════════════════════════════════════════════════════ */

var iqDept = 'attack';

var IQ_DEPTS = [
  { key:'attack', label:'Attack',       positions:['ST','CF','LW','RW','CAM'], icon:'⚔' },
  { key:'midfield', label:'Midfield',   positions:['CM','CDM','LM','RM','CAM'], icon:'◎' },
  { key:'defence', label:'Defence',     positions:['CB','LB','RB','LWB','RWB'], icon:'🛡' },
  { key:'keeper', label:'Goalkeeping',  positions:['GK'], icon:'✋' }
];

function iqDeptOfPlayer(p){
  for(var i=0;i<IQ_DEPTS.length;i++){
    if(IQ_DEPTS[i].positions.indexOf(p.pos) >= 0) return IQ_DEPTS[i].key;
  }
  return 'midfield';
}

function iqPlayers(){
  if(typeof selClub === 'undefined' || !selClub) return [];
  var players = (typeof getClubPlayers === 'function') ? getClubPlayers(selClub.name) : [];
  players.forEach(function(p){ if(typeof ensureCondition === 'function') ensureCondition(p); });
  return players;
}

function iqStars(n, cls){
  var out = '';
  for(var i=1;i<=10;i++) out += '<i class="' + (i <= n ? 'is-on ' : '') + (cls || '') + '">★</i>';
  return out;
}

function iqDeptStats(dept, players){
  var list = players.filter(function(p){ return iqDeptOfPlayer(p) === dept.key; });
  list.sort(function(a,b){ return b.ovr - a.ovr; });
  var top = list.slice(0, 6);
  var avg = 0;
  top.forEach(function(p){ avg += p.ovr; });
  avg = top.length ? avg / top.length : 0;
  var achieved = Math.max(0, Math.min(10, Math.round(avg / 10)));
  var clubRating = (selClub && selClub.rating) ? selClub.rating : 80;
  var ideal = Math.max(achieved, Math.min(10, Math.round(clubRating / 10)));
  return { list:list, avg:Math.round(avg), achieved:achieved, ideal:ideal };
}

function renderSquadIdeal(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var players = iqPlayers();
  var host = document.getElementById('iqDepartments');
  var clubEl = document.getElementById('iqBoostClub');
  if(clubEl) clubEl.textContent = selClub.name;

  if(host){
    var html = '';
    IQ_DEPTS.forEach(function(dept){
      var st = iqDeptStats(dept, players);
      var on = iqDept === dept.key;
      html += '<button class="iq-dept' + (on ? ' is-on' : '') + '" type="button" data-dept="' + dept.key + '">' +
        '<div class="iq-dept-main">' +
          '<div class="iq-dept-name">' + dept.label + '</div>' +
          '<div class="iq-dept-nums">' +
            '<span class="iq-num"><small>Achieved</small><b>' + st.achieved + '</b></span>' +
            '<span class="iq-num"><small>Ideal</small><b>' + st.ideal + '</b></span>' +
            '<span class="iq-num iq-lvl"><small>Dept. level</small><b>' + (st.avg || '--') + '</b></span>' +
          '</div>' +
          '<div class="iq-stars">' + iqStars(st.achieved, 'ach') + '<span class="iq-star-gap"></span>' + iqStars(st.ideal, 'ideal') + '</div>' +
        '</div>' +
        '<div class="iq-dept-side">' +
          '<div class="iq-status">' + (st.list.length ? 'Squad quality assessed' : 'Awaiting players') + '</div>' +
          '<div class="iq-coach">' +
            '<span class="iq-coach-crest">' + dept.icon + '</span>' +
            '<span class="iq-coach-info"><small>Assigned coach</small><b>No coach assigned</b></span>' +
          '</div>' +
        '</div>' +
      '</button>';
    });
    host.innerHTML = html;
    Array.prototype.forEach.call(host.querySelectorAll('.iq-dept'), function(el){
      el.onclick = function(){ iqSelectDept(el.getAttribute('data-dept')); };
    });
  }

  renderIqBoost(players);
}

function renderIqBoost(players){
  var host = document.getElementById('iqBoostList');
  if(!host) return;
  var dept = null;
  for(var i=0;i<IQ_DEPTS.length;i++) if(IQ_DEPTS[i].key === iqDept) dept = IQ_DEPTS[i];
  if(!dept) dept = IQ_DEPTS[0];
  var list = players.filter(function(p){ return iqDeptOfPlayer(p) === dept.key; });
  list.sort(function(a,b){ return b.ovr - a.ovr; });
  if(!list.length){
    host.innerHTML = '<div class="iq-empty">No players in this department</div>';
    return;
  }
  var html = '';
  list.slice(0, 10).forEach(function(p){
    var plan = (typeof devPlanOf === 'function') ? devPlanOf(p) : { meta:{ label:'Balanced', color:'#48df8f' } };
    var eta = (typeof devEtaWeeks === 'function') ? devEtaWeeks(p) : 8;
    var progress = (typeof devProgress === 'function') ? devProgress(p) : 40;
    html += '<div class="iq-boost-row" data-name="' + encodeURIComponent(p.n) + '" role="button" tabindex="0">' +
      '<span class="iq-boost-photo">' + initials(p.n) + '</span>' +
      '<span class="iq-boost-main">' +
        '<b>' + p.n + '</b>' +
        '<small style="color:' + plan.meta.color + '">' + plan.meta.label + '</small>' +
        '<i class="iq-boost-bar"><i style="width:' + progress + '%"></i></i>' +
      '</span>' +
      '<span class="iq-boost-pos">' + p.pos + '</span>' +
      '<span class="iq-boost-eta"><small>Level up in</small><b>' + eta + 'w</b></span>' +
    '</div>';
  });
  host.innerHTML = html;
  Array.prototype.forEach.call(host.querySelectorAll('.iq-boost-row'), function(row){
    var open = function(){ iqOpenPlayer(decodeURIComponent(row.getAttribute('data-name'))); };
    row.onclick = open;
    row.onkeydown = function(e){ if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); open(); } };
  });
}

function iqSelectDept(key){
  iqDept = key;
  if(typeof playClick === 'function') playClick();
  renderSquadIdeal();
}

function iqOpenPlayer(name){
  if(typeof fbNav !== 'undefined' && fbNav.openCard) fbNav.openCard('squad','dev','growth');
  else if(typeof showSquadDevelopment === 'function') showSquadDevelopment();
  if(typeof devOpenPlayerByName === 'function') devOpenPlayerByName(name);
}

function squadIdealTab(tab){
  /* Only Coach Management exists today; keep the focus strip honest. */
  iqDept = iqDept || 'attack';
  renderSquadIdeal();
  if(typeof fbNav !== 'undefined' && fbNav.setTab) fbNav.setTab(tab || 'coach');
}
