/* ═══════════════════════════════════════
   media.js — AI Media Feed & Random Events
   OpenRouter · nvidia/nemotron-3-ultra-550b-a55b:free
   Triggers: post-match, post-signing, every 3 matches (random event)
═══════════════════════════════════════ */

var MEDIA_API_KEY = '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';
var MEDIA_MODEL   = 'nvidia/nemotron-3-ultra-550b-a55b:free';
var MEDIA_API_URL = 'https://openrouter.ai/api/v1/chat/completions';

/* ── Feed storage ── */
var mediaFeed         = [];   // [{source, text, type, day}]
var mediaMatchCounter = 0;    // how many matches played — drives random event cadence
var mediaScreenOpen   = false;

/* ── Source definitions ── */
var MEDIA_SOURCES = {
  fabrizio:  { label: 'Fabrizio Romano', color: '#10b981' },
  espn:      { label: 'ESPN FC',         color: '#ef4444' },
  bbc:       { label: 'BBC Sport',       color: '#3b82f6' },
  sky:       { label: 'Sky Sports',      color: '#60a5fa' },
  athletic:  { label: 'The Athletic',    color: '#f59e0b' },
  fourthree: { label: '433',             color: '#c8d6f0' }
};

/* ════════════════════════════════════════════
   CORE API CALL
════════════════════════════════════════════ */
function callMediaAI(prompt, source, type) {
  fetch(MEDIA_API_URL, {
    method: 'POST',
    headers: {
      'Authorization':  'Bearer ' + MEDIA_API_KEY,
      'Content-Type':   'application/json',
      'HTTP-Referer':   'https://footblend.game',
      'X-Title':        'Footblend Manager'
    },
    body: JSON.stringify({
      model:       MEDIA_MODEL,
      messages:    [{ role: 'user', content: prompt }],
      max_tokens:  160,
      temperature: 0.93
    })
  })
  .then(function(res) { return res.json(); })
  .then(function(data) {
    var text = data.choices &&
               data.choices[0] &&
               data.choices[0].message &&
               data.choices[0].message.content;
    if(text && text.trim()){
      addToFeed(source, text.trim(), type);
    }
  })
  .catch(function(err){
    console.warn('[Media] API error:', err);
  });
}

/* ── Add a post to the top of the feed ── */
function addToFeed(source, text, type) {
  mediaFeed.unshift({
    source: source,
    text:   text,
    type:   type,
    day:    (typeof matchDay !== 'undefined') ? matchDay : 1
  });
  if(mediaFeed.length > 60) mediaFeed.pop(); // keep feed lean
  refreshMediaScreen();
  if(typeof fbCycleNews==="function"){ try{ fbCycleNews(0); }catch(e){} }
}

/* ════════════════════════════════════════════
   TRIGGER: POST-MATCH
   Called from engine.js showFulltime()
════════════════════════════════════════════ */
function generateMatchPost(homeGoals, awayGoals, scorers) {
  if(typeof selClub === 'undefined' || !selClub) return;
  if(typeof matchOpp === 'undefined' || !matchOpp) return;

  var result    = homeGoals > awayGoals ? 'won' : homeGoals === awayGoals ? 'drew' : 'lost';
  var scoreTxt  = homeGoals + '-' + awayGoals;
  var scorerTxt = (scorers && scorers.length > 0)
    ? 'Goals from ' + scorers.join(', ') + '.'
    : 'A goalless game for the home side.';

  /* Main match report — rotate between ESPN / BBC / Sky */
  var rptSources = ['espn', 'bbc', 'sky'];
  var rptSrc     = rptSources[Math.floor(Math.random() * rptSources.length)];
  var rptLabel   = MEDIA_SOURCES[rptSrc].label;

  var rptPrompt =
    'You are a ' + rptLabel + ' football journalist. Write a single short match report (2-3 sentences, no headline, no hashtags) about: ' +
    selClub.name + ' ' + result + ' against ' + matchOpp.name + ' ' + scoreTxt + '. ' +
    scorerTxt + ' Be punchy and professional. Write only the report text.';

  callMediaAI(rptPrompt, rptSrc, 'match');

  /* 433 hype post — 50% chance on a win */
  if(result === 'won' && Math.random() < 0.5){
    var hypePrompt =
      'Write a very short punchy 433 Instagram-style football caption (1-2 sentences, no hashtags, no emojis) celebrating ' +
      selClub.name + ' beating ' + matchOpp.name + ' ' + scoreTxt + '. Just the caption text.';
    setTimeout(function(){ callMediaAI(hypePrompt, 'fourthree', 'hype'); }, 2000);
  }

  /* Player interview quote — always generate */
  if(scorers && scorers.length > 0){
    var hero = scorers[0];
    var interviewPrompt =
      'Write a very short post-match interview quote (1-2 sentences, first person, no hashtags) from a footballer named ' +
      hero + ' who just scored in a ' + scoreTxt + ' ' + (result === 'won' ? 'win' : result === 'drew' ? 'draw' : 'defeat') +
      '. Sound genuine and emotional. Write only the quote in speech marks.';
    setTimeout(function(){ callMediaAI(interviewPrompt, 'sky', 'interview'); }, 3500);
  }

  /* Random event — every 3 matches */
  mediaMatchCounter++;
  if(mediaMatchCounter % 3 === 0){
    setTimeout(function(){ generateRandomEvent(); }, 5000);
  }
}

