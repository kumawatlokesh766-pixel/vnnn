/* ═══════════════════════════════════════
   transfers.js — Transfer Market + Negotiations
   Footblend Manager
═══════════════════════════════════════ */

var tmCurrentTab    = 'hub';
var tmShortlist     = [];
var tmListedPlayers = [];
var tmSentOffers    = [];
var tmReceivedOffers= [];
var tmSelectedPlayer= null;
var currentSqrPlayer= null;
var bidSwapSelected = null;
var negSwapSelected = null;
var negCurrentOffer = null;
var negMode         = null; // 'sent' or 'received'
var transferNews    = [];

/* ════════════════════════════════════════
   SCOUTING SYSTEM STATE
   --------------------------------------------------------------------------
   tmScouts: List of scouts with their quality and current mission
   tmDiscovered: List of player names that are fully revealed
   tmScoutingProgress: Tracks days remaining for each mission
   ════════════════════════════════════════ */
var tmScouts = [
  {id: 0, name: 'Chief Scout', quality: 'Gold', mission: null, progress: 0},
  {id: 1, name: 'Regional Scout', quality: 'Silver', mission: null, progress: 0},
  {id: 2, name: 'Youth Scout', quality: 'Bronze', mission: null, progress: 0}
];
var tmDiscovered = []; // Stores full names of discovered players

/* Exact player identity: stable key when available, name only as legacy fallback. */
function tmSamePlayer(a, b){
  if(!a || !b) return false;
  if(a === b) return true;
  if(typeof fbPlayerKey === 'function') return fbPlayerKey(a) === fbPlayerKey(b);
  return a.n === b.n;
}

/* ════════════════════════════════════════
   BUDGET HELPER — fixes NaN from "250M" strings
════════════════════════════════════════ */
function parseBudget(val){
  if(typeof val === 'number') return val;
  if(typeof val !== 'string') return 0;
  val = val.trim().toUpperCase();
  if(val.endsWith('B')) return parseFloat(val)*1000000000;
  if(val.endsWith('M')) return parseFloat(val)*1000000;
  if(val.endsWith('K')) return parseFloat(val)*1000;
  return parseFloat(val)||0;
}

/* ════════════════════════════════════════
   SCREEN OPEN
════════════════════════════════════════ */
function openTransferScreen(){
  document.getElementById('trBudgetDisplay').textContent = 'Budget: '+formatVal(parseBudget(selClub.budget));
  switchTmTab('hub');
  showScreen('transferScreen');
}

/* ════════════════════════════════════════
   TAB SWITCHER
════════════════════════════════════════ */
function switchTmTab(tab){
  if(typeof tab === 'string' && tab.indexOf('ng:') === 0){
    if(typeof openActiveNegotiations === 'function') openActiveNegotiations(tab.slice(3));
    return;
  }
  tmCurrentTab = tab;
  var trScreen = document.getElementById('transferScreen');
  if(trScreen) trScreen.classList.remove('ng-mode');
  var ngPane = document.getElementById('tmPane-negotiations');
  if(ngPane) ngPane.style.display = 'none';
  var ngRail = document.querySelector('#transferDetailView .fc26-tr-tabs-row');
  if(ngRail) ngRail.style.display = '';
  var tabs = ['hub','shortlist','scouting','sent','received','listed'];
  tabs.forEach(function(t){
    var btn  = document.getElementById('tmTab-'+t);
    var pane = document.getElementById('tmPane-'+t);
    if(btn)  btn.classList.toggle('active', t===tab);
    if(pane) pane.style.display = t===tab ? 'flex' : 'none';
  });
  if(tab==='hub')       buildHubList();
  if(tab==='shortlist') buildShortlistPane();
  if(tab==='scouting')  buildScoutList();
  if(tab==='sent')      buildSentPane();
  if(tab==='received')  buildReceivedPane();
  if(tab==='listed')    buildListedPane();
}

/* ════════════════════════════════════════
   TRANSFER HUB
════════════════════════════════════════ */
function buildHubList(){
  var list = document.getElementById('tmHubList');
  list.innerHTML = '';
  var hubPlayers = getHubPlayers();
  if(hubPlayers.length === 0){
    list.innerHTML = '<div class="tm-empty-state">No players available</div>';
    return;
  }
  hubPlayers.forEach(function(p){ list.appendChild(makeTmRow(p,'hub')); });
}

function getHubPlayers(){
  var result = [];
  if(typeof CLUBS==='undefined'||typeof fbClubPlayers!=='function') return result;
  Object.keys(CLUBS).forEach(function(clubId){
    var club = CLUBS[clubId];
    if(!club || club.name===selClub.name) return;
    var cp = fbClubPlayers(club);
    cp.sort(function(a,b){return b.ovr-a.ovr;});
    cp.slice(Math.floor(cp.length*0.55)).slice(0,2).forEach(function(p){result.push(p);});
  });
  for(var i=result.length-1;i>0;i--){
    var j=Math.floor(Math.random()*(i+1));
    var t=result[i];result[i]=result[j];result[j]=t;
  }
  return result;
}

/* ════════════════════════════════════════
   SHORTLIST
════════════════════════════════════════ */
/* SCOUTING (0.2.17 fix) */
function buildScoutList(){
  var list=document.getElementById('tmScoutList'); if(!list) return; list.innerHTML='';
  var pool=[];
  if(typeof PLAYERS!=='undefined'){ for(var i=0;i<PLAYERS.length;i++){ var p=PLAYERS[i]; if(typeof selClub!=='undefined'&&selClub&&p.tm===selClub.name) continue; pool.push(p); } }
  var wonder=pool.filter(function(p){return p.age<=21;}).sort(function(a,b){return b.ovr-a.ovr;}).slice(0,15);
  var stars=pool.slice().sort(function(a,b){return b.ovr-a.ovr;}).slice(0,10);
  var seen={},picks=[]; wonder.concat(stars).forEach(function(p){ if(!seen[p.n]){seen[p.n]=1;picks.push(p);} });
  if(!picks.length){ list.innerHTML='<div class="tm-empty-state">No scout reports available</div>'; if(typeof clearTmInfo==='function')clearTmInfo('tmScoutInfo'); return; }
  picks.forEach(function(p){ list.appendChild(makeTmRow(p,'scouting')); });
  if(typeof showTmInfo==='function') showTmInfo(picks[0],'scouting');
}

function buildShortlistPane(){
  renderShortlistList(tmShortlist);
  clearTmInfo('tmShortlistInfo');
}

function renderShortlistList(players){
  var list=document.getElementById('tmShortlistList');
  list.innerHTML='';
  if(players.length===0){
    list.innerHTML='<div class="tm-empty-state">Shortlist empty.<br>Search players above.</div>';
    return;
  }
  players.forEach(function(p){ list.appendChild(makeTmRow(p,'shortlist')); });
}

function tmSearchPlayers(query){
  if(!query||query.trim()===''){renderShortlistList(tmShortlist);return;}
  query=query.toLowerCase();
  var res=[];
  if(typeof PLAYERS!=='undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      var p = PLAYERS[i];
      var hay = ((p.short_name||p.n||'')+' '+(p.long_name||'')).toLowerCase();
      if(hay.indexOf(query)>-1){
        res.push(p); if(res.length>=30) break;
      }
    }
  }
  renderShortlistList(res);
}

/* ════════════════════════════════════════
   SENT OFFERS
════════════════════════════════════════ */
function buildSentPane(){
  var list=document.getElementById('tmSentList');
  list.innerHTML='';
  if(tmSentOffers.length===0){
    list.innerHTML='<div class="tm-empty-state">No bids sent yet</div>';
    return;
  }
  tmSentOffers.forEach(function(offer,idx){
    var row=document.createElement('div');
    row.className='tm-player-row';
    var badgeClass = 'tm-status-'+offer.status.toLowerCase().replace(' ','');
    if(offer.status==='Club Countered') badgeClass='tm-status-countered';
    if(offer.status==='Negotiating')    badgeClass='tm-status-negotiating';
    var mark = '';
    row.innerHTML=
      '<div class="tm-pr-pos">'+offer.player.pos+'</div>'+
      '<div class="tm-pr-name">'+offer.player.n.split(' ').slice(-1)[0]+'</div>'+
      '<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">'+
        '<span style="font-size:12px;">'+mark+'</span>'+
        '<span class="tm-status-badge '+badgeClass+'">'+offer.status+'</span>'+
      '</div>';
    row.onclick=function(){showTmInfo(offer.player,'sent',idx);};
    list.appendChild(row);
  });
}

