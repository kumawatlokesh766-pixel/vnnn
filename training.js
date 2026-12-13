/* ═══════════════════════════════════════
   training.js — Training Screen (rebuilt)
   Two square boxes: arrow player selector
   + action grid tabs
═══════════════════════════════════════ */

var trPoints = 100;
var trSelectedPlayer = null;
var trPlayerStats    = {};
var trPlayerXP       = {};
var trPlayerCondition= {};
var currentTrTab     = 'drills';

/* Squad list — populated when screen opens */
var trSquadList  = [];
var trSquadIndex = 0; // which player is currently shown in the carousel

var DRILL_MAP = {
  pac:{label:'Pace',    cost:10},
  sho:{label:'Shooting',cost:10},
  pas:{label:'Passing', cost:10},
  dri:{label:'Dribbling',cost:10},
  def:{label:'Defending',cost:10},
  phy:{label:'Physical', cost:10},
  all:{label:'All Stats',cost:40}
};

/* ── Tab switching ── */
function switchTrTab(tab){
  currentTrTab = tab;
  document.querySelectorAll('.tr-tab').forEach(function(t){t.classList.remove('active');});
  document.querySelectorAll('.tr-tab-content').forEach(function(t){t.classList.remove('show');});
  var tabs = ['drills','rest','focus'];
  var idx  = tabs.indexOf(tab);
  if(idx > -1){
    document.querySelectorAll('.tr-tab')[idx].classList.add('active');
    var c = document.getElementById('trTab'+tab.charAt(0).toUpperCase()+tab.slice(1));
    if(c) c.classList.add('show');
  }
}

/* ── Build screen ── */
function buildTrainingScreen(){
  if(!selClub) return;
  var _tcn = document.getElementById('trClubName'); if(_tcn) _tcn.textContent = selClub.name;
  var _tpt = document.getElementById('trPoints');   if(_tpt) _tpt.textContent = trPoints+' TP';

  trSquadList  = getClubPlayers(selClub.name);
  trSquadList.sort(function(a,b){ return b.ovr - a.ovr; });
  trSquadIndex = 0;
  trSelectedPlayer = null;

  /* Clear results */
  ['trResult','trResult2','trResult3'].forEach(function(id){
    var el = document.getElementById(id); if(el){ el.textContent=''; el.style.opacity='1'; }
  });

  /* Show first player if squad exists */
  if(trSquadList.length > 0){
    _loadCarouselPlayer(0);
  } else {
    _showCarouselEmpty();
  }
}

/* ── Cycle player with arrows ── */
function trCyclePlayer(dir){
  if(trSquadList.length === 0) return;
  trSquadIndex = (trSquadIndex + dir + trSquadList.length) % trSquadList.length;
  _loadCarouselPlayer(trSquadIndex);
}

function _loadCarouselPlayer(idx){
  var player = trSquadList[idx];
  trSelectedPlayer = player;

  /* Initialise stats/condition if first time */
  var pKey = (typeof fbStatKey === 'function') ? fbStatKey(player) : player.n;
  if(!trPlayerStats[pKey]){
    trPlayerStats[pKey] = {
      pac: player.pac||70, sho: player.sho||70, pas: player.pas||70,
      dri: player.dri||70,
      def: player['def_']!==undefined ? player['def_'] : (player.def||60),
      phy: player.phy||70, ovr: player.ovr||70
    };
  }
  if(!trPlayerXP[player.n])        trPlayerXP[player.n] = 0;
  if(typeof fbCondition === 'function'){ fbCondition(player, true); }
  else if(!trPlayerCondition[player.n]) trPlayerCondition[player.n] = {
    fitness: 85+Math.floor(Math.random()*15),
    morale: 'Happy', moraleColor: '#0ea872',
    injured: false, injuryType: null, injuryDaysLeft: 0
  };

  /* Update carousel display (legacy hidden markup — guard each element) */
  var s = trPlayerStats[pKey];
  var elOvr = document.getElementById('trCarOvr');   if(elOvr) elOvr.textContent = s.ovr;
  var elNam = document.getElementById('trCarName');  if(elNam) elNam.textContent = player.n;
  var elPos = document.getElementById('trCarPos');   if(elPos) elPos.textContent = player.pos + (player.age ? ' · Age '+player.age : '');
  var elCnt = document.getElementById('trCarCount'); if(elCnt) elCnt.textContent = (idx+1)+' / '+trSquadList.length;

  /* Show stats, hide empty */
  var elStats = document.getElementById('trCarStats'); if(elStats) elStats.style.display = 'flex';
  var elEmpty = document.getElementById('trCarEmpty'); if(elEmpty) elEmpty.style.display  = 'none';

  refreshCarouselStats();
}

