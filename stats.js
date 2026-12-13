/* ═══════════════════════════════════════════════════════
   stats.js — Season Player Statistics System
   Footblend Manager

   Tracks appearances, clean sheets, yellow/red cards, and
   average match rating for every player in the user's
   active league. Goals and assists are NOT duplicated here
   — they are already tracked reliably in table.js's
   `leaguePlayerStats` object using real resolved player
   objects, so this file extends that same store with the
   extra fields rather than keeping a second copy that could
   drift out of sync.

   Integration hooks (called from table.js)
   ─────────────────────────────────────────
   initPlayerSeasonStats()                         — called from initLeagueTable()
   recordAIMatchExtras(...)                        — called from simulateAIFixture()
   recordCardEvent(name, club, pos, type)           — called from updateTableAfterMatch()
   recordUserMatchExtras(hg, ag, ...)               — called from updateTableAfterMatch()
   buildLeagueStats()                               — overrides table.js's version
   renderPlayerSeasonStats(fullName, containerId)   — auto-hooked to squad player card
═══════════════════════════════════════════════════════ */

/* ── Defender / GK positions, credited with a clean sheet ── */
var _defPos = { GK:1, CB:1, LB:1, RB:1, LWB:1, RWB:1 };

/* ─── Ensure a leaguePlayerStats entry exists, with the extra fields this file adds ─── */
function _statKey(ref){
  if(typeof fbPlayerKey === 'function' && ref && typeof ref === 'object') return fbPlayerKey(ref);
  var v = String(ref == null ? '' : ref);
  if(/^(fc26|youth|YOUTH|name):/.test(v)) return v;
  return 'name:'+v;
}
function _ensureStat(ref, club, pos, displayName){
  if(typeof leaguePlayerStats === 'undefined') return null;
  var key = _statKey(ref);
  var name = displayName || (ref && typeof ref === 'object' ? ref.n : (ref && /^(fc26|youth|YOUTH|name):/.test(String(ref)) ? '' : ref));
  if(!leaguePlayerStats[key]){
    leaguePlayerStats[key] = { goals:0, assists:0, tm:club||'', pos:pos||'', name:name||'' };
  }
  var s = leaguePlayerStats[key];
  if(!s.name && name) s.name = name;
  if(s.apps        === undefined) s.apps = 0;
  if(s.cleanSheets === undefined) s.cleanSheets = 0;
  if(s.yellowCards === undefined) s.yellowCards = 0;
  if(s.redCards    === undefined) s.redCards = 0;
  if(s.ratings     === undefined) s.ratings = [];
  if(!s.tm  && club) s.tm  = club;
  if(!s.pos && pos)  s.pos = pos;
  return s;
}

/* ═══════════════════════════════════════════════════════
   INIT — seed an entry for every player in the active
   league so apps/cards/rating lookups never start undefined,
   even for players who haven't scored or assisted yet.
═══════════════════════════════════════════════════════ */
function initPlayerSeasonStats(){
  if(!selLeague || typeof LEAGUES === 'undefined' || !LEAGUES[selLeague]) return;
  if(typeof PLAYERS === 'undefined') return;
  var clubs = LEAGUES[selLeague].clubs;
  for(var i=0; i<clubs.length; i++){
    var clubName = clubs[i].name;
    for(var j=0; j<PLAYERS.length; j++){
      if(PLAYERS[j].tm === clubName) _ensureStat(PLAYERS[j], clubName, PLAYERS[j].pos, PLAYERS[j].n);
    }
  }
}

/* ─── Top 11 players for a club, sorted by OVR ─── */
function _top11(clubName){
  if(typeof PLAYERS === 'undefined') return [];
  var list = [];
  for(var i=0; i<PLAYERS.length; i++){
    if(PLAYERS[i].tm === clubName) list.push(PLAYERS[i]);
  }
  list.sort(function(a,b){ return b.ovr - a.ovr; });
  return list.slice(0, 11);
}

/* ─── Generate a per-match rating from this match's contribution ─── */
function _genRating(goals, assists, conceded, isGK, isCleanSheet){
  var base = 6.3 + Math.random() * 0.6;   // 6.3–6.9 baseline
  base += goals   * 0.65;
  base += assists * 0.40;
  if(isGK){
    base -= conceded * 0.28;
    if(isCleanSheet) base += 0.50;
  } else if(isCleanSheet && conceded === 0){
    base += 0.15;
  }
  return Math.max(5.0, Math.min(10.0, Math.round(base * 10) / 10));
}

