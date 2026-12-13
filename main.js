/* ═══════════════════════════════════════
   main.js — Core App, Navigation, Home
   Footblend Manager
═══════════════════════════════════════ */

/* ─── Budget helper: data.js stores "250M" strings, not numbers ─── */
function parseBudgetStr(val){
  if(typeof val==='number') return val;
  if(typeof val!=='string') return 0;
  var v=val.trim().toUpperCase();
  if(v.endsWith('B')) return parseFloat(v)*1000000000;
  if(v.endsWith('M')) return parseFloat(v)*1000000;
  if(v.endsWith('K')) return parseFloat(v)*1000;
  return parseFloat(v)||0;
}
function formatBudgetDisplay(val){
  var n=parseBudgetStr(val);
  if(isNaN(n)||n===0) return (val||'--');
  if(n>=1000000000) return 'EUR '+(n/1000000000).toFixed(1)+'B';
  if(n>=1000000)    return 'EUR '+(n/1000000).toFixed(0)+'M';
  if(n>=1000)       return 'EUR '+(n/1000).toFixed(0)+'K';
  return 'EUR '+n;
}

/* ─── Global state ─── */
var selLeague = null;
var selClub   = null;
var lcardEls  = {};
var managerProfile = {
  name: "",
  nationality: "",
  age: 40,
  rating: 60,
  history: { wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 },
  trophies: [],
  security: "Stable", // "Excellent", "Secure", "Stable", "Under Pressure", "Board Alert"
  rumors: []
};

/* ─── Screen transitions ─── */
function showScreen(id){
  clearTimeout(holdTimer);
  killGhost();
  var next = document.getElementById(id);
  document.querySelectorAll('.screen').forEach(function(s){
    if(s.classList.contains('active') && s!==next){
      s.classList.add('exit');
      setTimeout(function(){s.classList.remove('active');s.classList.remove('exit');},350);
    }
  });
  setTimeout(function(){
    next.style.display='flex';
    next.offsetHeight;
    next.classList.add('active');
  },60);
}

/* ─── Click sound ─── */
function playClick(){
  try{
    var a=new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3");
    a.volume=0.1; a.play().catch(function(){});
  }catch(e){}
}

/* ─── Toast notification ─── */
var toastTimer = null;
function showToast(msg){
  var t = document.getElementById('toast');
  if(!t){
    t = document.createElement('div');
    t.id = 'toast';
    t.style.cssText = 'position:fixed;bottom:55px;left:50%;transform:translateX(-50%) translateY(10px);background:rgba(15,20,32,0.95);border:1px solid rgba(59,130,246,0.3);color:#eef2ff;font-size:12px;font-weight:700;letter-spacing:1px;padding:8px 18px;border-radius:10px;z-index:9999;opacity:0;transition:opacity .25s,transform .25s;backdrop-filter:blur(10px);pointer-events:none;white-space:nowrap;';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  t.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){
    t.style.opacity = '0';
    t.style.transform = 'translateX(-50%) translateY(10px)';
  },2200);
}

/* ─── Loading bar ─── */
var loadMsgs = ['Initialising...','Loading squads...','Building tactics...','Almost ready...'];
function runLoader(cb){
  var fill   = document.getElementById('loadFill');
  var status = document.getElementById('loadStatus');
  var pct=0, step=0;
  fill.style.width='0%';
  var iv = setInterval(function(){
    pct += Math.random()*10+5;
    if(pct>=100){ pct=100; clearInterval(iv); setTimeout(cb,250); }
    fill.style.width = pct+'%';
    status.textContent = loadMsgs[Math.min(step,loadMsgs.length-1)];
    if(pct>25*step) step++;
  },90);
}

/* ─── Start screen ─── */
document.getElementById('startScreen').addEventListener('click',function(){
  showScreen('loadingScreen');
  runLoader(function(){ showScreen('modeSelectScreen'); });
});

/* ═══════════════════════════════════════
   CLUB SELECT — country → league → club
═══════════════════════════════════════ */

/* League keys are permanent CSV IDs; sponsorship is display-only. */
var CS_LEAGUE_DISPLAY = {};
CS_LEAGUE_DISPLAY[fbLegacyLeagueId('La Liga')] = 'La Liga EA Sports';
var CS_DEFAULT = { country:'Spain', league:fbLegacyLeagueId('La Liga'), club:'Real Madrid' };

var csClubList    = [];
var csClubIndex   = 0;
var csCountries   = [];
var csCountryIndex= 0;
var csLeagueList  = [];
var csLeagueIndex = 0;

function csLeagueLabel(id){ return CS_LEAGUE_DISPLAY[id] || fbLeagueLabel(id); }
function csLeagueCountry(league){ return league.country || 'Unspecified'; }

function csCountriesList(){
  var seen = {}, out = [];
  for(var ln in LEAGUES){
    var c = csLeagueCountry(LEAGUES[ln]);
    if(!seen[c]){ seen[c] = true; out.push(c); }
  }
  return out.sort();
}

function csLeaguesForCountry(country){
  var out = [];
  for(var ln in LEAGUES){ if(csLeagueCountry(LEAGUES[ln]) === country) out.push(ln); }
  return out.sort(function(a,b){ return csLeagueLabel(a).localeCompare(csLeagueLabel(b)) || a-b; });
}

function csCurrentCountry(){ return csCountries[csCountryIndex] || ''; }

/* Career setup entry point — opens with Spain → La Liga → Real Madrid. */
function openClubSelection(){
  csCountries = csCountriesList();
  var ci = csCountries.indexOf(CS_DEFAULT.country);
  csCountryIndex = ci > -1 ? ci : 0;
  csLeagueList = csLeaguesForCountry(csCurrentCountry());
  var li = csLeagueList.indexOf(CS_DEFAULT.league);
  csLeagueIndex = li > -1 ? li : 0;
  selLeague = csLeagueList[csLeagueIndex] || null;
  loadClubList(selLeague === CS_DEFAULT.league ? CS_DEFAULT.club : null);
  showScreen('clubScreen');
}

/* Rebuild the club list for selLeague; preferred club wins when present. */
function loadClubList(preferredClub){
  var L = LEAGUES[selLeague];
  csClubList = (L && L.clubs) ? L.clubs : [];
  csClubIndex = 0;
  if(preferredClub){
    var p = -1;
    for(var i=0;i<csClubList.length;i++){ if(csClubList[i].name === preferredClub){ p = i; break; } }
    if(p > -1) csClubIndex = p;
  }
  selClub = csClubList[csClubIndex] || null;
  _renderClubCard(csClubIndex);
}

/* Country changes → leagues of that country → first club of the first league. */
function csCycleCountry(dir){
  if(csCountries.length === 0) return;
  csCountryIndex = (csCountryIndex + dir + csCountries.length) % csCountries.length;
  csLeagueList = csLeaguesForCountry(csCurrentCountry());
  csLeagueIndex = 0;
  selLeague = csLeagueList[0] || null;
  loadClubList(null);
  playClick();
}

/* League changes → clubs of that league. */
function csCycleLeague(dir){
  if(csLeagueList.length === 0) return;
  csLeagueIndex = (csLeagueIndex + dir + csLeagueList.length) % csLeagueList.length;
  selLeague = csLeagueList[csLeagueIndex];
  loadClubList(null);
  playClick();
}

function csCycleClub(dir){
  if(csClubList.length === 0) return;
  csClubIndex = (csClubIndex + dir + csClubList.length) % csClubList.length;
  selClub = csClubList[csClubIndex];
  _renderClubCard(csClubIndex);
  playClick();
}

/* Legacy entry point kept for older callers. */
function buildClubs(lname){
  var league = fbGetLeague(lname);
  if(!league) return;
  var leagueId = String(league.id);
  csCountries = csCountriesList();
  csCountryIndex = Math.max(0, csCountries.indexOf(csLeagueCountry(league)));
  csLeagueList = csLeaguesForCountry(csCurrentCountry());
  csLeagueIndex = Math.max(0, csLeagueList.indexOf(leagueId));
  selLeague = leagueId;
  loadClubList(null);
}

function backFromClubSelect(){
  playClick();
  showScreen('managerProfileScreen');
}


