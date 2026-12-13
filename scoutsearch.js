/* ═══════════════════════════════════════════════════════════
   scoutsearch.js — Scouting Search (filters + separate results)
   Filters drive a live search over the existing PLAYERS data and
   results hook into the existing transfer / player systems.
   ═══════════════════════════════════════════════════════════ */

var ssFilters = {
  name:'', pos:'', role:'', nat:'', status:'any',
  ageMin:'', ageMax:'', country:'', league:'', team:'',
  ovrMin:'', ovrMax:'', valMin:'', valMax:''
};
var ssResults = [];
var ssSelectedIdx = null;
var ssActiveTab = 'filters';
var ssInited = false;

var SS_POSITIONS = ['GK','RB','LB','CB','RWB','LWB','CDM','CM','CAM','RM','LM','RW','LW','CF','ST'];
var SS_ROLES = [
  {id:'',            label:'Any Role'},
  {id:'finisher',    label:'Finisher',    test:function(p){ return (p.sho||0) >= 82; }},
  {id:'creator',     label:'Creator',     test:function(p){ return (p.pas||0) >= 82; }},
  {id:'speedster',   label:'Speedster',   test:function(p){ return (p.pac||0) >= 85; }},
  {id:'destroyer',   label:'Ball Winner', test:function(p){ return (p['def_']||0) >= 82; }},
  {id:'powerhouse',  label:'Powerhouse',  test:function(p){ return (p.phy||0) >= 85; }}
];

function ssEsc(v){
  return String(v===undefined||v===null?'':v)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function ssNorm(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''); }
function ssVal(id){ var el=document.getElementById(id); return el ? el.value : ''; }
function ssNum(v){ var n=parseFloat(v); return isNaN(n) ? null : n; }

function ssLeagueLabel(id){
  if(typeof fbLeagueLabel === 'function') return fbLeagueLabel(id);
  return String(id);
}
function ssCountries(){
  var seen={}, out=[];
  for(var ln in LEAGUES){ var c=LEAGUES[ln].country || 'Unspecified'; if(!seen[c]){ seen[c]=true; out.push(c); } }
  return out.sort();
}
function ssLeaguesFor(country){
  var out=[];
  for(var ln in LEAGUES){
    var leagueCountry = LEAGUES[ln].country || 'Unspecified';
    if(!country || leagueCountry===country) out.push({ value:ln, label:ssLeagueLabel(ln) });
  }
  out.sort(function(a,b){ return a.label.localeCompare(b.label); });
  return out;
}
function ssTeamsFor(league){
  var out=[];
  var lg = (typeof fbGetLeague === 'function') ? fbGetLeague(league) : null;
  if(lg) out = lg.clubs.map(function(c){ return c.name; }).sort();
  return out;
}
function ssPlayerLeague(player){
  if(player && player.leagueId !== null && player.leagueId !== undefined) return String(player.leagueId);
  var club = (typeof fbGetClub === 'function') ? fbGetClub(player) : null;
  if(club && club.leagueId !== null && club.leagueId !== undefined) return String(club.leagueId);
  for(var ln in LEAGUES){
    var clubs = LEAGUES[ln].clubs;
    for(var i=0;i<clubs.length;i++){ if(clubs[i].name === player.tm) return ln; }
  }
  return '';
}
function ssPlayerCountry(player){
  var ln = ssPlayerLeague(player);
  return (ln && LEAGUES[ln]) ? (LEAGUES[ln].country || 'Unspecified') : '';
}
function ssAvailability(player){
  var cr = 75;
  var club = (typeof fbGetClub === 'function') ? fbGetClub(player) : null;
  if(club) cr = club.rating || cr;
  else {
    var ln = ssPlayerLeague(player);
    if(ln && LEAGUES[ln]){
      var found = LEAGUES[ln].clubs.filter(function(c){ return c.name === player.tm; })[0];
      if(found) cr = found.rating || cr;
    }
  }
  var base = 50;
  if((player.ovr||70) >= cr - 2) base -= 30;
  if((player.age||25) <= 22) base -= 15;
  if((player.age||25) >= 32) base += 20;
  if(base <= 25) return { key:'willing', label:'Willing to Sell' };
  if(base <= 50) return { key:'maybe',   label:'Might Consider' };
  return { key:'not', label:'Not for Sale' };
}
function ssNatList(){
  var seen={}, out=[];
  if(typeof PLAYERS!=='undefined'){
    for(var i=0;i<PLAYERS.length;i++){ var n=PLAYERS[i].nat; if(n && !seen[n]){ seen[n]=true; out.push(n); } }
  }
  return out.sort();
}

