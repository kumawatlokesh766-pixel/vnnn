/* ═══════════════════════════════════════
   engine.js — Match Engine
   Footblend Manager
═══════════════════════════════════════ */

var matchDay = 1;
var matchOpp = null;
var matchEvents = [];
var firstHalfEvents = [];
var secondHalfEvents = [];
var htHomeGoals = 0, htAwayGoals = 0;
var ftHomeGoals = 0, ftAwayGoals = 0;
var matchRunning = false;
var matchInterval = null;
var startingLineupNames = [];

/* ─── Get player objects for a club from PLAYERS data ─── */
function getClubPlayers_engine(clubName){
  var list = [];
  if(typeof PLAYERS !== 'undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      if(PLAYERS[i].tm === clubName) list.push(PLAYERS[i]);
    }
  }
  return list;
}

/* ─── Get just names for a club (fallback use) ─── */
function getClubNames(club){
  var list = getClubPlayers_engine(club.name);
  var names = list.map(function(p){ return p.n.split(' ').slice(-1)[0]; });
  if(names.length === 0) names = ['Silva','Costa','Ramos','Torres','Kane','Mbappe','Vinicius','Bellingham','Haaland','De Bruyne','Son'];
  return names;
}

/* ═══════════════════════════════════════
   WEIGHTED PLAYER PICKER
   Uses real stats + fitness + morale
   to weight who is likely to score/assist
═══════════════════════════════════════ */

/* Resolve a player's condition record by stable key, with legacy name fallback. */
function fbFindCondition(ref){
  if(typeof trPlayerCondition === 'undefined' || !trPlayerCondition) return null;
  var key = (typeof fbCondKey === 'function') ? fbCondKey(ref) : (ref && ref.n ? ref.n : ref);
  if(trPlayerCondition[key]) return trPlayerCondition[key];
  if(ref && typeof ref === 'object' && ref.n && trPlayerCondition[ref.n]) return trPlayerCondition[ref.n];
  return null;
}

/* Get fitness value for a player (0-100). Accepts a player object or a key. */
function getPlayerFitness(p){
  var cond = fbFindCondition(p);
  if(cond) return cond.fitness || 85;
  return 85; // default if never trained
}

/* Get morale multiplier for a player (0.85 to 1.08). Accepts object or key. */
function getMoraleMultiplier(p){
  var cond = fbFindCondition(p);
  if(cond){
    var m = cond.moraleScore !== undefined ? cond.moraleScore : 75;
    // Morale score of 75 is baseline (1.0). Scales smoothly from 0.85 to 1.08
    return 0.85 + (m / 100) * 0.23;
  }
  return 1.0;
}

/* Unit-Specific Positional Weights for Squad Depth / Replacement Impact */
function getPositionAttackWeight(pos){
  if(pos === 'ST' || pos === 'CF' || pos === 'LW' || pos === 'RW' || pos === 'CAM') return 1.0;
  if(pos === 'CM' || pos === 'LM' || pos === 'RM' || pos === 'CDM') return 0.5;
  return 0.1; // Defenders/GKs contribute very little to attack rating
}

function getPositionDefenseWeight(pos){
  if(pos === 'GK') return 0.8;
  if(pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 1.0;
  if(pos === 'CDM' || pos === 'CM' || pos === 'LM' || pos === 'RM') return 0.4;
  return 0.1; // Attackers contribute very little to defense rating
}

/* Get current stats for a player — real source attributes (GK-aware), then live training. */
function getPlayerStats(player){
  var stats;
  if(typeof fbMatchAttributes === 'function'){
    var m = fbMatchAttributes(player);
    stats = {pac:m.pac, sho:m.sho, pas:m.pas, dri:m.dri, def:m.def, phy:m.phy, ovr:m.ovr};
  } else {
    stats = {
      pac: player.pac || 70,
      sho: player.sho || 70,
      pas: player.pas || 70,
      dri: player.dri || 70,
      def: player['def_'] !== undefined ? player['def_'] : (player.def || 50),
      phy: player.phy || 70,
      ovr: player.ovr || 70
    };
  }
  if(trPlayerStats){
    var key = (typeof fbStatKey === 'function') ? fbStatKey(player) : player.n;
    var trained = trPlayerStats[key] || trPlayerStats[player.n];
    if(trained){
      stats = {pac:trained.pac, sho:trained.sho, pas:trained.pas, dri:trained.dri,
        def:(trained.def !== undefined ? trained.def : trained['def_']), phy:trained.phy, ovr:trained.ovr};
    }
  }
  return stats;
}

/* 
  Pick a scorer from a pool of player objects
  Weight = (shooting * 0.5 + dribbling * 0.3 + pace * 0.2) * fitness_factor * morale_multiplier
  Higher weight = more likely to score
*/
function fbSurname(p){
  return p && p.n ? p.n.split(' ').slice(-1)[0] : 'Unknown';
}

/* Weighted pick that keeps the exact player object (identity-safe). */
function pickWeightedPlayerObj(players, statKey){
  if(!players || players.length === 0) return null;

  var weights = [];
  var total = 0;

  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats = getPlayerStats(p);
    var fitness = getPlayerFitness(p);
    var morale  = getMoraleMultiplier(p);

    var weight;
    var def_ = stats.def!==undefined?stats.def:(p['def_']!==undefined?p['def_']:60);
    if(statKey === 'scorer'){
      // Strikers/attackers score more — Shooting carries most weight (Finishing proxy)
      weight = (stats.sho * 0.5 + stats.dri * 0.3 + stats.pac * 0.2);
    } else if(statKey === 'assister'){
      // Midfielders assist more — Passing carries most weight (Vision proxy)
      weight = (stats.pas * 0.5 + stats.dri * 0.3 + stats.sho * 0.2);
    } else if(statKey === 'card'){
      // Cards: weighted by Physical + tackling involvement (Defending+Physical),
      // not pure OVR — high-defending players make more challenges, hence more cards
      weight = (def_ * 0.5 + stats.phy * 0.5);
    } else {
      weight = stats.ovr;
    }

    // Continuous fatigue performance scaling (steeper for attackers/scorers)
    var fitFactor = fitness >= 90 ? 1.0 : 0.3 + 0.7 * Math.pow(fitness / 90, 2);
    weight = weight * fitFactor * morale;

    // Position weights — realistic distribution like real football
    // Strikers score most but midfielders, defenders, fullbacks all chip in
    if(statKey === 'scorer'){
      if(p.pos === 'ST' || p.pos === 'CF')       weight *= 1.35; // strikers score most
      else if(p.pos === 'LW' || p.pos === 'RW')  weight *= 1.15; // wingers score often
      else if(p.pos === 'CAM')                   weight *= 1.05; // attacking mids score
      else if(p.pos === 'CM' || p.pos === 'CDM') weight *= 0.75; // mids score sometimes
      else if(p.pos === 'LB' || p.pos === 'RB')  weight *= 0.55; // fullbacks score occasionally
      else if(p.pos === 'LWB'|| p.pos === 'RWB') weight *= 0.60; // wingbacks score occasionally
      else if(p.pos === 'CB')                    weight *= 0.40; // defenders score from set pieces
      else if(p.pos === 'GK')                    weight *= 0.02; // keeper scoring is very rare
    } else if(statKey === 'assister'){
      if(p.pos === 'CAM')                        weight *= 1.35; // attacking mids assist most
      else if(p.pos === 'CM')                    weight *= 1.20; // central mids assist a lot
      else if(p.pos === 'LW' || p.pos === 'RW')  weight *= 1.15; // wingers assist often
      else if(p.pos === 'LB' || p.pos === 'RB')  weight *= 1.05; // fullbacks cross and assist
      else if(p.pos === 'LWB'|| p.pos === 'RWB') weight *= 1.05;
      else if(p.pos === 'CDM')                   weight *= 0.80; // defensive mids assist sometimes
      else if(p.pos === 'ST' || p.pos === 'CF')  weight *= 0.70; // strikers can lay off
      else if(p.pos === 'CB')                    weight *= 0.35; // defenders rarely assist
      else if(p.pos === 'GK')                    weight *= 0.05; // keepers almost never assist
    }

    weights.push(Math.max(weight, 1)); // minimum weight of 1
    total += weights[i];
  }

  // Weighted random pick
  var rand = Math.random() * total;
  var cumulative = 0;
  for(var j=0;j<weights.length;j++){
    cumulative += weights[j];
    if(rand <= cumulative) return players[j];
  }
  return players[players.length-1];
}

