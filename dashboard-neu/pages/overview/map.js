/** Overview map, drawn with D3.
 *
 *  Layers inside #overview-map (bottom to top), all sharing one projection and one zoom transform:
 *    svg.map-base          areas: federal states (data-overview-kind="region") or districts ("district",
 *                          state.mapLevel), with fill, tooltip and click
 *    canvas.accident-canvas scatterplot: accident locations binned to pixels (only in scatterplot mode)
 *    svg.map-points-layer  individual accidents as circles (scatterplot with < 10,000 selected accidents)
 *    svg.map-borders       district and state borders, outline of selected areas, hover outline (no pointer events)
 *
 *  Borders: VG2500 (© GeoBasis-DE / BKG 2025), built by build_geography.py: states in geography.js,
 *  districts in data/districts.json (loaded on first use of the district view).
 *
 *  Projection: transverse Mercator around 10.4°E (similar to UTM zone 32, the official grid for Germany),
 *  fitted to the panel with d3.geoTransverseMercator().fitExtent(). Zoom and pan: d3.zoom (buttons,
 *  mouse wheel, dragging when zoomed in), 100 %–4,000 %, the map cannot be dragged out of view.
 *
 *  Clicks and tooltips are not handled here: shapes and points carry data-* attributes that overview.js
 *  and the shared tooltip in app.js already handle.
 */
