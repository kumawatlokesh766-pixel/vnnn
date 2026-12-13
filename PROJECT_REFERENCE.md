# FOOTBLEND 0.3.0 - COMPLETE PROJECT REFERENCE

Auto-generated structural map. Use this first instead of reading whole source files. Line numbers are 1-based.

## WHAT THIS IS

Single-page mobile/landscape football manager. No build/framework/modules: classic <script> globals in index.html. Screens are div.screen elements shown by showScreen(id), wrapped by nav.js career navigation.

## FILE LOAD ORDER

1. fc26-data.js (generated from FC26_20250921.csv)
2. youthplayers.js
3. data.js
4. database.js (FC26 adapter + indexes)
5. squad.js
6. tm.js?v=218b
7. devplan.js
8. squadideal.js
9. training.js
10. table.js
11. engine.js
12. main.js?v=218b
13. transfers.js
14. negotiations.js
15. scoutsearch.js
16. inquiry.js
17. stats.js
18. media.js
19. squadhub.js?v=218b
20. academy.js
21. office.js
22. th.js?v=1
23. nav.js?v=218b

CSS: style.css, nav.css, tm.css?v=218b, th.css?v=1. FC26_20250921.csv stays as the authoritative data source; the game reads only the generated fc26-data.js.

## KEY ARCHITECTURE

- nav.js: SECTIONS -> cards -> tabs. openCard -> hideContent -> enterFocus (#fbFocusNav) -> runCard(open(tab)). backToLanding returns to carousel. fbNav = {go, openCard(section,card,tab), back, setTab, state}. showScreen is patched via SCREEN_TO_CARD.
- Embedded screens: squadScreen, transferScreen, trainingScreen, financesScreen, leagueTableScreen, mediaScreen, teamManagementScreen (EMBEDS in nav.js).
- Full-screen: playerInfoScreen z900, playerInspectScreen z620, negotiationScreen z720, preMatchScreen z640, lineup/halftime/fulltime.
- Transfer state: tmSentOffers (buying), tmReceivedOffers (selling), tmLoansIn/tmLoansOut, tmContractTalks, tmShortlist, tmListedPlayers. applyTransfer moves the player with fbMovePlayer (updates club/league + indexes), adds to sqBench and deducts budget. onPlayerLeftClub resolves the exact player by key and cleans all lists. Shortlist/discovered/offer duplicate checks use tmSamePlayer (stable key).
- Enquiry responses: processTransferInquiries() in inquiry.js, called after matchDay++ in engine.js; dueDay=matchDay+1.
- Squad: sqLineup keyed by FORMATIONS slot (GK, LB, CB1...), sqBench array, currentFormation. fillLineup(players). Same data powers Team Management and the match pitch.
- Players: 18,405 FC26 players in PLAYERS (built by database.js from FC26_DATA). Stable identity is fbPlayerKey(p) = 'fc26:<player_id>'. Names are NOT unique. Legacy aliases (n, pos, ovr, pac/sho/pas/dri/def_/phy, tm, lg) remain for existing UI.
- Leagues/clubs: LEAGUES is keyed by string league ID (51 leagues), CLUBS by string club ID (662 clubs). Use fbGetLeague/fbGetClub/fbLeagueLabel; never key LEAGUES by display name. Country metadata exists for 5 leagues only; other leagues show 'Unspecified'.
- Missing data policy: missing stadium/budget/country/finances stay absent and show '--'; nothing is invented. GK summary attributes are null in the database; fbMatchAttributes() provides finite match-only values.
- Imported source relationships (imported_club_team_id, imported_league_id, imported_*_name) are preserved separately from mutable current club/league state. fbMovePlayer() updates current fields and both indexes.
- Dynamic player state (trPlayerCondition, trPlayerStats, playerPotentials, leaguePlayerStats) is keyed by fbPlayerKey so duplicate names stay separate.
- Simulation limits: schedules and UCL behavior are generic game simulations, not official competition rules. Save/load persistence is not implemented in the base game.
- Crests/kits: fbClubCrest(name), fbKitSVG(name), FB_KITS (main.js). Use these, no images.
- Values: calcMarketValue, calcReleaseClause, calcSellWillingness, formatVal, parseBudget.
- Nav sizing: #fbFocusNav depends on #homeScreen.fb-focused and topnav flex; verify at 800x400 (can compute 0x0, removing back affordance).

## SCREENS (index.html)

- #startScreen
- #loadingScreen
- #modeSelectScreen
- #managerProfileScreen
- #managerDetailScreen
- #clubScreen
- #homeScreen
- #squadScreen
- #trainingScreen
- #legacyTrainingScreen
- #preMatchScreen
- #lineupScreen
- #halftimeScreen
- #fulltimeScreen
- #leagueTableScreen
- #transferScreen
- #financesScreen
- #teamManagementScreen
- #scoutSearchScreen
- #mediaScreen

## FILE STRUCTURE

### data.js - Static data: LEAGUES (clubs), FORMATIONS, extras.

268 lines.

Sections: All leagues, clubs, formations | Extra club metadata — merged into club objects at runtime

Globals: LEAGUES, FORMATIONS, CLUB_EXTRA

### squad.js - Squad state: sqLineup/sqBench, positions, player lists, fillLineup, helpers.

601 lines.

Sections: Team Management Screen | Development Plan state — player name → 'balanced' | 'intense' | 'recovery' | Drag state — holdTimer & killGhost are also used by main.js showScreen() | Small helpers ─── | Ensure a real condition record exists for a player. | Build squad screen ─── | Get players for a club ─── | Fill lineup from players array ─── | Change formation ─── | Pitch visuals: trapezium SVG + reusable player tile ─── | Row side insets so players follow the trapezium: | Reusable player tile: avatar placeholder + OVR badge + name + position. | Render pitch (starting XI) ─── | Render bench (Substitutes + Reserves) ─── | Split bench: first 7 = Substitutes, rest = Reserves | Selection ─── | Show player info in right panel (real data from PLAYERS + condition) ─── | DRAG AND DROP — touch-first (Android) | Move: reposition ghost + highlight drop target. Returns true if dragging. | Cancel a pending long-press if the finger moved (that's a scroll, not a drag) | Swap logic — mutates the real game state (sqLineup

Globals: currentFormation, SLOT_POS, sqLineup, devTrainingPlans, isDragging, dragSrc, dragGhost, holdTimer, sqSuppressClick, sqDragStart

Functions (31):

- L25 shortName(n)
- L27 initials(n)
- L34 avatarHue(n)
- L40 avatarStyle(n)
- L45 starString(v)
- L51 energyColor(f)
- L55 ensureCondition(p)
- L69 sqLineupPlayers()
- L76 buildSquadScreen()
- L112 getClubPlayers(clubName)
- L130 fillLineup(clubPlayers)
- L149 changeFormation(fmn)
- L164 pitchSVG()
- L178 pitchRowInset(idx, total)
- L184 pitchTileHTML(pl, posText, compact)
- L201 sqStatusText(pl)
- L209 renderPitch()
- L241 makeSubTile(player, idx)
- L253 renderBench()
- L291 clearSqSelection()
- L297 selectSlot(sk)
- L306 selectSub(player, el)
- L314 showPlayerInfo(p)
- L400 setBar(id, val)
- L417 killGhost()
- L432 beginDrag(type, key, player, el, x, y)
- L447 scheduleDrag(type, key, player, el, x, y)
- L455 initDrag()
- L494 sqDragMove(x, y)
- L518 sqDragDrop(x, y)
- L564 doSwap(st, sk, tt, tk)

### tm.js - Team Management workspace: Squad/Tactics/Assignments.

370 lines.

Sections: Team Management inner views | Switch between the three Team Management views ─── | TACTICS | Up,defensive,lineup}] | Tactics; tmTactics.length = "new tactic" slide | Role + focus per slot, like the tactic cards in the reference | Landscape pitch used by Tactics and Assignments | Placeholder until the tactic editor is built | ASSIGNMENTS

