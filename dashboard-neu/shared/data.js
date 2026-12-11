import {advancedGroups} from './advanced-filter.js';
import {commonSelection} from './filter-editor.js';
/**
 * Accident data in column form (written by build_bin.py) and the shared filter.
 *
 * Every column is a typed array with one value per accident; accident i is position i in every
 * column and in the coordinates. Accidents are sorted by day, so a date range is one block
 * [dayStart[from], dayStart[to + 1]).
 *
 * Filtering: createFilter(data,state).matches(i,keep) evaluates complete selections,
 * combined with OR. A context chart omits its dimension from keep, e.g.
 * matches(i, ~(FILTER.REGIONS | FILTER.KREISE)). Calendar ranges are branch-local;
 * start/end bound the union of their ranges.

 */

import {effectiveSelections} from './filter-groups.js';
import {specialMask} from './special-events.js';

export const FILTER = {
  RANGE: 1 << 13,      // calendar range, local to each OR group
  SPECIAL: 1 << 12,     // state.special: union of confirmed event dates/locations
  YEARS: 1 << 0,        // state.years
  REGIONS: 1 << 1,      // state.regions (federal states)
  TIME: 1 << 2,         // state.months and state.time (selected periods)
  COMBINATIONS: 1 << 3, // state.combinations (exact vehicle combinations)
  WEEKDAY: 1 << 4,      // state.cycles.weekday
  MONTH: 1 << 5,        // state.cycles.month (calendar month, any year)
  HOUR: 1 << 6,         // state.cycles.hour
  LIGHT: 1 << 7,        // state.filters.light
  SEVERITY: 1 << 8,     // state.filters.severity
  SURFACE: 1 << 9,      // state.filters.surface
  VEHICLES: 1 << 10,    // state.filters.vehicles (at least one of the selected modes)
  KREISE: 1 << 11,      // state.kreise (districts, 5-digit keys)
};

const ARRAYS = {uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array};