function _avgRating(s){
  if(!s || !s.ratings || !s.ratings.length) return null;
  var sum = 0;
  for(var i=0; i<s.ratings.length; i++) sum += s.ratings[i];
  return Math.round((sum / s.ratings.length) * 10) / 10;
}

/* ═══════════════════════════════════════════════════════
   RECORD — AI FIXTURE EXTRAS
   Called from simulateAIFixture() in table.js right after
   goals/assists are recorded into leaguePlayerStats.
   The goal/assist maps let ratings reflect what each
   individual player actually did in THIS match.
═══════════════════════════════════════════════════════ */
function recordAIMatchExtras(homeName, awayName, hg, ag, homeGoalMap, homeAssistMap, awayGoalMap, awayAssistMap){
  var home11 = _top11(homeName);
  var away11 = _top11(awayName);
  var homeCS = (ag === 0);
  var awayCS = (hg === 0);

  function applyTeam(squad, goalMap, assistMap, conceded, isCS){
    for(var i=0; i<squad.length; i++){
      var p = squad[i];
      var pk = _statKey(p);
      var s = _ensureStat(p, p.tm, p.pos, p.n);
      if(!s) continue;
      s.apps++;
      if(isCS && _defPos[p.pos]) s.cleanSheets++;
      var g = goalMap[pk] !== undefined ? goalMap[pk] : (goalMap[p.n] || 0);
      var a = assistMap[pk] !== undefined ? assistMap[pk] : (assistMap[p.n] || 0);
      s.ratings.push(_genRating(g, a, conceded, p.pos === 'GK', isCS));
      if(s.ratings.length > 40) s.ratings.shift();
      /* Light probabilistic cards — AI-vs-AI games have no real event
         timeline to read from, so this approximates realistic frequency
         (roughly 1 yellow every ~9 apps per player, reds very rare). */
      if(Math.random() < 0.10)  s.yellowCards++;
      if(Math.random() < 0.005) s.redCards++;
    }
  }
  applyTeam(home11, homeGoalMap || {}, homeAssistMap || {}, ag, homeCS);
  applyTeam(away11, awayGoalMap || {}, awayAssistMap || {}, hg, awayCS);
}

/* ═══════════════════════════════════════════════════════
   RECORD — CARD EVENT (user matches only)
   Called from updateTableAfterMatch() in table.js for every
   real 'yellow'/'red' entry in matchEvents, using the player
   object table.js already resolved from the lineup/pool.
═══════════════════════════════════════════════════════ */
function recordCardEvent(ref, club, pos, type){
  var s = _ensureStat(ref, club, pos, ref && typeof ref === 'object' ? ref.n : null);
  if(!s) return;
  if(type === 'yellow') s.yellowCards++;
  else if(type === 'red') s.redCards++;
}

/* ═══════════════════════════════════════════════════════
   RECORD — USER MATCH EXTRAS
   Called from updateTableAfterMatch() in table.js after the
   matchEvents loop. userGoalMap/userAssistMap/oppGoalMap are
   built from the SAME resolved scorer/assister objects table.js
   already produced, so no separate name-matching is needed here.
═══════════════════════════════════════════════════════ */
function recordUserMatchExtras(hg, ag, userGoalMap, userAssistMap, oppGoalMap){
  if(!selClub) return;
  userGoalMap   = userGoalMap   || {};
  userAssistMap = userAssistMap || {};
  oppGoalMap    = oppGoalMap    || {};

  var userCS = (ag === 0);
  var oppCS  = (hg === 0);

  /* Appearances credited to the starting XI that was actually selected */
  var userPool = [];
  if(typeof sqLineup !== 'undefined'){
    Object.keys(sqLineup).forEach(function(k){ if(sqLineup[k]) userPool.push(sqLineup[k]); });
  }
  userPool.forEach(function(p){
    var pk = _statKey(p);
    var s = _ensureStat(p, selClub.name, p.pos, p.n);
    if(!s) return;
    s.apps++;
    if(userCS && _defPos[p.pos]) s.cleanSheets++;
    var g = userGoalMap[pk] !== undefined ? userGoalMap[pk] : (userGoalMap[p.n] || 0);
    var a = userAssistMap[pk] !== undefined ? userAssistMap[pk] : (userAssistMap[p.n] || 0);
    s.ratings.push(_genRating(g, a, ag, p.pos === 'GK', userCS));
    if(s.ratings.length > 40) s.ratings.shift();
  });

  if(matchOpp){
    var opp11 = _top11(matchOpp.name);
    opp11.forEach(function(p){
      var pk = _statKey(p);
      var s = _ensureStat(p, matchOpp.name, p.pos, p.n);
      if(!s) return;
      s.apps++;
      if(oppCS && _defPos[p.pos]) s.cleanSheets++;
      var g = oppGoalMap[pk] !== undefined ? oppGoalMap[pk] : (oppGoalMap[p.n] || 0);
      s.ratings.push(_genRating(g, 0, hg, p.pos === 'GK', oppCS));
      if(s.ratings.length > 40) s.ratings.shift();
    });
  }
}

