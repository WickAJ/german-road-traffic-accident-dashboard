import {effectiveSelections} from '../../shared/filter-groups.js';
/** Ranking page, 03 / Rank over time – bump chart: are the same districts at the top every year?
 *
 *  One line per district: its rank in each complete year of the selected period. Shown are the top 15 of the
 *  last year and, in addition, every district selected as a filter. Own controls (view): measure, district type,
 *  highest or lowest first. Only measures frequent enough for a ranking per year are offered (accidents, killed or
 *  seriously injured); accidents with persons killed reach minCases per year in only a handful of districts.
 *  Per year, a district is ranked only with at least minCases accidents of the measured kind (as in the ranking).
 *  Ranks below RANK_LIMIT are drawn on the bottom line ("> 30").
 *  All shared filters apply except the location filters (every district is ranked) and the year and month
 *  selections (the chart shows the years itself); weekday, hour and calendar-month filters apply to every year alike.
 */
export function createBumpChart(ctx, page) {
  const {state, DATA, FILTER, DATES, byId, number, createFilter, revision, setChartStatus} = ctx;
  const {MEASURES, minCases, typeColor, districtName, clickHint, setWarning} = page;
  // Page-local settings of this chart, independent of the ranking above.
  const DEFAULTS = {measure: 'all', type: 'all', order: 'desc'};
  const view = {...DEFAULTS};
  const d3 = window.d3;
  const R = DATA.regions.kreise;
  // RANK_LIMIT 30 with a chart height of about 350 px gives every rank ~10.5 px, enough for LABEL_GAP:
  // the end labels then sit next to their points instead of being pushed down.
  const TOP = 15, RANK_LIMIT = 30, LABEL_GAP = 10;
  const MARGIN = {top: 22, right: 190, bottom: 12, left: 34};
  let cache = null, cacheKey = '';

  const dayOf = date => DATES.indexOf(date);
  const firstYear = +DATES[0].slice(0, 4), lastYear = +DATES.at(-1).slice(0, 4);

  /** Complete calendar years inside the selected date range. */
  function completeYears() {
    return d3.range(firstYear, lastYear + 1).filter(y => Array.from({length:dayOf(`${y}-12-31`)-dayOf(`${y}-01-01`)+1},(_,i)=>dayOf(`${y}-01-01`)+i).every(d=>effectiveSelections(state,DATES.length-1).some(s=>s.from<=d&&s.to>=d)));
  }

  /** Accidents per district and year: all, killed or seriously injured, killed. */
  function counts() {
    const key = `${revision()}`;
    if (key === cacheKey) return cache;
    const n = R.keys.length, years = lastYear - firstYear + 1;
    const all = new Float64Array(n * years), severe = new Float64Array(n * years), fatal = new Float64Array(n * years);
    const yearOfDay = Int16Array.from(DATES, date => +date.slice(0, 4) - firstYear);
    const filter = createFilter(), {kreis, severity, day} = DATA;
    const KEEP = ~(FILTER.REGIONS | FILTER.KREISE | FILTER.YEARS | FILTER.TIME);
    for (let i = filter.start; i < filter.end; i++) {
      if (!filter.matches(i,KEEP)) continue;
      const at = kreis[i] * years + yearOfDay[day[i]], s = severity[i];
      all[at]++;
      if (s <= 2) severe[at]++;
      if (s === 1) fatal[at]++;
    }
    cacheKey = key;
    cache = {all, severe, fatal, years};
    return cache;
  }

  /** Ranks per year for the current ranking settings: [{year, ranks: Map(k → {rank, value, count, total}), eligible}]. */
  function ranksPerYear(years) {
    const c = counts(), m = MEASURES[view.measure], numerator = c[m.count];
    const candidates = d3.range(R.keys.length).filter(k => view.type === 'all' || (R.kreisfrei[k] ? 'city' : 'district') === view.type);
    return years.map(year => {
      const y = year - firstYear;
      const rows = candidates.map(k => {
        const count = numerator[k * c.years + y], total = c.all[k * c.years + y];
        return {k, count, total, value: m.share ? (total ? count / total * 100 : 0) : count / R.population[k] * 1e5};
      }).filter(r => r.count >= minCases);
      rows.sort((a, b) => view.order === 'desc' ? b.value - a.value : a.value - b.value);
      return {year, eligible: rows.length, candidates: candidates.length, ranks: new Map(rows.map((r, i) => [r.k, {...r, rank: i + 1}]))};
    });
  }

  function draw() {
    const host = byId('bump-chart');
    if (!host || !d3 || state.page !== 'ranking') return;
    const width = host.clientWidth, height = host.clientHeight;
    if (width < 1 || height < 1) return;
    const m = MEASURES[view.measure], years = completeYears();
    const typeText = {all: 'districts', city: 'cities', district: 'rural districts'}[view.type];

    host.querySelector('.ranking-empty')?.remove();
    const empty = text => {
      d3.select(host).selectAll('svg').remove();
      host.insertAdjacentHTML('beforeend', `<div class="ranking-empty">${text}</div>`);
      byId('bump-caption').textContent = '';
      setChartStatus('bump-status');
    };
    if (years.length < 2) { setWarning('bump-warning', false); empty('Select a period with at least two complete calendar years to compare ranks.'); return; }
    const perYear = ranksPerYear(years), last = perYear.at(-1);
    // Warning button at the top right: only when districts are left out in some year because of too few cases.
    const worst = d3.least(perYear, p => p.eligible), missing = worst.candidates - worst.eligible;
    const years_ = perYear.filter(p => p.eligible < p.candidates).map(p => p.year);
    setWarning('bump-warning', missing > 0 && `<b>In ${years_.length === perYear.length ? 'every year' : years_.join(', ')}, some ${typeText} are not ranked.</b><br>`
      //+ `They have fewer than ${minCases} ${m.what} in that year. With so few cases, chance alone shifts a rate by more than ±40 %, so their rank would mostly be luck. Their lines have a gap there.<br>`
      + `Those districts have fewer than ${minCases} ${m.what} in the current selection, making them highly susceptible to significant change in response to population shifts or single accidents.
        If this applies to only individual years, a district appears as unconnected dot. Select a longer timeframe or fewer filters to get more stable results.<br>`
      + `Fewest ranked: ${number(worst.eligible)} of ${number(worst.candidates)} in ${worst.year}.`);
    // Too few ranked districts in a year (e.g. accidents with persons killed: often only a handful reach minCases):
    // a rank over time would mostly show chance, so the chart is not drawn.
    const fewest = d3.least(perYear, p => p.eligible);
    if (fewest.eligible < TOP) {
      empty(`In ${fewest.year} only ${fewest.eligible} ${typeText} have at least ${minCases} ${m.what}, too few for a ranking per year. Use a broader selection (fewer shared filters)${view.measure === 'all' ? '' : ' or “All accidents”'}.`);
      return;
    }

    // Selected = district selected as a filter, or inside a selected state (as in the bubble chart and the ranking).
    const isSelected = k => state.kreise.includes(R.keys[k]) || state.regions.includes(DATA.landNames[R.land[k]]);
    // Lines: top 15 of the last year, plus districts selected as a filter (if they are ranked in any year).
    const top = [...last.ranks.values()].filter(r => r.rank <= TOP).map(r => r.k);
    const extra = state.kreise.map(key => R.keys.indexOf(key)).filter(k => k >= 0 && !top.includes(k) && perYear.some(p => p.ranks.has(k)));
    const lines = [...top, ...extra].map(k => ({
      k, key: R.keys[k], name: districtName(k), type: R.kreisfrei[k] ? 'city' : 'district', selected: isSelected(k),
      points: perYear.map(p => ({year: p.year, eligible: p.eligible, ...(p.ranks.get(k) || {rank: null})})),
    }));
    const maxRank = Math.min(RANK_LIMIT, Math.max(TOP, d3.max(lines, l => d3.max(l.points, p => p.rank ?? 0))));
    const shown = rank => Math.min(rank, maxRank + 1);   // ranks beyond the limit sit on the bottom line

    const narrow = width < 640, right = narrow ? 130 : MARGIN.right;
    const x = d3.scalePoint(years, [MARGIN.left + 10, width - right]);
    const y = d3.scaleLinear([1, maxRank + 1], [MARGIN.top, height - MARGIN.bottom]);
    const svg = d3.select(host).selectAll('svg').data([null]).join('svg').attr('width', width).attr('height', height)
      .attr('role', 'img').attr('aria-label', `Rank of the top ${TOP} ${typeText} per year`);
    const layer = name => svg.selectAll(`g.${name}`).data([null]).join('g').attr('class', name);

    // Grid: one line per year, rank ticks on the left, the "below" line at the bottom.
    const grid = layer('bump-grid');
    grid.selectAll('line.bump-year').data(years).join('line').attr('class', 'bump-year')
      .attr('x1', x).attr('x2', x).attr('y1', MARGIN.top - 6).attr('y2', height - MARGIN.bottom);
    grid.selectAll('text.bump-year-label').data(years).join('text').attr('class', 'bump-year-label plot-label')
      .attr('x', x).attr('y', 11).attr('text-anchor', 'middle').text(String);
    // The last rank itself is left out when the "> 30" line sits right below it.
    const ticks = [1, 5, 10, 15, 20, 25, 30].filter(t => t <= maxRank && !(maxRank >= RANK_LIMIT && t === RANK_LIMIT));
    grid.selectAll('text.bump-rank').data(ticks).join('text').attr('class', 'bump-rank plot-label')
      .attr('x', MARGIN.left - 4).attr('y', t => y(t) + 3).attr('text-anchor', 'end').text(t => t);
    const below = maxRank < RANK_LIMIT ? [] : [maxRank + 1];
    grid.selectAll('line.bump-below').data(below).join('line').attr('class', 'bump-below')
      .attr('x1', MARGIN.left).attr('x2', width - right).attr('y1', y).attr('y2', y);
    grid.selectAll('text.bump-below-label').data(below).join('text').attr('class', 'bump-below-label plot-label')
      .attr('x', MARGIN.left - 4).attr('y', r => y(r) + 3).attr('text-anchor', 'end').text(`> ${RANK_LIMIT}`);

    // One group per district: line (gaps where not ranked), dots, label at the end.
    const anySelected = state.kreise.length > 0 || state.regions.length > 0;
    const tooltip = (l, p) => p.rank === null
      ? `${l.name} · ${p.year}\nNot ranked: fewer than ${minCases} ${m.what}`
      : `${l.name} · ${p.year}\nRank ${p.rank} of ${p.eligible} ${typeText}\n`
        + `${m.share ? `${p.value.toFixed(2)}% with persons killed (${number(p.count)} of ${number(p.total)})` : `${number(p.value)} ${m.what} ${m.unit} (${number(p.count)})`}\n${clickHint(l.key)}`;
    const line = d3.line().defined(p => p.rank !== null).x(p => x(p.year)).y(p => y(shown(p.rank)));
    const groups = layer('bump-lines').selectAll('g.bump-district').data(lines, l => l.key).join(enter => {
      const g = enter.append('g').attr('class', 'bump-district');
      g.append('path').attr('class', 'bump-line-hit');
      g.append('path').attr('class', 'bump-line');
      g.append('g').attr('class', 'bump-dots');
      g.append('text').attr('class', 'bump-label');
      return g;
    });
    groups.attr('data-key', l => l.key).classed('is-selected', l => l.selected).classed('is-dimmed', l => anySelected && !l.selected)
      .style('--line', l => typeColor[l.type]);
    groups.select('.bump-line').attr('d', l => line(l.points));
    // Line tooltip: the segment under the mouse, from one year to the next ("2022 → 2023: rank 3 → 1").
    // Set on pointermove, before the shared tooltip in app.js reads data-tooltip (it listens on the document).
    const valueText = p => m.share ? `${p.value.toFixed(2)}%` : number(p.value);
    const transition = (l, a, b) => {
      if (a.rank === null || b.rank === null) return tooltip(l, a.rank === null ? b : a);
      return `${l.name} · ${a.year} → ${b.year}\nRank ${a.rank} → ${b.rank} of ${b.eligible} ${typeText}\n`
        + `${valueText(a)} → ${valueText(b)} ${m.share ? 'with persons killed' : `${m.what} ${m.unit}`}\n${clickHint(l.key)}`;
    };
    groups.select('.bump-line-hit').attr('d', l => line(l.points)).attr('data-tooltip', l => tooltip(l, l.points.at(-1)))
      .on('pointermove', function (event, l) {
        const [mx] = d3.pointer(event, svg.node());
        const i = Math.max(0, Math.min(years.length - 2, d3.bisectRight(years.map(x), mx) - 1));
        this.dataset.tooltip = transition(l, l.points[i], l.points[i + 1]);
      });
    groups.select('.bump-dots').selectAll('circle').data(l => l.points.filter(p => p.rank !== null).map(p => ({l, p}))).join('circle')
      .attr('cx', d => x(d.p.year)).attr('cy', d => y(shown(d.p.rank))).attr('r', 4)
      .attr('data-tooltip', d => tooltip(d.l, d.p));

    // End labels "rank · name", moved apart where they would overlap (at least LABEL_GAP).
    const ends = lines.map(l => {
      const p = l.points.at(-1);
      return {l, y: y(shown(p.rank ?? maxRank + 1)), text: `${p.rank === null ? '–' : p.rank > maxRank ? `${p.rank}` : p.rank} · ${l.name}`};
    }).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + LABEL_GAP);
    const overflow = ends.length ? ends.at(-1).y - (height - 4) : 0;
    if (overflow > 0) ends.forEach(e => { e.y -= overflow; });
    for (let i = ends.length - 2; i >= 0; i--) ends[i].y = Math.min(ends[i].y, ends[i + 1].y - LABEL_GAP);
    const labelAt = new Map(ends.map(e => [e.l.key, e]));
    const maxChars = Math.floor((right - 14) / 5);
    groups.select('.bump-label').attr('x', width - right + 10).attr('y', l => labelAt.get(l.key).y + 3)
      .text(l => { const t = labelAt.get(l.key).text; return t.length > maxChars ? t.slice(0, maxChars - 1) + '…' : t; })
      .attr('data-tooltip', l => tooltip(l, l.points.at(-1)));

    // Reading aid: how many of the top 15 in the last year were already in the top 15 in the first year.
    const first = perYear[0], stayed = top.filter(k => (first.ranks.get(k)?.rank ?? Infinity) <= TOP).length;
    byId('bump-caption').textContent = `${stayed} of the top ${top.length} in ${last.year} were already in the top ${TOP} in ${first.year}`
      + ` · ranks among ${typeText} with at least ${minCases} ${m.what} per year`;
    setChartStatus('bump-status', 'Click a line or dot to filter its district');
  }

  function syncControls() {
    const panel = byId('bump-panel');
    if (!panel) return;
    const select = byId('bump-measure');
    if (select) select.value = view.measure;
    panel.querySelectorAll('[data-bump-type]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.bumpType === view.type)));
    panel.querySelectorAll('[data-bump-order]').forEach(b => {
      const desc = view.order === 'desc';
      b.classList.toggle('is-asc', !desc);
      b.setAttribute('aria-label', desc ? 'Showing highest first; switch to lowest first' : 'Showing lowest first; switch to highest first');
      b.dataset.tooltip = desc ? 'Highest first\nClick for lowest first' : 'Lowest first\nClick for highest first';
    });
  }

  function init() {
    byId('bump-panel')?.addEventListener('click', e => {
      const type = e.target.closest('[data-bump-type]'), order = e.target.closest('[data-bump-order]');
      if (type) view.type = type.dataset.bumpType;
      else if (order) view.order = view.order === 'desc' ? 'asc' : 'desc';
      else return;
      syncControls(); draw();
      // The shared tooltip only reads data-tooltip when the mouse moves: show the new text of the order button now.
      const tip = byId('tooltip');
      if (order && !tip.hidden) tip.textContent = order.dataset.tooltip;
    });
    byId('bump-measure')?.addEventListener('change', e => { view.measure = e.target.value; syncControls(); draw(); });
    syncControls();
  }

  function highlight(key) {
    d3?.select(byId('bump-chart')).selectAll('g.bump-district').classed('is-hovered', function () { return this.dataset.key === key; });
  }

  return {init, draw, highlight};
}