export function createOverviewMap(ctx) {
  const {state, current, SOURCE, ATTRIBUTES, MONTH_STARTS, DATA, FILTER, createFilter, revision, byId, number, dateLabel, commit, combinationName, setChartStatus} = ctx;
  const d3 = window.d3;
  const NS = 'http://www.w3.org/2000/svg';
  const ROTATE = [-10.4, 0];                // central meridian 10.4°E
  // Up to 4,000 %: accident coordinates lie on the road section, so at high zoom the points trace the roads.
  const ZOOM_MIN = 1, ZOOM_MAX = 80, ZOOM_STEP = 1.5;   // 8,000 %: ~22 m per pixel, single accidents within a city
  // Individual accidents with tooltip: all of them below 10,000 selected, otherwise those in view below 3,000.
  const INTERACTIVE_LIMIT = 10000, VIEW_LIMIT = 3000;
  // One sequential colour ramp (light → dark blue) for the state fills and the legend below the map.
  const RAMP = t => ctx.COLORS.quantity(t);   // quantity palette, shared/colors.js
  const NO_DATA = '#f3f7fc';
  // Area colours: one continuous scale for states and districts; per resident, areas with fewer than MIN_CASES
  // accidents are grey (LOW_DATA).
  const MIN_CASES = 5, LOW_DATA = '#dde2e8';
  const KIND_LABELS = ['Accident of another kind', 'Collision with a starting, stopping or stationary vehicle', 'Collision with a vehicle ahead or waiting', 'Collision with a vehicle moving laterally', 'Collision with an oncoming vehicle', 'Collision with a turning or crossing vehicle', 'Collision with a pedestrian', 'Collision with an obstacle', 'Leaving the road to the right', 'Leaving the road to the left'];

  let host, base, canvas, pointsLayer, borders, zoom;
  let transform = d3.zoomIdentity, size = {width: 0, height: 0};
  // Zoom transform the canvas was last drawn with. While zooming, the canvas is only scaled (fast);
  // when the gesture ends it is redrawn sharply at the new zoom (renderView).
  let canvasTransform = d3.zoomIdentity;
  let projection = null, path = null;
  // Projected coordinates of all accidents at scale 1 (computed once, ~0.4 s). The fitted projection is the
  // same projection scaled and shifted, so screen position = translate + scale * unit position.
  let unitXY = null;
  let pointGeneration = 0, visibleIncidents = [], preparedPoints = null;
  let countBuffers = null, coordsCache = null;   // per-pixel counts (reused) and loaded coordinates
  let hovered = null;                       // area under the pointer / with keyboard focus (state name or district key)
  // Zoom to selected districts: requested by the search field, or when the district filter was changed outside
  // the map (e.g. on the ranking page). Clicks on the map itself never zoom.
  let zoomRequest = null, zoomedSelection = null, selectionFromMap = false;
  const ZOOM_FOCUS_MAX = 12;                // zooming to a small city stops here so its surroundings stay visible
  const MINIMAP_WIDTH = 87;                 // px; height follows Germany's outline (portrait)
  const MINIMAP_MIN_VIEW = 8;               // px; smallest drawn size of the visible-part rectangle
  // Place names: state names from 130 %, district names (district view) from 300 %.
  const LABEL_ZOOM_STATES = 1.3, LABEL_ZOOM_DISTRICTS = 3;

  /* ---------- Setup ---------- */

  /** Show or hide a layer. Uses style.display: SVG elements have no `hidden` property, so `svg.hidden = true`
   *  would silently do nothing (the individual points then stayed visible after switching to state colours). */
  function show(element, visible) {
    element.style.display = visible ? '' : 'none';
  }

  function svgLayer(className, attrs = {}) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', className);
    for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'map-zoom');
    svg.append(g);
    return svg;
  }

  function init() {
    host = byId('overview-map');
    if (!host || !d3) return;
    host.replaceChildren();
    base = svgLayer('map-base', {role: 'group', 'aria-label': 'Interactive map of German federal states'});
    base.insertAdjacentHTML('afterbegin', '<defs><pattern id="unselected-state-pattern" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#edf0f3"/><path d="M-2 2L2-2 M0 7L7 0 M5 9L9 5" stroke="#b7c0cb" stroke-width="1"/></pattern></defs>');
    canvas = document.createElement('canvas');
    canvas.className = 'accident-canvas';
    canvas.setAttribute('aria-label', 'Accident locations');
    show(canvas, false);
    pointsLayer = svgLayer('map-points-layer', {'aria-label': 'Individual accidents'});
    pointsLayer.style.pointerEvents = 'none';
    show(pointsLayer, false);
    borders = svgLayer('map-borders', {'aria-hidden': 'true'});
    borders.querySelector('g').innerHTML = '<path class="map-border-districts" fill="none" stroke="#8d9cb0" stroke-width=".6" stroke-opacity=".7" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>'
      + '<path class="map-border-all" fill="none" stroke="#71839c" stroke-width="1.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>'
      + '<path class="map-border-selected-halo" fill="none" stroke="#fff" stroke-width="3.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>'
      + '<path class="map-border-selected" fill="none" stroke="#b77b42" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>'
      + '<path class="state-hover-halo" fill="none" stroke="white" stroke-width="6" vector-effect="non-scaling-stroke"/>'
      + '<path class="state-hover-outline" fill="none" stroke="#d18a39" stroke-width="3.8" vector-effect="non-scaling-stroke"/>';
    // Place names on top (screen coordinates, not zoomed, no pointer events).
    const labels = document.createElementNS(NS, 'svg');
    labels.setAttribute('class', 'map-labels');
    labels.setAttribute('aria-hidden', 'true');
    host.append(base, canvas, pointsLayer, borders, labels);

    // Hover / keyboard focus: orange outline around the area (drawn in the border layer, above the points).
    const shapeName = e => e.target.closest?.('.map-area')?.dataset.value;
    host.addEventListener('pointerover', e => { const name = shapeName(e); if (name) highlight(name); });
    host.addEventListener('pointerout', e => { if (shapeName(e)) highlight(null); });
    host.addEventListener('focusin', e => { const name = shapeName(e); if (name) highlight(name); });
    host.addEventListener('focusout', () => highlight(null));

    zoom = d3.zoom().scaleExtent([ZOOM_MIN, ZOOM_MAX]).clickDistance(4)
      .on('zoom', event => { transform = event.transform; applyTransform(); })
      .on('end', () => { if (state.mapMode === 'scatter' && preparedPoints) renderView(); });
    d3.select(host).call(zoom).on('dblclick.zoom', null);
    // Redraw when the map area itself changes size (window, sidebar, controls above the map).
    let pending = 0;
    new ResizeObserver(() => {
      if (host.clientWidth === size.width && host.clientHeight === size.height) return;
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => { if (state.page === 'overview' && current.scope) draw(); });
    }).observe(host);

    // Buttons zoom around the centre of the map, instantly (as before).
    byId('map-zoom-in').addEventListener('click', () => d3.select(host).call(zoom.scaleBy, ZOOM_STEP));
    byId('map-zoom-out').addEventListener('click', () => d3.select(host).call(zoom.scaleBy, 1 / ZOOM_STEP));
    byId('map-zoom-reset').addEventListener('click', () => d3.select(host).call(zoom.transform, d3.zoomIdentity));

    // A click on an area changes the selection from the map itself: no automatic zoom for that.
    host.addEventListener('click', e => { if (e.target.closest('.map-area')) selectionFromMap = true; });

    // District search (magnifier at the top left of the map): selects the district as filter, switches to the
    // district view and zooms there. The field opens on click and closes after a search, on Escape or when left empty.
    const names = DATA.regions.kreise.displayName, search = byId('map-search');
    const box = byId('map-search-box'), toggle = byId('map-search-toggle');
    const open = isOpen => {
      box.classList.toggle('is-open', isOpen);
      toggle.setAttribute('aria-expanded', String(isOpen));
      search.tabIndex = isOpen ? 0 : -1;
      if (isOpen) search.focus(); else search.value = '';
    };
    toggle.addEventListener('click', () => open(!box.classList.contains('is-open')));
    search.addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); toggle.focus(); } });
    // Close an empty field when clicking anywhere else (also on the map).
    document.addEventListener('pointerdown', e => { if (box.classList.contains('is-open') && !search.value && !box.contains(e.target)) open(false); });
    byId('map-search-options').replaceChildren(...[...names].sort((a, b) => a.localeCompare(b, 'de')).map(name => Object.assign(document.createElement('option'), {value: name})));
    const find = text => {
      const t = text.trim().toLocaleLowerCase('de');
      if (!t) return null;
      let k = names.findIndex(n => n.toLocaleLowerCase('de') === t);
      if (k < 0) k = names.findIndex(n => n.toLocaleLowerCase('de').startsWith(t));
      return k < 0 ? null : DATA.kreisKeys[k];
    };
    const go = () => {
      const key = find(search.value);
      if (!key) return;
      search.value = '';
      open(false);
      zoomRequest = [key];
      state.mapLevel = 'districts';
      if (!state.kreise.includes(key)) state.kreise = [...state.kreise, key];
      commit();
    };
    search.addEventListener('change', go);
    search.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  }

  /** Zoom so that the given districts fill most of the map (at most ZOOM_FOCUS_MAX). */
  function zoomTo(keys) {
    const features = districtGeography?.features.filter(f => keys.includes(f.properties.key)) || [];
    if (!features.length || !path) return;
    const [[x0, y0], [x1, y1]] = path.bounds({type: 'FeatureCollection', features}), {width, height} = size;
    const k = Math.max(ZOOM_MIN, Math.min(ZOOM_FOCUS_MAX, .7 / Math.max((x1 - x0) / width, (y1 - y0) / height)));
    d3.select(host).call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  }

  /** Apply the zoom transform to all layers and update the zoom buttons. */
  function applyTransform() {
    if (!host) return;
    const t = transform.toString();
    host.querySelectorAll('g.map-zoom').forEach(g => g.setAttribute('transform', t));
    // Canvas: only the difference between the current zoom and the zoom it was drawn with.
    const k = transform.k / canvasTransform.k;
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = `translate(${transform.x - canvasTransform.x * k}px,${transform.y - canvasTransform.y * k}px) scale(${k})`;
    // Points keep their size on screen when zooming in.
    pointsLayer.querySelectorAll('circle').forEach(c => c.setAttribute('r', 3 / transform.k));
    // Borders are simplified (VG2500, ~100 m); beyond 400 % they fade so they do not compete with the roads.
    // Hatching of unselected areas: the pattern lives in the zoomed coordinates, so scale it back to screen size.
    base.querySelector('#unselected-state-pattern').setAttribute('patternTransform', `scale(${1 / transform.k})`);
    const fade = Math.max(.35, Math.min(1, 1 - (transform.k - 4) / 16));
    borders.querySelector('.map-border-all').setAttribute('stroke-opacity', fade);
    borders.querySelector('.map-border-districts').setAttribute('stroke-opacity', .7 * fade);
    byId('map-zoom-out').disabled = transform.k <= ZOOM_MIN + 1e-6;
    byId('map-zoom-in').disabled = transform.k >= ZOOM_MAX - 1e-6;
    byId('map-zoom-reset').textContent = `${Math.round(transform.k * 100)}%`;
    updateMinimap();
    updateLabels();
  }

  /** Minimap (bottom left, only while zoomed in): outline of Germany at zoom 1 and the visible part as a rectangle.
   *  It uses the map's own unzoomed coordinates, cut to Germany's bounding box (portrait, no empty margins
   *  even if the map area is wide). The visible part is the inverse zoom: (−x/k, −y/k, width/k, height/k);
   *  parts outside Germany are clipped. Deep zoom: the rectangle keeps a minimum size so it stays visible.
   *  For orientation only, no interaction. */
  /* ---------- Place names while zoomed in ---------- */

  /** Labels for orientation (no basemap): state names from LABEL_ZOOM_STATES, district names from
   *  LABEL_ZOOM_DISTRICTS (district view only; below that the district view shows the state names).
   *  Drawn in screen coordinates in their own layer, so the text keeps its size while zooming.
   *  A name is shown only if it fits into its area on screen and does not overlap a name with higher priority
   *  (more residents first). Labels never take clicks (pointer-events: none). */
  let labelAnchors = {key: '', states: null, districts: null};
  const labelWidths = new Map();
  function textWidth(text, font) {
    const id = `${font}|${text}`;
    if (!labelWidths.has(id)) {
      const g = (textWidth.canvas ??= document.createElement('canvas')).getContext('2d');
      g.font = font;
      labelWidths.set(id, g.measureText(text).width);
    }
    return labelWidths.get(id);
  }

  /** A point inside the area (unzoomed map coordinates) and its size. The centroid is used if it lies inside the
   *  largest polygon; otherwise (concave shapes) the grid point farthest from the edges, roughly a pole of inaccessibility. */
  function anchorOf(feature) {
    const geometry = feature.geometry, polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    // Largest polygon with its holes (e.g. Brandenburg around Berlin: the centroid lies in the hole).
    const projected = polygons.map(p => p.map(ring => ring.map(c => projection(c))));
    const largest = projected.reduce((a, b) => Math.abs(d3.polygonArea(a[0])) >= Math.abs(d3.polygonArea(b[0])) ? a : b);
    const outer = largest[0], holes = largest.slice(1);
    const inside = p => d3.polygonContains(outer, p) && !holes.some(h => d3.polygonContains(h, p));
    const area = path.area(feature);
    let point = d3.polygonCentroid(outer);
    if (!inside(point)) {
      const [x0, x1] = d3.extent(outer, p => p[0]), [y0, y1] = d3.extent(outer, p => p[1]);
      const edgeDistance = ([px, py]) => d3.min(largest, ring => d3.min(ring, (p, i) => {
        const q = ring[(i + 1) % ring.length], dx = q[0] - p[0], dy = q[1] - p[1], len = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((px - p[0]) * dx + (py - p[1]) * dy) / len));
        return Math.hypot(px - p[0] - t * dx, py - p[1] - t * dy);
      }));
      let best = -1;
      for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
        const candidate = [x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * j / 12];
        if (!inside(candidate)) continue;
        const d = edgeDistance(candidate);
        if (d > best) { best = d; point = candidate; }
      }
    }
    return {point, area, bounds: path.bounds(feature), feature};
  }

  function anchors(level) {
    const key = `${size.width}x${size.height}`;
    if (labelAnchors.key !== key) labelAnchors = {key, states: null, districts: null};
    if (labelAnchors[level]) return labelAnchors[level];
    const R = DATA.regions;
    if (level === 'states') {
      labelAnchors.states = window.ACCIDENT_GEOGRAPHY.features.map(f => {
        const name = f.properties.name, l = R.laender.name.indexOf(name);
        return {name, priority: l >= 0 ? R.laender.population[l] : 0, ...anchorOf(f)};
      });
    } else if (districtGeography) {
      const index = new Map(DATA.kreisKeys.map((k, i) => [k, i]));
      labelAnchors.districts = districtGeography.features.map(f => {
        const k = index.get(f.properties.key);
        return {name: R.kreise.displayName[k], priority: R.kreise.population[k], ...anchorOf(f)};
      });
    }
    return labelAnchors[level];
  }

  function updateLabels() {
    const layer = host?.querySelector('.map-labels');
    if (!layer || !path) return;
    const k = transform.k;
    const level = state.mapLevel === 'districts' && districtGeography && k >= LABEL_ZOOM_DISTRICTS ? 'districts'
      : k >= LABEL_ZOOM_STATES ? 'states' : null;
    const list = level ? anchors(level) : [];
    if (!list) { layer.replaceChildren(); return; }
    // Same font as the CSS of .map-labels text (family of the page), so the measured widths match.
    const font = `${level === 'states' ? 600 : 500} 10px ${getComputedStyle(host).fontFamily}`, height = level === 'states' ? 13 : 12;
    // Controls floating on the map (search, zoom buttons, minimap) are obstacles: no name underneath.
    const origin = host.getBoundingClientRect();
    const kept = ['map-search-box', 'map-zoom-controls', 'map-minimap'].map(id => byId(id) ?? host.parentElement.querySelector(`.${id}`))
      .filter(el => el && el.getClientRects().length)
      .map(el => { const r = el.getBoundingClientRect(); return {x0: r.left - origin.left - 4, x1: r.right - origin.left + 4, y0: r.top - origin.top - 4, y1: r.bottom - origin.top + 4}; });
    const shown = [];
    for (const a of [...list].sort((p, q) => q.priority - p.priority)) {
      const [x, y] = transform.apply(a.point);
      if (x < 0 || y < 0 || x > size.width || y > size.height) continue;
      const w = textWidth(a.name, font) + 4;
      // The name must fit into its area on screen (area grows with k²), otherwise it would cover its neighbours.
      if (a.area * k * k < w * height * 1.6) continue;
      const box = {x0: x - w / 2, x1: x + w / 2, y0: y - height / 2, y1: y + height / 2};
      if (box.x0 < 2 || box.x1 > size.width - 2 || box.y0 < 2 || box.y1 > size.height - 2) continue;   // no cut-off names
      if (kept.some(b => box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0)) continue;
      kept.push(box); shown.push({...a, x, y});
    }
    // Deep zoom: the view may lie inside one area whose name point is outside the view. Then name the area
    // under the centre of the map, at the top edge (bounding boxes first, exact test only for candidates).
    if (level && !shown.length) {
      const [cx, cy] = transform.invert([size.width / 2, size.height / 2]), lonLat = projection.invert([cx, cy]);
      const here = list.find(a => cx >= a.bounds[0][0] && cx <= a.bounds[1][0] && cy >= a.bounds[0][1] && cy <= a.bounds[1][1] && d3.geoContains(a.feature, lonLat));
      if (here) shown.push({...here, x: size.width / 2, y: 22});
    }
    d3.select(layer).attr('width', size.width).attr('height', size.height)
      .attr('class', `map-labels is-${level ?? 'none'}`)
      .selectAll('text').data(shown, a => a.name).join('text')
      .attr('x', a => a.x).attr('y', a => a.y).attr('dy', '.35em').attr('text-anchor', 'middle').text(a => a.name);
  }

  let minimapBox = null;   // [x0, y0, width, height] of Germany in unzoomed map coordinates
  function updateMinimap() {
    const mini = byId('map-minimap');
    if (!mini || !path || !size.width) return;
    const zoomed = transform.k > 1.01;
    show(mini, zoomed);
    if (!zoomed) return;
    if (mini.dataset.size !== `${size.width}x${size.height}`) {
      mini.dataset.size = `${size.width}x${size.height}`;
      const [[x0, y0], [x1, y1]] = path.bounds(window.ACCIDENT_GEOGRAPHY), pad = (x1 - x0) * .03;
      minimapBox = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad];
      mini.setAttribute('viewBox', minimapBox.join(' '));
      mini.setAttribute('width', MINIMAP_WIDTH);
      mini.setAttribute('height', Math.round(MINIMAP_WIDTH * minimapBox[3] / minimapBox[2]));
      mini.querySelector('.minimap-land').setAttribute('d', path(window.ACCIDENT_GEOGRAPHY));
    }
    const view = mini.querySelector('.minimap-view'), {x, y, k} = transform;
    const minSize = MINIMAP_MIN_VIEW * minimapBox[2] / MINIMAP_WIDTH;   // minimum size in map units
    const w = Math.max(size.width / k, minSize), h = Math.max(size.height / k, minSize);
    const cx = (size.width / 2 - x) / k, cy = (size.height / 2 - y) / k;   // centre of the visible part
    view.setAttribute('x', cx - w / 2); view.setAttribute('y', cy - h / 2);
    view.setAttribute('width', w); view.setAttribute('height', h);
  }

  /* ---------- Areas: federal states or districts ---------- */

  // District borders (data/districts.json, ~0.9 MB) are only loaded when the district view is first used.
  let districtGeography = null, districtLoading = null;
  // Path strings per area for the current size and level (recomputed only when one of them changes).
  let shapeCache = {key: '', d: new Map(), all: '', allStates: ''};

  function loadDistricts() {
    districtLoading ??= fetch(new URL('../../data/districts.json', import.meta.url))
      .then(response => { if (!response.ok) throw new Error(`districts.json: ${response.status}`); return response.json(); })
      .then(geography => { districtGeography = geography; if (state.page === 'overview' && state.mapLevel === 'districts') draw(); })
      .catch(error => { districtLoading = null; console.error('District borders:', error); setStatus('', 'District borders could not be loaded.'); });
    return districtLoading;
  }

  /** Years covered by the selected period (selected days / 365.25), so per-resident rates are "per year". */
  function selectedYears() {
    const s = current.scope;
    if (s.empty) return 0;
    let days = 0;
    for (const m of s.months) days += Math.max(0, Math.min(s.to, MONTH_STARTS[m + 1] - 1) - Math.max(s.from, MONTH_STARTS[m]) + 1);
    return days / 365.25;
  }

  /** Continuous colour scale (states and districts): rates from the lowest to the highest area (the legend shows
   *  both), absolute counts with a square-root scale from 0. `use[i]` = value i belongs to the scale. */
  function continuousScale(values, use, perCapita) {
    const scaled = values.filter((_, i) => use[i]);
    const min = scaled.length ? Math.min(...scaled) : 0, max = scaled.length ? Math.max(...scaled) : 0;
    const color = perCapita
      ? (max > min ? d3.scaleSequential(RAMP).domain([min, max]) : () => RAMP(1))
      : d3.scaleSequentialSqrt(RAMP).domain([0, Math.max(1, max)]);
    return {min, max, color};
  }

  /** Everything the map needs per area of the current level: id, label, count, rate, fill, selection, tooltip. */
  function areas() {
    const selections=ctx.visibleSelections(),commonRegion=state.commonFilters?.region,commonDistrict=state.commonFilters?.kreis;
    const perCapita = state.mapMeasure === 'perCapita', years = selectedYears(), R = DATA.regions;
    const rateOf = (n, population) => years > 0 && population > 0 ? n / population * 1e5 / years : 0;
    // Per resident, a rate from fewer than MIN_CASES accidents is mostly chance: grey, outside the scale.
    const tooFew = n => perCapita && n < MIN_CASES;
    const lowNote = `\nFewer than ${MIN_CASES} accidents: rate not coloured (too few cases)`;

    if (state.mapLevel === 'districts' && districtGeography) {
      const keys = DATA.kreisKeys, index = new Map(keys.map((k, i) => [k, i]));
      // inStates: inside the selection (union of selected states and districts); the others are hatched.
      const inStates = keys.map((key, k) => ((!commonRegion&&!commonDistrict)||commonRegion===R.laender.name[R.kreise.land[k]]||commonDistrict===key)&&selections.some(s=>(!s.regions.length&&!s.kreise.length)||s.kreise.includes(key)||s.regions.includes(R.laender.name[R.kreise.land[k]])));
      const counts = Array.from(current.kreise), rates = counts.map((n, k) => rateOf(n, R.kreise.population[k]));
      const values = perCapita ? rates : counts;
      // The scale always spans all districts (as for states), so a small selection is still compared with Germany.
      const scale = continuousScale(values, counts.map(n => !tooFew(n)), perCapita);
      const list = districtGeography.features.map(feature => {
        const key = feature.properties.key, k = index.get(key), land = R.laender.name[R.kreise.land[k]];
        const selected = inStates[k]&&selections.some(s=>s.kreise.includes(key)), unselected = !inStates[k];
        const low = inStates[k] && tooFew(counts[k]);
        const detail = `${land}\n${number(counts[k])} accidents · ${number(R.kreise.population[k])} residents\n`
          + (low ? lowNote.slice(1) : `${number(rates[k])} per 100,000 residents / year`);
        return {feature, id: key, name: R.kreise.displayName[k], kind: 'district', selected, unselected, low, detail,
          fill: low ? LOW_DATA : scale.color(values[k]), action: 'toggle district'};
      });
      return {level: 'districts', perCapita, scale, low: list.some(a => a.low && !a.unselected), list};
    }

    // States show full-state counts and populations as location-filter context.
    const population = Array.from(R.laender.population);
    const counts = current.regions.map(n => n || 0), rates = counts.map((n, i) => rateOf(n, population[i]));
    const values = perCapita ? rates : counts;
    const scale = continuousScale(values, population.map((p, i) => (!perCapita || p > 0) && !tooFew(counts[i])), perCapita);
    const list = window.ACCIDENT_GEOGRAPHY.features.map(feature => {
      const name = feature.properties.name, i = SOURCE.states.indexOf(name), selected = ((!commonRegion&&!commonDistrict)||commonRegion===name||R.kreise.land[DATA.kreisKeys.indexOf(commonDistrict)]===i)&&(commonRegion===name||R.kreise.land[DATA.kreisKeys.indexOf(commonDistrict)]===i||selections.some(s=>s.regions.includes(name)));
      const low = population[i] > 0 && tooFew(counts[i]);
      const detail = !population[i] ? 'No selected district in this state'
        : `${number(counts[i])} accidents · ${number(population[i])} residents\n`
          + (low ? lowNote.slice(1) : `${number(rates[i])} per 100,000 residents / year`);
      return {feature, id: name, name, kind: 'region', selected, unselected: !!((commonRegion||commonDistrict)&&commonRegion!==name&&R.kreise.land[DATA.kreisKeys.indexOf(commonDistrict)]!==i)||!selections.some(s=>(!s.regions.length&&!s.kreise.length)||s.regions.includes(name)||s.kreise.some(key=>R.kreise.land[R.kreise.keys.indexOf(key)]===i)), low, detail,
        fill: perCapita && !population[i] ? NO_DATA : low ? LOW_DATA : scale.color(values[i]), action: 'toggle state'};
    });
    return {level: 'states', perCapita, scale, low: list.some(a => a.low && !a.unselected), list};
  }

  /** Outline one area (or none) in the border layer; id = state name or district key. */
  function highlight(id) {
    hovered = id;
    const d = id ? shapeCache.d.get(id) || '' : '';
    borders.querySelectorAll('.state-hover-halo, .state-hover-outline').forEach(p => p.setAttribute('d', d));
  }

  /* ---------- Drawing ---------- */

  function draw() {
    if (!host || !d3) return;
    // Controls first, then measure the map. The control row is always one line: if the long labels do not fit,
    // the short ones are used (is-compact), so the map height never changes when switching.
    const scatter = state.mapMode === 'scatter';
    const pressed = (selector, attr, value) => document.querySelectorAll(selector).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === value)));
    pressed('[data-map-show]', 'mapShow', scatter ? 'scatter' : state.mapMeasure);
    pressed('[data-map-level]', 'mapLevel', state.mapLevel);
    const controls = byId('map-controls');
    if (controls) {
      controls.classList.remove('is-compact');
      controls.classList.toggle('is-compact', controls.scrollWidth > controls.clientWidth + 1);
    }
    if (state.mapLevel === 'districts' && !districtGeography) loadDistricts();   // draws the states until loaded
    const width = host.clientWidth, height = host.clientHeight;
    if (width <= 0 || height <= 0) return;
    if (width !== size.width || height !== size.height || !projection) {
      size = {width, height};
      projection = d3.geoTransverseMercator().rotate(ROTATE).fitExtent([[8, 6], [width - 8, height - 6]], window.ACCIDENT_GEOGRAPHY);
      path = d3.geoPath(projection);
      for (const svg of [base, pointsLayer, borders]) { svg.setAttribute('width', width); svg.setAttribute('height', height); }
      zoom.extent([[0, 0], [width, height]]).translateExtent([[0, 0], [width, height]]);
      preparedPoints = null;
      updateMinimap();
    }

    const view = areas();
    const cacheKey = `${view.level}|${width}|${height}`;
    if (shapeCache.key !== cacheKey) {
      const collection = features => path({type: 'FeatureCollection', features});
      shapeCache = {key: cacheKey, d: new Map(view.list.map(a => [a.id, path(a.feature)])),
        all: view.level === 'districts' ? collection(districtGeography.features) : '', allStates: collection(window.ACCIDENT_GEOGRAPHY.features)};
    }
    base.setAttribute('aria-label', view.level === 'districts' ? 'Interactive map of German districts' : 'Interactive map of German federal states');

    // Legend: one continuous bar (same ramp) for area colours and the scatterplot density.
    const legendBar = host.closest('.overview-map-panel')?.querySelector('.map-scale i');
    if (legendBar) legendBar.style.background = `linear-gradient(90deg,${d3.range(0, 1.001, .25).map(RAMP).join(',')})`;
    // Values at the ends of the bar: per resident the lowest and highest rate, in total 0 (the square-root scale
    // starts there) and the highest count. Accident locations: the colour counts points per screen pixel, which
    // depends on the zoom, so the ends stay "Fewer / More".
    const rate = d3.format(view.scale.max < 20 ? ',.1f' : ',.0f');
    byId('map-scale-low').textContent = scatter ? 'Fewer' : view.perCapita ? rate(view.scale.min) : '0';
    byId('map-scale-high').textContent = scatter ? 'More accidents'
      : view.perCapita ? `${rate(view.scale.max)} accidents per 100,000 residents / year`
      : `${number(view.scale.max)} accidents (total)`;
    // Warning button at the top right (instead of a note in the legend): only when areas are grey for too few cases.
    const shown = view.list.filter(a => !a.unselected), grey = shown.filter(a => a.low).length;
    const areaText = view.level === 'districts' ? 'districts' : 'states';
    const warning = byId('map-warning');
    if (warning) {
      warning.hidden = scatter || !grey;
      if (warning.hidden) warning.open = false;
      else byId('map-warning-text').innerHTML = `<b>${number(grey)} of ${number(shown.length)} ${areaText} are grey.</b><br>`
        + `Those districts have fewer than ${MIN_CASES} accidents in the current selection, making them highly susceptible to significant change in response to population shifts. <br /> <br />
            Select a longer timeframe or fewer filters to include them on the map.`;
    }

    // Area shapes. Clicks (data-overview-kind) and tooltips (data-tooltip) are handled by overview.js and app.js.
    d3.select(base).select('g.map-zoom').selectAll('path.map-area').data(view.list, a => a.id)
      .join('path')
      .each(function (a) {
        const attrs = {
          d: shapeCache.d.get(a.id), 'fill-rule': 'evenodd',
          // No stroke on the shapes: borders and the selection outline are drawn in the border layer.
          fill: a.unselected ? 'url(#unselected-state-pattern)' : scatter ? NO_DATA : a.fill,
          class: `map-area ${a.kind === 'district' ? 'district-area' : 'state-area'}${a.unselected ? ' unselected' : ''}`,
          'data-overview-kind': a.kind, 'data-value': a.id, 'data-tooltip': `${a.name}\n${a.detail}`,
          role: 'button', tabindex: a.kind === 'district' ? '-1' : '0', 'aria-pressed': String(a.selected), 'aria-label': `${a.name}: ${a.detail.replace(/\n/g, '; ')}; ${a.action}`,
        };
        for (const [k, v] of Object.entries(attrs)) this.setAttribute(k, v);
      });

    // Borders: districts (thin, district view only), states, then the selected areas (white halo + orange line).
    const selectedPaths = view.list.filter(a => a.selected).map(a => shapeCache.d.get(a.id)).join(' ');
    borders.querySelector('.map-border-districts').setAttribute('d', shapeCache.all);
    borders.querySelector('.map-border-all').setAttribute('d', shapeCache.allStates);
    borders.querySelector('.map-border-selected-halo').setAttribute('d', selectedPaths);
    borders.querySelector('.map-border-selected').setAttribute('d', selectedPaths);
    highlight(shapeCache.d.has(hovered) ? hovered : null);   // keep the hover outline in place after a resize

    // Zoom to districts selected by the search or outside the map (not to clicks on the map).
    const selection = state.kreise.join(',');
    if (view.level === 'districts') {
      if (zoomRequest) zoomTo(zoomRequest);
      else if (selection !== zoomedSelection && !selectionFromMap && state.kreise.length) zoomTo(state.kreise);
      zoomRequest = null;
      zoomedSelection = selection;
    }
    selectionFromMap = false;

    drawAccidentPoints(width, height);
    applyTransform();
  }

  /** Project all accidents once (unit scale); afterwards only a multiplication per point. */
  async function unitCoordinates() {
    if (unitXY) return unitXY;
    const {lon, lat} = await DATA.loadCoords();
    if (unitXY) return unitXY;
    const unit = d3.geoTransverseMercator().rotate(ROTATE).scale(1).translate([0, 0]);
    const xy = new Float32Array(lon.length * 2);
    for (let i = 0; i < lon.length; i++) { const p = unit([lon[i], lat[i]]); xy[2 * i] = p[0]; xy[2 * i + 1] = p[1]; }
    return unitXY = xy;
  }

  async function drawAccidentPoints(width, height) {
    const generation = ++pointGeneration;
    visibleIncidents = [];
    if (state.mapMode !== 'scatter') {
      show(canvas, false); show(pointsLayer, false);
      setStatus(`${number(current.total)} accidents`, state.mapLevel === 'districts' ? 'Click a district to filter' : 'Click a state to filter');
      return;
    }
    setStatus(`${number(current.total)} accidents`, 'Loading accident locations…');
    try {
      const xy = await unitCoordinates(), {lon: LON, lat: LAT} = await DATA.loadCoords();
      coordsCache = {lon: LON, lat: LAT};
      if (generation !== pointGeneration || state.page !== 'overview') return;

      // Prepare again whenever app.js has recalculated (any filter changed) or the map size changed.
      // Using the shared revision counter means a new filter can never be forgotten here.
      const selectionKey = `${revision()}|${width}|${height}`;
      if (preparedPoints?.key !== selectionKey) {
        // All shared filters except location: unselected locations stay visible as grey context.
        // Per point: map position at zoom 100 % (x, y), selected or context, accident index.
        const filter = createFilter(), KEEP = ~(FILTER.REGIONS|FILTER.KREISE), k = projection.scale(), [tx, ty] = projection.translate();
        const capacity = filter.end - filter.start, x = new Float32Array(capacity), y = new Float32Array(capacity);
        const selected = new Uint8Array(capacity), index = new Uint32Array(capacity);
        let used = 0, matched = 0;
        for (let i = filter.start; i < filter.end; i++) {
          const fail = filter.fail(i);
          if (!filter.matches(i,KEEP)) continue;
          if (!fail) matched++;
          const lon = LON[i], lat = LAT[i];
          if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < 5 || lon > 16 || lat < 47 || lat > 56) continue;
          x[used] = tx + k * xy[2 * i]; y[used] = ty + k * xy[2 * i + 1]; selected[used] = fail ? 0 : 1; index[used] = i;
          used++;
        }
        preparedPoints = {key: selectionKey, count: used, x, y, selected, index, matched};
      }
      renderView(LON, LAT);
    } catch (_) {
      if (generation === pointGeneration) setStatus('', 'Point data could not be loaded. Open this dashboard through the local server.');
    }
  }

  /** Status line below the map: counts left, hint right (shared helper, see shared/charts.js). */
  function setStatus(count, hint = '') {
    setChartStatus('map-status', hint, count);
  }

  /** One accident for the circle layer and its tooltip:
   *  [day, severity, light, surface, vehicles, count, state, lon, lat, hour, kind, type, district]. */
  function incident(i, LON, LAT) {
    return [DATA.day[i], DATA.severity[i], DATA.light[i], DATA.surface[i], DATA.vehicles[i], 1, DATA.land[i], LON[i], LAT[i], DATA.hour[i], DATA.kind[i], DATA.type[i], DATA.kreis[i]];
  }

  /** Draw the prepared selection for the current zoom and view:
   *  - individual accidents as circles with tooltip: all selected ones below INTERACTIVE_LIMIT,
   *    otherwise those inside the view if there are at most VIEW_LIMIT (zoom in to get there);
   *  - everything else on the canvas, counted per screen pixel (grey = unselected states, blue = selection). */
  function renderView(LON, LAT) {
    const P = preparedPoints;
    if (!P) return;
    if (!LON) ({lon: LON, lat: LAT} = coordsCache);
    const {width, height} = size, t = transform, columns = Math.ceil(width), rows = Math.ceil(height);
    const allInteractive = P.matched < INTERACTIVE_LIMIT;

    // One pass over all prepared points: count them per screen pixel (typed arrays: fast, fixed order)
    // and remember the selected accidents in view (for the circles).
    if (!countBuffers || countBuffers.size !== columns * rows) countBuffers = {size: columns * rows, selected: new Uint32Array(columns * rows), context: new Uint32Array(columns * rows)};
    const selectedCounts = countBuffers.selected.fill(0), contextCounts = countBuffers.context.fill(0);
    const inView = [];
    let inViewCount = 0, contextPixels = 0;
    for (let p = 0; p < P.count; p++) {
      const px = Math.round(t.k * P.x[p] + t.x), py = Math.round(t.k * P.y[p] + t.y);
      if (px < 0 || py < 0 || px >= columns || py >= rows) continue;
      const cell = py * columns + px;
      if (P.selected[p]) {
        selectedCounts[cell]++;
        if (++inViewCount <= VIEW_LIMIT) inView.push(P.index[p]);
      } else if (!contextCounts[cell]++) contextPixels++;
    }
    const circles = allInteractive || inViewCount <= VIEW_LIMIT;
    const circleIndices = [];
    if (allInteractive) { for (let p = 0; p < P.count; p++) if (P.selected[p]) circleIndices.push(P.index[p]); }
    else if (circles) circleIndices.push(...inView);
    // Pixels are written directly (much faster than one fillRect per pixel): every occupied screen pixel becomes a
    // square of ~1.3 screen pixels, opacity growing with the logarithm of its count; blue (selection) above grey (context).
    const ratio = Math.max(2, Math.round(window.devicePixelRatio || 1)), dot = Math.ceil(1.3 * ratio);
    const W = Math.ceil(width * ratio), H = Math.ceil(height * ratio);
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d'), image = g.createImageData(W, H), pixels = image.data;
    const paint = (counts, [r, gr, b], alpha, overGrey) => {
      for (let cell = 0; cell < counts.length; cell++) {
        const n = counts[cell];
        if (!n) continue;
        const a = Math.round(255 * alpha(n)), x0 = (cell % columns) * ratio, y0 = ((cell / columns) | 0) * ratio;
        for (let dy = 0; dy < dot && y0 + dy < H; dy++) for (let dx = 0; dx < dot && x0 + dx < W; dx++) {
          const o = ((y0 + dy) * W + x0 + dx) * 4;
          // Overlapping squares keep the stronger one; blue always covers grey.
          if (pixels[o + 3] < a || (overGrey && pixels[o + 2] !== b)) { pixels[o] = r; pixels[o + 1] = gr; pixels[o + 2] = b; pixels[o + 3] = a; }
        }
      }
    };
    paint(contextCounts, [0xa1, 0xa7, 0xaf], n => Math.min(.65, .12 + Math.log1p(n) * .12), false);
    if (!circles) paint(selectedCounts, [0x2a, 0x6f, 0xc5], n => Math.min(.92, .15 + Math.log1p(n) * .14), true);
    g.putImageData(image, 0, 0);
    canvasTransform = t;
    show(canvas, !(circles && !contextPixels));

    // Circles: individual accidents with a tooltip on hover. A click does nothing: a single accident is an
    // example, not a category, so it is not turned into filters.
    visibleIncidents = circleIndices.map(i => incident(i, LON, LAT));
    d3.select(pointsLayer).select('g.map-zoom').selectAll('circle.incident-point').data(visibleIncidents).join('circle')
      .attr('class', 'incident-point').attr('r', 3 / t.k)
      .attr('cx', r => projection([r[7], r[8]])[0]).attr('cy', r => projection([r[7], r[8]])[1])
      .attr('style', 'pointer-events:auto')
      .each(function (r) {
        const hour = String(r[9]).padStart(2, '0'), district = DATA.regions.kreise.displayName[r[12]], land = SOURCE.states[r[6]];
        const place = district === land ? land : `${district} · ${land}`;   // Berlin, Hamburg: district = state
        const tip = `${dateLabel(r[0])} · ${hour}:00–${hour}:59\n${place}\n${KIND_LABELS[r[10]] || 'Other accident'}\n${combinationName(r[4])}\n`
          + `${ATTRIBUTES.severity.labels[ATTRIBUTES.severity.values.indexOf(r[1])]} · ${ATTRIBUTES.light.labels[r[2]]} · ${ATTRIBUTES.surface.labels[r[3]]}`;
        this.setAttribute('data-tooltip', tip);
        this.setAttribute('aria-label', tip);
      });
    show(pointsLayer, circles);
    applyTransform();

    // Left: counts (always "N accidents", plus "M in view" while zoomed); right: what you can do now.
    setStatus(`${number(P.matched)} accidents${t.k > 1.01 ? ` · ${number(inViewCount)} in view` : ''}`,
      circles ? 'Hover a point for details' : 'Zoom in or filter for single accidents');
  }

  return {init, draw};
}