function _showCarouselEmpty(){
  var a = document.getElementById('trCarOvr');  if(a) a.textContent = '--';
  var b = document.getElementById('trCarName'); if(b) b.textContent = 'No Players';
  var c = document.getElementById('trCarPos');  if(c) c.textContent = '';
  var d = document.getElementById('trCarCount');if(d) d.textContent = '';
  var e = document.getElementById('trCarStats'); if(e) e.style.display = 'none';
  var f = document.getElementById('trCarEmpty'); if(f) f.style.display = 'flex';
}

/* ── Refresh stats display ── */
function refreshCarouselStats(){
  if(!trSelectedPlayer) return;
  var pKey = (typeof fbStatKey === 'function') ? fbStatKey(trSelectedPlayer) : trSelectedPlayer.n;
  var s = trPlayerStats[pKey] || trPlayerStats[trSelectedPlayer.n];
  var c = (typeof fbCondition === 'function' ? fbCondition(trSelectedPlayer) : null) || {fitness:85,morale:'Happy',moraleColor:'#0ea872',injured:false};

  /* Stat bars */
  ['pac','sho','pas','dri','def','phy'].forEach(function(k){
    setTrainBar(k, s[k]||0);
  });

  /* Fitness */
  var fitEl = document.getElementById('trFitness');
  if(fitEl){
    fitEl.textContent  = c.fitness+'%';
    fitEl.style.color  = c.fitness>=85?'#0ea872':c.fitness>=70?'#e8a020':'#e84040';
  }

  /* Morale */
  var morEl = document.getElementById('trMorale');
  if(morEl){ morEl.textContent = c.morale; morEl.style.color = c.moraleColor; }

  /* XP */
  var xp = trPlayerXP[trSelectedPlayer.n]||0;
  var xpFill = document.getElementById('trXpFill');
  var xpVal  = document.getElementById('trXpVal');
  if(xpFill) xpFill.style.width = Math.min(xp,100)+'%';
  if(xpVal)  xpVal.textContent  = xp+' XP';

  /* Injury badge */
  var injEl = document.getElementById('trInjury');
  if(injEl){
    if(c.injured){
      injEl.textContent    = c.injuryType+' · '+c.injuryDaysLeft+'d';
      injEl.style.display  = 'block';
    } else {
      injEl.style.display  = 'none';
    }
  }

  /* Also update OVR in carousel header */
  var ovrEl = document.getElementById('trCarOvr'); if(ovrEl) ovrEl.textContent = s.ovr;
}

/* ── Stat bar helper ── */
function setTrainBar(id, val){
  var v = val||0;
  var b = document.getElementById('tr-bar-'+id);
  var t = document.getElementById('tr-val-'+id);
  if(b){
    b.style.width      = v+'%';
    b.style.background = v>=75?'#0ea872':v>=60?'#e8a020':'#e84040';
  }
  if(t) t.textContent = v;
}

/* ── Result flash ── */
function showTrResult(id, msg, color){
  var el = document.getElementById(id); if(!el) return;
  el.innerHTML = msg; el.style.color = color; el.style.opacity='1';
  setTimeout(function(){
    el.style.opacity='0';
    setTimeout(function(){ el.innerHTML=''; el.style.opacity='1'; }, 350);
  }, 2500);
}

/* ── TP display helper ── */
function _refreshTp(){
  var el = document.getElementById('trPoints'); if(el) el.textContent = trPoints+' TP';
}