/* ════════════════════════════════════════
   RECEIVED OFFERS — now shows club name + amount
════════════════════════════════════════ */
function buildReceivedPane(){
  var list=document.getElementById('tmReceivedList');
  list.innerHTML='';
  if(tmReceivedOffers.length===0){
    list.innerHTML='<div class="tm-empty-state">No offers received yet</div>';
    return;
  }
  tmReceivedOffers.forEach(function(offer,idx){
    var row=document.createElement('div');
    row.className='tm-player-row';
    var statusMark = '';
    row.innerHTML=
      '<div class="tm-pr-pos">'+offer.player.pos+'</div>'+
      '<div style="flex:1;min-width:0;overflow:hidden;">'+
        '<div class="tm-pr-name" style="font-size:11px;">'+offer.player.n.split(' ').slice(-1)[0]+'</div>'+
        /* Show the bidding club name clearly */
        '<div style="font-size:9px;color:rgba(130,150,185,0.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+statusMark+' '+(offer.fromClub||'Unknown Club')+'</div>'+
      '</div>'+
      '<div style="font-size:10px;color:#10b981;font-weight:700;flex-shrink:0;">'+formatVal(offer.amount)+'</div>';
    row.onclick=function(){showTmInfo(offer.player,'received',idx);};
    list.appendChild(row);
  });
}

/* ════════════════════════════════════════
   TRANSFER LISTED
════════════════════════════════════════ */
function buildListedPane(){
  var list=document.getElementById('tmListedList');
  list.innerHTML='';
  if(tmListedPlayers.length===0){
    list.innerHTML='<div class="tm-empty-state">No players listed.<br>Squad → tap player → List for Transfer</div>';
    return;
  }
  tmListedPlayers.forEach(function(p){ list.appendChild(makeTmRow(p,'listed')); });
}

/* ════════════════════════════════════════
   MAKE PLAYER ROW
════════════════════════════════════════ */
function makeTmRow(player,context){
  var row=document.createElement('div');
  row.className='tm-player-row';
  row.innerHTML=
    '<div class="tm-pr-pos">'+player.pos+'</div>'+
    '<div class="tm-pr-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
    '<div class="tm-pr-age">'+(player.age||'--')+'</div>'+
    '<div class="tm-pr-ovr">'+player.ovr+'</div>'+
    '<div class="tm-pr-club">'+(player.tm||'')+'</div>';
  row.onclick=function(){
    document.querySelectorAll('.tm-player-row').forEach(function(r){r.classList.remove('active');});
    row.classList.add('active');
    showTmInfo(player,context,null);
  };
  return row;
}

/* ════════════════════════════════════════
   PLAYER INFO CARD (right panel)
════════════════════════════════════════ */
function showTmInfo(player,context,extraIdx){
  tmSelectedPlayer=player;
  var infoId={hub:'tmHubInfo',shortlist:'tmShortlistInfo',sent:'tmSentInfo',received:'tmReceivedInfo',listed:'tmListedInfo'}[context];
  var container=document.getElementById(infoId);
  if(!container) return;

  var marketVal     = calcMarketValue(player);
  var releaseClause = calcReleaseClause(player, marketVal);
  var sellWill      = calcSellWillingness(player);
  var willColor     = sellWill>=70?'#10b981':sellWill>=40?'#f59e0b':'#ef4444';
  var willLabel     = sellWill>=70?'Willing to Sell':sellWill>=40?'Might Consider':'Not for Sale';

  var statsBars='';
  [{k:'pac',l:'Pace'},{k:'sho',l:'Shoot'},{k:'pas',l:'Pass'},{k:'dri',l:'Drib'},{k:'def',l:'Def'},{k:'phy',l:'Phys'}].forEach(function(st){
    var v=player[st.k]||(st.k==='def'?(player['def_']||0):0);
    var c=v>=75?'#10b981':v>=60?'#f59e0b':'#ef4444';
    statsBars+='<div class="tm-pc-stat-row"><div class="tm-pc-stat-lbl">'+st.l+'</div><div class="tm-pc-stat-bar"><div class="tm-pc-stat-fill" style="width:'+v+'%;background:'+c+';"></div></div><div class="tm-pc-stat-val">'+v+'</div></div>';
  });

  var existingOffer = null, existingIdx = -1;
  tmSentOffers.forEach(function(o,i){ if(tmSamePlayer(o.player,player)){existingOffer=o;existingIdx=i;} });

  var actions='';

  if(context==='hub'||context==='shortlist'){
    if(existingOffer){
      actions=
        '<div style="font-size:9px;font-weight:700;color:rgba(130,150,185,0.5);margin-bottom:4px;">Bid already sent — '+existingOffer.status+'</div>'+
        '<button class="tm-action-btn tm-btn-negotiate" style="border:1px solid rgba(59,130,246,0.3);" onclick="openNegotiation('+existingIdx+',\'sent\')">Open Negotiation</button>';
    } else {
      actions=
        '<button class="tm-action-btn tm-btn-bid" onclick="openPlayerInspect(tmSelectedPlayer,{section:\'transfers\',card:\'negotiations\',tab:\'buying\'})">Inspect Player</button>'+
        '<button class="tm-action-btn tm-btn-negotiate" style="border:1px solid rgba(59,130,246,0.3);margin-top:4px;" onclick="openBidPopup()">Send Bid</button>'+
        '<button class="tm-action-btn tm-btn-shortlist" style="border:1px solid rgba(245,158,11,0.2);margin-top:4px;" onclick="requestPlayerLoan(tmSelectedPlayer)">Request Loan</button>'+
        (context==='hub'?'<button class="tm-action-btn tm-btn-shortlist" style="border:1px solid rgba(245,158,11,0.2);margin-top:4px;" onclick="addPlayerToShortlist()">Add to Shortlist</button>':'');
    }

  } else if(context==='sent'){
    var offer=tmSentOffers[extraIdx];
    if(offer){
      var canNeg = offer.status==='Pending'||offer.status==='Club Countered'||offer.status==='Negotiating';
      actions=
        (canNeg?'<button class="tm-action-btn tm-btn-negotiate" style="border:1px solid rgba(59,130,246,0.3);" onclick="openNegotiation('+extraIdx+',\'sent\')">Negotiate</button>':'')+
        (offer.status==='Rejected'?'<button class="tm-action-btn tm-btn-bid" style="margin-top:4px;" onclick="resendBid('+extraIdx+')">Resend Bid</button>':'')+
        '<button class="tm-action-btn tm-btn-remove" style="border:1px solid rgba(239,68,68,0.25);margin-top:4px;" onclick="cancelSentOffer('+extraIdx+')">Cancel Bid</button>';
    }

  } else if(context==='received'){
    var recOffer = (extraIdx!==null) ? tmReceivedOffers[extraIdx] : null;
    if(recOffer){
      var isDoneRec = recOffer.status==='Accepted'||recOffer.status==='Rejected';
      // Show the club's offer amount prominently
      actions=
        '<div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.2);border-radius:9px;padding:8px 10px;margin-bottom:4px;">'+
          '<div style="font-size:9px;color:rgba(130,150,185,0.5);margin-bottom:2px;">Offer from</div>'+
          '<div style="font-size:12px;font-weight:900;color:#eef2ff;">'+(recOffer.fromClub||'Unknown Club')+'</div>'+
          '<div style="font-size:14px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#10b981;margin-top:2px;">'+formatVal(recOffer.amount)+'</div>'+
        '</div>'+
        (!isDoneRec?
          '<button class="tm-action-btn tm-btn-negotiate" style="border:1px solid rgba(59,130,246,0.3);" onclick="openReceivedNegotiation('+extraIdx+')">Negotiate</button>'+
          '<button class="tm-action-btn tm-btn-bid" style="background:linear-gradient(135deg,#10b981,#34d399);margin-top:4px;" onclick="acceptReceivedOffer('+extraIdx+')">Accept Offer</button>'+
          '<button class="tm-action-btn tm-btn-remove" style="border:1px solid rgba(239,68,68,0.25);margin-top:4px;" onclick="rejectOffer('+extraIdx+')">Reject</button>'
        :
          '<div style="font-size:10px;font-weight:700;color:'+(recOffer.status==='Accepted'?'#10b981':'#ef4444')+';text-align:center;padding:6px;">'+recOffer.status+'</div>'
        );
    }

  } else if(context==='listed'){
    actions='<button class="tm-action-btn tm-btn-shortlist" style="border:1px solid rgba(245,158,11,0.2);margin-bottom:4px;" onclick="offerPlayerForLoan(tmSelectedPlayer)">Offer for Loan</button>'+
            '<button class="tm-action-btn tm-btn-remove" style="border:1px solid rgba(239,68,68,0.25);" onclick="removeFromList()">🚫 Remove Listing</button>';
  }

  container.innerHTML=
    '<div class="tm-player-card">'+
      '<div class="tm-pc-top">'+
        '<div class="tm-pc-ovr">'+player.ovr+'</div>'+
        '<div class="tm-pc-meta">'+
          '<div class="tm-pc-pos">'+player.pos+'</div>'+
          '<div class="tm-pc-name">'+player.n.split(' ').slice(-1)[0]+'</div>'+
          '<div class="tm-pc-club">'+(player.tm||'Free Agent')+' · Age '+(player.age||'--')+'</div>'+
        '</div>'+
      '</div>'+
      '<button onclick="openPlayerInfo(tmSelectedPlayer)" style="width:100%;padding:5px;border-radius:7px;background:rgba(59,130,246,0.1);border:1px solid rgba(59,130,246,0.3);color:#60a5fa;font-size:9px;font-weight:900;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;margin-bottom:6px;">&#128100; View Full Profile</button>'+
      '<div class="tm-pc-stats">'+statsBars+'</div>'+
      '<div style="display:flex;flex-direction:column;gap:4px;padding:6px 0;">'+
        '<div class="tm-pc-value"><div class="tm-pc-value-lbl">Market Value</div><div class="tm-pc-value-val">'+formatVal(marketVal)+'</div></div>'+
        '<div class="tm-pc-value"><div class="tm-pc-value-lbl">Release Clause</div><div style="font-size:11px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#f59e0b;">'+formatVal(releaseClause)+'</div></div>'+
      '</div>'+
      (context!=='received'?
        '<div>'+
          '<div class="tm-sell-label">Club Willingness</div>'+
          '<div class="tm-pc-sellbar-track"><div class="tm-pc-sellbar-fill" style="width:'+sellWill+'%;"></div></div>'+
          '<div style="font-size:9px;font-weight:700;color:'+willColor+';margin-top:2px;">'+willLabel+'</div>'+
        '</div>'
      :'')+
      '<div style="display:flex;flex-direction:column;gap:4px;margin-top:4px;">'+actions+'</div>'+
    '</div>';
}

