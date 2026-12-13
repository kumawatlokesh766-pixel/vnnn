/* ═══════════════════════════════════════════════════════════
   database.js — FC26 source adapter and live relationship indexes
   Static CSV rows live in FC26_DATA. PLAYERS is the mutable game view;
   imported club/league IDs remain available after transfers.
   ═══════════════════════════════════════════════════════════ */

var FC26_CLUB_ALIASES = {
  'Man Utd':'Manchester United', 'Spurs':'Tottenham Hotspur',
  'Newcastle Utd':'Newcastle United', 'Brighton':'Brighton & Hove Albion',
  'West Ham':'West Ham United', 'Wolves':'Wolverhampton Wanderers',
  'Fulham':'Fulham FC', "Nott'm Forest":'Nottingham Forest', 'Ipswich':'Ipswich Town',
  'Atlético de Madrid':'Atlético Madrid', 'Real Betis':'Real Betis Balompié',
  'D. Alavés':'Deportivo Alavés', 'R. Valladolid CF':'Real Valladolid CF',
  'Lombardia FC':'Inter', 'Milano FC':'AC Milan', 'SSC Napoli':'Napoli',
  'AS Roma':'Roma', 'Latium':'Lazio', 'Bergamo Calcio':'Atalanta',
  'Hellas Verona':'Hellas Verona FC', 'Leverkusen':'Bayer 04 Leverkusen',
  'Frankfurt':'Eintracht Frankfurt', 'TSG Hoffenheim':'TSG 1899 Hoffenheim',
  "M'gladbach":'Borussia Mönchengladbach', 'Union Berlin':'1. FC Union Berlin',
  'Heidenheim':'1. FC Heidenheim 1846', 'Paris SG':'Paris Saint-Germain',
  'OM':'Olympique de Marseille', 'LOSC Lille':'Lille OSC', 'OL':'Olympique Lyonnais',
  'Strasbourg':'RC Strasbourg Alsace', 'Montpellier':'Montpellier HSC', 'Havre AC':'Le Havre AC'
};
var FC26_LEGACY_CLUB_NAMES = {};
Object.keys(FC26_CLUB_ALIASES).forEach(function(oldName){
  FC26_LEGACY_CLUB_NAMES[FC26_CLUB_ALIASES[oldName]] = oldName;
});

function fbCanonicalClubName(name){ return FC26_CLUB_ALIASES[name] || name || ''; }
function fbLegacyClubName(name){ return FC26_LEGACY_CLUB_NAMES[name] || name || ''; }
function fbFinite(value, fallback){
  var n = Number(value);
  return value !== null && value !== '' && Number.isFinite(n) ? n : fallback;
}

var PLAYERS = [];
var PLAYERS_BY_ID = new Map();
var CLUBS = Object.create(null);
var LEAGUES = Object.create(null);
var CLUB_NAME_TO_ID = Object.create(null);
var LEAGUE_NAME_TO_IDS = Object.create(null);
var LEGACY_LEAGUE_IDS = Object.create(null);
var CLUB_PLAYER_INDEX = Object.create(null);
var LEAGUE_PLAYER_INDEX = Object.create(null);

