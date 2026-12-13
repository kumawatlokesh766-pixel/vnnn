/* ═══════════════════════════════════════
   table.js — League Table
   Footblend Manager
═══════════════════════════════════════ */

var leagueTable        = {};
var leagueTableInitDone = false;
var leaguePlayerStats   = {};

/* Stable key for league stat records; display names stay separate. */
function tblStatKey(p){
  if(typeof fbPlayerKey === 'function') return fbPlayerKey(p);
  return p && p.n ? p.n : String(p || '');
}
function tblEnsureStat(obj, team, pos){
  if(!obj){ return null; }
  var key = tblStatKey(obj);
  var name = obj.n || '';
  if(!leaguePlayerStats[key]){
    leaguePlayerStats[key] = {goals:0, assists:0, tm:team, pos:pos, name:name};
  }
  if(name && !leaguePlayerStats[key].name) leaguePlayerStats[key].name = name;
  return leaguePlayerStats[key];
}

/* ─── Init table with all clubs at 0 ─── */
function initLeagueTable(){
  leagueTable = {};
  leagueTableInitDone = true;
  leaguePlayerStats = {};
  if(!selLeague) return;
  var clubs = LEAGUES[selLeague].clubs;
  clubs.forEach(function(c){
    leagueTable[c.name] = {p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  });
  if(typeof initPlayerSeasonStats === 'function') initPlayerSeasonStats();
}

function getClubPlayers_table(clubName){
  var list = [];
  if(typeof PLAYERS !== 'undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      if(PLAYERS[i].tm === clubName) list.push(PLAYERS[i]);
    }
  }
  return list;
}

function pickAIScorerOrAssister(players, type){
  if(!players || players.length === 0) return null;
  var weights = [];
  var total = 0;
  for(var i=0; i<players.length; i++){
    var p = players[i];
    var weight = p.ovr || 70;
    if(type === 'scorer'){
      if(p.pos === 'ST' || p.pos === 'CF') weight *= 2.2;
      else if(p.pos === 'LW' || p.pos === 'RW') weight *= 1.7;
      else if(p.pos === 'CAM') weight *= 1.3;
      else if(p.pos === 'CM') weight *= 0.8;
      else if(p.pos === 'CB' || p.pos === 'LB' || p.pos === 'RB') weight *= 0.3;
      else if(p.pos === 'GK') weight *= 0.01;
    } else {
      if(p.pos === 'CAM') weight *= 2.2;
      else if(p.pos === 'CM') weight *= 1.8;
      else if(p.pos === 'LW' || p.pos === 'RW') weight *= 1.5;
      else if(p.pos === 'LB' || p.pos === 'RB' || p.pos === 'LWB' || p.pos === 'RWB') weight *= 1.2;
      else if(p.pos === 'ST') weight *= 0.8;
      else if(p.pos === 'CDM') weight *= 0.7;
      else if(p.pos === 'CB') weight *= 0.2;
      else if(p.pos === 'GK') weight *= 0.02;
    }
    weights.push(Math.max(weight, 1));
    total += weight;
  }
  var rand = Math.random() * total;
  var cumulative = 0;
  for(var j=0; j<weights.length; j++){
    cumulative += weights[j];
    if(rand <= cumulative) return players[j];
  }
  return players[players.length-1];
}

/* ════════════════════════ */
function simulateAIMatchday(){
  if(!selLeague || !selClub) return;
  var clubs = LEAGUES[selLeague].clubs;

  var totalRounds = getMaxRounds();
  if(matchDay < 1 || matchDay > totalRounds) return;

  if(typeof seasonSchedule === 'undefined' || !seasonSchedule) return;
  
  // Filter matches for the current round
  var roundFixtures = seasonSchedule.filter(function(item) {
    return item.type === 'league' && item.round === matchDay;
  });

  for(var i=0; i<roundFixtures.length; i++){
    var f = roundFixtures[i];
    // Skip the user's club fixture (since the user plays their own match)
    if(f.home === selClub.name || f.away === selClub.name) continue;

    // Skip if already simulated
    if(f.played) continue;

    var homeClub = clubs.find(function(c){ return c.name === f.home; });
    var awayClub = clubs.find(function(c){ return c.name === f.away; });
    if(homeClub && awayClub) {
      simulateAIFixture(homeClub, awayClub, f);
    }
  }
}