function clearTmInfo(id){
  var el=document.getElementById(id);
  if(!el) return;
  el.innerHTML='<div class="tm-info-empty"><div style="font-size:30px;opacity:.1;">&#128100;</div><div class="tm-info-empty-lbl">Select a player</div></div>';
}

/* ════════════════════════════════════════
   BID POPUP (SENT OFFERS)
════════════════════════════════════════ */
function openBidPopup(){
  if(!tmSelectedPlayer){showToast('Select a player first!');return;}
  var mv  = calcMarketValue(tmSelectedPlayer);
  var rc  = calcReleaseClause(tmSelectedPlayer, mv);
  var myBudget = parseBudget(selClub.budget);
  document.getElementById('bidPopupTitle').textContent = 'Bid for '+tmSelectedPlayer.n.split(' ').slice(-1)[0];
  document.getElementById('bidPopupSub').textContent   = (tmSelectedPlayer.tm||'Unknown')+' · '+tmSelectedPlayer.pos+' · OVR '+tmSelectedPlayer.ovr;
  document.getElementById('bidPopupMV').textContent    = formatVal(mv);
  document.getElementById('bidPopupRC').textContent    = formatVal(rc);
  var budgetEl = document.getElementById('bidPopupBudget');
  if(budgetEl) budgetEl.textContent = 'Your Budget: '+formatVal(myBudget);
  document.getElementById('bidAmountInput').value = '';
  bidSwapSelected = null;

  var swapList = document.getElementById('bidSwapList');
  swapList.innerHTML = '';
  var myPlayers = getClubPlayers(selClub.name);
  myPlayers.sort(function(a,b){return b.ovr-a.ovr;});
  myPlayers.slice(0,12).forEach(function(p){
    var item = document.createElement('div');
    item.className = 'swap-item';
    item.innerHTML = '<div class="swap-item-ovr">'+p.ovr+'</div><div class="swap-item-name">'+p.n.split(' ').slice(-1)[0]+'</div><div class="swap-item-pos">'+p.pos+'</div>';
    item.onclick = function(){
      document.querySelectorAll('#bidSwapList .swap-item').forEach(function(s){s.classList.remove('selected');});
      if(bidSwapSelected && tmSamePlayer(bidSwapSelected,p)){ bidSwapSelected=null; }
      else { item.classList.add('selected'); bidSwapSelected=p; }
    };
    swapList.appendChild(item);
  });
  document.getElementById('bidPopup').style.display = 'flex';
}

function closeBidPopup(){
  document.getElementById('bidPopup').style.display = 'none';
  bidSwapSelected = null;
}

function resendBid(idx){
  if(!tmSentOffers[idx]) return;
  tmSelectedPlayer = tmSentOffers[idx].player;
  tmSentOffers.splice(idx, 1);
  buildSentPane();
  openBidPopup();
}

function confirmBid(){
  if(!tmSelectedPlayer){closeBidPopup();return;}
  var raw = parseFloat(document.getElementById('bidAmountInput').value);
  if(isNaN(raw)||raw<=0){showToast('Enter a valid bid amount!');return;}
  var myBudget = parseBudget(selClub.budget);
  if(raw > myBudget){showToast('Bid exceeds your transfer budget! Max: '+formatVal(myBudget));return;}

  var mv = calcMarketValue(tmSelectedPlayer);
  var rc = calcReleaseClause(tmSelectedPlayer, mv);

  if(raw >= rc){
    var rcOffer = {
      player:tmSelectedPlayer, club:tmSelectedPlayer.tm, amount:raw,
      status:'Accepted', swapPlayer:bidSwapSelected||null,
      history:[
        {from:'us', amount:raw, swap:bidSwapSelected||null, text:'You triggered the release clause!'},
        {from:'them', text:'Release clause activated. Transfer confirmed!', isResponse:true, response:'accepted'}
      ]
    };
    tmSentOffers.push(rcOffer);
    closeBidPopup();
    applyTransfer(rcOffer);
    buildSentPane();
    if(typeof ngRefresh === 'function') ngRefresh();
    return;
  }

  var pct = raw / mv;
  var status, theirResponse, theirText;
  if(pct < 0.6){
    status='Rejected'; theirResponse='rejected';
    theirText='Bid rejected. Way too low — we are not interested.';
  } else if(pct < 0.85){
    var counterMin = Math.max(raw*1.05, mv*0.88);
    var counter = Math.round(counterMin*(1+Math.random()*0.1)/1000000)*1000000;
    status='Club Countered'; theirResponse='counter';
    theirText='We value the player higher. Our asking price is '+formatVal(counter)+'.';
  } else {
    var counter2 = Math.round(Math.max(raw*1.02,mv)*(1.0+Math.random()*0.05)/1000000)*1000000;
    status='Negotiating'; theirResponse='counter';
    theirText='Interesting offer. We would consider '+formatVal(counter2)+'.';
  }

  tmSentOffers.push({
    player:tmSelectedPlayer, club:tmSelectedPlayer.tm, amount:raw,
    status:status, swapPlayer:bidSwapSelected||null,
    history:[
      {from:'us', amount:raw, swap:bidSwapSelected||null, text:'You sent a bid of '+formatVal(raw)+(bidSwapSelected?' + '+bidSwapSelected.n.split(' ').slice(-1)[0]+' (swap)':'')},
      {from:'them', text:theirText, isResponse:true, response:theirResponse}
    ]
  });
  closeBidPopup();
  showToast('Bid sent! Club responded.');
  buildSentPane();
  if(typeof ngRefresh === 'function') ngRefresh();
}