function ssPanel(title, sub, body){
  return '<div class="ss-panel"><div class="ss-panel-head"><span class="ss-panel-title">'+title+'</span><span class="ss-panel-sub">'+sub+'</span></div>'+body+'</div>';
}
function ssSelect(id, options, selected, onchange){
  return '<select id="'+id+'" class="ss-input" onchange="'+(onchange||'scoutSearchChanged()')+'">'+
    options.map(function(o){
      var val = (o.value!==undefined) ? o.value : o;
      var lbl = (o.label!==undefined) ? o.label : o;
      return '<option value="'+ssEsc(val)+'"'+(String(val)===String(selected)?' selected':'')+'>'+ssEsc(lbl)+'</option>';
    }).join('')+'</select>';
}

function scoutSearchRenderFilters(){
  var grid = document.getElementById('ssFilterGrid');
  if(!grid) return;
  var nat = ssNatList();
  var countries = ssCountries();
  var leagues = ssLeaguesFor(ssFilters.country);
  var teams = ssTeamsFor(ssFilters.league);

  var roleOpts = SS_ROLES.map(function(r){ return {value:r.id, label:r.label}; });
  var posOpts = [{value:'',label:'Any Position'}].concat(SS_POSITIONS);
  var natOpts = [{value:'',label:'Any Nationality'}].concat(nat);
  var statusOpts = [
    {value:'any',label:'Any Status'},
    {value:'willing',label:'Willing to Sell'},
    {value:'maybe',label:'Might Consider'},
    {value:'not',label:'Not for Sale'}
  ];
  var countryOpts = [{value:'',label:'Any Country'}].concat(countries);
  var leagueOpts = [{value:'',label:'Any League'}].concat(leagues);
  var teamOpts = [{value:'',label:'Any Team'}].concat(teams);

  var h = '';
  h += ssPanel('Player Name','Search by name',
    '<input id="ssName" type="text" class="ss-input" placeholder="Type a player name..." value="'+ssEsc(ssFilters.name)+'" oninput="scoutSearchChanged()">');

  h += ssPanel('Position','Position + role',
    '<div class="ss-duo">'+ssSelect('ssPos', posOpts, ssFilters.pos)+ssSelect('ssRole', roleOpts, ssFilters.role)+'</div>');

  h += ssPanel('Nationality / Region','Player nationality',
    ssSelect('ssNat', natOpts, ssFilters.nat));

  h += ssPanel('Transfer Status','Availability',
    ssSelect('ssStatus', statusOpts, ssFilters.status));

  h += ssPanel('Age','Minimum / maximum',
    '<div class="ss-duo"><input id="ssAgeMin" type="number" min="15" max="45" placeholder="Min" class="ss-input" value="'+ssEsc(ssFilters.ageMin)+'" oninput="scoutSearchChanged()">'+
    '<input id="ssAgeMax" type="number" min="15" max="45" placeholder="Max" class="ss-input" value="'+ssEsc(ssFilters.ageMax)+'" oninput="scoutSearchChanged()"></div>');

  h += ssPanel('Country / Region','Country, league, team',
    '<div class="ss-triple">'+ssSelect('ssCountry', countryOpts, ssFilters.country, 'scoutSearchCountryChanged()')+
    ssSelect('ssLeague', leagueOpts, ssFilters.league, 'scoutSearchLeagueChanged()')+
    ssSelect('ssTeam', teamOpts, ssFilters.team)+'</div>');

  h += ssPanel('Baseline OVR','Minimum / maximum',
    '<div class="ss-duo"><input id="ssOvrMin" type="number" min="40" max="99" placeholder="Min" class="ss-input" value="'+ssEsc(ssFilters.ovrMin)+'" oninput="scoutSearchChanged()">'+
    '<input id="ssOvrMax" type="number" min="40" max="99" placeholder="Max" class="ss-input" value="'+ssEsc(ssFilters.ovrMax)+'" oninput="scoutSearchChanged()"></div>');

  h += ssPanel('Expected Transfer Value','EUR millions',
    '<div class="ss-duo"><input id="ssValMin" type="number" min="0" step="0.5" placeholder="Min €M" class="ss-input" value="'+ssEsc(ssFilters.valMin)+'" oninput="scoutSearchChanged()">'+
    '<input id="ssValMax" type="number" min="0" step="0.5" placeholder="Max €M" class="ss-input" value="'+ssEsc(ssFilters.valMax)+'" oninput="scoutSearchChanged()"></div>');

  grid.innerHTML = h;
}

