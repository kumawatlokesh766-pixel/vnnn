/* ════════════════════════════════════════════════════════════
   inquiry.js — Player Inspection, Enquiries & Negotiation UI
   Builds on the existing transfer state:
     tmSentOffers (buying), tmReceivedOffers (selling),
     tmLoansIn / tmLoansOut (loans), tmShortlist
   ════════════════════════════════════════════════════════════ */

var inqInspectPlayer = null;
var inqInspectReturn = { section:'scouting', card:'search', tab:'results' };
var inqNeg = { kind:null, idx:null, offer:null, editor:false, loan:false, tab:null };
var tmDeclaredInterest = [];
var inqNegReturnInspect = false;

/* ── helpers ─────────────────────────────────────────────── */
function inqEsc(v){
  return String(v===undefined||v===null?'':v)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function inqInitials(name){
  return (name||'?').split(/\s+/).filter(Boolean).slice(0,2).map(function(w){ return w[0]; }).join('').toUpperCase();
}
function inqHue(name){
  var h = 0; for(var i=0;i<(name||'').length;i++) h = (h*37 + name.charCodeAt(i)) % 360; return h;
}
function inqClubOf(player){ return (player && (player.tm || 'Free Agent')) || 'Unknown Club'; }
function inqMv(player){ return (typeof calcMarketValue==='function') ? calcMarketValue(player) : 30000000; }
function inqClause(player){ var mv = inqMv(player); return (typeof calcReleaseClause==='function') ? calcReleaseClause(player, mv) : Math.round(mv*1.5); }
function inqAsking(player){
  var mv = inqMv(player);
  var ask = (typeof calcReleaseClause==='function') ? calcReleaseClause(player, mv) : Math.round(mv*1.4);
  return Math.round(ask*0.92/100000)*100000;
}
function inqCrest(name, cls){
  if(typeof fbClubCrest === 'function') return '<span class="'+(cls||'inq-crest')+'">'+fbClubCrest(name||'')+'</span>';
  return '<span class="'+(cls||'inq-crest')+'"></span>';
}
function inqBudget(){ return (typeof parseBudget==='function' && typeof selClub!=='undefined' && selClub) ? parseBudget(selClub.budget) : 0; }
function inqBuyOfferFor(name){
  for(var i=0;i<tmSentOffers.length;i++) if(tmSentOffers[i].player && tmSentOffers[i].player.n===name) return {offer:tmSentOffers[i], idx:i};
  return null;
}
function inqLoanFor(name){
  for(var i=0;i<tmLoansIn.length;i++) if(tmLoansIn[i].player && tmLoansIn[i].player.n===name) return {entry:tmLoansIn[i], idx:i};
  return null;
}
function inqStatusColor(status){
  var s = String(status||'').toLowerCase();
  if(s.indexOf('accept')>-1||s.indexOf('complete')>-1||s.indexOf('agreed')>-1) return '#4ade80';
  if(s.indexOf('reject')>-1||s.indexOf('cancel')>-1||s.indexOf('withdraw')>-1) return '#f87171';
  if(s.indexOf('enquiry sent')>-1||s.indexOf('await')>-1) return '#67e8f9';
  if(s.indexOf('contract')>-1) return '#c4b5fd';
  return '#fbbf24';
}
function inqShowScreen(){
  var el = document.getElementById('negotiationScreen');
  if(el) el.style.display = 'flex';
}
function inqSetNegStatus(text, color){
  var el = document.getElementById('negStatus');
  if(el){ el.textContent = text; el.style.color = color || '#fbbf24'; }
  var nav = document.getElementById('negNavStatus');
  if(nav){ nav.textContent = text; nav.style.color = color || '#fbbf24'; }
}

/* ══════════════════════════════════════════════════════════
   PLAYER INSPECTION SCREEN
   ══════════════════════════════════════════════════════════ */
function openPlayerInspect(player, ret){
  if(!player){ if(typeof showToast==='function') showToast('No player selected'); return; }
  inqInspectPlayer = player;
  if(ret) inqInspectReturn = ret;
  else if(typeof ssResults !== 'undefined' && ssResults.length) inqInspectReturn = { section:'scouting', card:'search', tab:'results' };
  var el = document.getElementById('playerInspectScreen');
  if(!el){ if(typeof showToast==='function') showToast('Inspection screen missing'); return; }
  renderPlayerInspect();
  el.classList.add('active');
}
window.openPlayerInspect = openPlayerInspect;

function closePlayerInspect(){
  var el = document.getElementById('playerInspectScreen');
  if(el) el.classList.remove('active');
  var ret = inqInspectReturn || { section:'scouting', card:'search', tab:'results' };
  try{
    if(window.fbNav && typeof fbNav.openCard === 'function'){
      fbNav.openCard(ret.section || 'scouting', ret.card || 'search', ret.tab || 'results');
    } else if(typeof showScreen === 'function'){
      showScreen('scoutSearchScreen');
    }
  }catch(e){ if(window.console) console.warn('inspect back failed', e); }
}
window.closePlayerInspect = closePlayerInspect;

function insViewProfile(){
  if(inqInspectPlayer && typeof openPlayerInfo === 'function') openPlayerInfo(inqInspectPlayer);
}
window.insViewProfile = insViewProfile;

function insAddShortlist(view){
  var p = inqInspectPlayer; if(!p) return;
  if(!tmShortlist.some(function(x){ return x.n===p.n; })) tmShortlist.push(p);
  if(typeof showToast==='function') showToast(p.n.split(' ').slice(-1)[0]+' added to shortlist');
  renderPlayerInspect();
  if(view){
    var insp = document.getElementById('playerInspectScreen');
    if(insp) insp.classList.remove('active');
    setTimeout(function(){
      if(window.fbNav && typeof fbNav.openCard === 'function') fbNav.openCard('transfers','lists','shortlist');
    }, 80);
  }
}
window.insAddShortlist = insAddShortlist;

function insDeclareInterest(){
  var p = inqInspectPlayer; if(!p) return;
  if(!tmDeclaredInterest.some(function(x){ return x.n===p.n; })) tmDeclaredInterest.push(p);
  if(!tmShortlist.some(function(x){ return x.n===p.n; })) tmShortlist.push(p);
  if(typeof showToast==='function') showToast('Interest declared in '+p.n.split(' ').slice(-1)[0]);
  renderPlayerInspect();
}
window.insDeclareInterest = insDeclareInterest;

function insEnquireBuy(){
  var p = inqInspectPlayer; if(!p) return;
  if(typeof selClub!=='undefined' && p.tm===selClub.name){ if(typeof showToast==='function') showToast('This player is already in your squad'); return; }
  var existing = inqBuyOfferFor(p.n);
  if(existing){ inqOpenNegotiation('sent', existing.idx); return; }
  var mv = inqMv(p);
  tmSentOffers.push({
    player:p, club:inqClubOf(p), amount:mv, status:'Enquiry Sent', dueDay:(typeof matchDay!=='undefined'?matchDay:1)+1,
    enquiry:true,
    history:[{from:'us', text:'Buying enquiry submitted to '+inqClubOf(p)+'. Expect a response after the next matchday.'}]
  });
  if(typeof showToast==='function') showToast('Enquiry to buy sent to '+inqClubOf(p));
  renderPlayerInspect();
  if(typeof ngRefresh==='function') ngRefresh();
}
window.insEnquireBuy = insEnquireBuy;

function insEnquireLoan(){
  var p = inqInspectPlayer; if(!p) return;
  var existing = inqLoanFor(p.n);
  if(existing){ inqOpenLoan('loans-in', existing.idx); return; }
  if(typeof requestPlayerLoan !== 'function') return;
  requestPlayerLoan(p);
  var entry = tmLoansIn[tmLoansIn.length-1];
  if(entry && entry.player && entry.player.n===p.n){
    entry.status = 'Enquiry Sent';
    entry.dueDay = (typeof matchDay!=='undefined'?matchDay:1)+1;
    entry.history = [{from:'us', text:'Loan enquiry sent. The club will respond after the next matchday.'}];
  }
  renderPlayerInspect();
  if(typeof ngRefresh==='function') ngRefresh();
}
window.insEnquireLoan = insEnquireLoan;

function insActionRow(label, sub, fn, variant, disabled){
  return '<button class="ins-act'+(variant?' ins-act-'+variant:'')+'" '+(disabled?'disabled':'')+' onclick="'+fn+'">'+
    '<span class="ins-act-label">'+label+'</span>'+
    (sub?'<span class="ins-act-sub">'+sub+'</span>':'')+
  '</button>';
}

function renderPlayerInspect(){
  var p = inqInspectPlayer; if(!p) return;
  var names = (p.n||'').split(' ');
  var first = names.length>1 ? names.slice(0,-1).join(' ') : '';
  var last  = names[names.length-1] || 'PLAYER';
  var mv = inqMv(p), clause = inqClause(p);
  var ownPlayer = (typeof selClub!=='undefined' && p.tm===selClub.name);
  var buy = ownPlayer ? null : inqBuyOfferFor(p.n), loan = ownPlayer ? null : inqLoanFor(p.n);
  var onList = tmShortlist.some(function(x){ return x.n===p.n; });
  var declared = tmDeclaredInterest.some(function(x){ return x.n===p.n; });

  var q = function(id){ return document.getElementById(id); };
  if(q('insFirstName')) q('insFirstName').textContent = first ? first.toUpperCase() : 'PLAYER';
  if(q('insLastName'))  q('insLastName').textContent  = last.toUpperCase();
  if(q('insPhoto'))     q('insPhoto').innerHTML = '<span class="ins-avatar" style="background:linear-gradient(160deg,hsl('+inqHue(p.n)+',32%,32%),hsl('+((inqHue(p.n)+40)%360)+',34%,14%))">'+inqInitials(p.n)+'</span>';
  if(q('insValue'))     q('insValue').textContent = (typeof formatVal==='function')?formatVal(mv):mv;
  if(q('insCrest'))     q('insCrest').innerHTML = inqCrest(p.tm,'ins-crest');
  if(q('insNat'))       q('insNat').textContent = (p.nat||'—').toUpperCase();
  if(q('insName'))      q('insName').textContent = p.n.toUpperCase();
  if(q('insPos'))       q('insPos').textContent = p.pos||'—';
  if(q('insAge'))       q('insAge').textContent = (p.age||'--');
  if(q('insNat2'))      q('insNat2').textContent = p.nat||'—';
  if(q('insClub'))      q('insClub').textContent = inqClubOf(p);
  if(q('insClause'))    q('insClause').textContent = (typeof formatVal==='function')?formatVal(clause):clause;
  if(q('insOvr'))       q('insOvr').textContent = p.ovr||'--';
  if(q('insFoot'))      q('insFoot').textContent = (p.wf!==undefined? p.wf+'★' : '—');

  var actions = '';
  if(ownPlayer){
    actions += insActionRow('View Player Profile', 'Already in your squad', 'insViewProfile()', 'primary');
    actions += insActionRow(onList?'On Shortlist':'Add to Shortlist', 'Saved for later', 'insAddShortlist(false)', '', onList);
  } else {
    if(buy){
      actions += insActionRow('Open Transfer Negotiation', buy.offer.status, 'insOpenBuy()', 'primary');
    } else {
      actions += insActionRow('Enquire to Buy', 'Ask the club if they will sell', 'insEnquireBuy()');
    }
    if(loan){
      actions += insActionRow('Open Loan Negotiation', loan.entry.status, 'insOpenLoan()');
    } else {
      actions += insActionRow('Enquire to Loan', 'Ask about a season-long loan', 'insEnquireLoan()');
    }
    actions += insActionRow(onList?'On Shortlist':'Add to Shortlist', onList?'Saved for later':'Track this target', 'insAddShortlist(false)', '', onList);
    actions += insActionRow('Add to Shortlist & View', 'Open the shortlist', 'insAddShortlist(true)');
    actions += insActionRow(declared?'Interest Declared':'Declare Interest', declared?'Publicly declared':'Make your intent known', 'insDeclareInterest()', declared?'primary':'accent', declared);
  }

  if(q('insActions')) q('insActions').innerHTML = actions;

  var note = q('insStatusNote');
  if(note){
    if(buy) note.textContent = buy.offer.status + ' · Buying';
    else if(loan) note.textContent = loan.entry.status + ' · Loan';
    else note.textContent = '';
  }
}
window.renderPlayerInspect = renderPlayerInspect;

function insOpenBuy(){
  var p = inqInspectPlayer; if(!p) return;
  var b = inqBuyOfferFor(p.n); if(b) inqOpenNegotiation('sent', b.idx);
}
window.insOpenBuy = insOpenBuy;

function insOpenLoan(){
  var p = inqInspectPlayer; if(!p) return;
  var l = inqLoanFor(p.n); if(l) inqOpenLoan('loans-in', l.idx);
}
window.insOpenLoan = insOpenLoan;

/* ══════════════════════════════════════════════════════════
   CLUB RESPONSES (time progression = matchday tick)
   ══════════════════════════════════════════════════════════ */
function processTransferInquiries(){
  var day = (typeof matchDay!=='undefined') ? matchDay : 1;
  var changed = false;

  tmSentOffers.forEach(function(o){
    if(o.status!=='Enquiry Sent') return;
    if((o.dueDay||0) > day) return;
    var p = o.player;
    if(!p || (typeof selClub!=='undefined' && p.tm===selClub.name)){ o.status='Enquiry Rejected'; return; }
    var will = (typeof calcSellWillingness==='function') ? calcSellWillingness(p) : 50;
    var rating = 75;
    try{
      for(var ln in LEAGUES){ LEAGUES[ln].clubs.forEach(function(c){ if(c.name===p.tm) rating = c.rating||75; }); }
    }catch(e){}
    o.status = (will>=45 || Math.random()<0.55) ? 'Agreed to Negotiate' : 'Enquiry Rejected';
    o.amount = o.amount || inqMv(p);
    o.history = o.history || [];
    if(o.status==='Agreed to Negotiate'){
      o.asking = inqAsking(p);
      o.history.push({from:'them', text:inqClubOf(p)+' are willing to negotiate. Their valuation is '+((typeof formatVal==='function')?formatVal(o.asking):o.asking)+'.', amount:o.asking});
    } else {
      o.history.push({from:'them', text:inqClubOf(p)+' have rejected your enquiry. They do not want to sell this player.'});
    }
    changed = true;
  });

  tmLoansIn.forEach(function(e){
    if(e.status!=='Enquiry Sent') return;
    if((e.dueDay||0) > day) return;
    e.history = e.history || [];
    if(Math.random()<0.65){
      e.status = 'Negotiating';
      e.history.push({from:'them', text:inqClubOf(e.player)+' are open to a loan. They want a higher wage contribution.'});
    } else {
      e.status = 'Rejected';
      e.history.push({from:'them', text:inqClubOf(e.player)+' have rejected the loan enquiry.'});
    }
    changed = true;
  });

  if(changed && typeof showToast==='function') showToast('The clubs have responded to your enquiries');
  if(typeof ngRefresh==='function') ngRefresh();
  return changed;
}
window.processTransferInquiries = processTransferInquiries;

/* ══════════════════════════════════════════════════════════
   NEGOTIATION SCREEN — shared by buying / selling / loans
   ══════════════════════════════════════════════════════════ */
function inqStatusTitle(status){
  var s = String(status||'').toLowerCase();
  if(s.indexOf('enquiry sent')>-1) return 'AWAITING CLUB RESPONSE';
  if(s.indexOf('agreed to negotiate')>-1) return 'NEGOTIATION ONGOING';
  if(s.indexOf('counter')>-1) return 'CLUB HAVE RESPONDED';
  if(s.indexOf('fee agreed')>-1) return 'TRANSFER DEMANDS AGREED';
  if(s.indexOf('contract')>-1) return 'CONTRACT NEGOTIATION';
  if(s.indexOf('accepted')>-1||s.indexOf('loan agreed')>-1) return 'DEAL COMPLETE';
  if(s.indexOf('reject')>-1) return 'ENQUIRY REJECTED';
  if(s.indexOf('negotiat')>-1) return 'NEGOTIATION ONGOING';
  return 'NEGOTIATION ONGOING';
}
function inqOfferAmount(){
  var o = inqNeg.offer;
  if(o && (o.amount !== undefined) && o.amount) return o.amount;
  if(inqNeg.loan && o && o.fee !== undefined) return o.fee;
  return inqMv(o.player);
}
function inqSellingClub(){
  var o = inqNeg.offer; if(!o) return '';
  if(inqNeg.loan){
    return inqNeg.tab==='loans-in' ? (o.club || inqClubOf(o.player)) : (o.dest || inqClubOf(o.player));
  }
  return o.club || o.fromClub || inqClubOf(o.player);
}
function inqPlayerOf(){ return inqNeg.offer ? inqNeg.offer.player : null; }

function inqOpenNegotiation(kind, idx){
  var insp = document.getElementById('playerInspectScreen');
  inqNegReturnInspect = !!(insp && insp.classList.contains('active'));
  if(insp) insp.classList.remove('active');
  if(kind==='received' || kind==='selling'){
    var r = tmReceivedOffers[idx]; if(!r) return;
    inqNeg = { kind:'received', idx:idx, offer:r, editor:false, loan:false, tab:'selling' };
    negMode = 'received'; negCurrentOffer = r; r._idx = idx; negSwapSelected = null;
  } else {
    var o = tmSentOffers[idx]; if(!o) return;
    inqNeg = { kind:'sent', idx:idx, offer:o, editor:false, loan:false, tab:'buying' };
    negMode = 'sent'; negCurrentOffer = o; o._idx = idx; negSwapSelected = null;
  }
  renderNegotiation();
  inqShowScreen();
}
window.inqOpenNegotiation = inqOpenNegotiation;

/* Backwards-compatible overrides used by existing transfer code */
function openNegotiation(idx, mode){
  if(mode==='received'){ inqOpenNegotiation('received', idx); return; }
  inqOpenNegotiation('sent', idx);
}
function openReceivedNegotiation(idx){ inqOpenNegotiation('received', idx); }

function inqOpenLoan(tab, idx){
  var e = (tab==='loans-in' ? tmLoansIn : tmLoansOut)[idx];
  if(!e) return;
  var insp = document.getElementById('playerInspectScreen');
  inqNegReturnInspect = !!(insp && insp.classList.contains('active'));
  if(insp) insp.classList.remove('active');
  inqNeg = { kind:'loan', idx:idx, offer:e, editor:false, loan:true, tab:tab };
  negMode = null; negCurrentOffer = null; negSwapSelected = null;
  renderNegotiation();
  inqShowScreen();
}
window.inqOpenLoan = inqOpenLoan;

function inqActBtn(label, fn, variant, sub){
  return '<button class="neg-act'+(variant?' neg-act-'+variant:'')+'" onclick="'+fn+'">'+
    '<span>'+label+'</span>'+(sub?'<small>'+sub+'</small>':'')+
  '</button>';
}

function inqNegActions(){
  var o = inqNeg.offer, st = o.status || 'Pending';
  var done = st==='Accepted' || st==='Rejected' || st==='Loan Agreed';
  var a = '';

  if(inqNeg.loan){
    if(st==='Enquiry Sent'){
      a += inqActBtn('Await Club Response','','', 'Response due next matchday');
    } else if(st==='Negotiating' || st==='Pending'){
      a += inqActBtn('Negotiate with Club','inqLoanNegotiate()','primary');
      a += inqActBtn('Accept Loan Terms','inqLoanAccept()');
    } else if(st==='Loan Agreed'){
      a += inqActBtn('Close','closeNegotiation()','primary');
    } else if(st==='Rejected'){
      a += inqActBtn('Close','closeNegotiation()');
    }
    if(st!=='Loan Agreed' && st!=='Rejected') a += inqActBtn('Withdraw Request','inqLoanCancel()','danger');
    return a;
  }

  if(inqNeg.kind==='received'){
    var rs = String(st).toLowerCase();
    if(rs.indexOf('accept')>-1 || rs.indexOf('reject')>-1 || rs.indexOf('withdraw')>-1){
      a += inqActBtn('Close','closeNegotiation()','primary');
      return a;
    }
    a += inqActBtn('Negotiate with Buyer', inqNeg.editor?'':'inqToggleEditor()','primary');
    a += inqActBtn('Accept Offer','inqAcceptSale()');
    a += inqActBtn('Reject Offer','inqRejectSale()','danger');
    return a;
  }

  /* Buying — keyword matching keeps every enquiry/offer state contextual. */
  var s = String(st).toLowerCase();
  if(s.indexOf('enquiry sent')>-1){
    a += inqActBtn('Await Club Response','','', 'Response due next matchday');
    a += inqActBtn('Cancel Enquiry','inqCancelBuy()','danger');
  } else if(s.indexOf('reject')>-1 || s.indexOf('cancel')>-1){
    a += inqActBtn('Resend Enquiry','inqResendEnquiry()','primary');
    a += inqActBtn('Close','closeNegotiation()');
  } else if(s.indexOf('accept')>-1 || s.indexOf('complete')>-1){
    a += inqActBtn('Transfer Complete','','primary');
    a += inqActBtn('Close','closeNegotiation()');
  } else if(s.indexOf('contract')>-1){
    a += inqActBtn('Accept Contract Demands','inqAcceptContract()','primary');
    a += inqActBtn('Delegate','inqDelegate()','', 'accept contract demands');
    a += inqActBtn('Cancel Deal','inqCancelBuy()','danger');
  } else if(s.indexOf('fee agreed')>-1 || s.indexOf('transfer demands')>-1){
    a += inqActBtn('Negotiate with Player','inqNegotiatePlayer()','primary');
    a += inqActBtn('Delegate','inqDelegate()','', 'accept contract demands');
    a += inqActBtn('Cancel Deal','inqCancelBuy()','danger');
  } else {
    a += inqActBtn('Negotiate with Club', inqNeg.editor?'':'inqToggleEditor()','primary');
    a += inqActBtn('Accept Transfer Demands','inqAcceptDemands()');
    a += inqActBtn('Delegate to Buy','inqDelegate()','', 'assistant handles the deal');
    a += inqActBtn('Cancel Deal','inqCancelBuy()','danger');
  }
  return a;
}

function renderNegotiation(){
  var o = inqNeg.offer; if(!o) return;
  var p = o.player || {};
  var club = inqSellingClub();
  var st = o.status || 'Pending';
  var amount = inqOfferAmount();
  var budget = inqBudget();
  var after = budget - (st==='Accepted'?0:amount);
  var delta = after - budget;
  var colour = inqStatusColor(st);

  var q = function(id){ return document.getElementById(id); };
  if(q('negNavTitle')) q('negNavTitle').textContent = inqNeg.loan ? 'LOAN NEGOTIATION' : (inqNeg.kind==='received'?'OUTGOING TRANSFER':'TRANSFER NEGOTIATION');
  if(q('negNavKind')) q('negNavKind').textContent = (inqNeg.tab==='loans-in'?'INCOMING LOAN':inqNeg.tab==='loans-out'?'OUTGOING LOAN':inqNeg.kind==='received'?'SELLING':'BUYING');

  if(q('negPlayerName')) q('negPlayerName').textContent = (p.n||'PLAYER').toUpperCase();
  if(q('negPlayerMeta')) q('negPlayerMeta').textContent = [p.pos, p.age?p.age+' yrs':'', p.nat||'', club].filter(Boolean).join('  ·  ');

  var sub = '';
  if(inqNeg.loan) sub = st;
  else if(inqNeg.kind==='received') sub = 'Offer from '+inqEsc(club);
  else if(st==='Enquiry Sent') sub = 'Enquiry submitted';
  else sub = 'Selling club';
  if(q('negPlayerSub')) q('negPlayerSub').textContent = sub;
  if(q('negStatusNote')) q('negStatusNote').textContent = o.history && o.history.length ? (o.history[o.history.length-1].text||'') : '';

  var actions = inqNegActions();
  if(inqNeg.editor){
    actions =
      '<div class="neg-inline-edit">'+
        '<label>'+(inqNeg.kind==='received'?'Your asking price':'Your offer (EUR)')+'</label>'+
        '<div class="neg-inline-row">'+
          '<input id="negInlineOffer" type="number" placeholder="'+(inqNeg.kind==='received'?Math.round(amount):Math.round(amount))+'">'+
          '<button onclick="inqSubmitOffer()" class="neg-act pa">Submit</button>'+
        '</div>'+
        '<button onclick="inqToggleEditor()" class="neg-link">Back to actions</button>'+
      '</div>'+
      '<div class="neg-actions-rest">'+actions.replace(/^<button[^>]*>.*?<\/button>/g,'')+'</div>';
  }
  if(q('negActions')) q('negActions').innerHTML = actions;

  if(q('negBudgetAfter')){
    q('negBudgetAfter').innerHTML = (typeof formatVal==='function')?formatVal(Math.max(0,after)):after;
    var fmtDelta = (typeof formatVal==='function') ? formatVal(Math.abs(delta)) : String(Math.abs(delta));
    q('negBudgetDelta').innerHTML = (after>=budget? '(+' : '(-') + fmtDelta + ')';
    q('negBudgetDelta').style.color = after>=budget ? '#4ade80' : '#f59e0b';
  }

  if(q('negCrest')) q('negCrest').innerHTML = inqCrest(club,'neg-crest-lg');
  if(q('negOffer')) q('negOffer').textContent = (typeof formatVal==='function')?formatVal(amount):amount;
  if(q('negClubName')) q('negClubName').textContent = club.toUpperCase();
  if(q('negBonus')) q('negBonus').textContent = 'NONE';
  if(q('negClauses')) q('negClauses').textContent = (o.swapPlayer || o.swapClause) ? 'PLAYER SWAP' : 'NONE';
  if(q('negExchange')) q('negExchange').textContent = o.swapPlayer ? o.swapPlayer.n : 'NONE';
  if(q('negAsk')) q('negAsk').textContent = (typeof formatVal==='function')?formatVal(o.asking || inqAsking(p)):'--';
  if(q('negOngoing')){
    q('negOngoing').textContent = inqStatusTitle(st);
    q('negOngoing').style.color = colour;
  }
  var tip = 'inq-scout-tip';
  if(q(tip)){
    if(st==='Enquiry Sent') q(tip).innerHTML = '<b>Scout Recommends</b><span>The selling club will respond after the next matchday. You can still submit a formal bid.</span>';
    else if(st==='Agreed to Negotiate'||st==='Club Countered'||st==='Negotiating') q(tip).innerHTML = '<b>Scout Recommends</b><span>Their valuation is '+((typeof formatVal==='function')?formatVal(o.asking||inqAsking(p)):'--')+'. Accept the demands or negotiate below.</span>';
    else if(st==='Fee Agreed'||st==='Contract Talks') q(tip).innerHTML = '<b>Scout Recommends</b><span>Fee agreed with the club. Agree personal terms with the player to complete the signing.</span>';
    else if(st==='Accepted') q(tip).innerHTML = '<b>Deal Complete</b><span>The player has joined your club. Welcome to the squad.</span>';
    else if(st==='Rejected') q(tip).innerHTML = '<b>Enquiry Rejected</b><span>The club will not sell. You can resend the enquiry later.</span>';
    else q(tip).innerHTML = '<b>Scout Recommends</b><span>We do not know enough about this player to suggest how much to offer. You should scout him further.</span>';
  }
  inqSetNegStatus(inqStatusTitle(st), colour);
}
window.renderNegotiation = renderNegotiation;

/* ── buying actions ─────────────────────────────────────── */
function inqToggleEditor(){
  inqNeg.editor = !inqNeg.editor;
  renderNegotiation();
}
window.inqToggleEditor = inqToggleEditor;

function inqSubmitOffer(){
  var input = document.getElementById('negInlineOffer');
  if(!input){ return; }
  var raw = parseFloat(input.value);
  if(!raw || raw<=0){ if(typeof showToast==='function') showToast('Enter a valid amount'); return; }
  var hidden = document.getElementById('negOfferInput');
  if(hidden) hidden.value = raw;
  if(typeof sendCounterOffer === 'function') sendCounterOffer();
  if(inqNeg.kind==='sent'){
    inqNeg.offer = tmSentOffers[inqNeg.idx];
    if(inqNeg.offer && inqNeg.offer.status!=='Accepted') inqNeg.offer.status='Club Countered';
  } else if(inqNeg.kind==='received'){
    inqNeg.offer = tmReceivedOffers[inqNeg.idx];
  }
  inqNeg.editor = false;
  renderNegotiation();
  inqShowScreen();
}
window.inqSubmitOffer = inqSubmitOffer;

function inqAcceptDemands(){
  var o = inqNeg.offer; if(!o) return;
  var s = String(o.status||'').toLowerCase();
  if(s.indexOf('reject')>-1 || s.indexOf('accept')>-1 || s.indexOf('enquiry sent')>-1){
    if(typeof showToast==='function') showToast('The club are not ready to accept transfer demands');
    return;
  }
  var p = o.player;
  var ask = o.asking || inqAsking(p);
  if(ask > inqBudget()){ if(typeof showToast==='function') showToast('Budget too low. Negotiate a lower fee.'); return; }
  o.amount = ask;
  o.status = 'Fee Agreed';
  o.history = o.history || [];
  o.history.push({from:'us', text:'You accepted the transfer demands: '+((typeof formatVal==='function')?formatVal(ask):ask)+'.'});
  tmSentOffers[inqNeg.idx] = o;
  renderNegotiation();
}
window.inqAcceptDemands = inqAcceptDemands;

function inqNegotiatePlayer(){
  var o = inqNeg.offer; if(!o) return;
  o.status = 'Contract Talks';
  o.history = o.history || [];
  o.history.push({from:'us', text:'Fee agreed. Talks opened with the player over personal terms.'});
  tmSentOffers[inqNeg.idx] = o;
  renderNegotiation();
}
window.inqNegotiatePlayer = inqNegotiatePlayer;

function inqAcceptContract(){
  var o = inqNeg.offer; if(!o) return;
  var cs = String(o.status||'').toLowerCase();
  if(cs.indexOf('contract')<0 && cs.indexOf('fee agreed')<0){ if(typeof showToast==='function') showToast('Agree the transfer fee first'); return; }
  var p = o.player;
  var wage = Math.max(50000, Math.round((p.ovr||70)*1800/100)*100);
  if((o.amount||0) > inqBudget()){ if(typeof showToast==='function') showToast('Budget too low to complete this deal'); return; }
  o.status = 'Accepted';
  o.history = o.history || [];
  o.history.push({from:'them', text:'Personal terms agreed at '+((typeof formatVal==='function')?formatVal(wage):wage)+' / week. Transfer confirmed!'});
  tmSentOffers[inqNeg.idx] = o;
  if(typeof applyTransfer === 'function') applyTransfer(o);
  renderNegotiation();
  if(typeof ngRefresh === 'function') ngRefresh();
}
window.inqAcceptContract = inqAcceptContract;

function inqDelegate(){
  var o = inqNeg.offer; if(!o) return;
  var st = o.status;
  if(st==='Agreed to Negotiate' || st==='Negotiating' || st==='Club Countered' || st==='Pending'){
    inqAcceptDemands();
  }
  inqNeg.offer = tmSentOffers[inqNeg.idx];
  if(inqNeg.offer && inqNeg.offer.status==='Fee Agreed') inqAcceptContract();
}
window.inqDelegate = inqDelegate;

function inqCancelBuy(){
  var idx = inqNeg.idx;
  if(typeof cancelSentOffer === 'function') cancelSentOffer(idx);
  closeNegotiation();
}
window.inqCancelBuy = inqCancelBuy;

function inqResendEnquiry(){
  var o = inqNeg.offer; if(!o) return;
  o.status = 'Enquiry Sent';
  o.dueDay = (typeof matchDay!=='undefined'?matchDay:1)+1;
  o.history = [{from:'us', text:'Enquiry resent to '+inqClubOf(o.player)+'.'}];
  renderNegotiation();
  if(typeof ngRefresh === 'function') ngRefresh();
}
window.inqResendEnquiry = inqResendEnquiry;

/* ── selling actions ────────────────────────────────────── */
function inqAcceptSale(){
  if(!inqNeg.offer) return;
  if(typeof acceptReceivedOffer === 'function') acceptReceivedOffer(inqNeg.idx);
}
window.inqAcceptSale = inqAcceptSale;

function inqRejectSale(){
  if(typeof rejectOffer === 'function') rejectOffer(inqNeg.idx);
  closeNegotiation();
}
window.inqRejectSale = inqRejectSale;

/* ── loan actions ───────────────────────────────────────── */
function inqLoanNegotiate(){
  if(!inqNeg.offer) return;
  if(typeof ngLoanAct === 'function') ngLoanAct(inqNeg.tab, inqNeg.idx, 'negotiate');
  var list = inqNeg.tab==='loans-in' ? tmLoansIn : tmLoansOut;
  inqNeg.offer = list[inqNeg.idx];
  renderNegotiation();
  inqShowScreen();
}
window.inqLoanNegotiate = inqLoanNegotiate;

function inqLoanAccept(){
  if(!inqNeg.offer) return;
  if(typeof ngLoanAct === 'function') ngLoanAct(inqNeg.tab, inqNeg.idx, 'negotiate');
  var list = inqNeg.tab==='loans-in' ? tmLoansIn : tmLoansOut;
  var e = list[inqNeg.idx];
  if(e && e.status==='Negotiating' && typeof ngLoanAct === 'function') ngLoanAct(inqNeg.tab, inqNeg.idx, 'negotiate');
  inqNeg.offer = list[inqNeg.idx];
  if(inqNeg.offer){
    renderNegotiation();
    inqShowScreen();
  } else {
    closeNegotiation();
  }
}
window.inqLoanAccept = inqLoanAccept;

function inqLoanCancel(){
  if(!inqNeg.offer) return;
  if(typeof ngLoanAct === 'function') ngLoanAct(inqNeg.tab, inqNeg.idx, 'cancel');
  closeNegotiation();
}
window.inqLoanCancel = inqLoanCancel;

/* Restores the inspection screen after backing out of a negotiation
   that was opened from the player inspection screen. */
function inqAfterCloseNegotiation(){
  if(inqNegReturnInspect && inqInspectPlayer){
    renderPlayerInspect();
    var insp = document.getElementById('playerInspectScreen');
    if(insp) insp.classList.add('active');
  }
  inqNegReturnInspect = false;
}
window.inqAfterCloseNegotiation = inqAfterCloseNegotiation;

/* ── keyboard: Esc closes inspection / negotiation ─────── */
document.addEventListener('keydown', function(e){
  if(e.key !== 'Escape') return;
  var insp = document.getElementById('playerInspectScreen');
  if(insp && insp.classList.contains('active')){ closePlayerInspect(); return; }
  var neg = document.getElementById('negotiationScreen');
  if(neg && neg.style.display !== 'none') closeNegotiation();
});