(function buildFC26Database(){
  if(typeof FC26_DATA === 'undefined') throw new Error('FC26_DATA must load before database.js');
  var schema = FC26_DATA.schema;
  var numeric = Object.create(null);
  FC26_DATA.numericFields.forEach(function(field){ numeric[field] = true; });

  /* First pass: preserve every source field, then add the legacy game aliases. */
  FC26_DATA.players.forEach(function(row, rowIndex){
    var p = {_fc26:true, _fc26Row:rowIndex, source:FC26_DATA.source};
    for(var c=0;c<schema.length;c++){
      var field = schema[c], value = row[c];
      p[field] = numeric[field] && value !== null ? Number(value) : value;
    }
    p.id = p.player_id;
    p.n = p.short_name || p.long_name || '';
    p.pos = (p.player_positions || '').split(',')[0].trim();
    p.age = fbFinite(p.age, null);
    p.nat = p.nationality_name || '';
    p.ovr = fbFinite(p.overall, 0);
    p.pac = fbFinite(p.pace, null);
    p.sho = fbFinite(p.shooting, null);
    p.pas = fbFinite(p.passing, null);
    p.dri = fbFinite(p.dribbling, null);
    p.def_ = fbFinite(p.defending, null);
    p.phy = fbFinite(p.physic, null);
    p.wf = fbFinite(p.weak_foot, null);
    p.sm = fbFinite(p.skill_moves, null);
    p.ft = p.preferred_foot || '';
    p.ht = p.height_cm !== null ? p.height_cm+'cm' : '';
    p.wt = p.weight_kg !== null ? p.weight_kg+'kg' : '';
    p.pot = fbFinite(p.potential, null);
    p.value = fbFinite(p.value_eur, null);
    p.wage = fbFinite(p.wage_eur, null);
    p.releaseClause = fbFinite(p.release_clause_eur, null);
    p.clubId = p.club_team_id;
    p.leagueId = p.league_id;
    p.tm = p.club_name || '';
    p.lg = p.league_name || '';
    p.imported_club_team_id = p.club_team_id;
    p.imported_league_id = p.league_id;
    p.imported_club_name = p.club_name;
    p.imported_league_name = p.league_name;

    PLAYERS.push(p);
    PLAYERS_BY_ID.set(String(p.player_id), p);

    if(p.club_team_id !== null){
      var clubKey = String(p.club_team_id);
      if(!CLUBS[clubKey]){
        CLUBS[clubKey] = {
          id:p.club_team_id, name:p.club_name, leagueId:p.league_id,
          rating:0, ratingSource:'derived-from-squad-overall', source:FC26_DATA.source
        };
        CLUB_NAME_TO_ID[p.club_name] = clubKey;
        CLUB_PLAYER_INDEX[clubKey] = [];
      }
      CLUB_PLAYER_INDEX[clubKey].push(p);
    }
    if(p.league_id !== null){
      var leagueKey = String(p.league_id);
      if(!LEAGUES[leagueKey]){
        LEAGUES[leagueKey] = {
          id:p.league_id, name:p.league_name, level:p.league_level,
          country:null, flag:'', clubs:[], source:FC26_DATA.source
        };
        LEAGUE_PLAYER_INDEX[leagueKey] = [];
        if(!LEAGUE_NAME_TO_IDS[p.league_name]) LEAGUE_NAME_TO_IDS[p.league_name] = [];
        LEAGUE_NAME_TO_IDS[p.league_name].push(leagueKey);
      }
      LEAGUE_PLAYER_INDEX[leagueKey].push(p);
      if(p.club_team_id !== null && !LEAGUES[leagueKey].clubs.some(function(club){ return club.id === p.club_team_id; })){
        LEAGUES[leagueKey].clubs.push(CLUBS[String(p.club_team_id)]);
      }
    }
  });

  /* Derive only the simulation rating; unavailable stadiums/budgets stay absent. */
  Object.keys(CLUBS).forEach(function(clubId){
    var club = CLUBS[clubId];
    var ratings = CLUB_PLAYER_INDEX[clubId].map(function(p){ return p.ovr; })
      .sort(function(a,b){ return b-a; }).slice(0,18);
    club.rating = ratings.length ? Math.round(ratings.reduce(function(sum,n){ return sum+n; },0)/ratings.length) : 0;
  });

  /* Merge pre-existing metadata by verified aliases, never by fuzzy matching. */
  if(typeof LEGACY_LEAGUES !== 'undefined'){
    Object.keys(LEGACY_LEAGUES).forEach(function(legacyLeagueName){
      var legacyLeague = LEGACY_LEAGUES[legacyLeagueName];
      var leagueScores = Object.create(null);
      legacyLeague.clubs.forEach(function(legacyClub){
        var canonical = fbCanonicalClubName(legacyClub.name);
        var clubId = CLUB_NAME_TO_ID[canonical];
        if(!clubId) return;
        var club = CLUBS[clubId];
        ['rating','stadium','budget','bval'].forEach(function(field){
          if(Object.prototype.hasOwnProperty.call(legacyClub,field)) club[field] = legacyClub[field];
        });
        club.ratingSource = 'legacy-data.js';
        club.legacyName = legacyClub.name;
        if(typeof CLUB_EXTRA !== 'undefined' && CLUB_EXTRA[legacyClub.name]){
          CLUB_EXTRA[canonical] = CLUB_EXTRA[legacyClub.name];
          club.extra = CLUB_EXTRA[legacyClub.name];
        }
        var key = String(club.leagueId);
        leagueScores[key] = (leagueScores[key] || 0) + 1;
      });
      var bestId = null, bestScore = -1;
      Object.keys(leagueScores).forEach(function(id){
        if(leagueScores[id] > bestScore){ bestId = id; bestScore = leagueScores[id]; }
      });
      if(bestId !== null){
        LEGACY_LEAGUE_IDS[legacyLeagueName] = bestId;
        LEAGUES[bestId].country = legacyLeague.country || null;
        LEAGUES[bestId].flag = legacyLeague.flag || '';
        LEAGUES[bestId].legacyName = legacyLeagueName;
      }
    });
  }

  Object.keys(LEAGUES).forEach(function(id){
    LEAGUES[id].clubs.sort(function(a,b){ return a.name.localeCompare(b.name); });
  });
})();