function scoutSearchChanged(){
  ssFilters.name = ssVal('ssName');
  ssFilters.pos = ssVal('ssPos');
  ssFilters.role = ssVal('ssRole');
  ssFilters.nat = ssVal('ssNat');
  ssFilters.status = ssVal('ssStatus') || 'any';
  ssFilters.ageMin = ssVal('ssAgeMin');
  ssFilters.ageMax = ssVal('ssAgeMax');
  ssFilters.country = ssVal('ssCountry');
  ssFilters.league = ssVal('ssLeague');
  ssFilters.team = ssVal('ssTeam');
  ssFilters.ovrMin = ssVal('ssOvrMin');
  ssFilters.ovrMax = ssVal('ssOvrMax');
  ssFilters.valMin = ssVal('ssValMin');
  ssFilters.valMax = ssVal('ssValMax');
}
function scoutSearchCountryChanged(){
  scoutSearchChanged();
  ssFilters.league = '';
  ssFilters.team = '';
  scoutSearchRenderFilters();
}
function scoutSearchLeagueChanged(){
  scoutSearchChanged();
  ssFilters.team = '';
  scoutSearchRenderFilters();
}

function scoutSearchReset(){
  ssFilters = { name:'', pos:'', role:'', nat:'', status:'any', ageMin:'', ageMax:'',
    country:'', league:'', team:'', ovrMin:'', ovrMax:'', valMin:'', valMax:'' };
  ssResults = [];
  ssSelectedIdx = null;
  var cnt = document.getElementById('ssResultCount'); if(cnt) cnt.textContent = '0 players';
  scoutSearchRenderFilters();
  showToast('Search filters reset');
}

function scoutSearchRun(){
  scoutSearchChanged();
  var f = ssFilters;
  var roleObj = SS_ROLES.filter(function(r){ return r.id === f.role; })[0];
  var ageMin = ssNum(f.ageMin), ageMax = ssNum(f.ageMax);
  var ovrMin = ssNum(f.ovrMin), ovrMax = ssNum(f.ovrMax);
  var valMin = ssNum(f.valMin), valMax = ssNum(f.valMax);
  if(valMin !== null) valMin *= 1000000;
  if(valMax !== null) valMax *= 1000000;

  var out = [];
  if(typeof PLAYERS !== 'undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      var p = PLAYERS[i];
      if(!p.n) continue;
      if(typeof selClub !== 'undefined' && selClub && p.tm === selClub.name) continue;
      if(f.name){
        var hay = ssNorm(p.n) + ' ' + ssNorm(p.short_name||'') + ' ' + ssNorm(p.long_name||'');
        if(hay.indexOf(ssNorm(f.name)) === -1) continue;
      }
      if(f.pos && p.pos !== f.pos) continue;
      if(roleObj && roleObj.test && !roleObj.test(p)) continue;
      if(f.nat && p.nat !== f.nat) continue;
      var av = ssAvailability(p);
      if(f.status && f.status !== 'any' && av.key !== f.status) continue;
      if(ageMin !== null && (p.age||0) < ageMin) continue;
      if(ageMax !== null && (p.age||99) > ageMax) continue;
      if(ovrMin !== null && (p.ovr||0) < ovrMin) continue;
      if(ovrMax !== null && (p.ovr||99) > ovrMax) continue;
      var mv = (typeof calcMarketValue === 'function') ? calcMarketValue(p) : 0;
      if(valMin !== null && mv < valMin) continue;
      if(valMax !== null && mv > valMax) continue;
      if(f.country && ssPlayerCountry(p) !== f.country) continue;
      if(f.league && ssPlayerLeague(p) !== f.league) continue;
      if(f.team && p.tm !== f.team) continue;
      out.push(p);
    }
  }
  out.sort(function(a,b){ return (b.ovr||0) - (a.ovr||0); });
  ssResults = out;
  ssSelectedIdx = out.length ? 0 : null;
  var cnt = document.getElementById('ssResultCount');
  if(cnt) cnt.textContent = out.length + (out.length === 1 ? ' player' : ' players');
  scoutSearchTab('results');
  if(out.length === 0) showToast('No players match these filters');
}

