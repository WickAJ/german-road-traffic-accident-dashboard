# Advanced filter overlay

The Advanced filters button lives in Import / Export Filter Configurations and opens a modal editor. Editing uses an isolated draft. Apply replaces the applied Advanced filter; Cancel or Escape discards the draft. The Advanced chip opens the editor, and its separate × removes only this filter. Reset clears normal and advanced filters while retaining chart settings.

The result is `normal filters AND common conditions AND (group 1 OR group 2 OR …)`. Up to ten groups are supported. Each category uses OR between selected values; categories use AND. States and districts share one location category. Vehicle involvement and exact combinations share one vehicle category. Empty groups are ignored when another nonempty group exists; empty categories are unrestricted. A completely empty draft removes Advanced on Apply.

The overlay supports exact date ranges, per-year month cells, recurring months, weekdays, hours, federal states, searchable districts, involved vehicles, exact vehicle combinations, road surface, light and severity. Common conditions offer the same controls. Groups can be added, duplicated, deleted and cleared. Chart interactions modify normal filters; they never modify the applied advanced expression. Incompatible conditions produce no matches. Facets may omit normal dimensions, but preserve the applied advanced restriction in full.

Version 4 JSON exports store the normal selection and the advanced expression separately. Versions 1–3 remain importable; older group/common configurations migrate into an independent Advanced filter when applied. Browser reload preserves the applied expression, not abandoned drafts.

Run `node --test dashboard-neu/tests/*.test.mjs` from the repository root.
