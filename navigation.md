# Navigation System — Footblend Manager 0.2.18

This file explains **everything** about the navigation system: structure, states,
data model, wiring, CSS classes, how to add/remove options, and the traps.

Files involved:

| File | Role |
|---|---|
| `nav.js` | The whole navigation engine: primary nav, card carousel, focus strip, content routing, state. |
| `nav.css` | All shell styling (nav bar, carousel, focus strip, content host). |
| `index.html` | Contains the nav DOM skeleton (`#fbNavHome`, `#fbNavSlot`, `#fbPrimaryNav`, `#fbFocusNav`, `#fbCarousel`, `#fbGenView`) and loads `nav.js` last. |
| existing feature scripts (`squad.js`, `transfers.js`, `office.js`, `academy.js`, …) | Own the actual screens that the nav mounts. The nav does **not** reimplement them. |

---

## 1. The two states

The shell has exactly two states. Everything else is a detail of these two.

### LANDING (a section is selected, no subtab opened)

```
┌───────────────────────────────────────────────────────────────┐
│ ⚽  Home │ CENTRAL  NOTIFICATIONS  SQUAD  SCOUTING …   [club] │  ← persistent primary nav
├───────────────────────────────────────────────────────────────┤
│                                                               │
│        [ Card 1 ]   [ Card 2 ]   [ Card 3 ]   (carousel)      │  ← exactly 3 complete cards
│                     • • • •                                   │
│                                                               │
│                     (no content here)                         │
└───────────────────────────────────────────────────────────────┘
```

* Only the secondary card carousel is shown. **No feature content is rendered.**
* The primary nav stays in its normal shape: `Home | Central Notifications Squad Scouting Transfers Academy Office Customise`.
* The active section is brighter white (`fc26-nav-active`).
* Central is special: it is the **dashboard**, so it shows the existing home
  dashboard (`#homeScreen .fc26-home-body`) and **no carousel**.

### FOCUSED (a card/subtab has been opened)

```
┌───────────────────────────────────────────────────────────────┐
│ ⚽  Home │ Squad  Squad Hub │ Status  Stats  Attributes …      │  ← nav transformed
├───────────────────────────────────────────────────────────────┤
│                                                               │
│   the feature screen, full width, starting immediately        │
│   below the nav bar                                           │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

* Carousel is hidden, content starts directly under the nav (`--fb-content-top` = nav height).
* Nav becomes: `Home` (unchanged brand word) → **section name** → **subtab name** (bright,
  slightly larger) → small vertical rule → **inner options** of that subtab.
* Tapping the **section name**, the **subtab name**, or the `Home` word returns to LANDING.
* The section label **slides** from its position in the primary nav into the focus strip
  (FLIP animation, see `enterFocus()`).
* Tapping an inner option switches the pane and highlights that option.

---

## 2. DOM skeleton (`index.html`)

```html
<div id="homeScreen" class="screen">

  <div class="fc26-topnav">
    <div class="fc26-logo-wrap">…⚽…</div>

    <span class="fb-nav-home" id="fbNavHome">Home</span>   <!-- brand word, not a tab -->

    <div class="fb-nav-slot">
      <nav class="fc26-nav-tabs" id="fbPrimaryNav"></nav> <!-- LANDING: filled by nav.js -->
      <nav class="fb-focus-nav" id="fbFocusNav"></nav>    <!-- FOCUSED: filled by nav.js -->
    </div>

    <div class="fc26-club-pill" onclick="openManagerDetailScreen()">…</div>
  </div>

  <div class="fb-carousel" id="fbCarousel">
    <div class="fb-viewport" id="fbViewport"><div class="fb-track" id="fbTrack"></div></div>
    <div class="fb-dots" id="fbDots"></div>
  </div>

  <div class="fc26-home-body">…the Central dashboard…</div>

  <div class="fb-genview" id="fbGenView"><div class="fb-genbody" id="fbGenBody"></div></div>
</div>

…existing section screens: #squadScreen, #transferScreen, #trainingScreen,
  #financesScreen, #leagueTableScreen, #mediaScreen, #teamManagementScreen …
```

Important: the existing section screens live **outside** `#homeScreen` (they are
siblings). They are *hosted* into the content area with the `.fb-embedded` class
instead of being shown as full screens.

---

## 3. State model (`nav.js`)