/* ════════════════════════════════════════
   SENT NEGOTIATION SCREEN (unchanged)
════════════════════════════════════════ */
function openNegotiation(idx, mode){
  negMode = mode;
  var offer = mode==='sent' ? tmSentOffers[idx] : tmReceivedOffers[idx];
  if(!offer) return;
  negCurrentOffer = offer;
  negCurrentOffer._idx = idx;
  negSwapSelected = null;

  document.getElementById('negTitle').textContent = 'Negotiation — '+offer.player.n.split(' ').slice(-1)[0];
  var sc = offer.status==='Accepted'?'#10b981':offer.status==='Rejected'?'#ef4444':'#f59e0b';
  document.getElementById('negStatus').textContent = offer.status;
  document.getElementById('negStatus').style.color = sc;

  var mv = calcMarketValue(offer.player);
  var rc = calcReleaseClause(offer.player, mv);
  document.getElementById('negPlayerCard').innerHTML =
    '<div style="font-size:18px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#eef2ff;">'+offer.player.ovr+'</div>'+
    '<div style="font-size:11px;font-weight:700;color:#eef2ff;">'+offer.player.n.split(' ').slice(-1)[0]+'</div>'+
    '<div style="font-size:9px;color:rgba(130,150,185,0.5);">'+offer.player.pos+' · Age '+(offer.player.age||'--')+'</div>'+
    '<div style="font-size:9px;color:#10b981;margin-top:3px;">MV: '+formatVal(mv)+'</div>'+
    '<div style="font-size:9px;color:#f59e0b;">RC: '+formatVal(rc)+'</div>';

  // Swap list — only show for SENT negotiations (you want to add a player to sweeten deal)
  var swapSection = document.getElementById('negSwapSection');
  var swapList    = document.getElementById('negSwapList');
  if(swapSection) swapSection.style.display = mode==='sent' ? 'block' : 'none';
  if(swapList){ swapList.innerHTML=''; }
  if(mode==='sent' && swapList){
    var myPlayers = getClubPlayers(selClub.name);
    myPlayers.sort(function(a,b){return b.ovr-a.ovr;});
    myPlayers.slice(0,10).forEach(function(p){
      var item = document.createElement('div');
      item.className = 'swap-item';
      item.innerHTML = '<div class="swap-item-ovr">'+p.ovr+'</div><div class="swap-item-name">'+p.n.split(' ').slice(-1)[0]+'</div><div class="swap-item-pos">'+p.pos+'</div>';
      item.onclick = function(){
        document.querySelectorAll('#negSwapList .swap-item').forEach(function(s){s.classList.remove('selected');});
        if(negSwapSelected&&tmSamePlayer(negSwapSelected,p)){negSwapSelected=null;}
        else{item.classList.add('selected');negSwapSelected=p;}
      };
      swapList.appendChild(item);
    });
  }

  var isDone = offer.status==='Accepted'||offer.status==='Rejected';
  document.getElementById('negCounterBtn').style.display = isDone?'none':'block';
  document.getElementById('negAcceptBtn').style.display  = isDone?'none':'block';
  document.getElementById('negWalkBtn').style.display    = isDone?'none':'block';
  document.getElementById('negOfferInput').style.display = isDone?'none':'block';
  var negInputLabel = document.getElementById('negInputLabel');
  if(negInputLabel) negInputLabel.style.display = isDone?'none':'block';

  renderNegHistory();
  document.getElementById('negotiationScreen').style.display = 'flex';
}

/* ════════════════════════════════════════
   RECEIVED NEGOTIATION SCREEN
   Completely different from sent:
   - You set YOUR asking price (demand)
   - No swap list — the buying club adds a swap if they want
   - You Accept or Reject their offer
════════════════════════════════════════ */
function openReceivedNegotiation(idx){
  var offer = tmReceivedOffers[idx];
  if(!offer) return;
  negMode = 'received';
  negCurrentOffer = offer;
  negCurrentOffer._idx = idx;
  negSwapSelected = null;

  var mv = calcMarketValue(offer.player);
  var rc = calcReleaseClause(offer.player, mv);

  document.getElementById('negTitle').textContent = offer.fromClub+' want '+offer.player.n.split(' ').slice(-1)[0];
  var sc = offer.status==='Accepted'?'#10b981':offer.status==='Rejected'?'#ef4444':'#f59e0b';
  document.getElementById('negStatus').textContent = offer.status;
  document.getElementById('negStatus').style.color = sc;

  document.getElementById('negPlayerCard').innerHTML =
    '<div style="font-size:18px;font-weight:900;font-family:Arial Black,Arial,sans-serif;color:#eef2ff;">'+offer.player.ovr+'</div>'+
    '<div style="font-size:11px;font-weight:700;color:#eef2ff;">'+offer.player.n.split(' ').slice(-1)[0]+'</div>'+
    '<div style="font-size:9px;color:rgba(130,150,185,0.5);">'+offer.player.pos+' · Age '+(offer.player.age||'--')+'</div>'+
    '<div style="font-size:9px;color:#10b981;margin-top:3px;">MV: '+formatVal(mv)+'</div>'+
    '<div style="font-size:9px;color:#ef4444;margin-top:2px;">Their bid: '+formatVal(offer.amount)+'</div>';

  // Hide swap section — the buying club offers swaps, not you
  var swapSection = document.getElementById('negSwapSection');
  if(swapSection) swapSection.style.display = 'none';

  // Change the input label to "Your Asking Price"
  var negInputLabel = document.getElementById('negInputLabel');
  if(negInputLabel){
    negInputLabel.textContent = 'Your Asking Price (EUR)';
    negInputLabel.style.display = 'block';
  }

  // Change counter button label to "Set Price"
  var counterBtn = document.getElementById('negCounterBtn');
  if(counterBtn) counterBtn.textContent = '📢 Set Asking Price';

  // Change accept button label
  var acceptBtn = document.getElementById('negAcceptBtn');
  if(acceptBtn) acceptBtn.textContent = 'Accept Their Offer';

  var isDone = offer.status==='Accepted'||offer.status==='Rejected';
  document.getElementById('negCounterBtn').style.display  = isDone?'none':'block';
  document.getElementById('negAcceptBtn').style.display   = isDone?'none':'block';
  document.getElementById('negWalkBtn').style.display     = isDone?'none':'block';
  document.getElementById('negOfferInput').style.display  = isDone?'none':'block';
  if(negInputLabel) negInputLabel.style.display           = isDone?'none':'block';

  renderNegHistory();
  document.getElementById('negotiationScreen').style.display = 'flex';
}

function closeNegotiation(){
  document.getElementById('negotiationScreen').style.display = 'none';
  // Reset button labels back to default for sent negotiations
  var counterBtn = document.getElementById('negCounterBtn');
  if(counterBtn) counterBtn.textContent = 'Send Counter';
  var acceptBtn = document.getElementById('negAcceptBtn');
  if(acceptBtn) acceptBtn.textContent = 'Accept Deal';
  var negInputLabel = document.getElementById('negInputLabel');
  if(negInputLabel) negInputLabel.textContent = 'Your Counter Offer (EUR)';
  negCurrentOffer = null;
  negMode = null;
  buildSentPane();
  buildReceivedPane();
  if(typeof ngRefresh === 'function') ngRefresh();
  if(typeof inqAfterCloseNegotiation === 'function') inqAfterCloseNegotiation();
}

function renderNegHistory(){
  var hist = document.getElementById('negHistory');
  hist.innerHTML = '';
  if(!negCurrentOffer||!negCurrentOffer.history) return;
  negCurrentOffer.history.forEach(function(entry){
    var bubble = document.createElement('div');
    bubble.className = 'neg-bubble '+(entry.from==='us'?'ours':'theirs');
    var inner = '<div class="neg-bubble-inner">';
    if(entry.amount) inner += '<div class="neg-bubble-amount">'+formatVal(entry.amount)+'</div>';
    if(entry.swap)   inner += '<div class="neg-bubble-swap">+ '+entry.swap.n.split(' ').slice(-1)[0]+' (swap)</div>';
    inner += '<div style="font-size:10px;color:rgba(180,200,235,0.7);margin-top:3px;">'+entry.text+'</div>';
    if(entry.isResponse){
      var rc2 = entry.response==='accepted'?'neg-response-accepted':entry.response==='rejected'?'neg-response-rejected':'neg-response-counter';
      var rl  = entry.response==='accepted'?'✅ Accepted':entry.response==='rejected'?'Rejected':'🔄 Counter';
      inner += '<div class="neg-bubble-response '+rc2+'">'+rl+'</div>';
    }
    inner += '</div>';
    bubble.innerHTML = '<div class="neg-bubble-label">'+(entry.from==='us'?'You':(negCurrentOffer.fromClub||negCurrentOffer.club||'Club'))+'</div>'+inner;
    hist.appendChild(bubble);
  });
  hist.scrollTop = hist.scrollHeight;
}