/* ═══════════════════════════════════════════════════════
   GETTERS
═══════════════════════════════════════════════════════ */
function _statsArray(){
  if(typeof leaguePlayerStats === 'undefined') return [];
  return Object.keys(leaguePlayerStats).map(function(n){
    var s = leaguePlayerStats[n];
    return {
      name: s.name || n, goals: s.goals||0, assists: s.assists||0, apps: s.apps||0,
      cleanSheets: s.cleanSheets||0, yellowCards: s.yellowCards||0, redCards: s.redCards||0,
      avgRating: _avgRating(s), club: s.tm||'', pos: s.pos||''
    };
  });
}

function getTopScorers(limit){
  var arr = _statsArray();
  arr.sort(function(a,b){ return b.goals !== a.goals ? b.goals - a.goals : b.assists - a.assists; });
  return arr.slice(0, limit || 10);
}

function getTopAssisters(limit){
  var arr = _statsArray();
  arr.sort(function(a,b){ return b.assists !== a.assists ? b.assists - a.assists : b.goals - a.goals; });
  return arr.slice(0, limit || 10);
}

function getPlayerSeasonStat(ref){
  var key = _statKey(ref);
  var s = (typeof leaguePlayerStats !== 'undefined') ? leaguePlayerStats[key] : null;
  if(!s && typeof leaguePlayerStats !== 'undefined'){
    if(ref && typeof ref === 'object' && ref.n){ s = leaguePlayerStats[ref.n] || leaguePlayerStats['name:'+ref.n]; }
    else if(ref){ s = leaguePlayerStats[String(ref)] || leaguePlayerStats['name:'+ref]; }
  }
  if(!s){
    return { goals:0, assists:0, apps:0, cleanSheets:0, yellowCards:0, redCards:0, avgRating:null, tm:'', pos:'' };
  }
  return {
    goals: s.goals||0, assists: s.assists||0, apps: s.apps||0,
    cleanSheets: s.cleanSheets||0, yellowCards: s.yellowCards||0, redCards: s.redCards||0,
    avgRating: _avgRating(s), tm: s.tm||'', pos: s.pos||''
  };
}

/* ═══════════════════════════════════════════════════════
   UI — LEAGUE STATS TAB
   Overrides the simpler buildLeagueStats() from table.js
   (this file is loaded after table.js). Same element ids,
   now with appearances and average rating shown too.
═══════════════════════════════════════════════════════ */
function buildLeagueStats(){
  var sList = document.getElementById('ltScorersList');
  var aList = document.getElementById('ltAssistersList');
  if(!sList || !aList) return;

  sList.innerHTML = '';
  aList.innerHTML = '';

  var scorers   = getTopScorers(15).filter(function(p){ return p.goals > 0; });
  var assisters = getTopAssisters(15).filter(function(p){ return p.assists > 0; });

  function _shortClub(name){ var w=(name||'').split(' '); return w[w.length-1]; }
  function _lastName(n){ var p=(n||'').split(' '); return p[p.length-1]; }
  function _isMe(club){ return selClub && club === selClub.name; }
  function _ratingColor(r){ return r >= 7.5 ? '#0ea872' : r >= 6.5 ? '#e8a020' : 'rgba(130,150,185,0.5)'; }

  function _buildRow(p, idx, valKey, valColor){
    var me = _isMe(p.club);
    var row = document.createElement('div');
    row.style.cssText =
      'display:flex;align-items:center;padding:6px 8px;'+
      (me ? 'background:rgba(59,130,246,0.07);border-left:2px solid #3b82f6;' :
            'background:rgba(255,255,255,0.02);border-left:2px solid transparent;')+
      'border-radius:8px;margin-bottom:4px;gap:5px;';
    row.innerHTML =
      '<div style="width:16px;text-align:center;font-size:11px;font-weight:900;color:rgba(130,150,185,0.4);flex-shrink:0;">'+(idx+1)+'</div>'+
      '<div style="flex:1;min-width:0;overflow:hidden;">'+
        '<div style="font-size:11px;font-weight:700;color:#eef2ff;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">'+
          _lastName(p.name)+'</div>'+
        '<div style="font-size:8px;color:rgba(130,150,185,0.5);margin-top:1px;white-space:nowrap;">'+
          p.pos+' &middot; '+_shortClub(p.club)+' &middot; '+p.apps+' apps</div>'+
      '</div>'+
      '<div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex-shrink:0;">'+
        '<div style="font-size:12px;font-weight:900;font-family:'+"'Arial Black',Arial,sans-serif"+';color:'+valColor+';min-width:20px;text-align:right;">'+p[valKey]+'</div>'+
        (p.avgRating !== null ? '<div style="font-size:8px;color:'+_ratingColor(p.avgRating)+';">'+p.avgRating.toFixed(1)+'</div>' : '')+
      '</div>';
    return row;
  }

  if(scorers.length === 0){
    sList.innerHTML = '<div style="text-align:center;color:rgba(130,150,185,0.3);font-size:10px;padding:20px;">No goals recorded yet</div>';
  } else {
    scorers.forEach(function(p, idx){ sList.appendChild(_buildRow(p, idx, 'goals', '#60a5fa')); });
  }

  if(assisters.length === 0){
    aList.innerHTML = '<div style="text-align:center;color:rgba(130,150,185,0.3);font-size:10px;padding:20px;">No assists recorded yet</div>';
  } else {
    assisters.forEach(function(p, idx){ aList.appendChild(_buildRow(p, idx, 'assists', '#0ea872')); });
  }
}

