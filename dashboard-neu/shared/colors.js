/** Colour palettes of the whole dashboard (one place; pages read them via ctx.COLORS or ATTRIBUTES in app.js).
 *
 *  Data colours come from Paul Tol's colour-blind safe "bright" scheme (sronpersonalpages.nl/~pault, Fig. 1):
 *    #4477AA blue (replaced by our own map blue #397cd2) · #EE6677 red · #228833 green · #CCBB44 yellow · #66CCEE cyan · #AA3377 purple · #BBBBBB grey.
 *  Rules: blue #397cd2 (our map blue) = default colour · orange = selection only (and amber = data warning, styles.css) ·
 *    one shared 3-colour palette for all ordered attributes (severity, light, road surface), assigned by role:
 *    normal case = blue · intermediate = purple · most critical = red.
 *  The quantity scale (map, heatmaps) stays the map's own blue ramp; the diverging scale is ColorBrewer RdBu.
 *  Details: README, section "Farbregeln".
 *
 *  Arrays are indexed like ATTRIBUTES[key].values in app.js.
 */

/** The dashboard blue for data (lines such as "All accidents", UpSet bars). Buttons use --blue in styles.css. */
export const BLUE = '#397cd2';

/** Selection: only "you selected this" (outlines, chips, selected bars); never used for data. */
export const SELECTION = '#c66d16';

/** Quantity, light → dark (map areas and both heatmaps): the map's blue scale, t = 0 (fewest) … 1 (most). */
export function quantity(t) {
  const k = Math.max(0, Math.min(1, t));
  return `hsl(215 65% ${96 - 55 * k}%)`;
}

/** Shared palette of the ordered attributes, by role: normal case · intermediate · most critical. */
export const ROLE = {normal: '#397cd2', intermediate: '#AA3377', critical: '#EE6677'};

/** Severity (values 1 killed · 2 seriously injured · 3 slightly injured). */
export const SEVERITY = [ROLE.critical, ROLE.intermediate, ROLE.normal];

/** Light conditions (values 0 daylight · 1 twilight · 2 darkness). */
export const LIGHT = [ROLE.normal, ROLE.intermediate, ROLE.critical];

/** Road surface (values 0 dry · 1 wet / damp · 2 winter-slippery). */
export const SURFACE = [ROLE.normal, ROLE.intermediate, ROLE.critical];

/** District type: blue and green (Tol bright). */
export const DISTRICT_TYPE = {city: '#397cd2', district: '#228833'};

/** Better / worse than average, 7 classes from "much less" to "much more": ColorBrewer RdBu (reversed: blue = less). */
export const DIVERGING = ['#2166ac', '#67a9cf', '#d1e5f0', '#f7f7f7', '#fddbc7', '#ef8a62', '#b2182b'];

/** Groups / comparison lines (no meaning, only "different"): Tol bright in its default order. */
export const GROUPS = ['#397cd2', '#EE6677', '#228833', '#CCBB44', '#66CCEE'];
export const GROUP_DASH = ['', '', '', '', ''];

/** "Other" category (e.g. other vehicles): Tol bright grey. */
export const OTHER = '#BBBBBB';