/* ════════════════════════════════════════
   SEND COUNTER OFFER (SENT negotiations)
   AND SET ASKING PRICE (RECEIVED negotiations)
════════════════════════════════════════ */
function sendCounterOffer(){
  if(!negCurrentOffer) return;

  // RECEIVED mode: you are setting your asking price
  if(negMode === 'received'){
    handleReceivedCounter();
    return;
  }

  // SENT mode: you are countering the club's price
  var raw = parseFloat(document.getElementById('negOfferInput').value);
  if(isNaN(raw)||raw<=0){showToast('Enter a valid amount!');return;}
  var myBudget = parseBudget(selClub.budget);
  if(raw > myBudget){showToast('Counter exceeds your transfer budget!');return;}

  var mv  = calcMarketValue(negCurrentOffer.player);
  var rc  = calcReleaseClause(negCurrentOffer.player, mv);
  var pct = raw / mv;
  var swapVal = negSwapSelected ? calcMarketValue(negSwapSelected)*0.8 : 0;
  var effectivePct = (raw+swapVal)/mv;

  negCurrentOffer.history.push({
    from:'us', amount:raw, swap:negSwapSelected||null,
    text:'Counter offer: '+formatVal(raw)+(negSwapSelected?' + '+negSwapSelected.n.split(' ').slice(-1)[0]+' (swap)':'')
  });

  var theirText, theirResponse;
  if(raw >= rc){
    theirText='Release clause triggered! Transfer confirmed!'; theirResponse='accepted'; negCurrentOffer.status='Accepted';
  } else if(effectivePct < 0.65){
    theirText='Still far below our valuation. Not interested.'; theirResponse='rejected'; negCurrentOffer.status='Rejected';
  } else if(effectivePct < 0.90){
    var ctr=Math.round(Math.max(raw*1.04,mv*0.90)*(1+Math.random()*0.08)/1000000)*1000000;
    theirText='Our asking price is '+formatVal(ctr)+'.'; theirResponse='counter'; negCurrentOffer.status='Club Countered';
  } else if(effectivePct < 0.97){
    var ctr2=Math.round(Math.max(raw*1.01,mv*0.98)/1000000)*1000000;
    theirText='Almost there. Meet us at '+formatVal(ctr2)+' and we have a deal.'; theirResponse='counter'; negCurrentOffer.status='Club Countered';
  } else {
    // Good offer — club accepts quietly, NOT with "welcome your new signing"
    theirText='Deal agreed! We accept your offer.'; theirResponse='accepted'; negCurrentOffer.status='Accepted';
  }

  negCurrentOffer.history.push({from:'them', text:theirText, isResponse:true, response:theirResponse});
  tmSentOffers[negCurrentOffer._idx] = negCurrentOffer;
  if(negCurrentOffer.status==='Accepted') applyTransfer(negCurrentOffer);

  document.getElementById('negOfferInput').value='';
  negSwapSelected=null;
  document.querySelectorAll('#negSwapList .swap-item').forEach(function(s){s.classList.remove('selected');});
  _updateNegButtons();
  renderNegHistory();
}

/* ════════════════════════════════════════
   RECEIVED COUNTER — you set your price,
   AI club responds as the BUYER
════════════════════════════════════════ */
function handleReceivedCounter(){
  var raw = parseFloat(document.getElementById('negOfferInput').value);
  if(isNaN(raw)||raw<=0){showToast('Enter your asking price!');return;}

  var mv  = calcMarketValue(negCurrentOffer.player);
  var clubBidAmount = negCurrentOffer.amount;

  negCurrentOffer.history.push({
    from:'us', amount:raw,
    text:'You are asking for '+formatVal(raw)+' for '+negCurrentOffer.player.n.split(' ').slice(-1)[0]+'.'
  });

  var theirText, theirResponse;
  var pct = clubBidAmount / raw; // how close is their bid to your asking price

  if(pct >= 0.95){
    // They can basically afford it — they increase to your asking price and accept
    negCurrentOffer.amount = raw;
    theirText = 'We can meet your asking price. Deal agreed!';
    theirResponse = 'accepted';
    negCurrentOffer.status = 'Accepted';
  } else if(pct >= 0.75){
    // They improve their bid but still below your ask
    var improved = Math.round(clubBidAmount*(1.10+Math.random()*0.10)/1000000)*1000000;
    improved = Math.min(improved, raw);
    negCurrentOffer.amount = improved;
    theirText = 'We have improved our offer to '+formatVal(improved)+'. We hope this is acceptable.';
    theirResponse = 'counter';
    negCurrentOffer.status = 'Pending';
  } else if(pct >= 0.50){
    // Big gap — they improve slightly
    var improved2 = Math.round(clubBidAmount*(1.05+Math.random()*0.08)/1000000)*1000000;
    negCurrentOffer.amount = improved2;
    theirText = 'That is too high for us. Our best offer is '+formatVal(improved2)+'.';
    theirResponse = 'counter';
    negCurrentOffer.status = 'Pending';
  } else {
    // You're asking way too much — they walk away
    theirText = 'Your asking price is far too high. We are withdrawing our interest.';
    theirResponse = 'rejected';
    negCurrentOffer.status = 'Rejected';
  }

  negCurrentOffer.history.push({
    from:'them', amount: theirResponse==='counter'?negCurrentOffer.amount:undefined,
    text:theirText, isResponse:true, response:theirResponse
  });

  tmReceivedOffers[negCurrentOffer._idx] = negCurrentOffer;

  if(negCurrentOffer.status==='Accepted') acceptReceivedOffer(negCurrentOffer._idx);

  document.getElementById('negOfferInput').value='';
  _updateNegButtons();
  renderNegHistory();
}

function acceptNegotiation(){
  if(!negCurrentOffer) return;

  if(negMode==='received'){
    // You accept their current offer
    negCurrentOffer.history.push({from:'us', text:'You accepted the offer from '+(negCurrentOffer.fromClub||'the club')+'.'});
    negCurrentOffer.history.push({from:'them', text:'Great! Transfer confirmed. The player will move to us.', isResponse:true, response:'accepted'});
    negCurrentOffer.status='Accepted';
    tmReceivedOffers[negCurrentOffer._idx]=negCurrentOffer;
    _updateNegButtons();
    renderNegHistory();
    acceptReceivedOffer(negCurrentOffer._idx);
    return;
  }

  // Sent mode — you accept the club's latest counter
  negCurrentOffer.history.push({from:'us', text:'You accepted the deal.'});
  // Club confirms — this is the right place to say "welcome your new signing"
  negCurrentOffer.history.push({from:'them', text:'Transfer confirmed! Welcome to the club.', isResponse:true, response:'accepted'});
  negCurrentOffer.status='Accepted';
  tmSentOffers[negCurrentOffer._idx]=negCurrentOffer;
  _updateNegButtons();
  renderNegHistory();
  applyTransfer(negCurrentOffer);
}

function walkAwayNegotiation(){
  if(!negCurrentOffer) return;
  negCurrentOffer.history.push({from:'us', text:negMode==='received'?'You rejected the offer.':'You walked away from negotiations.'});
  negCurrentOffer.status='Rejected';
  if(negMode==='sent')     tmSentOffers[negCurrentOffer._idx]=negCurrentOffer;
  if(negMode==='received') tmReceivedOffers[negCurrentOffer._idx]=negCurrentOffer;
  renderNegHistory();
  showToast(negMode==='received'?'Offer rejected.':'Negotiations ended.');
  closeNegotiation();
}

function _updateNegButtons(){
  var isDone = negCurrentOffer.status==='Accepted'||negCurrentOffer.status==='Rejected';
  document.getElementById('negCounterBtn').style.display = isDone?'none':'block';
  document.getElementById('negAcceptBtn').style.display  = isDone?'none':'block';
  document.getElementById('negWalkBtn').style.display    = isDone?'none':'block';
  document.getElementById('negOfferInput').style.display = isDone?'none':'block';
  var negInputLabel = document.getElementById('negInputLabel');
  if(negInputLabel) negInputLabel.style.display = isDone?'none':'block';
  var sc = negCurrentOffer.status==='Accepted'?'#10b981':negCurrentOffer.status==='Rejected'?'#ef4444':'#f59e0b';
  document.getElementById('negStatus').textContent = negCurrentOffer.status;
  document.getElementById('negStatus').style.color = sc;
}