/* Backward-compatible wrapper: returns the surname-style display string. */
function pickWeightedPlayer(players, statKey){
  var picked = pickWeightedPlayerObj(players, statKey);
  return picked ? fbSurname(picked) : 'Unknown';
}

/* ═══════════════════════════════════════
   MATCH OUTCOME CALCULATOR
   Team strength = avg of lineup stats
   weighted by fitness and morale
═══════════════════════════════════════ */

function calcTeamStrength(players, baseRating){
  if(!players || players.length === 0) return baseRating;
  var totalStrength = 0, count = 0;
  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats  = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);
    var fitFactor = fitness >= 90 ? 1.0 : 0.4 + 0.6 * Math.pow(fitness / 90, 1.8);
    totalStrength += stats.ovr * fitFactor * morale;
    count++;
  }
  return count > 0 ? totalStrength / count : baseRating;
}

/* ══════════════════════════════════════════════════════
   ATTACK / DEFENSE RATING SPLIT
   Weight reasoning (tunable):
   - Attack:  Shooting 0.35, Dribbling 0.25, Passing 0.25, Pace 0.15
     Shooting carries most weight since it directly converts
     chances to goals. Dribbling/Passing drive chance creation.
     Pace adds counter-attacking threat.
   - Defense: Defending 0.45, Physical 0.30, Pace 0.15, fitness-scaled
     Defending is the core actions (tackles/interceptions).
     Physical covers duels and aerial battles.
════════════════════════════════════════════════════════ */
function calcAttackRating(players, mentalityMult){
  if(!players || players.length === 0) return 70;
  var totalWeightedContribution = 0, totalWeight = 0;
  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats   = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);
    var contribution =
      (stats.sho||70) * 0.35 +
      (stats.dri||70) * 0.25 +
      (stats.pas||70) * 0.25 +
      (stats.pac||70) * 0.15;
    var fitFactor = fitness >= 90 ? 1.0 : 0.4 + 0.6 * Math.pow(fitness / 90, 1.8);
    contribution *= fitFactor * morale;
    
    var posW = getPositionAttackWeight(p.pos);
    totalWeightedContribution += contribution * posW;
    totalWeight += posW;
  }
  var avg = totalWeight > 0 ? totalWeightedContribution / totalWeight : 70;
  return avg * (mentalityMult||1.0);
}

function posGroup(pos){
  if(pos==='ST'||pos==='CF'||pos==='LW'||pos==='RW') return 'attack';
  if(pos==='CAM'||pos==='CM'||pos==='CDM') return 'midfield';
  if(pos==='CB'||pos==='LB'||pos==='RB'||pos==='LWB'||pos==='RWB') return 'defence';
  return 'gk';
}

function calcTeamChemistry(lineup){
  if(!lineup) return 50;
  var slotKeys = Object.keys(lineup);
  var activeSlots = slotKeys.filter(function(sk){ return lineup[sk] !== null; });
  if(activeSlots.length === 0) return 50;
  
  var positionMatches = 0;
  var totalMorale = 0;
  var totalFamiliarity = 0;
  
  activeSlots.forEach(function(sk){
    var pl = lineup[sk];
    var preferredPos = pl.pos;
    var slotPosName = sk.replace(/[0-9]/g, '');
    
    var pgPl = posGroup(preferredPos);
    var pgSlot = posGroup(slotPosName);
    
    if(preferredPos === slotPosName){
      positionMatches += 1.0;
    } else if(pgPl === pgSlot){
      positionMatches += 0.7;
    } else {
      positionMatches += 0.3;
    }
    
    if(fbFindCondition(pl)){
      var cond = fbFindCondition(pl);
      var m = cond.moraleScore !== undefined ? cond.moraleScore : 75;
      totalMorale += m;
      
      var f = cond.familiarity !== undefined ? cond.familiarity : 100;
      totalFamiliarity += f;
    } else {
      totalMorale += 75;
      totalFamiliarity += 100;
    }
  });
  
  var positionScore = (positionMatches / activeSlots.length) * 100;
  var moraleScore = totalMorale / activeSlots.length;
  var familiarityScore = totalFamiliarity / activeSlots.length;
  
  // Weight chemistry: 45% Position Fit, 35% Morale, 20% Settle-in Familiarity
  return Math.round(positionScore * 0.45 + moraleScore * 0.35 + familiarityScore * 0.20);
}

function calcDefenseRating(players, mentalityMult){
  if(!players || players.length === 0) return 70;
  var totalWeightedContribution = 0, totalWeight = 0;
  var gkRating = 70;
  for(var i=0;i<players.length;i++){
    var p = players[i];
    var stats   = getPlayerStats(p);
    var fitness = getPlayerFitness(p.n);
    var morale  = getMoraleMultiplier(p.n);
    var def_ = stats.def!==undefined?stats.def:(p['def_']!==undefined?p['def_']:60);
    
    if(p.pos === 'GK'){
      var gkFitFactor = fitness >= 90 ? 1.0 : 0.4 + 0.6 * Math.pow(fitness / 90, 1.8);
      gkRating = stats.ovr * gkFitFactor * morale;
      continue;
    }
    
    var contribution =
      def_            * 0.45 +
      (stats.phy||70) * 0.30 +
      (stats.pac||70) * 0.15 +
      70              * 0.10;
    var fitFactor = fitness >= 90 ? 1.0 : 0.4 + 0.6 * Math.pow(fitness / 90, 1.8);
    contribution *= fitFactor * morale;
    
    var posW = getPositionDefenseWeight(p.pos);
    totalWeightedContribution += contribution * posW;
    totalWeight += posW;
  }
  var avg = totalWeight > 0 ? totalWeightedContribution / totalWeight : 70;
  var finalDef = (avg * 0.75 + gkRating * 0.25) * (mentalityMult||1.0);
  return finalDef;
}

/* ══════════════════════════════════════════════════════
   MENTALITY MULTIPLIERS
   Attacking mentality boosts attack output but weakens
   defense, and vice versa — creates a genuine tactical
   tradeoff rather than a free stat boost.
════════════════════════════════════════════════════════ */
function getMentalityMultipliers(mentality){
  if(mentality === 'defensive') return {atk:0.85, def:1.15};
  if(mentality === 'attacking') return {atk:1.18, def:0.82};
  return {atk:1.0, def:1.0}; // balanced
}

/* ══════════════════════════════════════════════════════
   EXPECTED GOALS (xG) — logistic-style curve
   Base 1.3 reflects real-world average goals/team/game.
   diff/60 scaling: a +30 attack-vs-defense gap → ~1.95x xG,
   a -30 gap → ~0.65x xG. Floor of 0.15 keeps defense from
   ever fully nullifying attack (always some chance).
════════════════════════════════════════════════════════ */
function calcExpectedGoals(attackRating, oppDefenseRating){
  var diff = attackRating - oppDefenseRating;
  // Overhauled xG variance sensitivity: strong management rewards are much more visible
  var xg = 1.4 * (1 + diff / 40);
  return Math.max(0.1, xg);
}

/* ══════════════════════════════════════════════════════
   POISSON GOAL SAMPLER
   Standard statistical model for football goal counts —
   weighted random, not uniform RNG. A 2.1 xG team usually
   scores 1-3 but can score 0 or 5; this is what makes
   results feel organic instead of formulaic.
════════════════════════════════════════════════════════ */
function samplePoissonGoals(xg){
  var L = xg, k = 0;
  var p = Math.exp(-L);
  var cumulative = p;
  var r = Math.random();
  while(r > cumulative && k < 8){
    k++;
    p *= L/k;
    cumulative += p;
  }
  return k;
}