```js
var state = {
  section: 'central',   // active primary section id
  card:    null,        // active secondary card id, null in LANDING
  tab:     null,        // active inner option id, null if the card has none
  index:   0,           // carousel index = index of the LEFTMOST visible card
  mode:    'landing',   // 'landing' | 'card'
  cards:   []           // cards of the active section (array of card objects)
};
```

Two memories keep re-entry feeling natural:

```js
var memory      = {}; // section id → last opened card id
var indexMemory = {}; // section id → carousel index
```

So leaving Squad at card 3 and coming back reopens card 3 at the same scroll
position. `openSectionCard()` (public API) overrides that and jumps to any card.

---

## 4. Configuration model — the only place you edit

Everything is declared in one array: `SECTIONS` in `nav.js`.

```js
{
  id:'squad',              // used by #fbNav-squad, state.section, fbNav.go('squad')
  label:'Squad',           // text in the nav bar and in the focus strip
  cards:[ … ]
}
```

Each card:

```js
{
  id:'hub',                       // unique inside the section
  title:'Squad Hub',              // card title + subtab name in the focus strip
  kicker:'Players & Contracts',   // small uppercase line on the card
  glyph:'☷',                      // big symbol on the card
  note:'Form, stats, deals',      // small line under the glyph
  desc:'…',                       // optional; used by the generic pane
  tabs:[                          // ← INNER OPTIONS shown after the divider
    { id:'status',    label:'Status' },
    { id:'stats',     label:'Stats' },
    { id:'attributes',label:'Attributes' },
    { id:'financial', label:'Financial' }
  ],
  open:function(tabId){ … },      // render the screen (see §6)
  onTab:function(tabId){ … }      // optional: switch pane without re-rendering
}
```

`tabs` is optional — omit it and the focus strip shows only
`Section  Subtab` with no divider and no inner options (e.g. Ideal Quality).

### Current content map

| Section | Subtabs (cards) | Inner options |
|---|---|---|
| **Central** | *(none — dashboard)* | — |
| **Notifications** | Inbox, Player Chat | Inbox: `Inbox`, `Archive` |
| **Squad** | Ideal Quality, Team Management, Team Sheets, Squad Hub, Development Plan | Team Management: `Squad`, `Tactics`, `Assignments`; Squad Hub: `Status`, `Stats`, `Attributes`, `Financial` |
| **Scouting** | Scout Report, Scouts, Search Players | — |
| **Transfers** | Active Negotiations, Lists, Contract and Clauses, Transfer History | Negotiations: `Buying`, `Selling`, `Incoming Loans`, `Outgoing Loans`, `Contact`; Lists: `Shortlist`, `Listed Players` |
| **Academy** | Youth Tournament, Youth Squad, Youth Scouts, Youth Development Plan | — |
| **Office** | Objectives, Standings, Calendar, Budget, My Career, Manager Market, Player Stats | Budget: `Overview`, `Transactions`, `Budget`; Player Stats: `Standings`, `Player Stats` |
| **Customise** | Manager Profile, Club Identity, Tactical Vision | — |

---

## 5. Public API

All of these are on `window.fbNav` (also used internally):

```js
fbNav.go('squad');                       // select a section → LANDING
fbNav.openCard('squad', 'hub');          // go straight into a subtab
fbNav.openCard('transfers','lists','listed'); // …with a specific inner option
fbNav.back();                            // FOCUSED → LANDING
fbNav.state();                           // { section, card, tab, mode, index }
fbNav.sections;                          // the SECTIONS array
```

Legacy calls from other scripts are still supported and routed through the shell:

| Legacy call | Now does |
|---|---|
| `showScreen('squadScreen')` / `('transferScreen')` / `('trainingScreen')` / `('financesScreen')` / `('leagueTableScreen')` / `('mediaScreen')` / `('teamManagementScreen')` | Opens the matching section subtab (`SCREEN_TO_CARD` map in nav.js). |
| `showScreen('homeScreen')` | Returns to the shell and restores the card you were in (used after a match). |
| `homeTap('squad' \| 'transfers' \| 'training' \| 'finances' \| 'media' \| 'table' \| 'teamManagement')` | Routes to the equivalent section/card. `'nextmatch'`/`'match'` still opens the match. |
| `homeNavTap('default' \| section)` | `'default'` → Central dashboard, otherwise → that section. |
| `showSquadWorkspace()`, `showSquadCards()`, `showSquadDevelopment()` | Squad cards. |
| `showTransferWorkspace(tab)`, `showTransferCards()` | Transfers cards + inner option. |
| `unifiedNav.*`, `unifiedSub()` | Kept as no-op/or compatible shims so old modules never throw. |

