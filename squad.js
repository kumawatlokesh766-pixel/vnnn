/* ═══════════════════════════════════════
   squad.js — Team Management Screen
   Starting XI pitch, Substitutes/Reserves,
   Player Info panel, touch drag & drop.
   All state lives in sqLineup/sqBench so
   the match engine sees every change.
═══════════════════════════════════════ */

var currentFormation = '433';
var SLOT_POS = FORMATIONS['433'].posMap;
var sqLineup = {}, sqBench = [];

/* Development Plan state — player name → 'balanced' | 'intense' | 'recovery' */
var devTrainingPlans = {};

/* Drag state — holdTimer & killGhost are also used by main.js showScreen() */
var isDragging = false;
var dragSrc = null;
var dragGhost = null;
var holdTimer = null;
var sqSuppressClick = false;
var sqDragStart = null;

/* ─── Small helpers ─── */
function shortName(n){ return n.split(' ').slice(-1)[0]; }

function initials(n){
  var parts = n.split(' ');
  var a = parts[0].charAt(0) || '';
  var b = parts.length > 1 ? parts[parts.length-1].charAt(0) : (parts[0].charAt(1) || '');
  return (a + b).toUpperCase();
}

function avatarHue(n){
  var h = 0;
  for(var i=0;i<n.length;i++){ h = (h*31 + n.charCodeAt(i)) % 360; }
  return h;
}

function avatarStyle(n){
  var hue = avatarHue(n);
  return 'linear-gradient(135deg,hsl('+hue+',32%,38%),hsl('+hue+',32%,24%))';
}

function starString(v){
  var out = ''; var n = Math.max(0, Math.min(5, v|0));
  for(var i=0;i<5;i++) out += (i<n) ? '★' : '☆';
  return out;
}

function energyColor(f){ return f>=80 ? '#3ddc84' : f>=60 ? '#e8a020' : '#e84040'; }

/* Ensure a real condition record exists for a player.
   Shared with the training screen and the match engine. */
function ensureCondition(p){
  if(typeof trPlayerCondition === 'undefined') return null;
  var c = (typeof fbCondition === 'function') ? fbCondition(p, true) : null;
  if(!c) return null;
  if(c.sharpness === undefined) c.sharpness = 50;
  return c;
}

function sqLineupPlayers(){
  var out = [];
  Object.keys(sqLineup).forEach(function(k){ if(sqLineup[k]) out.push(sqLineup[k]); });
  return out;
}

/* ─── Build squad screen ─── */
function buildSquadScreen(){
  if(!selClub) return;
  var nameEl = document.getElementById('sqClubName');
  var leagueEl = document.getElementById('sqLeagueName');
  if(nameEl) nameEl.textContent = selClub.name;
  if(leagueEl) leagueEl.textContent = selLeague || '';

  // Only rebuild the lineup from scratch if it hasn't been set up yet.
  // This preserves drag-and-drop changes the user made (they ARE the game state).
  var hasLineup = Object.keys(sqLineup).some(function(k){ return sqLineup[k] !== null && sqLineup[k] !== undefined; });
  if(!hasLineup){
    var clubPlayers = getClubPlayers(selClub.name);
    clubPlayers.sort(function(a,b){ return b.ovr - a.ovr; });
    fillLineup(clubPlayers);
  }

  // Make sure every squad player has a live condition record + a plan
  sqLineupPlayers().concat(sqBench.filter(Boolean)).forEach(function(p){
    ensureCondition(p);
    if(!devTrainingPlans[p.n]) devTrainingPlans[p.n] = 'balanced';
  });

  renderPitch();
  renderBench();
  initDrag();

  // Auto-select the best player so the Player Info panel is populated
  var best = null, bestKey = null;
  Object.keys(sqLineup).forEach(function(k){
    var p = sqLineup[k];
    if(p && (!best || p.ovr > best.ovr)){ best = p; bestKey = k; }
  });
  if(best) selectSlot(bestKey);
}

