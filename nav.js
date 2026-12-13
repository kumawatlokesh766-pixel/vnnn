/* ══════════════════════════════════════════════════════════════
   nav.js — Career navigation shell (v0.2.18)

   Two states:
     LANDING  → nav = Home | Central Notifications Squad …   (carousel only)
     FOCUSED  → nav = Home | Section  Subtab | option option …

   Everything is configuration-driven (SECTIONS → cards → tabs), so a
   new subtab or inner option is one object elsewhere in this file.
   See navigation.md for the full explanation.
══════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  var home     = document.getElementById('homeScreen');
  var carousel = document.getElementById('fbCarousel');
  var viewport = document.getElementById('fbViewport');
  var track    = document.getElementById('fbTrack');
  var dotsHost = document.getElementById('fbDots');
  var primary  = document.getElementById('fbPrimaryNav');
  var focusNav = document.getElementById('fbFocusNav');
  var navHome  = document.getElementById('fbNavHome');
  var genView  = document.getElementById('fbGenView');
  var genBody  = document.getElementById('fbGenBody');
  if(!home || !carousel || !track || !primary || !focusNav) return;

  var rawShowScreen = window.showScreen;

  var EMBEDS = ['squadScreen','transferScreen','trainingScreen','financesScreen',
                'leagueTableScreen','mediaScreen','teamManagementScreen','scoutSearchScreen'];
  var CAREER_EMBEDS = { squadScreen:1, transferScreen:1, trainingScreen:1, financesScreen:1 };

  /* ── tiny helpers ─────────────────────────────────────────── */
  function byId(id){ return document.getElementById(id); }
  function click(){ try{ if(typeof playClick === 'function') playClick(); }catch(e){} }
  function esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
  function club(){ return (typeof selClub !== 'undefined') ? selClub : null; }
  function leagueName(){ return (typeof selLeague !== 'undefined' && selLeague) ? selLeague : ''; }
  function swap(el){
    if(!el) return;
    el.classList.remove('fb-swap-in');
    void el.offsetWidth;
    el.classList.add('fb-swap-in');
  }

  /* ══════════════════════════════════════════════════════════
     CONTENT HOSTS
  ══════════════════════════════════════════════════════════ */
  function deactivateEmbeds(){
    EMBEDS.forEach(function(id){
      var el = byId(id);
      if(!el) return;
      el.classList.remove('active','exit','fb-embedded','inline-panel');
      el.style.display = '';
    });
  }
  function closeGen(){ if(genView) genView.classList.remove('is-open'); }

  function setFocusLayout(on){
    var root = document.documentElement;
    if(on){
      var nav = document.querySelector('#homeScreen > .fc26-topnav');
      var h = nav ? Math.round(nav.getBoundingClientRect().height) : 44;
      root.style.setProperty('--fb-content-top', h + 'px');
    } else {
      root.style.removeProperty('--fb-content-top');
    }
  }

  function hideContent(){
    home.classList.add('fb-section-mode');
    deactivateEmbeds();
    closeGen();
  }

  function showDashboard(){
    home.classList.remove('fb-section-mode');
    deactivateEmbeds();
    closeGen();
    swap(document.querySelector('#homeScreen .fc26-home-body'));
  }

  function showEmbed(screenId, setup){
    var el = byId(screenId);
    if(!el) return;
    home.classList.add('fb-section-mode');
    closeGen();
    EMBEDS.forEach(function(id){
      if(id === screenId) return;
      var other = byId(id);
      if(!other) return;
      other.classList.remove('active','exit','fb-embedded','inline-panel');
      other.style.display = '';
    });
    el.classList.add('fb-embedded');
    if(CAREER_EMBEDS[screenId]) el.classList.add('inline-panel');
    el.classList.remove('exit');
    el.style.display = 'flex';
    void el.offsetHeight;
    el.classList.add('active');
    if(typeof setup === 'function'){
      try{ setup(); }catch(e){ if(window.console) console.warn('shell setup failed', e); }
    }
    swap(el);
  }

  function showGenerated(html){
    home.classList.add('fb-section-mode');
    deactivateEmbeds();
    if(!genView || !genBody) return;
    genView.classList.remove('th-open');
    genBody.innerHTML = html;
    genView.classList.add('is-open');
    genBody.scrollTop = 0;
    swap(genBody);
  }

  /* ══════════════════════════════════════════════════════════
     EXISTING FEATURE OPENERS
  ══════════════════════════════════════════════════════════ */
  function squadOpen(mode, view){
    showEmbed('squadScreen', function(){
      var cards = byId('squadCardView');
      var detail = byId('squadDetailView');
      var dev = byId('squadDevelopmentView');
      var ideal = byId('squadIdealView');
      if(cards) cards.style.display = 'none';
      if(detail) detail.classList.remove('is-open');
      if(dev) dev.classList.remove('is-open');
      if(ideal) ideal.classList.remove('is-open');
      if(typeof closeSquadHub === 'function') closeSquadHub();
      if(mode === 'hub'){
        if(typeof openSquadHub === 'function') openSquadHub();
        return;
      }
      if(mode === 'dev'){
        if(dev) dev.classList.add('is-open');
        if(typeof renderDevelopmentPlan === 'function') renderDevelopmentPlan(view === 'position' ? 'position' : 'growth');
        return;
      }
      if(mode === 'ideal'){
        if(ideal) ideal.classList.add('is-open');
        if(typeof renderSquadIdeal === 'function') renderSquadIdeal();
        return;
      }
      if(detail) detail.classList.add('is-open');
      if(typeof buildSquadScreen === 'function' && club()) buildSquadScreen();
      if(typeof switchTmView === 'function') switchTmView(view || 'squad');
    });
  }

  function transfersOpen(tab){
    /* 'ng:<tab>' opens the five-tab Active Negotiations workspace. */
    var isNg = (typeof tab === 'string' && tab.indexOf('ng:') === 0);
    showEmbed('transferScreen', function(){
      var cards = byId('transferCardView');
      var detail = byId('transferDetailView');
      if(cards) cards.style.display = 'none';
      if(detail) detail.classList.add('is-open');
      var rail = document.querySelector('#transferDetailView .fc26-tr-tabs-row');
      if(isNg){
        if(typeof openActiveNegotiations === 'function') openActiveNegotiations(tab.slice(3));
        return;
      }
      if(rail){ rail.removeAttribute('data-locked'); rail.style.display = ''; }
      var ngPane = byId('tmPane-negotiations');
      if(ngPane) ngPane.style.display = 'none';
      var trTitle = document.querySelector('#transferDetailView .fc26-tm-title');
      if(trTitle) trTitle.textContent = 'Transfer Hub';
      if(typeof switchTmTab === 'function') switchTmTab(tab || 'hub');
      document.querySelectorAll('#transferDetailView .fc26-tr-tab').forEach(function(t){
        t.classList.toggle('fc26-tr-tab-active', t.id === 'tmTab-' + (tab || 'hub'));
      });
    });
  }

  function searchOpen(tab){
    showEmbed('scoutSearchScreen', function(){
      if(typeof scoutSearchOpen === 'function') scoutSearchOpen(tab || 'filters');
    });
  }

  function academyOpen(view){
    showEmbed('trainingScreen', function(){
      if(typeof buildAcademyScreen === 'function') buildAcademyScreen();
      if(view === 'squad' && typeof openAcademyYouthSquad === 'function') return openAcademyYouthSquad();
      if(view === 'devplans' && typeof openAcademyDevPlans === 'function') return openAcademyDevPlans();
      if(view === 'staff' && typeof openAcademyStaff === 'function') return openAcademyStaff();
      if(typeof showAcademyHub === 'function') showAcademyHub();
    });
  }

  function officeOpen(view){
    showEmbed('financesScreen', function(){
      if(typeof buildOfficeScreen === 'function') buildOfficeScreen();
      if(view && view !== 'hub' && typeof openOfficeCard === 'function') openOfficeCard(view);
    });
  }

  function leagueOpen(tab){
    showEmbed('leagueTableScreen', function(){
      if(typeof buildLeagueTable === 'function') buildLeagueTable();
      if(typeof switchLtTab === 'function') switchLtTab(tab || 'standings');
    });
  }

  function openFormationOverlay(){
    if(typeof openSquadSettings === 'function') openSquadSettings();
  }

  /* ══════════════════════════════════════════════════════════
     GENERIC PANE (nav-only screens)
  ══════════════════════════════════════════════════════════ */
  function teamInfoTiles(){
    var c = club();
    return '<div class="fb-grid">' +
      '<div class="fb-stat-tile"><div class="fb-stat-lbl">Club</div><div class="fb-stat-val" style="font-size:12px;">' + esc(c ? c.name : '—') + '</div></div>' +
      '<div class="fb-stat-tile"><div class="fb-stat-lbl">League</div><div class="fb-stat-val" style="font-size:12px;">' + esc(leagueName() || '—') + '</div></div>' +
      '<div class="fb-stat-tile"><div class="fb-stat-lbl">Matchday</div><div class="fb-stat-val">' + esc(typeof matchDay !== 'undefined' ? matchDay : '—') + '</div></div>' +
      '<div class="fb-stat-tile"><div class="fb-stat-lbl">Squad Rating</div><div class="fb-stat-val">' + esc(c && c.rating ? c.rating : '—') + '</div></div>' +
    '</div>';
  }

  function genericPane(card, tab){
    var tabLabel = '';
    if(tab && card.tabs){
      card.tabs.forEach(function(t){ if(t.id === tab) tabLabel = t.label; });
    }
    return '<div class="fb-pane-title">' + esc(card.title) + '</div>' +
      '<div class="fb-pane-sub">' + esc(tabLabel || card.kicker || '') + '</div>' +
      (card.desc ? '<div class="fb-row"><div class="fb-row-main"><div class="fb-row-sub">' + esc(card.desc) + '</div></div></div>' : '') +
      teamInfoTiles();
  }

  /* ── Inbox (real message store used by the Inbox subtab) ──── */
  var inboxState = {};   /* id → {read:bool, archived:bool} */
  function inboxMessages(){
    var out = [];
    var feed = (typeof mediaFeed !== 'undefined' && mediaFeed) ? mediaFeed : [];
    feed.forEach(function(post, i){
      var src = post.source;
      if(typeof MEDIA_SOURCES !== 'undefined' && MEDIA_SOURCES[post.source]) src = MEDIA_SOURCES[post.source].label;
      out.push({
        id:'m' + i,
        from:src || 'Club Wire',
        subject:post.text || '',
        body:post.text || '',
        day:'MD ' + (post.day || '—')
      });
    });
    var mp = (typeof managerProfile !== 'undefined') ? managerProfile : null;
    if(mp && mp.rumors){
      mp.rumors.forEach(function(r, i){
        var line = (typeof r === 'string') ? r : (r && (r.text || r.txt || r.msg)) || '';
        if(!line) return;
        out.push({ id:'r' + i, from:'Board & Press', subject:line, body:line, day:'Today' });
      });
    }
    return out;
  }
  function inboxPane(tab){
    tab = tab || 'inbox';
    var msgs = inboxMessages();
    var rows = '';
    msgs.forEach(function(m){
      var st = inboxState[m.id] || (inboxState[m.id] = { read:false, archived:false });
      if(tab === 'archive' ? !st.archived : st.archived) return;
      rows += '<div class="fb-row" data-msg="' + esc(m.id) + '">' +
        '<div class="fb-row-main">' +
          '<div class="fb-row-title">' + esc(m.from) + '</div>' +
          '<div class="fb-row-sub">' + esc(m.subject) + '</div>' +
        '</div>' +
        '<div class="fb-row-side">' + esc(m.day) + '</div>' +
      '</div>';
    });
    if(!rows){
      rows = '<div class="fb-empty">' + (tab === 'archive' ? 'Archive is empty.' : 'No messages yet — play matches to receive club news.') + '</div>';
    }
    return '<div class="fb-pane-title">Inbox</div>' +
      '<div class="fb-pane-sub">' + (tab === 'archive' ? 'Archive' : 'All Messages') + '</div>' + rows;
  }
  function bindInbox(){
    if(!genBody) return;
    genBody.querySelectorAll('.fb-row[data-msg]').forEach(function(row){
      row.addEventListener('click', function(){
        var id = row.getAttribute('data-msg');
        if(inboxState[id]) inboxState[id].read = true;
        row.classList.add('is-active');
      });
    });
  }

  /* ── Player Chat (built from the live squad) ── */
  function chatPane(){
    var players = [];
    if(typeof sqLineup !== 'undefined' && sqLineup){
      Object.keys(sqLineup).forEach(function(k){ if(sqLineup[k]) players.push(sqLineup[k]); });
    }
    if(!players.length && typeof getClubPlayers === 'function' && club()){
      players = getClubPlayers(club().name) || [];
    }
    players = players.slice(0, 14);
    var rows = players.map(function(p){
      var c = (typeof fbCondition === 'function') ? fbCondition(p) : ((typeof trPlayerCondition !== 'undefined' && trPlayerCondition) ? trPlayerCondition[p.n] : null);
      var line = c && c.morale ? ('Feeling ' + c.morale.toLowerCase() + ' — ready when you are, Boss.') : 'Hey, Boss. Anything you need from me?';
      return '<div class="fb-row">' +
        '<div class="fb-row-main">' +
          '<div class="fb-row-title">' + esc(p.n) + '</div>' +
          '<div class="fb-row-sub">' + esc(line) + '</div>' +
        '</div>' +
        '<div class="fb-row-side">' + esc(p.pos || '') + '</div>' +
      '</div>';
    }).join('');
    return '<div class="fb-pane-title">Player Chat</div>' +
      '<div class="fb-pane-sub">' + players.length + ' Conversations</div>' +
      (rows || '<div class="fb-empty">No conversations yet.</div>');
  }

  /* ── Manager Market ── */
  function managerMarketPane(){
    var mp = (typeof managerProfile !== 'undefined') ? managerProfile : {};
    return '<div class="fb-pane-title">Manager Market</div>' +
      '<div class="fb-pane-sub">Available Roles</div>' +
      '<div class="fb-grid">' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Your Rating</div><div class="fb-stat-val">' + esc(mp.rating || '—') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Board Status</div><div class="fb-stat-val" style="font-size:12px;">' + esc(mp.security || 'Stable') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Current Club</div><div class="fb-stat-val" style="font-size:12px;">' + esc(club() ? club().name : '—') + '</div></div>' +
      '</div>' +
      '<div class="fb-row" style="margin-top:8px;"><div class="fb-row-main"><div class="fb-row-sub">' +
        'No managerial vacancies are open in ' + esc(leagueName() || 'your league') + ' right now.' +
      '</div></div></div>';
  }

  /* ── Manager / Club identity panes ── */
  function managerPane(){
    var mp = (typeof managerProfile !== 'undefined') ? managerProfile : {};
    var h = mp.history || {};
    return '<div class="fb-pane-title">' + esc(mp.name || 'Manager') + '</div>' +
      '<div class="fb-pane-sub">' + esc(mp.nationality || 'Unknown') + ' &middot; Age ' + esc(mp.age || '—') + '</div>' +
      '<div class="fb-grid">' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Club</div><div class="fb-stat-val" style="font-size:12px;">' + esc(club() ? club().name : '—') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Rating</div><div class="fb-stat-val">' + esc(mp.rating || '—') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Board</div><div class="fb-stat-val" style="font-size:12px;">' + esc(mp.security || 'Stable') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Record</div><div class="fb-stat-val" style="font-size:12px;">' +
          esc((h.wins || 0) + 'W ' + (h.draws || 0) + 'D ' + (h.losses || 0) + 'L') + '</div></div>' +
      '</div>';
  }

  function identityPane(){
    var c = club();
    if(!c) return '<div class="fb-empty">Start a career to manage your club identity.</div>';
    var extra = (typeof CLUB_EXTRA !== 'undefined' && CLUB_EXTRA[c.name]) ? CLUB_EXTRA[c.name] : {};
    var kit = (typeof fbKitSVG === 'function') ? fbKitSVG(c.name) : '';
    return '<div class="fb-pane-title">' + esc(c.name) + '</div>' +
      '<div class="fb-pane-sub">' + esc(leagueName()) + '</div>' +
      '<div class="fb-kit-wrap">' + kit + '</div>' +
      '<div class="fb-grid" style="margin-top:10px;">' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Stadium</div><div class="fb-stat-val" style="font-size:12px;">' + esc(extra.stadium || c.stadium || '—') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Founded</div><div class="fb-stat-val">' + esc(extra.founded !== undefined ? extra.founded : '—') + '</div></div>' +
        '<div class="fb-stat-tile"><div class="fb-stat-lbl">Squad Rating</div><div class="fb-stat-val">' + esc(c.rating || '—') + '</div></div>' +
      '</div>';
  }

  /* ══════════════════════════════════════════════════════════
     SECTION CONFIGURATION  ← add new subtabs here
  ══════════════════════════════════════════════════════════ */
  function card(o){ return o; }

  var SECTIONS = [
    {
      id:'central', label:'Central', dashboard:true
    },
    {
      id:'notifications', label:'Notifications',
      cards:[
        card({ id:'inbox', title:'Inbox', kicker:'Club Messages', glyph:'✉', note:'Unread & archived mail',
          tabs:[{id:'inbox',label:'Inbox'},{id:'archive',label:'Archive'}],
          open:function(tab){ showGenerated(inboxPane(tab)); bindInbox(); } }),
        card({ id:'chat', title:'Player Chat', kicker:'Conversations', glyph:'💬', note:'Talk to your squad',
          open:function(){ showGenerated(chatPane()); } })
      ]
    },
    {
      id:'squad', label:'Squad',
      cards:[
        card({ id:'ideal', title:'Ideal Quality', kicker:'Coach Management', glyph:'◎', note:'Department quality & coaches',
          tabs:[{id:'coach',label:'Coach Management'}],
          open:function(){ squadOpen('ideal'); },
          onTab:function(t){ if(typeof squadIdealTab === 'function') squadIdealTab(t); } }),
        card({ id:'tm', title:'Team Management', kicker:'Lineup & tactics', glyph:'▦', note:'Squad, tactics, duties',
          tabs:[{id:'squad',label:'Squad'},{id:'tactics',label:'Tactics'},{id:'assignments',label:'Assignments'}],
          open:function(t){ squadOpen('tm', t || 'squad'); },
          onTab:function(t){ if(typeof switchTmView === 'function') switchTmView(t); } }),
        card({ id:'sheets', title:'Team Sheets', kicker:'Plans', glyph:'▥', note:'Alternative lineups',
          desc:'Create and manage alternative lineups for different opponents.',
          open:function(t){ showGenerated(genericPane(this, t)); } }),
        card({ id:'hub', title:'Squad Hub', kicker:'Players & Contracts', glyph:'☷', note:'Form, stats, deals',
          tabs:[{id:'status',label:'Status'},{id:'stats',label:'Stats'},{id:'attributes',label:'Attributes'},{id:'financial',label:'Financial'}],
          open:function(){ squadOpen('hub'); },
          onTab:function(t){ if(typeof switchShTab === 'function') switchShTab(t); } }),
        card({ id:'dev', title:'Development Plans', kicker:'Squad Growth', glyph:'↗', note:'Growth & positions',
          tabs:[{id:'growth',label:'Growth'},{id:'position',label:'Position'}],
          open:function(t){ squadOpen('dev', t || 'growth'); },
          onTab:function(t){ if(typeof devPlanTab === 'function') devPlanTab(t); } })
      ]
    },
    {
      id:'scouting', label:'Scouting',
      cards:[
        card({ id:'report', title:'Scout Report', kicker:'Squad Analysis', glyph:'📋', note:'Where to strengthen',
          desc:'Your scouts rate each position against the rest of the league.',
          open:function(t){ showGenerated(genericPane(this, t)); } }),
        card({ id:'scouts', title:'Scouts', kicker:'Active Missions', glyph:'🔍', note:'Scout assignments',
          open:function(){ transfersOpen('scouting'); } }),
        card({ id:'search', title:'Search Players', kicker:'Global Search', glyph:'⇄', note:'Find your next signing',
          tabs:[{id:'filters',label:'Filters'},{id:'results',label:'Results'}],
          open:function(t){ searchOpen(t || 'filters'); },
          onTab:function(t){ if(typeof scoutSearchTab === 'function') scoutSearchTab(t); } })
      ]
    },
    {
      id:'transfers', label:'Transfers',
      cards:[
        card({ id:'negotiations', title:'Active Negotiations', kicker:'Live Deals', glyph:'⇄', note:'Bids in progress',
          tabs:[{id:'buying',label:'Buying'},{id:'selling',label:'Selling'},{id:'loans-in',label:'Incoming Loans'},{id:'loans-out',label:'Outgoing Loans'},{id:'contact',label:'Contact'}],
          open:function(t){ transfersOpen('ng:' + (t || 'buying')); },
          onTab:function(t){ if(typeof openActiveNegotiations === 'function') openActiveNegotiations(t); } }),
        card({ id:'lists', title:'Lists', kicker:'Shortlist & Listed', glyph:'☆', note:'Targets and player listings',
          tabs:[{id:'shortlist',label:'Shortlist'},{id:'listed',label:'Listed Players'}],
          open:function(t){ transfersOpen(t || 'shortlist'); },
          onTab:function(t){ if(typeof switchTmTab === 'function') switchTmTab(t); } }),
        card({ id:'clauses', title:'Contract and Clauses', kicker:'Deal Terms', glyph:'📄', note:'Wages, clauses & years',
          desc:'Review contract length, wages and release clauses for every player in your squad.',
          open:function(t){ showGenerated(genericPane(this, t)); } }),
        card({ id:'history', title:'Transfer History', kicker:'Past Deals', glyph:'🕘', note:'Every completed move',
          tabs:[{id:'myclub',label:'My Club'},{id:'allclubs',label:'All Clubs'},{id:'managers',label:'Managers'}],
          open:function(t){
            var tab = t || 'myclub';
            showGenerated(thPane(tab));
            if(typeof thAfter === 'function') thAfter(tab);
          },
          onTab:function(t){
            showGenerated(thPane(t));
            if(typeof thAfter === 'function') thAfter(t);
          } })
      ]
    },
    {
      id:'academy', label:'Academy',
      cards:[
        card({ id:'tournament', title:'Youth Tournament', kicker:'Academy Cup', glyph:'🏅', note:'Fixtures & progress',
          open:function(){ academyOpen('hub'); } }),
        card({ id:'squad', title:'Youth Squad', kicker:'Highest Potential', glyph:'👥', note:'Academy players',
          open:function(){ academyOpen('squad'); } }),
        card({ id:'scouts', title:'Youth Scouts', kicker:'Recruitment', glyph:'🧭', note:'Hire & assign scouts',
          open:function(){ academyOpen('staff'); } }),
        card({ id:'dev', title:'Youth Development Plan', kicker:'Training Plans', glyph:'↗', note:'Progression',
          open:function(){ academyOpen('devplans'); } })
      ]
    },
    {
      id:'office', label:'Office',
      cards:[
        card({ id:'objectives', title:'Objectives', kicker:'Board Requests', glyph:'◎', note:'Short & long term',
          open:function(){ officeOpen('objectives'); } }),
        card({ id:'standings', title:'Standings', kicker:'League Table', glyph:'📊', note:'Where you sit',
          open:function(){ officeOpen('standings'); } }),
        card({ id:'calendar', title:'Calendar', kicker:'Season Schedule', glyph:'📅', note:'Upcoming fixtures',
          open:function(){ officeOpen('calendar'); } }),
        card({ id:'budget', title:'Budget', kicker:'Finances', glyph:'💰', note:'Income & expenses',
          tabs:[{id:'overview',label:'Overview'},{id:'transactions',label:'Transactions'},{id:'budget',label:'Budget'}],
          open:function(){ officeOpen('finances'); },
          onTab:function(t){ if(typeof switchFinTab === 'function') switchFinTab(t); } }),
        card({ id:'career', title:'My Career', kicker:'Manager Record', glyph:'💼', note:'Trophies & milestones',
          open:function(){ officeOpen('career'); } }),
        card({ id:'market', title:'Manager Market', kicker:'Job Vacancies', glyph:'🎯', note:'Available roles',
          open:function(){ showGenerated(managerMarketPane()); } }),
        card({ id:'stats', title:'Player Stats', kicker:'Top Scorers', glyph:'⚽', note:'Goals & assists',
          tabs:[{id:'standings',label:'Standings'},{id:'stats',label:'Player Stats'}],
          open:function(t){ leagueOpen(t || 'stats'); },
          onTab:function(t){ if(typeof switchLtTab === 'function') switchLtTab(t); } })
      ]
    },
    {
      id:'customise', label:'Customise',
      cards:[
        card({ id:'manager', title:'Manager Profile', kicker:'Identity', glyph:'🎯', note:'Name, nation & rating',
          open:function(){ showGenerated(managerPane()); } }),
        card({ id:'club', title:'Club Identity', kicker:'Kits & Stadium', glyph:'🛡', note:'Club branding',
          open:function(){ showGenerated(identityPane()); } }),
        card({ id:'tactics', title:'Tactical Vision', kicker:'Formations & Roles', glyph:'⚖', note:'Shape your team',
          open:openFormationOverlay })
      ]
    }
  ];

  function getSection(id){
    for(var i = 0; i < SECTIONS.length; i++) if(SECTIONS[i].id === id) return SECTIONS[i];
    return null;
  }

  /* ══════════════════════════════════════════════════════════
     STATE
     mode: 'landing' (cards only) | 'card' (inside a subtab)
  ══════════════════════════════════════════════════════════ */
  var state = { section:'central', card:null, tab:null, index:0, mode:'landing', cards:[] };
  var memory = {};       /* section → last opened card id */
  var indexMemory = {};  /* section → carousel index */

  /* ══════════════════════════════════════════════════════════
     PRIMARY NAV
  ══════════════════════════════════════════════════════════ */
  function renderPrimary(){
    primary.innerHTML = '';
    SECTIONS.forEach(function(sec){
      if(sec.dashboard && sec.id === 'central'){
        /* Central is still a clickable tab */
      }
      var el = document.createElement('span');
      el.className = 'fc26-nav-tab';
      el.id = 'fbNav-' + sec.id;
      el.setAttribute('role','tab');
      el.dataset.section = sec.id;
      el.textContent = sec.label;
      el.onclick = function(){ goSection(sec.id); };
      primary.appendChild(el);
    });
  }

  function syncPrimary(){
    SECTIONS.forEach(function(sec){
      var el = byId('fbNav-' + sec.id);
      if(el) el.classList.toggle('fc26-nav-active', sec.id === state.section && state.mode === 'landing');
    });
  }

  /* ══════════════════════════════════════════════════════════
     CAROUSEL
  ══════════════════════════════════════════════════════════ */
  var cardW = 200, gap = 10, step = 210, maxIndex = 0, animLock = false;

  function cardHTML(c, i){
    var selected = state.card === c.id;
    return '<div class="fb-card' + (selected ? ' is-selected' : '') + '" data-i="' + i + '" data-card="' + esc(c.id) + '" role="button" tabindex="0">' +
      '<div class="fb-card-title">' + esc(c.title) + '</div>' +
      '<div class="fb-card-kicker">' + esc(c.kicker) + '</div>' +
      '<div class="fb-card-body">' +
        '<div class="fb-card-glyph">' + (c.glyph || '◆') + '</div>' +
        (c.note ? '<div class="fb-card-note">' + esc(c.note) + '</div>' : '') +
      '</div>' +
    '</div>';
  }

  function buildCarousel(sec){
    state.cards = sec.cards || [];
    track.innerHTML = state.cards.map(cardHTML).join('');
    maxIndex = Math.max(0, state.cards.length - 3);
    buildDots();
    measure();
    state.index = Math.min(indexMemory[sec.id] || 0, maxIndex);
    applyTransform(false);
  }

  function buildDots(){
    if(!dotsHost) return;
    var pages = maxIndex + 1;
    dotsHost.classList.toggle('is-empty', pages < 2);
    var html = '';
    for(var i = 0; i < pages; i++) html += '<span class="fb-dot" data-p="' + i + '"></span>';
    dotsHost.innerHTML = html;
    syncDots();
  }
  function syncDots(){
    if(!dotsHost) return;
    dotsHost.querySelectorAll('.fb-dot').forEach(function(d, i){
      d.classList.toggle('is-on', i === state.index);
    });
  }
  function markSelected(cardId){
    track.querySelectorAll('.fb-card').forEach(function(el){
      el.classList.toggle('is-selected', el.getAttribute('data-card') === cardId);
    });
  }

  function measure(){
    var vw = viewport ? viewport.clientWidth : 0;
    if(vw > 0){
      var styles = window.getComputedStyle(carousel);
      gap = parseFloat(styles.columnGap || styles.gap) || 10;
      cardW = Math.max(96, (vw - gap * 2) / 3);   /* exactly three complete cards */
      step = cardW + gap;
      home.style.setProperty('--fb-card-w', cardW + 'px');
      maxIndex = Math.max(0, state.cards.length - 3);
      if(state.index > maxIndex) state.index = maxIndex;
    }
    applyTransform(false);
  }

  function applyTransform(animate){
    if(!track) return;
    if(animate === false) track.classList.add('fb-no-anim');
    track.style.transform = 'translate3d(' + (-state.index * step) + 'px,0,0)';
    if(animate === false){
      void track.offsetWidth;
      track.classList.remove('fb-no-anim');
    } else {
      animLock = true;
      window.setTimeout(function(){ animLock = false; }, 400);
    }
    syncDots();
  }

  function setIndex(i, animate){
    var next = Math.max(0, Math.min(maxIndex, i));
    if(next === state.index){ applyTransform(animate !== false); return; }
    state.index = next;
    if(state.section) indexMemory[state.section] = next;
    applyTransform(animate !== false);
  }
  function ensureVisible(cardIndex){
    if(cardIndex < state.index) setIndex(cardIndex, true);
    else if(cardIndex > state.index + 2) setIndex(cardIndex - 2, true);
  }

  /* ── gestures: one card per deliberate swipe ─────────────── */
  var drag = null, suppressClick = false, translateAtStart = 0;
  function currentTranslate(){ return -state.index * step; }

  if(viewport){
    viewport.addEventListener('pointerdown', function(e){
      if(animLock) return;
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      suppressClick = false;
      drag = { x:e.clientX, y:e.clientY, axis:null, moved:false, id:e.pointerId };
      translateAtStart = currentTranslate();
      try{ viewport.setPointerCapture(e.pointerId); }catch(err){}
    });

    viewport.addEventListener('pointermove', function(e){
      if(!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if(!drag.axis){
        if(Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
        if(Math.abs(dx) > Math.abs(dy) * 1.2){
          drag.axis = 'x';
          track.classList.add('fb-no-anim');
          viewport.classList.add('fb-dragging');
        } else { drag.axis = 'y'; return; }
      }
      if(drag.axis !== 'x') return;
      if(Math.abs(dx) > 6) drag.moved = true;
      var offset = dx;
      if((state.index === 0 && dx > 0) || (state.index >= maxIndex && dx < 0)) offset = dx * 0.28;
      track.style.transform = 'translate3d(' + (translateAtStart + offset) + 'px,0,0)';
    });

    function endDrag(e){
      if(!drag || drag.id !== e.pointerId) return;
      var wasX = drag.axis === 'x', dx = e.clientX - drag.x, moved = drag.moved;
      drag = null;
      track.classList.remove('fb-no-anim');
      viewport.classList.remove('fb-dragging');
      try{ viewport.releasePointerCapture(e.pointerId); }catch(err){}
      if(!wasX) return;
      suppressClick = moved;
      var threshold = Math.max(30, step * 0.18);
      var dir = 0;
      if(dx <= -threshold) dir = 1;
      else if(dx >= threshold) dir = -1;
      if(dir !== 0 && !((dir < 0 && state.index === 0) || (dir > 0 && state.index >= maxIndex))){
        click();
        setIndex(state.index + dir, true);
      } else {
        applyTransform(true);
      }
    }
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', function(){
      if(!drag) return;
      drag = null;
      track.classList.remove('fb-no-anim');
      viewport.classList.remove('fb-dragging');
      applyTransform(true);
    });

    var wheelLock = false;
    viewport.addEventListener('wheel', function(e){
      if(Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.1) return;
      if(wheelLock) return;
      wheelLock = true;
      window.setTimeout(function(){ wheelLock = false; }, 220);
      setIndex(state.index + (e.deltaX > 0 ? 1 : -1), true);
    }, { passive:true });

    document.addEventListener('keydown', function(e){
      if(!home.classList.contains('active') || state.mode !== 'landing') return;
      var t = e.target;
      if(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if(e.key === 'ArrowRight'){ click(); setIndex(state.index + 1, true); }
      if(e.key === 'ArrowLeft'){ click(); setIndex(state.index - 1, true); }
    });

    track.addEventListener('click', function(e){
      var cardEl = e.target.closest ? e.target.closest('.fb-card') : null;
      if(!cardEl) return;
      if(suppressClick){ suppressClick = false; return; }
      click();
      openCardAt(parseInt(cardEl.getAttribute('data-i'), 10) || 0);
    });

    track.addEventListener('keydown', function(e){
      if(e.key !== 'Enter' && e.key !== ' ') return;
      var cardEl = e.target.closest ? e.target.closest('.fb-card') : null;
      if(!cardEl) return;
      e.preventDefault();
      openCardAt(parseInt(cardEl.getAttribute('data-i'), 10) || 0);
    });
  }

  /* ══════════════════════════════════════════════════════════
     NAVIGATION STATE MACHINE
  ══════════════════════════════════════════════════════════ */
  function goSection(id){
    var sec = getSection(id);
    if(!sec) return;
    click();
    state.section = id;
    state.mode = 'landing';
    state.card = null;
    state.tab = null;
    home.classList.remove('fb-focused');
    setFocusLayout(false);

    if(sec.dashboard){
      home.classList.add('fb-dashboard');
      home.classList.remove('fb-landing');
      showDashboard();
    } else {
      home.classList.remove('fb-dashboard');
      home.classList.add('fb-landing');
      hideContent();
      buildCarousel(sec);
    }
    syncPrimary();
  }

  function openCardAt(i){
    var c = state.cards[i];
    if(!c) return;
    openCard(c);
  }

  function openCard(c){
    state.mode = 'card';
    state.card = c.id;
    state.tab = (c.tabs && c.tabs.length) ? c.tabs[0].id : null;
    memory[state.section] = c.id;
    markSelected(c.id);
    hideContent();
    /* reveal the focus strip first so the slide can be measured */
    home.classList.remove('fb-landing');
    home.classList.add('fb-focused');
    setFocusLayout(true);
    enterFocus(c);
    runCard(c, state.tab);
  }

  function runCard(c, tab){
    try{
      if(typeof c.open === 'function') c.open(tab);
      else showGenerated(genericPane(c, tab));
    }catch(err){
      if(window.console) console.warn('Card failed', c.id, err);
      showGenerated(genericPane(c, tab));
    }
    home.classList.add('fb-focused');
  }

  function backToLanding(){
    click();
    var sec = getSection(state.section);
    state.mode = 'landing';
    state.card = null;
    state.tab = null;
    home.classList.remove('fb-focused');
    setFocusLayout(false);
    focusNav.innerHTML = '';
    if(sec && !sec.dashboard) home.classList.add('fb-landing');
    if(sec && sec.dashboard){
      home.classList.add('fb-dashboard');
      showDashboard();
    } else {
      home.classList.remove('fb-dashboard');
      hideContent();
      if(sec) buildCarousel(sec);
    }
    syncPrimary();
  }

  /* ── Focused nav strip: Section  Subtab | option option ──── */
  function enterFocus(c){
    var sec = getSection(state.section);
    var fromEl = byId('fbNav-' + state.section);
    var fromRect = fromEl ? fromEl.getBoundingClientRect() : null;

    var html = '<span class="fb-focus-section" data-act="back">' + esc(sec ? sec.label : '') + '</span>' +
               '<span class="fb-focus-sub" data-act="back">' + esc(c.title) + '</span>';
    if(c.tabs && c.tabs.length){
      html += '<span class="fb-focus-rule"></span>';
      c.tabs.forEach(function(t){
        html += '<span class="fb-focus-opt' + (t.id === state.tab ? ' is-on' : '') + '" data-tab="' + esc(t.id) + '">' +
                esc(t.label) + '</span>';
      });
    }
    focusNav.innerHTML = html;

    focusNav.querySelectorAll('[data-act="back"]').forEach(function(el){
      el.onclick = backToLanding;
    });
    focusNav.querySelectorAll('.fb-focus-opt').forEach(function(el){
      el.onclick = function(){
        click();
        var id = el.getAttribute('data-tab');
        state.tab = id;
        focusNav.querySelectorAll('.fb-focus-opt').forEach(function(o){ o.classList.toggle('is-on', o === el); });
        if(typeof c.onTab === 'function') c.onTab(id);
        else runCard(c, id);
      };
    });

    /* slide the section label from its primary-nav position into the strip */
    var dst = focusNav.querySelector('.fb-focus-section');
    if(fromRect && dst){
      var toRect = dst.getBoundingClientRect();
      if(toRect.width){
        var dx = fromRect.left - toRect.left;
        dst.style.transition = 'none';
        dst.style.transform = 'translateX(' + dx + 'px)';
        dst.style.opacity = '0';
        void dst.offsetWidth;
        dst.style.transition = 'transform .3s cubic-bezier(.22,.61,.36,1), opacity .18s ease';
        dst.style.transform = 'translateX(0)';
        dst.style.opacity = '1';
      }
    }
  }

  /* ══════════════════════════════════════════════════════════
     PUBLIC API
  ══════════════════════════════════════════════════════════ */
  function openSectionCard(sectionId, cardId, tabId){
    var sec = getSection(sectionId);
    if(!sec || !sec.cards) return;
    state.section = sectionId;
    state.mode = 'landing';
    home.classList.remove('fb-focused','fb-dashboard');
    home.classList.add('fb-landing');
    setFocusLayout(false);
    hideContent();
    buildCarousel(sec);
    syncPrimary();
    var c = null, idx = 0;
    sec.cards.forEach(function(x, i){ if(x.id === cardId){ c = x; idx = i; } });
    if(!c){ c = sec.cards[0]; idx = 0; }
    openCard(c);
    ensureVisible(idx);
    if(tabId && c.tabs){
      state.tab = tabId;
      focusNav.querySelectorAll('.fb-focus-opt').forEach(function(o){
        o.classList.toggle('is-on', o.getAttribute('data-tab') === tabId);
      });
      if(typeof c.onTab === 'function') c.onTab(tabId);
      else runCard(c, tabId);
    }
  }

  window.fbNav = {
    go: goSection,
    openCard: openSectionCard,
    back: backToLanding,
    state: function(){
      return { section:state.section, card:state.card, tab:state.tab, mode:state.mode, index:state.index };
    },
    /* Lets a hosted screen mirror its active inner tab in the focus strip. */
    setTab: function(tabId){
      if(!tabId) return;
      state.tab = tabId;
      focusNav.querySelectorAll('.fb-focus-opt').forEach(function(o){
        o.classList.toggle('is-on', o.getAttribute('data-tab') === tabId);
      });
    },
    sections: SECTIONS
  };

  /* Render bridge: generated panes (e.g. Transfer History) can re-render
     themselves in place (sorting, tab refresh) without re-entering the card. */
  window.fbRenderPane = showGenerated;

  /* ── legacy compatibility (other modules still call these) ── */
  var SCREEN_TO_CARD = {
    squadScreen:['squad','tm'],
    transferScreen:['transfers','negotiations'],
    trainingScreen:['academy','tournament'],
    financesScreen:['office','objectives'],
    leagueTableScreen:['office','stats'],
    mediaScreen:['notifications','inbox'],
    teamManagementScreen:['squad','tm']
  };

  window.showScreen = function(screenId){
    if(screenId === 'homeScreen'){
      if(typeof rawShowScreen === 'function') rawShowScreen('homeScreen');
      if(state.mode === 'card' && state.card){
        var sec = getSection(state.section);
        var c = null;
        if(sec && sec.cards) sec.cards.forEach(function(x){ if(x.id === state.card) c = x; });
        if(c){
          enterFocus(c);
          runCard(c, state.tab);
          return;
        }
      }
      goSection(state.section || 'central');
      return;
    }
    if(SCREEN_TO_CARD[screenId]){
      var map = SCREEN_TO_CARD[screenId];
      openSectionCard(map[0], map[1]);
      return;
    }
    if(typeof rawShowScreen === 'function') rawShowScreen(screenId);
  };

  window.homeNavTap = function(action){
    if(action === 'default'){ goSection('central'); return; }
    goSection(action);
  };

  window.homeTap = function(action){
    if(action === 'nextmatch' || action === 'match'){
      if(typeof openMatch === 'function') openMatch();
      return;
    }
    if(action === 'teamManagement'){ openSectionCard('squad','tm'); return; }
    if(action === 'table'){ openSectionCard('office','stats','standings'); return; }
    if(action === 'training'){ goSection('academy'); return; }
    if(action === 'finances'){ openSectionCard('office','budget'); return; }
    if(action === 'media'){ goSection('notifications'); return; }
    if(getSection(action)){ goSection(action); return; }
    if(typeof window.__originalHomeTap === 'function') window.__originalHomeTap(action);
  };

  window.showSquadWorkspace = function(){ openSectionCard('squad','tm'); };
  window.showSquadCards     = function(){ goSection('squad'); };
  window.showSquadDevelopment = function(){ openSectionCard('squad','dev'); };
  window.showSquadIdeal      = function(){ openSectionCard('squad','ideal'); };
  window.showTransferWorkspace = function(tab){
    var map = { hub:'negotiations', search:'negotiations', scouting:'scouts',
                shortlist:'lists', sent:'negotiations', received:'negotiations', listed:'lists' };
    var inner = { hub:'sent', sent:'sent', received:'received', shortlist:'shortlist', listed:'listed' };
    var cardId = map[tab] || 'negotiations';
    var tabId = inner[tab] || null;
    openSectionCard('transfers', cardId, tabId);
  };
  window.showTransferCards = function(){ goSection('transfers'); };

  window.unifiedNav = {
    open: goSection,
    home: function(){ goSection('central'); },
    sectionMain: goSection,
    sections: SECTIONS,
    sub: function(){ /* inner options are handled by the focus strip */ },
    state: function(){ return { section:state.section, sub:state.tab || state.card }; }
  };
  window.unifiedSub = function(){ /* legacy no-op */ };

  navHome.onclick = function(){ goSection('central'); };

  /* ══════════════════════════════════════════════════════════
     BOOT
  ══════════════════════════════════════════════════════════ */
  renderPrimary();
  goSection('central');

  window.addEventListener('resize', function(){ window.requestAnimationFrame(measure); });
  window.addEventListener('orientationchange', function(){ window.setTimeout(measure, 200); });
  if(window.ResizeObserver){
    new ResizeObserver(function(){ window.requestAnimationFrame(measure); }).observe(carousel);
  }
})();