/* ─── Open match flow ─── */
function openMatch(){
  if(!selClub) return;
  playClick();
  if(matchInterval){ clearInterval(matchInterval); matchInterval = null; }
  matchRunning = false;

  var clubs = LEAGUES[selLeague].clubs;
  
  // Find fixture for the user's club in the current round
  var totalRounds = getMaxRounds();
  if (matchDay < 1 || matchDay > totalRounds) {
    showToast("Season finished!");
    return;
  }
  if (typeof seasonSchedule === 'undefined' || !seasonSchedule) {
    showToast("Schedule not initialised!");
    return;
  }
  var f = seasonSchedule.find(function(item) {
    return item.type === 'league' && item.round === matchDay && (item.home === selClub.name || item.away === selClub.name);
  });
  if (!f) return;
  
  var oppName = (f.home === selClub.name) ? f.away : f.home;
  matchOpp = clubs.find(function(c) { return c.name === oppName; });
  if (!matchOpp) return;
  
  var isHome = (f.home === selClub.name);

  matchEvents = [];
  firstHalfEvents = [];
  secondHalfEvents = [];
  htHomeGoals=0; htAwayGoals=0; ftHomeGoals=0; ftAwayGoals=0;

  var homeClubObj = isHome ? selClub : matchOpp;
  var awayClubObj = isHome ? matchOpp : selClub;
  var setText = function(id, txt){ var el = document.getElementById(id); if(el) el.textContent = txt; };
  var setHtml = function(id, html){ var el = document.getElementById(id); if(el) el.innerHTML = html; };

  setText('pmDayLabel', 'MATCHDAY ' + matchDay);
  setText('pmCompLabel', f.competition.toUpperCase());
  setText('pmMatchdayBadge', 'ROUND ' + (f.round || matchDay));
  setText('pmComp', f.competition);
  setText('meCompName', f.competition.toUpperCase());
  setText('meCompBadge', f.competition.replace(/[^A-Za-z]/g,'').slice(0,2).toUpperCase() || 'EA');

  setHtml('pmHomeLogo', (typeof fbClubCrest === 'function') ? fbClubCrest(f.home) : '');
  setHtml('pmAwayLogo', (typeof fbClubCrest === 'function') ? fbClubCrest(f.away) : '');
  setText('pmHomeName', f.home);
  setText('pmAwayName', f.away);
  setText('pmHomeOvr', 'OVR ' + homeClubObj.rating);
  setText('pmAwayOvr', 'OVR ' + awayClubObj.rating);

  var kickoffs = ['9:00 PM','7:45 PM','8:00 PM','5:30 PM'];
  var refs = ['Alvaro Arias Romero','Michael Oliver','Daniele Orsato','Clement Turpin','Jesus Gil Manzano'];
  setText('meKickoff', kickoffs[(matchDay-1) % kickoffs.length]);
  setText('meStadium', f.stadium || homeClubObj.stadium || 'Stadium');
  setText('meDate', f.day + ' ' + f.month + ' 2026');
  setText('meReferee', 'Referee: ' + refs[(f.round||matchDay) % refs.length]);
  setText('meMeta', 'Semi-Pro  |  4 minutes  |  ' + ((matchDay % 3 === 0) ? 'Rain' : (matchDay % 2 === 0) ? 'Clear' : 'Overcast'));
  setText('meFormation', (currentFormation||'433').split('').join('-'));
  renderMatchPitch();

  var nextBtn = document.getElementById('pmNextBtn');
  if(nextBtn) nextBtn.onclick = function(){ openLineupScreen(); };
  showScreen('preMatchScreen');
}

/* ─── Match engine pre-match pitch: real starting XI from Team Management ─── */
function renderMatchPitch(){
  var host = document.getElementById('mePitchXI');
  if(!host) return;
  var fmn = (typeof FORMATIONS !== 'undefined') ? FORMATIONS[currentFormation] : null;
  if(!fmn){ host.innerHTML = ''; return; }
  var kit = (typeof FB_KITS !== 'undefined') ? FB_KITS[selClub.name] : null;
  var accent = '#3b82f6';
  if(kit && typeof fbHex === 'function') accent = fbHex(kit[0]);
  var panel = document.getElementById('mePitch');
  if(panel && typeof fbPitchArtHTML === 'function'){
    panel.querySelectorAll('.fb-pitch-surface,.fb-pitch-lines').forEach(function(el){ el.remove(); });
    panel.insertAdjacentHTML('afterbegin', fbPitchArtHTML());
  }
  var widths = [46,68,88,96,96];
  var rows = fmn.rows.slice().reverse();
  host.innerHTML = rows.map(function(row, ri){
    var cells = row.map(function(sk){
      var pl = sqLineup[sk];
      var name = pl ? pl.n.split(' ').slice(-1)[0].toUpperCase() : sk;
      var ini = pl ? pl.n.split(/\s+/).filter(Boolean).slice(0,2).map(function(w){ return w[0]; }).join('').toUpperCase() : '--';
      return '<div class="me-tok">'+
        '<div class="me-tok-av" style="--tok:'+accent+'"><span class="me-tok-ini">'+ini+'</span>'+
          (pl?'<span class="me-tok-ovr">'+pl.ovr+'</span>':'')+
        '</div>'+
        '<div class="me-tok-name">'+name+'</div>'+
      '</div>';
    }).join('');
    return '<div class="me-pitch-row" style="width:'+(widths[ri]||96)+'%">'+cells+'</div>';
  }).join('');
}
window.renderMatchPitch = renderMatchPitch;

/* Match engine bottom bar: selection states only. Play Match keeps the existing flow. */
function meMatchAction(btn, action){
  try{ if(typeof playClick === 'function') playClick(); }catch(e){}
  var host = document.getElementById('meActions');
  if(host) host.querySelectorAll('.me-act').forEach(function(b){ b.classList.toggle('is-selected', b === btn); });
  if(action === 'play' && typeof openLineupScreen === 'function') openLineupScreen();
}
window.meMatchAction = meMatchAction;

/* Esc returns from the match engine to the dashboard. */
document.addEventListener('keydown', function(e){
  if(e.key !== 'Escape') return;
  var pm = document.getElementById('preMatchScreen');
  if(pm && pm.classList.contains('active')) showScreen('homeScreen');
});

/* ─── Lineup screen ─── */
function openLineupScreen(){
  playClick();
  
  // Display matches matching actual home/away order of the fixture
  var f = null;
  if(typeof seasonSchedule !== 'undefined' && seasonSchedule){
    f = seasonSchedule.find(function(item) {
      return item.type === 'league' && item.round === matchDay && (item.home === selClub.name || item.away === selClub.name);
    });
  }
  
  var labelText = selClub.name + ' vs ' + matchOpp.name;
  if(f){
    labelText = f.home + ' vs ' + f.away;
  }
  
  document.getElementById('luMatchLabel').textContent = labelText;
  renderLuPitch();
  renderLuSubs();

  document.getElementById('luStartBtn').textContent = 'START MATCH \u25B6';
  document.getElementById('luStartBtn').onclick = function(){
    // Block start if any injured player is in the starting XI
    var injuredInXI = null;
    Object.keys(sqLineup).forEach(function(slot){
      var p = sqLineup[slot];
      if(p && fbFindCondition(p) && fbFindCondition(p).injured){
        if(!injuredInXI) injuredInXI = p;
      }
    });
    if(injuredInXI){
      showToast(injuredInXI.n.split(' ').slice(-1)[0] + ' is injured — remove him from the XI first');
      return;
    }
    simulateFirstHalf();
  };
  showScreen('lineupScreen');
  // Init drag AFTER screen shown so elements exist in DOM
  setTimeout(function(){ initLuDrag(); }, 100);
}

