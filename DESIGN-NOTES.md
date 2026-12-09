# Design notes

For the owner only. Never shown in the app.

## Direction (current): Kitchen Aero

Frutiger Aero's sky, gloss and fresh green, kept only where they mean something. An earlier maximal pass (animated scene with fish, butterflies, sparkles, rainbow-edged glass cards, chrome text) was removed because it was decoration applied regardless of content, and rounded glass boxes read as generic AI design.

- **One shape:** the leaf from the app icon, with two round corners and two sharp ones. Buttons, the current tab, time markers and step numbers are leaves, so nothing is a symmetric bubble box. Step leaves alternate direction down the method.
- **Uneven proportions:** oversized, tight titles; a wide left gutter holding each recipe's total time in a green leaf; section rules that fade out to the right; content hung left with open sky beside it on wide screens. Rows, not cards.
- **Motion only for cooking:** bubbles rise inside a running timer's digits like a pot at a simmer, and rings spread from a finished timer like a drop in water. Cooking mode and every other screen hold still. Reduced motion stops both.
- **Nunito** throughout; glossy green for go, blue for the current choice and running time.

The rubric below was scored against the earlier Citrus grove design and has not been rescored.

## Direction (earlier): Citrus grove

A kitchen card file crossed with a technical manual: lemon paper, olive-brown ink, hairline rules, an orange primary accent and a leaf-green second accent. Directions considered and set aside:

- **Printed cookbook page.** Two-column ingredients and method. It prints well, but it is cramped at 390 px and has no natural place for live timers.
- **Kitchen ticket printer.** All mono, receipt strips, timers as tickets. It is distinctive, but long method text in mono is tiring to read, and it drifts toward novelty.

What keeps this direction specific is structure: ruled rows instead of cards, quantities in a mono column that lines up (fractions are drawn from Plex Mono digits, because the Latin subset has no ⅓ or ⅛ glyph), a huge green step numeral in cooking mode, and a one-line timer strip docked above the navigation.

## Rubric (0–2 each, scored harshly)

| # | Question | Score | Reason |
| --- | --- | --- | --- |
| 1 | A stranger can say what this is in 5 seconds | 2 | The first screen is a ruled list of recipe titles with times and "serves 4", above Recipes / Timers / Log. |
| 2 | One clear focal point per screen | 1 | Most screens have one. Timers splits attention between the new-timer form and the board while timers run, and Settings has no single focus. |
| 3 | Fails the swap test | 2 | Step numerals, scaled quantities, the timer strip and "Scaled less than the rest" only make sense for cooking. |
| 4 | Fonts have distinct roles | 2 | Newsreader for anything read as prose; Plex Mono only for numbers, units, tags, dates and labels. |
| 5 | Each color has a job | 2 | Orange is for the primary action, running timers and focus. Green is for step numerals, quantities and tags. Nothing else uses either. |
| 6 | Spacing, radii, borders and shadows are consistent | 2 | One 2 px radius, a 4 px scale, hairline rules and no shadows anywhere. |
| 7 | Sections differ because their content differs | 2 | Dense ruled index; generous cooking mode; big mono clocks on Timers; a dated ledger on Log. |
| 8 | Imagery and icons are original or absent | 2 | Five hand-drawn stroke icons; the app icon is an index-card motif drawn as rectangles. |
| 9 | Every claim and label is specific | 2 | "Converted 3 amounts to US units. 1 cup is 240 ml." and the iOS alarm limitation, stated once. |
| 10 | The copy sounds like a person who cooks | 1 | Plain and correct, but some labels are still interface-speak ("On the board", "Scaling: Scales with servings"). |
| 11 | Motion explains something | 2 | Only the step slide (direction of travel) and the timer border flash; reduced motion swaps both for static states. |
| 12 | All states are designed | 1 | Empty, error, done, paused, disabled and focus states are designed. Loading is a blank paper screen (storage opens in well under a frame on a phone, but it is not designed), and the native file input on Settings still looks like the browser's. |
| 13 | Keyboard and screen reader work | 1 | axe passes on every route in both themes, with a skip link, heading focus on navigation and live announcements for finished timers. It has not been tried with real VoiceOver. |
| 14 | Fast on a mid-range phone | 2 | 40 KB gzipped JS, no layout shift (fallback fonts measured), Lighthouse performance 100, and 500 recipes render and search quickly. |
| 15 | Mobile is designed, not stacked | 2 | Thumb-height navigation, a fixed Back/Next bar in cooking mode, big number inputs, and a 2 × 2 verdict grid on narrow screens. |
| 16 | Long, short and empty content hold up | 2 | 70-character timer labels wrap; ten-plus timers stay usable; every list has an empty state; no overflow at 320 px. |
| 17 | Icon, manifest and title are designed | 2 | Custom icon and maskable icon, "Kitchen" home-screen name, per-route titles, "Done: Rice" when a timer rings. |
| 18 | At least one detail rewards a closer look | 2 | Converted amounts say what they were written as; sublinear salt explains itself; fractions are set from mono digits. |
| 19 | Every control works | 2 | Covered by end-to-end tests in Chromium and WebKit; no dead links or placeholder controls. |
| 20 | You would put your name on it | 1 | Not until the iPhone checks (sound, wake lock, install, storage) have passed on a real phone. |

**Total: 35 / 40.**

### What the 1s need

- **2, focal point:** collapse the new-timer form to a single "New timer" row while timers are running.
- **10, copy:** a second copy pass on the editor and timer labels, read aloud in a kitchen.
- **12, states:** style the file input as a real button with the file name beside it; consider a paper-coloured splash instead of the blank loading frame.
- **13, screen reader:** a VoiceOver pass on the phone through cooking mode and the timer board.
- **20:** the phone checklist in the final report.
