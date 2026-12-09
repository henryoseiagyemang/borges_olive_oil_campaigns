# Borges Campaigns · Design system

The visual and motion rules the app is built on. Tokens live in `src/app/globals.css`; this file explains how to use them. Anything new should follow these rules or update this file deliberately.

## Brand world
- **The Borges field:** yellow `#ffcc00` (`brand-yellow`), closed by the **arched red banner** from the logo (`banner-arch` + `brand-red`, with a white keyline). It is used on heroes (home, campaign, sign-in) and as the artwork stand-in when a campaign has none (`BrandField`; the inverted ink version sits on yellow).
- **Ink and cream:** `brand-ink #16130d` for text on yellow; `brand-cream #fff9e8` for panels that sit on the yellow field (featured campaign, registration).
- **Olive:** `brand-olive` for success and growth (completed weeks, upload done, the celebration sprig, "up" movement).
- **Red on yellow:** buttons on the yellow field use the true Borges red `#c8102e` with white text in both themes (5.9:1). The theme's `--primary` is a lighter coral in dark mode for contrast on dark surfaces, and must not be used for buttons on yellow.
- **Photographs:** only real campaign media (banners, theme images, approved entries). No stock imagery; when there is none, the brand field stands in.

## Type
- **Display:** Fraunces (optical sizing on) for h1–h3, numerals on the podium and steps, the week number on artwork. Headings use `text-wrap: balance`, h1 tracking is −0.025em, and display sizes scale with `clamp()` (home h1 up to 4.9rem).
- **UI and body:** Plus Jakarta Sans. Body uses `text-wrap: pretty`, with a measure of about 60–65ch on reading text.
- **Numbers:** `tabular` on every count, rank, date and countdown.
- **No eyebrows:** no small uppercase label above a heading. Context sits beside the heading (`PageHeader` `meta`, e.g. the participant number badge) or below it (the entry's week line).

## Surfaces by mode
| Mode | Surfaces | How it shows |
|---|---|---|
| Persuade | Home, campaign overview | Brand field heroes, one entrance on load, one type moment (the week's theme set large), real data in the hero (featured campaign, registration panel) |
| Experience | Gallery, entry, profile, leaderboard | Media leads; 4:5 frames; podium; motion confirms actions (vote, live rank changes) |
| Operate | Portal, admin | Calm and dense. Primitives only, no decorative motion, instant navigation in admin |

## Components
- **Cards:** linked cards use `lift` (2px lift + soft shadow, and the media inside, marked `lift-media`, zooms to 1.03). On fine pointers only.
- **Status on media:** `MediaStatusChip` (solid ink chip, coloured dot) so status reads on any picture. Elsewhere, `StatusBadge` tones.
- **Campaign bar:** `CampaignNav` is sticky under the header on the overview, gallery and leaderboard pages, with "Take part" when registration is open.
- **Podium:** plinths in yellow / warm silver / bronze, medal-ring avatars with a rank medal, ordinal labels ("2nd place").
- **Browser surfaces:** selection is Borges yellow with ink text; the caret is primary; scrollbars are tinted; links use a 0.2em underline offset.

## Motion
The rules (from Emil Kowalski's design-engineering practice):
- **Purpose first.** Motion confirms an action, shows a state change, or keeps continuity across a change. Nothing animates just to decorate a frequent action.
- **Curves:** `--ease-out-strong` (cubic-bezier(.23,1,.32,1)) for anything entering or responding; `--ease-in-out-strong` for movement on screen; `--ease-drawer` for sheets. Never `ease-in`.
- **Durations:** press 150ms; popovers and menus 180ms in / 120ms out; dialogs 240ms in / 150ms out; sheets 380ms in / 260ms out; UI motion stays under 300ms except sheets, the hero entrance and the one-off celebration.
- **Origins:** popovers scale from their trigger (Radix transform-origin); modals scale from the centre; nothing starts from `scale(0)`.
- **Properties:** transform, opacity, filter (light blur bridges crossfades). No layout properties.
- **Keyboard:** keyboard actions don't animate (the entry viewer's arrow keys swap instantly; admin navigation is instant).
- **Hover:** movement on hover is gated to `(hover: hover) and (pointer: fine)`.
- **Reduced motion:** movement is removed and short fades stay. CSS entrances switch to `enter-fade`, tw-animate translations and scales are zeroed, view transitions run instantly, Motion components check `useReducedMotion`, and the celebration is skipped.

The moments:
| Where | What | How |
|---|---|---|
| Buttons, pressables | Press feedback | `scale(.97)`, 150ms |
| Heroes | One entrance on load | `.enter` with `--i` stagger (70ms) |
| Vote | Heart pop + burst, label crossfade, count roll | Motion spring (bounce .5), `NumberRoll`, this visit's votes only |
| Leaderboard | Rows glide to new positions, changed rows wash yellow, counts roll | Motion `layout`, `animate-row-flash`, `useChanged` diff across live refreshes |
| Podium | Plinths rise once, first place first | `.plinth`, re-keyed by order |
| Notifications | Bell rings, badge pops | Only for Realtime arrivals |
| Upload | Drag-over response, stage crossfade, done check pops | CSS |
| Entry | Thumbnail morphs into the entry stage; swipe on touch; click crossfade | React `ViewTransition` (`share="morph"`), Motion drag with velocity |
| Public routes | Brief crossfade, header anchored | `ViewTransition default="page"`, `site-header` |
| Milestones | Arch sweep + olive sprig drawing | `celebrate()`; entry sent, campaign joined, participant number |

`motion` loads only on pages that use it (gallery, leaderboard, entry, portal nav); everything else is CSS.

## Checks
- `npm run e2e`: axe (WCAG 2.1 AA) on public and auth pages in light and dark; `e2e/motion.spec.ts` checks that entrances never leave content hidden and that reduced motion uses fades.
- Visual review at 1440 / 768 / 390, in light and dark.