/* ─── Render lineup screen subs — vertical scroll with Subs + Reserves ─── */
function renderLuSubs(){
  var luSubs = document.getElementById('luSubsRow');
  luSubs.innerHTML = '';

  var subs     = sqBench.slice(0, 7);
  var reserves = sqBench.slice(7);

  var subsHeader = document.createElement('div');
  subsHeader.className = 'bench-section-label';
  subsHeader.textContent = 'SUBSTITUTES';
  luSubs.appendChild(subsHeader);

  var subsGrid = document.createElement('div');
  subsGrid.className = 'bench-grid';
  subs.forEach(function(player, i){
    if(!player) return;
    (function(player, idx){
      var bc = fbFindCondition(player);
      var isInjured = bc && bc.injured;
      var isResting = bc && bc.resting;
      var el = document.createElement('div');
      el.className = 'sub-slot';
      el.setAttribute('data-bench', idx);
      el.innerHTML =
        '<div class="sub-rating" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':(isResting?'background:rgba(59,130,246,0.2);border-color:rgba(59,130,246,0.5);':''))+'">'+player.ovr+'</div>'+
        '<div class="sub-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
        '<div class="sub-pos-lbl">'+(isInjured?'INJ':(isResting?'RST':player.pos))+'</div>';
      subsGrid.appendChild(el);
    })(player, i);
  });
  luSubs.appendChild(subsGrid);

  if(reserves.length > 0){
    var resHeader = document.createElement('div');
    resHeader.className = 'bench-section-label';
    resHeader.style.marginTop = '10px';
    resHeader.textContent = 'RESERVES';
    luSubs.appendChild(resHeader);

    var resGrid = document.createElement('div');
    resGrid.className = 'bench-grid';
    reserves.forEach(function(player, i){
      if(!player) return;
      (function(player, idx){
        var bc2 = fbFindCondition(player);
        var isInjured = bc2 && bc2.injured;
        var isResting = bc2 && bc2.resting;
        var el = document.createElement('div');
        el.className = 'sub-slot';
        el.setAttribute('data-bench', idx);
        el.innerHTML =
          '<div class="sub-rating" style="'+(isInjured?'background:rgba(239,68,68,0.2);border-color:rgba(239,68,68,0.5);':(isResting?'background:rgba(59,130,246,0.2);border-color:rgba(59,130,246,0.5);':''))+'">'+player.ovr+'</div>'+
          '<div class="sub-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
          '<div class="sub-pos-lbl">'+(isInjured?'INJ':(isResting?'RST':player.pos))+'</div>';
        resGrid.appendChild(el);
      })(player, 7+i);
    });
    luSubs.appendChild(resGrid);
  }
}

/* ─── Re-render lineup pitch ─── */
function renderLuPitch(){
  var luPitch = document.getElementById('luPitch');
  luPitch.innerHTML = (typeof fbPitchArtHTML === 'function') ? fbPitchArtHTML() : '';
  var fmn = FORMATIONS[currentFormation];
  fmn.rows.forEach(function(row){
    var rowEl = document.createElement('div');
    rowEl.className = 'pitch-row';
    row.forEach(function(sk){
      var pl = sqLineup[sk];
      var slot = document.createElement('div');
      slot.className = 'pitch-slot';
      slot.id = 'lu-slot-'+sk;
      slot.setAttribute('data-slot', sk);
      slot.innerHTML =
        '<div class="ps-rating" id="lu-rating-'+sk+'">'+(pl?pl.ovr:'--')+'</div>'+
        '<div class="ps-name" id="lu-name-'+sk+'">'+(pl?pl.n.split(' ').slice(-1)[0]:sk)+'</div>'+
        '<div class="ps-pos-lbl">'+sk.replace(/[0-9]/g,'')+'</div>';
      rowEl.appendChild(slot);
    });
    luPitch.appendChild(rowEl);
  });
}

/* ─── Drag and drop for LINEUP SCREEN ─── */
var luIsDragging = false;
var luDragSrc = null;
var luDragGhost = null;
var luHoldTimer = null;

function killLuGhost(){
  luIsDragging = false;
  clearTimeout(luHoldTimer);
  var ghosts = document.querySelectorAll('.drag-ghost');
  ghosts.forEach(function(g){ try{ document.body.removeChild(g); }catch(e){} });
  luDragGhost = null;
  if(luDragSrc && luDragSrc.el) luDragSrc.el.classList.remove('dragging');
  luDragSrc = null;
  document.querySelectorAll('#luPitch .drag-over, #luSubsRow .drag-over').forEach(function(e){
    e.classList.remove('drag-over','dragging');
  });
}

function initLuDrag(){
  killLuGhost();

  // Pitch slots
  document.querySelectorAll('#luPitch .pitch-slot').forEach(function(el){
    var sk = el.getAttribute('data-slot');
    el.ontouchstart = function(e){
      var t = e.touches[0];
      var player = sqLineup[sk];
      if(!player) return;
      var sx = t.clientX, sy = t.clientY;
      luHoldTimer = setTimeout(function(){
        luBeginDrag('pitch', sk, player, el, sx, sy);
      }, 500);
    };
  });

  // Bench slots
  document.querySelectorAll('#luSubsRow .sub-slot').forEach(function(el){
    var idx = parseInt(el.getAttribute('data-bench'));
    if(isNaN(idx) || !sqBench[idx]) return;
    var player = sqBench[idx];
    el.ontouchstart = function(e){
      var t = e.touches[0];
      var sx = t.clientX, sy = t.clientY;
      luHoldTimer = setTimeout(function(){
        luBeginDrag('bench', idx, player, el, sx, sy);
      }, 500);
    };
  });

  // Touch move
  var luPitch = document.getElementById('luPitch');
  var luSubs  = document.getElementById('luSubsRow');

  luPitch.ontouchmove = luSubs.ontouchmove = function(e){
    clearTimeout(luHoldTimer);
    if(!luIsDragging) return;
    e.preventDefault();
    var t = e.touches[0];
    if(luDragGhost){ luDragGhost.style.left = t.clientX+'px'; luDragGhost.style.top = t.clientY+'px'; }
    document.querySelectorAll('#luPitch .drag-over, #luSubsRow .drag-over').forEach(function(el){ el.classList.remove('drag-over'); });
    var hit = document.elementFromPoint(t.clientX, t.clientY);
    if(hit){
      // FIX: closest() doesn't support compound selectors on Android
      // Check simple class then verify parent manually
      var ps = hit.closest('.pitch-slot');
      var ss = hit.closest('.sub-slot');
      var luPitchEl = document.getElementById('luPitch');
      var luSubsEl  = document.getElementById('luSubsRow');
      if(ps && luPitchEl && luPitchEl.contains(ps) && ps !== luDragSrc.el) ps.classList.add('drag-over');
      if(ss && luSubsEl  && luSubsEl.contains(ss)  && ss !== luDragSrc.el) ss.classList.add('drag-over');
    }
  };

  luPitch.ontouchend = luSubs.ontouchend = function(e){
    clearTimeout(luHoldTimer);
    if(!luIsDragging){ killLuGhost(); return; }
    var t = e.changedTouches[0];
    var hit = document.elementFromPoint(t.clientX, t.clientY);
    if(hit && luDragSrc){
      var ps = hit.closest('.pitch-slot');
      var ss = hit.closest('.sub-slot');
      var luPitchEl = document.getElementById('luPitch');
      var luSubsEl  = document.getElementById('luSubsRow');
      // Only accept drops inside the correct containers
      if(ps && !luPitchEl.contains(ps)) ps = null;
      if(ss && !luSubsEl.contains(ss))  ss = null;
      if(ps && ps !== luDragSrc.el){
        var tk = ps.getAttribute('data-slot');
        if(tk) luDoSwap(luDragSrc.type, luDragSrc.key, 'pitch', tk);
      } else if(ss && ss !== luDragSrc.el){
        var ti = parseInt(ss.getAttribute('data-bench'));
        if(!isNaN(ti)) luDoSwap(luDragSrc.type, luDragSrc.key, 'bench', ti);
      }
    }
    killLuGhost();
  };

  luPitch.ontouchcancel = luSubs.ontouchcancel = function(){ clearTimeout(luHoldTimer); killLuGhost(); };
}

function luBeginDrag(type, key, player, el, x, y){
  killLuGhost();
  luIsDragging = true;
  luDragSrc = {type:type, key:key, player:player, el:el};
  el.classList.add('dragging');
  luDragGhost = document.createElement('div');
  luDragGhost.className = 'drag-ghost';
  luDragGhost.innerHTML = '<div class="dg-circle">'+player.ovr+'</div><div class="dg-name">'+player.n.split(' ').slice(-1)[0]+'</div>';
  luDragGhost.style.left = x+'px';
  luDragGhost.style.top  = y+'px';
  document.body.appendChild(luDragGhost);
  if(navigator.vibrate) navigator.vibrate(40);
}

function luDoSwap(st, sk, tt, tk){
  var sp = (st==='pitch') ? sqLineup[sk] : sqBench[sk];
  var tp = (tt==='pitch') ? sqLineup[tk] : sqBench[tk];
  
  // Prevent selecting resting or injured players into lineup
  if(tt==='pitch' && sp){
    var c = fbFindCondition(sp);
    if(c){
      if(c.injured){
        showToast('Cannot select an injured player!'); return;
      }
      if(c.resting){
        showToast('Cannot select a resting player! Resume training first.'); return;
      }
    }
  }
  
  if(st==='pitch' && tt==='pitch')      { sqLineup[sk]=tp; sqLineup[tk]=sp; }
  else if(st==='pitch' && tt==='bench') { sqLineup[sk]=tp||null; sqBench[tk]=sp; }
  else if(st==='bench' && tt==='pitch') { sqBench[sk]=tp||null; sqLineup[tk]=sp; }
  else                                  { sqBench[sk]=tp; sqBench[tk]=sp; }
  if(navigator.vibrate) navigator.vibrate([20,10,20]);
  renderLuPitch();
  renderLuSubs();
  initLuDrag();
}