---

## 6. Content routing (`open` functions)

A card renders its content by calling one of the helpers in nav.js:

```js
showEmbed('squadScreen', setupFn)   // host an EXISTING screen in the content area
showGenerated(html)                 // render a data-driven pane into #fbGenBody
```

`showEmbed`:

1. hides the dashboard body (`home.classList.add('fb-section-mode')`);
2. deactivates every other hosted screen (`active`, `exit`, `fb-embedded`, `inline-panel`);
3. adds `fb-embedded` (and `inline-panel` for the four career screens) to the target;
4. forces `display:flex` + `active` so it appears inside the shell (it never calls the
   original full-screen `showScreen`);
5. runs `setupFn()` which makes the *internal* view of that screen match the card
   (e.g. `squadOpen('hub')` hides the squad card rail and calls `openSquadHub()`).

Existing wrappers available: `squadOpen(mode)`, `transfersOpen(tab)`, `academyOpen(view)`,
`officeOpen(view)`, `leagueOpen(tab)`, `openFormationOverlay()`.

Generated panes: `inboxPane()`, `chatPane()`, `managerMarketPane()`, `managerPane()`,
`identityPane()`, `genericPane(card, tab)`. `genericPane` is the automatic fallback used
when a card has no `open`.

---

## 7. How the carousel works

* Card width is **computed in JS**: `cardW = (viewportWidth - 2*gap) / 3`. That is what
  guarantees exactly three complete cards on every resolution. It is written to
  `--fb-card-w` on `#homeScreen`; `.fb-card` uses `flex: 0 0 var(--fb-card-w)`.
* `state.index` is the index of the **leftmost** visible card.
  `maxIndex = cards.length - 3` (so the last screen still shows 3 cards).
* Movement is `translate3d(-index * step, 0, 0)` with a 380 ms CSS transition.
* Gestures (pointer events on `#fbViewport`):
  * axis lock after 7 px; horizontal only if `|dx| > |dy| * 1.2` (vertical scroll wins otherwise);
  * live drag with resistance (28 %) past the first/last card;
  * on release, one step is taken only if `|dx| >= max(30, step*0.18)` — a long swipe
    still moves exactly **one** card;
  * `animLock` (400 ms) ignores gestures while the snap animation runs.
* Tap vs drag: any drag sets `suppressClick`; the synthetic click that follows the drag
  is swallowed once, and a fresh `pointerdown` clears the flag.
* Wheel (trackpad horizontal) and ArrowLeft/ArrowRight also step one card.
* Dots under the track show pages (`0 … maxIndex`), one dot per page.

---

## 8. Focus strip mechanics

`enterFocus(card)` rebuilds `#fbFocusNav`:

```html
<span class="fb-focus-section">Squad</span>      <!-- dim, click → back to LANDING -->
<span class="fb-focus-sub">Squad Hub</span>      <!-- bright, +1.5px, click → back -->
<span class="fb-focus-rule"></span>              <!-- 1px × 14px vertical line -->
<span class="fb-focus-opt is-on">Status</span>   <!-- inner options -->
<span class="fb-focus-opt">Stats</span> …
```

Slide-in: the section label is measured in the normal nav, then given
`transform: translateX(dx)` and transitioned to `translateX(0)` — it visually travels
from its nav slot into the focus strip.

Leaving focus (`backToLanding()`) empties `#fbFocusNav`; the normal nav is revealed by
the `.fb-focused` class being removed (primary nav goes from `opacity:0` back to 1).

---

## 9. CSS contract (classes that matter)

| Class | Meaning |
|---|---|
| `#homeScreen.fb-landing` | Section selected, carousel only, carousel vertically centred. |
| `#homeScreen.fb-dashboard` | Central selected; carousel hidden, dashboard body shown. |
| `#homeScreen.fb-section-mode` | Dashboard body hidden (a subtab or landing carousel is showing). |
| `#homeScreen.fb-focused` | Inside a subtab: carousel hidden, focus strip shown, content top = nav height. |
| `.fb-embedded` (+ `.inline-panel`) | An existing screen hosted in the content area. |
| `.fb-landing .fb-carousel` | `margin: auto` → vertically centred carousel. |
| `.fb-card.is-selected` | Selected secondary card (blue/purple gradient). |
| `.fb-focus-opt.is-on` | Active inner option. |