/* ═══════════════════════════════════════
   AI FIXTURE SIMULATION — realistic
   Uses same weighted goal table as player
   match engine so results match real
   football distributions
 ═══════════════════════════════════════ */
/* ══════════════════════════════════════════════════════
   AI FIXTURE SIMULATION
   Uses the SAME xG + Poisson core as the player's own
   match engine (calcExpectedGoals / samplePoissonGoals
   in engine.js), so background results follow the exact
   same statistical model — no separate "fake" table logic.
   Falls back to a local equivalent if engine.js functions
   aren't loaded yet (e.g. simulating before squad screen).
 ══════════════════════════════════════════════════════ */
function simulateAIFixture(home, away, fixture){
  if(!leagueTable[home.name]) leagueTable[home.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  if(!leagueTable[away.name]) leagueTable[away.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};

  var ht = leagueTable[home.name];
  var at = leagueTable[away.name];

  /* Club .rating is used as a stand-in for attack/defense —
     AI clubs don't have individual player breakdowns simulated
     every matchday for performance reasons, so we treat their
     overall rating as both attack and defense strength. */
  var homeAttack  = home.rating;
  var homeDefense = home.rating;
  var awayAttack  = away.rating;
  var awayDefense = away.rating;

  var homeXg, awayXg;
  if(typeof calcExpectedGoals === 'function' && typeof samplePoissonGoals === 'function'){
    homeXg = calcExpectedGoals(homeAttack, awayDefense) * 1.04; // home advantage
    awayXg = calcExpectedGoals(awayAttack, homeDefense);
  } else {
    // Fallback if engine.js hasn't loaded these yet
    var diff = (homeAttack - awayDefense);
    homeXg = Math.max(0.15, 1.3 * (1 + diff/60)) * 1.04;
    var diff2 = (awayAttack - homeDefense);
    awayXg = Math.max(0.15, 1.3 * (1 + diff2/60));
  }

  var hg, ag;
  if(typeof samplePoissonGoals === 'function'){
    hg = samplePoissonGoals(homeXg);
    ag = samplePoissonGoals(awayXg);
  } else {
    // Local Poisson fallback (identical formula to engine.js)
    function localPoisson(L){
      var k=0, p=Math.exp(-L), c=p, r=Math.random();
      while(r>c && k<8){ k++; p*=L/k; c+=p; }
      return k;
    }
    hg = localPoisson(homeXg);
    ag = localPoisson(awayXg);
  }

  hg = Math.max(0, Math.min(7, hg));
  ag = Math.max(0, Math.min(7, ag));

  if(fixture){
    fixture.played = true;
    fixture.score = { homeScore: hg, awayScore: ag };
  }

  var homePlayers = getClubPlayers_table(home.name);
  var awayPlayers = getClubPlayers_table(away.name);

  var homeGoalMap = {}, homeAssistMap = {}, awayGoalMap = {}, awayAssistMap = {};

  for(var g=0; g<hg; g++){
    var scorer = pickAIScorerOrAssister(homePlayers, 'scorer');
    if(scorer){
      var scKey = tblStatKey(scorer);
      tblEnsureStat(scorer, home.name, scorer.pos).goals++;
      homeGoalMap[scKey] = (homeGoalMap[scKey] || 0) + 1;
    }
    if(Math.random() < 0.75){
      var assister = pickAIScorerOrAssister(homePlayers, 'assister');
      if(assister && assister !== scorer){
        var asKey = tblStatKey(assister);
        tblEnsureStat(assister, home.name, assister.pos).assists++;
        homeAssistMap[asKey] = (homeAssistMap[asKey] || 0) + 1;
      }
    }
  }

  for(var agGoal=0; agGoal<ag; agGoal++){
    var scorer = pickAIScorerOrAssister(awayPlayers, 'scorer');
    if(scorer){
      var scKey2 = tblStatKey(scorer);
      tblEnsureStat(scorer, away.name, scorer.pos).goals++;
      awayGoalMap[scKey2] = (awayGoalMap[scKey2] || 0) + 1;
    }
    if(Math.random() < 0.75){
      var assister = pickAIScorerOrAssister(awayPlayers, 'assister');
      if(assister && assister !== scorer){
        var asKey2 = tblStatKey(assister);
        tblEnsureStat(assister, away.name, assister.pos).assists++;
        awayAssistMap[asKey2] = (awayAssistMap[asKey2] || 0) + 1;
      }
    }
  }

  if(typeof recordAIMatchExtras === 'function'){
    recordAIMatchExtras(home.name, away.name, hg, ag, homeGoalMap, homeAssistMap, awayGoalMap, awayAssistMap);
  }

  var result = hg>ag ? 'H' : hg<ag ? 'A' : 'D';

  ht.p++; ht.gf+=hg; ht.ga+=ag;
  at.p++; at.gf+=ag; at.ga+=hg;

  if(result==='H'){
    ht.w++; ht.pts+=3; ht.form.push('W');
    at.l++;            at.form.push('L');
  } else if(result==='D'){
    ht.d++; ht.pts+=1; ht.form.push('D');
    at.d++; at.pts+=1; at.form.push('D');
  } else {
    ht.l++;            ht.form.push('L');
    at.w++; at.pts+=3; at.form.push('W');
  }

  if(ht.form.length>5) ht.form.shift();
  if(at.form.length>5) at.form.shift();
}

/* ─── Update table after YOUR match ─── */
function updateTableAfterMatch(hg, ag){
  // Make sure table is initialised before we write anything
  if(!leagueTableInitDone) initLeagueTable();

  if(!leagueTable[selClub.name])
    leagueTable[selClub.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  if(matchOpp && !leagueTable[matchOpp.name])
    leagueTable[matchOpp.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};

  var ht = leagueTable[selClub.name];
  var at = matchOpp ? leagueTable[matchOpp.name] : null;

  ht.p++; ht.gf+=hg; ht.ga+=ag;
  if(at){ at.p++; at.gf+=ag; at.ga+=hg; }

  if(hg>ag){
    ht.w++; ht.pts+=3; ht.form.push('W');
    if(at){at.l++; at.form.push('L');}
  } else if(hg===ag){
    ht.d++; ht.pts+=1; ht.form.push('D');
    if(at){at.d++; at.pts+=1; at.form.push('D');}
  } else {
    ht.l++; ht.form.push('L');
    if(at){at.w++; at.pts+=3; at.form.push('W');}
  }

  if(ht.form.length>5) ht.form.shift();
  if(at && at.form.length>5) at.form.shift();

  var userGoalMap = {}, userAssistMap = {}, oppGoalMap = {};

  if(typeof matchEvents !== 'undefined' && matchEvents){
    matchEvents.forEach(function(e){
      var isHomeEv = e.h;
      var teamName = isHomeEv ? selClub.name : matchOpp.name;
      var playersPool = isHomeEv ?
        Object.keys(sqLineup).map(function(k){ return sqLineup[k]; }).filter(Boolean).concat(sqBench) :
        getClubPlayers_table(teamName);

      function _resolveEventPlayer(key, display){
        if(key && typeof fbPlayer === 'function'){
          var pl = fbPlayer(key);
          if(pl) return pl;
        }
        if(key){
          for(var i=0; i<playersPool.length; i++){
            if(playersPool[i] && tblStatKey(playersPool[i]) === key) return playersPool[i];
          }
        }
        if(!display) return null;
        var exact = [], surname = [];
        for(var j=0; j<playersPool.length; j++){
          var cand = playersPool[j];
          if(!cand || !cand.n) continue;
          if(cand.n === display) exact.push(cand);
          else if(cand.n.split(' ').slice(-1)[0] === display) surname.push(cand);
        }
        if(exact.length === 1) return exact[0];
        if(exact.length === 0 && surname.length === 1) return surname[0];
        return null;
      }
      function _statName(obj, display){
        return obj ? obj.n : (display + " (" + teamName + ")");
      }

      if(e.t === 'goal'){
        var scorerObj = _resolveEventPlayer(e.pKey, e.p);
        var scorerName = _statName(scorerObj, e.p);
        var scorerKey = scorerObj ? tblStatKey(scorerObj) : ('name:'+scorerName);
        if(!leaguePlayerStats[scorerKey]){
          leaguePlayerStats[scorerKey] = {goals:0, assists:0, tm:teamName, pos:scorerObj ? scorerObj.pos : 'ST', name:scorerName};
        }
        leaguePlayerStats[scorerKey].goals++;
        if(isHomeEv) userGoalMap[scorerKey] = (userGoalMap[scorerKey]||0)+1;
        else oppGoalMap[scorerKey] = (oppGoalMap[scorerKey]||0)+1;

        if(e.a){
          var assisterObj = _resolveEventPlayer(e.aKey, e.a);
          var assisterName = _statName(assisterObj, e.a);
          var assisterKey = assisterObj ? tblStatKey(assisterObj) : ('name:'+assisterName);
          if(!leaguePlayerStats[assisterKey]){
            leaguePlayerStats[assisterKey] = {goals:0, assists:0, tm:teamName, pos:assisterObj ? assisterObj.pos : 'CM', name:assisterName};
          }
          leaguePlayerStats[assisterKey].assists++;
          if(isHomeEv) userAssistMap[assisterKey] = (userAssistMap[assisterKey]||0)+1;
        }
      }

      if(e.t === 'yellow' || e.t === 'red'){
        var cardObj = _resolveEventPlayer(e.pKey, e.p);
        var cardName = _statName(cardObj, e.p);
        var cardKey = cardObj ? tblStatKey(cardObj) : ('name:'+cardName);
        if(!leaguePlayerStats[cardKey]){
          leaguePlayerStats[cardKey] = {goals:0, assists:0, tm:teamName, pos:cardObj ? cardObj.pos : '', name:cardName};
        }
        if(typeof recordCardEvent === 'function') recordCardEvent(cardObj || cardKey, teamName, cardObj ? cardObj.pos : '', e.t);
      }
    });
  }

  if(typeof recordUserMatchExtras === 'function'){
    recordUserMatchExtras(hg, ag, userGoalMap, userAssistMap, oppGoalMap);
  }

  // Update the user's own match in seasonSchedule
  if(typeof seasonSchedule !== 'undefined' && seasonSchedule){
    var totalRounds = getMaxRounds();
    if(matchDay >= 1 && matchDay <= totalRounds){
      var f = seasonSchedule.find(function(item){
        return item.type === 'league' && item.round === matchDay && (item.home === selClub.name || item.away === selClub.name);
      });
      if(f){
        f.played = true;
        f.score = { homeScore: hg, awayScore: ag };
      }
    }
    // Also, simulate background UCL matches!
    if(typeof simulatePendingUclMatches === 'function'){
      simulatePendingUclMatches(matchDay);
    }
  }

  simulateAIMatchday();
}

/* ─── Build and render league table ─── */
function buildLeagueTable(){
  if(!selLeague) return;
  // Always init if not done — should already be done from loadHome
  if(!leagueTableInitDone) initLeagueTable();

  // Double check every club exists in table — fill any missing ones
  var clubs = LEAGUES[selLeague].clubs;
  clubs.forEach(function(c){
    if(!leagueTable[c.name])
      leagueTable[c.name]={p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
  });
  document.getElementById('ltLeagueName').textContent = selLeague;

  var sorted = clubs.slice().sort(function(a,b){
    var ta = leagueTable[a.name]||{pts:0,gf:0,ga:0,w:0};
    var tb = leagueTable[b.name]||{pts:0,gf:0,ga:0,w:0};
    var gdA = (ta.gf||0)-(ta.ga||0);
    var gdB = (tb.gf||0)-(tb.ga||0);
    // Sort by: Points → GD → Goals For → Wins
    if(tb.pts !== ta.pts) return (tb.pts||0)-(ta.pts||0);
    if(gdB !== gdA) return gdB - gdA;
    if((tb.gf||0) !== (ta.gf||0)) return (tb.gf||0)-(ta.gf||0);
    return (tb.w||0)-(ta.w||0);
  });

  var rows = document.getElementById('ltRows');
  rows.innerHTML = '';

  sorted.forEach(function(club, idx){
    var t    = leagueTable[club.name]||{p:0,w:0,d:0,l:0,gf:0,ga:0,pts:0,form:[]};
    var isMe = club.name === selClub.name;
    var gd   = t.gf - t.ga;
    var pos  = idx + 1;
    var total= sorted.length;

    var posColor =
      pos===1?'#f59e0b':
      pos===2?'#94a3b8':
      pos===3?'#b87333':
      pos>total-3?'#ef4444':'rgba(130,150,185,0.4)';

    var formHTML = '';
    (t.form||[]).forEach(function(f){
      var fc = f==='W'?'#10b981':f==='D'?'#f59e0b':'#ef4444';
      formHTML += '<div style="width:7px;height:7px;border-radius:50%;background:'+fc+';flex-shrink:0;"></div>';
    });

    var gdStr   = gd>0?'+'+gd:''+gd;
    var gdColor = gd>0?'#10b981':gd<0?'#ef4444':'rgba(130,150,185,0.4)';
    var rowBg   = isMe?'background:rgba(59,130,246,0.1);':'background:rgba(255,255,255,0.02);';
    var accent  = isMe?'border-left:2px solid #3b82f6;':'border-left:2px solid transparent;';
    var topGap  = (pos===5||pos===total-2)?'margin-top:6px;':'';

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;padding:8px 10px 8px 8px;border-radius:10px;'+rowBg+accent+'gap:4px;cursor:default;'+topGap;
    row.innerHTML =
      '<div style="width:22px;text-align:center;font-size:12px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:'+posColor+';flex-shrink:0;">'+pos+'</div>'+
      '<div style="flex:1;min-width:0;overflow:hidden;">'+
        '<div style="font-size:12px;font-weight:700;color:#eef2ff;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">'+(isMe?'&#9654; ':'')+club.name+'</div>'+
        '<div style="display:flex;gap:3px;margin-top:3px;">'+formHTML+'</div>'+
      '</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.p+'</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.w+'</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.d+'</div>'+
      '<div style="width:22px;text-align:center;font-size:11px;color:rgba(180,200,235,0.5);flex-shrink:0;">'+t.l+'</div>'+
      '<div style="width:28px;text-align:center;font-size:11px;color:'+gdColor+';font-weight:700;flex-shrink:0;">'+gdStr+'</div>'+
      '<div style="width:30px;text-align:center;font-size:14px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#eef2ff;flex-shrink:0;">'+t.pts+'</div>';
    rows.appendChild(row);

    if(pos===4){
      var lbl=document.createElement('div');
      lbl.style.cssText='font-size:8px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(59,130,246,0.3);text-align:right;padding:3px 10px 0;';
      lbl.textContent='CHAMPIONS LEAGUE';
      rows.appendChild(lbl);
    }
    if(pos===total-3){
      var lbl2=document.createElement('div');
      lbl2.style.cssText='font-size:8px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:rgba(239,68,68,0.3);text-align:right;padding:3px 10px 0;';
      lbl2.textContent='RELEGATION ZONE';
      rows.appendChild(lbl2);
    }
  });
}

var currentLtTab = 'standings';

function switchLtTab(tab){
  currentLtTab = tab;
  var stdBtn = document.getElementById('ltTabStandingsBtn');
  var stsBtn = document.getElementById('ltTabStatsBtn');
  var stdPane = document.getElementById('ltTabStandings');
  var stsPane = document.getElementById('ltTabStats');
  
  if(tab === 'standings'){
    if(stdPane) stdPane.style.display = 'flex';
    if(stsPane) stsPane.style.display = 'none';
    if(stdBtn) stdBtn.style.color = '#c8d6f0';
    if(stsBtn) stsBtn.style.color = 'rgba(160,175,205,0.4)';
    buildLeagueTable();
  } else {
    if(stdPane) stdPane.style.display = 'none';
    if(stsPane) stsPane.style.display = 'flex';
    if(stsBtn) stsBtn.style.color = '#c8d6f0';
    if(stdBtn) stdBtn.style.color = 'rgba(160,175,205,0.4)';
    buildLeagueStats();
  }
}

function buildLeagueStats(){
  var scorersList = document.getElementById('ltScorersList');
  var assistersList = document.getElementById('ltAssistersList');
  if(!scorersList || !assistersList) return;
  
  scorersList.innerHTML = '';
  assistersList.innerHTML = '';
  
  var playersArr = [];
  for(var key in leaguePlayerStats){
    var rec = leaguePlayerStats[key];
    playersArr.push({
      n: rec.name || key,
      goals: rec.goals || 0,
      assists: rec.assists || 0,
      tm: rec.tm,
      pos: rec.pos
    });
  }
  
  var scorers = playersArr.slice().sort(function(a,b){
    if(b.goals !== a.goals) return b.goals - a.goals;
    return b.assists - a.assists;
  }).slice(0, 15);
  
  if(scorers.length === 0){
    scorersList.innerHTML = '<div style="text-align:center;color:rgba(130,150,185,0.3);font-size:10px;padding:20px;">No goals recorded yet</div>';
  } else {
    scorers.forEach(function(p, idx){
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;padding:6px 8px;background:rgba(255,255,255,0.02);border-radius:8px;margin-bottom:4px;gap:6px;';
      row.innerHTML =
        '<div style="width:16px;text-align:center;font-size:11px;font-weight:900;color:rgba(130,150,185,0.4);">'+(idx+1)+'</div>'+
        '<div style="flex:1;min-width:0;overflow:hidden;">'+
          '<div style="font-size:11px;font-weight:700;color:#eef2ff;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">'+p.n+'</div>'+
          '<div style="font-size:8px;color:rgba(130,150,185,0.5);margin-top:1px;">'+p.pos+' &middot; '+p.tm+'</div>'+
        '</div>'+
        '<div style="font-size:12px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#60a5fa;width:24px;text-align:right;">'+p.goals+'</div>';
      scorersList.appendChild(row);
    });
  }
  
  var assisters = playersArr.slice().sort(function(a,b){
    if(b.assists !== a.assists) return b.assists - a.assists;
    return b.goals - a.goals;
  }).slice(0, 15);
  
  if(assisters.length === 0){
    assistersList.innerHTML = '<div style="text-align:center;color:rgba(130,150,185,0.3);font-size:10px;padding:20px;">No assists recorded yet</div>';
  } else {
    assisters.forEach(function(p, idx){
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;padding:6px 8px;background:rgba(255,255,255,0.02);border-radius:8px;margin-bottom:4px;gap:6px;';
      row.innerHTML =
        '<div style="width:16px;text-align:center;font-size:11px;font-weight:900;color:rgba(130,150,185,0.4);">'+(idx+1)+'</div>'+
        '<div style="flex:1;min-width:0;overflow:hidden;">'+
          '<div style="font-size:11px;font-weight:700;color:#eef2ff;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;">'+p.n+'</div>'+
          '<div style="font-size:8px;color:rgba(130,150,185,0.5);margin-top:1px;">'+p.pos+' &middot; '+p.tm+'</div>'+
        '</div>'+
        '<div style="font-size:12px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#10b981;width:24px;text-align:right;">'+p.assists+'</div>';
      assistersList.appendChild(row);
    });
  }
}