/* ── Run Drill ── */
function runDrill(drillKey){
  if(!trSelectedPlayer){ showToast('Tap an arrow to select a player!'); return; }
  var drill = DRILL_MAP[drillKey];
  if(trPoints < drill.cost){ showToast('Not enough TP!'); return; }
  
  if(typeof fbCondition === 'function'){ fbCondition(trSelectedPlayer, true); }
  else if(!trPlayerCondition[trSelectedPlayer.n]){
    trPlayerCondition[trSelectedPlayer.n] = {
      fitness: 85,
      morale: 'Happy', moraleColor: '#0ea872',
      injured: false, injuryType: null, injuryDaysLeft: 0
    };
  }
  var c = (typeof fbCondition === 'function') ? fbCondition(trSelectedPlayer) : trPlayerCondition[trSelectedPlayer.n];
  
  if(c.injured){
    showToast('Cannot train an injured player!');
    return;
  }
  
  trPoints -= drill.cost; _refreshTp();
  var s    = trPlayerStats[(typeof fbStatKey === 'function') ? fbStatKey(trSelectedPlayer) : trSelectedPlayer.n] || trPlayerStats[trSelectedPlayer.n];
  var gain = Math.floor(Math.random()*3)+1;
  var msg  = '';
  if(drillKey === 'all'){
    ['pac','sho','pas','dri','def','phy'].forEach(function(k){ s[k]=Math.min(99,s[k]+1); });
    msg = 'All stats +1!';
  } else {
    s[drillKey] = Math.min(99, s[drillKey]+gain);
    msg = drill.label+' +'+gain+'!';
  }
  s.ovr = Math.round((s.pac+s.sho+s.pas+s.dri+s.def+s.phy)/6);
  trPlayerXP[trSelectedPlayer.n] = (trPlayerXP[trSelectedPlayer.n]||0)+drill.cost;
  
  // Fatigue Cost & Overtraining Check
  var fatigueCost = (drillKey === 'all') ? Math.round(15 + Math.random() * 10) : Math.round(5 + Math.random() * 5);
  var currentFitness = c.fitness;
  c.fitness = Math.max(10, c.fitness - fatigueCost);
  
  if(currentFitness < 60) {
    var injuryChance = (60 - currentFitness) * 0.005; // up to 25% chance at 10 fitness
    if(Math.random() < injuryChance) {
      c.injured = true;
      var trainingInjuries = [
        {type: 'Torn Muscle', days: 14},
        {type: 'Groin Strain', days: 8},
        {type: 'Hamstring Pull', days: 10},
        {type: 'Sprained Ankle', days: 7}
      ];
      var inj = trainingInjuries[Math.floor(Math.random() * trainingInjuries.length)];
      c.injuryType = inj.type;
      c.injuryDaysLeft = inj.days;
      c.fitness = Math.max(10, c.fitness - 20); // Extra fatigue from injury
      c.moraleScore = Math.max(0, (c.moraleScore !== undefined ? c.moraleScore : 75) - 25);
      msg = 'OVERTRAINING INJURY: ' + inj.type + '!';
      showToast('OVERTRAINING INJURY: ' + trSelectedPlayer.n + ' suffered a ' + inj.type + ' (' + inj.days + ' days out).');
    } else {
      c.moraleScore = Math.max(0, (c.moraleScore !== undefined ? c.moraleScore : 75) - 6);
    }
  } else {
    c.moraleScore = Math.min(100, (c.moraleScore !== undefined ? c.moraleScore : 75) + 2);
  }
  
  // Map morale score back to description & colors
  if (c.moraleScore >= 90) {
    c.morale = 'Ecstatic'; c.moraleColor = '#10b981';
  } else if (c.moraleScore >= 75) {
    c.morale = 'Happy'; c.moraleColor = '#34d399';
  } else if (c.moraleScore >= 50) {
    c.morale = 'Content'; c.moraleColor = '#60a5fa';
  } else if (c.moraleScore >= 30) {
    c.morale = 'Frustrated'; c.moraleColor = '#f59e0b';
  } else {
    c.morale = 'Angry'; c.moraleColor = '#ef4444';
  }
  
  refreshCarouselStats();
  showTrResult('trResult', msg, c.injured ? '#ef4444' : '#0ea872');
}