function scoutSearchTab(tab){
  ssActiveTab = (tab === 'results') ? 'results' : 'filters';
  var fv = document.getElementById('ssFiltersView');
  var rv = document.getElementById('ssResultsView');
  if(fv) fv.classList.toggle('is-open', ssActiveTab === 'filters');
  if(rv) rv.classList.toggle('is-open', ssActiveTab === 'results');
  if(ssActiveTab === 'filters') scoutSearchRenderFilters();
  else scoutSearchRenderResults();
  document.querySelectorAll('#fbFocusNav .fb-focus-opt').forEach(function(o){
    o.classList.toggle('is-on', o.getAttribute('data-tab') === ssActiveTab);
  });
  if(window.fbNav && typeof window.fbNav.setTab === 'function') window.fbNav.setTab(ssActiveTab);
}
window.scoutSearchTab = scoutSearchTab;

function scoutSearchOpen(tab){
  scoutSearchRenderFilters();
  scoutSearchTab(tab || 'filters');
}
window.scoutSearchOpen = scoutSearchOpen;

function ssAvatar(p){
  var ini = (p.n||'?').split(/\s+/).filter(Boolean).map(function(w){ return w[0]; }).join('').slice(0,2).toUpperCase();
  var h = 0; for(var i=0;i<(p.n||'').length;i++) h = (h*37 + p.n.charCodeAt(i)) % 360;
  return '<span class="ss-avatar" style="background:linear-gradient(135deg,hsl('+h+',40%,34%),hsl('+((h+42)%360)+',38%,19%))">'+ini+'</span>';
}
function ssCrest(club){
  return (typeof fbClubCrest === 'function') ? '<span class="ss-crest">'+fbClubCrest(club||'')+'</span>' : '<span class="ss-crest"></span>';
}

function scoutSearchRenderResults(){
  var list = document.getElementById('ssResultsList');
  var detail = document.getElementById('ssResultsDetail');
  if(!list || !detail) return;
  if(!ssResults.length){
    list.innerHTML = '<div class="ss-empty">No matching players.<br>Adjust the filters and run the search again.</div>';
    detail.innerHTML = '<div class="ss-detail-empty">No player selected.</div>';
    return;
  }
  if(ssSelectedIdx === null || ssSelectedIdx >= ssResults.length) ssSelectedIdx = 0;
  list.innerHTML = ssResults.map(function(p, i){
    var mv = (typeof calcMarketValue === 'function') ? calcMarketValue(p) : 0;
    var ask = (typeof calcReleaseClause === 'function') ? calcReleaseClause(p, mv) : mv;
          return '<div class="ss-row'+(i === ssSelectedIdx ? ' is-sel' : '')+'" data-ss-row="'+i+'" onclick="scoutSearchInspect('+i+')">'+
      '<span class="ss-row-pos">'+ssEsc(p.pos)+'</span>'+
      ssAvatar(p)+
      '<span class="ss-row-name"><b>'+ssEsc(p.n)+'</b><small>'+ssEsc(p.nat||'')+'</small></span>'+
      '<span class="ss-row-ovr">'+ssEsc(p.ovr)+'</span>'+
      '<span class="ss-row-age">'+ssEsc(p.age||'--')+'</span>'+
      '<span class="ss-row-club">'+ssCrest(p.tm)+'<i>'+ssEsc(p.tm)+'</i></span>'+
      '<span class="ss-row-val">'+ssEsc(typeof formatVal==='function'?formatVal(mv):mv)+'</span>'+
      '<span class="ss-row-ask">'+ssEsc(typeof formatVal==='function'?formatVal(ask):ask)+'</span>'+
    '</div>';
  }).join('');
  scoutSearchRenderDetail();
}

function scoutSearchSelect(i){
  ssSelectedIdx = i;
  document.querySelectorAll('#ssResultsList .ss-row').forEach(function(r, idx){
    r.classList.toggle('is-sel', idx === i);
  });
  scoutSearchRenderDetail();
}
window.scoutSearchSelect = scoutSearchSelect;

/* Selecting a search result opens the dedicated player inspection screen. */
function scoutSearchInspect(i){
  scoutSearchSelect(i);
  var p = ssResults[i];
  if(p && typeof openPlayerInspect === 'function'){
    openPlayerInspect(p, { section:'scouting', card:'search', tab:'results' });
  }
}
window.scoutSearchInspect = scoutSearchInspect;

