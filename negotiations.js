/* ════════════════════════════════════════════════════════════
   negotiations.js — Active Negotiations workspace
   Five live categories built on the existing transfer state:
   buying (tmSentOffers), selling (tmReceivedOffers),
   incoming loans (tmLoansIn), outgoing loans (tmLoansOut)
   and contract renewal talks (tmContractTalks).
   ════════════════════════════════════════════════════════════ */
var tmLoansIn       = [];   /* players we asked to take on loan */
var tmLoansOut      = [];   /* our players offered / loaned away */
var tmContractTalks = [];   /* contract renewal negotiations   */
var ngTab           = 'buying';
var ngSelectedIdx   = null;

var NG_TABS = [
  {id:'buying',    label:'Buying'},
  {id:'selling',   label:'Selling'},
  {id:'loans-in',  label:'Incoming Loans'},
  {id:'loans-out', label:'Outgoing Loans'},
  {id:'contact',   label:'Contact'}
];

function ngEsc(v){
  return String(v===undefined||v===null?'':v)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function ngStatusColor(status){
  var s = String(status||'').toLowerCase();
  if(s.indexOf('accept')>-1||s.indexOf('agreed')>-1||s.indexOf('complete')>-1||s.indexOf('confirmed')>-1) return '#4ade80';
  if(s.indexOf('reject')>-1||s.indexOf('declin')>-1||s.indexOf('withdraw')>-1) return '#f87171';
  if(s.indexOf('counter')>-1||s.indexOf('negotiat')>-1||s.indexOf('talk')>-1) return '#fbbf24';
  if(s.indexOf('pending')>-1||s.indexOf('expiring')>-1||s.indexOf('enquiry')>-1) return '#67e8f9';
  return '#cbd5e1';
}
function ngClubRating(name){
  for(var ln in LEAGUES){
    var clubs = LEAGUES[ln].clubs;
    for(var i=0;i<clubs.length;i++){ if(clubs[i].name === name) return clubs[i].rating || 75; }
  }
  return 75;
}
function ngInterest(player){
  /* Deterministic player-interest read-out, shown where applicable. */
  var h = 0, n = player.n || '';
  for(var i=0;i<n.length;i++) h = (h*31 + n.charCodeAt(i)) % 997;
  var score = 35 + (player.ovr||70) - 65 + (h % 30);
  score = Math.max(10, Math.min(95, score));
  return score >= 70 ? 'HIGH' : score >= 45 ? 'MEDIUM' : 'LOW';
}
function ngAvatar(player){
  var initials = (player.n||'?').split(/\s+/).filter(Boolean).map(function(w){return w[0];}).join('').slice(0,2).toUpperCase();
  var h = 0; for(var i=0;i<(player.n||'').length;i++) h = (h*37 + player.n.charCodeAt(i)) % 360;
  return '<span class="ng-avatar" style="background:linear-gradient(135deg,hsl('+h+',42%,32%),hsl('+((h+40)%360)+',38%,18%))">'+initials+'</span>';
}
function ngMiniCrest(clubName){
  if(typeof fbClubCrest === 'function') return '<span class="ng-mini-crest">'+fbClubCrest(clubName||'')+'</span>';
  return '<span class="ng-mini-crest"></span>';
}

/* ── Entry adapters: one shape drives both the list and the detail panel ── */
function ngEntryList(tab){
  var out = [];
  if(tab === 'buying'){
    tmSentOffers.forEach(function(o,i){
      out.push({tab:tab, idx:i, player:o.player, club:o.club || (o.player && o.player.tm) || 'Unknown Club',
        amount:o.amount, status:o.status || 'Pending', raw:o});
    });
  } else if(tab === 'selling'){
    tmReceivedOffers.forEach(function(o,i){
      out.push({tab:tab, idx:i, player:o.player, club:o.fromClub || 'Unknown Club',
        amount:o.amount, status:o.status || 'Pending', raw:o});
    });
  } else if(tab === 'loans-in'){
    tmLoansIn.forEach(function(e,i){
      out.push({tab:tab, idx:i, player:e.player, club:e.club || (e.player && e.player.tm) || 'Unknown Club',
        amount:e.fee, status:e.status || 'Pending', raw:e});
    });
  } else if(tab === 'loans-out'){
    tmLoansOut.forEach(function(e,i){
      out.push({tab:tab, idx:i, player:e.player, club:e.dest || '-',
        amount:e.fee, status:e.status || 'Pending', raw:e});
    });
  } else if(tab === 'contact'){
    ngSeedContractTalks();
    tmContractTalks.forEach(function(e,i){
      out.push({tab:tab, idx:i, player:e.player, club:selClub ? selClub.name : '-',
        amount:e.wage, status:e.status || 'Expiring', raw:e});
    });
  }
  return out;
}

/* Contract talks use the real squad contract data derived by squadhub. */
function ngSeedContractTalks(){
  if(!selClub || typeof getClubPlayers !== 'function') return;
  var squad = getClubPlayers(selClub.name) || [];
  squad.forEach(function(p){
    var exists = tmContractTalks.some(function(e){ return e.player.n === p.n; });
    if(exists) return;
    var c = (typeof shContract === 'function') ? shContract(p) : null;
    if(!c || c.rem > 18) return;
    tmContractTalks.push({
      player:p, wage:c.wage, rem:c.rem, status:'Expiring',
      history:[{from:'them', text:'Contract expires in '+(typeof shContractLabel==='function'?shContractLabel(c):c.rem+'m')+'. The player wants to stay.'}]
    });
  });
  if(!tmContractTalks.length){
    /* Nobody expiring yet: track the three most important deals instead. */
    squad.slice().sort(function(a,b){ return b.ovr - a.ovr; }).slice(0,3).forEach(function(p){
      var c = (typeof shContract === 'function') ? shContract(p) : null;
      if(!c) return;
      tmContractTalks.push({
        player:p, wage:c.wage, rem:c.rem, status:'Stable',
        history:[{from:'them', text:'No renewal talks opened yet.'}]
      });
    });
  }
}

function openActiveNegotiations(tab){
  var tr = document.getElementById('transferScreen');
  if(tr) tr.classList.add('ng-mode');
  ngEnsureShell();
  var pane = document.getElementById('tmPane-negotiations');
  document.querySelectorAll('#transferDetailView .tm-pane').forEach(function(p){
    p.style.display = (p === pane) ? 'flex' : 'none';
  });
  var rail = document.querySelector('#transferDetailView .fc26-tr-tabs-row');
  if(rail) rail.style.display = 'none';
  var head = document.querySelector('#transferDetailView .fc26-tm-title');
  if(head) head.textContent = 'Active Negotiations';
  if(typeof tmCurrentTab !== 'undefined') tmCurrentTab = 'negotiations';
  ngOpenTab(tab || ngTab || 'buying');
}
window.openActiveNegotiations = openActiveNegotiations;

function ngOpenTab(tab){
  ngTab = tab || 'buying';
  ngSelectedIdx = 0;
  ngRender();
  /* Keep the shared focus nav in sync when tabs are tapped inside the pane. */
  document.querySelectorAll('#fbFocusNav .fb-focus-opt').forEach(function(o){
    o.classList.toggle('is-on', o.getAttribute('data-tab') === ngTab);
  });
  if(window.fbNav && typeof window.fbNav.setTab === 'function') window.fbNav.setTab(ngTab);
}
window.ngOpenTab = ngOpenTab;

function ngEnsureShell(){
  var pane = document.getElementById('tmPane-negotiations');
  if(!pane) return null;
  if(pane.dataset.ready === '1') return pane;
  var tabsHtml = NG_TABS.map(function(t){
    return '<button class="ng-tab" data-ng-tab="'+t.id+'" onclick="ngOpenTab(\''+t.id+'\')">'+t.label+'</button>';
  }).join('');
  pane.innerHTML =
    '<div class="ng-shell">'+
      '<div class="ng-tabs" id="ngTabs">'+tabsHtml+'</div>'+
      '<div class="ng-main">'+
        '<div class="ng-list-col">'+
          '<div class="ng-list-head">'+
            '<span class="ng-lh-flag">Club</span>'+
            '<span></span>'+
            '<span class="ng-lh-name">Name</span>'+
            '<span>OVR</span><span>Age</span><span>Value</span><span class="ng-lh-status">St</span>'+
          '</div>'+
          '<div class="ng-list" id="ngList"></div>'+
        '</div>'+
        '<div class="ng-detail-col">'+
          '<div class="ng-photo" id="ngPhoto" aria-hidden="true"></div>'+
          '<div class="ng-hero" id="ngHero"></div>'+
          '<div class="ng-detail-panel" id="ngDetailPanel"></div>'+
        '</div>'+
      '</div>'+
    '</div>';
  pane.dataset.ready = '1';
  return pane;
}

function ngRefresh(){
  var pane = document.getElementById('tmPane-negotiations');
  if(!pane || pane.style.display === 'none') return;
  ngRender();
}
window.ngRefresh = ngRefresh;

function ngRender(){
  var pane = ngEnsureShell();
  if(!pane) return;

  document.querySelectorAll('#ngTabs .ng-tab').forEach(function(b){
    b.classList.toggle('is-active', b.getAttribute('data-ng-tab') === ngTab);
  });

  var entries = ngEntryList(ngTab);
  var list = document.getElementById('ngList');
  var emptyCopy = {
    'buying':    'No bids sent yet. Open Transfer Hub, pick a target and send a bid.',
    'selling':   'No incoming offers. List players or play matches to attract bids.',
    'loans-in':  'No loan enquiries. Use Request Loan from a player card in Transfer Hub.',
    'loans-out': 'No players offered for loan. Use Offer Loan from one of your listed players.',
    'contact':   'No contract talks. Expiring contracts will appear here.'
  }[ngTab];

  if(!entries.length){
    list.innerHTML = '<div class="ng-empty">'+ngEsc(emptyCopy)+'</div>';
    ngSelectedIdx = null;
  } else {
    if(ngSelectedIdx === null || ngSelectedIdx >= entries.length) ngSelectedIdx = 0;
    list.innerHTML = entries.map(function(e, i){
      var last = (e.raw && e.raw.history && e.raw.history.length) ? e.raw.history[e.raw.history.length-1] : null;
      var response = last ? (last.text || '') : '';
      return '<div class="ng-row'+(i === ngSelectedIdx ? ' is-sel' : '')+'" data-ng-row="'+i+'" onclick="ngSelect('+i+')">'+
        '<span class="ng-row-club">'+ngMiniCrest(e.club)+'</span>'+
        ngAvatar(e.player)+
        '<span class="ng-row-name"><b>'+ngEsc(e.player.n)+'</b><small>'+ngEsc(response)+'</small></span>'+
        '<span class="ng-row-ovr">'+ngEsc(e.player.ovr)+'</span>'+
        '<span class="ng-row-age">'+ngEsc(e.player.age||'--')+'</span>'+
        '<span class="ng-row-val">'+(e.tab==='contact' ? ngEsc(typeof shFormatWage==='function'?shFormatWage(e.amount):e.amount) : ngEsc(formatVal(e.amount)))+'</span>'+
        '<span class="ng-row-status" title="'+ngEsc(e.status)+'"><i style="background:'+ngStatusColor(e.status)+';color:'+ngStatusColor(e.status)+'"></i></span>'+
      '</div>';
    }).join('');
  }
  ngRenderDetail(entries);
}

function ngSelect(i){
  ngSelectedIdx = i;
  document.querySelectorAll('#ngList .ng-row').forEach(function(r, idx){
    r.classList.toggle('is-sel', idx === i);
  });
  ngRenderDetail(ngEntryList(ngTab));
}
window.ngSelect = ngSelect;

function ngRenderDetail(entries){
  var hero = document.getElementById('ngHero');
  var panel = document.getElementById('ngDetailPanel');
  if(!hero || !panel) return;
  var e = (ngSelectedIdx !== null) ? entries[ngSelectedIdx] : null;
  if(!e){
    hero.innerHTML = '';
    panel.innerHTML = '<div class="ng-dp-empty">Select a negotiation to see its details.</div>';
    return;
  }
  var p = e.player;
  var interest = (ngTab==='buying' || ngTab==='selling' || ngTab==='loans-in') ? ngInterest(p) : null;
  var clubLabel = {'buying':'Selling Club','selling':'Interested Club','loans-in':'Current Club','loans-out':'Destination Club','contact':'Club'}[ngTab];

  hero.innerHTML =
    '<div class="ng-hero-info">'+
      '<div class="ng-hero-kicker">'+clubLabel+'</div>'+
      '<div class="ng-hero-club">'+ngMiniCrest(e.club)+'<span>'+ngEsc(e.club)+'</span></div>'+
      '<div class="ng-hero-name">'+ngEsc(p.n)+'</div>'+
      '<div class="ng-hero-meta">'+ngEsc(p.pos)+' &middot; '+(p.age||'--')+' yrs &middot; '+ngEsc(p.nat||'')+'</div>'+
    '</div>'+
    (interest ? '<div class="ng-hero-interest"><span>Player Interest</span><strong style="color:'+(interest==='HIGH'?'#4ade80':interest==='MEDIUM'?'#fbbf24':'#f87171')+'">'+interest+'</strong></div>' : '')+
    '<div class="ng-hero-ovr"><b>'+ngEsc(p.ovr)+'</b><span>OVR</span></div>';

  var mv = calcMarketValue(p);
  var rows = '';
  var actions = '';
  var headline = '';

  if(ngTab === 'buying'){
    var o = e.raw;
    var lastThem = null;
    (o.history||[]).forEach(function(h){ if(h.from==='them') lastThem = h; });
    headline = 'Offer '+(o.status||'Pending');
    rows =
      ngRow('Our submitted offer', formatVal(o.amount))+
      ngRow('Market value', formatVal(mv))+
      ngRow('Club response', lastThem ? ngEsc(lastThem.text) : 'Awaiting a response')+
      ngRow('Bonuses', o.swapPlayer ? 'Player swap: '+ngEsc(o.swapPlayer.n) : 'No bonuses');
    if(lastThem && lastThem.amount) rows += ngRow('Counter offer', formatVal(lastThem.amount));
    actions =
      ngBtn('Open Negotiation','primary','openNegotiation('+e.idx+',\'sent\')')+
      (o.status==='Rejected' ? ngBtn('Resend Bid','ghost','resendBid('+e.idx+')') : '')+
      ngBtn('Cancel Bid','danger','cancelSentOffer('+e.idx+');ngRefresh()');

  } else if(ngTab === 'selling'){
    var r = e.raw;
    headline = 'Enquiry '+(r.status||'Pending');
    rows =
      ngRow('Their offered amount', formatVal(r.amount))+
      ngRow('Market value', formatVal(mv))+
      ngRow('Asking price', formatVal(calcReleaseClause(p,mv)))+
      ngRow('Bonuses', 'No bonuses')+
      ngRow('Enquiry status', ngEsc(r.status||'Pending'));
    actions =
      ngBtn('Negotiate','primary','openReceivedNegotiation('+e.idx+')')+
      (r.status==='Accepted'||r.status==='Rejected' ? '' :
        ngBtn('Accept Offer','primary','acceptReceivedOffer('+e.idx+');ngRefresh()')+
        ngBtn('Reject','danger','rejectOffer('+e.idx+');ngRefresh()'));

  } else if(ngTab === 'loans-in'){
    var li = e.raw;
    headline = 'Loan Request '+(li.status||'Pending');
    rows =
      ngRow('Loan terms', ngEsc(li.duration||'1 season'))+
      ngRow('Loan fee', formatVal(li.fee||0))+
      ngRow('Wage contribution', (li.wageSplit||0)+'%')+
      ngRow('Market value', formatVal(mv))+
      ngRow('Latest response', li.history && li.history.length ? ngEsc(li.history[li.history.length-1].text) : 'Awaiting response');
    actions =
      (li.status==='Loan Agreed'||li.status==='Rejected' ? '' :
        ngBtn(li.status==='Negotiating'?'Finalise Terms':'Negotiate Terms','primary','inqOpenLoan(\'loans-in\','+e.idx+')'))+
      ngBtn(li.status==='Loan Agreed'?'Close Request':'Withdraw Request','danger','ngLoanAct(\'loans-in\','+e.idx+',\'cancel\')');

  } else if(ngTab === 'loans-out'){
    var lo = e.raw;
    headline = 'Loan Offer '+(lo.status||'Pending');
    rows =
      ngRow('Destination club', ngEsc(lo.dest||'-'))+
      ngRow('Loan terms', ngEsc(lo.duration||'1 season'))+
      ngRow('Loan fee', formatVal(lo.fee||0))+
      ngRow('Wage contribution', (lo.wageSplit||0)+'%')+
      ngRow('Latest response', lo.history && lo.history.length ? ngEsc(lo.history[lo.history.length-1].text) : 'Awaiting response');
    actions =
      (lo.status==='Loan Agreed'||lo.status==='Rejected' ? '' :
        ngBtn(lo.status==='Negotiating'?'Finalise Terms':'Negotiate Terms','primary','inqOpenLoan(\'loans-out\','+e.idx+')'))+
      ngBtn(lo.status==='Loan Agreed'?'Close':'Cancel Offer','danger','ngLoanAct(\'loans-out\','+e.idx+',\'cancel\')');

  } else {
    var ct = e.raw;
    headline = 'Contract '+(ct.status||'Expiring');
    rows =
      ngRow('Current wage', ngEsc(typeof shFormatWage==='function'?shFormatWage(ct.wage):ct.wage))+
      ngRow('Contract remaining', ngEsc(typeof shContractLabel==='function'?shContractLabel({rem:ct.rem}):ct.rem+'m'))+
      ngRow('Squad role', ngEsc(typeof shSquadRole==='function'?shSquadRole(p):'-'))+
      ngRow('Latest update', ct.history && ct.history.length ? ngEsc(ct.history[ct.history.length-1].text) : 'No talks opened');
    actions =
      (ct.status==='Agreed' ? '' :
        ngBtn(ct.status==='In Talks'?'Offer Renewal':'Open Talks','primary','ngContractAct('+e.idx+',\'advance\')')+
        ngBtn('End Talks','danger','ngContractAct('+e.idx+',\'cancel\')'));
  }

  panel.innerHTML =
    '<div class="ng-dp-head">'+
      '<span class="ng-dp-crest">'+ngMiniCrest(e.club)+'</span>'+
      '<div class="ng-dp-titles"><span class="ng-dp-club">'+ngEsc(e.club)+'</span>'+
        '<strong class="ng-dp-headline">'+ngEsc(headline)+'</strong></div>'+
      '<span class="ng-status-pill" style="color:'+ngStatusColor(e.status)+';border-color:'+ngStatusColor(e.status)+'55;background:'+ngStatusColor(e.status)+'1a">'+ngEsc(e.status)+'</span>'+
    '</div>'+
    '<div class="ng-dp-rows">'+rows+'</div>'+
    '<div class="ng-dp-actions">'+actions+'</div>';
}

function ngRow(label, value){
  return '<div class="ng-dp-row"><span class="ng-dp-lbl">'+label+'</span><span class="ng-dp-val">'+value+'</span></div>';
}
function ngBtn(label, kind, onclick){
  return '<button class="ng-btn ng-btn-'+kind+'" onclick="'+onclick+'">'+label+'</button>';
}

/* ════════════════════════════════════════
   INCOMING / OUTGOING LOANS
   ════════════════════════════════════════ */
function requestPlayerLoan(player){
  if(!player) return;
  if(selClub && player.tm === selClub.name){ showToast('This player is already at your club'); return; }
  if(tmLoansIn.some(function(e){ return e.player.n === player.n; })){ showToast('Loan already requested for this player'); return; }
  var mv  = calcMarketValue(player);
  var fee = Math.max(100000, Math.round(mv*0.04/100000)*100000);
  tmLoansIn.push({
    player:player, club:player.tm || 'Unknown Club', fee:fee, wageSplit:50, duration:'1 season',
    status:'Pending',
    history:[{from:'us', text:'Loan enquiry sent with a '+formatVal(fee)+' fee and 50% wage contribution.'}]
  });
  showToast('Loan enquiry sent to '+(player.tm||'the club'));
  ngRefresh();
}
window.requestPlayerLoan = requestPlayerLoan;

function offerPlayerForLoan(player){
  if(!player) return;
  if(tmLoansOut.some(function(e){ return e.player.n === player.n; })){ showToast('Already offered for loan'); return; }
  var dest = null;
  if(typeof LEAGUES !== 'undefined'){
    findDest:
    for(var ln in LEAGUES){
      for(var i=0;i<LEAGUES[ln].clubs.length;i++){
        var c = LEAGUES[ln].clubs[i];
        if(c.name === selClub.name) continue;
        if(Math.abs((c.rating||75) - player.ovr) <= 6){ dest = c; break findDest; }
      }
    }
  }
  if(!dest){ showToast('No suitable club found for a loan'); return; }
  var mv = calcMarketValue(player);
  tmLoansOut.push({
    player:player, dest:dest.name, fee:Math.max(100000, Math.round(mv*0.03/100000)*100000),
    wageSplit:50, duration:'1 season', status:'Pending',
    history:[{from:'us', text:'Offered to '+dest.name+' on a season-long loan.'}]
  });
  showToast('Loan offer sent to '+dest.name);
  ngRefresh();
}
window.offerPlayerForLoan = offerPlayerForLoan;

function ngLoanAct(tab, idx, action){
  var list = tab === 'loans-in' ? tmLoansIn : tmLoansOut;
  var e = list[idx];
  if(!e) return;
  if(action === 'cancel'){
    list.splice(idx,1);
    showToast(tab==='loans-in' ? 'Loan request withdrawn' : 'Loan offer cancelled');
    ngSelectedIdx = Math.max(0, Math.min(idx, list.length-1));
    ngRefresh();
    return;
  }
  var incoming = (tab === 'loans-in');
  var clubRating = ngClubRating(incoming ? e.club : e.dest);
  var keyPlayer = e.player.ovr >= clubRating - 1;

  if(e.status === 'Pending'){
    if(incoming && keyPlayer){
      e.status = 'Rejected';
      e.history.push({from:'them', text:'We will not loan out a key first-team player.'});
      showToast(e.club+' rejected the loan enquiry');
    } else {
      e.status = 'Negotiating';
      e.fee = Math.round((e.fee||0) * 1.35 / 100000) * 100000;
      e.wageSplit = Math.min(90, (e.wageSplit||50) + (incoming ? 10 : 5));
      e.history.push({from:'them', text:(incoming?e.club:e.dest)+' are open to a deal. Improved terms: '+formatVal(e.fee)+' fee, '+e.wageSplit+'% wages.'});
      showToast('Loan terms updated by '+(incoming?e.club:e.dest));
    }
  } else if(e.status === 'Negotiating'){
    e.status = 'Loan Agreed';
    e.history.push({from:'us', text:'Terms accepted. '+e.player.n+' joins on loan.'});
    if(typeof thLogTransfer === 'function'){
      if(incoming) thLogTransfer({player:e.player, from:e.club, to:selClub.name, fee:e.fee||0, kind:'loan'});
      else         thLogTransfer({player:e.player, from:selClub.name, to:e.dest, fee:0, kind:'loan'});
    }
    if(incoming){
      var cost = e.fee || 0;
      selClub.budget = Math.max(0, parseBudget(selClub.budget) - cost);
      e.player.tm = selClub.name;
      if(typeof sqBench !== 'undefined' && !sqBench.some(function(b){ return b && b.n === e.player.n; })) sqBench.push(e.player);
      var budgetEl = document.getElementById('hBudget');
      if(budgetEl) budgetEl.textContent = formatVal(selClub.budget);
      if(typeof logFinanceTransaction === 'function') logFinanceTransaction('loan', e.player.n, e.club, cost, selClub.budget, 'Loan fee');
      showToast(e.player.n.split(' ').slice(-1)[0]+' joined on loan!');
    } else {
      if(typeof onPlayerLeftClub === 'function') onPlayerLeftClub(e.player, e.dest);
      showToast(e.player.n.split(' ').slice(-1)[0]+' loaned to '+e.dest);
    }
  } else {
    /* Agreed / rejected entries can be closed out of the list. */
    list.splice(idx,1);
    ngSelectedIdx = Math.max(0, Math.min(idx, list.length-1));
    ngRefresh();
    return;
  }
  ngRefresh();
}
window.ngLoanAct = ngLoanAct;

/* ════════════════════════════════════════
   CONTRACT TALKS
   ════════════════════════════════════════ */
function ngContractAct(idx, action){
  var e = tmContractTalks[idx];
  if(!e) return;
  if(action === 'cancel'){
    e.status = 'Talks Ended';
    e.history.push({from:'us', text:'Contract talks ended for now.'});
    showToast('Contract talks ended');
  } else if(e.status === 'Expiring' || e.status === 'Stable' || e.status === 'Talks Ended'){
    e.status = 'In Talks';
    e.history.push({from:'us', text:'Renewal talks opened with '+e.player.n.split(' ').slice(-1)[0]+'.'});
    showToast('Contract talks opened');
  } else if(e.status === 'In Talks'){
    var raise = Math.round((e.wage||1000) * 1.2 / 100) * 100;
    e.status = 'Agreed';
    e.wage = raise;
    if(typeof shContractSeed !== 'undefined' && shContractSeed[e.player.n]){
      shContractSeed[e.player.n].rem += 36;
      shContractSeed[e.player.n].wage = raise;
    }
    e.history.push({from:'them', text:'New contract signed at '+ (typeof shFormatWage==='function'?shFormatWage(raise):raise) +'/wk.'});
    showToast(e.player.n.split(' ').slice(-1)[0]+' signed a new contract!');
  }
  ngRefresh();
}
window.ngContractAct = ngContractAct;