/* ════════════════════════════════════════
   APPLY TRANSFER TO SQUAD
════════════════════════════════════════ */
function onPlayerLeftClub(playerRef, newClubName){
  // Resolve the exact player object (object, key, or legacy name).
  var playerObj = (playerRef && typeof playerRef === 'object') ? playerRef : null;
  if(!playerObj && typeof PLAYERS !== 'undefined'){
    if(typeof fbPlayer === 'function' && typeof playerRef === 'string' && /^fc26:/.test(playerRef)) playerObj = fbPlayer(playerRef);
    if(!playerObj){
      var matches = PLAYERS.filter(function(p){ return p.n === playerRef; });
      for(var m=0;m<matches.length;m++){ if(matches[m].tm === selClub.name){ playerObj = matches[m]; break; } }
      if(!playerObj && matches.length === 1) playerObj = matches[0];
    }
  }
  var refKey = playerObj && typeof fbPlayerKey === 'function' ? fbPlayerKey(playerObj) : playerRef;

  // 1. Update club + league relationships and both indexes
  if(playerObj){
    if(typeof fbMovePlayer === 'function') fbMovePlayer(playerObj, newClubName);
    else playerObj.tm = newClubName;
  }

  function matchesRef(p){ return p && (p === playerObj || (typeof fbPlayerKey === 'function' && fbPlayerKey(p) === refKey)); }

  // 2. Remove from squad lineup
  if(typeof sqLineup !== 'undefined'){
    var slotKeys = Object.keys(sqLineup);
    for(var i=0;i<slotKeys.length;i++){
      if(matchesRef(sqLineup[slotKeys[i]])){ sqLineup[slotKeys[i]] = null; break; }
    }
  }

  // 3. Remove from squad bench
  if(typeof sqBench !== 'undefined'){
    for(var b=0;b<sqBench.length;b++){
      if(matchesRef(sqBench[b])){ sqBench.splice(b,1); break; }
    }
  }

  // 4. Remove from transfer listed players
  if(typeof tmListedPlayers !== 'undefined'){
    var listedIdx = tmListedPlayers.findIndex(function(p){ return matchesRef(p); });
    if(listedIdx > -1) tmListedPlayers.splice(listedIdx, 1);
  }

  // 5. Remove from shortlist
  if(typeof tmShortlist !== 'undefined'){
    var shortlistIdx = tmShortlist.findIndex(function(p){ return matchesRef(p); });
    if(shortlistIdx > -1) tmShortlist.splice(shortlistIdx, 1);
  }

  // 6. Filter out any other offers for this player in tmReceivedOffers
  if(typeof tmReceivedOffers !== 'undefined'){
    tmReceivedOffers = tmReceivedOffers.filter(function(o){
      return !matchesRef(o.player) || o.status === 'Accepted';
    });
  }
}

function applyTransfer(offer){
  if(!offer || !offer.player) return;
  var newPlayer = offer.player;
  var cost = offer.amount || calcMarketValue(newPlayer);
  var thFromClub = offer.club || newPlayer.tm_old || newPlayer.tm || 'Unknown Club';
  var myBudget = parseBudget(selClub.budget);
  selClub.budget = Math.max(0, myBudget - cost);
  var budgetEl = document.getElementById('hBudget');
  if(budgetEl) budgetEl.textContent = formatVal(selClub.budget);
  var trBudgetEl = document.getElementById('trBudgetDisplay');
  if(trBudgetEl) trBudgetEl.textContent = 'Budget: '+formatVal(selClub.budget);

  if(offer.swapPlayer){
    onPlayerLeftClub(offer.swapPlayer, offer.club || 'Unknown Club');
  }

  if(typeof fbMovePlayer === 'function') fbMovePlayer(newPlayer, selClub);
  else newPlayer.tm = selClub.name;
  sqBench.push(newPlayer);

  // Initialize settle-in familiarity (20/100) and morale on signing
  if(typeof trPlayerCondition !== 'undefined') {
    var newKey = (typeof fbCondKey === 'function') ? fbCondKey(newPlayer) : newPlayer.n;
    if(!trPlayerCondition[newKey]){
      trPlayerCondition[newKey] = {
        fitness: 85,
        morale: 'Content', moraleColor: '#60a5fa',
        injured: false, injuryType: null, injuryDaysLeft: 0
      };
    }
    trPlayerCondition[newKey].familiarity = 20;
    trPlayerCondition[newKey].moraleScore = 60; // Adaption phase
    
    // Existing players in same position have a competitive morale drop (-15)
    var newPos = newPlayer.pos;
    function dropRival(pl){
      if(!pl || tmSamePlayer(pl, newPlayer) || pl.pos !== newPos) return;
      var cond = (typeof fbCondition === 'function') ? fbCondition(pl, true) : null;
      if(!cond) return;
      cond.moraleScore = Math.max(10, (cond.moraleScore !== undefined ? cond.moraleScore : 75) - 15);
    }
    if(typeof sqLineup !== 'undefined'){
      Object.keys(sqLineup).forEach(function(sk){ dropRival(sqLineup[sk]); });
    }
    if(typeof sqBench !== 'undefined'){
      sqBench.forEach(function(pl){ dropRival(pl); });
    }
  }
  var listIdx=tmListedPlayers.findIndex(function(p){return tmSamePlayer(p,newPlayer);});
  if(listIdx>-1) tmListedPlayers.splice(listIdx,1);
  var shortlistIdx=tmShortlist.findIndex(function(p){return tmSamePlayer(p,newPlayer);});
  if(shortlistIdx>-1) tmShortlist.splice(shortlistIdx,1);

  showToast(newPlayer.n.split(' ').slice(-1)[0]+' joined '+selClub.name+'!');

  /* Log to Finances screen */
  if(typeof logFinanceTransaction === 'function'){
    logFinanceTransaction('buy', newPlayer.n, newPlayer.tm_old||offer.club||'Unknown Club', cost, selClub.budget, offer.swapPlayer?'Swap deal':'Bid accepted');
  }

  /* -- AI Media: generate Fabrizio Romano signing post -- */
  if(typeof generateSigningPost === 'function'){
    generateSigningPost(newPlayer, newPlayer.tm_old||offer.club||'Unknown Club', cost);
  }

  /* Transfer History — record the completed move */
  if(typeof thLogTransfer === 'function'){
    thLogTransfer({ player:newPlayer, from:thFromClub, to:selClub.name, fee:cost, kind:'transfer' });
  }
}

function acceptReceivedOffer(idx){
  if(!tmReceivedOffers[idx]) return;
  var offer = tmReceivedOffers[idx];
  var playerName = offer.player.n;

  // Crucial: check if player is actually still at our club!
  var isOurPlayer = false;
  if(typeof PLAYERS!=='undefined'){
    var pObj = PLAYERS.find(function(p){ return tmSamePlayer(p, offer.player); });
    if(pObj && pObj.tm === selClub.name) isOurPlayer = true;
  }
  // Fallback squad check
  var inLineup = Object.keys(sqLineup).some(function(k){ return sqLineup[k] && tmSamePlayer(sqLineup[k], offer.player); });
  var inBench = sqBench.some(function(b){ return b && tmSamePlayer(b, offer.player); });
  if(inLineup || inBench) isOurPlayer = true;

  if(!isOurPlayer){
    showToast(playerName.split(' ').slice(-1)[0]+' is no longer at your club!');
    // Clean up received offers for this player
    tmReceivedOffers = tmReceivedOffers.filter(function(o){ return !tmSamePlayer(o.player, offer.player); });
    if(document.getElementById('negotiationScreen').style.display!=='none') closeNegotiation();
    buildReceivedPane();
    clearTmInfo('tmReceivedInfo');
    return;
  }

  var saleAmount = offer.amount||0;
  var myBudget2 = parseBudget(selClub.budget);
  selClub.budget = myBudget2 + saleAmount;
  var budgetEl2 = document.getElementById('hBudget');
  if(budgetEl2) budgetEl2.textContent = formatVal(selClub.budget);

  tmReceivedOffers[idx].status='Accepted';
  showToast(playerName.split(' ').slice(-1)[0]+' sold for '+formatVal(saleAmount)+'!');

  /* Log to Finances screen */
  if(typeof logFinanceTransaction === 'function'){
    logFinanceTransaction('sell', playerName, offer.fromClub||'Unknown Club', saleAmount, selClub.budget, 'Offer accepted');
  }

  onPlayerLeftClub(offer.player, offer.fromClub);

  /* Transfer History — record the completed sale */
  if(typeof thLogTransfer === 'function'){
    thLogTransfer({ player:offer.player, from:selClub.name, to:offer.fromClub||'Unknown Club', fee:saleAmount, kind:'transfer' });
  }

  if(document.getElementById('negotiationScreen').style.display!=='none') closeNegotiation();
  buildReceivedPane();
  clearTmInfo('tmReceivedInfo');
  if(typeof ngRefresh === 'function') ngRefresh();
}