function fbGetClub(ref){
  if(ref === null || ref === undefined || ref === '') return null;
  if(typeof ref === 'object'){
    if(ref.club_team_id !== undefined && ref.club_team_id !== null) return CLUBS[String(ref.club_team_id)] || null;
    if(ref.clubId !== undefined && ref.clubId !== null) return CLUBS[String(ref.clubId)] || null;
    if(ref.id !== undefined && ref.name !== undefined && CLUBS[String(ref.id)]) return CLUBS[String(ref.id)];
    ref = ref.name || ref.tm || '';
  }
  if(CLUBS[String(ref)]) return CLUBS[String(ref)];
  var id = CLUB_NAME_TO_ID[fbCanonicalClubName(String(ref))];
  return id ? CLUBS[id] : null;
}

function fbGetLeague(ref){
  if(ref === null || ref === undefined || ref === '') return null;
  if(typeof ref === 'object'){
    if(ref.league_id !== undefined && ref.league_id !== null) return LEAGUES[String(ref.league_id)] || null;
    if(ref.leagueId !== undefined && ref.leagueId !== null) return LEAGUES[String(ref.leagueId)] || null;
    if(ref.id !== undefined && LEAGUES[String(ref.id)]) return LEAGUES[String(ref.id)];
    ref = ref.name || ref.lg || '';
  }
  var key = String(ref);
  if(LEAGUES[key]) return LEAGUES[key];
  if(LEGACY_LEAGUE_IDS[key]) return LEAGUES[LEGACY_LEAGUE_IDS[key]] || null;
  var ids = LEAGUE_NAME_TO_IDS[key] || [];
  return ids.length === 1 ? LEAGUES[ids[0]] : null;
}

function fbLeagueName(ref){ var league=fbGetLeague(ref); return league ? league.name : ''; }
function fbLeagueLabel(ref){
  var league = fbGetLeague(ref);
  if(!league) return ref === null || ref === undefined ? '' : String(ref);
  var ids = LEAGUE_NAME_TO_IDS[league.name] || [];
  return league.name + (ids.length > 1 ? ' · League ID '+league.id : '');
}
function fbLegacyLeagueId(name){ return LEGACY_LEAGUE_IDS[name] || null; }
function fbClubPlayers(ref){
  var club = fbGetClub(ref);
  if(club) return (CLUB_PLAYER_INDEX[String(club.id)] || []).slice();
  var name = typeof ref === 'object' && ref ? (ref.name || ref.tm) : ref;
  if(!name) return [];
  return PLAYERS.filter(function(p){ return p.tm === name; });
}
function fbLeaguePlayers(ref){
  var league = fbGetLeague(ref);
  return league ? (LEAGUE_PLAYER_INDEX[String(league.id)] || []).slice() : [];
}
function fbPlayer(ref){
  if(ref && typeof ref === 'object') return ref;
  if(ref === null || ref === undefined) return null;
  var key = String(ref).replace(/^fc26:/,'');
  return PLAYERS_BY_ID.get(key) || null;
}
function fbPlayerKey(player){
  if(player && typeof player === 'object'){
    if(player.player_id !== undefined && player.player_id !== null) return 'fc26:'+player.player_id;
    if(player.youthId !== undefined && player.youthId !== null) return 'youth:'+player.youthId;
    if(player.id !== undefined && player.id !== null && player._youth) return 'youth:'+player.id;
    return 'name:'+(player.n || '');
  }
  var value = String(player || '');
  return /^(fc26|youth|name):/.test(value) ? value : 'name:'+value;
}
/* Stable key for mutable per-player game state. Senior FC26 players use
   fc26:<id>; plain names only remain as a legacy fallback. Existing key
   strings (fc26:, youth:, YOUTH::, name:) pass through unchanged. */