/* ─── Get players for a club ─── */
function getClubPlayers(clubName){
  var clubPlayers = [];
  if(typeof PLAYERS !== 'undefined'){
    for(var i=0;i<PLAYERS.length;i++){
      if(PLAYERS[i].tm === clubName) clubPlayers.push(PLAYERS[i]);
    }
    if(clubPlayers.length === 0){
      var nameLow = clubName.toLowerCase();
      for(var i=0;i<PLAYERS.length;i++){
        if(PLAYERS[i].tm && PLAYERS[i].tm.toLowerCase().indexOf(nameLow) > -1)
          clubPlayers.push(PLAYERS[i]);
      }
    }
  }
  return clubPlayers;
}

/* ─── Fill lineup from players array ─── */
function fillLineup(clubPlayers){
  var fmn = FORMATIONS[currentFormation];
  SLOT_POS = fmn.posMap;
  sqLineup = {}; sqBench = []; var used = {};
  var slotKeys = fmn.slots;
  for(var s=0;s<slotKeys.length;s++){
    var slot=slotKeys[s], posArr=SLOT_POS[slot], found=null;
    for(var p=0;p<posArr.length&&!found;p++){
      for(var j=0;j<clubPlayers.length;j++){
        if(!used[j]&&clubPlayers[j].pos===posArr[p]){found=clubPlayers[j];used[j]=true;break;}
      }
    }
    if(!found){for(var k=0;k<clubPlayers.length;k++){if(!used[k]){found=clubPlayers[k];used[k]=true;break;}}}
    sqLineup[slot] = found;
  }
  for(var b=0;b<clubPlayers.length;b++){if(!used[b])sqBench.push(clubPlayers[b]);}
}

/* ─── Change formation ─── */
function changeFormation(fmn){
  currentFormation = fmn;
  var all = sqLineupPlayers().concat(sqBench.filter(Boolean));
  fillLineup(all);
  var emptyEl = document.getElementById('sqrEmpty');
  var cardEl  = document.getElementById('sqrCard');
  if(emptyEl) emptyEl.style.display = 'flex';
  if(cardEl)  cardEl.classList.remove('show');
  renderPitch();
  renderBench();
  initDrag();
  playClick();
}

/* ─── Pitch visuals: shared artwork + reusable player tile ─── */
function pitchSVG(){
  return (typeof fbPitchArtHTML === 'function') ? fbPitchArtHTML() : '';
}

/* Row side insets so players follow the trapezium:
   GK row (idx 0, drawn at the bottom) is widest, attack rows narrower. */
function pitchRowInset(idx, total){
  return 2 + (idx * 5);
}

/* Reusable player tile: avatar placeholder + OVR badge + name + position.
   Used by Team Management pitch, bench and the Development Plan screens. */
function pitchTileHTML(pl, posText, compact){
  if(!pl) return '';
  var c = (typeof fbCondition === 'function') ? fbCondition(pl) : null;
  var isInjured = c && c.injured;
  var isResting = c && c.resting;
  var fit = c ? c.fitness : 85;
  var ovrCls = 'ps-ovr' + (isInjured ? ' ovr-inj' : (isResting ? ' ovr-rst' : ''));
  return '<div class="ps-top">'+
      '<div class="ps-avatar'+(compact?' ps-avatar-sm':'')+'" style="background:'+avatarStyle(pl.n)+'">'+
        '<span class="tile-dot" style="background:'+energyColor(fit)+'"></span>'+
        '<span class="'+ovrCls+'">'+pl.ovr+'</span>'+
      '</div>'+
    '</div>'+
    '<div class="ps-name">'+shortName(pl.n)+'</div>'+
    '<div class="ps-pos-lbl">'+posText+'</div>';
}

function sqStatusText(pl){
  var c = (typeof fbCondition === 'function') ? fbCondition(pl) : null;
  if(c && c.injured) return 'INJ';
  if(c && c.resting) return 'RST';
  return pl.pos;
}