/* ─── Club kits (0.2.17, blended into main.js) ─── */
var FB_KITS={"Manchester City":[0x6CABDD,0xFFFFFF,"sash"],"Arsenal":[0xEF0107,0xFFFFFF,"sleeves"],"Liverpool":[0xC8102E,0xFFFFFF,"plain"],"Chelsea":[0x034694,0xFFFFFF,"plain"],"Man Utd":[0xDA291C,0xFFFFFF,"sleeves"],"Spurs":[0xFFFFFF,0x132257,"plain"],"Newcastle Utd":[0x111111,0xFFFFFF,"stripes"],"Aston Villa":[0x670E36,0x95BFE5,"plain"],"Brighton":[0x0067B2,0xFFFFFF,"stripes"],"West Ham":[0x7A263A,0x1BB1E7,"sleeves"],"Wolves":[0xFDB913,0x000000,"plain"],"Everton":[0x003399,0xFFFFFF,"plain"],"Crystal Palace":[0x1B458F,0xC4122E,"stripes"],"Fulham":[0x111111,0xFFFFFF,"plain"],"Brentford":[0xE30613,0xFFFFFF,"stripes"],"AFC Bournemouth":[0xB50E12,0x111111,"stripes"],"Nott'm Forest":[0xDD0000,0xFFFFFF,"plain"],"Ipswich":[0x3A64A3,0xFFFFFF,"plain"],"Leicester City":[0x003090,0xFFFFFF,"plain"],"Southampton":[0xD71920,0xFFFFFF,"stripes"],"Real Madrid":[0xFFFFFF,0xFEBE10,"plain"],"FC Barcelona":[0xA50044,0x004D98,"stripes"],"Atlético de Madrid":[0xCB3524,0xFFFFFF,"stripes"],"Sevilla FC":[0xFFFFFF,0xF30B0B,"plain"],"Valencia CF":[0xFFFFFF,0x111111,"plain"],"Villarreal CF":[0xFFE667,0x004B82,"plain"],"Real Sociedad":[0x0067B1,0xFFFFFF,"plain"],"Real Betis":[0x00954C,0xFFFFFF,"stripes"],"Athletic Club":[0xEE2520,0xFFFFFF,"stripes"],"Getafe CF":[0x005187,0xFFFFFF,"plain"],"RCD Mallorca":[0xE20613,0x111111,"plain"],"CA Osasuna":[0xD00027,0x001F5B,"plain"],"RC Celta":[0x8AC3EE,0xFFFFFF,"plain"],"Girona FC":[0xCD2534,0xFFFFFF,"stripes"],"UD Las Palmas":[0xFFD100,0x00582F,"plain"],"D. Alavés":[0x009FDA,0xFFFFFF,"plain"],"Rayo Vallecano":[0xFFFFFF,0xE30613,"sash"],"RCD Espanyol":[0x126EE3,0xFFFFFF,"plain"],"R. Valladolid CF":[0x6C0D84,0xFFFFFF,"stripes"],"CD Leganés":[0x0055A4,0xFFFFFF,"plain"],"Lombardia FC":[0xFB090B,0x111111,"stripes"],"Milano FC":[0x111111,0xFB090B,"stripes"],"Juventus":[0x111111,0xFFFFFF,"stripes"],"SSC Napoli":[0x12A0D7,0xFFFFFF,"plain"],"AS Roma":[0x8E1F2F,0xF0BC42,"plain"],"Latium":[0x87D8F7,0xFFFFFF,"plain"],"Bergamo Calcio":[0x1E71B8,0x111111,"plain"],"Fiorentina":[0x582C83,0xFFFFFF,"plain"],"Torino":[0x6E1E26,0xFFFFFF,"plain"],"Bologna":[0x9B1B30,0x002A5C,"stripes"],"Udinese":[0x111111,0xFFFFFF,"stripes"],"Como":[0x1B4F9C,0xFFFFFF,"plain"],"Monza":[0xDB0433,0xFFFFFF,"plain"],"Genoa":[0x00285E,0xB31942,"plain"],"Cagliari":[0x7A1F2B,0x002A5C,"plain"],"Lecce":[0xFFED00,0xA6192E,"plain"],"Empoli":[0x003DA5,0xFFFFFF,"plain"],"Parma":[0xFFF3B0,0x003DA5,"plain"],"Venezia":[0x007B5B,0xC4621E,"plain"],"Hellas Verona":[0xFFE800,0x00235D,"plain"],"FC Bayern München":[0xDC052D,0xFFFFFF,"plain"],"Leverkusen":[0xE32219,0x111111,"plain"],"Borussia Dortmund":[0xFDE100,0x111111,"plain"],"RB Leipzig":[0xFFFFFF,0xDD0741,"sleeves"],"VfB Stuttgart":[0xFFFFFF,0xE2001A,"sash"],"Frankfurt":[0xE1000F,0x111111,"plain"],"SC Freiburg":[0xE30613,0x111111,"plain"],"TSG Hoffenheim":[0x1C63B7,0xFFFFFF,"plain"],"SV Werder Bremen":[0x00883D,0xFFFFFF,"plain"],"VfL Wolfsburg":[0x65B32E,0xFFFFFF,"plain"],"M'gladbach":[0x111111,0xFFFFFF,"plain"],"Union Berlin":[0xEC0016,0xFFFFFF,"plain"],"FC Augsburg":[0xC8102E,0xFFFFFF,"plain"],"1. FSV Mainz 05":[0xE2001A,0xFFFFFF,"plain"],"Heidenheim":[0xE30613,0x002B5C,"plain"],"FC St. Pauli":[0x6E4634,0xFFFFFF,"plain"],"VfL Bochum 1848":[0x002B5C,0xFFFFFF,"plain"],"Paris SG":[0x004170,0xEE1C5A,"plain"],"AS Monaco":[0xE63312,0xFFFFFF,"plain"],"OM":[0x2FAEE0,0xFFFFFF,"plain"],"LOSC Lille":[0x24216F,0xE01E13,"plain"],"OGC Nice":[0x111111,0xE30613,"stripes"],"OL":[0x1B3A8F,0xDA0012,"plain"],"Stade Rennais FC":[0xE2001A,0x111111,"plain"],"Stade Brestois 29":[0xFFFFFF,0xDA291C,"plain"],"RC Lens":[0xF2A900,0xDA0012,"stripes"],"Strasbourg":[0x0067B2,0xFFFFFF,"plain"],"FC Nantes":[0xFFF200,0x007A33,"plain"],"Stade de Reims":[0xC8102E,0xFFFFFF,"plain"],"Toulouse FC":[0x6A2077,0xFFFFFF,"plain"],"Montpellier":[0x335B9E,0xF2A900,"plain"],"Havre AC":[0x009FE3,0x001F5B,"plain"],"AJ Auxerre":[0xFFFFFF,0x004B9B,"plain"],"AS Saint-Étienne":[0x009444,0xFFFFFF,"plain"],"Angers SCO":[0x111111,0xFFFFFF,"plain"]};
function fbHex(n){return "#"+("000000"+n.toString(16)).slice(-6);}
function fbKitSVG(name){
  var k=FB_KITS[fbLegacyClubName(name)]; if(!k){var hh=0;for(var i=0;i<(name||"").length;i++)hh=(h*31+name.charCodeAt(i))%360; k=[(hh<<16)|(120<<8)|200,0xFFFFFF,"plain"];}
  var p=fbHex(k[0]),s=fbHex(k[1]),st=k[2]||"plain",dec="";
  if(st==="stripes"){for(var j=0;j<4;j++)dec+='<rect x="'+(38+j*52)+'" y="16" width="20" height="152" fill="'+s+'"/>';}
  else if(st==="sash"){dec='<polygon points="24,16 100,16 204,168 132,168" fill="'+s+'"/>';}
  else if(st==="sleeves"){dec='<rect x="10" y="28" width="46" height="34" fill="'+s+'"/><rect x="224" y="28" width="46" height="34" fill="'+s+'"/>';}
  var ini=(name||"?").split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w[0];}).join("").toUpperCase();
  return '<svg viewBox="0 0 280 200" class="fb-kit-svg" role="img" aria-label="'+(name||"")+' kit"><path d="M92 14 L52 30 L8 66 L46 96 L58 82 L58 186 L222 186 L222 82 L234 96 L272 66 L228 30 L188 14 Q140 44 92 14 Z" fill="'+p+'" stroke="rgba(255,255,255,.55)" stroke-width="2"/>'+dec+'<circle cx="140" cy="108" r="26" fill="rgba(0,0,0,.32)" stroke="rgba(255,255,255,.7)" stroke-width="1.5"/><text x="140" y="117" text-anchor="middle" font-size="19" font-weight="900" fill="#fff" font-family="Arial,sans-serif">'+ini+'</text></svg>';
}
function fbRenderClubKit(){var host=document.getElementById("csKitHost"); if(!host||typeof selClub==="undefined"||!selClub)return; host.innerHTML=fbKitSVG(selClub.name)+'<div class="fb-kit-name">'+selClub.name+'</div>';}
window.fbRenderClubKit=fbRenderClubKit; window.fbKitSVG=fbKitSVG;