function fbCondKey(playerOrName){
  if(playerOrName && typeof playerOrName === 'object') return fbPlayerKey(playerOrName);
  var s = String(playerOrName == null ? '' : playerOrName);
  if(/^(fc26|youth|YOUTH|name):/.test(s)) return s;
  return 'name:'+s;
}
function fbStatKey(playerOrName){ return fbCondKey(playerOrName); }

/* Condition record by stable key, with legacy name fallback and optional create. */
function fbCondition(ref, create){
  if(typeof trPlayerCondition === 'undefined' || !trPlayerCondition) return null;
  var key = fbCondKey(ref);
  var c = trPlayerCondition[key];
  if(!c && ref && typeof ref === 'object' && ref.n) c = trPlayerCondition[ref.n];
  if(!c && create){
    c = trPlayerCondition[key] = {
      fitness: 85 + Math.floor(Math.random()*15),
      morale:'Happy', moraleColor:'#34d399', moraleScore:75,
      injured:false, injuryType:null, injuryDaysLeft:0, sharpness:50
    };
  }
  return c || null;
}

function fbMovePlayer(player, clubRef){
  var p = fbPlayer(player);
  if(!p) return null;
  var oldClubId = p.clubId;
  var oldLeagueId = p.leagueId;
  var club = fbGetClub(clubRef);
  var newClubId = club ? club.id : null;
  var newLeagueId = club ? club.leagueId : null;

  function remove(index, id){
    if(id === null || id === undefined || !index[String(id)]) return;
    var list = index[String(id)], at = list.indexOf(p);
    if(at > -1) list.splice(at,1);
  }
  remove(CLUB_PLAYER_INDEX,oldClubId);
  remove(LEAGUE_PLAYER_INDEX,oldLeagueId);
  if(oldClubId !== newClubId){ p.club_jersey_number = null; }

  p.clubId = newClubId; p.leagueId = newLeagueId;
  p.club_team_id = newClubId; p.league_id = newLeagueId;
  p.club_name = club ? club.name : null; p.league_name = club ? fbLeagueName(newLeagueId) : null;
  p.tm = club ? club.name : ''; p.lg = club ? fbLeagueName(newLeagueId) : '';
  if(club){
    CLUB_PLAYER_INDEX[String(newClubId)].push(p);
    LEAGUE_PLAYER_INDEX[String(newLeagueId)].push(p);
  }
  return p;
}

/* Match-only GK conversion from real source attributes; database summaries stay null. */
function fbMatchAttributes(player){
  var p = player || {};
  function value(field, fallback){ return fbFinite(p[field], fallback); }
  var overall = value('ovr',70);
  if(p.pos === 'GK'){
    var diving=value('goalkeeping_diving',overall), handling=value('goalkeeping_handling',overall);
    var kicking=value('goalkeeping_kicking',overall), positioning=value('goalkeeping_positioning',overall);
    var reflexes=value('goalkeeping_reflexes',overall);
    return {pac:reflexes,sho:kicking,pas:kicking,dri:handling,
      def:Math.round((diving+handling+positioning+reflexes)/4),
      phy:value('strength',positioning),ovr:overall,gk:true};
  }
  return {pac:value('pac',overall),sho:value('sho',overall),pas:value('pas',overall),
    dri:value('dri',overall),def:value('def_',value('def',overall)),
    phy:value('phy',overall),ovr:overall,gk:false};
}

var FC26_DB = {
  source:FC26_DATA.source, players:PLAYERS, clubs:CLUBS, leagues:LEAGUES,
  playerCount:PLAYERS.length, clubCount:Object.keys(CLUBS).length,
  leagueCount:Object.keys(LEAGUES).length, columns:FC26_DATA.schema.slice(),
  unassignedCount:PLAYERS.filter(function(p){ return p.clubId === null; }).length,
  getPlayer:fbPlayer, getClub:fbGetClub, getLeague:fbGetLeague,
  getClubPlayers:fbClubPlayers, getLeaguePlayers:fbLeaguePlayers, movePlayer:fbMovePlayer
};