/* ─── Render pitch (starting XI) ─── */
function renderPitch(){
  var fmn = FORMATIONS[currentFormation];
  SLOT_POS = fmn.posMap;
  var pitch = document.getElementById('sqPitch');
  if(!pitch) return;
  pitch.innerHTML = pitchSVG();
  var total = fmn.rows.length;
  fmn.rows.forEach(function(row, ri){
    var rowEl = document.createElement('div');
    rowEl.className = 'pitch-row';
    var inset = pitchRowInset(ri, total);
    rowEl.style.marginLeft = inset+'%';
    rowEl.style.marginRight = inset+'%';
    row.forEach(function(slotKey){
      var pl = sqLineup[slotKey];
      var slotEl = document.createElement('div');
      slotEl.className = 'pitch-slot' + (pl && typeof fbCondition === 'function' && fbCondition(pl) && fbCondition(pl).injured ? ' slot-injured' : '');
      slotEl.id = 'slot-'+slotKey;
      slotEl.setAttribute('data-slot', slotKey);
      slotEl.innerHTML = pl ? pitchTileHTML(pl, slotKey.replace(/[0-9]/g,''))
                            : '<div class="ps-top"><div class="ps-avatar">--</div></div><div class="ps-name">'+slotKey+'</div><div class="ps-pos-lbl">'+slotKey.replace(/[0-9]/g,'')+'</div>';
      slotEl.onclick = function(){
        if(sqSuppressClick){ sqSuppressClick = false; return; }
        selectSlot(slotKey);
      };
      rowEl.appendChild(slotEl);
    });
    pitch.appendChild(rowEl);
  });
}

/* ─── Render bench (Substitutes + Reserves) ─── */
function makeSubTile(player, idx){
  var el = document.createElement('div');
  el.className = 'sub-slot';
  el.setAttribute('data-bench', idx);
  el.innerHTML = pitchTileHTML(player, sqStatusText(player), true);
  el.onclick = function(){
    if(sqSuppressClick){ sqSuppressClick = false; return; }
    selectSub(player, el);
  };
  return el;
}

function renderBench(){
  var subsRow = document.getElementById('subsRow');
  if(!subsRow) return;
  subsRow.innerHTML = '';

  /* Split bench: first 7 = Substitutes, rest = Reserves */
  var subs     = sqBench.slice(0, 7);
  var reserves = sqBench.slice(7);

  var lbl1 = document.createElement('div');
  lbl1.className = 'subs-label';
  lbl1.textContent = 'Substitutes';
  subsRow.appendChild(lbl1);

  var subsGrid = document.createElement('div');
  subsGrid.className = 'bench-grid';
  subs.forEach(function(player, i){
    if(player) subsGrid.appendChild(makeSubTile(player, i));
  });
  subsRow.appendChild(subsGrid);

  if(reserves.length > 0){
    var lbl2 = document.createElement('div');
    lbl2.className = 'subs-label';
    lbl2.style.marginTop = '7px';
    lbl2.textContent = 'Reserves';
    subsRow.appendChild(lbl2);

    var resGrid = document.createElement('div');
    resGrid.className = 'bench-grid';
    reserves.forEach(function(player, i){
      if(player) resGrid.appendChild(makeSubTile(player, 7 + i));
    });
    subsRow.appendChild(resGrid);
  }
}

/* ─── Selection ─── */
function clearSqSelection(){
  document.querySelectorAll('#sqPitch .pitch-slot, #subsRow .sub-slot').forEach(function(s){
    s.classList.remove('sel-player');
  });
}

function selectSlot(sk){
  playClick();
  clearSqSelection();
  var el = document.getElementById('slot-'+sk);
  if(el) el.classList.add('sel-player');
  var player = sqLineup[sk];
  if(player) showPlayerInfo(player);
}

function selectSub(player, el){
  playClick();
  clearSqSelection();
  if(el) el.classList.add('sel-player');
  showPlayerInfo(player);
}

