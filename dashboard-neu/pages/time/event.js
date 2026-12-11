/** Event check (Time & categories page): did a period (holiday, event, measure) change the number of accidents?
 *
 *  The selected period ("event") is shown with a few weeks before and after. The comparison is not the long-term
 *  average but the expected number of accidents on each day, estimated from the surrounding weeks only:
 *    expected(day) = trend(day) × weekday factor(day)
 *  - weekday factors: mean of each weekday in the surrounding weeks / mean of all surrounding days.
 *    Public holidays in the surrounding weeks are left out. Holidays in the period are expected like their
 *    normal weekday (default: the holiday effect is part of the event) or, switchable, like a Sunday;
 *  - trend: straight line through the weekday-adjusted surrounding days (before and after), so a seasonal
 *    rise or fall across the window is taken into account. With fewer than 7 days on one side it is flat.
 *  - normal range: expected ± 2·sqrt(φ·expected). φ ≥ 1 measures how much more the surrounding days scatter
 *    than pure chance (weather, single events), so the band is not too narrow.
 *  All shared filters apply except the dashboard's time filters (years, months, period): the selected period
 *  defines the event, and the chart needs the days around it.
 */
export function createEventChart(ctx) {
  const {state, current, DATA, FILTER, DATES, LAST, INDEX, PALETTE, byId, escape, number, dateLabel, setRange, createFilter, revision} = ctx;
  const d3 = window.d3;
  const MAX_EVENT_DAYS = 100;
  // Page-local, not saved. holidays: 'normal' = public holidays in the period are expected like their normal
  // weekday (the holiday effect counts as part of the event); 'sunday' = expected like a Sunday (effect beyond holidays).
  const view = {weeks: 4, combine: false, holidays: 'normal'};
  let daily = null, dailyRevision = -1, observer = null;

  // ---- Calendar helpers (day index 0 = 2020-01-01, as in DATES) ----
  const dayOf = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2020, 0, 1)) / 864e5);
  const dateOf = day => new Date(Date.UTC(2020, 0, 1 + day));
  const weekdayOf = day => (dateOf(day).getUTCDay() + 6) % 7;   // Monday = 0, as in DATA.weekday
  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const short = day => { const d = dateOf(day); return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.`; };
  const firstYear = +DATES[0].slice(0, 4), lastYear = +DATES[LAST].slice(0, 4);
  const YEARS = d3.range(firstYear, lastYear + 1);

  function easter(y) {   // Gregorian Easter Sunday (anonymous algorithm)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return dayOf(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
  }
  const lastSunday = (y, m) => { const last = dayOf(y, m + 1, 0); return last - (weekdayOf(last) + 1) % 7; };

  // Nationwide public holidays (regional ones such as Epiphany or Corpus Christi are not included).
  const HOLIDAYS = new Map();
  for (const y of d3.range(firstYear - 1, lastYear + 2)) {
    const e = easter(y);
    [[dayOf(y, 1, 1), 'New Year’s Day'], [e - 2, 'Good Friday'], [e + 1, 'Easter Monday'], [dayOf(y, 5, 1), 'Labour Day'],
      [e + 39, 'Ascension Day'], [e + 50, 'Whit Monday'], [dayOf(y, 10, 3), 'German Unity Day'],
      [dayOf(y, 12, 25), 'Christmas Day'], [dayOf(y, 12, 26), 'Boxing Day']].forEach(([d, name]) => HOLIDAYS.set(d, name));
  }
  // Weekday class used for the expectation. Holidays never enter the estimate (left out of the surrounding days).
  const dayClass = day => view.holidays === 'sunday' && HOLIDAYS.has(day) ? 6 : weekdayOf(day);

  // ---- Templates: set the dashboard period. Recurring ones also define the dates in every year ("All years"). ----
  const TEMPLATES = [
    {id: 'christmas', label: 'Christmas & New Year (24.12.–01.01.)', dates: y => [dayOf(y, 12, 24), dayOf(y + 1, 1, 1)], recurring: true},
    {id: 'easter', label: 'Easter (Good Friday – Easter Monday)', dates: y => [easter(y) - 2, easter(y) + 1], recurring: true},
    {id: 'clock-spring', label: 'Clock change in spring (following week)', dates: y => [lastSunday(y, 3), lastSunday(y, 3) + 6], recurring: true},
    {id: 'clock-autumn', label: 'Clock change in autumn (following week)', dates: y => [lastSunday(y, 10), lastSunday(y, 10) + 6], recurring: true},
    {id: 'lockdown-2020', label: 'First Corona lockdown (22.03.–19.04.2020)', dates: () => [dayOf(2020, 3, 22), dayOf(2020, 4, 19)], year: 2020},
    {id: 'lockdown-xmas-2020', label: 'Christmas lockdown (16.12.2020–10.01.2021)', dates: () => [dayOf(2020, 12, 16), dayOf(2021, 1, 10)], year: 2020},
    {id: 'nine-euro-2022', label: '9-euro ticket (01.06.–31.08.2022)', dates: () => [dayOf(2022, 6, 1), dayOf(2022, 8, 31)], year: 2022},
    {id: 'wc-final-2022', label: 'World Cup final (18.12.2022)', dates: () => [dayOf(2022, 12, 18), dayOf(2022, 12, 18)], year: 2022},
    {id: 'euro-2024', label: 'UEFA Euro 2024 in Germany (14.06.–14.07.2024)', dates: () => [dayOf(2024, 6, 14), dayOf(2024, 7, 14)], year: 2024},
  ];
  const inData = ([s, e]) => s >= 0 && e <= LAST;
  const templateOptions = TEMPLATES.flatMap(t => (t.recurring ? YEARS : [t.year])
    .filter(y => inData(t.dates(y)))
    .map(y => ({value: `${t.id}:${y}`, template: t, year: y, label: t.recurring ? `${t.label.replace(/ \(.*\)$/, '')} ${y}` : t.label})));
  // Shown while no short period is selected: the latest Christmas with complete weeks around it in the data.
  // A strong, familiar effect (about −45 % against a normal week) that explains the chart at first sight.
  const EXAMPLE = templateOptions.filter(o => o.template.id === 'christmas' && o.template.dates(o.year)[1] + 42 <= LAST).at(-1);

  /** The event = the dashboard's selected period (date fields, calendar, template). */
  function eventRange() {
    const scope = current.scope;
    if (scope && !scope.empty) return [scope.from, scope.to];
    return [Math.max(state.from, state.time?.start ?? 0), Math.min(state.to, state.time?.end ?? LAST)];
  }
  /** Template that produced the current period, if any (for "All years" with moving dates such as Easter). */
  function matchingTemplate([s, e]) {
    return templateOptions.find(o => { const [ts, te] = o.template.dates(o.year); return ts === s && te === e; }) ?? null;
  }

  /** Accidents per day with all shared filters except the time filters. Cached per data revision. */
  function dailyCounts() {
    if (daily && dailyRevision === revision()) return daily;
    const counts = new Float64Array(LAST + 1), filter = createFilter(), {day} = DATA;
    const KEEP = ~(FILTER.RANGE | FILTER.YEARS | FILTER.TIME | FILTER.MONTH);
    for (let i = 0, n = day.length; i < n; i++) if (filter.matches(i,KEEP)) counts[day[i]]++;
    daily = counts; dailyRevision = revision();
    return counts;
  }

  /** Expected accidents per day for one event [s, e] from the surrounding weeks (see header). */
  function model(counts, s, e) {
    const span = 7 * view.weeks, a = Math.max(0, s - span), b = Math.min(LAST, e + span);
    // Surrounding days without public holidays, so they do not distort weekday pattern and trend.
    const days = d3.range(a, b + 1), base = days.filter(d => (d < s || d > e) && !HOLIDAYS.has(d));
    if (base.length < 14) return null;
    const sums = new Array(7).fill(0), ns = new Array(7).fill(0);
    for (const d of base) { sums[dayClass(d)] += counts[d]; ns[dayClass(d)]++; }
    const mean = d3.sum(base, d => counts[d]) / base.length;
    if (!mean) return null;
    const factor = sums.map((sum, w) => ns[w] ? sum / ns[w] / mean : 1);
    // Trend: least squares through weekday-adjusted baseline days; flat if one side is (almost) missing.
    const fit = base.filter(d => factor[dayClass(d)] > 0), adjusted = d => counts[d] / factor[dayClass(d)];
    const twoSided = base.filter(d => d < s).length >= 7 && base.filter(d => d > e).length >= 7;
    const mt = d3.mean(fit), my = d3.mean(fit, adjusted);
    const slope = twoSided ? d3.sum(fit, d => (d - mt) * (adjusted(d) - my)) / d3.sum(fit, d => (d - mt) ** 2) : 0;
    const expected = d => Math.max(0, (my + slope * (d - mt)) * factor[dayClass(d)]);
    // Overdispersion from the baseline residuals (9 estimated parameters: 7 factors, level, slope).
    // Holidays are not in `base`, so the baseline classes are plain weekdays in both modes.
    const chi = d3.sum(base, d => { const x = expected(d); return x > 0 ? (counts[d] - x) ** 2 / x : 0; });
    const phi = Math.max(1, chi / Math.max(1, base.length - 9));
    return {s, e, a, b, phi, days: days.map(d => ({day: d, offset: d - s, observed: counts[d], expected: expected(d), event: d >= s && d <= e}))};
  }

  /** Single period, or the same period in every year (summed day by day relative to the event start). */
  function series() {
    // Event-date filters remove the surrounding reference days; fitting a baseline
    // to those artificial zero counts would produce a misleading comparison.
    if (state.special?.length) return {error: 'To compare a period with the surrounding weeks, remove the Special filters using the chips above and select the event dates with the header calendar or a template. Other charts still show your special selection.'};
    const counts = dailyCounts(), [ps, pe] = eventRange(), chosen = pe - ps + 1;
    // No short period chosen (e.g. the whole data range by default): show the example instead of an empty panel.
    // The example does not change the dashboard filter; "Use this period" applies it.
    const preview = chosen > MAX_EVENT_DAYS || chosen < 1;
    const [s, e] = preview ? EXAMPLE.template.dates(EXAMPLE.year) : [ps, pe], length = e - s + 1;
    const result = seriesFor(counts, s, e, length);
    return {...result, preview, chosen};
  }

  function seriesFor(counts, s, e, length) {
    if (!view.combine) {
      const m = model(counts, s, e);
      return m ? {models: [m], single: m, s, e} : {error: 'Not enough days around this period in the data (2020–2025).'};
    }
    const template = matchingTemplate([s, e]);
    const ranges = template?.template.recurring
      ? YEARS.map(y => template.template.dates(y))
      : YEARS.map(y => {   // same calendar dates in every year (29 Feb only in leap years)
        const start = INDEX.get(`${y}${DATES[s].slice(4)}`);
        return start === undefined ? null : [start, start + length - 1];
      });
    const models = ranges.filter(r => r && inData(r)).map(([rs, re]) => model(counts, rs, re))
      .filter(m => m && m.a === m.s - 7 * view.weeks && m.b === m.e + 7 * view.weeks);   // full window only
    if (!models.length) return {error: 'No year has this period with complete weeks before and after.'};
    // Sum by offset from the event start. Events of one template have the same length in every year.
    const byOffset = new Map();
    for (const m of models) for (const p of m.days) {
      const q = byOffset.get(p.offset) ?? {offset: p.offset, observed: 0, expected: 0, variance: 0, event: p.event, years: 0};
      q.observed += p.observed; q.expected += p.expected; q.variance += m.phi * p.expected; q.years++;
      byOffset.set(p.offset, q);
    }
    const days = [...byOffset.values()].filter(q => q.years === models.length).sort((p, q) => p.offset - q.offset);
    return {models, combined: days, template, s, e};
  }

  // ---- Drawing ----
  function init() {
    byId('event-template').innerHTML = '<option value="">Templates…</option>'
      + `<optgroup label="Every year">${templateOptions.filter(o => o.template.recurring).map(o => `<option value="${o.value}">${escape(o.label)}</option>`).join('')}</optgroup>`
      + `<optgroup label="Single events">${templateOptions.filter(o => !o.template.recurring).map(o => `<option value="${o.value}">${escape(o.label)}</option>`).join('')}</optgroup>`;
    byId('event-template').addEventListener('change', event => {
      const option = templateOptions.find(o => o.value === event.target.value);
      if (!option) return;
      state.years = [];
      const [s, e] = option.template.dates(option.year);
      setRange(s, e);
    });
    const panel = byId('event-panel');
    panel.addEventListener('click', event => {
      const weeks = event.target.closest('[data-event-weeks]');
      if (weeks) { view.weeks = +weeks.dataset.eventWeeks; syncControls(); draw(); return; }
      const mode = event.target.closest('[data-event-mode]');
      if (mode) { view.combine = mode.dataset.eventMode === 'combine'; syncControls(); draw(); return; }
      if (event.target.closest('[data-event-apply]')) {   // example → dashboard period
        state.years = [];
        const [s, e] = EXAMPLE.template.dates(EXAMPLE.year);
        setRange(s, e);
        return;
      }
      const holidays = event.target.closest('[data-event-holidays]');
      if (holidays) { view.holidays = holidays.dataset.eventHolidays; syncControls(); draw(); }
    });
    observer = new ResizeObserver(() => draw());
    observer.observe(byId('event-chart'));
  }

  function syncControls() {
    document.querySelectorAll('#event-panel [data-event-weeks]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.eventWeeks === view.weeks)));
    document.querySelectorAll('#event-panel [data-event-holidays]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.eventHolidays === view.holidays)));
    document.querySelectorAll('#event-panel [data-event-mode]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.eventMode === 'combine') === view.combine)));
    const match = matchingTemplate(eventRange());
    byId('event-template').value = match?.value ?? '';
  }

  function render() { draw(); }

  function draw() {
    const host = byId('event-chart');
    if (!host || !d3 || state.page !== 'time') return;
    const width = host.clientWidth, height = host.clientHeight;
    if (width < 1 || height < 1) return;
    const result = series(), summary = byId('event-summary');
    host.querySelector('.event-empty')?.remove();
    host.classList.toggle('is-example', !!result.preview && !result.error);
    if (result.error) {
      d3.select(host).selectAll('svg').remove();
      host.insertAdjacentHTML('beforeend', `<div class="event-empty">${escape(result.error)}</div>`);
      summary.textContent = '';
      return;
    }

    const combined = !!result.combined;
    const points = combined
      ? result.combined.map(q => ({...q, x: q.offset, sd: Math.sqrt(q.variance)}))
      : result.single.days.map(p => ({...p, x: p.day, sd: Math.sqrt(result.single.phi * p.expected)}));
    const eventPoints = points.filter(p => p.event);
    const O = d3.sum(eventPoints, p => p.observed), E = d3.sum(eventPoints, p => p.expected);
    const V = d3.sum(eventPoints, p => p.sd ** 2), z = V > 0 ? (O - E) / Math.sqrt(V) : 0, clear = Math.abs(z) >= 1.96;
    const change = E > 0 ? O / E - 1 : 0, pct = d3.format('+.0%');
    const years = combined ? result.models.map(m => +DATES[m.s].slice(0, 4)) : [];
    const what = combined
      ? `${result.template ? result.template.label.replace(/ \d{4}$/, '') : `${short(result.s)}–${short(result.e)}`} in ${years.length} years (${years[0]}–${years.at(-1)})`
      : `${dateLabel(result.s)}${result.e > result.s ? ' – ' + dateLabel(result.e) : ''} (${result.e - result.s + 1} day${result.e > result.s ? 's' : ''})`;
    // Example (no short period selected): a marked notice bar in place of the summary, the chart greyed out
    // without tooltips, so it is not mistaken for the user's own selection. Nothing covers the chart.
    summary.classList.toggle('is-example', !!result.preview);
    if (result.preview) {
      const reason = result.chosen >= LAST + 1 ? 'No period selected yet'
        : `Selected period too long (${number(result.chosen)} days, max. ${MAX_EVENT_DAYS})`;
      summary.innerHTML = `<span class="event-example">Example</span>`
        + `<span><strong>${escape(reason)}</strong> – shown: ${escape(what)}, ${pct(change)} vs. a normal week, not your selection. `
        + `Choose a short period above or a template.</span>`
        + `<button type="button" class="event-apply" data-event-apply>Use this period</button>`;
    } else {
      summary.innerHTML = `<strong>${escape(what)}:</strong> ${number(O)} accidents, expected ${number(E)} → `
        + `<strong class="${clear ? (change < 0 ? 'is-lower' : 'is-higher') : ''}">${pct(change)}</strong> `
        + `(${clear ? 'clearly outside the normal variation' : 'within the normal variation'})`;
    }

    // Layout and scales
    const margin = {top: 18, right: 14, bottom: 26, left: 40};
    const [x0, x1] = d3.extent(points, p => p.x);
    const x = d3.scaleLinear().domain([x0 - .5, x1 + .5]).range([margin.left, width - margin.right]);
    const yMax = d3.max(points, p => Math.max(p.observed, p.expected + 2 * p.sd)) || 1;
    const y = d3.scaleLinear().domain([0, yMax]).nice().range([height - margin.bottom, margin.top]);
    const svg = d3.select(host).selectAll('svg').data([null]).join('svg').attr('width', width).attr('height', height);

    // Event period (shaded) and public holidays (single period only)
    const ev = d3.extent(eventPoints, p => p.x);
    svg.selectAll('rect.event-period').data([null]).join('rect').attr('class', 'event-period')
      .attr('x', x(ev[0] - .5)).attr('width', x(ev[1] + .5) - x(ev[0] - .5)).attr('y', margin.top).attr('height', height - margin.bottom - margin.top);
    svg.selectAll('text.event-period-label').data([null]).join('text').attr('class', 'event-period-label')
      .attr('x', x(ev[0] - .5) + 4).attr('y', margin.top + 10).text(result.preview ? 'Example period' : 'Selected period');
    const holidays = combined ? [] : points.filter(p => HOLIDAYS.has(p.x));
    svg.selectAll('line.event-holiday').data(holidays, p => p.x).join('line').attr('class', 'event-holiday')
      .attr('x1', p => x(p.x)).attr('x2', p => x(p.x)).attr('y1', margin.top).attr('y2', height - margin.bottom);

    // Grid and axes
    svg.selectAll('g.event-grid').data([null]).join('g').attr('class', 'event-grid')
      .selectAll('line').data(y.ticks(5)).join('line')
      .attr('x1', margin.left).attr('x2', width - margin.right).attr('y1', d => y(d)).attr('y2', d => y(d));
    svg.selectAll('g.event-axis.y').data([null]).join('g').attr('class', 'event-axis y').attr('transform', `translate(${margin.left},0)`)
      .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format(',')).tickSize(0).tickPadding(6)).call(g => g.select('.domain').remove());
    // x ticks: Mondays (single period) or every 7 days from the event start (all years); thinned to ~48 px.
    let ticks = combined ? points.filter(p => p.x % 7 === 0).map(p => p.x) : points.filter(p => weekdayOf(p.x) === 0).map(p => p.x);
    ticks = ticks.filter((t, i, all) => i === 0 || x(t) - x(all[i - 1]) >= 48);
    svg.selectAll('g.event-axis.x').data([null]).join('g').attr('class', 'event-axis x').attr('transform', `translate(0,${height - margin.bottom})`)
      .call(d3.axisBottom(x).tickValues(ticks).tickSizeOuter(0).tickFormat(t => combined ? (t === 0 ? 'Start' : `${t > 0 ? '+' : ''}${t} d`) : short(t)))
      .call(g => g.select('.domain').attr('stroke', 'var(--line)')).call(g => g.selectAll('.tick line').attr('stroke', 'var(--line)'));

    // Normal range, expected and observed
    svg.selectAll('path.event-band').data([points]).join('path').attr('class', 'event-band')
      .attr('d', d3.area().x(p => x(p.x)).y0(p => y(Math.max(0, p.expected - 2 * p.sd))).y1(p => y(p.expected + 2 * p.sd)).curve(d3.curveMonotoneX));
    svg.selectAll('path.event-expected').data([points]).join('path').attr('class', 'event-expected')
      .attr('d', d3.line().x(p => x(p.x)).y(p => y(p.expected)).curve(d3.curveMonotoneX));
    svg.selectAll('path.event-observed').data([points]).join('path').attr('class', 'event-observed').attr('stroke', PALETTE[0])
      .attr('d', d3.line().x(p => x(p.x)).y(p => y(p.observed)));
    svg.selectAll('g.event-dots').data([null]).join('g').attr('class', 'event-dots')
      .selectAll('circle').data(points, p => p.x).join('circle')
      .attr('r', 2.5).attr('fill', PALETTE[0]).attr('cx', p => x(p.x)).attr('cy', p => y(p.observed))
      .classed('is-outside', p => Math.abs(p.observed - p.expected) > 2 * p.sd);

    // Hover: one column per day (global tooltip via data-tooltip)
    const step = x(1) - x(0), range = p => `${number(Math.max(0, p.expected - 2 * p.sd))}–${number(p.expected + 2 * p.sd)}`;
    const tooltip = p => (combined
      ? `${p.x === 0 ? 'Start of the period' : `Day ${p.x > 0 ? '+' : ''}${p.x} from the start`} · sum of ${years.length} years`
      : `${WEEKDAYS[weekdayOf(p.x)]} ${dateLabel(p.x)}${HOLIDAYS.has(p.x) ? ` · ${HOLIDAYS.get(p.x)} (public holiday; `
        + (p.event ? `expected like ${view.holidays === 'sunday' ? 'a Sunday' : `a normal ${WEEKDAYS[weekdayOf(p.x)]}`})` : 'not used for the expectation)') : ''}`)
      + `${p.event ? '\nIn the selected period' : ''}\nObserved: ${number(p.observed)} accidents\nExpected: ${number(p.expected)} (normal range ${range(p)})`;
    svg.selectAll('g.event-hits').data([null]).join('g').attr('class', 'event-hits')
      .selectAll('rect').data(points, p => p.x).join('rect').attr('class', 'event-hit')
      .attr('x', p => x(p.x) - step / 2).attr('width', step).attr('y', margin.top).attr('height', height - margin.bottom - margin.top)
      .attr('data-tooltip', tooltip);
  }

  return {init, syncControls, render};
}
