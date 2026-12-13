/* ═══════════════════════════════════════════════════════════
   academy.js — Academy UI (Youth Squad · Development · Staff)
   Renders from the systems in youthplayers.js. Fully data-driven:
   populating YOUTHPLAYERS feeds Youth Squad + Development Plans,
   scout assignments generate real players into the same store.
═══════════════════════════════════════════════════════════ */

var ythSelected = null;     /* Youth Squad selection */
var ythDevSel   = null;     /* Development Plans selection */
var ythScoutSel = null;     /* Hire-table selection */
var ythStaffSel = null;     /* Hired-staff selection */
var ythView     = 'hub';    /* hub | squad | devplans | staff */

var YOUTH_POS_ORDER = ['GK','CB','LB','RB','CDM','CM','CAM','LM','RM','LW','RW','ST','CF'];

/* Reference sub-attributes per category (devplans.jpg) */
var YOUTH_ATTR_TREE = [
  { cat:'Pace',      key:'pac',  subs:['Sprint Speed','Acceleration'] },
  { cat:'Shooting',  key:'sho',  subs:['Finishing','Att. Position','Shot Power','Long Shots','Penalties','Volleys'] },
  { cat:'Passing',   key:'pas',  subs:['Vision','Crossing','FK Accuracy','Short Pass','Long Pass','Curve'] },
  { cat:'Dribbling', key:'dri',  subs:['Agility','Balance','Reactions','Composure','Ball Control','Dribbling'] },
  { cat:'Defending', key:'def_', subs:['Interceptions','Heading Acc','Def Awareness','Stand Tackle','Slide Tackle'] },
  { cat:'Physical',  key:'phy',  subs:['Jumping','Stamina','Strength','Aggression'] }
];

var YOUTH_FLAGS = {
  'England':'🏴󠁧󠁢󠁥󠁮󠁧󠁿','Scotland':'🏴󠁧󠁢󠁳󠁣󠁴󠁿','Wales':'🏴󠁧󠁢󠁷󠁬󠁳󠁿','Ireland':'🇮🇪','France':'🇫🇷','Germany':'🇩🇪',
  'Spain':'🇪🇸','Portugal':'🇵🇹','Italy':'🇮🇹','Netherlands':'🇳🇱','Belgium':'🇧🇪','Croatia':'🇭🇷',
  'Denmark':'🇩🇰','Sweden':'🇸🇪','Norway':'🇳🇴','Poland':'🇵🇱','Serbia':'🇷🇸','Turkey':'🇹🇷',
  'Brazil':'🇧🇷','Argentina':'🇦🇷','Uruguay':'🇺🇾','Colombia':'🇨🇴','Nigeria':'🇳🇬','Ghana':'🇬🇭',
  'Senegal':'🇸🇳','Morocco':'🇲🇦','Algeria':'🇩🇿','Ivory Coast':'🇨🇮','Cameroon':'🇨🇲','Mali':'🇲🇱',
  'DR Congo':'🇨🇩','Japan':'🇯🇵','South Korea':'🇰🇷','USA':'🇺🇸','Mexico':'🇲🇽','Austria':'🇦🇹',
  'Switzerland':'🇨🇭','Czechia':'🇨🇿','Ukraine':'🇺🇦','Greece':'🇬🇷','Bulgaria':'🇧🇬'
};
function youthFlag(nat){ return YOUTH_FLAGS[nat] || '🏳️'; }

function youthStarStr(v){
  var out='', n=Math.max(0,Math.min(5,Math.round(v)));
  for(var i=0;i<5;i++) out += i<n ? '★' : '☆';
  return out;
}
function youthAttrColor(v){ return v>=70 ? '#3ddc84' : v>=60 ? '#e8a020' : v>=50 ? '#d9a441' : '#e87040'; }