/* ─── First half ─── */
function simulateFirstHalf(){
  playClick();

  // Capture starting lineup keys before match events are simulated (duplicate-safe)
  startingLineupNames = Object.keys(sqLineup).map(function(sk){
    return sqLineup[sk] ? fbPlayerKey(sqLineup[sk]) : null;
  }).filter(Boolean);

  // Build events AFTER lineup confirmed — sqLineup is fully set
  matchEvents = buildEvents(selClub, matchOpp);
  firstHalfEvents  = matchEvents.filter(function(e){ return e.m <= 45; });
  secondHalfEvents = matchEvents.filter(function(e){ return e.m > 45; });

  htHomeGoals = 0; htAwayGoals = 0;
  firstHalfEvents.forEach(function(e){
    if(e.t==='goal'){ if(e.h) htHomeGoals++; else htAwayGoals++; }
  });

  document.getElementById('htScore').textContent = htHomeGoals + ' - ' + htAwayGoals;
  document.getElementById('htHomeName').textContent = selClub.name;
  document.getElementById('htAwayName').textContent = matchOpp.name;
  document.getElementById('htMatchLabel').textContent = selClub.name + ' vs ' + matchOpp.name;

  document.getElementById('htLineupBtn').onclick = function(){ openLineupScreenHT(); };
  document.getElementById('htProceedBtn').onclick = function(){ simulateSecondHalf(); };
  showScreen('halftimeScreen');
}

function openLineupScreenHT(){
  playClick();
  openLineupScreen();
  document.getElementById('luStartBtn').textContent = 'PROCEED TO 2ND HALF \u25B6';
  document.getElementById('luStartBtn').onclick = function(){ simulateSecondHalf(); };
}

/* ─── Second half ─── */
function simulateSecondHalf(){
  playClick();
  ftHomeGoals = htHomeGoals; ftAwayGoals = htAwayGoals;
  secondHalfEvents.forEach(function(e){
    if(e.t==='goal'){ if(e.h) ftHomeGoals++; else ftAwayGoals++; }
  });
  showFulltime();
}

/* ─── Fulltime ─── */
function showFulltime(){
  document.getElementById('ftHomeName').textContent  = selClub.name;
  document.getElementById('ftAwayName').textContent  = matchOpp.name;
  document.getElementById('ftHomeScore').textContent = ftHomeGoals;
  document.getElementById('ftAwayScore').textContent = ftAwayGoals;

  var res = ftHomeGoals > ftAwayGoals ? 'VICTORY!' : ftHomeGoals === ftAwayGoals ? 'DRAW' : 'DEFEAT';
  var col = ftHomeGoals > ftAwayGoals ? '#10b981' : ftHomeGoals === ftAwayGoals ? '#f59e0b' : '#ef4444';
  var el = document.getElementById('ftResult');
  el.textContent = res; el.style.color = col;
  document.getElementById('ftHomeScore').style.color = col;

  var tl = document.getElementById('ftTimeline');
  tl.innerHTML = '';
  matchEvents.forEach(function(e){
    if(e.t === 'sub') return;
    var row = document.createElement('div');
    row.className = 'ft-timeline-row';

    var leftDiv   = document.createElement('div'); leftDiv.className  = 'ft-left-ev';
    var rightDiv  = document.createElement('div'); rightDiv.className = 'ft-right-ev';
    var centreDiv = document.createElement('div'); centreDiv.className = 'ft-centre-dot';

    var iconClass = e.t==='goal'?'ft-icon-goal':e.t==='yellow'?'ft-icon-yellow':e.t==='red'?'ft-icon-red':e.t==='injury'?'ft-icon-red':'ft-icon-sub';
    var iconChar  = e.t==='goal'?'G':e.t==='yellow'?'Y':e.t==='red'?'R':e.t==='injury'?'INJ':'SUB';

    var iconWrap = document.createElement('div');
    iconWrap.className = 'ft-ev-icon-wrap '+iconClass;
    iconWrap.textContent = iconChar;

    var nameEl = document.createElement('div'); nameEl.className = 'ft-ev-name'; nameEl.textContent = e.p;
    var minEl  = document.createElement('div'); minEl.className  = 'ft-ev-min';  minEl.textContent  = e.m+"'";

    // Injury extra label
    if(e.t === 'injury'){
      var injLbl = document.createElement('div');
      injLbl.style.cssText = 'font-size:9px;color:#ef4444;margin-top:1px;';
      injLbl.textContent = e.injuryType + ' · ' + e.injuryDays + ' days';
      nameEl.appendChild(injLbl);

      // Apply injury to the exact player (stable key), not a same-name teammate
      if(e.fullName || e.pKey){
        var injKey = e.pKey || (typeof fbCondKey === 'function' ? fbCondKey(e.fullName) : e.fullName);
        if(!trPlayerCondition[injKey]){
          trPlayerCondition[injKey] = {fitness:60, morale:'Unhappy', moraleColor:'#f59e0b', injured:false, injuryType:null, injuryDaysLeft:0};
        }
        trPlayerCondition[injKey].injured       = true;
        trPlayerCondition[injKey].injuryType    = e.injuryType;
        trPlayerCondition[injKey].injuryDaysLeft = e.injuryDays;
        trPlayerCondition[injKey].fitness       = Math.max(0, (trPlayerCondition[injKey].fitness||85) - 40);
      }
    }

    // Add assist to goal events
    if(e.t === 'goal' && e.a){
      var assistEl = document.createElement('div');
      assistEl.style.cssText = 'font-size:9px;color:rgba(130,150,185,0.5);';
      assistEl.textContent = 'Assist: ' + e.a;
      if(e.h){
        leftDiv.appendChild(nameEl);
        leftDiv.appendChild(assistEl);
        leftDiv.appendChild(minEl);
        leftDiv.appendChild(iconWrap);
      } else {
        rightDiv.appendChild(iconWrap);
        rightDiv.appendChild(minEl);
        rightDiv.appendChild(nameEl);
        rightDiv.appendChild(assistEl);
      }
    } else {
      if(e.h){
        leftDiv.appendChild(nameEl);
        leftDiv.appendChild(minEl);
        leftDiv.appendChild(iconWrap);
      } else {
        rightDiv.appendChild(iconWrap);
        rightDiv.appendChild(minEl);
        rightDiv.appendChild(nameEl);
      }
    }

    row.appendChild(leftDiv);
    row.appendChild(centreDiv);
    row.appendChild(rightDiv);
    tl.appendChild(row);
  });

  if(matchEvents.filter(function(e){return e.t!=='sub';}).length===0){
    var ph = document.createElement('div');
    ph.style.cssText='text-align:center;color:rgba(130,150,185,0.3);font-size:11px;padding:24px;';
    ph.textContent = '0 - 0 No events this match';
    tl.appendChild(ph);
  }

  updateTableAfterMatch(ftHomeGoals, ftAwayGoals);
  if(typeof updateManagerStats==='function') updateManagerStats(ftHomeGoals, ftAwayGoals);

  var r = ftHomeGoals>ftAwayGoals?'W':ftHomeGoals===ftAwayGoals?'D':'L';
  trPoints += r==='W'?20:r==='D'?10:5;

  /* ═══ PLAYER RATINGS + MOTM ═══ */
  var ratings = calcPlayerRatings(r);
  showRatingsAndMOTM(ratings);

  /* ═══ PLAYER GROWTH & DECLINE + AI TRANSFERS ═══ */
  if(typeof applyPlayerGrowthAfterMatch==='function') applyPlayerGrowthAfterMatch(ratings);
  if(typeof simulateAITransferInterest==='function')  simulateAITransferInterest();
  if(typeof simulateAISignings==='function')          simulateAISignings();
  if(typeof applyFatigueAndRecovery==='function')     applyFatigueAndRecovery(r);

  /* ── Youth Academy weekly tick: development, scouting, tournament ── */
  if(typeof academyWeeklyTick==='function')            academyWeeklyTick();

  /* ── Office weekly tick: wages, match income, objectives, budget snapshot ── */
  if(typeof officeWeeklyTick==='function')             officeWeeklyTick();


  /* ── AI Media: generate post-match coverage ── */
  if(typeof generateMatchPost === 'function'){
    var _scorers = [];
    matchEvents.forEach(function(e){ if(e.t==='goal' && e.h) _scorers.push(e.p); });
    generateMatchPost(ftHomeGoals, ftAwayGoals, _scorers);
  }
  matchDay++;
  if(typeof processTransferInquiries === 'function') processTransferInquiries();
  updateNextMatchDisplay();

  document.getElementById('ftNextBtn').onclick = function(){ openMatch(); };
  switchFtTab('timeline');
  showScreen('fulltimeScreen');
}