/* ── Run Recovery ── */
function runRecovery(type){
  if(!trSelectedPlayer){ showToast('Tap an arrow to select a player!'); return; }
  var costs = {rest:5,physio:15,mental:10,fullrecover:50,clearinjury:30};
  var cost  = costs[type];
  if(trPoints < cost){ showToast('Not enough TP!'); return; }
  trPoints -= cost; _refreshTp();
  var c   = (typeof fbCondition === 'function') ? fbCondition(trSelectedPlayer, true) : trPlayerCondition[trSelectedPlayer.n];
  var msg = '';
  
  if (c.moraleScore === undefined) {
    if (c.morale === 'Very Happy') c.moraleScore = 90;
    else if (c.morale === 'Happy' || c.morale === 'Good') c.moraleScore = 75;
    else if (c.morale === 'Unhappy') c.moraleScore = 40;
    else c.moraleScore = 70;
  }
  
  if(type==='rest')           { c.fitness=Math.min(100,c.fitness+20); c.moraleScore=Math.min(100,c.moraleScore+5); msg='Rest day! Fitness +20%'; }
  else if(type==='physio')    { c.fitness=Math.min(100,c.fitness+30); c.moraleScore=Math.min(100,c.moraleScore+3); msg='Physio session! Fitness +30%'; }
  else if(type==='mental')    { c.moraleScore=95; msg='Mental coaching! Morale boosted'; }
  else if(type==='fullrecover'){ c.fitness=100; c.moraleScore=100; msg='Full recovery! Fitness 100%'; }
  else if(type==='clearinjury'){
    if(c.injured){
      c.injured=false; c.injuryType=null; c.injuryDaysLeft=0;
      c.fitness=Math.min(100,c.fitness+20);
      c.moraleScore=Math.min(100,c.moraleScore+15);
      msg='Player cleared by medical team!';
    } else {
      trPoints += cost; _refreshTp();
      showToast('Player is not injured!'); return;
    }
  }
  
  // Map moraleScore back to text description & colors
  if (c.moraleScore >= 90) {
    c.morale = 'Ecstatic'; c.moraleColor = '#10b981';
  } else if (c.moraleScore >= 75) {
    c.morale = 'Happy'; c.moraleColor = '#34d399';
  } else if (c.moraleScore >= 50) {
    c.morale = 'Content'; c.moraleColor = '#60a5fa';
  } else if (c.moraleScore >= 30) {
    c.morale = 'Frustrated'; c.moraleColor = '#f59e0b';
  } else {
    c.morale = 'Angry'; c.moraleColor = '#ef4444';
  }
  
  refreshCarouselStats();
  showTrResult('trResult2', msg, '#60a5fa');
}

/* ── Run Focus ── */
function runFocus(type){
  if(!trSelectedPlayer){ showToast('Tap an arrow to select a player!'); return; }
  var costs = {attack:25,defense:25,superstar:60,retire:0};
  var cost  = costs[type];
  if(trPoints < cost){ showToast('Not enough TP!'); return; }
  trPoints -= cost; _refreshTp();
  var s   = trPlayerStats[trSelectedPlayer.n];
  var msg = '';
  if(type==='attack'){
    s.pac=Math.min(99,s.pac+1); s.sho=Math.min(99,s.sho+1); s.dri=Math.min(99,s.dri+1);
    msg='Attack focus! PAC/SHO/DRI +1';
  } else if(type==='defense'){
    s.def=Math.min(99,s.def+1); s.phy=Math.min(99,s.phy+1); s.pas=Math.min(99,s.pas+1);
    msg='Defense focus! DEF/PHY/PAS +1';
  } else if(type==='superstar'){
    var keys=['pac','sho','pas','dri','def','phy'], best=keys[0], bestV=s[keys[0]];
    keys.forEach(function(k){ if(s[k]>bestV){ bestV=s[k]; best=k; } });
    s[best]=Math.min(99,s[best]+3);
    msg='Superstar! '+best.toUpperCase()+' +3!';
  } else if(type==='retire'){
    showToast(trSelectedPlayer.n+' sent on loan!');
    trSquadList.splice(trSquadIndex,1);
    if(trSquadList.length===0){ trSelectedPlayer=null; _showCarouselEmpty(); return; }
    trSquadIndex = Math.min(trSquadIndex, trSquadList.length-1);
    _loadCarouselPlayer(trSquadIndex);
    return;
  }
  s.ovr = Math.round((s.pac+s.sho+s.pas+s.dri+s.def+s.phy)/6);
  trPlayerXP[trSelectedPlayer.n] = (trPlayerXP[trSelectedPlayer.n]||0)+cost;
  refreshCarouselStats();
  showTrResult('trResult3', msg, '#e8a020');
}

/* ── Legacy stubs so nothing in main.js / engine.js breaks ── */
function selectTrainingPlayer(p){ trSelectedPlayer=p; }
function refreshTrainingStats(){ refreshCarouselStats(); }
function updateAllTrBanners(){}