/* Deterministic per-(player,sub-attr) offset — believable stable numbers */
function _ythHash(s){ var h=0; for(var i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))%9973; return h; }
function youthSubAttr(p, catKey, label){
  var base = p[catKey] !== undefined ? p[catKey] : p.ovr;
  var off = (_ythHash(p.n + label) % 9) - 4;
  return Math.max(20, Math.min(99, Math.round(base + off)));
}
function youthSkillStars(p, label){
  return 2 + (_ythHash(p.n + label) % 3); /* 2–4 stars */
}
function youthPotentialLow(p){
  return Math.max(p.ovr, p.potMin || Math.max(p.ovr, (p.pot||p.ovr) - 10));
}

function _ythSorted(list){
  return list.slice().sort(function(a,b){
    var pa = YOUTH_POS_ORDER.indexOf(a.pos), pb = YOUTH_POS_ORDER.indexOf(b.pos);
    if(pa !== pb) return pa - pb;
    return b.pot - a.pot;
  });
}

/* ═══════════════ ENTRY POINTS (used by index.html + nav) ═══════════════ */

function buildAcademyScreen(){
  if(typeof selClub === 'undefined' || !selClub) return;
  if(!ACADEMY.tourOpponent && typeof setupYouthTournament === 'function') setupYouthTournament();
  showAcademyHub();
  refreshAcademyAll();
}

/* ── Temporary top-nav sub-tabs — same scrollable chip mechanism as Squad Hub ── */
var ACADEMY_NAV_TABS = [
  { key:'squad',    label:'Youth Squad',       fn:'openAcademyYouthSquad' },
  { key:'devplans', label:'Development Plans', fn:'openAcademyDevPlans' },
  { key:'staff',    label:'Youth Staff',       fn:'openAcademyStaff' }
];
function acClearNavTabs(){
  document.querySelectorAll('#homeScreen .fc26-nav-tabs .ac-nav-tab').forEach(function(c){ c.remove(); });
}
function acBuildNavTabs(activeKey){
  var bar = document.querySelector('#homeScreen .fc26-nav-tabs');
  if(!bar) return;
  acClearNavTabs();
  ACADEMY_NAV_TABS.forEach(function(t){
    var chip = document.createElement('span');
    chip.className = 'fc26-nav-tab ac-nav-tab' + (t.key === activeKey ? ' is-on' : '');
    chip.textContent = t.label;
    chip.onclick = function(){ window[t.fn](); };
    bar.appendChild(chip);
  });
}

function _academyShowView(v){
  ythView = v;
  var card = document.getElementById('academyCardView');
  var sq   = document.getElementById('academySquadView');
  var dv   = document.getElementById('academyDevView');
  var st   = document.getElementById('academyStaffView');
  var rail = document.getElementById('academySubTabs');
  if(card) card.style.display = (v==='hub') ? 'flex' : 'none';
  if(sq)   sq.classList.toggle('is-open', v==='squad');
  if(dv)   dv.classList.toggle('is-open', v==='devplans');
  if(st)   st.classList.toggle('is-open', v==='staff');
  /* sub-tabs live in the top nav bar now (scrollable, like Squad Hub) —
     the old in-panel rail is retired */
  if(rail) rail.style.display = 'none';
  if(v === 'hub') acClearNavTabs(); else acBuildNavTabs(v);
}

function showAcademyHub(){ _academyShowView('hub'); }

function openAcademyYouthSquad(){
  playClick(); _academyShowView('squad');
  renderYouthSquad();
  if(typeof unifiedNav !== 'undefined' && unifiedNav) unifiedNav.sub('academy','squad','Youth Squad');
}
function openAcademyDevPlans(){
  playClick(); _academyShowView('devplans');
  renderYouthDevPlans();
  if(typeof unifiedNav !== 'undefined' && unifiedNav) unifiedNav.sub('academy','devplans','Development Plans');
}
function openAcademyStaff(){
  playClick(); _academyShowView('staff');
  renderYouthStaff();
  if(typeof unifiedNav !== 'undefined' && unifiedNav) unifiedNav.sub('academy','staff','Youth Staff');
}