/* Club crest generated from the same stable kit palette — keeps branding per club. */
function fbClubCrest(name){
  var k = FB_KITS[fbLegacyClubName(name)];
  if(!k){
    var hh = 0; for(var i=0;i<(name||'').length;i++) hh = (hh*31 + name.charCodeAt(i)) % 360;
    k = [fbHsl(hh,55,42), 0xFFFFFF, 'plain'];
  }
  var p = typeof k[0] === 'number' ? fbHex(k[0]) : k[0];
  var s = typeof k[1] === 'number' ? fbHex(k[1]) : k[1];
  var ini = (name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(function(w){return w[0];}).join('').toUpperCase();
  return '<svg viewBox="0 0 120 140" class="cs-crest-svg" role="img" aria-label="'+(name||'')+' crest">'+
    '<path d="M60 4 L110 20 L110 72 Q110 116 60 136 Q10 116 10 72 L10 20 Z" fill="'+p+'" stroke="rgba(255,255,255,.75)" stroke-width="3"/>'+
    '<path d="M60 14 L100 27 L100 71 Q100 107 60 124 Q20 107 20 71 L20 27 Z" fill="none" stroke="'+s+'" stroke-width="2" opacity=".9"/>'+
    '<circle cx="60" cy="66" r="26" fill="rgba(6,16,20,.35)" stroke="rgba(255,255,255,.65)" stroke-width="2"/>'+
    '<text x="60" y="75" text-anchor="middle" font-size="20" font-weight="900" fill="#fff" font-family="Arial,sans-serif">'+ini+'</text>'+
    '</svg>';
}
function fbHsl(h,s,l){
  s/=100; l/=100;
  var c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2, r=0,g=0,b=0;
  if(h<60){r=c;g=x;} else if(h<120){r=x;g=c;} else if(h<180){g=c;b=x;}
  else if(h<240){g=x;b=c;} else if(h<300){r=x;b=c;} else {r=c;b=x;}
  return ((Math.round((r+m)*255)<<16) | (Math.round((g+m)*255)<<8) | Math.round((b+m)*255));
}
window.fbClubCrest = fbClubCrest;

/* ─── Shared pitch artwork (one design for every screen) ───
   The same surface + markings are injected into Team Management,
   Tactics, Assignments, Match Preview, Lineup and the formation
   preview. Percent/aspect-ratio based, so it scales to any panel
   without stretching or cropping. */
function fbPitchArtHTML(){
  return '<div class="fb-pitch-surface" aria-hidden="true"></div>'+
         '<svg class="fb-pitch-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+
           '<polygon points="24,0 76,0 100,100 0,100" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="1.5" vector-effect="non-scaling-stroke"/>'+
         '</svg>'+
         '<div class="fb-pitch-lines" aria-hidden="true"><i class="fb-pitch-half"></i></div>';
}
window.fbPitchArtHTML = fbPitchArtHTML;

function _renderClubCard(idx){
  var club  = csClubList[idx];
  if(!club) return;
  var extra = club.extra || ((typeof CLUB_EXTRA !== 'undefined' && CLUB_EXTRA[club.name]) ? CLUB_EXTRA[club.name] : {});

  _setText('csClubName',   club.name);
  _setText('csClubLeague', csLeagueLabel(selLeague||''));
  _setText('csRatingBadge', club.rating);
  _setText('csCounter',    (idx+1)+' / '+csClubList.length);

  /* Country + league components stay in sync with the club shown. */
  _setText('csCountryName',    csCurrentCountry());
  _setText('csCountryCounter', (csCountryIndex+1)+' / '+Math.max(1,csCountries.length));
  _setText('csLeagueBoxName',  csLeagueLabel(selLeague||''));
  _setText('csLeagueCounter',  (csLeagueIndex+1)+' / '+Math.max(1,csLeagueList.length));
  var topLabel = document.getElementById('csLeagueName');
  if(topLabel) topLabel.textContent = csLeagueLabel(selLeague||'') + (csCurrentCountry() ? ' · '+csCurrentCountry() : '');

  var crestHost = document.getElementById('csCrestHost');
  if(crestHost) crestHost.innerHTML = fbClubCrest(club.name);

  var r = club.rating||70;
  var stars = r>=85?'&#9733;&#9733;&#9733;&#9733;&#9733;'
            : r>=80?'&#9733;&#9733;&#9733;&#9733;&#9734;'
            : r>=75?'&#9733;&#9733;&#9733;&#9734;&#9734;'
            : r>=70?'&#9733;&#9733;&#9734;&#9734;&#9734;'
            :       '&#9733;&#9734;&#9734;&#9734;&#9734;';
  var stEl = document.getElementById('csStars');
  if(stEl) stEl.innerHTML = stars;

  _setText('csStadiumName', extra.stadium || club.stadium || '--');
  _setText('csFounded',     extra.founded    !== undefined ? extra.founded    : '--');
  _setText('csDomLeagues',  extra.domLeagues !== undefined ? extra.domLeagues : '--');
  _setText('csDomCups',     extra.domCups    !== undefined ? extra.domCups    : '--');
  _setText('csUcl',         extra.ucl        !== undefined ? extra.ucl        : '--');
  _setText('csWorth',       extra.worth  || '--');
  _setText('csBudgetVal',   formatBudgetDisplay(club.budget));
  _setText('csBoardExp',    extra.boardExp || '--');

  _setAttr('csFanbase',   extra.fanbase   || '--');
  _setAttr('csYouth',     extra.youth     || '--');
  _setAttr('csFinancial', extra.financial || '--');
  try{ fbRenderClubKit(); }catch(e){}
}

function _setText(id, val){
  var el = document.getElementById(id); if(el) el.textContent = val;
}
function _setAttr(id, val){
  var el = document.getElementById(id); if(!el) return;
  el.textContent = val;
  var cls = val==='Very High'?'cs-attr-very-high':val==='High'?'cs-attr-high':val==='Low'?'cs-attr-low':val==='Very Low'?'cs-attr-very-low':'cs-attr-medium';
  el.className = 'cs-attr-val '+cls;
}

/* Legacy stubs */
function pickClub(club, lname, tabEl){ selClub = club; }

function confirmClub(){
  if(!selClub) return;
  playClick();
  loadHome();
}

/* ═══════════════════════════════════════
   HOME SCREEN
═══════════════════════════════════════ */

function loadHome(){
  // Reset table and re-init fresh for this career
  leagueTable = {};
  leagueTableInitDone = false;
  matchDay = 1;

  // Reset manager career stats for new game
  if(typeof managerProfile !== 'undefined'){
    managerProfile.rating = 60;
    managerProfile.security = "Stable";
    managerProfile.history = { wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
    managerProfile.trophies = [];
    managerProfile.rumors = [];
    generateManagerRumors();
  }

  // Pre-populate sqLineup so match engine has players immediately
  var clubPlayers = getClubPlayers(selClub.name);
  clubPlayers.sort(function(a,b){ return b.ovr - a.ovr; });
  fillLineup(clubPlayers);

  // Init league table NOW so all clubs exist before first match runs
  initLeagueTable();

  // Generate season-long schedule (league and UCL matches)
  generateSeasonSchedule();
  activeCalMonth = "August";

  // Init Youth Academy systems (scout pool, youth tournament)
  if(typeof academyCareerInit === 'function') academyCareerInit();

  var hManagerEl = document.getElementById('hManagerName');
  if(hManagerEl) hManagerEl.textContent = "Coach " + managerProfile.name;
  document.getElementById('hLeagueName').textContent = csLeagueLabel(selLeague)+' - '+csLeagueCountry(LEAGUES[selLeague] || {});
  // FIX: budget is stored as "250M" string in data.js — parse before displaying
  var hBudgetEl = document.getElementById('hBudget');
  if(hBudgetEl) hBudgetEl.textContent = formatBudgetDisplay(selClub.budget);
  var hOvrEl = document.getElementById('hOvr');
  if(hOvrEl) hOvrEl.textContent = selClub.rating;
  document.getElementById('hOvrBig').textContent     = selClub.rating;
  updateNextMatchDisplay();
  showScreen('homeScreen');
}

function updateNextMatchDisplay(){
  if (typeof seasonSchedule === 'undefined' || !seasonSchedule || !selClub || !selLeague) return;
  var totalRounds = getMaxRounds();
  if (matchDay < 1 || matchDay > totalRounds) {
    document.getElementById('hNextMatchTitle').textContent = "Season Finished";
    document.getElementById('hNextMatchSub').textContent   = "All matches played";
    return;
  }
  var f = seasonSchedule.find(function(item) {
    return item.type === 'league' && item.round === matchDay && (item.home === selClub.name || item.away === selClub.name);
  });
  if (!f) return;
  
  var oppName = (f.home === selClub.name) ? f.away : f.home;
  var venueText = (f.home === selClub.name) ? "Home" : "Away";
  document.getElementById('hNextMatchTitle').textContent = selClub.name + ' vs ' + oppName + ' (' + venueText + ')';
  document.getElementById('hNextMatchSub').textContent   = selLeague + ' - Matchday ' + matchDay + ' \u2022 ' + f.month + ' ' + f.day;
}

/* ── Home nav: switch content area without leaving home screen ── */
function homeNavTap(section){
  playClick();
  /* Hide all content panes */
  document.querySelectorAll('.home-content').forEach(function(el){
    el.classList.remove('active');
  });
  /* Remove active from all nav items */
  document.querySelectorAll('.hf-nav-item').forEach(function(el){
    el.classList.remove('active-nav');
  });
  /* Show selected pane */
  var pane = document.getElementById('hContent-'+section);
  if(pane) pane.classList.add('active');
  var nav = document.getElementById('hNav-'+section);
  if(nav) nav.classList.add('active-nav');
}

function homeTap(id){
  playClick();
  if(id==='squad')       { buildSquadScreen();    showScreen('squadScreen');       return; }
  if(id==='training')    { buildTrainingScreen(); showScreen('trainingScreen');    return; }
  if(id==='nextmatch')   { openMatch(); return; }
  if(id==='table')       { buildLeagueTable();    showScreen('leagueTableScreen'); return; }
  if(id==='transfers')   { openTransferScreen(); return; }
  if(id==='finances')    { if(typeof openOfficeFinances==='function') openOfficeFinances(); return; }
  if(id==='match')       { openMatch(); return; }
  if(id==='teamManagement'){ openTeamManagementScreen(); return; }
  if(id==='media')         { openMediaScreen();          return; }
}

/* ════════════════════════════════════════════
   PLAYER GROWTH & POTENTIAL SYSTEM
   - Hidden potential generated per player
   - Young (≤23) → can grow toward potential
   - Peak (24–29) → stable or tiny growth
   - Declining (30+) → slow stat decay
   - Growth happens after each match
════════════════════════════════════════════ */
var playerPotentials = {}; // cache: playerName → potential OVR

/* Calculate potential once and cache it */
function getPlayerPotential(player){
  var potKey = (typeof fbPlayerKey === 'function') ? fbPlayerKey(player) : player.n;
  if(playerPotentials[potKey] !== undefined) return playerPotentials[potKey];
  if(playerPotentials[player.n] !== undefined && String(potKey).indexOf('fc26:') !== 0){
    return playerPotentials[player.n];
  }

  // Imported FC26 players keep their source potential — never invent it.
  var srcPot = (typeof fbFinite === 'function') ? fbFinite(player.pot, null) : null;
  if(srcPot !== null){ playerPotentials[potKey] = srcPot; return srcPot; }

  var ovr = player.ovr || 70;
  var age = player.age || 25;
  var pot;

  if(age <= 17){
    // Wonderkids — huge ceiling
    pot = Math.min(99, ovr + 12 + Math.floor(Math.random()*8));
  } else if(age <= 19){
    pot = Math.min(99, ovr + 8  + Math.floor(Math.random()*7));
  } else if(age <= 21){
    pot = Math.min(99, ovr + 5  + Math.floor(Math.random()*6));
  } else if(age <= 23){
    pot = Math.min(99, ovr + 3  + Math.floor(Math.random()*5));
  } else if(age <= 26){
    // Peak years — potential ≈ current (tiny upside)
    pot = Math.min(99, ovr + 1  + Math.floor(Math.random()*3));
  } else if(age <= 29){
    // Mature — potential = current
    pot = ovr;
  } else if(age <= 32){
    // Starting to decline
    pot = Math.max(50, ovr - 1 - Math.floor(Math.random()*2));
  } else {
    // Veteran — decline faster
    pot = Math.max(50, ovr - 2 - Math.floor(Math.random()*3));
  }

  playerPotentials[potKey] = pot;
  return pot;
}

/* Apply match growth / decline to your squad players.
   Called automatically after each match. */
function applyPlayerGrowthAfterMatch(matchRatings){
  if(!sqLineup || !sqBench) return;

  var ratingsMap = {};
  if(matchRatings && matchRatings.forEach){
    matchRatings.forEach(function(r){
      if(r.playerKey) ratingsMap[r.playerKey] = r.rating;
      if(r.fullName) ratingsMap[r.fullName] = r.rating; // legacy fallback only
    });
  }

  var allMyPlayers = [];
  var slotKeys = Object.keys(sqLineup);
  slotKeys.forEach(function(sk){ if(sqLineup[sk]) allMyPlayers.push(sqLineup[sk]); });
  sqBench.forEach(function(p){ if(p) allMyPlayers.push(p); });

  allMyPlayers.forEach(function(player){
    var playerKey = (typeof fbPlayerKey === 'function') ? fbPlayerKey(player) : player.n;
    var pot = getPlayerPotential(player);
    var age = player.age || 25;
    var stats = (typeof trPlayerStats!=='undefined'&&trPlayerStats&&(trPlayerStats[playerKey]||trPlayerStats[player.n]))
               ? (trPlayerStats[playerKey]||trPlayerStats[player.n])
               : null;

    var target = stats || player;
    var curOvr = target.ovr || player.ovr || 70;

    // Dynamic Potential adjustments based on performance and playtime
    var played = false;
    var rating = null;
    var keys = Object.keys(sqLineup);
    for(var i=0; i<keys.length; i++){
      var xiPl = sqLineup[keys[i]];
      if(xiPl && ((typeof fbPlayerKey === 'function' && fbPlayerKey(xiPl) === playerKey) || xiPl === player)){
        played = true;
        rating = ratingsMap[playerKey] !== undefined ? ratingsMap[playerKey] : (ratingsMap[player.n] || 6.0);
        break;
      }
    }
    
    if(played){
      if(rating >= 7.8){
        pot = Math.min(99, pot + 1);
      } else if(rating < 6.0){
        pot = Math.max(curOvr, pot - 1);
      }
    } else if(age <= 23) {
      if(Math.random() < 0.05){
        pot = Math.max(curOvr, pot - 1);
      }
    }
    playerPotentials[playerKey] = pot;

    if(age <= 23 && curOvr < pot){
      // Young players: 30% chance of +1 OVR per match when below potential
      if(Math.random() < 0.30){
        if(stats) stats.ovr = Math.min(pot, curOvr + 1);
        else player.ovr = Math.min(pot, curOvr + 1);
        // Also bump a random key stat slightly
        var keys_stat = ['pac','sho','pas','dri','phy'];
        var k = keys_stat[Math.floor(Math.random()*keys_stat.length)];
        if(stats) stats[k] = Math.min(99, (stats[k]||player[k]||70)+1);
        else if(player[k]) player[k] = Math.min(99, player[k]+1);
      }
    } else if(age >= 30 && curOvr > pot){
      // Older players: 15% chance of -1 OVR per match
      if(Math.random() < 0.15){
        if(stats) stats.ovr = Math.max(pot, curOvr - 1);
        else player.ovr = Math.max(pot, curOvr - 1);
      }
    }

    if(Math.random() < 0.026){ // ~1/38 chance per match = 1 per season
      player.age = (player.age||25) + 1;
      delete playerPotentials[playerKey];
      delete playerPotentials[player.n];
      getPlayerPotential(player);
    }
  });

  // AI background player growth simulation
  if(typeof PLAYERS !== 'undefined'){
    for(var k=0; k<15; k++){
      var randPl = PLAYERS[Math.floor(Math.random() * PLAYERS.length)];
      if(randPl.tm === selClub.name) continue;
      
      var plPot = getPlayerPotential(randPl);
      var plAge = randPl.age || 25;
      
      if(plAge <= 23 && randPl.ovr < plPot){
        if(Math.random() < 0.20){
          randPl.ovr = Math.min(plPot, randPl.ovr + 1);
        }
      } else if(plAge >= 30 && randPl.ovr > plPot){
        if(Math.random() < 0.10){
          randPl.ovr = Math.max(plPot, randPl.ovr - 1);
        }
      }
      
      if(Math.random() < 0.026){
        randPl.age = (randPl.age || 25) + 1;
        delete playerPotentials[randPl.n];
        getPlayerPotential(randPl);
      }
    }
  }
}

/* ═══════════════════════════════════════
   PLAYER INFO SCREEN
   Separate full screen, centered card
   Slide: Info pane ↔ Stats pane
   Shows potential bar prominently
═══════════════════════════════════════ */
var piCurrentPlayer = null;

function openPlayerInfo(player){
  if(!player){ showToast('No player selected!'); return; }
  piCurrentPlayer = player;

  var piKey = (typeof fbCondKey === 'function') ? fbCondKey(player) : player.n;
  if(typeof trPlayerCondition !== 'undefined' && !trPlayerCondition[piKey]){
    trPlayerCondition[piKey] = {
      fitness: 75+Math.floor(Math.random()*20),
      morale: 'Happy', moraleColor: '#0ea872',
      injured: false, injuryType: null, injuryDaysLeft: 0
    };
  }
  var c = trPlayerCondition[piKey];
  var s = (typeof trPlayerStats!=='undefined'&&trPlayerStats&&(trPlayerStats[piKey]||trPlayerStats[player.n]))?(trPlayerStats[piKey]||trPlayerStats[player.n]):null;

  var fitness     = c.fitness;
  var morale      = c.morale || 'Good';
  var moraleColor = c.moraleColor || '#0ea872';
  var isInjured   = c.injured;
  var fitCol      = fitness>=85?'#0ea872':fitness>=65?'#e8a020':'#e84040';

  // Use live trained stats if available, otherwise base player stats
  var pac = (s&&s.pac)||player.pac||0;
  var sho = (s&&s.sho)||player.sho||0;
  var pas = (s&&s.pas)||player.pas||0;
  var dri = (s&&s.dri)||player.dri||0;
  var def = (s&&s.def)||(player['def_']!==undefined?player['def_']:(player.def||0));
  var phy = (s&&s.phy)||player.phy||0;
  var ovr = (s&&s.ovr)||player.ovr||0;

  var pot = getPlayerPotential(player);

  var mv  = (typeof calcMarketValue==='function')  ? calcMarketValue(player)        : 0;
  var rc  = (typeof calcReleaseClause==='function') ? calcReleaseClause(player, mv) : 0;
  var fmv = (typeof formatVal==='function')         ? formatVal(mv)                 : '--';
  var frc = (typeof formatVal==='function')         ? formatVal(rc)                 : '--';

  /* ── Hero ── */
  document.getElementById('piOvr').textContent   = ovr;
  document.getElementById('piName').textContent  = player.n;
  document.getElementById('piPos').textContent   = player.pos;
  document.getElementById('piClub').textContent  = (player.tm||'Free Agent')+' · Age '+(player.age||'--');

  /* ── Injury ── */
  var injEl = document.getElementById('piInjuryBanner');
  if(isInjured && c){
    injEl.textContent   = (c.injuryType||'Injured')+' &middot; '+(c.injuryDaysLeft||'?')+'d remaining';
    injEl.style.display = 'block';
  } else {
    injEl.style.display = 'none';
  }

  /* ── Potential bar ── */
  var potPct    = Math.round((pot / 99) * 100);
  var ovrPct    = Math.round((ovr / 99) * 100);
  var potDiff   = pot - ovr;
  var potColor  = potDiff > 5  ? '#0ea872'    // high potential
                : potDiff > 0  ? '#e8a020'    // small upside
                : potDiff === 0? '#c8d6f0'    // peak
                               : '#e84040';   // declining
  var potLabel  = potDiff > 5  ? 'High Potential'
                : potDiff > 0  ? 'Room to Grow'
                : potDiff === 0? 'At Peak'
                               : 'In Decline';
  var potHTML =
    '<div class="pi-section-title">Potential</div>'+
    '<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px;">'+
      '<div style="font-size:18px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:'+potColor+';">'+pot+'</div>'+
      '<div style="flex:1;">'+
        '<div style="height:5px;background:rgba(255,255,255,0.05);border-radius:3px;overflow:hidden;position:relative;">'+
          '<div style="position:absolute;height:100%;width:'+ovrPct+'%;background:#c8d6f0;border-radius:3px;"></div>'+
          (pot>ovr?'<div style="position:absolute;height:100%;left:'+ovrPct+'%;width:'+(potPct-ovrPct)+'%;background:'+potColor+';opacity:0.4;border-radius:3px;"></div>':'')+
        '</div>'+
      '</div>'+
      '<div style="font-size:8px;color:'+potColor+';font-weight:700;white-space:nowrap;">'+potLabel+'</div>'+
    '</div>';

  /* ── Form dots ── */
  var formDots = '<div class="pi-form-dots">';
  for(var i=0;i<5;i++){
    var r=Math.random(), res=r<0.5?'W':r<0.75?'D':'L';
    var col=res==='W'?'#0ea872':res==='D'?'#e8a020':'#e84040';
    formDots+='<div style="width:15px;height:15px;border-radius:50%;background:'+col+';display:flex;align-items:center;justify-content:center;font-size:7px;font-weight:900;color:#fff;">'+res+'</div>';
  }
  formDots += '</div>';

  /* ── Info body ── */
  function iRow(lbl, val, color){
    return '<div class="pi-info-row">'+
      '<div class="pi-info-lbl">'+lbl+'</div>'+
      '<div class="pi-info-val" style="color:'+(color||'#f0f4ff')+';">'+val+'</div>'+
    '</div>';
  }

  /* ── Season stats (real data from leaguePlayerStats) ── */
  var seasonHTML = '';
  if(typeof getPlayerSeasonStat === 'function'){
    var ss = getPlayerSeasonStat(player.n);
    seasonHTML =
      '<div class="pi-section-title">Season Stats</div>'+
      iRow('APPEARANCES', ss.apps)+
      iRow('GOALS',       ss.goals,   '#0ea872')+
      iRow('ASSISTS',     ss.assists, '#0ea872')+
      (_defPosLocal(player.pos) ? iRow('CLEAN SHEETS', ss.cleanSheets, '#34d399') : '')+
      iRow('YELLOW CARDS', ss.yellowCards, '#e8a020')+
      iRow('RED CARDS',    ss.redCards,    '#e84040')+
      iRow('AVG RATING',  ss.avgRating!==null ? ss.avgRating.toFixed(1) : '—',
           ss.avgRating!==null ? (ss.avgRating>=7.5?'#0ea872':ss.avgRating>=6.5?'#e8a020':'#e84040') : '#c8d6f0');
  }
  function _defPosLocal(pos){
    return pos==='GK'||pos==='CB'||pos==='LB'||pos==='RB'||pos==='LWB'||pos==='RWB';
  }

  document.getElementById('piInfoBody').innerHTML =
    '<div class="pi-section-title">Personal</div>'+
    iRow('NATIONALITY', player.nat||'--')+
    iRow('AGE',         player.age||'--')+
    iRow('HEIGHT',      player.ht||'--')+
    iRow('WEIGHT',      player.wt||'--')+
    iRow('PREF FOOT',   player.ft||'--')+
    seasonHTML+
    '<div class="pi-section-title">Condition</div>'+
    iRow('MORALE',  morale,        moraleColor)+
    iRow('FITNESS', fitness+'%',   fitCol)+
    iRow('STATUS',  isInjured?'Injured':(c.resting?'Resting':'Available'), isInjured?'#e84040':(c.resting?'#3b82f6':'#0ea872'))+
    '<div class="pi-fit-bar-track"><div class="pi-fit-bar-fill" style="width:'+fitness+'%;background:'+fitCol+';"></div></div>'+
    buildRecoveryCurveSVG(phy, fitness)+
    '<div class="pi-section-title">Form (last 5)</div>'+
    formDots+
    '<div class="pi-section-title">Value</div>'+
    iRow('MARKET VAL',  fmv, '#0ea872')+
    iRow('RELEASE CL.', frc, '#e8a020');

  /* ── Stats card ── */
  document.getElementById('piStatsTitle').textContent = player.n.split(' ').slice(-1)[0]+' — Attributes';

  function sBar(abbr, val){
    var col = val>=80?'#0ea872':val>=65?'#e8a020':'#e84040';
    return '<div class="pi-stat-row">'+
      '<div class="pi-stat-lbl">'+abbr+'</div>'+
      '<div class="pi-stat-bar"><div class="pi-stat-fill" style="width:'+val+'%;background:'+col+';"></div></div>'+
      '<div class="pi-stat-val">'+val+'</div>'+
    '</div>';
  }

  document.getElementById('piStatsBody').innerHTML =
    sBar('PAC', pac)+sBar('SHO', sho)+sBar('PAS', pas)+
    sBar('DRI', dri)+sBar('DEF', def)+sBar('PHY', phy)+
    '<div style="margin-top:8px;">'+potHTML+'</div>';

  document.getElementById('piValSection').innerHTML =
    '<div class="pi-value-row"><div class="pi-value-lbl">OVR</div><div class="pi-value-val" style="color:#f0f4ff;">'+ovr+'</div></div>'+
    '<div class="pi-value-row"><div class="pi-value-lbl">Potential</div><div class="pi-value-val" style="color:'+potColor+';">'+pot+'</div></div>'+
    '<div class="pi-value-row"><div class="pi-value-lbl">Market Value</div><div class="pi-value-val" style="color:#0ea872;">'+fmv+'</div></div>'+
    '<div class="pi-value-row"><div class="pi-value-lbl">Release Clause</div><div class="pi-value-val" style="color:#e8a020;">'+frc+'</div></div>';

  /* Reset stats panel to hidden, then open screen */
  piHideStats();
  
  // Refresh the Rest Player button state/styling
  var restBtn = document.getElementById('piRestBtn');
  if(restBtn){
    if(c && c.resting){
      restBtn.textContent = 'Resume Training';
      restBtn.style.background = 'linear-gradient(135deg,rgba(16,185,129,0.18),rgba(52,211,153,0.12))';
      restBtn.style.borderColor = '#10b981';
      restBtn.style.color = '#34d399';
    } else {
      restBtn.textContent = 'Rest Player';
      restBtn.style.background = 'rgba(59,130,246,0.1)';
      restBtn.style.borderColor = 'rgba(59,130,246,0.3)';
      restBtn.style.color = '#60a5fa';
    }
  }

  document.getElementById('playerInfoScreen').classList.add('open');
}

/* Slide stats card in — both cards now visible side by side */
function piShowStats(){
  document.getElementById('playerInfoScreen').classList.add('stats-open');
}

/* Slide stats card back out */
function piHideStats(){
  document.getElementById('playerInfoScreen').classList.remove('stats-open');
}

function closePlayerInfo(){
  var el = document.getElementById('playerInfoScreen');
  el.classList.remove('open');
  el.classList.remove('stats-open');
  piCurrentPlayer = null;
}

function buildRecoveryCurveSVG(phy, curFit) {
  var restPoints = [curFit];
  var benchPoints = [curFit];
  var playPoints = [curFit];

  var restRec = 20 + Math.round(phy * 0.1);
  var benchRec = 10 + Math.round(phy * 0.05);
  var playLoss = Math.round(90 * (1.5 - phy / 100) * 0.22) - 6;

  for (var i = 1; i <= 4; i++) {
    restPoints.push(Math.min(100, restPoints[i - 1] + restRec));
    benchPoints.push(Math.min(100, benchPoints[i - 1] + benchRec));
    playPoints.push(Math.max(10, playPoints[i - 1] - playLoss));
  }

  function getX(idx) { return 30 + idx * 60; }
  function getY(val) { return 110 - (val / 100) * 85; } // Y range: 25 to 110

  var restPath = "M " + restPoints.map(function(val, idx) { return getX(idx) + "," + getY(val); }).join(" L ");
  var benchPath = "M " + benchPoints.map(function(val, idx) { return getX(idx) + "," + getY(val); }).join(" L ");
  var playPath = "M " + playPoints.map(function(val, idx) { return getX(idx) + "," + getY(val); }).join(" L ");

  var svg = '<svg width="100%" height="135" viewBox="0 0 280 135" style="background:#0f172a;border-radius:8px;padding:6px;border:1px solid rgba(255,255,255,0.05);box-sizing:border-box;">';
  
  // Grid lines
  svg += '<line x1="30" y1="25" x2="270" y2="25" stroke="rgba(255,255,255,0.08)" stroke-dasharray="2,2"/>';
  svg += '<line x1="30" y1="67.5" x2="270" y2="67.5" stroke="rgba(255,255,255,0.04)" stroke-dasharray="2,2"/>';
  svg += '<line x1="30" y1="110" x2="270" y2="110" stroke="rgba(255,255,255,0.15)"/>';

  // Axes labels
  svg += '<text x="5" y="28" fill="#64748b" font-size="8" font-family="sans-serif" font-weight="bold">100%</text>';
  svg += '<text x="5" y="70" fill="#64748b" font-size="8" font-family="sans-serif" font-weight="bold">50%</text>';
  svg += '<text x="5" y="113" fill="#64748b" font-size="8" font-family="sans-serif" font-weight="bold">0%</text>';

  // X axis labels
  for(var idx=0; idx<=4; idx++) {
    var label = idx === 0 ? "Now" : "+" + idx + "M";
    svg += '<text x="' + getX(idx) + '" y="125" fill="#64748b" font-size="7" font-family="sans-serif" text-anchor="middle" font-weight="bold">' + label + '</text>';
  }

  // Draw lines
  // Playing (Red)
  svg += '<path d="' + playPath + '" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" opacity="0.5"/>';
  // Bench (Blue)
  svg += '<path d="' + benchPath + '" fill="none" stroke="#3b82f6" stroke-width="2" stroke-linecap="round" opacity="0.6"/>';
  // Resting (Green)
  svg += '<path d="' + restPath + '" fill="none" stroke="#10b981" stroke-width="2.5" stroke-linecap="round" filter="drop-shadow(0px 2px 4px rgba(16,185,129,0.35))"/>';

  // Draw dots
  restPoints.forEach(function(val, idx) {
    svg += '<circle cx="' + getX(idx) + '" cy="' + getY(val) + '" r="3.5" fill="#10b981"/>';
    if (idx === 0 || idx === 2 || idx === 4) {
      svg += '<text x="' + getX(idx) + '" y="' + (getY(val) - 7) + '" fill="#10b981" font-size="7" font-family="sans-serif" font-weight="bold" text-anchor="middle">' + val + '%</text>';
    }
  });

  playPoints.forEach(function(val, idx) {
    svg += '<circle cx="' + getX(idx) + '" cy="' + getY(val) + '" r="2" fill="#ef4444" opacity="0.6"/>';
  });

  svg += '</svg>';

  // Legend
  var legend = '<div style="display:flex;justify-content:space-between;font-size:8px;font-family:sans-serif;color:#94a3b8;margin-top:5px;padding:0 4px;font-weight:600;">' +
    '<span><span style="display:inline-block;width:6px;height:6px;background:#10b981;border-radius:50%;margin-right:4px;"></span>Resting</span>' +
    '<span><span style="display:inline-block;width:6px;height:6px;background:#3b82f6;border-radius:50%;margin-right:4px;"></span>Bench</span>' +
    '<span><span style="display:inline-block;width:6px;height:6px;background:#ef4444;border-radius:50%;margin-right:4px;"></span>Playing 90m</span>' +
    '</div>';

  return '<div class="pi-section-title" style="margin-top:12px;">Predicted Fitness Recovery</div>' + svg + legend;
}

function togglePlayerRest(){
  if(!piCurrentPlayer) return;
  if(typeof trPlayerCondition === 'undefined') return;
  
  var restKey = (typeof fbCondKey === 'function') ? fbCondKey(piCurrentPlayer) : piCurrentPlayer.n;
  if(!trPlayerCondition[restKey]){
    trPlayerCondition[restKey] = {
      fitness: 85,
      morale: 'Happy', moraleColor: '#0ea872',
      injured: false, injuryType: null, injuryDaysLeft: 0
    };
  }
  var c = trPlayerCondition[restKey];
  c.resting = !c.resting;
  
  if(c.resting){
    // If resting, automatically remove the exact player from the starting lineup
    if(typeof sqLineup !== 'undefined'){
      var restPlayerKey = (typeof fbPlayerKey === 'function') ? fbPlayerKey(piCurrentPlayer) : piCurrentPlayer.n;
      var slotKeys = Object.keys(sqLineup);
      slotKeys.forEach(function(sk){
        var xiPl = sqLineup[sk];
        if(xiPl && ((typeof fbPlayerKey === 'function' && fbPlayerKey(xiPl) === restPlayerKey) || xiPl === piCurrentPlayer)){
          sqLineup[sk] = null; // empty the slot
        }
      });
    }
    showToast(piCurrentPlayer.n + ' is now resting & excluded from match lineups.');
  } else {
    showToast(piCurrentPlayer.n + ' has finished resting.');
  }
  
  // Re-render lineup / bench views
  if(typeof renderPitch === 'function') renderPitch();
  if(typeof renderBench === 'function') renderBench();
  if(typeof renderLuPitch === 'function') renderLuPitch();
  if(typeof renderLuSubs === 'function') renderLuSubs();
  
  // Refresh full profile screen
  openPlayerInfo(piCurrentPlayer);
}

/* ════════════════════════════════════════════
   SQUAD SETTINGS SCREEN
   Two tabs: LINEUPS (active) | ROLES (placeholder)
   Left box = formation preview pitch
   Right box = formation list (20 formations)
   Select button applies to squad + match engine
════════════════════════════════════════════ */

var ssCurrentTab        = 'lineups';
var ssPreviewFormation  = null; // formation key being previewed (not yet applied)

/* Friendly display names for all 20 formations */
var FORMATION_LABELS = {
  '433':   '4-3-3',
  '442':   '4-4-2',
  '4231':  '4-2-3-1',
  '352':   '3-5-2',
  '532':   '5-3-2',
  '4141':  '4-1-4-1',
  '4222':  '4-2-2-2',
  '41212': '4-1-2-1-2',
  '343':   '3-4-3',
  '4312':  '4-3-1-2',
  '4411':  '4-4-1-1',
  '451':   '4-5-1',
  '541':   '5-4-1',
  '4321':  '4-3-2-1',
  '3421':  '3-4-2-1',
  '3511':  '3-5-1-1',
  '4132':  '4-1-3-2',
  '4213':  '4-2-1-3',
  '3241':  '3-2-4-1'
};

function openSquadSettings(){
  ssPreviewFormation = currentFormation;
  switchSsTab('lineups');
  document.getElementById('squadSettingsScreen').style.display = 'flex';
}

function closeSquadSettings(){
  document.getElementById('squadSettingsScreen').style.display = 'none';
}

function switchSsTab(tab){
  ssCurrentTab = tab;

  // Update floating tab text colors (no background box anymore)
  var tabs = ['lineups','roles'];
  tabs.forEach(function(t){
    var btn = document.getElementById('ssTab-'+t);
    if(!btn) return;
    btn.style.color = (t === tab) ? '#c8d6f0' : 'rgba(160,175,205,0.4)';
  });

  var content = document.getElementById('ssContent');
  var rolesEl = document.getElementById('ssRoles');
  if(tab === 'lineups'){
    content.style.display = 'flex';
    if(rolesEl) rolesEl.style.display = 'none';
    buildFormationList();
    buildPreviewPitch(ssPreviewFormation || currentFormation);
  } else {
    content.style.display = 'none';
    if(rolesEl){ rolesEl.style.display = 'flex'; buildSsRoles(); }
  }
}

/* Build the right-box list of 20 formations */
function buildFormationList(){
  var list = document.getElementById('ssFormationList');
  if(!list) return;
  list.innerHTML = '';

  var fmnKeys = Object.keys(FORMATIONS);
  fmnKeys.forEach(function(key){
    var label = FORMATION_LABELS[key] || key;
    var isActive   = key === currentFormation;
    var isPreviewed = key === ssPreviewFormation;

    var row = document.createElement('div');
    row.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;'+
      'padding:8px 12px;border-radius:9px;cursor:pointer;transition:background .15s;'+
      'border:1px solid '+(isPreviewed?'rgba(200,214,240,0.25)':'rgba(255,255,255,0.04)')+';'+
      'background:'+(isPreviewed?'rgba(200,214,240,0.06)':'rgba(255,255,255,0.02)')+';';

    row.innerHTML =
      '<div style="font-family:\'Arial Black\',Arial,sans-serif;font-size:13px;font-weight:900;'+
        'color:'+(isPreviewed?'#f0f4ff':'rgba(160,175,205,0.6)')+';">'+label+'</div>'+
      (isActive?'<div style="font-size:8px;font-weight:700;letter-spacing:1px;color:#0ea872;text-transform:uppercase;">Active</div>':
       isPreviewed?'<div style="font-size:8px;font-weight:700;letter-spacing:1px;color:#c8d6f0;text-transform:uppercase;">Selected</div>':
       '<div style="font-size:9px;color:rgba(160,175,205,0.3);">&#9656;</div>');

    row.onclick = function(){
      ssPreviewFormation = key;
      buildFormationList();
      buildPreviewPitch(key);
    };
    list.appendChild(row);
  });
}

/* Build the left-box pitch preview for a given formation */
function buildPreviewPitch(fmnKey){
  var labelEl = document.getElementById('ssPreviewLabel');
  var pitch   = document.getElementById('ssPreviewPitch');
  if(!pitch || !FORMATIONS[fmnKey]) return;

  labelEl.textContent = FORMATION_LABELS[fmnKey] || fmnKey;
  pitch.innerHTML = (typeof fbPitchArtHTML === 'function') ? fbPitchArtHTML() : '';

  var fmn = FORMATIONS[fmnKey];
  // Render rows bottom-to-top (GK at bottom visually = last in array display)
  var rows = fmn.rows.slice().reverse();

  rows.forEach(function(row){
    var rowEl = document.createElement('div');
    rowEl.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:6px;width:100%;flex-shrink:0;';

    row.forEach(function(slotKey){
      // Try to show the actual player assigned to this slot
      var player = sqLineup ? sqLineup[slotKey] : null;

      var dot = document.createElement('div');
      dot.style.cssText =
        'display:flex;flex-direction:column;align-items:center;gap:2px;flex-shrink:0;';

      // Circle
      var circle = document.createElement('div');
      circle.style.cssText =
        'width:28px;height:28px;border-radius:50%;'+
        'background:rgba(200,214,240,0.10);'+
        'border:1.5px solid rgba(200,214,240,0.25);'+
        'display:flex;align-items:center;justify-content:center;'+
        'font-family:\'Arial Black\',Arial,sans-serif;font-size:9px;font-weight:900;color:#f0f4ff;';
      circle.textContent = slotKey.replace(/[0-9]/g,'');

      // Name label
      var name = document.createElement('div');
      name.style.cssText =
        'font-size:7px;font-weight:700;color:rgba(160,175,205,0.5);'+
        'max-width:34px;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;';
      name.textContent = player ? player.n.split(' ').slice(-1)[0] : '';

      dot.appendChild(circle);
      dot.appendChild(name);
      rowEl.appendChild(dot);
    });

    pitch.appendChild(rowEl);
  });
}

/* Apply the previewed formation to squad + match engine */

/* ─── Squad Roles (0.2.17): captain / penalty / free-kick / corners / vice-captain.
   Stored on window.ssRoles by player name; defaults derived from sqLineup. ─── */
var ssRoles = window.ssRoles || (window.ssRoles = {});
function ssDefaultRolePlayer(kind){
  var xi = (typeof sqLineupPlayers==="function") ? sqLineupPlayers() : [];
  if(!xi.length && typeof getClubPlayers==="function" && typeof selClub!=="undefined" && selClub) xi = getClubPlayers(selClub.name);
  if(!xi.length) return null;
  var sorted = xi.slice().sort(function(a,b){return (b.ovr||0)-(a.ovr||0);});
  if(kind==="captain") return sorted[0];
  if(kind==="vice") return sorted[1]||sorted[0];
  var by = function(k){ return xi.slice().sort(function(a,b){return (b[k]||0)-(a[k]||0);})[0]; };
  if(kind==="penalty") return by("sho");
  if(kind==="freekick") return by("pas");
  if(kind==="corner") return by("pas");
  return sorted[0];
}
function ssRolePlayer(kind){
  var key = ssRoles[kind];
  if(key){
    if(typeof fbPlayer === 'function'){ var direct = fbPlayer(key); if(direct) return direct; }
    if(typeof PLAYERS!=="undefined"){
      // Legacy name values migrate only when they identify exactly one player.
      var exact = [], byName = [];
      for(var i=0;i<PLAYERS.length;i++){
        if(typeof fbPlayerKey === 'function' && fbPlayerKey(PLAYERS[i]) === key){ exact.push(PLAYERS[i]); }
        else if(PLAYERS[i].n === key){ byName.push(PLAYERS[i]); }
      }
      if(exact.length) return exact[0];
      if(byName.length === 1) return byName[0];
    }
  }
  return ssDefaultRolePlayer(kind);
}
function buildSsRoles(){
  var host = document.getElementById("ssRoles"); if(!host) return;
  var xi = (typeof sqLineupPlayers==="function") ? sqLineupPlayers() : [];
  if(!xi.length && typeof getClubPlayers==="function" && typeof selClub!=="undefined" && selClub) xi = getClubPlayers(selClub.name);
  var roles = [["captain","Captain"],["vice","Vice-Captain"],["penalty","Penalty Taker"],["freekick","Free-Kick Taker"],["corner","Corner Taker"]];
  host.innerHTML = roles.map(function(r){
    var cur = ssRolePlayer(r[0]);
    var curKey = cur && (typeof fbPlayerKey === 'function') ? fbPlayerKey(cur) : (cur ? cur.n : null);
    var opts = xi.map(function(p){
      var pk = (typeof fbPlayerKey === 'function') ? fbPlayerKey(p) : p.n;
      return '<option value="'+pk.replace(/"/g,"&quot;")+'"'+(curKey&&curKey===pk?" selected":"")+'>'+p.n+' · '+p.pos+' · '+p.ovr+'</option>';
    }).join("");
    return '<div style="display:flex;align-items:center;gap:10px;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.06);">'+
      '<span style="width:120px;font-size:9px;font-weight:900;letter-spacing:1px;color:#bef264;text-transform:uppercase;">'+r[1]+'</span>'+
      '<select onchange="ssSetRole(\''+r[0]+'\',this.value)" style="flex:1;background:rgba(255,255,255,.05);color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:7px 9px;font-size:11px;">'+(opts||'<option value="">No players</option>')+'</select></div>';
  }).join("") + '<div style="font-size:8px;color:rgba(226,235,226,.5);padding:6px 4px;">These duties apply in match simulations and are shown on the player profile.</div>';
}
function ssSetRole(kind,key){
  ssRoles[kind]=key;
  var label = key;
  if(typeof fbPlayer === 'function'){ var pl = fbPlayer(key); if(pl && pl.n) label = pl.n; }
  if(typeof showToast==="function") showToast(kind.charAt(0).toUpperCase()+kind.slice(1)+": "+label);
}
window.ssSetRole=ssSetRole; window.buildSsRoles=buildSsRoles;

/* ─── Home news widgets (0.2.17 fix: were decorative) ─── */
var fbNewsIdx = 0, fbLiked = false;
function fbHomeNewsItems(){
  var items=[];
  if(typeof mediaFeed!=="undefined" && mediaFeed.length) items = mediaFeed.map(function(p){ return p.text; });
  if(!items.length && typeof selClub!=="undefined" && selClub && typeof PLAYERS!=="undefined"){
    var top=PLAYERS.filter(function(p){return p.tm===selClub.name;}).sort(function(a,b){return b.ovr-a.ovr;})[0];
    if(top) items=["Fans are buzzing about "+top.n+" ("+top.ovr+" OVR) as "+selClub.name+" chase their targets this season."];
  }
  if(!items.length) items=["The latest transfer news and match updates for your club will appear here as you progress through the season."];
  return items;
}
function fbCycleNews(i){
  var items=fbHomeNewsItems(); fbNewsIdx = (typeof i==="number")? i : (fbNewsIdx+1);
  if(fbNewsIdx>=items.length) fbNewsIdx=0;
  var el=document.getElementById("hNewsBody"); if(el) el.textContent=items[fbNewsIdx];
  document.querySelectorAll(".fc26-dot").forEach(function(dot,j){ dot.classList.toggle("fc26-dot-active", j===(fbNewsIdx%Math.max(1,document.querySelectorAll(".fc26-dot").length))); });
}
function fbLikeNews(){ fbLiked=!fbLiked; var el=document.getElementById("hNewsLikes"); if(el) el.textContent=String(637+(fbLiked?1:0)); if(typeof showToast==="function") showToast(fbLiked?"Liked!":"Like removed"); }
function fbCycleComments(){ fbCycleNews(); if(typeof showToast==="function") showToast("Latest fan discussion loaded above"); }
window.fbCycleNews=fbCycleNews; window.fbLikeNews=fbLikeNews; window.fbCycleComments=fbCycleComments;

function applySelectedFormation(){
  if(!ssPreviewFormation){ showToast('Pick a formation first!'); return; }
  changeFormation(ssPreviewFormation);
  // Also rebuild lineup screen in match engine if it exists
  if(typeof renderLuPitch === 'function')   renderLuPitch();
  if(typeof renderLuSubs  === 'function')   renderLuSubs();
  showToast('Formation changed to '+(FORMATION_LABELS[ssPreviewFormation]||ssPreviewFormation)+'!');
  closeSquadSettings();
}

/* ════════════════════════════════════════════
   FINANCES SCREEN
   Three tabs: Overview | Budget | Transactions
════════════════════════════════════════════ */
/* Legacy finance/calendar code replaced by office.js — the unified Office
   system (ledger, objectives, calendar, career) lives there now. */

/* ─── Mode Selection Screen & Manager Profile Setup ─── */
function showPlayerCareerComingSoon(){ playClick(); showToast("Footblend is a Manager Career game — tap MANAGER CAREER below!"); }

/* ─── Contract renewal (0.2.17): works on the shContract store ─── */
function fbRenewContract(p, years){
  if(!p || typeof shContract!=="function") return null;
  var c = shContract(p); years = years||3;
  c.yrs = years; c.rem = years*12;
  c.wage = Math.round(c.wage*1.15/100)*100;
  showToast(p.n+" — new "+years+"-year deal agreed!");
  return c;
}
function fbRenewSelected(){
  if(typeof shSelected!=="undefined" && shSelected){ fbRenewContract(shSelected,3); if(typeof renderShInfo==="function") renderShInfo(); if(typeof renderShTable==="function") renderShTable(); }
}
function fbRenewTmgt(){
  if(typeof tmgtSelectedPlayer!=="undefined" && tmgtSelectedPlayer){ fbRenewContract(tmgtSelectedPlayer,3); showTmgtPlayerInfo(tmgtSelectedPlayer, getPlayerForm()); }
  else showToast("Select a player first.");
}

var uniqueNationalities = [];
var natDropdownInitialized = false;

function initNationalityDropdown() {
  if (natDropdownInitialized) return;
  
  // Extract unique nationalities from PLAYERS database
  if (typeof PLAYERS !== 'undefined' && Array.isArray(PLAYERS)) {
    var nats = {};
    for (var i = 0; i < PLAYERS.length; i++) {
      if (PLAYERS[i].nat) {
        nats[PLAYERS[i].nat] = true;
      }
    }
    uniqueNationalities = Object.keys(nats).sort();
  }
  
  var input = document.getElementById('mgrNationality');
  var dropdown = document.getElementById('mgrNatDropdown');
  if (!input || !dropdown) return;
  
  var selectedIndex = -1;
  var currentFiltered = [];
  
  function renderDropdown(filterText) {
    dropdown.innerHTML = '';
    var query = (filterText || '').toLowerCase().trim();
    
    // Filter nationalities matching query
    currentFiltered = uniqueNationalities.filter(function(nat) {
      return nat.toLowerCase().indexOf(query) !== -1;
    });
    
    if (currentFiltered.length === 0) {
      var noResults = document.createElement('div');
      noResults.className = 'nat-dropdown-item no-results';
      noResults.textContent = "No matching nationalities";
      dropdown.appendChild(noResults);
      selectedIndex = -1;
      return;
    }
    
    currentFiltered.forEach(function(nat, index) {
      var item = document.createElement('div');
      item.className = 'nat-dropdown-item';
      if (index === selectedIndex) {
        item.classList.add('selected');
      }
      item.textContent = nat;
      item.addEventListener('click', function(e) {
        e.stopPropagation();
        input.value = nat;
        dropdown.style.display = 'none';
        selectedIndex = -1;
      });
      dropdown.appendChild(item);
    });
  }
  
  // Event listeners
  input.addEventListener('focus', function() {
    renderDropdown(input.value);
    dropdown.style.display = 'block';
  });
  
  input.addEventListener('input', function() {
    selectedIndex = -1;
    renderDropdown(input.value);
    dropdown.style.display = 'block';
    dropdown.scrollTop = 0;
  });
  
  input.addEventListener('keydown', function(e) {
    if (dropdown.style.display === 'none') {
      if (e.key === 'ArrowDown') {
        dropdown.style.display = 'block';
        renderDropdown(input.value);
      }
      return;
    }
    
    var items = dropdown.getElementsByClassName('nat-dropdown-item');
    if (items.length === 0 || items[0].classList.contains('no-results')) return;
    
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      selectedIndex = (selectedIndex + 1) % currentFiltered.length;
      renderDropdown(input.value);
      scrollSelectedIntoView();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      selectedIndex = (selectedIndex - 1 + currentFiltered.length) % currentFiltered.length;
      renderDropdown(input.value);
      scrollSelectedIntoView();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < currentFiltered.length) {
        input.value = currentFiltered[selectedIndex];
        dropdown.style.display = 'none';
        selectedIndex = -1;
      }
    } else if (e.key === 'Escape') {
      dropdown.style.display = 'none';
      selectedIndex = -1;
    }
  });
  
  function scrollSelectedIntoView() {
    var activeItem = dropdown.querySelector('.nat-dropdown-item.selected');
    if (activeItem) {
      var dropdownHeight = dropdown.clientHeight;
      var itemTop = activeItem.offsetTop;
      var itemHeight = activeItem.clientHeight;
      if (itemTop + itemHeight > dropdown.scrollTop + dropdownHeight) {
        dropdown.scrollTop = itemTop + itemHeight - dropdownHeight;
      } else if (itemTop < dropdown.scrollTop) {
        dropdown.scrollTop = itemTop;
      }
    }
  }
  
  // Close dropdown when clicking outside
  document.addEventListener('click', function(e) {
    if (e.target !== input && e.target !== dropdown && !dropdown.contains(e.target)) {
      dropdown.style.display = 'none';
      selectedIndex = -1;
    }
  });
  
  natDropdownInitialized = true;
}

function selectManagerMode(){
  playClick();
  showScreen('managerProfileScreen');
  initNationalityDropdown();
}

function confirmManagerProfile(){
  playClick();
  var name = document.getElementById('mgrName').value.trim();
  var nationality = document.getElementById('mgrNationality').value.trim();
  var ageInput = document.getElementById('mgrAge');
  var age = parseInt(ageInput ? ageInput.value : 0);

  // Validate Name (2-30 characters, letters and spaces/hyphens/dots/quotes)
  if(!name){
    showToast("Please enter your name!");
    return;
  }
  var nameClean = name.replace(/\s+/g, ' ');
  var nameRegex = /^[\p{L}\s\-\.']{2,30}$/u;
  if (!nameRegex.test(nameClean)) {
    showToast("Name must be 2-30 characters with letters, spaces, hyphens, or dots only!");
    return;
  }

  // Validate Nationality
  if(!nationality){
    showToast("Please enter your nationality!");
    return;
  }

  if (uniqueNationalities.length === 0) {
    if (typeof PLAYERS !== 'undefined' && Array.isArray(PLAYERS)) {
      var nats = {};
      for (var i = 0; i < PLAYERS.length; i++) {
        if (PLAYERS[i].nat) nats[PLAYERS[i].nat] = true;
      }
      uniqueNationalities = Object.keys(nats).sort();
    }
  }

  var matchedNat = uniqueNationalities.find(function(n) {
    return n.toLowerCase() === nationality.toLowerCase();
  });

  if (!matchedNat) {
    showToast("Invalid nationality! Select a valid nation from the dropdown list.");
    return;
  }

  nationality = matchedNat;

  // Validate Age (limit between 40 and 85)
  if(isNaN(age) || age < 40 || age > 85){
    showToast("Age must be between 40 and 85!");
    return;
  }

  managerProfile.name = nameClean;
  managerProfile.nationality = nationality;
  managerProfile.age = age;

  showToast("Profile created, Coach " + nameClean.split(' ').slice(-1)[0] + "!");
  
  // Proceed to Club Selection (country + league + club on one screen)
  openClubSelection();
}

function getMePosition(){
  if(!selLeague || !selClub || typeof leagueTable === 'undefined') return 1;
  var clubs = LEAGUES[selLeague].clubs;
  var sorted = clubs.slice().sort(function(a,b){
    var ta = leagueTable[a.name]||{pts:0,gf:0,ga:0,w:0};
    var tb = leagueTable[b.name]||{pts:0,gf:0,ga:0,w:0};
    var gdA = (ta.gf||0)-(ta.ga||0);
    var gdB = (tb.gf||0)-(tb.ga||0);
    if(tb.pts !== ta.pts) return (tb.pts||0)-(ta.pts||0);
    if(gdB !== gdA) return gdB - gdA;
    return (tb.gf||0)-(ta.gf||0);
  });
  var idx = sorted.findIndex(function(c){ return c.name === selClub.name; });
  return idx > -1 ? idx + 1 : 1;
}

function updateManagerJobSecurity(){
  if(typeof managerProfile === 'undefined') return;
  var rank = getMePosition();
  var total = LEAGUES[selLeague] ? LEAGUES[selLeague].clubs.length : 20;
  
  if(rank === 1) managerProfile.security = "Untouchable";
  else if(rank <= 4) managerProfile.security = "Excellent";
  else if(rank <= 10) managerProfile.security = "Secure";
  else if(rank <= 15) managerProfile.security = "Stable";
  else if(rank <= 17) managerProfile.security = "Under Pressure";
  else managerProfile.security = "Danger of Sack";
}

function generateManagerRumors(){
  if(typeof managerProfile === 'undefined') return;
  var name = managerProfile.name || "the Manager";
  var rank = getMePosition();
  var total = LEAGUES[selLeague] ? LEAGUES[selLeague].clubs.length : 20;
  
  var pool = [];
  
  // High rank rumors
  if(rank <= 3){
    pool.push("Pundits are praising Coach " + name + "'s tactical masterclass at " + (selClub ? selClub.name : "their club") + ".");
    pool.push("Fans are calling for a lifetime contract extension for Coach " + name + ".");
    pool.push("Rumors swirl that European giants are preparing a shock swoop for Coach " + name + ".");
  }
  // Low rank rumors
  else if(rank >= total - 3){
    pool.push("SACK WATCH: The board is reportedly monitoring Coach " + name + "'s position very closely.");
    pool.push("Fans are protesting outside the stadium demanding the immediate sacking of Coach " + name + ".");
    pool.push("Media reports suggest Coach " + name + " has 2 games left to save their job.");
  }
  // Middle rank rumors
  else {
    pool.push("Media report Coach " + name + " is happy with the team's progression in mid-table.");
    pool.push("Coach " + name + " calls for fans to remain patient during squad rebuild.");
  }

  // Elite club links
  if(managerProfile.rating >= 72){
    var eliteClubs = ["Real Madrid", "Manchester City", "Paris SG", "FC Bayern München", "Arsenal", "FC Barcelona"];
    var targetClub = eliteClubs[Math.floor(Math.random()*eliteClubs.length)];
    if(!selClub || targetClub !== selClub.name){
      pool.push("INSIDER: " + targetClub + " are preparing a multi-million Euro offer to hire Coach " + name + " next season.");
    }
  }

  // General quotes
  pool.push("Journalists report Coach " + name + " was seen meeting with board members this morning.");
  pool.push("National team scouts are reportedly monitoring Coach " + name + "'s rising reputation.");

  // Shuffle and pick 3 rumors
  pool.sort(function(){ return 0.5 - Math.random(); });
  managerProfile.rumors = pool.slice(0, 3);
}

function updateManagerStats(goalsFor, goalsAgainst){
  if(typeof managerProfile === 'undefined') return;
  managerProfile.history.goalsFor += goalsFor;
  managerProfile.history.goalsAgainst += goalsAgainst;
  
  if(goalsFor > goalsAgainst){
    managerProfile.history.wins++;
    managerProfile.rating = Math.min(99, managerProfile.rating + 1);
  } else if(goalsFor === goalsAgainst){
    managerProfile.history.draws++;
  } else {
    managerProfile.history.losses++;
    managerProfile.rating = Math.max(10, managerProfile.rating - 1);
  }

  // Simple Trophy logic: if user completes all season matches and is 1st in standings
  var finalMatchDayNum = getMaxRounds() + 1;
  if(typeof matchDay !== 'undefined' && matchDay === finalMatchDayNum){
    var rank = getMePosition();
    if(rank === 1){
      managerProfile.trophies.push({
        name: selLeague + " Champion",
        year: new Date().getFullYear().toString()
      });
      showToast("🏆 CONGRATULATIONS! You won the " + selLeague + " title!");
    }
  }
  
  updateManagerJobSecurity();
  generateManagerRumors();
}

function openManagerDetailScreen(){
  if(typeof managerProfile === 'undefined') return;
  playClick();
  
  // Populate the fields
  document.getElementById('mdMgrName').textContent = "Coach " + managerProfile.name;
  document.getElementById('mdMgrNation').textContent = managerProfile.nationality;
  document.getElementById('mdMgrAge').textContent = managerProfile.age;
  document.getElementById('mdMgrSecurity').textContent = managerProfile.security;
  
  // Security colors
  var secColor = "#10b981"; // green
  if(managerProfile.security === "Under Pressure") secColor = "#f59e0b"; // yellow
  else if(managerProfile.security === "Danger of Sack") secColor = "#ef4444"; // red
  document.getElementById('mdMgrSecurity').style.color = secColor;
  
  document.getElementById('mdMgrRating').textContent = managerProfile.rating;
  document.getElementById('mdMgrRatingBar').style.width = managerProfile.rating + "%";
  
  document.getElementById('mdMgrWins').textContent = managerProfile.history.wins;
  document.getElementById('mdMgrDraws').textContent = managerProfile.history.draws;
  document.getElementById('mdMgrLosses').textContent = managerProfile.history.losses;
  document.getElementById('mdMgrGF').textContent = managerProfile.history.goalsFor;
  document.getElementById('mdMgrGA').textContent = managerProfile.history.goalsAgainst;
  
  // Populate rumors
  var rumorsList = document.getElementById('mdRumorsList');
  rumorsList.innerHTML = '';
  if(managerProfile.rumors.length === 0){
    rumorsList.innerHTML = '<div style="font-size:8px;color:rgba(130,150,185,0.3);font-style:italic;text-align:center;padding:15px;">No rumors circulating. Match results will trigger media press reports.</div>';
  } else {
    managerProfile.rumors.forEach(function(rumor){
      var rBox = document.createElement('div');
      rBox.style.background = "rgba(255,255,255,0.03)";
      rBox.style.borderLeft = "2px solid #3b82f6";
      rBox.style.borderRadius = "4px";
      rBox.style.padding = "6px 8px";
      rBox.style.fontSize = "8.5px";
      rBox.style.color = "#eef2ff";
      rBox.style.lineHeight = "1.3";
      rBox.textContent = rumor;
      rumorsList.appendChild(rBox);
    });
  }
  
  // Populate trophies
  var trophiesList = document.getElementById('mdTrophiesList');
  trophiesList.innerHTML = '';
  if(managerProfile.trophies.length === 0){
    trophiesList.innerHTML = '<div style="font-size:8px;color:rgba(130,150,185,0.3);font-style:italic;width:100%;text-align:center;padding:12px;">No trophies won yet. Win your domestic league to claim one!</div>';
  } else {
    managerProfile.trophies.forEach(function(trophy){
      var tCard = document.createElement('div');
      tCard.style.background = "rgba(245,158,11,0.08)";
      tCard.style.border = "1px solid rgba(245,158,11,0.25)";
      tCard.style.borderRadius = "8px";
      tCard.style.padding = "6px 10px";
      tCard.style.display = "flex";
      tCard.style.alignItems = "center";
      tCard.style.gap = "6px";
      tCard.innerHTML = '<span style="font-size:14px;">🏆</span><div style="display:flex;flex-direction:column;"><span style="font-size:8px;font-weight:900;color:#f59e0b;">' + trophy.name + '</span><span style="font-size:6px;color:rgba(130,150,185,0.5);">' + trophy.year + '</span></div>';
      trophiesList.appendChild(tCard);
    });
  }
  
  showScreen('managerDetailScreen');
}

// ═══════════════════ CALENDAR & MATCH PREVIEW SYSTEM ═══════════════════
var seasonSchedule = [];

function getDaysInMonth(month) {
  var days = {
    'January': 31, 'February': 28, 'March': 31, 'April': 30, 'May': 31, 'June': 30,
    'July': 31, 'August': 31, 'September': 30, 'October': 31, 'November': 30, 'December': 31
  };
  return days[month] || 30;
}

function getShortClubName(name) {
  if (!name) return "";
  var replacements = {
    "Manchester City": "Man City",
    "Manchester United": "Man Utd",
    "Bayern München": "Bayern",
    "FC Bayern München": "Bayern",
    "FC Barcelona": "Barcelona",
    "Atlético de Madrid": "Atlético",
    "Borussia Dortmund": "Dortmund",
    "Paris Saint-Germain": "PSG",
    "Paris SG": "PSG",
    "Lombardia FC": "Inter",
    "Milano FC": "Milan",
    "Latium": "Lazio",
    "Tottenham Hotspur": "Spurs"
  };
  return replacements[name] || name.replace("FC ", "").replace(" CF", "").replace(" SSC", "");
}

function getShortCompName(comp) {
  if (!comp) return "";
  if (comp.indexOf("Premier League") !== -1) return "PL";
  if (comp.indexOf("La Liga") !== -1) return "LIGA";
  if (comp.indexOf("Bundesliga") !== -1) return "BUND";
  if (comp.indexOf("Serie A") !== -1) return "SERIE A";
  if (comp.indexOf("Ligue 1") !== -1) return "L1";
  if (comp.indexOf("UEFA Champions League") !== -1) return "UCL";
  return comp.toUpperCase();
}

function getMaxRounds() {
  if (typeof selLeague !== 'undefined' && selLeague && typeof LEAGUES !== 'undefined' && LEAGUES[selLeague]) {
    var count = LEAGUES[selLeague].clubs.length;
    if(count < 2) return 0;
    return 2 * (count - 1 + (count % 2));
  }
  return 38;
}

function generateSeasonSchedule() {
  if (!selLeague || !selClub) return;
  seasonSchedule = [];

  var clubs = LEAGUES[selLeague].clubs;
  var N = clubs.length;

  /* Circle-method round robin. A null team supplies a bye for odd leagues. */
  var roundPairings = [];
  var teams = clubs.map(function(c) { return { id:c.id, name:c.name }; });
  if(N % 2) teams.push(null);
  var teamSlots = teams.length;
  var firstHalfRounds = Math.max(0, teamSlots - 1);

  for (var round = 0; round < firstHalfRounds; round++) {
    var roundFixtures = [];
    for (var i = 0; i < teamSlots / 2; i++) {
      var home = teams[i];
      var away = teams[teamSlots - 1 - i];
      if (round % 2 === 1 && i === 0) {
        var tmp = home; home = away; away = tmp;
      } else if (i > 0 && i % 2 === 0) {
        var tmp = home; home = away; away = tmp;
      }
      if(home && away) roundFixtures.push({ home:home.name, away:away.name, homeId:home.id, awayId:away.id });
    }
    roundPairings.push(roundFixtures);
    teams.splice(1, 0, teams.pop());
  }

  for (var round = 0; round < firstHalfRounds; round++) {
    var returnFixtures = roundPairings[round].map(function(pair){
      return { home:pair.away, away:pair.home, homeId:pair.awayId, awayId:pair.homeId };
    });
    roundPairings.push(returnFixtures);
  }

  var roundDates = [
    { month: 'August', baseDay: 15 },
    { month: 'August', baseDay: 22 },
    { month: 'August', baseDay: 29 },
    { month: 'September', baseDay: 5 },
    { month: 'September', baseDay: 12 },
    { month: 'September', baseDay: 19 },
    { month: 'September', baseDay: 26 },
    { month: 'October', baseDay: 3 },
    { month: 'October', baseDay: 10 },
    { month: 'October', baseDay: 17 },
    { month: 'October', baseDay: 24 },
    { month: 'November', baseDay: 7 },
    { month: 'November', baseDay: 14 },
    { month: 'November', baseDay: 21 },
    { month: 'November', baseDay: 28 },
    { month: 'December', baseDay: 5 },
    { month: 'December', baseDay: 12 },
    { month: 'December', baseDay: 19 },
    { month: 'December', baseDay: 26 },
    { month: 'December', baseDay: 30 },
    { month: 'January', baseDay: 9 },
    { month: 'January', baseDay: 16 },
    { month: 'January', baseDay: 23 },
    { month: 'January', baseDay: 30 },
    { month: 'February', baseDay: 6 },
    { month: 'February', baseDay: 13 },
    { month: 'February', baseDay: 20 },
    { month: 'February', baseDay: 27 },
    { month: 'March', baseDay: 6 },
    { month: 'March', baseDay: 13 },
    { month: 'March', baseDay: 20 },
    { month: 'March', baseDay: 27 },
    { month: 'April', baseDay: 3 },
    { month: 'April', baseDay: 10 },
    { month: 'April', baseDay: 17 },
    { month: 'April', baseDay: 24 },
    { month: 'May', baseDay: 8 },
    { month: 'May', baseDay: 15 }
  ];

  var totalRounds = getMaxRounds();
  for (var r = 0; r < totalRounds; r++) {
    var dateInfo = roundDates[r];
    if(!dateInfo){
      var seasonDate = new Date(Date.UTC(2025, 7, 15 + Math.round(280 * r / Math.max(1, totalRounds - 1))));
      var monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      dateInfo = { month:monthNames[seasonDate.getUTCMonth()], baseDay:seasonDate.getUTCDate() };
    }
    var pairings = roundPairings[r] || [];
    
    for (var f = 0; f < pairings.length; f++) {
      var pair = pairings[f];
      var homeClub = fbGetClub(pair.homeId || pair.home);
      var awayClub = fbGetClub(pair.awayId || pair.away);
      
      var offset = Math.floor(Math.random() * 3) - 1;
      var matchDayVal = dateInfo.baseDay + offset;
      var maxDays = getDaysInMonth(dateInfo.month);
      if (matchDayVal < 1) matchDayVal = 1;
      if (matchDayVal > maxDays) matchDayVal = maxDays;

      seasonSchedule.push({
        id: "L_" + (r + 1) + "_" + f,
        type: "league",
        round: r + 1,
        month: dateInfo.month,
        day: matchDayVal,
        home: pair.home,
        away: pair.away,
        homeId: pair.homeId,
        awayId: pair.awayId,
        competition: fbLeagueLabel(selLeague),
        stadium: homeClub ? homeClub.stadium : null,
        played: false,
        score: null
      });
    }
  }

  // Add UCL matches for top 4 clubs
  var sortedClubs = clubs.slice().sort(function(a, b) { return b.rating - a.rating; });
  var uclClubs = sortedClubs.slice(0, 4).map(function(c) { return c.name; });

  var uclDates = [
    { month: 'September', day: 16, round: 1 },
    { month: 'October', day: 14, round: 2 },
    { month: 'October', day: 28, round: 3 },
    { month: 'November', day: 18, round: 4 },
    { month: 'November', day: 25, round: 5 },
    { month: 'December', day: 16, round: 6 }
  ];

  var otherClubs = [];
  var allLeagues = Object.keys(LEAGUES);
  allLeagues.forEach(function(lName) {
    if (lName !== selLeague) {
      LEAGUES[lName].clubs.forEach(function(c) {
        otherClubs.push(c);
      });
    }
  });
  
  otherClubs.sort(function(a, b) { return b.rating - a.rating; });
  var topOtherClubs = otherClubs.slice(0, 12);

  uclDates.forEach(function(ud, idx) {
    uclClubs.forEach(function(clubName, cIdx) {
      var oppPool = topOtherClubs.length > 0 ? topOtherClubs : clubs;
      var validOpps = oppPool.filter(function(c) { return c.name !== clubName; });
      if (validOpps.length === 0) validOpps = oppPool;

      var oppClub = validOpps[(idx + cIdx) % validOpps.length];
      var isHome = (idx + cIdx) % 2 === 0;
      
      var homeTeam = isHome ? clubName : oppClub.name;
      var awayTeam = isHome ? oppClub.name : clubName;
      
      var homeClubObj = clubs.find(function(c){ return c.name === homeTeam; });
      var stadium = homeClubObj ? homeClubObj.stadium : oppClub.stadium;

      seasonSchedule.push({
        id: "UCL_" + ud.round + "_" + clubName.replace(/\s+/g, ''),
        type: "ucl",
        round: ud.round,
        month: ud.month,
        day: ud.day,
        home: homeTeam,
        away: awayTeam,
        competition: "UEFA Champions League",
        stadium: stadium,
        played: false,
        score: null
      });
    });
  });
}

function findClubByNameGlobally(name) {
  return typeof fbGetClub === 'function' ? fbGetClub(name) : null;
}

function simulatePendingUclMatches(currentRound) {
  if (typeof seasonSchedule === 'undefined' || !seasonSchedule) return;
  
  var maxUclRoundToSim = 0;
  if (currentRound > 24) maxUclRoundToSim = 6;
  else if (currentRound > 20) maxUclRoundToSim = 5;
  else if (currentRound > 16) maxUclRoundToSim = 4;
  else if (currentRound > 12) maxUclRoundToSim = 3;
  else if (currentRound > 8) maxUclRoundToSim = 2;
  else if (currentRound > 4) maxUclRoundToSim = 1;
  
  if (maxUclRoundToSim === 0) return;
  
  for (var i = 0; i < seasonSchedule.length; i++) {
    var f = seasonSchedule[i];
    if (f.type === 'ucl' && f.round <= maxUclRoundToSim && !f.played) {
      var homeRating = 80;
      var awayRating = 80;
      
      var homeClubObj = findClubByNameGlobally(f.home);
      var awayClubObj = findClubByNameGlobally(f.away);
      if (homeClubObj) homeRating = homeClubObj.rating;
      if (awayClubObj) awayRating = awayClubObj.rating;
      
      var diff = homeRating - awayRating;
      var homeXg = Math.max(0.2, 1.35 * (1 + diff / 70)) * 1.05;
      var awayXg = Math.max(0.2, 1.35 * (1 - diff / 70));
      
      var hg, ag;
      if (typeof samplePoissonGoals === 'function') {
        hg = samplePoissonGoals(homeXg);
        ag = samplePoissonGoals(awayXg);
      } else {
        function localPoisson(L){
          var k=0, p=Math.exp(-L), c=p, r=Math.random();
          while(r>c && k<8){ k++; p*=L/k; c+=p; }
          return k;
        }
        hg = localPoisson(homeXg);
        ag = localPoisson(awayXg);
      }
      
      hg = Math.max(0, Math.min(6, hg));
      ag = Math.max(0, Math.min(6, ag));
      
      f.played = true;
      f.score = { homeScore: hg, awayScore: ag };
      
      if (f.home === selClub.name || f.away === selClub.name) {
        var isHome = f.home === selClub.name;
        var myGoals = isHome ? hg : ag;
        var oppGoals = isHome ? ag : hg;
        
        managerProfile.history.goalsFor += myGoals;
        managerProfile.history.goalsAgainst += oppGoals;
        
        if (myGoals > oppGoals) {
          managerProfile.history.wins++;
          managerProfile.rating = Math.min(99, managerProfile.rating + 1);
        } else if (myGoals === oppGoals) {
          managerProfile.history.draws++;
        } else {
          managerProfile.history.losses++;
          managerProfile.rating = Math.max(10, managerProfile.rating - 1);
        }
      }
    }
  }
}

/* ════════════════════════════════════════════
   TEAM MANAGEMENT SCREEN
════════════════════════════════════════════ */
var tmgtCurrentTab    = 'overview';
var tmgtCurrentSub    = 'attackers';
var tmgtSelectedPlayer = null;

/* Form labels based on placeholder random — real algo comes later */
var FORM_LABELS = ['Poor','Average','Good','Excellent','Prime'];
var FORM_CLASSES = ['form-poor','form-average','form-good','form-excellent','form-prime'];

function getPlayerForm(){
  var idx = Math.floor(Math.random() * FORM_LABELS.length);
  return {label: FORM_LABELS[idx], cls: FORM_CLASSES[idx]};
}

function openTeamManagementScreen(){
  /* The nav shell owns Team Management now (Squad / Tactics / Assignments).
     Opening the legacy placeholder screen here would bypass those views. */
  if(window.fbNav && typeof window.fbNav.openCard === 'function'){
    window.fbNav.openCard('squad','tm');
    return;
  }
  showScreen('teamManagementScreen');
}

function switchTmgtTab(tab){
  tmgtCurrentTab = tab;
  ['overview','stats'].forEach(function(t){
    var pane = document.getElementById('tmgtPane-'+t);
    var btn  = document.getElementById('tmgtTab-'+t);
    if(pane) pane.style.display = (t===tab) ? 'flex' : 'none';
    if(btn)  btn.classList.toggle('active', t===tab);
  });
}

function switchTmgtSub(sub){
  tmgtCurrentSub = sub;
  ['attackers','defenders'].forEach(function(s){
    var pane = document.getElementById('tmgtStats'+s.charAt(0).toUpperCase()+s.slice(1));
    var btn  = document.getElementById('tmgtSub-'+s);
    if(pane) pane.style.display = (s===sub) ? 'flex' : 'none';
    if(btn)  btn.classList.toggle('active', s===sub);
  });
}

/* ── Build overview rows ── */
function buildTmgtOverview(){
  var list = document.getElementById('tmgtOverviewList');
  if(!list) return;
  list.innerHTML = '';

  var players = getMySquadPlayers();
  players.forEach(function(p){
    var form = getPlayerForm();
    var row  = document.createElement('div');
    row.className = 'tmgt-row';
    row.innerHTML =
      '<div class="tmgt-row-name">'+p.n.split(' ').slice(-1)[0]+'</div>'+
      '<div class="tmgt-row-val">'+p.ovr+'</div>'+
      '<div class="tmgt-row-val">'+(p.age||'--')+'</div>'+
      '<div class="tmgt-row-val '+form.cls+'">'+form.label+'</div>';
    row.onclick = function(){
      document.querySelectorAll('#tmgtOverviewList .tmgt-row').forEach(function(r){ r.classList.remove('active'); });
      row.classList.add('active');
      showTmgtPlayerInfo(p, form);
    };
    list.appendChild(row);
  });
}

/* ── Show player info in right panel ── */
function showTmgtPlayerInfo(player, form){
  tmgtSelectedPlayer = player;
  document.getElementById('tmgtInfoEmpty').style.display = 'none';
  var card = document.getElementById('tmgtInfoCard');
  card.style.display = 'flex';

  var s = (typeof trPlayerStats!=='undefined'&&trPlayerStats&&trPlayerStats[player.n]) ? trPlayerStats[player.n] : player;
  var def = s.def!==undefined ? s.def : (player['def_']!==undefined?player['def_']:60);

  _tmgtSet('tmgtInfoOvr',  s.ovr||player.ovr||'--');
  _tmgtSet('tmgtInfoName', player.n);
  _tmgtSet('tmgtInfoPos',  player.pos);
  _tmgtSet('tmgtInfoAge',  player.age||'--');
  _tmgtSet('tmgtInfoClub', player.tm||selClub.name);
  _tmgtSet('tmgtInfoNat',  player.nat||'--');

  var formEl = document.getElementById('tmgtInfoForm');
  if(formEl){ formEl.textContent = form.label; formEl.className = 'tmgt-info-val '+form.cls; }

  _tmgtBar('Pac', s.pac||player.pac||0);
  _tmgtBar('Sho', s.sho||player.sho||0);
  _tmgtBar('Pas', s.pas||player.pas||0);
  _tmgtBar('Dri', s.dri||player.dri||0);
  _tmgtBar('Def', def);
  _tmgtBar('Phy', s.phy||player.phy||0);
}

function _tmgtSet(id, val){
  var el = document.getElementById(id); if(el) el.textContent = val;
}
function _tmgtBar(stat, val){
  var b = document.getElementById('tmgtBar'+stat);
  var v = document.getElementById('tmgtVal'+stat);
  var col = val>=80?'#0ea872':val>=65?'#e8a020':'#e84040';
  if(b){ b.style.width=val+'%'; b.style.background=col; }
  if(v) v.textContent = val;
}

/* ── Build stats tab ── */
function buildTmgtStats(){
  var players = getMySquadPlayers();

  var atkPositions = ['ST','CF','LW','RW','CAM','LM','RM','CM'];
  var defPositions = ['CB','LB','RB','LWB','RWB','CDM','GK'];

  var attackers = players.filter(function(p){ return atkPositions.indexOf(p.pos)>-1; });
  var defenders = players.filter(function(p){ return defPositions.indexOf(p.pos)>-1; });

  buildTmgtStatRows('tmgtAttackersList', attackers, 'attacker');
  buildTmgtStatRows('tmgtDefendersList', defenders, 'defender');
}

function buildTmgtStatRows(listId, players, type){
  var list = document.getElementById(listId);
  if(!list) return;
  list.innerHTML = '';
  players.forEach(function(p){
    var s = (typeof getPlayerSeasonStat === 'function') ? getPlayerSeasonStat(p.n) : null;
    var rating = (s && s.avgRating !== null) ? s.avgRating.toFixed(1) : '--';
    var row = document.createElement('div');
    row.className = 'tmgt-row';
    if(type === 'attacker'){
      row.innerHTML =
        '<div class="tmgt-row-name">'+p.n.split(' ').slice(-1)[0]+'</div>'+
        '<div class="tmgt-row-val">'+(s ? s.goals : 0)+'</div>'+
        '<div class="tmgt-row-val">'+(s ? s.assists : 0)+'</div>'+
        '<div class="tmgt-row-val">'+rating+'</div>'+
        '<div class="tmgt-row-val">'+(s ? s.apps : 0)+'</div>';
    } else {
      row.innerHTML =
        '<div class="tmgt-row-name">'+p.n.split(' ').slice(-1)[0]+'</div>'+
        '<div class="tmgt-row-val">'+(s ? s.apps : 0)+'</div>'+
        '<div class="tmgt-row-val">'+(s ? s.cleanSheets : 0)+'</div>'+
        '<div class="tmgt-row-val">'+(s ? (s.yellowCards + s.redCards) : 0)+'</div>'+
        '<div class="tmgt-row-val">'+rating+'</div>';
    }
    list.appendChild(row);
  });
}

/* ── Helper: get all my squad players ── */
function getMySquadPlayers(){
  var players = [];
  if(typeof sqLineup !== 'undefined'){
    Object.keys(sqLineup).forEach(function(k){ if(sqLineup[k]) players.push(sqLineup[k]); });
  }
  if(typeof sqBench !== 'undefined'){
    sqBench.forEach(function(p){ if(p) players.push(p); });
  }
  if(players.length === 0 && typeof PLAYERS !== 'undefined' && selClub){
    for(var i=0;i<PLAYERS.length;i++){
      if(PLAYERS[i].tm===selClub.name) players.push(PLAYERS[i]);
    }
  }
  return players;
}
