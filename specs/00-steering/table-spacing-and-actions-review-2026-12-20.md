# Table spacing and row actions review — 2026-12-20

## Decision

- Shared semantic tables use 16px horizontal padding in both headers and body
  cells so every column has the same left and right breathing room.
- Enrollment row actions use familiar icons in consistent 44px targets. Each
  link retains a specific accessible name and a short tooltip for pointer and
  keyboard users.
- Mobile stacked rows reuse those accessible actions and preserve the same
  spacing between multiple actions.
- Keep data tables horizontally scrollable when their contents need more width;
  do not truncate useful values merely to fit the viewport.

## Guidance reviewed

Apple HIG **Lists and Tables**, **Buttons**, **Icons**, **Layout**, and **Offering
Help**: use descriptive headings, preserve readability when columns are narrow,
use recognizable symbols, keep hit targets large enough, and use concise
tooltips as supplemental help. Applied as accessible web patterns within WIMS's
approved table and navigation contracts; no Apple-platform conformance is
claimed.

Sources: [Lists and Tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables),
[Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons),
[Offering Help](https://developer.apple.com/design/human-interface-guidelines/offering-help).