/* ─── Show player info in right panel (real data from PLAYERS + condition) ─── */
function showPlayerInfo(p){
  currentSqrPlayer = p; // track for transfer market actions
  var emptyEl = document.getElementById('sqrEmpty');
  var cardEl  = document.getElementById('sqrCard');
  if(!emptyEl || !cardEl) return;
  emptyEl.style.display = 'none';
  cardEl.classList.add('show');

  var c = ensureCondition(p);
  var s = (typeof trPlayerStats !== 'undefined' && trPlayerStats[p.n]) ? trPlayerStats[p.n] : null;

  var avatar = document.getElementById('sqrAvatar');
  if(avatar){
    avatar.textContent = initials(p.n);
    avatar.style.background = avatarStyle(p.n);
  }

  document.getElementById('sqrOvr').textContent   = s ? s.ovr : p.ovr;
  document.getElementById('sqrPos').textContent   = p.pos;
  document.getElementById('sqrName').textContent  = p.n;
  document.getElementById('sqrNat').textContent   = p.nat;
  document.getElementById('sqrAge').textContent   = p.age;
  document.getElementById('sqrHt').textContent    = p.ht  || '--';
  document.getElementById('sqrWt').textContent    = p.wt  || '--';
  document.getElementById('sqrFt').textContent    = p.ft  || '--';
  var wfEl = document.getElementById('sqrWf');
  var smEl = document.getElementById('sqrSm');
  if(wfEl) wfEl.textContent = starString(p.wf !== undefined ? p.wf : 3);
  if(smEl) smEl.textContent = starString(p.sm !== undefined ? p.sm : 3);

  setBar('pac', s?s.pac:p.pac);
  setBar('sho', s?s.sho:p.sho);
  setBar('pas', s?s.pas:p.pas);
  setBar('dri', s?s.dri:p.dri);
  setBar('def', s?s.def:(p['def_']!==undefined?p['def_']:(p.def||0)));
  setBar('phy', s?s.phy:p.phy);

  // Morale — real condition data
  var sqrM = document.getElementById('sqrMorale');
  if(c && c.morale){
    sqrM.textContent = c.morale; sqrM.style.color = c.moraleColor || '#10b981';
  } else {
    sqrM.textContent = 'Happy'; sqrM.style.color = '#10b981';
  }

  // Energy (fitness) — real condition data
  var sqrF = document.getElementById('sqrFitness');
  var fit = c ? c.fitness : 85;
  sqrF.textContent = fit+'%';
  sqrF.style.color = fit>=85?'#10b981':fit>=70?'#f59e0b':'#ef4444';

  // Sharpness — Development Plan data
  var sqrS = document.getElementById('sqrSharp');
  if(sqrS){
    var shp = (c && c.sharpness !== undefined) ? c.sharpness : 50;
    sqrS.textContent = shp;
    sqrS.style.color = shp>=70?'#10b981':shp>=40?'#f59e0b':'#ef4444';
  }

  // Injury status
  var sqrInj = document.getElementById('sqrInjury');
  if(sqrInj){
    if(c && c.injured){
      sqrInj.textContent = c.injuryType + ' — ' + c.injuryDaysLeft + ' days out';
      sqrInj.style.color = '#ef4444';
      sqrInj.style.display = 'block';
    } else {
      sqrInj.style.display = 'none';
    }
  }

  var formEl = document.getElementById('sqrForm'); formEl.innerHTML = '';
  for(var f=0;f<5;f++){
    var r=Math.random(), res=r<0.5?'W':r<0.75?'D':'L';
    var dot=document.createElement('div'); dot.className='form-dot form-'+res; formEl.appendChild(dot);
  }

  // Update transfer list button state
  var btn = document.getElementById('sqrListBtn');
  if(btn && typeof tmListedPlayers !== 'undefined'){
    var isListed = tmListedPlayers.some(function(lp){ return lp.n === p.n; });
    if(isListed){ btn.textContent = 'Listed — Remove'; btn.style.color = '#e84040'; }
    else { btn.textContent = 'List for Transfer'; btn.style.color = '#0ea872'; }
  }
}