function rejectOffer(idx){
  if(idx!==null&&tmReceivedOffers[idx]){
    tmReceivedOffers.splice(idx,1);
    showToast('Offer rejected');
    buildReceivedPane();
    clearTmInfo('tmReceivedInfo');
    if(typeof ngRefresh === 'function') ngRefresh();
  }
}

function cancelSentOffer(idx){
  if(tmSentOffers[idx]){
    tmSentOffers.splice(idx,1);
    showToast('Bid cancelled');
    buildSentPane();
    clearTmInfo('tmSentInfo');
    if(typeof ngRefresh === 'function') ngRefresh();
  }
}

/* ════════════════════════════════════════
   SQUAD SCREEN ACTIONS
════════════════════════════════════════ */
function addToShortlist(){
  if(!currentSqrPlayer){showToast('No player selected!');return;}
  var already=tmShortlist.some(function(p){return tmSamePlayer(p,currentSqrPlayer);});
  if(already){showToast('Already on shortlist!');return;}
  tmShortlist.push(currentSqrPlayer);
  showToast(currentSqrPlayer.n.split(' ').slice(-1)[0]+' added to shortlist!');
}
function addPlayerToShortlist(){
  if(!tmSelectedPlayer){showToast('Select a player first!');return;}
  var already=tmShortlist.some(function(p){return tmSamePlayer(p,tmSelectedPlayer);});
  if(already){showToast('Already on shortlist!');return;}
  tmShortlist.push(tmSelectedPlayer);
  showToast(tmSelectedPlayer.n.split(' ').slice(-1)[0]+' added to shortlist!');
}
function toggleTransferList(){
  if(!currentSqrPlayer){showToast('No player selected!');return;}
  var idx=tmListedPlayers.findIndex(function(p){return tmSamePlayer(p,currentSqrPlayer);});
  var btn=document.getElementById('sqrListBtn');
  if(idx>-1){
    tmListedPlayers.splice(idx,1);
    showToast(currentSqrPlayer.n.split(' ').slice(-1)[0]+' removed from market');
    if(btn){btn.textContent='List for Transfer';btn.style.color='#10b981';}
  } else {
    tmListedPlayers.push(currentSqrPlayer);
    showToast(currentSqrPlayer.n.split(' ').slice(-1)[0]+' listed for transfer!');
    if(btn){btn.textContent='Listed — Remove';btn.style.color='#ef4444';}
  }
}
function removeFromList(){
  if(!tmSelectedPlayer) return;
  var idx=tmListedPlayers.findIndex(function(p){return tmSamePlayer(p,tmSelectedPlayer);});
  if(idx>-1) tmListedPlayers.splice(idx,1);
  showToast('Player removed from transfer list');
  buildListedPane();
  clearTmInfo('tmListedInfo');
}

/* ════════════════════════════════════════
   CLUB TIER SYSTEM
   Determines which clubs realistically
   bid for which calibre of player
════════════════════════════════════════ */
function getClubTier(club){
  var r = club.rating || 75;
  if(r >= 86) return 'elite';      // Man City, Real Madrid, PSG level
  if(r >= 82) return 'top';        // Arsenal, Atletico, Dortmund level
  if(r >= 78) return 'mid-high';   // West Ham, Sevilla, Benfica level
  if(r >= 74) return 'mid';        // Lille, Ajax, Porto level
  return 'lower';                  // Smaller clubs
}

// Which player OVR range is realistic for each tier to target
function tierTargetRange(tier){
  if(tier === 'elite')    return {min:82, max:99};
  if(tier === 'top')      return {min:76, max:88};
  if(tier === 'mid-high') return {min:72, max:83};
  if(tier === 'mid')      return {min:68, max:79};
  return                         {min:60, max:74};
}

/* ════════════════════════════════════════
   AI OFFERS FOR YOUR PLAYERS
   - Clubs only bid for players in their tier range
   - Elite clubs only bid for stars
   - Small clubs never bid for Mbappe
   - Max 1 offer per matchday
════════════════════════════════════════ */
function simulateAITransferInterest(){
  if(!selClub) return;
  var myPlayers = getClubPlayers(selClub.name);
  if(myPlayers.length===0) return;

  var allAIClubs=[];
  for(var ln in LEAGUES){
    LEAGUES[ln].clubs.forEach(function(c){if(c.name!==selClub.name)allAIClubs.push(c);});
  }
  if(allAIClubs.length===0) return;

  var offersAdded = 0;

  /* Listed players first — higher interest (40% per listed player) */
  for(var i=0;i<tmListedPlayers.length && offersAdded<1;i++){
    if(Math.random() > 0.40) continue;
    var lp = tmListedPlayers[i];
    var lpMv = calcMarketValue(lp);
    // Find clubs that can afford this player AND are right tier for their OVR
    var eligible = allAIClubs.filter(function(c){
      var budget = parseBudget(c.budget);
      var tier   = getClubTier(c);
      var range  = tierTargetRange(tier);
      return budget >= lpMv*0.75
          && lp.ovr >= range.min
          && lp.ovr <= range.max;
    });
    if(eligible.length===0) continue;
    var bidder = eligible[Math.floor(Math.random()*eligible.length)];
    var bidAmount = Math.round(lpMv*(0.82+Math.random()*0.22)/500000)*500000;
    bidAmount = Math.min(bidAmount, parseBudget(bidder.budget));
    if(bidAmount < lpMv*0.55) continue;
    var dup = tmReceivedOffers.some(function(o){return tmSamePlayer(o.player,lp)&&o.fromClub===bidder.name&&o.status==='Pending';});
    if(!dup){
      tmReceivedOffers.push({
        player:lp, fromClub:bidder.name, amount:bidAmount, status:'Pending',
        history:[{from:'them', amount:bidAmount,
          text:bidder.name+' have submitted a bid of '+formatVal(bidAmount)+' for '+lp.n.split(' ').slice(-1)[0]+'. Your player is on the transfer list.',
          isResponse:true, response:'counter'}]
      });
      offersAdded++;
      showToast(bidder.name+' bid '+formatVal(bidAmount)+' for '+lp.n.split(' ').slice(-1)[0]+'!');
    }
  }

  /* Unsolicited bids — only 6% chance per player, very selective */
  for(var j=0;j<myPlayers.length && offersAdded<1;j++){
    var pl = myPlayers[j];
    if(tmListedPlayers.some(function(lp){return tmSamePlayer(lp,pl);})) continue;
    if(Math.random() > 0.06) continue;
    var plMv = calcMarketValue(pl);
    // Only clubs of matching tier for this player's OVR
    var eligible2 = allAIClubs.filter(function(c){
      var budget = parseBudget(c.budget);
      var tier   = getClubTier(c);
      var range  = tierTargetRange(tier);
      return budget >= plMv * 0.80
          && pl.ovr >= range.min
          && pl.ovr <= range.max;
    });
    if(eligible2.length===0) continue;
    var club2 = eligible2[Math.floor(Math.random()*eligible2.length)];
    var bidAmt = Math.round(plMv*(0.70+Math.random()*0.20)/500000)*500000;
    bidAmt = Math.min(bidAmt, parseBudget(club2.budget));
    if(bidAmt < plMv*0.5) continue;
    var dup2 = tmReceivedOffers.some(function(o){return tmSamePlayer(o.player,pl)&&o.fromClub===club2.name&&o.status==='Pending';});
    if(!dup2){
      tmReceivedOffers.push({
        player:pl, fromClub:club2.name, amount:bidAmt, status:'Pending',
        history:[{from:'them', amount:bidAmt,
          text:club2.name+' have expressed strong interest and submitted an unsolicited bid of '+formatVal(bidAmt)+' for '+pl.n.split(' ').slice(-1)[0]+'.',
          isResponse:true, response:'counter'}]
      });
      offersAdded++;
      showToast(club2.name+' made an unsolicited bid for '+pl.n.split(' ').slice(-1)[0]+'!');
    }
  }
}