/* ════════════════════════════════════════════
   TRIGGER: POST-SIGNING
   Called from transfers.js applyTransfer()
════════════════════════════════════════════ */
function generateSigningPost(player, fromClub, fee) {
  if(typeof selClub === 'undefined' || !selClub) return;

  var feeTxt = (typeof formatVal === 'function' && fee) ? formatVal(fee) : 'an undisclosed fee';
  var prompt =
    'Write a Fabrizio Romano transfer announcement in his exact signature style for: ' +
    player.n + ' joining ' + selClub.name + ' from ' + (fromClub || 'his previous club') + ' for ' + feeTxt + '. ' +
    'Must include "Here We Go!". Mention personal terms agreed and contract signed. ' +
    'Keep it under 3 sentences. Write only the announcement text, no hashtags.';

  callMediaAI(prompt, 'fabrizio', 'signing');
}

/* ════════════════════════════════════════════
   RANDOM EVENTS
   Fires every 3 matches — 7 event types
════════════════════════════════════════════ */
var RANDOM_EVENT_TYPES = [
  'contract', 'transfer_link', 'dressing_room',
  'holiday',  'manager_link',  'award', 'presser'
];

function generateRandomEvent() {
  if(typeof selClub === 'undefined' || !selClub) return;

  var clubPlayers = [];
  if(typeof getClubPlayers === 'function'){
    clubPlayers = getClubPlayers(selClub.name);
  } else if(typeof sqLineup !== 'undefined'){
    Object.keys(sqLineup).forEach(function(sk){
      if(sqLineup[sk]) clubPlayers.push(sqLineup[sk]);
    });
  }
  if(clubPlayers.length === 0) return;

  var player    = clubPlayers[Math.floor(Math.random() * clubPlayers.length)];
  var eventType = RANDOM_EVENT_TYPES[Math.floor(Math.random() * RANDOM_EVENT_TYPES.length)];
  var source    = 'athletic';
  var prompt    = '';

  if(eventType === 'contract'){
    var situation = Math.random() < 0.5 ? 'is stalling on signing a new contract' : 'has rejected the club\'s latest contract offer';
    prompt =
      'Write a short exclusive football report (2-3 sentences, no hashtags) in The Athletic style: ' +
      player.n + ' at ' + selClub.name + ' ' + situation + '. ' +
      'Include a believable anonymous source quote. Write only the article text.';

  } else if(eventType === 'transfer_link'){
    var bigClubs = ['Real Madrid', 'Manchester City', 'PSG', 'Bayern Munich', 'Barcelona', 'Arsenal', 'Chelsea'];
    var linkClub = bigClubs[Math.floor(Math.random() * bigClubs.length)];
    prompt =
      'Write a short football transfer rumor report (2-3 sentences, no hashtags) in The Athletic style: ' +
      linkClub + ' are monitoring ' + player.n + ' of ' + selClub.name + '. ' +
      'Include a realistic fee estimate and an anonymous source quote. Write only the article text.';
    source = 'athletic';

  } else if(eventType === 'dressing_room'){
    prompt =
      'Write a short exclusive tabloid-style football report (2-3 sentences, no hashtags): ' +
      'There has been a reported dressing room argument at ' + selClub.name + ' involving ' + player.n + '. ' +
      'Make it dramatic but believable. Only anonymous sources. Write only the article text.';
    source = 'sky';

  } else if(eventType === 'holiday'){
    var destinations = ['Dubai', 'Ibiza', 'Miami', 'Mykonos', 'Las Vegas'];
    var dest = destinations[Math.floor(Math.random() * destinations.length)];
    prompt =
      'Write a short tabloid football news item (1-2 sentences, no hashtags): ' +
      player.n + ' from ' + selClub.name + ' was spotted on a luxury holiday in ' + dest + ' during the season. ' +
      'Slightly scandalous tone. Write only the news text.';
    source = 'fourthree';

  } else if(eventType === 'manager_link'){
    var bigJobs = ['the national team', 'Real Madrid', 'Manchester United', 'PSG', 'Juventus'];
    var job = bigJobs[Math.floor(Math.random() * bigJobs.length)];
    prompt =
      'Write a short football news item (2-3 sentences, no hashtags) in BBC Sport style: ' +
      selClub.name + ' manager is reportedly being tracked by ' + job + '. ' +
      'Do not invent a name for the manager. Include an anonymous source. Write only the article text.';
    source = 'bbc';

  } else if(eventType === 'award'){
    var awards = ['Player of the Month', 'Young Player of the Month', 'Goal of the Month'];
    var award = awards[Math.floor(Math.random() * awards.length)];
    prompt =
      'Write a short factual football news post (1-2 sentences, no hashtags) in ESPN style: ' +
      player.n + ' of ' + selClub.name + ' has been nominated for the ' + award + ' award. ' +
      'Include a brief reason. Write only the post text.';
    source = 'espn';

  } else if(eventType === 'presser'){
    prompt =
      'Write a short report (2-3 sentences, no hashtags) of a controversial quote from a ' + selClub.name + ' press conference. ' +
      player.n + ' said something ambiguous about their future at the club. ' +
      'Do not name the manager. Write only the report text.';
    source = 'sky';
  }

  if(prompt) callMediaAI(prompt, source, 'event');
}