function setBar(id, val){
  var v = val||0;
  var el1 = document.getElementById('bar-'+id);
  var el2 = document.getElementById('val-'+id);
  if(el1) el1.style.width = v+'%';
  if(el2) el2.textContent = v;
  var c = v>=75?'linear-gradient(90deg,#10b981,#34d399)':v>=60?'linear-gradient(90deg,#f59e0b,#fbbf24)':'linear-gradient(90deg,#ef4444,#f87171)';
  if(el1) el1.style.background = c;
}

/* ═══════════════════════════════════════
   DRAG AND DROP — touch-first (Android)
   + mouse fallback for desktop testing.
   Long-press 300ms to lift a player, drop
   on any XI slot or bench tile to swap.
═══════════════════════════════════════ */

function killGhost(){
  isDragging = false;
  clearTimeout(holdTimer); holdTimer = null;
  document.querySelectorAll('.drag-ghost').forEach(function(g){
    try{ document.body.removeChild(g); }catch(e){}
  });
  dragGhost = null;
  if(dragSrc && dragSrc.el) dragSrc.el.classList.remove('dragging');
  dragSrc = null;
  sqDragStart = null;
  document.querySelectorAll('#sqPitch .drag-over, #subsRow .drag-over').forEach(function(e){
    e.classList.remove('drag-over','dragging');
  });
}

function beginDrag(type, key, player, el, x, y){
  killGhost();
  isDragging = true;
  sqDragStart = {x:x, y:y};
  dragSrc = {type:type, key:key, player:player, el:el};
  el.classList.add('dragging');
  dragGhost = document.createElement('div');
  dragGhost.className = 'drag-ghost';
  dragGhost.innerHTML = '<div class="dg-circle">'+player.ovr+'</div><div class="dg-name">'+shortName(player.n)+'</div>';
  dragGhost.style.left = x+'px';
  dragGhost.style.top  = y+'px';
  document.body.appendChild(dragGhost);
  if(navigator.vibrate) navigator.vibrate(40);
}

function scheduleDrag(type, key, player, el, x, y){
  clearTimeout(holdTimer);
  sqDragStart = {x:x, y:y};
  holdTimer = setTimeout(function(){
    beginDrag(type, key, player, el, x, y);
  }, 300);
}

function initDrag(){
  killGhost();

  document.querySelectorAll('#sqPitch .pitch-slot').forEach(function(el){
    var sk = el.getAttribute('data-slot');
    el.ontouchstart = function(e){
      var t = e.touches[0];
      var player = sqLineup[sk];
      if(!player) return;
      scheduleDrag('pitch', sk, player, el, t.clientX, t.clientY);
    };
    el.onmousedown = function(e){
      var player = sqLineup[sk];
      if(!player) return;
      scheduleDrag('pitch', sk, player, el, e.clientX, e.clientY);
    };
  });

  var subsRow = document.getElementById('subsRow');
  if(subsRow){
    subsRow.ontouchstart = function(e){
      var subEl = e.target.closest('.sub-slot');
      if(!subEl) return;
      var idx = parseInt(subEl.getAttribute('data-bench'));
      if(isNaN(idx) || !sqBench[idx]) return;
      var t = e.touches[0];
      scheduleDrag('bench', idx, sqBench[idx], subEl, t.clientX, t.clientY);
    };
    subsRow.onmousedown = function(e){
      var subEl = e.target.closest('.sub-slot');
      if(!subEl) return;
      var idx = parseInt(subEl.getAttribute('data-bench'));
      if(isNaN(idx) || !sqBench[idx]) return;
      scheduleDrag('bench', idx, sqBench[idx], subEl, e.clientX, e.clientY);
    };
  }
}

/* Move: reposition ghost + highlight drop target. Returns true if dragging. */
function sqDragMove(x, y){
  if(!isDragging){
    /* Cancel a pending long-press if the finger moved (that's a scroll, not a drag) */
    if(sqDragStart){
      var dx = x - sqDragStart.x, dy = y - sqDragStart.y;
      if((dx*dx + dy*dy) > 144){ clearTimeout(holdTimer); sqDragStart = null; }
    }
    return false;
  }
  if(dragGhost){ dragGhost.style.left = x+'px'; dragGhost.style.top = y+'px'; }
  document.querySelectorAll('#sqPitch .drag-over, #subsRow .drag-over').forEach(function(el){
    el.classList.remove('drag-over');
  });
  if(!document.elementFromPoint) return true;
  var hit = document.elementFromPoint(x, y);
  if(hit){
    var ps = hit.closest('#sqPitch .pitch-slot');
    var ss = hit.closest('#subsRow .sub-slot');
    if(ps && ps !== dragSrc.el) ps.classList.add('drag-over');
    if(ss && ss !== dragSrc.el) ss.classList.add('drag-over');
  }
  return true;
}