/* ─── Calculate ratings for every lineup player ─── */
/* ══════════════════════════════════════════════════════
   PLAYER PERFORMANCE RATING
   1-10 rating derived from stat-weighted contribution
   RELATIVE TO POSITION — a CB is judged on defending
   contributions, a striker on goal threat, etc.
   Formula: base (position floor) + team result swing
            + stat-quality floor + fitness modifier
            + goal/assist bonuses + small variance
   This mirrors how real match ratings work: a CB who
   keeps a clean sheet rates well even with 0 goals,
   while a striker is judged mostly on goal threat.
════════════════════════════════════════════════════════ */
function calcPlayerRatings(result){
  var ratings = [];
  var slotKeys = Object.keys(sqLineup);

  var goalMap = {}, assistMap = {};
  matchEvents.forEach(function(e){
    if(e.t === 'goal' && e.h){
      var pk = e.pKey || (typeof fbCondKey === 'function' ? fbCondKey(e.p) : 'name:'+e.p);
      goalMap[pk] = (goalMap[pk] || 0) + 1;
      if(e.a){
        var ak = e.aKey || (typeof fbCondKey === 'function' ? fbCondKey(e.a) : 'name:'+e.a);
        assistMap[ak] = (assistMap[ak] || 0) + 1;
      }
    }
  });

  slotKeys.forEach(function(sk){
    var pl = sqLineup[sk];
    if(!pl) return;
    var shortName = pl.n.split(' ').slice(-1)[0];
    var plKey = fbPlayerKey(pl);
    var stats = getPlayerStats(pl);
    var cond  = fbFindCondition(pl);
    var fitness = cond ? cond.fitness : 85;
    var def_ = stats.def!==undefined ? stats.def : (pl['def_']!==undefined?pl['def_']:60);

    /* ── Position-relative base rating ──
       Weight reasoning: each position is judged on the
       attribute(s) that actually matter for that role,
       not a generic average. Clean sheets matter most
       for GK/CB; chance creation for mids; goal threat
       for attackers. */
    var base;
    if(pl.pos === 'GK'){
      base = ftAwayGoals === 0 ? 7.6 : ftAwayGoals === 1 ? 6.6 : ftAwayGoals === 2 ? 5.9 : 5.3;
      base += (stats.def_||def_||60)/300; // shot-stopping proxy
    } else if(pl.pos === 'CB'){
      base = ftAwayGoals === 0 ? 7.3 : ftAwayGoals <= 1 ? 6.7 : ftAwayGoals <= 2 ? 6.1 : 5.5;
      base += (def_-60)*0.012 + ((stats.phy||70)-60)*0.006;
    } else if(pl.pos==='LB'||pl.pos==='RB'||pl.pos==='LWB'||pl.pos==='RWB'){
      base = 6.3 + (def_-60)*0.008 + ((stats.pac||70)-60)*0.010 + ((stats.pas||70)-60)*0.006;
    } else if(pl.pos === 'CDM'){
      base = 6.2 + (def_-60)*0.014 + ((stats.pas||70)-60)*0.006;
    } else if(pl.pos === 'CM'){
      base = 6.3 + ((stats.pas||70)-60)*0.014 + ((stats.dri||70)-60)*0.007;
    } else if(pl.pos === 'CAM'){
      base = 6.3 + ((stats.dri||70)-60)*0.013 + ((stats.pas||70)-60)*0.009;
    } else if(pl.pos==='LW'||pl.pos==='RW'){
      base = 6.2 + ((stats.dri||70)-60)*0.011 + ((stats.pac||70)-60)*0.009;
    } else {
      // ST, CF — judged primarily on shooting threat
      base = 6.1 + ((stats.sho||70)-60)*0.015 + ((stats.dri||70)-60)*0.007;
    }

    /* Team result swing — bigger margins move the needle more */
    var goalDiff = ftHomeGoals - ftAwayGoals;
    var resultBonus = result==='W' ? (0.3 + Math.min(Math.abs(goalDiff)*0.08, 0.4))
                    : result==='D' ? 0
                    : -(0.3 + Math.min(Math.abs(goalDiff)*0.08, 0.4));
    base += resultBonus;

    /* High-OVR players have a higher rating floor — consistency */
    base += ((stats.ovr||70) - 70) * 0.018;

    /* Fitness modifier — tired players make more errors */
    if(fitness < 60)      base -= 0.8;
    else if(fitness < 75) base -= 0.35;
    else if(fitness >= 92) base += 0.15;

    /* Goal/assist bonuses — resolved by stable key, exact-name fallback only */
    var goals   = goalMap[plKey]   !== undefined ? goalMap[plKey]   : (goalMap['name:'+shortName]   || 0);
    var assists = assistMap[plKey] !== undefined ? assistMap[plKey] : (assistMap['name:'+shortName] || 0);
    base += goals * 1.3;
    base += assists * 0.8;

    /* Small organic variance ±0.25 — real ratings aren't perfectly predictable */
    base += (Math.random() * 0.5) - 0.25;

    var rating = Math.round(Math.max(4.0, Math.min(10.0, base)) * 10) / 10;

    ratings.push({
      playerKey: plKey,
      name: shortName,
      fullName: pl.n,
      pos: pl.pos,
      rating: rating,
      goals: goals,
      assists: assists
    });
  });

  ratings.sort(function(a,b){ return b.rating - a.rating; });
  return ratings;
}

/* ─── Render ratings and MOTM on fulltime screen (Removed) ─── */
function showRatingsAndMOTM(ratings){
  // Removed as requested
}

