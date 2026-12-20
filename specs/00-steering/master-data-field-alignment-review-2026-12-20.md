# Master-data field alignment review — 2026-12-20

## Decision

- Standard single-line text, numeric, phone, and select controls in party,
  item, and location enrollment use a consistent 44px control height with
  vertically centered text.
- Multiline address, notes, and description controls remain top-aligned, with
  roomier vertical padding and line height.
- The phone country picker uses a native select. Search and clear adornments
  from the searchable combo-box must not render over the visible calling code.
- Shared application inputs and selects already center single-line content;
  this fix targets the inconsistent master-data form implementations.

## Guidance reviewed

Apple HIG **Text Fields** and **Text Views**: keep short values in text fields,
use multiline views for longer editable content, show clear labels, and use
consistent field spacing. Translated to accessible web form controls and the
approved mobile-first WIMS design system. This work does not claim Apple-platform
conformance.

Sources: [Text Fields](https://developer.apple.com/design/human-interface-guidelines/text-fields),
[Text Views](https://developer.apple.com/design/human-interface-guidelines/text-views).
