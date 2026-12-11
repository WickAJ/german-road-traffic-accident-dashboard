/** Ranking page: questions about districts (cities = kreisfreie Städte, rural districts = Landkreise).
 *  D3 is loaded globally in index.html (lib/d3.min.js) and available as `window.d3`.
 *
 *  01 / Density – bubble chart: x = residents per km² (log), y = accidents per 100,000 residents and year,
 *  bubble area = population, colour = city / rural district. One bubble per district.
 *  02 / Ranking – horizontal bars: top or bottom 15 districts by rate or by share of accidents with persons killed.
 *  Both charts use the same per-district counts (districtCounts), computed once per update.
 *  03 / Rank over time – bump chart (bump.js): rank per year of the top 15, with its own controls.
 */
import {createBumpChart} from './bump.js';

export function createRankingPage(ctx) {
  const {state, current, DATA, FILTER, createFilter, toggleKreis, MONTH_STARTS, PALETTE, byId, number, setChartStatus} = ctx;
  const d3 = window.d3;
  const R = DATA.regions.kreise;

  // Colour follows the district type: two blues (shared/colors.js), two variants of the same thing.
  const TYPE_COLOR = ctx.COLORS.DISTRICT_TYPE;
  const MEASURES = {
    all: {label: 'Accidents', short: 'accidents'},
    severe: {label: 'Accidents with persons killed or seriously injured', short: 'accidents with persons killed or seriously injured'},
    fatal: {label: 'Accidents with persons killed', short: 'fatal accidents'},
  };
  let measure = 'all';
  // Ranking settings (page-local, not saved). A district is ranked only with at least MIN_CASES accidents
  // of the measured kind, otherwise single accidents would decide its position.
  const ranking = {measure: 'all', type: 'all', order: 'desc'};
  const MIN_CASES = 20, TOP = 15;
  const RANKING_MEASURES = {
    all: {count: 'all', unit: 'per 100,000 residents / year', what: 'accidents'},
    severe: {count: 'severe', unit: 'per 100,000 residents / year', what: 'accidents with persons killed or seriously injured'},
    fatal: {count: 'fatal', unit: 'per 100,000 residents / year', what: 'accidents with persons killed'},
    fatalShare: {count: 'fatal', unit: '% of accidents with persons killed', what: 'accidents with persons killed', share: true},
  };
  let lastCounts = null;

  // Zoom of the density chart (mouse wheel, drag to pan). Both axes are rescaled; bubbles keep their size and move
  // apart. The zoom survives filter and measure changes and is reset when the chart size changes.
  let densityZoom = d3?.zoomIdentity, densitySize = '';
  const DENSITY_ZOOM_MAX = 20, DENSITY_ZOOM_STEP = 1.5;  // same step as the map buttons
  const densityZoomBehavior = d3?.zoom().scaleExtent([1, DENSITY_ZOOM_MAX]).clickDistance(4)
    .on('zoom', e => { densityZoom = e.transform; if (lastCounts) drawDensity(lastCounts); });

  // Unique names, e.g. "München (city)" / "München (rural district)" (built in shared/data.js).
  const districtName = k => R.displayName[k];
  const CLICK_HINT = key => state.kreise.includes(key) ? 'Click to remove this district filter' : 'Click to filter the dashboard to this district';
  const bump = createBumpChart(ctx, {MEASURES: RANKING_MEASURES, minCases: MIN_CASES, typeColor: TYPE_COLOR, districtName, clickHint: CLICK_HINT, setWarning: (...a) => setWarning(...a)});
  const redrawRanking = () => drawRanking(lastCounts ?? districtCounts());

  /** Years covered by the selected period (selected days / 365.25), as on the map. */
  function selectedYears() {
    const s = current.scope;
    if (!s || s.empty) return 0;
    let days = 0;
    for (const m of s.months) days += Math.max(0, Math.min(s.to, MONTH_STARTS[m + 1] - 1) - Math.max(s.from, MONTH_STARTS[m]) + 1);
    return days / 365.25;
  }

  /** Accidents per district in the current selection: all, killed or seriously injured, killed.
   *  The district filter itself is ignored, so every district stays visible; selected ones are highlighted. */
  function districtCounts() {
    const n = R.keys.length, all = new Float64Array(n), severe = new Float64Array(n), fatal = new Float64Array(n);
    const filter = createFilter(), {kreis, severity} = DATA, KEEP = ~(FILTER.REGIONS|FILTER.KREISE);
    for (let i = filter.start; i < filter.end; i++) {
      if (!filter.matches(i,KEEP)) continue;
      const k = kreis[i], s = severity[i];
      all[k]++;
      if (s <= 2) severe[k]++;
      if (s === 1) fatal[k]++;
    }
    return {all, severe, fatal};
  }

  function pearson(xs, ys) {
    const mx = d3.mean(xs), my = d3.mean(ys);
    let sxy = 0, sxx = 0, syy = 0;
    xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; syy += (ys[i] - my) ** 2; });
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
  }

  function drawDensity(allCounts) {
    const host = byId('density-chart');
    if (!host) return;
    if (!d3) { host.textContent = 'D3 not found – check lib/d3.min.js'; return; }
    const width = host.clientWidth, height = host.clientHeight;
    if (width < 1 || height < 1) return;

    const years = selectedYears(), counts = allCounts[measure];
    const rows = R.keys.map((key, k) => ({
      k, key, name: districtName(k), type: R.kreisfrei[k] ? 'city' : 'district', typeLabel: R.kreisfrei[k] ? 'City' : 'Rural district',
      population: R.population[k], density: R.population[k] / R.area[k], count: counts[k],
      rate: years > 0 ? counts[k] / R.population[k] * 1e5 / years : 0,
    }));
    const total = d3.sum(rows, r => r.count);
    host.querySelector('.ranking-empty')?.remove();
    if (!total) {
      d3.select(host).selectAll('svg').remove();
      host.querySelector('.zoom-controls')?.setAttribute('hidden', '');
      densitySize = '';
      host.insertAdjacentHTML('beforeend', '<div class="ranking-empty">No accidents in the current selection for this measure.</div>');
      setChartStatus('density-status');
      byId('density-correlation').textContent = '';
      return;
    }

    // Scales. Density spans ~35 to ~4,800 residents/km², hence logarithmic. Rates start at 0.
    // x0/y0 = full view; x/y = rescaled by the current zoom.
    const margin = {top: 26, right: 18, bottom: 34, left: 46};
    const plot = [[margin.left, margin.top], [width - margin.right, height - margin.bottom]];
    const [[px0, py0], [px1, py1]] = plot;
    const x0 = d3.scaleLog().domain(d3.extent(rows, r => r.density)).nice().range([px0, px1]);
    const y0 = d3.scaleLinear().domain([0, d3.max(rows, r => r.rate)]).nice().range([py1, py0]);
    const radius = d3.scaleSqrt().domain([0, d3.max(rows, r => r.population)]).range([0, Math.max(10, Math.min(width, height) / 26)]);
    const decimals = y0.domain()[1] < 20 ? 1 : 0;
    const rateFormat = d3.format(`,.${decimals}f`);

    const svg = d3.select(host).selectAll('svg').data([null]).join('svg')
      .attr('width', width).attr('height', height).attr('role', 'group');
    if (svg.node().__zoom === undefined) svg.call(densityZoomBehavior).on('dblclick.zoom', null);
    densityZoomBehavior.extent(plot).translateExtent(plot);
    const size = `${width}x${height}`;
    if (size !== densitySize) { densitySize = size; densityZoom = d3.zoomIdentity; svg.node().__zoom = d3.zoomIdentity; }
    const x = densityZoom.rescaleX(x0), y = densityZoom.rescaleY(y0);

    // Bubbles and grid stay inside the plot area when zoomed.
    svg.selectAll('defs').data([null]).join('defs').selectAll('clipPath').data([null]).join('clipPath').attr('id', 'density-clip')
      .selectAll('rect').data([null]).join('rect').attr('x', px0).attr('y', py0).attr('width', px1 - px0).attr('height', py1 - py0);

    // Grid + axes (hairline, recessive). x ticks: round values, at least ~42 px apart.
    const [dx0, dx1] = x.domain();
    let xTicks = [20, 50, 100, 200, 500, 1000, 2000, 5000].filter(t => t >= dx0 && t <= dx1);
    if (xTicks.length < 3) xTicks = x.ticks(8);
    xTicks = xTicks.filter((t, i, all) => i === 0 || x(t) - x(all[i - 1]) >= 42);
    // Styles as on Overview: grid lines .plot-grid, tick labels .plot-label (Inter 9px); D3's own axis font
    // attributes (sans-serif, 10px) and stroke colours are removed so the CSS applies.
    const overviewAxis = g => {
      g.attr('font-family', null).attr('font-size', null);
      g.selectAll('.tick text').attr('class', 'plot-label');
      g.selectAll('.domain, .tick line').attr('stroke', null);
    };
    svg.selectAll('g.density-grid').data([null]).join('g').attr('class', 'density-grid')
      .selectAll('line').data(y.ticks(5)).join('line').attr('class', 'plot-grid')
      .attr('x1', px0).attr('x2', px1).attr('y1', d => y(d)).attr('y2', d => y(d));
    svg.selectAll('g.density-axis.x').data([null]).join('g').attr('class', 'density-axis x')
      .attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).tickValues(xTicks).tickFormat(d3.format(',~g')).tickSizeOuter(0))
      .call(overviewAxis);
    svg.selectAll('g.density-axis.y').data([null]).join('g').attr('class', 'density-axis y')
      .attr('transform', `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(',')).tickSize(0).tickPadding(6))
      .call(g => g.select('.domain').remove()).call(overviewAxis);
    svg.selectAll('text.density-axis-title.x').data([null]).join('text').attr('class', 'density-axis-title x')
      .attr('x', width - margin.right).attr('y', height - 4).attr('text-anchor', 'end')
      .text('Residents per km² (log scale) →');
    svg.selectAll('text.density-axis-title.y').data([null]).join('text').attr('class', 'density-axis-title y')
      .attr('x', margin.left - 40).attr('y', 10).attr('text-anchor', 'start')
      .text(`↑ ${MEASURES[measure].label} per 100,000 residents / year`);

    // Bubbles: largest first, so small districts stay visible on top.
    const ordered = [...rows].sort((a, b) => b.population - a.population);
    const tooltip = r => `${r.name}\n${rateFormat(r.rate)} ${MEASURES[measure].short} per 100,000 residents / year\n`
      + `${number(r.count)} ${MEASURES[measure].short} · ${number(r.population)} residents\n`
      + `${number(r.density)} residents per km² · ${r.typeLabel}\n${CLICK_HINT(r.key)}`;
    const selected = key => state.kreise.includes(key) || state.regions.includes(DATA.landNames[DATA.regions.kreise.land[DATA.kreisKeys.indexOf(key)]]), anySelected = state.kreise.length > 0 || state.regions.length > 0;
    svg.selectAll('g.density-bubbles').data([null]).join('g').attr('class', 'density-bubbles').attr('clip-path', 'url(#density-clip)')
      .selectAll('circle').data(ordered, r => r.key).join('circle')
      .attr('class', r => `density-bubble${selected(r.key) ? ' is-selected' : anySelected ? ' is-dimmed' : ''}`).attr('data-key', r => r.key)
      .attr('fill', r => TYPE_COLOR[r.type])
      .attr('r', r => Math.max(2.5, radius(r.population)))
      .attr('cx', r => x(r.density)).attr('cy', r => y(r.rate));

    // Selective direct labels among the bubbles in view, in priority order: highest rate, the two most populous
    // districts, the next highest rates; zoomed in, further districts by population. A label that would overlap
    // an earlier one is hidden (the tooltip still carries it).
    const inView = r => { const cx = x(r.density), cy = y(r.rate); return cx >= px0 && cx <= px1 && cy >= py0 && cy <= py1; };
    const visible = rows.filter(inView), bigFirst = ordered.filter(inView);
    const byRate = [...visible].sort((a, b) => b.rate - a.rate);
    const extra = densityZoom.k > 1.001 ? Math.round(6 * Math.log2(densityZoom.k)) + 4 : 0;
    const labelled = [...new Set([byRate[0], ...bigFirst.slice(0, 2), ...byRate.slice(1, 3), ...bigFirst.slice(2, 2 + extra)])].filter(Boolean);
    const offset = r => Math.max(2.5, radius(r.population)) + 3, rightSide = r => x(r.density) > width - 110;
    const kept = [];
    svg.selectAll('g.density-labels').data([null]).join('g').attr('class', 'density-labels')
      .selectAll('text').data(labelled, r => r.key).join('text')
      .attr('class', 'density-label')
      .attr('x', r => x(r.density) + (rightSide(r) ? -offset(r) : offset(r)))
      .attr('y', r => y(r.rate) + 3)
      .attr('text-anchor', r => rightSide(r) ? 'end' : 'start')
      .text(r => r.name)
      .attr('visibility', function () {
        const b = this.getBBox(), box = {x0: b.x - 2, x1: b.x + b.width + 2, y0: b.y - 1, y1: b.y + b.height + 1};
        if (kept.some(k => box.x0 < k.x1 && box.x1 > k.x0 && box.y0 < k.y1 && box.y1 > k.y0)) return 'hidden';
        kept.push(box);
        return 'visible';
      });

    // Hit areas: Voronoi cells of the bubbles in view, so the pointer only has to be closest to a bubble
    // (tooltip via data-tooltip). Wheel and drag on them reach the zoom on the svg.
    const voronoi = visible.length ? d3.Delaunay.from(visible, r => x(r.density), r => y(r.rate)).voronoi([px0, py0, px1, py1]) : null;
    svg.selectAll('g.density-hits').data([null]).join('g').attr('class', 'density-hits')
      .selectAll('path').data(visible, r => r.key).join('path')
      .attr('class', 'density-hit').attr('d', (r, i) => voronoi.renderCell(i))
      .attr('data-key', r => r.key).attr('data-tooltip', tooltip)
      .attr('aria-label', r => tooltip(r).replace(/\n/g, '; '));

    // Zoom buttons at the top right, like on the map: + / current zoom (click = reset) / −.
    let controls = host.querySelector('.zoom-controls');
    if (!controls) {
      host.insertAdjacentHTML('beforeend', '<div class="zoom-controls density-zoom-controls" aria-label="Chart zoom">'
        + '<button type="button" data-density-zoom="in" aria-label="Zoom in">+</button>'
        + '<button type="button" class="zoom-reset" data-density-zoom="reset" aria-label="Reset zoom">100%</button>'
        + '<button type="button" data-density-zoom="out" aria-label="Zoom out">−</button></div>');
      controls = host.querySelector('.zoom-controls');
    }
    controls.hidden = false;
    controls.querySelector('[data-density-zoom="in"]').disabled = densityZoom.k >= DENSITY_ZOOM_MAX - 1e-6;
    controls.querySelector('[data-density-zoom="out"]').disabled = densityZoom.k <= 1 + 1e-6;
    controls.querySelector('[data-density-zoom="reset"]').textContent = `${Math.round(densityZoom.k * 100)}%`;

    const correlation = pearson(rows.map(r => Math.log10(r.density)), rows.map(r => r.rate));
    const strength = Math.abs(correlation) < .3 ? 'hardly any' : Math.abs(correlation) < .6 ? 'a moderate' : 'a strong';
    // The location filter only highlights here (every district is shown), so the count covers all districts.
    const location = state.kreise.length > 0 || state.regions.length > 0;
    // status line below the chart, as on Overview: count left, what a click does right
    setChartStatus('density-status', 'Click a bubble to filter its district',
      `${number(total)} ${MEASURES[measure].short} in ${location ? 'all districts (location filter shown as highlight)' : 'the selection'}`);
    // the correlation sits right-aligned in the legend line above the chart
    byId('density-correlation').textContent = `Correlation with log density r = ${correlation.toFixed(2)} (${strength} ${correlation < 0 ? 'negative' : 'positive'} relationship)`;
  }

  /** Bar with a 4px rounded data end, square at the baseline. */
  function barPath(x0, y0, w, h, r = 4) {
    r = Math.max(0, Math.min(r, w, h / 2));
    return `M${x0},${y0}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}Z`;
  }

  function drawRanking(allCounts) {
    const host = byId('ranking-chart');
    if (!host || !d3) return;
    const width = host.clientWidth, height = host.clientHeight;
    if (width < 1 || height < 1) return;

    const m = RANKING_MEASURES[ranking.measure], years = selectedYears(), numerator = allCounts[m.count], all = allCounts.all;
    const candidates = R.keys.map((key, k) => ({
      k, key, name: districtName(k), type: R.kreisfrei[k] ? 'city' : 'district', typeLabel: R.kreisfrei[k] ? 'City' : 'Rural district',
      count: numerator[k], total: all[k], population: R.population[k],
      value: m.share ? (all[k] ? numerator[k] / all[k] * 100 : 0) : (years > 0 ? numerator[k] / R.population[k] * 1e5 / years : 0),
    })).filter(r => ranking.type === 'all' || r.type === ranking.type);
    const eligible = candidates.filter(r => r.count >= MIN_CASES);
    const sorted = eligible.sort((a, b) => ranking.order === 'desc' ? b.value - a.value : a.value - b.value);
    const rows = sorted.slice(0, TOP).map((r, i) => ({...r, rank: i + 1}));

    host.querySelector('.ranking-empty')?.remove();
    const typeText = {all: 'districts', city: 'cities', district: 'rural districts'}[ranking.type];
    // Warning button at the top right: only when districts are left out because of too few cases.
    const excluded = candidates.length - eligible.length;
    setWarning('ranking-warning', excluded > 0 && `<b>${number(excluded)} of ${number(candidates.length)} ${typeText} are not ranked.</b><br>`
      + `Those districts have fewer than ${MIN_CASES} ${m.what} in the current selection, making them highly susceptible to significant change in response to population shifts or single accidents. Select a longer timeframe or fewer filters to get more stable results.<br>`
      //+ `Ranked: ${number(eligible.length)}. A broader selection (longer period, fewer filters) includes more districts.`
      );
    if (!rows.length) {
      d3.select(host).selectAll('svg').remove();
      host.insertAdjacentHTML('beforeend', `<div class="ranking-empty">No ${typeText} with at least ${MIN_CASES} ${m.what} in the current selection.</div>`);
      byId('ranking-caption').textContent = '';
      setChartStatus('ranking-status');
      return;
    }

    const valueFormat = m.share ? d3.format('.2f') : d3.format(d3.max(rows, r => r.value) < 20 ? ',.1f' : ',.0f');
    const valueText = r => m.share ? `${valueFormat(r.value)}%` : valueFormat(r.value);

    // Layout: rank | name | bar | value. Name column sized to the longest visible name.
    const svg = d3.select(host).selectAll('svg').data([null]).join('svg').attr('width', width).attr('height', height).attr('role', 'list');
    const measureText = svg.selectAll('text.ranking-measure-probe').data([null]).join('text').attr('class', 'ranking-name ranking-measure-probe').attr('visibility', 'hidden');
    const nameWidth = Math.min(width * .45, d3.max(rows, r => measureText.text(r.name).node().getComputedTextLength()) + 4);
    const rankWidth = 20, valueWidth = 48, left = rankWidth + nameWidth + 6, right = width - valueWidth;
    const y = d3.scaleBand().domain(rows.map(r => r.key)).range([2, Math.min(height, rows.length * 26 + 2)]).paddingInner(.3);
    const barHeight = Math.min(18, y.bandwidth());
    const x = d3.scaleLinear().domain([0, d3.max(rows, r => r.value)]).range([0, Math.max(10, right - left - 6)]);

    const tooltip = r => `${r.rank}. ${r.name}\n${valueText(r)} ${m.share ? '' : m.what + ' '}${m.unit}\n`
      + `${number(r.count)} ${m.what}${m.share ? ` of ${number(r.total)} accidents` : ''} · ${number(r.population)} residents\n${r.typeLabel}\n${CLICK_HINT(r.key)}`;
    const anySelected = state.kreise.length > 0 || state.regions.length > 0;
    const selected = key => state.kreise.includes(key) || state.regions.includes(DATA.landNames[DATA.regions.kreise.land[DATA.kreisKeys.indexOf(key)]]);

    const row = svg.selectAll('g.ranking-row').data(rows, r => r.key).join(enter => {
      const g = enter.append('g').attr('class', 'ranking-row').attr('role', 'listitem');
      g.append('rect').attr('class', 'ranking-row-hit');
      g.append('text').attr('class', 'ranking-rank').attr('text-anchor', 'end');
      g.append('text').attr('class', 'ranking-name');
      g.append('path').attr('class', 'ranking-bar');
      g.append('text').attr('class', 'ranking-value');
      return g;
    });
    row.attr('transform', r => `translate(0,${y(r.key)})`).attr('data-key', r => r.key)
      .classed('is-selected', r => selected(r.key)).classed('is-dimmed', r => anySelected && !selected(r.key))
      .attr('data-tooltip', tooltip).attr('aria-label', r => tooltip(r).replace(/\n/g, '; '));
    // The whole row is the hover target, not only the painted bar.
    row.select('.ranking-row-hit').attr('x', 0).attr('y', -(y.step() - y.bandwidth()) / 2).attr('width', width).attr('height', y.step());
    row.select('.ranking-rank').attr('x', rankWidth - 4).attr('y', y.bandwidth() / 2 + 3.5).text(r => r.rank);
    row.select('.ranking-name').attr('x', rankWidth).attr('y', y.bandwidth() / 2 + 3.5).text(r => r.name);
    row.select('.ranking-bar').attr('fill', r => TYPE_COLOR[r.type])
      .attr('d', r => barPath(left, (y.bandwidth() - barHeight) / 2, Math.max(1, x(r.value)), barHeight));
    row.select('.ranking-value').attr('x', r => left + Math.max(1, x(r.value)) + 5).attr('y', y.bandwidth() / 2 + 3.5).text(valueText);

    // above the bars: which districts; below, left in the status line: the unit of the values (too long for one line above)
    byId('ranking-caption').textContent = `${ranking.order === 'desc' ? 'Highest' : 'Lowest'} ${rows.length} of ${eligible.length} ${typeText}`;
    setChartStatus('ranking-status', 'Click a bar to filter', m.share ? '% of accidents in the selection' : `${m.what} ${m.unit}`);
  }

  /** Show the warning button (round "!" at the top right) with this text, or hide it (text false). */
  function setWarning(id, html) {
    const warning = byId(id);
    if (!warning) return;
    warning.hidden = !html;
    if (!html) warning.open = false;
    else byId(`${id}-text`).innerHTML = html;
  }

  function highlight(key) {
    if (!d3) return;
    d3.select(byId('density-chart')).selectAll('circle.density-bubble').classed('is-hovered', function () { return this.dataset.key === key; });
    d3.select(byId('ranking-chart')).selectAll('g.ranking-row').classed('is-hovered', function () { return this.dataset.key === key; });
    bump.highlight(key);
  }

  function init() {
    bump.init();
    document.querySelectorAll('#ranking-page [data-district-key]').forEach(i => { i.style.background = TYPE_COLOR[i.dataset.districtKey]; });
    byId('ranking-page').addEventListener('click', e => {
      const zoomButton = e.target.closest('[data-density-zoom]');
      if (zoomButton) {
        const svg = byId('density-chart').querySelector('svg'), action = zoomButton.dataset.densityZoom;
        if (svg) d3.select(svg).call(...(action === 'reset' ? [densityZoomBehavior.transform, d3.zoomIdentity]
          : [densityZoomBehavior.scaleBy, action === 'in' ? DENSITY_ZOOM_STEP : 1 / DENSITY_ZOOM_STEP]));
        return;
      }
      // Click a bubble or a ranking row: filter the whole dashboard to this district (click again to remove).
      const mark = e.target.closest('.density-hit, .ranking-row, .bump-district');
      if (mark) { toggleKreis(mark.dataset.key); return; }
      const type = e.target.closest('[data-ranking-type]');
      if (type) {
        ranking.type = type.dataset.rankingType; syncControls(); redrawRanking();
        return;
      }
  
      const order = e.target.closest('[data-ranking-order]');
      if (order) {
        ranking.order = ranking.order === 'desc' ? 'asc' : 'desc'; syncControls(); redrawRanking();
        // The shared tooltip only reads data-tooltip when the mouse moves: show the new text right away.
        const tip = byId('tooltip');
        if (!tip.hidden) tip.textContent = order.dataset.tooltip;
      }
    });
    byId('density-measure').addEventListener('change', e => { measure = e.target.value; drawDensity(lastCounts ?? districtCounts()); });
    byId('ranking-measure').addEventListener('change', e => { ranking.measure = e.target.value; redrawRanking(); });
    for (const [id, selector] of [['density-chart', '.density-hit'], ['ranking-chart', '.ranking-row'], ['bump-chart', '.bump-district']]) {
      const chart = byId(id);
      chart.addEventListener('pointerover', e => { const mark = e.target.closest(selector); if (mark) highlight(mark.dataset.key); });
      chart.addEventListener('pointerleave', () => highlight(null));
    }
  }

  function syncControls() {
    const densitySelect = byId('density-measure');
    if (densitySelect) densitySelect.value = measure;
    document.querySelectorAll('#ranking-page [data-ranking-type]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rankingType === ranking.type)));
    // Order button: the dark arrow shows the direction; label and tooltip name the current order and the next one.
    document.querySelectorAll('#ranking-page [data-ranking-order]').forEach(b => {
      const desc = ranking.order === 'desc';
      b.classList.toggle('is-asc', !desc);
      b.setAttribute('aria-label', desc ? 'Showing highest first; switch to lowest first' : 'Showing lowest first; switch to highest first');
      b.dataset.tooltip = desc ? 'Highest first\nClick for lowest first' : 'Lowest first\nClick for highest first';
    });
    const select = byId('ranking-measure');
    if (select) select.value = ranking.measure;
    document.querySelectorAll('#ranking-page [data-ranking-measure]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rankingMeasure === ranking.measure)));
  }

  function render() {
    if (state.page !== 'ranking') return;
    lastCounts = districtCounts();
    // The captions below the charts are filled while drawing; on the first draw they are still empty, so the charts
    // measure too much height and would reach into the legend. If drawing changed the chart sizes, draw once more.
    const sizes = () => ['density-chart', 'ranking-chart'].map(id => byId(id)?.clientHeight).join();
    const before = sizes();
    drawDensity(lastCounts);
    drawRanking(lastCounts);
    if (sizes() !== before) { drawDensity(lastCounts); drawRanking(lastCounts); }
    bump.draw();
  }

  return {init, syncControls, render};
}