/* ═══════════════════════════════════════
   BUILD EVENTS
   Everything weighted — nothing random
═══════════════════════════════════════ */
function buildEvents(home, away){

  /* ── Home team players from actual lineup ── */
  var homePlayers = [];
  var slotKeys = Object.keys(sqLineup);
  for(var i=0;i<slotKeys.length;i++){
    if(sqLineup[slotKeys[i]]) homePlayers.push(sqLineup[slotKeys[i]]);
  }
  if(homePlayers.length === 0) homePlayers = getClubPlayers_engine(home.name);

  /* ── Away team players from PLAYERS data ── */
  var awayPlayers = getClubPlayers_engine(away.name);

  /* ── Fallback names if no player data ── */
  var homeNamesFallback = homePlayers.length > 0
    ? homePlayers.map(function(p){ return p.n.split(' ').slice(-1)[0]; })
    : ['Silva','Kane','Salah','Bruno','Rashford'];
  var awayNamesFallback = awayPlayers.length > 0
    ? awayPlayers.map(function(p){ return p.n.split(' ').slice(-1)[0]; })
    : ['Costa','Ramos','Torres','Mbappe','Vinicius'];

  /* ══════════════════════════════════════════════════════
     CORE MATCH ALGORITHM — attack vs defense xG model
     1. Split each team into attack rating and defense rating
        (separate weighted formulas, see calcAttackRating /
        calcDefenseRating above)
     2. Apply tactical mentality multipliers (defensive/
        balanced/attacking) — attacking boosts your attack
        but weakens your defense, and vice versa
     3. Convert attack-vs-opponent-defense gap into xG using
        a dampened curve, with home advantage applied to xG
     4. Sample actual goals from a true Poisson distribution
        — weighted random, not uniform RNG, so a 2.1 xG team
        usually scores 1-3 but the occasional 0 or 5 keeps
        results feeling organic instead of formulaic
  ══════════════════════════════════════════════════════ */
  var homeMentality = (typeof currentMentality !== 'undefined') ? currentMentality : 'balanced';
  var awayMentality  = 'balanced';
  if(away.rating - home.rating > 8){
    awayMentality = 'attacking';
  } else if(home.rating - away.rating > 8){
    awayMentality = 'defensive';
  }

  var homeMult = getMentalityMultipliers ? getMentalityMultipliers(homeMentality) : {atk:1,def:1};
  var awayMult = getMentalityMultipliers ? getMentalityMultipliers(awayMentality) : {atk:1,def:1};

  var homeChem = calcTeamChemistry(sqLineup);
  var homeChemMult = 0.8 + (homeChem / 100) * 0.25;
  var awayChemMult = 0.98;

  var homeAttack  = calcAttackRating(homePlayers, homeMult.atk) * homeChemMult;
  var homeDefense = calcDefenseRating(homePlayers, homeMult.def) * homeChemMult;
  var awayAttack  = calcAttackRating(awayPlayers, awayMult.atk) * awayChemMult;
  var awayDefense = calcDefenseRating(awayPlayers, awayMult.def) * awayChemMult;

  var homeXg = calcExpectedGoals(homeAttack, awayDefense) * 1.04; // home advantage ~+4%
  var awayXg = calcExpectedGoals(awayAttack, homeDefense);

  var hG = samplePoissonGoals(homeXg);
  var aG = samplePoissonGoals(awayXg);
  hG = Math.max(0, Math.min(hG, 7));
  aG = Math.max(0, Math.min(aG, 7));

  // Kept for compatibility with any other code referencing strength
  var homeStrength = calcTeamStrength(homePlayers, home.rating);
  var awayStrength = calcTeamStrength(awayPlayers, away.rating);

  var ev = [];

  /* ── Generate goal events with weighted scorers and assisters ── */
  function pushGoal(pool, ownName, isHome){
    var scorerObj = pool.length > 0 ? pickWeightedPlayerObj(pool, 'scorer') : null;
    var scorer = scorerObj ? fbSurname(scorerObj) : ownName[Math.floor(Math.random()*ownName.length)];
    var assisterObj = pool.length > 0 ? pickWeightedPlayerObj(pool, 'assister') : null;
    // Don't credit the same exact player as scorer and assister
    if(assisterObj && scorerObj && fbPlayerKey(assisterObj) === fbPlayerKey(scorerObj) && pool.length > 1){
      assisterObj = pickWeightedPlayerObj(pool, 'assister');
    }
    // Occasionally no assist (solo goal)
    if(Math.random() < 0.2) assisterObj = null;
    var goal = {m:5+Math.floor(Math.random()*84), t:'goal', h:isHome, p:scorer, a:assisterObj ? fbSurname(assisterObj) : null};
    if(scorerObj)   goal.pKey = fbPlayerKey(scorerObj);
    if(assisterObj) goal.aKey = fbPlayerKey(assisterObj);
    ev.push(goal);
  }

  for(var g=0;g<hG;g++){ pushGoal(homePlayers, homeNamesFallback, true); }
  for(var ag=0;ag<aG;ag++){ pushGoal(awayPlayers, awayNamesFallback, false); }

  /* ── Yellow cards — weighted by physical stat (high PHY = more tackles = more cards) ── */
  var numYellows = Math.floor(Math.random() * 4); // 0-3 yellows
  for(var y=0;y<numYellows;y++){
    var isHome = Math.random() > 0.5;
    var pool   = isHome ? homePlayers : awayPlayers;
    var names  = isHome ? homeNamesFallback : awayNamesFallback;
    var cardedObj = pool.length > 0 ? pickWeightedPlayerObj(pool, 'card') : null;
    var carded = cardedObj ? fbSurname(cardedObj) : names[Math.floor(Math.random()*names.length)];
    var yellowEv = {m:10+Math.floor(Math.random()*75), t:'yellow', h:isHome, p:carded};
    if(cardedObj) yellowEv.pKey = fbPlayerKey(cardedObj);
    ev.push(yellowEv);
  }

  /* ── Red card — rare (7% chance) ── */
  if(Math.random() < 0.07){
    var isHome = Math.random() > 0.5;
    var pool   = isHome ? homePlayers : awayPlayers;
    var names  = isHome ? homeNamesFallback : awayNamesFallback;
    var cardedObj = pool.length > 0 ? pickWeightedPlayerObj(pool, 'card') : null;
    var carded = cardedObj ? fbSurname(cardedObj) : names[Math.floor(Math.random()*names.length)];
    var redEv = {m:20+Math.floor(Math.random()*60), t:'red', h:isHome, p:carded};
    if(cardedObj) redEv.pKey = fbPlayerKey(cardedObj);
    ev.push(redEv);
  }

  /* ── Substitutions ── */
  var numSubs = 2 + Math.floor(Math.random() * 3);
  for(var s=0;s<numSubs;s++){
    var isHome = Math.random() > 0.5;
    var names  = isHome ? homeNamesFallback : awayNamesFallback;
    ev.push({m:55+Math.floor(Math.random()*30), t:'sub', h:isHome,
      p:names[Math.floor(Math.random()*names.length)]});
  }

  /* ══════════════════════════════════════════════════════
     INJURY PROBABILITY MODEL
     Per-player risk, NOT a flat coin flip. Each player's
     individual injury chance is computed from:
     - Fitness (primary driver): tired players break down
     - Physical stat (inverse): higher PHY = more durable
     - Age: 30+ players carry 50% more risk, U22s 40% less
     - Position: ST/winger get muscle strains, CB/GK get
       contact injuries (different injury pools)
     Only 1 injury max per match — matches real frequency
     (top-flight teams average roughly 1 injury every 2-3
     games across a 20+ man squad).
  ══════════════════════════════════════════════════════ */
  var injuryTypesMuscle = [
    {type:'Muscle Strain',  days:7},  {type:'Thigh Strain', days:12},
    {type:'Calf Injury',    days:8},  {type:'Groin Pull',   days:9},
    {type:'Hamstring',      days:14}
  ];
  var injuryTypesContact = [
    {type:'Ankle Sprain',   days:10}, {type:'Knee Bruise',  days:5},
    {type:'Fractured Rib',  days:21}, {type:'Broken Ankle', days:56},
    {type:'Concussion',     days:7}
  ];
  var injuryTypesSerious = [
    {type:'Knee Ligament',  days:56}, {type:'Stress Fracture', days:42},
    {type:'Torn Hamstring', days:35}
  ];

  /*
     Position risk tiers (realistic real-world ordering):
     GK       — near zero (0.5x)  — rarely in physical duels
     CB/LB/RB — low      (0.8x)   — contact but controlled
     CDM/CM   — medium   (1.0x)   — baseline
     CAM/LM/RM— medium-high(1.15x)— lots of sprinting + duels
     LW/RW    — high     (1.3x)   — explosive sprints, wide runs
     ST/CF    — high     (1.25x)  — aerial duels + contact
     LWB/RWB  — medium   (0.95x)  — hybrid, mostly defensive
  */
  var _posRisk = {
    GK:0.5, CB:0.8, LB:0.8, RB:0.8, LWB:0.95, RWB:0.95,
    CDM:1.0, CM:1.0, CAM:1.15, LM:1.15, RM:1.15,
    LW:1.3, RW:1.3, ST:1.25, CF:1.25
  };

  /*
     Base per-squad-per-match injury probability target:
     Real top-flight: ~1 injury every 5-8 matches per squad.
     We roll independently per player then cap the result to 1
     injury max per match.
     Base rates are set so at healthy fitness (~85) a single
     player's individual chance is roughly 1.5-2.5%, meaning
     across 11 players you get ~1 injury every 5-7 matches
     on average — much closer to real life.
  */
  var injCandidates = [];
  for(var ip=0; ip<homePlayers.length; ip++){
    var hpp = homePlayers[ip];
    var hStats = getPlayerStats(hpp);
    var hFit = getPlayerFitness(hpp);
    var hAge = hpp.age || 26;
    var hPhy = hStats.phy || 70;

    // Continuous exponential risk from fatigue (100 - fitness)
    var fatigue = Math.max(0, 100 - hFit);
    var risk = 0.005 + 0.000035 * Math.pow(fatigue, 2);

    // Physical stat — durability (inverse). PHY 90 → -22%, PHY 50 → +22%
    risk *= (1.30 - hPhy / 145);

    // Age modifier
    if(hAge >= 33)       risk *= 1.40;
    else if(hAge >= 30)  risk *= 1.15;
    else if(hAge <= 21)  risk *= 0.70;

    // Position risk tier
    risk *= (_posRisk[hpp.pos] !== undefined ? _posRisk[hpp.pos] : 1.0);

    // Already injured players cannot be injured again
    var injCond = fbFindCondition(hpp);
    var alreadyInj = injCond && injCond.injured;
    if(!alreadyInj && Math.random() < risk){
      injCandidates.push({player:hpp, age:hAge, pos:hpp.pos, risk:risk});
    }
  }

  // Cap to 1 injury per match — pick the highest-risk candidate that rolled
  if(injCandidates.length > 1){
    injCandidates.sort(function(a,b){ return b.risk - a.risk; });
    injCandidates = [injCandidates[0]];
  }

  if(injCandidates.length > 0){
    var inj_victim = injCandidates[0].player;
    var inj_age    = injCandidates[0].age;
    var inj_pos    = injCandidates[0].pos;
    var inj_pool;
    var sevRoll = Math.random();
    if(sevRoll < 0.05){
      inj_pool = injuryTypesSerious; // 5% chance of a serious long-term injury
    } else if(inj_pos==='CB'||inj_pos==='CDM'||inj_pos==='GK'){
      inj_pool = injuryTypesContact;
    } else {
      inj_pool = injuryTypesMuscle;
    }
    var inj_pick = inj_pool[Math.floor(Math.random()*inj_pool.length)];
    // Age 32+ takes 30% longer to recover
    var inj_days = inj_age >= 32 ? Math.round(inj_pick.days * 1.3) : inj_pick.days;
    ev.push({
      m: 5 + Math.floor(Math.random() * 85),
      t: 'injury',
      h: true,
      p: inj_victim.n.split(' ').slice(-1)[0],
      fullName: inj_victim.n,
      pKey: fbPlayerKey(inj_victim),
      injuryType: inj_pick.type,
      injuryDays: inj_days
    });
  }

  ev.sort(function(a,b){ return a.m - b.m; });
  return ev;
}