function scoutSearchRenderDetail(){
  var detail = document.getElementById('ssResultsDetail');
  if(!detail) return;
  var p = ssResults[ssSelectedIdx];
  if(!p){ detail.innerHTML = '<div class="ss-detail-empty">No player selected.</div>'; return; }
  var mv = (typeof calcMarketValue === 'function') ? calcMarketValue(p) : 0;
  var ask = (typeof calcReleaseClause === 'function') ? calcReleaseClause(p, mv) : mv;
  var av = ssAvailability(p);
  var avColor = av.key === 'willing' ? '#4ade80' : av.key === 'maybe' ? '#fbbf24' : '#f87171';
  detail.innerHTML =
    '<div class="ss-photo" aria-hidden="true"></div>'+
    '<div class="ss-detail-body">'+
      '<div class="ss-d-top">'+
        '<div><div class="ss-d-pos">'+ssEsc(p.pos)+'</div><div class="ss-d-name">'+ssEsc(p.n)+'</div>'+
        '<div class="ss-d-meta">'+ssEsc(p.nat||'--')+' &middot; '+(p.age||'--')+' yrs'+(p.ht?' &middot; '+ssEsc(p.ht):'')+'</div></div>'+
        '<div class="ss-d-ovr"><b>'+ssEsc(p.ovr)+'</b><span>OVR</span></div>'+
      '</div>'+
      '<div class="ss-d-club">'+ssCrest(p.tm)+'<span>'+ssEsc(p.tm)+'</span></div>'+
      '<div class="ss-d-grid">'+
        '<div class="ss-d-stat"><span>Market Value</span><b>'+(typeof formatVal==='function'?formatVal(mv):mv)+'</b></div>'+
        '<div class="ss-d-stat"><span>Expected Value</span><b>'+(typeof formatVal==='function'?formatVal(ask):ask)+'</b></div>'+
        '<div class="ss-d-stat"><span>Release Clause</span><b>'+(typeof formatVal==='function'?formatVal(ask):ask)+'</b></div>'+
        '<div class="ss-d-stat"><span>Availability</span><b style="color:'+avColor+'">'+av.label+'</b></div>'+
        '<div class="ss-d-stat"><span>Position</span><b>'+ssEsc(p.pos)+'</b></div>'+
        '<div class="ss-d-stat"><span>Weak Foot</span><b>'+(p.wf!==undefined?ssEsc(p.wf)+'★':'--')+'</b></div>'+
      '</div>'+
      '<div class="ss-d-actions">'+
        '<button class="ss-btn ss-btn-ghost" onclick="scoutSearchViewProfile()">View Profile</button>'+
        '<button class="ss-btn ss-btn-primary" onclick="scoutSearchBid()">Send Bid</button>'+
        '<button class="ss-btn ss-btn-ghost" onclick="scoutSearchLoan()">Request Loan</button>'+
        '<button class="ss-btn ss-btn-ghost" onclick="scoutSearchShortlist()">Shortlist</button>'+
      '</div>'+
    '</div>';
}

function scoutSearchViewProfile(){
  var p = ssResults[ssSelectedIdx];
  if(p && typeof openPlayerInfo === 'function') openPlayerInfo(p);
}
function scoutSearchBid(){
  var p = ssResults[ssSelectedIdx];
  if(!p) return;
  if(typeof tmSelectedPlayer !== 'undefined') tmSelectedPlayer = p;
  if(typeof openBidPopup === 'function') openBidPopup();
}
function scoutSearchLoan(){
  var p = ssResults[ssSelectedIdx];
  if(p && typeof requestPlayerLoan === 'function') requestPlayerLoan(p);
}
function scoutSearchShortlist(){
  var p = ssResults[ssSelectedIdx];
  if(!p) return;
  if(typeof tmShortlist !== 'undefined'){
    var dKey = (typeof fbPlayerKey === 'function') ? fbPlayerKey(p) : p.n;
    if(tmShortlist.some(function(x){ return ((typeof fbPlayerKey === 'function') ? fbPlayerKey(x) : x.n) === dKey; })){ showToast('Already on shortlist'); return; }
    tmShortlist.push(p);
    showToast(p.n.split(' ').slice(-1)[0]+' added to shortlist');
  }
}
window.scoutSearchViewProfile = scoutSearchViewProfile;
window.scoutSearchBid = scoutSearchBid;
window.scoutSearchLoan = scoutSearchLoan;
window.scoutSearchShortlist = scoutSearchShortlist;
