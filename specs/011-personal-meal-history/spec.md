# Feature Specification — Personal Meal History

- **Feature Branch** `codex/011-personal-meal-history`
- **Created** 2026-11-25
- **Input** [GitHub #80](https://github.com/TKlerx/team-lunch/issues/80), BACKLOG-016

## User Scenarios & Testing

### User Story 1 — See my history while choosing a meal (P1)

As a signed-in diner, I want to see how often I ordered each available dish and what I rated it so I can decide whether to order it again.

1. A diner who ordered a dish three times in completed lunches sees a count of three, even if only two orders were rated. They can open the dish’s history to see both individual ratings, most recently given first.
2. A diner who ordered a dish but never rated it sees the count and a clear unrated message. A dish with no prior orders has no history display.
3. When a dish returns in a menu import with the same identity, its history appears on the current dish. History is visible without requesting recommendations.
4. Orders by another diner or in another office do not contribute. If the history cannot be loaded, the diner sees that it is unavailable and can still order.

## Requirements

- **FR-001** Show personal order counts on dishes in the active meal selection, using all orders from completed lunches in the selected office, including unrated orders.
- **FR-002** Show individual 1–5 ratings newest first. Preserve multiple ratings with the same score. Indicate when a previously ordered dish has no ratings.
- **FR-003** Match orders using the existing dish identity, using retained order names when an older item link is missing.
- **FR-004** Return history only to the signed-in diner and only within their authorized selected office. Show history independently of recommendations.

## Success Criteria

- **SC-001** All four acceptance scenarios pass for a menu with repeat orders, unrated orders, a first-time dish, a re-imported dish, and a different user and office.