async function fetchOk(url, kind) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Accident data unavailable: ${url} (${response.status})`);
  return kind === 'json' ? response.json() : response.arrayBuffer();
}

/** Population and area per state and district (data/regions.json), aligned with the accident indices:
 *  kreise.population[k] belongs to accidents with kreis === k, laender.population[l] to land === l. */
function alignRegions(regions, meta) {
  const kreisKeys = meta.kreise, landKeys = meta.laender;
  const missing = kreisKeys.filter(k => !regions.kreise[k]).concat(landKeys.filter(k => !regions.laender[k]));
  if (missing.length) throw new Error(`regions.json lacks keys used by the accident data: ${missing.slice(0, 5).join(', ')}`);
  const pick = (keys, table, field, Type) => Type.from(keys, k => table[k][field]);
  // Unique display names: "München" is a city and a Landkreis (also Kassel, Rosenheim, Oldenburg /
  // "Oldenburg (Oldb)" …), so shared names get "(city)" or "(rural district)"; suffixes in brackets are ignored.
  const baseName = label => label.replace(/\s*\(.*\)$/, '');
  const nameCount = new Map();
  for (const k of kreisKeys) { const b = baseName(regions.kreise[k].label); nameCount.set(b, (nameCount.get(b) || 0) + 1); }
  const displayName = kreisKeys.map(k => {
    const {label, kreisfrei} = regions.kreise[k];
    return nameCount.get(baseName(label)) > 1 ? `${label} (${kreisfrei ? 'city' : 'rural district'})` : label;
  });
  return {
    meta: regions.meta,                                   // source, reference date (31.12.2024), Zensus 2022 basis
    kreise: {
      keys: kreisKeys,
      name: kreisKeys.map(k => regions.kreise[k].name),   // e.g. "München, Landeshauptstadt"
      label: kreisKeys.map(k => regions.kreise[k].label), // e.g. "München"
      displayName,                                        // unique, e.g. "München (city)", "München (rural district)"
      type: kreisKeys.map(k => regions.kreise[k].type),
      kreisfrei: kreisKeys.map(k => regions.kreise[k].kreisfrei),
      land: Uint8Array.from(kreisKeys, k => landKeys.indexOf(regions.kreise[k].land)),
      population: pick(kreisKeys, regions.kreise, 'population', Uint32Array),
      area: pick(kreisKeys, regions.kreise, 'area_km2', Float64Array),
    },
    laender: {
      keys: landKeys,
      name: landKeys.map(k => regions.laender[k].name),
      population: pick(landKeys, regions.laender, 'population', Uint32Array),
      area: pick(landKeys, regions.laender, 'area_km2', Float64Array),
    },
  };
}

/** Load data/accidents.json + accidents.bin + regions.json once. Coordinates are loaded on first use (map). */
export async function loadAccidents(base) {
  const [meta, regionsFile] = await Promise.all([
    fetchOk(new URL('accidents.json', base), 'json'), fetchOk(new URL('regions.json', base), 'json')]);
  const buffer = await fetchOk(new URL(meta.files.accidents, base), 'buffer');
  const regions = alignRegions(regionsFile, meta);
  const count = meta.count;
  const columns = Object.fromEntries(Object.entries(meta.columns).map(([name, column]) =>
    [name, new ARRAYS[column.type](buffer, column.offset, count)]));

  const days = meta.days.count, first = new Date(meta.days.first + 'T00:00:00Z');
  const dates = Array.from({length: days}, (_, d) => new Date(first.getTime() + d * 86400000).toISOString().slice(0, 10));
  const firstYear = first.getUTCFullYear();
  const monthByDay = dates.map(date => (+date.slice(0, 4) - firstYear) * 12 + +date.slice(5, 7) - 1);

  // dayStart[d] = index of the first accident on day d (rows are sorted by day).
  const dayStart = new Uint32Array(days + 1);
  for (let i = 0; i < count; i++) dayStart[columns.day[i] + 1]++;
  for (let d = 0; d < days; d++) dayStart[d + 1] += dayStart[d];
  for (let i = 1; i < count; i++) if (columns.day[i] < columns.day[i - 1]) throw new Error('Accident data must be sorted by day');

  let coords = null;
  function loadCoords() {
    coords ??= fetchOk(new URL(meta.files.coords, base), 'buffer').then(b => ({
      lon: new Float32Array(b, meta.coords.lon.offset, count),
      lat: new Float32Array(b, meta.coords.lat.offset, count),
    })).catch(error => { coords = null; throw error; });
    return coords;
  }

  return {meta, count, ...columns, dates, monthByDay, dayStart, regions,
    landKeys: meta.laender, landNames: meta.laender_names, kreisKeys: meta.kreise, loadCoords};
}

/** Lookup table: bit for every value v in 0 … size-1 that `fails(v)` rejects. */
function table(size, bit, fails) {
  const out = new Uint16Array(size);
  for (let v = 0; v < size; v++) if (fails(v)) out[v] = bit;
  return out;
}

/** Shared filter for the current state. Same rules as the former matches() in app.js:
 *  OR within one dimension, AND between dimensions. Location combines states OR districts;
 *  vehicles combines broad involvement OR exact combinations. Ignore both bits to facet either dimension. */
function createSingleFilter(data, state) {
  const f = state.filters, days = data.dates.length, firstYear = +data.dates[0].slice(0, 4);
  const dayBits = new Uint16Array(days);
  for (let d = 0; d < days; d++) {
    const month = data.monthByDay[d];
    let bits = d < state.from || d > state.to ? FILTER.RANGE : 0;
    if (state.years.length && !state.years.includes(firstYear + Math.floor(month / 12))) bits |= FILTER.YEARS;
    if (state.months.length && !state.months.includes(month)) bits |= FILTER.TIME;
    if (state.time && (d < state.time.start || d > state.time.end)) bits |= FILTER.TIME;
    if (state.cycles.month.length && !state.cycles.month.includes(month % 12)) bits |= FILTER.MONTH;
    dayBits[d] = bits;
  }
  // Federal states and districts form one OR dimension.
  const kreise = state.kreise || [];
  const locationActive = state.regions.length || kreise.length;
  const locationBits = table(data.kreisKeys.length, FILTER.REGIONS | FILTER.KREISE, k => locationActive
    && !kreise.includes(data.kreisKeys[k])
    && !state.regions.includes(data.landNames[data.regions.kreise.land[k]]));
  const vehicleBits = new Uint16Array(64);
  for (let m = 0; m < 64; m++) {
    if ((state.combinations.length || f.vehicles.length)
      && !state.combinations.includes(m) && !f.vehicles.some(v => m & v))
      vehicleBits[m] = FILTER.COMBINATIONS | FILTER.VEHICLES;
  }
  const severityBits = table(4, FILTER.SEVERITY, v => f.severity.length && !f.severity.includes(v));
  const lightBits = table(3, FILTER.LIGHT, v => f.light.length && !f.light.includes(v));
  const surfaceBits = table(3, FILTER.SURFACE, v => f.surface.length && !f.surface.includes(v));
  const hourBits = table(24, FILTER.HOUR, v => state.cycles.hour.length && !state.cycles.hour.includes(v));
  const weekdayBits = table(7, FILTER.WEEKDAY, v => state.cycles.weekday.length && !state.cycles.weekday.includes(v));

  const special = specialMask(data, state.special), districtCount = data.kreisKeys.length;
  const {day, land, kreis, vehicles, severity, light, surface, hour, weekday} = data;
  const from = Math.max(0, state.from), to = Math.min(days - 1, state.to);
  return {
    start: from <= to ? data.dayStart[from] : 0,
    end: from <= to ? data.dayStart[to + 1] : 0,
    fail: i => dayBits[day[i]] | locationBits[kreis[i]] | vehicleBits[vehicles[i]] | severityBits[severity[i]]
      | lightBits[light[i]] | surfaceBits[surface[i]] | hourBits[hour[i]] | weekdayBits[weekday[i]] | (special && !special[day[i] * districtCount + kreis[i]] ? FILTER.SPECIAL : 0),
  };
}

/** Evaluate each complete branch, then OR the results. Failure masks cannot be
 * ANDed across branches: different rejected categories would create false matches.
 * `keep` lets context charts omit their own dimension independently in each branch. */
export function createFilter(data,state){
  const branches=effectiveSelections(state,data.dates.length-1).map(s=>createSingleFilter(data,s));
  const common=createSingleFilter(data,commonSelection(state.commonFilters,data.dates.length-1));
  const advanced=state.advancedFilter,advancedCommon=advanced?createSingleFilter(data,advanced.common):null,advancedBranches=advanced?advancedGroups(advanced,data.dates.length-1).map(s=>createSingleFilter(data,s)):[];
  const advancedMatches=i=>!advanced||(advancedCommon.fail(i)===0&&advancedBranches.some(f=>f.fail(i)===0));
  const matches=(i,keep=-1)=>advancedMatches(i)&&(common.fail(i)&keep)===0&&branches.some(f=>(f.fail(i)&keep)===0);
  return {start:Math.min(...branches.map(f=>f.start)),end:Math.max(...branches.map(f=>f.end)),matches,
    // Legacy full-match callers may inspect zero/nonzero; faceting must use matches(i,keep).
    fail:!advanced&&branches.length===1?i=>branches[0].fail(i)|common.fail(i):i=>matches(i)?0:0xffff};
}