/* ════════════════════════════════════════════
   MEDIA SCREEN
════════════════════════════════════════════ */
function openMediaScreen() {
  mediaScreenOpen = true;
  buildMediaScreen();
  showScreen('mediaScreen');
}

function buildMediaScreen() {
  var list = document.getElementById('mediaFeedList');
  if(!list) return;

  if(mediaFeed.length === 0){
    list.innerHTML =
      '<div class="media-empty">No media coverage yet. Play matches and sign players to generate news.</div>';
    /* keep the home news card alive with a real local headline */
    if(typeof fbCycleNews==="function"){ try{ fbCycleNews(0); }catch(e){} }
    return;
  }

  list.innerHTML = '';
  mediaFeed.forEach(function(post){
    var src  = MEDIA_SOURCES[post.source] || { label: String(post.source), color: '#c8d6f0' };
    var card = document.createElement('div');
    card.className = 'media-card';
    card.innerHTML =
      '<div class="media-card-hdr">' +
        '<div class="media-dot" style="background:' + src.color + ';"></div>' +
        '<span class="media-source" style="color:' + src.color + ';">' + src.label + '</span>' +
        '<span class="media-day">MD ' + (post.day || '--') + '</span>' +
      '</div>' +
      '<div class="media-text">' + post.text + '</div>';
    list.appendChild(card);
  });
}

function refreshMediaScreen() {
  var screen = document.getElementById('mediaScreen');
  if(screen && screen.classList.contains('active')){
    buildMediaScreen();
  }
}