/* Re-render whichever academy view is live (used after scouting/progress ticks) */
function refreshAcademyAll(){
  if(ythView === 'hub')         renderAcademyHub();
  else if(ythView === 'squad')  renderYouthSquad();
  else if(ythView === 'devplans') renderYouthDevPlans();
  else if(ythView === 'staff')  renderYouthStaff();
}

/* ═══════════════ HUB (ref: academy.jpg) ═══════════════ */
function renderAcademyHub(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var squad = getYouthPlayers();

  /* — Youth Tournament card — */
  var t = ACADEMY.tourOpponent;
  var elStage = document.getElementById('acTourStage');
  var elDays  = document.getElementById('acTourDays');
  var elHome  = document.getElementById('acTourHome');
  var elAway  = document.getElementById('acTourAway');
  var elBtn   = document.getElementById('acTourBtn');
  if(elStage) elStage.textContent = t ? ACADEMY.tourStage : 'No tournament';
  if(elDays)  elDays.textContent  = t ? 'Ends in ' + ACADEMY.tourDaysLeft + ' days' : '—';
  if(elHome)  elHome.textContent  = t ? getShortClubName(t.name) : '—';
  if(elAway)  elAway.textContent  = t ? getShortClubName(t.name) : '—';
  if(elBtn){
    elBtn.textContent = ACADEMY.tourEntered ? 'Entered ✓' : 'Enter Tournament';
    elBtn.style.opacity = ACADEMY.tourEntered ? .55 : 1;
  }

  /* — Youth Squad card: top 3 by potential — */
  var top = squad.slice().sort(function(a,b){ return b.pot - a.pot; }).slice(0,3);
  var listEl = document.getElementById('acHubSquadList');
  if(listEl){
    if(top.length === 0){
      listEl.innerHTML = '<div class="ac-hub-empty">No youth players yet.<br>Hire a scout to find talent.</div>';
    } else {
      listEl.innerHTML = top.map(function(p){
        return '<div class="ac-hub-player" onclick="openAcademyYouthSquad()">' +
          '<div class="ac-hub-av" style="background:'+avatarStyle(p.n)+'">'+initials(p.n)+'</div>' +
          '<div class="ac-hub-pinfo"><div class="ac-hub-pname">'+p.n+'</div>' +
          '<div class="ac-hub-pmeta">'+p.pos+' &middot; Pot: <span style="color:#5ad6e6">'+youthPotentialLow(p)+'-'+p.pot+'</span></div></div>' +
          '<div class="ac-hub-ovr">'+p.ovr+'</div></div>';
      }).join('');
    }
  }
  var cntEl = document.getElementById('acHubSquadCount');
  if(cntEl) cntEl.textContent = squad.length ? squad.length + ' players' : 'Highest Potential';

  /* — Youth Scouts card — */
  var s = ACADEMY.scouts[0];
  var elSName = document.getElementById('acHubScoutName');
  var elSExp  = document.getElementById('acHubScoutExp');
  var elSJud  = document.getElementById('acHubScoutJud');
  var elSSc   = document.getElementById('acHubScouting');
  var elSF    = document.getElementById('acHubFound');
  if(elSName) elSName.textContent = s ? s.f + ' ' + s.l : 'No scouts hired';
  if(elSExp)  elSExp.textContent  = s ? youthStarStr(s.exp) : '☆☆☆☆☆';
  if(elSJud)  elSJud.textContent  = s ? youthStarStr(s.jud) : '☆☆☆☆☆';
  if(elSSc){
    var a = s ? ACADEMY.assignments.find(function(x){ return x.scoutId === s.id; }) : null;
    elSSc.innerHTML = a ? '<span style="color:#5ad6e6;font-size:11px;">' + a.region + '</span><span style="font-size:6.5px;color:rgba(214,225,239,.5);">' + a.left + 'w left</span>'
                        : '<span class="ac-na">N/A</span><span class="ac-sub">No scouting criteria</span>';
  }
  if(elSF) elSF.innerHTML = '<span class="ac-found-num">' + ACADEMY.history.length + '</span><span class="ac-sub">' +
    (ACADEMY.history.length ? 'Players Found' : 'No Players Found') + '</span>';

  /* — Youth Development info card (real academy state) — */
  var avgPot = squad.length ? Math.round(squad.reduce(function(s2,p){ return s2+p.pot; },0)/squad.length) : 0;
  var lvlEl  = document.getElementById('acHubLevel');
  var cnt2El = document.getElementById('acHubSquadSize');
  var potEl  = document.getElementById('acHubAvgPot');
  var plansEl= document.getElementById('acHubPlans');
  if(lvlEl)  lvlEl.textContent = ACADEMY.academyLevel;
  if(cnt2El) cnt2El.textContent = squad.length;
  if(potEl)  potEl.textContent = avgPot || '—';
  if(plansEl){
    var ib=0,ii=0,ir=0;
    squad.forEach(function(p){ var pl=ACADEMY.plans[p.n]||'balanced'; if(pl==='balanced')ib++; else if(pl==='intense')ii++; else ir++; });
    plansEl.innerHTML = '<span style="color:#3ddc84;">'+ib+' Balanced</span> · <span style="color:#e8a020;">'+ii+' Intense</span> · <span style="color:#4aa8ff;">'+ir+' Recovery</span>';
  }
}