/* ═══════════════════════════════════════════════════════
   UI — PLAYER SEASON STATS (squad player card)
   Auto-hooked via MutationObserver — no squad.js edits needed.
   Populates #sqrSeasonStats whenever the card is shown.
═══════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', function(){
  var card = document.getElementById('sqrCard');
  if(!card) return;
  new MutationObserver(function(muts){
    for(var i=0; i<muts.length; i++){
      if(muts[i].attributeName === 'class' && card.classList.contains('show')){
        if(typeof currentSqrPlayer !== 'undefined' && currentSqrPlayer){
          renderPlayerSeasonStats(currentSqrPlayer.n, 'sqrSeasonStats');
        }
        break;
      }
    }
  }).observe(card, { attributes: true });
});

function renderPlayerSeasonStats(fullName, containerId){
  var el = document.getElementById(containerId);
  if(!el) return;
  var s  = getPlayerSeasonStat(fullName);
  var rc = s.avgRating !== null ? (s.avgRating >= 7.5 ? '#0ea872' : s.avgRating >= 6.5 ? '#e8a020' : '#e84040') : 'rgba(130,150,185,0.5)';

  el.innerHTML =
    '<div style="font-size:8px;font-weight:900;letter-spacing:2px;text-transform:uppercase;'+
      'color:rgba(130,150,185,0.35);margin-bottom:5px;padding-top:6px;">Season Stats</div>'+
    '<div class="pstat-grid">'+
      '<div class="pstat-item"><div class="pstat-val">'+s.apps+'</div><div class="pstat-lbl">Apps</div></div>'+
      '<div class="pstat-item"><div class="pstat-val" style="color:#60a5fa;">'+s.goals+'</div><div class="pstat-lbl">Goals</div></div>'+
      '<div class="pstat-item"><div class="pstat-val" style="color:#0ea872;">'+s.assists+'</div><div class="pstat-lbl">Assists</div></div>'+
      '<div class="pstat-item"><div class="pstat-val" style="color:#34d399;">'+s.cleanSheets+'</div><div class="pstat-lbl">Clean Sh.</div></div>'+
      '<div class="pstat-item"><div class="pstat-val" style="color:#e8a020;">'+s.yellowCards+'</div><div class="pstat-lbl">Yellow</div></div>'+
      '<div class="pstat-item"><div class="pstat-val" style="color:#e84040;">'+s.redCards+'</div><div class="pstat-lbl">Red</div></div>'+
      '<div class="pstat-item" style="grid-column:span 2;">'+
        '<div class="pstat-val" style="color:'+rc+';">'+(s.avgRating !== null ? s.avgRating.toFixed(1) : '—')+'</div>'+
        '<div class="pstat-lbl">Avg Rating</div>'+
      '</div>'+
    '</div>';
}