function exitMatch(){
  if(matchInterval){ clearInterval(matchInterval); matchInterval=null; }
  matchRunning = false;
  showScreen('homeScreen');
}

/* ─── Fulltime tab switcher ─── */
function switchFtTab(tab){
  var tlPane = document.getElementById('ftTabTimeline');
  if(tlPane) tlPane.style.display = 'block';
}

function applyFatigueAndRecovery(r){
  if(typeof trPlayerCondition === 'undefined') return;
  r = r || 'D';
  
  var processedPlayers = {};
  
  // Update starting lineup players
  var slotKeys = Object.keys(sqLineup);
  slotKeys.forEach(function(sk){
    var pl = sqLineup[sk];
    if(!pl) return;
    var pk = fbPlayerKey(pl);
    if(processedPlayers[pk]) return;
    processedPlayers[pk] = true;
    updateSinglePlayerFatigue(pl, true);
  });
  
  // Update bench and reserve players
  sqBench.forEach(function(pl){
    if(!pl) return;
    var pk = fbPlayerKey(pl);
    if(processedPlayers[pk]) return;
    processedPlayers[pk] = true;
    updateSinglePlayerFatigue(pl, false);
  });

  // Reset starting lineup tracking for next match
  startingLineupNames = [];
  
  function updateSinglePlayerFatigue(pl, currentlyInLineup){
    var plKey = fbPlayerKey(pl);
    if(typeof fbCondKey === 'function' && !trPlayerCondition[plKey] && pl.n && trPlayerCondition[pl.n]){
      trPlayerCondition[plKey] = trPlayerCondition[pl.n];
    }
    if(!trPlayerCondition[plKey]){
      trPlayerCondition[plKey] = {fitness: 85, morale: 'Happy', moraleColor: '#10b981', injured: false, injuryType: null, injuryDaysLeft: 0};
    }
    var cond = trPlayerCondition[plKey];
    
    // Match sharpness lives beside fitness — the Development Plan raises it,
    // matches raise it further for those who play and let it rust for those who don't.
    if(cond.sharpness === undefined) cond.sharpness = 50;
    
    // Decrement injury days if injured
    if(cond.injured) {
      if(cond.injuryDaysLeft > 1){
        cond.injuryDaysLeft--;
      } else {
        cond.injured = false;
        cond.injuryType = null;
        cond.injuryDaysLeft = 0;
        cond.fitness = 70;
      }
      return;
    }
    
    var phy = pl.phy || 70;
    
    // Calculate minutes played:
    // Was in starting lineup?
    var started = (typeof startingLineupNames !== 'undefined') && startingLineupNames.indexOf(plKey) !== -1;
    // Ended in lineup?
    var finished = currentlyInLineup;
    
    var minutesPlayed = 0;
    if(started && finished) minutesPlayed = 90;
    else if(started && !finished) minutesPlayed = 45;
    else if(!started && finished) minutesPlayed = 45;
    
    // Fatigue gained (continuous scale based on physical stat and minutes played)
    var fatigueGained = minutesPlayed * (1.5 - phy / 100) * 0.22;
    
    // Recovery rate (resting recovers faster, bench recovers moderately, playing 90m recovers very little)
    var recovery = 0;
    if(cond.resting){
      recovery = 20 + Math.round(phy * 0.1);
    } else if(minutesPlayed === 0){
      recovery = 10 + Math.round(phy * 0.05);
    } else if(minutesPlayed === 45){
      recovery = 5;
    } else {
      recovery = 2;
    }
    
    var netChange = -fatigueGained + recovery;
    cond.fitness = Math.max(10, Math.min(100, Math.round(cond.fitness + netChange)));

    // Sharpness change from actual minutes played
    if(minutesPlayed === 90)      cond.sharpness = Math.min(100, cond.sharpness + 8);
    else if(minutesPlayed === 45) cond.sharpness = Math.min(100, cond.sharpness + 4);
    else                          cond.sharpness = Math.max(0,  cond.sharpness - 4);

    // Settle-in Familiarity Increment
    if(minutesPlayed > 0){
      if(cond.familiarity === undefined) cond.familiarity = 100;
      if(cond.familiarity < 100){
        cond.familiarity = Math.min(100, cond.familiarity + 16);
      }
    }

    // Playtime expectations & results Morale System
    if (cond.moraleScore === undefined) {
      if (cond.morale === 'Very Happy' || cond.morale === 'Ecstatic') cond.moraleScore = 90;
      else if (cond.morale === 'Happy' || cond.morale === 'Good') cond.moraleScore = 75;
      else if (cond.morale === 'Unhappy' || cond.morale === 'Frustrated') cond.moraleScore = 40;
      else cond.moraleScore = 70;
    }
    
    var resultChange = 0;
    if (r === 'W') resultChange = 5;
    else if (r === 'D') resultChange = (minutesPlayed > 0) ? 1 : 0;
    else if (r === 'L') resultChange = -4;
    
    var expectationChange = 0;
    var ovr = pl.ovr || 70;
    if (ovr >= 85) {
      if (minutesPlayed === 90) expectationChange = 3;
      else if (minutesPlayed === 45) expectationChange = -2;
      else expectationChange = -8;
    } else if (ovr >= 75) {
      if (minutesPlayed === 90) expectationChange = 2;
      else if (minutesPlayed === 45) expectationChange = 1;
      else expectationChange = -4;
    } else {
      if (minutesPlayed > 0) expectationChange = 4;
      else expectationChange = 1;
    }
    
    var subChange = 0;
    if (started && !finished) {
      subChange = -5;
    }
    
    var totalMoraleChange = resultChange + expectationChange + subChange;
    cond.moraleScore = Math.max(0, Math.min(100, cond.moraleScore + totalMoraleChange));
    
    // Map moraleScore back to text descriptive string and color
    if (cond.moraleScore >= 90) {
      cond.morale = 'Ecstatic'; cond.moraleColor = '#10b981';
    } else if (cond.moraleScore >= 75) {
      cond.morale = 'Happy'; cond.moraleColor = '#34d399';
    } else if (cond.moraleScore >= 50) {
      cond.morale = 'Content'; cond.moraleColor = '#60a5fa';
    } else if (cond.moraleScore >= 30) {
      cond.morale = 'Frustrated'; cond.moraleColor = '#f59e0b';
    } else {
      cond.morale = 'Angry'; cond.moraleColor = '#ef4444';
    }
  }
}
