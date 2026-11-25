# Implementation Plan — Personal Meal History

Use a signed, office-scoped, non-cacheable REST read per active selection. Keep the data in the client view and leave shared lunch events free of personal history.

`GET /api/food-selections/:id/personal-meal-history` returns completed-order counts and ratings keyed by current menu item ID. Keys are present only for matching prior orders.

- Validate the selection in the requested office and load its current dish identities.
- Read the signed-in actor’s orders from completed selections in that office. Group them by existing meal identity, falling back to the retained item name for legacy rows. Count all matching lines and return the individual ratings in rating-time order.
- Display the count on each matching dish card and use a native disclosure to show multiple ratings. Keep ordering usable when the history service fails.

The read uses the existing food order and menu item fields. The route delegates to a service using the shared database client. The response shape is shared with the client.

## Verification

Exercise authenticated, office-scoped reads and the active food selection view in the existing Vitest suites, then run `pwsh -File ./validate.ps1 all`.