function enterYouthTournamentUI(){ if(typeof enterYouthTournament === 'function') enterYouthTournament(); }

/* ═══════════════ YOUTH SQUAD ═══════════════ */
function renderYouthSquad(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var list = _ythSorted(getYouthPlayers());
  var body = document.getElementById('acSqTableBody');
  if(body){
    if(list.length === 0){
      body.innerHTML = '<div class="ac-empty">No youth players. Hire a Youth Scout to find talent.</div>';
    } else {
      body.innerHTML = list.map(function(p){
        var sel = ythSelected && ythSelected.n === p.n;
        var planKey = ACADEMY.plans[p.n] || 'balanced';
        var plan = YOUTH_DEV_PLANS[planKey] || YOUTH_DEV_PLANS.balanced;
        var parts = p.n.split(' ');
        var shortName = parts.length > 1 ? parts[0].charAt(0) + '. ' + parts.slice(1).join(' ') : p.n;
        return '<div class="yth-row'+(sel?' is-sel':'')+'" onclick="selectYouthSquadPlayer(\''+p.n.replace(/'/g,"\\'")+'\')">' +
          '<span class="yth-cell-pos">'+p.pos+'</span>' +
          '<span class="yth-cell-name"><span class="yth-av" style="background:'+avatarStyle(p.n)+'">'+initials(p.n)+'</span>' +
            '<span class="yth-name">'+shortName+'</span></span>' +
          '<span class="yth-cell-age">'+p.age+'</span>' +
          '<span class="yth-cell-ovr">'+p.ovr+'</span>' +
          '<span class="yth-cell-pot">'+youthPotentialLow(p)+'-'+p.pot+'</span>' +
          '<span class="yth-cell-plan" style="color:'+plan.color+'">'+plan.label+'</span></div>';
      }).join('');
    }
  }
  var still = ythSelected && list.some(function(p){ return p.n === ythSelected.n; });
  if(!still) ythSelected = list[0] || null;
  renderYouthSquadInfo();
}

function selectYouthSquadPlayer(name){
  var p = getYouthPlayers().find(function(x){ return x.n === name; });
  if(!p) return;
  playClick();
  ythSelected = p;
  renderYouthSquad();
}

function renderYouthSquadInfo(){
  var p = ythSelected;
  var empty = document.getElementById('acSqEmpty');
  var card  = document.getElementById('acSqInfo');
  if(!card) return;
  if(!p){ if(empty) empty.style.display='flex'; card.style.display='none'; return; }
  if(empty) empty.style.display='none';
  card.style.display='grid';

  ensureYouthCondition(p);
  var planKey = ACADEMY.plans[p.n] || 'balanced';
  var plan = YOUTH_DEV_PLANS[planKey] || YOUTH_DEV_PLANS.balanced;

  setTxt('acSqOvr', p.ovr);
  setTxt('acSqPos', p.pos);
  setTxt('acSqFlag', youthFlag(p.nat));
  setTxt('acSqName', p.n);
  setTxt('acSqAge', p.age);
  setTxt('acSqNat', String(p.nat || '—').toUpperCase());
  setTxt('acSqPot', youthPotentialLow(p)+'-'+p.pot);
  setTxt('acSqJoined', p.joined || 'Academy player');

  var planEl = document.getElementById('acSqPlan');
  if(planEl){ planEl.textContent = plan.label; planEl.style.color = plan.color; }

  /* Available player attributes only — no invented GK-specific values. */
  var attrs = document.getElementById('acSqAttrs');
  if(attrs){
    attrs.innerHTML = YOUTH_ATTR_TREE.map(function(a){
      var v = p[a.key];
      return '<div class="yth-attr">' +
        '<span class="yth-attr-lbl">'+a.cat.slice(0,3)+'</span>' +
        '<span class="yth-attr-val" style="color:'+youthAttrColor(v)+'">'+v+'</span></div>';
    }).join('');
  }

  var need = youthXpNeeded(p), xp = ACADEMY.xp[p.n] || 0;
  setTxt('acSqXpVal', xp + ' / ' + need + ' XP');
  var btn = document.getElementById('acSqPlanBtn');
  if(btn) btn.textContent = 'Change Plan (' + plan.label + ')';
}

function cycleYouthDevPlanFromSquad(){
  if(!ythSelected){ showToast('Select a player first!'); return; }
  var cur = ACADEMY.plans[ythSelected.n] || 'balanced';
  var next = YOUTH_PLAN_ORDER[(YOUTH_PLAN_ORDER.indexOf(cur)+1) % YOUTH_PLAN_ORDER.length];
  setYouthPlan(ythSelected, next);
  playClick();
  showToast(ythSelected.n.split(' ').slice(-1)[0]+' → '+YOUTH_DEV_PLANS[next].label);
  renderYouthSquad();
}

function setYouthPlanUI(planKey){
  if(!ythSelected) return;
  if(typeof setYouthPlan === 'function') setYouthPlan(ythSelected, planKey);
  playClick();
  showToast(ythSelected.n.split(' ').slice(-1)[0]+' → '+YOUTH_DEV_PLANS[planKey].label+' plan');
  renderYouthSquadInfo();
}

/* ═══════════════ DEVELOPMENT PLANS (ref: Academy_Devlopmentplans.jpg) ═══════════════ */
function renderYouthDevPlans(){
  if(typeof selClub === 'undefined' || !selClub) return;
  var list = _ythSorted(getYouthPlayers());
  var body = document.getElementById('acDvList');
  if(body){
    if(list.length === 0){
      body.innerHTML = '<div class="ac-empty">No youth players yet.</div>';
    } else {
      body.innerHTML = list.map(function(p){
        var sel = ythDevSel && ythDevSel.n === p.n;
        var plan = YOUTH_DEV_PLANS[ACADEMY.plans[p.n]||'balanced'];
        return '<div class="ac-dv-row'+(sel?' is-sel':'')+'" onclick="selectYouthDevPlayer(\''+p.n.replace(/'/g,"\\'")+'\')">' +
          '<span class="ac-cell-pos">'+p.pos+'</span>' +
          '<span class="ac-cell-av" style="background:'+avatarStyle(p.n)+'">'+initials(p.n)+'</span>' +
          '<span class="ac-dv-pinfo"><span class="ac-dv-pname">'+p.n.split(' ').slice(-1)[0].toUpperCase()+'</span>' +
          '<span class="ac-dv-plan" style="color:'+plan.color+'">'+plan.label+'</span></span></div>';
      }).join('');
    }
  }
  var still = ythDevSel && list.some(function(p){ return p.n === ythDevSel.n; });
  if(!still) ythDevSel = list[0] || null;
  renderYouthDevInfo();
}

function selectYouthDevPlayer(name){
  var p = getYouthPlayers().find(function(x){ return x.n === name; });
  if(!p) return;
  playClick();
  ythDevSel = p;
  renderYouthDevPlans();
}

function renderYouthDevInfo(){
  var p = ythDevSel;
  var wrap = document.getElementById('acDvPanel');
  if(!wrap) return;
  if(!p){ wrap.innerHTML = '<div class="ac-empty">Select a youth player</div>'; return; }
  ensureYouthCondition(p);
  var planKey = ACADEMY.plans[p.n] || 'balanced';
  var plan = YOUTH_DEV_PLANS[planKey];
  var need = youthXpNeeded(p), xp = ACADEMY.xp[p.n]||0;
  var gain = ACADEMY.lastXpGain ? (ACADEMY.lastXpGain[p.n]||0) : 0;
  var ratio = gain / need;
  var matchXp = ratio < 0.10 ? ['Very Poor','#e87040'] : ratio < 0.20 ? ['Poor','#e87040']
              : ratio < 0.35 ? ['Average','#e8a020'] : ratio < 0.60 ? ['Good','#3ddc84'] : ['Excellent','#3ddc84'];
  var c = trPlayerCondition[youthCondKey(p)];
  var sharp = c ? c.sharpness : 50;
  var devBonus = sharp >= 70 ? ['High','#3ddc84'] : sharp >= 45 ? ['Normal','#e8a020'] : ['Low','#e87040'];
  var weeks = p.ovr >= p.pot ? 0 : youthWeeksToLevel(p);

  var g = (ACADEMY.growth && ACADEMY.growth[p.n]) || {};

  function attrCol(a){
    var v = p[a.key];
    var subs = a.subs.map(function(lbl){
      var sv = youthSubAttr(p, a.key, lbl);
      var arrow = g[a.key] ? ' <span class="ac-up">▲</span>' : '';
      return '<div class="ac-sub-row"><span class="ac-sub-lbl">'+lbl+'</span><span class="ac-sub-val">'+sv+arrow+'</span></div>';
    }).join('');
    return '<div class="ac-attr-col"><div class="ac-attr-cat">'+a.cat+'</div>' +
      '<div class="ac-attr-big" style="color:'+youthAttrColor(v)+'">'+v+'</div>' + subs + '</div>';
  }

  wrap.innerHTML =
    '<div class="ac-dv-head">' +
      '<div class="ac-dv-planname" style="color:'+plan.color+'">'+plan.label+'</div>' +
      '<div class="ac-dv-stats">' +
        '<div class="ac-dv-stat"><span class="ac-dv-lbl">Match XP</span><span style="color:'+matchXp[1]+'">'+matchXp[0]+' '+(gain>0?'▲':'▼')+'</span></div>' +
        '<div class="ac-dv-stat"><span class="ac-dv-lbl">Dev. Bonus</span><span style="color:'+devBonus[1]+'">'+devBonus[0]+'</span></div>' +
      '</div>' +
      '<div class="ac-dv-level">' +
        '<div class="ac-dv-lvl-row"><span class="ac-dv-lbl">Level up in '+(p.ovr+1)+' &middot;</span><span style="color:#5ad6e6;">'+(weeks? weeks+' weeks' : 'MAX')+'</span><span class="ac-dv-ovr">'+p.ovr+'</span></div>' +
        '<div class="ac-dv-xpbar"><div class="ac-dv-xpfill" style="width:'+Math.min(100,Math.round(xp/need*100))+'%"></div></div>' +
        '<div class="ac-dv-lbl" style="margin-top:3px;">Role Growth <span style="color:#eef2ff;">'+plan.label+'</span></div>' +
      '</div>' +
      '<div class="ac-dv-pot"><span class="ac-dv-lbl">Potential</span><span class="ac-dv-potval">'+youthPotentialLow(p)+'-'+p.pot+'</span></div>' +
    '</div>' +
    '<div class="ac-dv-attrs">' + YOUTH_ATTR_TREE.map(attrCol).join('') + '</div>' +
    '<div class="ac-dv-foot">' +
      '<span class="ac-dv-sm">SM <span style="color:#fbbf24;">'+youthStarStr(youthSkillStars(p,'SM'))+'</span></span>' +
      '<span class="ac-dv-sm">WF <span style="color:#fbbf24;">'+youthStarStr(youthSkillStars(p,'WF'))+'</span></span>' +
      '<button class="ac-dv-cycle" onclick="cycleYouthDevPlan()">Change Plan ('+plan.label+')</button>' +
      '<span class="ac-dv-weeks">'+(ACADEMY.weeksTrained[p.n]||0)+' weeks on plan</span>' +
    '</div>';
}

function cycleYouthDevPlan(){
  if(!ythDevSel){ showToast('Select a player first!'); return; }
  var cur = ACADEMY.plans[ythDevSel.n] || 'balanced';
  var next = YOUTH_PLAN_ORDER[(YOUTH_PLAN_ORDER.indexOf(cur)+1) % YOUTH_PLAN_ORDER.length];
  setYouthPlan(ythDevSel, next);
  playClick();
  showToast(ythDevSel.n.split(' ').slice(-1)[0]+' → '+YOUTH_DEV_PLANS[next].label);
  renderYouthDevPlans();
}

/* ═══════════════ YOUTH STAFF (ref: academy_youthscout.jpg) ═══════════════ */
function renderYouthStaff(){
  if(typeof selClub === 'undefined' || !selClub) return;
  if(typeof buildScoutPool === 'function') buildScoutPool();

  /* header budget */
  var bEl = document.getElementById('acStBudget');
  if(bEl) bEl.textContent = typeof formatBudgetDisplay === 'function' ? formatBudgetDisplay(selClub.budget) : academyMoney(academyBudgetNumber());

  /* hire table */
  var body = document.getElementById('acStTable');
  if(body){
    body.innerHTML = ACADEMY.scoutPool.map(function(s){
      if(s.hired) return '';
      var sel = ythScoutSel && ythScoutSel.id === s.id;
      return '<div class="ac-st-row'+(sel?' is-sel':'')+'" onclick="selectYouthScout(\''+s.id+'\')">' +
        '<span class="ac-st-name"><span class="ac-st-first">'+s.f+'</span>' +
        '<span class="ac-st-last">'+youthFlag(s.nat)+' '+s.l+'</span></span>' +
        '<span class="ac-st-exp">'+youthStarStr(s.exp)+'</span>' +
        '<span class="ac-st-jud">'+youthStarStr(s.jud)+'</span>' +
        '<span class="ac-st-cost">'+academyMoney(s.cost)+'</span></div>';
    }).join('') || '<div class="ac-empty">All available scouts hired</div>';
  }
  var hireBtn = document.getElementById('acStHireBtn');
  if(hireBtn){
    hireBtn.style.opacity = ythScoutSel ? 1 : .45;
    hireBtn.textContent = ythScoutSel ? 'HIRE ' + ythScoutSel.l.toUpperCase() + ' · ' + academyMoney(ythScoutSel.cost) : 'SELECT A SCOUT';
  }

  /* hired staff panel */
  var staffWrap = document.getElementById('acStStaff');
  if(staffWrap){
    if(ACADEMY.scouts.length === 0){
      staffWrap.innerHTML = '<div class="ac-empty">No youth staff yet. Hire a scout above to start finding wonderkids.</div>';
    } else {
      staffWrap.innerHTML = ACADEMY.scouts.map(function(s){
        var a = ACADEMY.assignments.find(function(x){ return x.scoutId === s.id; });
        var sel = ythStaffSel && ythStaffSel.id === s.id;
        var regions = YOUTH_REGIONS.map(function(r){
          return '<option'+(s.region===r?' selected':'')+'>'+r+'</option>';
        }).join('');
        var criteria = ['Any','High Potential','Position Need'].map(function(cr){
          return '<option'+(s.criteria===cr?' selected':'')+'>'+cr+'</option>';
        }).join('');
        return '<div class="ac-staff-card'+(sel?' is-sel':'')+'" onclick="selectYouthStaffCard(\''+s.id+'\')">' +
          '<div class="ac-staff-top"><span class="ac-staff-name">'+s.f+' '+s.l+'</span>' +
          '<span class="ac-staff-stars">'+youthStarStr(s.exp)+' / '+youthStarStr(s.jud)+'</span>' +
          '<button class="ac-staff-release" onclick="event.stopPropagation();releaseYouthScoutUI(\''+s.id+'\')">Release</button></div>' +
          '<div class="ac-staff-controls" onclick="event.stopPropagation();">' +
            '<label class="ac-staff-lbl">Region<select class="ac-staff-sel" onchange="assignYouthScoutUI(\''+s.id+'\',this.value,null)">'+regions+'</select></label>' +
            '<label class="ac-staff-lbl">Criteria<select class="ac-staff-sel" onchange="assignYouthScoutUI(\''+s.id+'\',null,this.value)">'+criteria+'</select></label>' +
            '<button class="ac-staff-start" onclick="startYouthScoutingUI(\''+s.id+'\')" '+(s.status==='scouting'?'disabled style="opacity:.4;"':'')+'>Start Scouting</button>' +
          '</div>' +
          (a ? '<div class="ac-staff-prog"><span>Scouting '+a.region+' — '+a.left+' of '+a.total+' weeks left</span>' +
               '<div class="ac-dv-xpbar"><div class="ac-dv-xpfill" style="width:'+Math.round((a.total-a.left)/a.total*100)+'%"></div></div></div>' : '') +
        '</div>';
      }).join('');
    }
  }

  /* recently found players */
  var hist = document.getElementById('acStHistory');
  if(hist){
    hist.innerHTML = ACADEMY.history.length === 0
      ? '<div class="ac-empty">No scouting results yet.</div>'
      : ACADEMY.history.slice(0,8).map(function(h){
          return '<div class="ac-hist-row"><span class="ac-hist-name">'+h.n+'</span>' +
            '<span class="ac-hist-meta">'+h.pos+' · '+h.age+'y · OVR '+h.ovr+' · Pot '+h.pot+'</span>' +
            '<span class="ac-hist-by">'+h.region+' · '+h.by+'</span></div>';
        }).join('');
  }
}

function selectYouthScout(id){
  playClick();
  ythScoutSel = ACADEMY.scoutPool.find(function(s){ return s.id === id && !s.hired; }) || null;
  renderYouthStaff();
}
function selectYouthStaffCard(id){
  playClick();
  ythStaffSel = ACADEMY.scouts.find(function(s){ return s.id === id; }) || null;
  renderYouthStaff();
}

function hireYouthScoutUI(){
  if(!ythScoutSel){ showToast('Select a scout first'); return; }
  hireAcademyScout(ythScoutSel.id);
  ythScoutSel = null;
}
function releaseYouthScoutUI(id){ releaseAcademyScout(id); }
function assignYouthScoutUI(id, region, criteria){ assignYouthScout(id, region, criteria); }
function startYouthScoutingUI(id){
  var s = ACADEMY.scouts.find(function(x){ return x.id === id; });
  if(!s) return;
  if(!s.region){ showToast('Choose a region first'); return; }
  startYouthScouting(id);
}

/* helper */
function setTxt(id, v){ var el = document.getElementById(id); if(el) el.textContent = v; }