/* ════════════════════════════════════════
   AI CLUB SIGNINGS — fully realistic
   - Clubs identify their weakest position
   - Only sign players in their tier range
   - Budget-aware: won't overspend
   - Elite clubs sign stars, small clubs don't
════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════
   AI TRANSFER UTILITY FUNCTION
   Scores each transfer candidate numerically rather than
   a binary "right position or not" flag. Reasoning per term:
   - squadNeedScore (0-1): how badly the club needs this
     position, scaled by how far below average it is
   - valueScore (0-1): cheaper-relative-to-budget signings
     score higher — clubs prefer not to blow their whole
     budget on one player (real-world squad-building logic)
   - calibreScore (0-1): how close the player's OVR sits to
     the centre of the club's tier range — avoids a "mid"
     tier club always taking the single best player in range
   - ageScore (0-1): slight preference for younger players
     (sustainable squad building), tunable independently
   Weights: need 0.40, value 0.25, calibre 0.20, age 0.15
   — need dominates because that's the primary real-world
   driver of transfer activity; tune freely.
══════════════════════════════════════════════════════ */
function scoreTransferCandidate(player, club, weakestGrp, clubBudget, mv){
  var pg = posGroup(player.pos);
  var squadNeedScore = (pg === weakestGrp) ? 1.0 : 0.35;

  // Value: prefer signings that don't use the whole budget (sustainable)
  var spendRatio = mv / Math.max(clubBudget, 1);
  var valueScore = Math.max(0, 1 - spendRatio); // cheaper relative to budget = higher

  // Calibre: how centred is this player's OVR within the club's tier range
  var tier  = getClubTier(club);
  var range = tierTargetRange(tier);
  var mid   = (range.min + range.max) / 2;
  var span  = Math.max(1, (range.max - range.min) / 2);
  var calibreScore = Math.max(0, 1 - Math.abs(player.ovr - mid) / span);

  // Age: prefer younger, sustainable signings (mild influence)
  var age = player.age || 26;
  var ageScore = age <= 24 ? 1.0 : age <= 28 ? 0.7 : age <= 31 ? 0.4 : 0.15;

  return squadNeedScore*0.40 + valueScore*0.25 + calibreScore*0.20 + ageScore*0.15;
}

function simulateAISignings(){
  if(typeof LEAGUES==='undefined'||typeof PLAYERS==='undefined') return;
  var allClubs=[];
  for(var ln in LEAGUES){
    LEAGUES[ln].clubs.forEach(function(c){if(c.name!==selClub.name)allClubs.push(c);});
  }

  allClubs.forEach(function(club){
    if(Math.random()>0.12) return;
    var clubBudget = parseBudget(club.budget);
    if(clubBudget < 500000) return;

    var tier  = getClubTier(club);
    var range = tierTargetRange(tier);

    var clubPlayers = getClubPlayers_forAI(club.name);
    if(clubPlayers.length === 0) return;

    var posGroups = {};
    clubPlayers.forEach(function(p){
      var grp = posGroup(p.pos);
      if(!posGroups[grp]) posGroups[grp]={total:0,count:0};
      posGroups[grp].total += p.ovr;
      posGroups[grp].count++;
    });
    var weakestGrp = null, weakestAvg = 999;
    for(var grp in posGroups){
      var avg = posGroups[grp].total / posGroups[grp].count;
      if(avg < weakestAvg){ weakestAvg=avg; weakestGrp=grp; }
    }

    var targets = [];
    for(var i=0;i<PLAYERS.length;i++){
      var p = PLAYERS[i];
      if(p.tm === club.name) continue;
      if(p.tm === selClub.name) continue;
      if(p.ovr < range.min || p.ovr > range.max) continue;
      var mv = calcMarketValue(p);
      if(mv > clubBudget * 0.80) continue;
      var utility = scoreTransferCandidate(p, club, weakestGrp, clubBudget, mv);
      targets.push({player:p, mv:mv, utility:utility});
    }
    if(targets.length===0) return;

    targets.sort(function(a,b){ return b.utility - a.utility; });

    var pick = targets[0];
    var oldTm = pick.player.tm;
    var cost = Math.round(pick.mv*(0.88+Math.random()*0.18)/500000)*500000;
    cost = Math.min(cost, clubBudget);
    
    if(oldTm && oldTm !== 'Free Agent' && oldTm !== 'Unknown'){
      var sellerClubObj = null;
      for(var ln in LEAGUES){
        var seller = LEAGUES[ln].clubs.find(function(c){ return c.name === oldTm; });
        if(seller){ sellerClubObj = seller; break; }
      }
      if(sellerClubObj){
        var sellerBudget = parseBudget(sellerClubObj.budget);
        sellerClubObj.budget = Math.max(0, sellerBudget + cost);
        sellerClubObj.budget = sellerClubObj.budget; // keep format
      }
    }

    pick.player.tm = club.name;
    club.budget = Math.max(0, clubBudget - cost);

    /* Transfer History — the AI move is a real completed transfer */
    if(typeof thLogTransfer === 'function' && oldTm && oldTm !== 'Free Agent' && oldTm !== 'Unknown'){
      thLogTransfer({ player:pick.player, from:oldTm, to:club.name, fee:cost, kind:'transfer' });
    }

    if(typeof transferNews !== 'undefined' && transferNews){
      transferNews.push({
        buyer: club.name,
        seller: oldTm || 'Free Agent',
        player: pick.player.n,
        cost: cost,
        ovr: pick.player.ovr,
        matchday: typeof matchDay !== 'undefined' ? matchDay : 1
      });
      if(transferNews.length > 20) transferNews.shift();
    }
  });
}

/* Position group helper — groups positions into attack/mid/def/gk */
function posGroup(pos){
  if(pos==='ST'||pos==='CF'||pos==='LW'||pos==='RW') return 'attack';
  if(pos==='CAM'||pos==='CM'||pos==='CDM') return 'midfield';
  if(pos==='CB'||pos==='LB'||pos==='RB'||pos==='LWB'||pos==='RWB') return 'defence';
  return 'gk';
}

function getClubPlayers_forAI(clubName){
  var list=[];
  if(typeof PLAYERS!=='undefined'){
    for(var i=0;i<PLAYERS.length;i++){if(PLAYERS[i].tm===clubName)list.push(PLAYERS[i]);}
  }
  return list;
}

/* ════════════════════════════════════════
   CALCULATIONS
════════════════════════════════════════ */
function calcMarketValue(player){
  var ovr=player.ovr||70, base;
  if(ovr>=90)      base=100000000+(ovr-90)*8000000;
  else if(ovr>=85) base=50000000+(ovr-85)*10000000;
  else if(ovr>=80) base=25000000+(ovr-80)*5000000;
  else if(ovr>=75) base=10000000+(ovr-75)*3000000;
  else if(ovr>=70) base=4000000+(ovr-70)*1200000;
  else if(ovr>=65) base=1500000+(ovr-65)*500000;
  else             base=500000+(ovr-60)*200000;
  var af=player.age<=21?1.4:player.age<=23?1.2:player.age<=27?1.0:player.age<=30?0.8:0.5;
  return Math.round(base*af/500000)*500000;
}
function calcReleaseClause(player,mv){
  var mult=player.age<=23?1.7:player.age<=27?1.5:player.age<=30?1.35:1.2;
  return Math.round(mv*mult/100000)*100000;
}
function calcSellWillingness(player){
  if(player.tm===selClub.name) return 0;
  var cr=75;
  for(var ln in LEAGUES){LEAGUES[ln].clubs.forEach(function(c){if(c.name===player.tm)cr=c.rating;});}
  var base=50;
  if(player.ovr>=cr-2) base-=30;
  if(player.age<=22)   base-=15;
  if(player.age>=32)   base+=20;
  return Math.max(5,Math.min(95,base+Math.floor(Math.random()*20)));
}
function formatVal(val){
  if(typeof val!=='number'||isNaN(val)) return 'EUR --';
  if(val>=1000000000) return 'EUR '+(val/1000000000).toFixed(2)+'B';
  if(val>=1000000)    return 'EUR '+(val/1000000).toFixed(1)+'M';
  if(val>=1000)       return 'EUR '+(val/1000).toFixed(0)+'K';
  return 'EUR '+val;
}