Globals: tmView, TAC_FORMATION_LABEL, tmTactics, tmTacticIndex, TM_ASSIGNMENTS, tmAssign, tmAssignSel

Functions (24):

- L12 tmById(id)
- L15 switchTmView(view)
- L43 tacCode()
- L50 tacClubTag()
- L57 tacDefaultTactic()
- L71 tacRole(slotKey)
- L88 tacGroup(slotKey)
- L97 tacPitchSVG()
- L109 tacRowInset(idx)
- L111 tacPitchHTML(tactic)
- L134 tacSlideHTML(tactic)
- L153 tacCreateSlideHTML()
- L168 renderTactics()
- L180 tacGo(index, instant)
- L193 tacCycle(dir)
- L201 tacCreate()
- L223 tacEdit()
- L247 tmAllPlayers()
- L254 tmFindPlayer(name)
- L260 tmInitAssignments()
- L282 asgAvatar(p, cls)
- L287 renderAssignments()
- L315 renderAssignPlayer()
- L337 renderAssignPitch()

### devplan.js - Development Plans: growth list, plan chooser, position changes.

471 lines.

Sections: Squad → Development Plans (Growth | Development plans ───────────────────────────────────────── | Available positions depend on the player's current position. | Helpers ─────────────────────────────────────────────────── | Screen renderer ─────────────────────────────────────────── | Individual plan selection ───────────────────────────────── | Actions ─────────────────────────────────────────────────── | A plan must remain valid for the new position. | Legacy entry points used elsewhere in the game.

Globals: devSelectedPlayer, devPlanView, devPlayerPool, DEV_PLANS, DEV_PLAN_META, DEV_POS_PLANS, DEV_POS_OPTIONS, DEV_POS_ORDER

Functions (28):

- L88 devHash(s)
- L93 devPlansFor(pos)
- L97 devPlanKey(p)
- L109 devPlanOf(p)
- L113 devSquadPlayers()
- L128 devPlayerByName(name)
- L132 devPlayerIndex(p)
- L136 devAttr(p, k)
- L140 devForm(p)
- L145 devMatchXp(p)
- L149 devBonus(p)
- L153 devEtaWeeks(p)
- L158 devProgress(p)
- L161 devAttrMarkup(p, key, label)
- L172 renderDevelopmentPlan(view)
- L198 renderDpGrowthList()
- L228 renderDpGrowthInfo()
- L267 renderDpPositionList()
- L296 renderDpPositionInfo()
- L326 devPositionName(pos)
- L337 renderDpPlanSelect()
- L413 devOpenPlayerByName(name)
- L421 devAssignPlan(key)
- L429 devChoosePosition(pos)
- L445 devPlanBack()
- L450 devPlanTab(tab)
- L457 switchDevPlan()
- L458 applyDevPlanToXI()

### squadideal.js - Ideal Quality / Coach Management: departments, stars, boosts.

154 lines.

Sections: Squad → Ideal Quality | Only Coach Management exists today; keep the focus strip honest.

Globals: iqDept, IQ_DEPTS

Functions (9):

- L27 iqDeptOfPlayer(p)
- L34 iqPlayers()
- L41 iqStars(n, cls)
- L47 iqDeptStats(dept, players)
- L60 renderSquadIdeal()
- L100 renderIqBoost(players)
- L136 iqSelectDept(key)
- L142 iqOpenPlayer(name)
- L148 squadIdealTab(tab)

### training.js - Training screen base helpers.

355 lines.

Sections: Training Screen (rebuilt) | Squad list — populated when screen opens | Tab switching ── | Build screen ── | Clear results | Show first player if squad exists | Cycle player with arrows ── | Initialise stats | Update carousel display (legacy hidden markup — guard each element) | Show stats, hide empty | Refresh stats display ── | Stat bars | Fitness | Morale | Injury badge | Also update OVR in carousel header | Stat bar helper ── | Result flash ── | TP display helper ── | Run Drill ── | Run Recovery ── | Run Focus ── | Legacy stubs so nothing in main.js

Globals: trPoints, trSelectedPlayer, trPlayerStats, trPlayerXP, trPlayerCondition, currentTrTab, trSquadList, trSquadIndex, DRILL_MAP

Functions (15):

- L29 switchTrTab(tab)
- L43 buildTrainingScreen()
- L67 trCyclePlayer(dir)
- L73 _loadCarouselPlayer(idx)
- L107 _showCarouselEmpty()
- L117 refreshCarouselStats()
- L161 setTrainBar(id, val)
- L173 showTrResult(id, msg, color)
- L183 _refreshTp()
- L188 runDrill(drillKey)
- L268 runRecovery(type)
- L318 runFocus(type)
- L352 selectTrainingPlayer(p)
- L353 refreshTrainingStats()
- L354 updateAllTrBanners()

### table.js - League table and player stat lists.

506 lines.

Sections: League Table | Init table with all clubs at 0 ─── | AI FIXTURE SIMULATION — realistic | AI FIXTURE SIMULATION | Club .rating is used as a stand-in for attack | Update table after YOUR match ─── | Build and render league table ───

Globals: leagueTable, leagueTableInitDone, leaguePlayerStats, currentLtTab

Functions (9):

- L11 initLeagueTable()
- L23 getClubPlayers_table(clubName)
- L33 pickAIScorerOrAssister(players, type)
- L70 simulateAIMatchday()
- L115 simulateAIFixture(home, away, fixture)
- L230 updateTableAfterMatch(hg, ag)
- L335 buildLeagueTable()
- L421 switchLtTab(tab)
- L443 buildLeagueStats()

### engine.js - Match engine: fixtures, pre-match/lineup/half/fulltime, simulation, ratings.

1420 lines.

Sections: Match Engine | Get player objects for a club from PLAYERS data ─── | Get just names for a club (fallback use) ─── | WEIGHTED PLAYER PICKER | Get fitness value for a player (0-100) | Get morale multiplier for a player (0.85 to 1.08) | Unit-Specific Positional Weights for Squad Depth | Get current stats for a player — uses training upgrades if available | MATCH OUTCOME CALCULATOR | ATTACK | MENTALITY MULTIPLIERS | EXPECTED GOALS (xG) — logistic-style curve | POISSON GOAL SAMPLER | Open match flow ─── | Match engine pre-match pitch: real starting XI from Team Management ─── | Match engine bottom bar: selection states only. Play Match keeps the existing flo | Esc returns from the match engine to the dashboard. | Lineup screen ─── | Render lineup screen subs — vertical scroll with Subs + Reserves ─── | Re-render lineup pitch ─── | Drag and drop for LINEUP SCREEN ─── | First half ─── | Second half ─── | Fulltime ─── | PLAYER RATINGS + MOTM ═══

Globals: matchDay, matchOpp, matchEvents, firstHalfEvents, secondHalfEvents, htHomeGoals, ftHomeGoals, matchRunning, matchInterval, startingLineupNames, luIsDragging, luDragSrc, luDragGhost, luHoldTimer

Functions (36):

- L18 getClubPlayers_engine(clubName)
- L29 getClubNames(club)
- L43 getPlayerFitness(playerName)
- L51 getMoraleMultiplier(playerName)
- L61 getPositionAttackWeight(pos)
- L67 getPositionDefenseWeight(pos)
- L75 getPlayerStats(player)
- L95 pickWeightedPlayer(players, statKey)
- L170 calcTeamStrength(players, baseRating)
- L196 calcAttackRating(players, mentalityMult)
- L220 posGroup(pos)
- L227 calcTeamChemistry(lineup)
- L274 calcDefenseRating(players, mentalityMult)
- L314 getMentalityMultipliers(mentality)
- L327 calcExpectedGoals(attackRating, oppDefenseRating)
- L341 samplePoissonGoals(xg)
- L355 openMatch()
- L424 renderMatchPitch()
- L452 meMatchAction(btn, action)
- L468 openLineupScreen()
- L510 renderLuSubs()
- L570 renderLuPitch()
- L599 killLuGhost()
- L612 initLuDrag()
- L694 luBeginDrag(type, key, player, el, x, y)
- L708 luDoSwap(st, sk, tt, tk)
- L736 simulateFirstHalf()
- L764 openLineupScreenHT()
- L772 simulateSecondHalf()
- L782 showFulltime()
- L926 calcPlayerRatings(result)
- L1016 showRatingsAndMOTM(ratings)
- L1024 buildEvents(home, away)
- L1266 exitMatch()
- L1273 switchFtTab(tab)
- L1278 applyFatigueAndRecovery(r)

window exports: renderMatchPitch, meMatchAction

### main.js - Bootstrap, showScreen, start/league/club selection, player info, growth, crests/kits, dashboard.

1972 lines.

Sections: Core App, Navigation, Home | Budget helper: data.js stores "250M" strings, not numbers ─── | Global state ─── | Screen transitions ─── | Click sound ─── | Toast notification ─── | Loading bar ─── | Start screen ─── | CLUB SELECT — country → league → club | Some competitions have a sponsorship name in-game; data keys stay stable. | Career setup entry point — opens with Spain → La Liga → Real Madrid. | Rebuild the club list for selLeague; preferred club wins when present. | Country changes → leagues of that country → first club of the first league. | League changes → clubs of that league. | Legacy entry point kept for older callers. | Club kits (0.2.17, blended into main.js) ─── | Club crest generated from the same stable kit palette — keeps branding per club. | Country + league components stay in sync with the club shown. | Legacy stubs | HOME SCREEN | Home nav: switch content area without leaving home screen ── | Hide all content panes | Remove active from all nav items | Show selected pane | PLAYER GROWTH & POTENTIAL SYSTEM

Globals: selLeague, selClub, lcardEls, managerProfile, toastTimer, loadMsgs, CS_LEAGUE_DISPLAY, CS_DEFAULT, csClubList, csClubIndex, csCountries, csCountryIndex, csLeagueList, csLeagueIndex, FB_KITS, playerPotentials, piCurrentPlayer, ssCurrentTab, ssPreviewFormation, FORMATION_LABELS, ssRoles, fbNewsIdx, uniqueNationalities, natDropdownInitialized, seasonSchedule, tmgtCurrentTab, tmgtCurrentSub, tmgtSelectedPlayer, FORM_LABELS, FORM_CLASSES

Functions (83):

- L7 parseBudgetStr(val)
- L16 formatBudgetDisplay(val)
- L41 showScreen(id)
- L59 playClick()
- L68 showToast(msg)
- L88 runLoader(cb)
- L123 csLeagueLabel(name)
- L125 csCountriesList()
- L134 csLeaguesForCountry(country)
- L140 csCurrentCountry()
- L143 openClubSelection()
- L156 loadClubList(preferredClub)
- L170 csCycleCountry(dir)
- L181 csCycleLeague(dir)
- L189 csCycleClub(dir)
- L198 buildClubs(lname)
- L209 backFromClubSelect()
- L217 fbHex(n)
- L218 fbKitSVG(name)
- L227 fbRenderClubKit()
- L231 fbClubCrest(name)
- L247 fbHsl(h,s,l)
- L256 _renderClubCard(idx)
- L301 _setText(id, val)
- L304 _setAttr(id, val)
- L312 pickClub(club, lname, tabEl)
- L314 confirmClub()
- L324 loadHome()
- L368 updateNextMatchDisplay()
- L388 homeNavTap(section)
- L405 homeTap(id)
- L429 getPlayerPotential(player)
- L465 applyPlayerGrowthAfterMatch(matchRatings)
- L577 openPlayerInfo(player)
- L755 piShowStats()
- L760 piHideStats()
- L764 closePlayerInfo()
- L771 buildRecoveryCurveSVG(phy, curFit)
- L843 togglePlayerRest()
- L916 openSquadSettings()
- L922 closeSquadSettings()
- L926 switchSsTab(tab)
- L951 buildFormationList()
- L986 buildPreviewPitch(fmnKey)
- L1041 ssDefaultRolePlayer(kind)
- L1054 ssRolePlayer(kind)
- L1059 buildSsRoles()
- L1072 ssSetRole(kind,name)
- L1080 fbHomeNewsItems()
- L1090 fbCycleNews(i)
- L1096 fbLikeNews()
- L1097 fbCycleComments()
- L1100 applySelectedFormation()
- L1118 showPlayerCareerComingSoon()
- L1121 fbRenewContract(p, years)
- L1129 fbRenewSelected()
- L1132 fbRenewTmgt()
- L1140 initNationalityDropdown()
- L1269 selectManagerMode()
- L1275 confirmManagerProfile()
- L1337 getMePosition()
- L1353 updateManagerJobSecurity()
- L1366 generateManagerRumors()
- L1410 updateManagerStats(goalsFor, goalsAgainst)
- L1442 openManagerDetailScreen()
- L1513 getDaysInMonth(month)
- L1521 getShortClubName(name)
- L1541 getShortCompName(comp)
- L1552 getMaxRounds()
- L1559 generateSeasonSchedule()
- L1725 findClubByNameGlobally(name)
- L1734 simulatePendingUclMatches(currentRound)
- L1815 getPlayerForm()
- L1820 openTeamManagementScreen()
- L1830 switchTmgtTab(tab)
- L1840 switchTmgtSub(sub)
- L1851 buildTmgtOverview()
- L1876 showTmgtPlayerInfo(player, form)
- L1903 _tmgtSet(id, val)
- L1906 _tmgtBar(stat, val)
- L1915 buildTmgtStats()
- L1928 buildTmgtStatRows(listId, players, type)
- L1957 getMySquadPlayers()

window exports: fbRenderClubKit, fbKitSVG, fbClubCrest, ssRoles, ssSetRole, buildSsRoles, fbCycleNews, fbLikeNews, fbCycleComments

### transfers.js - Transfer market: hub, shortlist, scouting, sent/received, bids, applyTransfer, AI, values.

1319 lines.

Sections: Transfer Market + Negotiations | SCOUTING SYSTEM STATE | BUDGET HELPER — fixes NaN from "250M" strings | SCREEN OPEN | TAB SWITCHER | TRANSFER HUB | SHORTLIST | SCOUTING (0.2.17 fix) | SENT OFFERS | RECEIVED OFFERS — now shows club name + amount | Show the bidding club name clearly | TRANSFER LISTED | MAKE PLAYER ROW | PLAYER INFO CARD (right panel) | BID POPUP (SENT OFFERS) | SENT NEGOTIATION SCREEN (unchanged) | RECEIVED NEGOTIATION SCREEN | SEND COUNTER OFFER (SENT negotiations) | RECEIVED COUNTER — you set your price, | APPLY TRANSFER TO SQUAD | Log to Finances screen | AI Media: generate Fabrizio Romano signing post -- | SQUAD SCREEN ACTIONS | CLUB TIER SYSTEM | AI OFFERS FOR YOUR PLAYERS

Globals: tmCurrentTab, tmShortlist, tmListedPlayers, tmSentOffers, tmReceivedOffers, tmSelectedPlayer, currentSqrPlayer, bidSwapSelected, negSwapSelected, negCurrentOffer, negMode, transferNews, tmScouts, tmDiscovered

Functions (48):

- L36 parseBudget(val)
- L49 openTransferScreen()
- L58 switchTmTab(tab)
- L88 buildHubList()
- L99 getHubPlayers()
- L122 buildScoutList()
- L134 buildShortlistPane()
- L139 renderShortlistList(players)
- L149 tmSearchPlayers(query)
- L166 buildSentPane()
- L195 buildReceivedPane()
- L222 buildListedPane()
- L235 makeTmRow(player,context)
- L255 showTmInfo(player,context,extraIdx)
- L354 clearTmInfo(id)
- L363 openBidPopup()
- L395 closeBidPopup()
- L400 resendBid(idx)
- L408 confirmBid()
- L468 openNegotiation(idx, mode)
- L530 openReceivedNegotiation(idx)
- L583 closeNegotiation()
- L600 renderNegHistory()
- L627 sendCounterOffer()
- L684 handleReceivedCounter()
- L741 acceptNegotiation()
- L767 walkAwayNegotiation()
- L778 _updateNegButtons()
- L794 onPlayerLeftClub(playerName, newClubName)
- L846 applyTransfer(offer)
- L922 acceptReceivedOffer(idx)
- L970 rejectOffer(idx)
- L980 cancelSentOffer(idx)
- L993 addToShortlist()
- L1000 addPlayerToShortlist()
- L1007 toggleTransferList()
- L1021 removeFromList()
- L1035 getClubTier(club)
- L1045 tierTargetRange(tier)
- L1060 simulateAITransferInterest()
- L1164 scoreTransferCandidate(player, club, weakestGrp, clubBudget, mv)
- L1186 simulateAISignings()
- L1268 posGroup(pos)
- L1275 getClubPlayers_forAI(clubName)
- L1286 calcMarketValue(player)
- L1298 calcReleaseClause(player,mv)
- L1302 calcSellWillingness(player)
- L1312 formatVal(val)

### negotiations.js - Active Negotiations: buying/selling/loans/contracts tabs and loan actions.

483 lines.

Sections: Active Negotiations workspace | Deterministic player-interest read-out, shown where applicable. | Entry adapters: one shape drives both the list and the detail panel ── | Contract talks use the real squad contract data derived by squadhub. | Nobody expiring yet: track the three most important deals instead. | Keep the shared focus nav in sync when tabs are tapped inside the pane. | INCOMING | Agreed | CONTRACT TALKS

Globals: tmLoansIn, tmLoansOut, tmContractTalks, ngTab, ngSelectedIdx, NG_TABS

Functions (21):

- L22 ngEsc(v)
- L27 ngStatusColor(status)
- L35 ngClubRating(name)
- L42 ngInterest(player)
- L50 ngAvatar(player)
- L55 ngMiniCrest(clubName)
- L61 ngEntryList(tab)
- L94 ngSeedContractTalks()
- L120 openActiveNegotiations(tab)
- L137 ngOpenTab(tab)
- L149 ngEnsureShell()
- L180 ngRefresh()
- L187 ngRender()
- L227 ngSelect(i)
- L236 ngRenderDetail(entries)
- L349 ngRow(label, value)
- L352 ngBtn(label, kind, onclick)
- L359 requestPlayerLoan(player)
- L375 offerPlayerForLoan(player)
- L401 ngLoanAct(tab, idx, action)
- L458 ngContractAct(idx, action)

window exports: openActiveNegotiations, ngOpenTab, ngRefresh, ngSelect, requestPlayerLoan, offerPlayerForLoan, ngLoanAct, ngContractAct

### scoutsearch.js - Scouting search filters/results; opens player inspection.

371 lines.

Sections: Scouting Search (filters + separate results) | Selecting a search result opens the dedicated player inspection screen.

Globals: ssFilters, ssResults, ssSelectedIdx, ssActiveTab, ssInited, SS_POSITIONS, SS_ROLES

Functions (31):

- L27 ssEsc(v)
- L32 ssNorm(s)
- L33 ssVal(id)
- L34 ssNum(v)
- L36 ssCountries()
- L41 ssLeaguesFor(country)
- L46 ssTeamsFor(league)
- L51 ssPlayerLeague(player)
- L58 ssPlayerCountry(player)
- L62 ssAvailability(player)
- L77 ssNatList()
- L85 ssPanel(title, sub, body)
- L88 ssSelect(id, options, selected, onchange)
- L97 scoutSearchRenderFilters()
- L151 scoutSearchChanged()
- L167 scoutSearchCountryChanged()
- L173 scoutSearchLeagueChanged()
- L179 scoutSearchReset()
- L189 scoutSearchRun()
- L233 scoutSearchTab(tab)
- L248 scoutSearchOpen(tab)
- L254 ssAvatar(p)
- L259 ssCrest(club)
- L263 scoutSearchRenderResults()
- L290 scoutSearchSelect(i)
- L300 scoutSearchInspect(i)
- L309 scoutSearchRenderDetail()
- L344 scoutSearchViewProfile()
- L348 scoutSearchBid()
- L354 scoutSearchLoan()
- L358 scoutSearchShortlist()

window exports: scoutSearchTab, scoutSearchOpen, scoutSearchSelect, scoutSearchInspect, scoutSearchViewProfile, scoutSearchBid, scoutSearchLoan, scoutSearchShortlist

### inquiry.js - Player Inspection, enquiries, negotiation screen, matchday club responses.

658 lines.

Sections: Player Inspection, Enquiries & Negotiation UI | PLAYER INSPECTION SCREEN | CLUB RESPONSES (time progression = matchday tick) | NEGOTIATION SCREEN — shared by buying | Backwards-compatible overrides used by existing transfer code | Buying — keyword matching keeps every enquiry | Restores the inspection screen after backing out of a negotiation | Esc closes inspection

Globals: inqInspectPlayer, inqInspectReturn, inqNeg, tmDeclaredInterest, inqNegReturnInspect

Functions (51):

- L15 inqEsc(v)
- L20 inqInitials(name)
- L23 inqHue(name)
- L26 inqClubOf(player)
- L27 inqMv(player)
- L28 inqClause(player)
- L29 inqAsking(player)
- L34 inqCrest(name, cls)
- L38 inqBudget()
- L39 inqBuyOfferFor(name)
- L43 inqLoanFor(name)
- L47 inqStatusColor(status)
- L55 inqShowScreen()
- L59 inqSetNegStatus(text, color)
- L69 openPlayerInspect(player, ret)
- L81 closePlayerInspect()
- L95 insViewProfile()
- L100 insAddShortlist(view)
- L115 insDeclareInterest()
- L124 insEnquireBuy()
- L141 insEnquireLoan()
- L158 insActionRow(label, sub, fn, variant, disabled)
- L165 renderPlayerInspect()
- L223 insOpenBuy()
- L229 insOpenLoan()
- L238 processTransferInquiries()
- L287 inqStatusTitle(status)
- L299 inqOfferAmount()
- L305 inqSellingClub()
- L312 inqPlayerOf()
- L314 inqOpenNegotiation(kind, idx)
- L333 openNegotiation(idx, mode)
- L337 openReceivedNegotiation(idx)
- L339 inqOpenLoan(tab, idx)
- L352 inqActBtn(label, fn, variant, sub)
- L358 inqNegActions()
- L418 renderNegotiation()
- L491 inqToggleEditor()
- L497 inqSubmitOffer()
- L517 inqAcceptDemands()
- L536 inqNegotiatePlayer()
- L546 inqAcceptContract()
- L563 inqDelegate()
- L574 inqCancelBuy()
- L581 inqResendEnquiry()
- L592 inqAcceptSale()
- L598 inqRejectSale()
- L605 inqLoanNegotiate()
- L615 inqLoanAccept()
- L631 inqLoanCancel()
- L640 inqAfterCloseNegotiation()

window exports: openPlayerInspect, closePlayerInspect, insViewProfile, insAddShortlist, insDeclareInterest, insEnquireBuy, insEnquireLoan, renderPlayerInspect, insOpenBuy, insOpenLoan, processTransferInquiries, inqOpenNegotiation, inqOpenLoan, renderNegotiation, inqToggleEditor, inqSubmitOffer, inqAcceptDemands, inqNegotiatePlayer, inqAcceptContract, inqDelegate, inqCancelBuy, inqResendEnquiry, inqAcceptSale, inqRejectSale, inqLoanNegotiate, inqLoanAccept, inqLoanCancel, inqAfterCloseNegotiation

### stats.js - Statistics helpers.

326 lines.

Sections: Season Player Statistics System | Defender | Ensure a leaguePlayerStats entry exists, with the extra fields this file adds ─── | INIT — seed an entry for every player in the active | Top 11 players for a club, sorted by OVR ─── | Generate a per-match rating from this match's contribution ─── | RECORD — AI FIXTURE EXTRAS | Light probabilistic cards — AI-vs-AI games have no real event | RECORD — CARD EVENT (user matches only) | RECORD — USER MATCH EXTRAS | Appearances credited to the starting XI that was actually selected | GETTERS | UI — LEAGUE STATS TAB | UI — PLAYER SEASON STATS (squad player card)

Globals: _defPos

Functions (14):

- L28 _ensureStat(fullName, club, pos)
- L49 initPlayerSeasonStats()
- L62 _top11(clubName)
- L73 _genRating(goals, assists, conceded, isGK, isCleanSheet)
- L86 _avgRating(s)
- L100 recordAIMatchExtras(homeName, awayName, hg, ag, homeGoalMap, homeAssistMap, awayGoalMap, a)
- L134 recordCardEvent(fullName, club, pos, type)
- L148 recordUserMatchExtras(hg, ag, userGoalMap, userAssistMap, oppGoalMap)
- L190 _statsArray()
- L202 getTopScorers(limit)
- L208 getTopAssisters(limit)
- L214 getPlayerSeasonStat(fullName)
- L232 buildLeagueStats()
- L304 renderPlayerSeasonStats(fullName, containerId)

### media.js - Media/news posts.

272 lines.

Sections: AI Media Feed & Random Events | Feed storage ── | Source definitions ── | CORE API CALL | Add a post to the top of the feed ── | TRIGGER: POST-MATCH | Main match report — rotate between ESPN | Player interview quote — always generate | Random event — every 3 matches | TRIGGER: POST-SIGNING | RANDOM EVENTS | MEDIA SCREEN

Globals: MEDIA_API_KEY, MEDIA_MODEL, MEDIA_API_URL, mediaFeed, mediaMatchCounter, mediaScreenOpen, MEDIA_SOURCES, RANDOM_EVENT_TYPES

Functions (8):

- L29 callMediaAI(prompt, source, type)
- L61 addToFeed(source, text, type)
- L77 generateMatchPost(homeGoals, awayGoals, scorers)
- L128 generateSigningPost(player, fromClub, fee)
- L150 generateRandomEvent()
- L232 openMediaScreen()
- L238 buildMediaScreen()
- L266 refreshMediaScreen()

### squadhub.js - Squad Hub: status/stats/attributes/financial, contracts/wages.

448 lines.

Sections: Squad Hub (ref: status | Column sets, exactly as in the reference screenshots ── | Stable per-player contract | Stable squad number ── | Squad role, like the reference's Crucial | Reference money style: 12.0M | BUILD ══════════════ | RIGHT PANEL ══════════════ | STATUS ── | STATS ── | ATTRIBUTES ── | FINANCIAL ── | TABS ══════════════ | OPEN

Globals: shPlayers, shSelected, shTab, shSortKey, shSortDir, shContractSeed, SH_NAV_TABS, SHB_COLS

Functions (29):

- L67 shContract(p)
- L84 shbNumber(p)
- L92 shSquadRole(p)
- L105 shNegStatus(p)
- L112 shFormatWage(w)
- L118 shMoney(v)
- L124 shContractLabel(c)
- L129 shPotential(p)
- L133 shSeasonStat(p)
- L141 shFormVal(p)
- L146 shFlag(nat)
- L152 buildSquadHub()
- L168 shbSortVal(p, k)
- L183 shSortPlayers()
- L194 shSortBy(key)
- L202 renderShHead()
- L219 shbCellHTML(p, k)
- L244 renderShTable()
- L265 selectShPlayer(p, rowEl)
- L274 renderShInfo()
- L305 shbDetailHTML(p, s)
- L313 shbStatusHTML(p, s)
- L341 shbStatsHTML(p, s)
- L365 shbAttributesHTML(p)
- L389 shbFinancialHTML(p)
- L407 cell(lbl, val, cls)
- L413 switchShTab(key)
- L427 openSquadHub()
- L444 closeSquadHub()

### academy.js - Youth academy: hub, squad, dev plans, scouts, tournament.

511 lines.

Sections: Academy UI (Youth Squad · Development · Staff) | Youth Squad selection | Development Plans selection | Hire-table selection | Hired-staff selection | Reference sub-attributes per category (devplans.jpg) | Deterministic per-(player,sub-attr) offset — believable stable numbers | ENTRY POINTS (used by index.html + nav) ═══════════════ | Temporary top-nav sub-tabs — same scrollable chip mechanism as Squad Hub ── | Squad Hub) — | Re-render whichever academy view is live (used after scouting | HUB (ref: academy.jpg) ═══════════════ | Youth Tournament card — | Youth Squad card: top 3 by potential — | Youth Scouts card — | Youth Development info card (real academy state) — | YOUTH SQUAD ═══════════════ | DEVELOPMENT PLANS (ref: Academy_Devlopmentplans.jpg) ═══════════════ | YOUTH STAFF (ref: academy_youthscout.jpg) ═══════════════

Globals: ythSelected, ythDevSel, ythScoutSel, ythStaffSel, ythView, YOUTH_POS_ORDER, YOUTH_ATTR_TREE, YOUTH_FLAGS, ACADEMY_NAV_TABS

Functions (35):

- L35 youthFlag(nat)
- L37 youthStarStr(v)
- L42 youthAttrColor(v)
- L45 _ythHash(s)
- L46 youthSubAttr(p, catKey, label)
- L51 youthSkillStars(p, label)
- L54 youthPotentialLow(p)
- L58 _ythSorted(list)
- L68 buildAcademyScreen()
- L81 acClearNavTabs()
- L84 acBuildNavTabs(activeKey)
- L97 _academyShowView(v)
- L114 showAcademyHub()
- L116 openAcademyYouthSquad()
- L121 openAcademyDevPlans()
- L126 openAcademyStaff()
- L133 refreshAcademyAll()
- L141 renderAcademyHub()
- L214 enterYouthTournamentUI()
- L217 renderYouthSquad()
- L241 selectYouthSquadPlayer(name)
- L249 renderYouthSquadInfo()
- L306 setYouthPlanUI(planKey)
- L315 renderYouthDevPlans()
- L339 selectYouthDevPlayer(name)
- L347 renderYouthDevInfo()
- L401 cycleYouthDevPlan()
- L412 renderYouthStaff()
- L484 selectYouthScout(id)
- L489 selectYouthStaffCard(id)
- L495 hireYouthScoutUI()
- L500 releaseYouthScoutUI(id)
- L501 assignYouthScoutUI(id, region, criteria)
- L502 startYouthScoutingUI(id)
- L510 setTxt(id, v)

### office.js - Office: objectives, standings, calendar, finances, career, weekly tick.

955 lines.

Sections: Office | Transactions | GAME DATE (from seasonSchedule) ═══════════════ | Today = the club's next fixture date (advances automatically as | Transfer windows | FINANCE LEDGER ═══════════════ | After} | Record a real financial event. type 'in'|'out', category from FIN_CATS. | Season totals from the real ledger — the starting budget is capital, | Money formatting (reference uses £) | WEEKLY ECONOMY TICK (called by match engine) ═══════════════ | Player wages (weekly, from the real squad) — | Shirt | Match income from the game just played — | Prize money by result | Ticket sales for home fixtures | Weekly budget snapshot for the trend — | Objective completion check (rewards) — | OBJECTIVES ═══════════════ | Objectives derive from club stature — progress is computed live | Board target: elite clubs → title | Live progress — computed from the actual game state every check | OFFICE NAVIGATION | Return-to-hub entry point (used by the unified nav + the Office chip) | OFFICE HUB (ref: office1.jpg

Globals: officeView, finView, finTxSelected, officeCalSelectedDay, MONTHS_ORDER, MONTH_IDX, activeCalMonth, FIN, FIN_CATS, OFFICE

Functions (59):

- L24 monthYear(m)
- L27 monthIndex(m)
- L31 gameToday()
- L40 dateNum(d)
- L41 daysBetween(a, b)
- L42 fmtDate(d)
- L45 transferWindows()
- L49 windowState(today)
- L92 finLog(type, category, label, amount, date)
- L115 finTotals()
- L123 finCatTotals()
- L135 finMoney(v)
- L146 finMoneyShort(v)
- L157 officeWeeklyTick()
- L205 officeCareerInit()
- L216 generateObjectives()
- L236 objectiveProgress(o)
- L263 checkObjectives()
- L283 myLeaguePosition()
- L294 addMilestone(txt)
- L302 buildOfficeScreen()
- L308 _officeShow(v)
- L318 openOfficeHub()
- L326 showOfficeHub()
- L334 openOfficeObjectives()
- L335 openOfficeStandings()
- L336 openOfficeCalendar()
- L337 openOfficeFinances()
- L338 openOfficeCareer()
- L340 openOfficeCard(view)
- L350 renderOfficeHub()
- L417 selectOfficeCard(el, view)
- L418 enterOfficeSelected()
- L421 standingsAround(perSide)
- L441 renderOfficeObjectives()
- L467 renderOfficeStandings()
- L501 eventsOnDay(m, d)
- L530 renderOfficeCalendar()
- L621 renderOfficeCalendarMonths()
- L631 selectOfficeDay(m, d, y)
- L638 showOfficeDayInfo(m, d)
- L662 calendarAdvanceToSelected()
- L680 officeSwitchMonth(m)
- L694 ofClearNavTabs()
- L697 ofBuildNavTabs()
- L715 ofSyncNavChips()
- L719 buildOfficeNavChips()
- L720 renderOfficeNavChips()
- L724 switchFinTab(tab)
- L737 renderFinOverview()
- L783 renderFinTransactions()
- L811 selectFinCat(k)
- L813 renderFinCatDetail()
- L834 renderFinBudget()
- L898 renderOfficeCareer()
- L935 setTxt(id, v)
- L938 officeLeaveCleanup()
- L945 openFinancesScreen()
- L949 logFinanceTransaction(type, playerName, club, amount, budgetAfter, label)

### youthplayers.js - Generated youth player pools.

531 lines.

Sections: Youth Academy data + systems | Youth names | ACADEMY STATE (one global object) ═════════════ | Key:true} attrs that grew this week | AcademyScout() | Attribute key map — shared shape with senior players ── | CORE DATA HELPERS ═══════════════ | The single source of truth — every screen calls this. | Normalise any record (from file, save or scout generator) so the | Register a youth player into the academy (used by the scout system). | Youth condition records reuse the SAME structure the senior squad | Weekly XP needed to level up — tuned so a high-potential teen | DEVELOPMENT ENGINE (weekly) ═══════════════ | Sharpness | XP gain — small random swing keeps progress organic | Level up while enough XP banked (handles big gains gracefully) | Scouting assignments advance with the same weekly tick | Grow the 2–3 priority attributes (+2 for young players so the | Potential narrows as the player matures (63-87 → 84-87 → 87) | Youth contract: happy players renew, stagnant ones may leave at 19 | Sort by (priority rank, then growth headroom vs potential) | Defenders rarely push pace | GK OVR is defence-weighted, like the senior game | Estimated weeks until next level-up under the current plan — | Development plan meta — mirrors devplan.js semantics, tuned for youth

Globals: YOUTHPLAYERS, YOUTH_NAME_FIRST, YOUTH_NAME_LAST, YOUTH_NATIONS, YOUTH_REGIONS, YOUTH_POS, YOUTH_SCOUT_SOURCES, ACADEMY, YOUTH_ATTR_KEYS, YOUTH_DEV_PLANS, YOUTH_PLAN_ORDER

Functions (33):

- L52 getYouthPlayers()
- L60 normalizeYouthPlayer(p)
- L85 addYouthPlayer(rec, source)
- L100 youthCondKey(p)
- L102 ensureYouthCondition(p)
- L118 youthXpNeeded(p)
- L129 youthWeeklyProgress()
- L164 _youthLevelUp(p)
- L188 _youthAttrPriority(p)
- L203 _youthAttrCap(p, k)
- L212 _youthOvr(p)
- L220 youthWeeksToLevel(p)
- L239 setYouthPlan(p, planKey)
- L255 _youthRating(p)
- L257 buildScoutPool()
- L284 _scoutName(s)
- L286 academyBudgetNumber()
- L293 academyMoney(v)
- L302 _updateBudgetDisplays()
- L311 hireAcademyScout(id)
- L335 releaseAcademyScout(id)
- L347 assignYouthScout(id, region, criteria)
- L358 startYouthScouting(id, weeks)
- L374 _youthScoutTick()
- L401 _generateYouthPlayer(region, criteria, scout)
- L430 setupYouthTournament()
- L443 enterYouthTournament()
- L452 _youthTournamentTick()
- L484 _youthTournamentReset()
- L489 _poisson(L)
- L496 youthSeasonRollover()
- L519 academyCareerInit()
- L527 academyWeeklyTick()

### fc26-data.js - Generated FC26 source data.

Globals: FC26_DATA {source, rowCount, schema (110 columns), numericFields, players (18,405 rows)}.
Do not hand-edit rows. Generated from FC26_20250921.csv.

### database.js - FC26 adapter and live indexes.

Builds PLAYERS, PLAYERS_BY_ID, CLUBS, LEAGUES (ID-keyed), CLUB_NAME_TO_ID, LEAGUE_NAME_TO_IDS, LEGACY_LEAGUE_IDS, CLUB_PLAYER_INDEX, LEAGUE_PLAYER_INDEX, FC26_DB.
Helpers: fbCanonicalClubName, fbLegacyClubName, fbGetClub, fbGetLeague, fbLeagueName, fbLeagueLabel, fbLegacyLeagueId, fbClubPlayers, fbLeaguePlayers, fbPlayer, fbPlayerKey, fbCondKey/fbStatKey/fbCondition, fbMovePlayer, fbMatchAttributes.

### nav.js - Navigation shell: SECTIONS/cards/tabs, carousel, focus strip, embedding.

981 lines.

Sections: Career navigation shell (v0.2.18) | CONTENT HOSTS | EXISTING FEATURE OPENERS | Active Negotiations workspace. | GENERIC PANE (nav-only screens) | Inbox (real message store used by the Inbox subtab) ──── | Player Chat (built from the live squad) ── | Manager Market ── | Manager | SECTION CONFIGURATION ← add new subtabs here | STATE | PRIMARY NAV | Central is still a clickable tab | CAROUSEL | NAVIGATION STATE MACHINE | Focused nav strip: Section Subtab | option option ──── | PUBLIC API | Lets a hosted screen mirror its active inner tab in the focus strip. | BOOT

window exports: fbNav, showScreen, homeNavTap, homeTap, __originalHomeTap, showSquadWorkspace, showSquadCards, showSquadDevelopment, showSquadIdeal, showTransferWorkspace, showTransferCards, unifiedNav, unifiedSub

## CSS

### style.css - 3189 lines
- Background image SET 1 — start
- Background image SET 2 — every other screen in the app ──
- Floating header: club name + budget, no box behind it ──
- SQUAD
- Squad Settings screen
- Pitch is now its OWN separate solid panel, smaller, no shadow
- Squad right panel — player card
- TRAINING
- Both square boxes — same size, solid colour
- LEFT BOX — carousel player selector
- Player stats in left box
- RIGHT BOX — action tabs + grid
- MATCH SCREENS
- LEAGUE TABLE
- TRANSFER MARKET — FULL REWRITE
- Floating text tabs — no box, no underline, no highlight flash
- Body
- Search bar
- Split layout
- Player list column
- Player row — ALL columns fixed width so nothing shifts
- Fixed column widths — stops any shifting
- Info column
- Player info card
- NEGOTIATION & BID POPUP
- Swap player item
- Negotiation history bubbles
- Status badge in sent offers
- PLAYER INFO — full screen, two cards
- Close button
- Card container — the two cards sit side by side here ──
- In default state only info card is shown, centred
- Each card ──
- Info card — centred alone at first, slides left when stats appear
- Transition for slide + scale when stats open

### nav.css - 390 lines
- Career shell (v0.2.18)
- Primary navigation bar ──────────────────────────────────
- Home" is a floating word, not a tab
- Primary tab — floating text, no boxes
- Focused navigation: Section Subtab | inner options ────
- Secondary navigation carousel ──────────────────────────
- Content area (hosted existing screens) ─────────────────
- Responsive: Android landscape phones ───────────────────

### tm.css - 696 lines
- Team Management inner views (Squad
- Shared pane shell ───────────────────────────────────────
- TACTICS ═══════════════════
- ASSIGNMENTS ═══════════════════
- Small screens ───────────────────────────────────────────
- SQUAD HUB — status
- ACTIVE NEGOTIATIONS — five-tab workspace
- Five tabs ──
- Split: list left
- Each negotiation is its own horizontal row — not a table
- Right: large blank player image area + glass detail panel ──
- Translucent bottom-right negotiation detail panel

## QUICK TASK MAP

| Task | Start here |
|---|---|
| Navigation card/tab | nav.js SECTIONS |
| Screen transitions | main.js showScreen, nav.js showEmbed/openCard |
| Squad/lineup | squad.js (getClubPlayers, fillLineup), engine.js renderLuPitch |
| Development plans | devplan.js |
| Ideal quality | squadideal.js |
| Transfers/bids/values | transfers.js (openBidPopup, applyTransfer, calcMarketValue) |
| Negotiation tabs | negotiations.js (ngRender, ngEntryList) |
| Inspection/enquiries | inquiry.js (openPlayerInspect, insEnquireBuy, renderNegotiation, processTransferInquiries) |
| Scouting search | scoutsearch.js (scoutSearchRun, scoutSearchInspect) |
| Match pre-screen | engine.js (openMatch, renderMatchPitch), #preMatchScreen |
| Match simulation | engine.js (simulateFirstHalf, simulateSecondHalf, calcPlayerRatings) |
| Office/finances | office.js |
| Academy | academy.js |
| Contracts/wages | squadhub.js (shContract), negotiations.js (ngContractAct) |
| Crests/kits | main.js (fbClubCrest, fbKitSVG, FB_KITS) |
| Database | database.js (PLAYERS, ID-keyed LEAGUES/CLUBS), fc26-data.js (FC26_DATA), data.js (LEGACY_LEAGUES, CLUB_EXTRA, FORMATIONS) |