`--fb-content-top` is the y-offset of the content area:
`:root` defines it as `nav + card + 27px` (landing), and `nav.js` overrides it inline to
the nav height while focused (it must be set on `document.documentElement` because the
hosted screens are siblings of `#homeScreen`, not children).

---

## 10. Add / remove / reorder things

**New inner option inside an existing subtab** — add one object to that card's `tabs`:

```js
tabs:[{id:'status',label:'Status'}, {id:'archive',label:'Archive'}]
```

then handle it in `onTab` (native pane switch) or in `open(tabId)` (re-render a pane).

**New subtab** — add a card object to the section's `cards` array; it automatically
appears in the carousel, gets a focus strip entry, and is included in the 3-card maths.
No other file needs to change.

**New primary section** — add `{ id, label, cards:[…] }` to `SECTIONS`. It is rendered
in the nav automatically (`renderPrimary`), gets `#fbNav-<id>` and `fbNav.go('<id>')`.
For a dashboard-like section use `dashboard:true` and render it in `goSection`.

**Remove something** — delete the object; nothing else references it by index.

---

## 11. Traps / gotchas

1. `#homeScreen > *` in `style.css` forces `position: relative`, which beats any
   single-class rule. That is why `#homeScreen > .fb-genview` and
   `#homeScreen > .fc26-topnav` are used instead of plain classes.
2. Hosted screens are **siblings** of `#homeScreen`; use `#homeScreen.fb-focused ~ .screen.fb-embedded`
   for descendant styling and set shared CSS variables on `document.documentElement`.
3. Never call the original `showScreen()` for a section screen from nav code — it would
   deactivate `#homeScreen` and hide the primary nav. `showEmbed()` is the replacement.
4. `squadhub.js`, `academy.js` and `office.js` still inject their own chips
   (`.sh-nav-tab`, `.ac-nav-tab`, `.of-nav-tab`) into `#fbPrimaryNav`. CSS hides them;
   the focus strip is the only visible inner navigation.
5. `switchTmTab` toggles the class `active`, while the HTML marks tabs with
   `fc26-tr-tab-active`. `transfersOpen()` keeps both in sync.
6. When returning from a match, `showScreen('homeScreen')` re-enters the focused card
   (`state.card`), so the section is not lost.

---

## 12. Team Management inner views (`tm.js` / `tm.css`)

`#squadScreen` hosts three sibling panes, switched by `switchTmView(view)`:

| Pane | Element | Source |
|---|---|---|
| `squad` | `#squadDetailView` | existing `squad.js` pitch + substitutes + player info (drag & drop included) |
| `tactics` | `#tmTacticsView` | rendered by `renderTactics()` in `tm.js` |
| `assignments` | `#tmAssignView` | rendered by `renderAssignments()` in `tm.js` |

The `tm` card in `SECTIONS` (nav.js) declares the inner options and forwards them:

```js
tabs:[{id:'squad',label:'Squad'},{id:'tactics',label:'Tactics'},{id:'assignments',label:'Assignments'}],
open:function(t){ squadOpen('tm', t || 'squad'); },
onTab:function(t){ if(typeof switchTmView === 'function') switchTmView(t); }
```

### Tactics
- `tmTactics` — array of `{id,name,code,active,formation,buildUp,defensive,lineup}`.
  `lineup:null` means "follow the live starting XI"; a created tactic snapshots `sqLineup`.
- `tmTacticIndex` — `0..tmTactics.length`; the last slide (`index === length`) is the
  **new tactic** slide with the empty pitch and the `+`.
- Carousel maths: `.tac-slide` is `62%` of the viewport, the track starts at
  `translateX(19%)` and each step subtracts `62%`, so neighbours peek `19%` each side.
- `tacCycle(-1|+1)` moves one slide, `tacCreate()` clones the last tactic and appends it,
  `tacEdit()` is the placeholder for the editor that still has to be built.
- Role/focus labels come from `tacRole(slot)`; add new positions there.

### Assignments
- `TM_ASSIGNMENTS` is the single list of duties (`{id,label,icon}`). Add an entry and it
  appears in the list automatically.
- `tmAssign` maps `assignmentId → player name`; `tmAssignSel` is the highlighted row.
- Clicking a row shows that player in the header card and highlights them on the pitch;
  clicking a player on the pitch assigns them to the selected duty.
- `tmInitAssignments()` seeds sensible defaults (captain = best OVR, etc.).