function sqDragDrop(x, y){
  if(!isDragging){ killGhost(); return; }
  var src = dragSrc;
  var hit = document.elementFromPoint ? document.elementFromPoint(x, y) : null;
  if(hit && src){
    var ps = hit.closest('#sqPitch .pitch-slot');
    var ss = hit.closest('#subsRow .sub-slot');
    if(ps && ps !== src.el){
      var tk = ps.getAttribute('data-slot');
      if(tk){ doSwap(src.type, src.key, 'pitch', tk); sqSuppressClick = true; }
    } else if(ss && ss !== src.el){
      var ti = parseInt(ss.getAttribute('data-bench'));
      if(!isNaN(ti)){ doSwap(src.type, src.key, 'bench', ti); sqSuppressClick = true; }
    }
  }
  killGhost();
}

document.addEventListener('touchmove', function(e){
  if(!isDragging && !sqDragStart) return;
  var t = e.touches[0];
  sqDragMove(t.clientX, t.clientY);
  if(isDragging) e.preventDefault(); /* keep the page still while dragging */
}, {passive:false});

document.addEventListener('touchend', function(e){
  if(!isDragging){ clearTimeout(holdTimer); sqDragStart = null; return; }
  var t = e.changedTouches[0];
  sqDragDrop(t.clientX, t.clientY);
}, {passive:true});

document.addEventListener('touchcancel', function(){
  clearTimeout(holdTimer);
  sqDragStart = null;
  killGhost();
}, {passive:true});

document.addEventListener('mousemove', function(e){
  if(isDragging || sqDragStart) sqDragMove(e.clientX, e.clientY);
});
document.addEventListener('mouseup', function(e){
  if(isDragging) sqDragDrop(e.clientX, e.clientY);
  else { clearTimeout(holdTimer); sqDragStart = null; }
});

/* ─── Swap logic — mutates the real game state (sqLineup / sqBench) ─── */
function doSwap(st, sk, tt, tk){
  var sp = (st==='pitch') ? sqLineup[sk] : sqBench[sk];
  var tp = (tt==='pitch') ? sqLineup[tk] : sqBench[tk];

  // Prevent selecting resting or injured players into starting lineup
  if(tt==='pitch' && sp){
    var c = (typeof fbCondition === 'function') ? fbCondition(sp) : null;
    if(c){
      if(c.injured){
        showToast('Cannot select an injured player!');
        killGhost();
        return;
      }
      if(c.resting){
        showToast('Cannot select a resting player! Resume training first.');
        killGhost();
        return;
      }
    }
  }

  if(st==='pitch'&&tt==='pitch'){ sqLineup[sk]=tp; sqLineup[tk]=sp; }
  else if(st==='pitch'&&tt==='bench'){ sqLineup[sk]=tp||null; sqBench[tk]=sp; }
  else if(st==='bench'&&tt==='pitch'){ sqBench[sk]=tp||null; sqLineup[tk]=sp; }
  else{ sqBench[sk]=tp; sqBench[tk]=sp; }

  if(navigator.vibrate) navigator.vibrate([20,10,20]);
  renderPitch(); renderBench(); initDrag();

  // Keep the Player Info panel on the moved player
  clearSqSelection();
  var destEl = null;
  if(tt==='pitch') destEl = document.getElementById('slot-'+tk);
  else destEl = document.querySelector('#subsRow .sub-slot[data-bench="'+tk+'"]');
  if(destEl) destEl.classList.add('sel-player');
  if(sp) showPlayerInfo(sp);
}
