/** Shared renderer (D3) for Overview's category chart and the two-group comparison.
 *  Timeline: one line per series with a crosshair; the recurring axes (weekday, month, hour) use grouped bars. */
export function createComparisonChart(ctx) {
  const {state, current, byId, ATTRIBUTES, PALETTE, DATES, shouldDraw, chartFrame, drawCycleBars,
    niceMax, escape, number, percent, dateLabel}=ctx;
  const d3=window.d3;
  const LINE_REACH=16; // px: a click this close to a line counts as a click on it
  const dateOf=day=>new Date(DATES[day]+'T00:00:00Z');

  function drawTimeline(mode='categories') {
    if(!current.scope)return;
    const isGroup=mode==='groups';
    const host=byId(isGroup?'groups-chart':'overview-line');
    if(!host)return;
    const width=host.clientWidth, height=host.clientHeight;
    if(width<1||height<1||!shouldDraw(host,width,height,`${mode}|${state.measure}`))return;

    const ungrouped=!isGroup&&state.categoryView==='none';
    const periods=current.comparison.periods;
    const counts=state.axis==='timeline'?current.overviewCounts:current.cycleCounts;
    const data=isGroup?current.groupTrend:ungrouped?
      {series:[{name:'All accidents',color:PALETTE[0],counts}],denominators:counts}:
      current.categoryTrend;
    const visible=data.series.filter(series=>ungrouped||isGroup||
      !state.filters[state.attribute].length||state.filters[state.attribute].includes(series.value));
    const share=state.measure==='share';
    const caption=byId(isGroup?'groups-caption':'overview-resolution');
    const measure=share?'Share of shared base':'Absolute accident counts';

    if(state.axis!=='timeline') {
      // Categories (Overview): a bar filters its category, as a line does in the timeline. All accidents and
      // the two-group chart keep the time filter on bars. Axis labels always filter the time.
      const byCategory=!isGroup&&!ungrouped;
      drawCycleBars(host,byCategory?visible.map(series=>({...series,index:series.value})):visible,data.denominators,periods,share,byCategory?mode:null);
      if(caption)caption.textContent=`Cumulative · ${periods.length} ${state.axis}s · ${measure}`;
      return;
    }
    // index = value the click handlers expect: position of the group, or the category value.
    drawLines(host,mode,periods,ungrouped,share,visible.map(series=>({...series,
      index:isGroup?data.series.indexOf(series):series.value,
      points:series.counts.map((count,i)=>({i,count,
        value:!periods[i].active?null:share?(data.denominators[i]?count/data.denominators[i]*100:0):count}))})));
    const count=periods.filter(period=>period.active).length, unit=current.comparison.unit;
    if(caption)caption.textContent=`Auto · ${count} ${unit}${count===1?'':'s'} · ${measure}`;
  }

  function drawLines(host,mode,periods,ungrouped,share,lines) {
    const n=periods.length;
    const max=share?100:niceMax(d3.max(lines,s=>d3.max(s.points,p=>p.value))||0);
    const {svg,w,h,y,margin}=chartFrame(host,'lines',max,share,`Accident comparison over time, ${current.comparison.unit} intervals`);

    // Time axis: every period sits at its first day, the labels follow the calendar (years, months, days).
    const starts=periods.map(period=>dateOf(period.start));
    const x=n>1?d3.scaleUtc([starts[0],starts[n-1]],[margin.left,margin.left+w]):null;
    const px=i=>x?x(starts[i]):margin.left+w/2;
    const axis=x?d3.axisBottom(x).ticks(Math.max(2,Math.min(7,Math.floor(w/75)))):
      d3.axisBottom(d3.scalePoint([periods[0]?.tick??''],[margin.left,margin.left+w]));
    const axisLayer=svg.select('.chart-x').attr('transform',`translate(0,${margin.top+h})`).call(axis.tickSize(4).tickPadding(5));
    axisLayer.select('.domain').remove();
    axisLayer.selectAll('line').attr('class','plot-tick');
    axisLayer.selectAll('text').attr('class','plot-label');

    const marks=svg.select('.chart-marks');
    const line=d3.line().defined(p=>p.value!==null).x(p=>px(p.i)).y(p=>y(p.value));
    marks.selectAll('path').data(lines,s=>s.name).join('path')
      .attr('class','series-path').attr('stroke',s=>s.color)
      .attr('stroke-dasharray',s=>s.dash||null).attr('d',s=>line(s.points));
    // A period without neighbours (single period, months selected with gaps) has no line: draw a dot.
    const missing=(s,i)=>(s.points[i]?.value??null)===null;
    marks.selectAll('circle').data(lines.flatMap(s=>s.points.filter((p,i)=>!missing(s,i)&&missing(s,i-1)&&missing(s,i+1)).map(p=>({s,p})))).join('circle')
      .attr('class','series-dot').attr('r',3).attr('cx',d=>px(d.p.i)).attr('cy',d=>y(d.p.value)).attr('fill',d=>d.s.color);
    marks.selectAll('text').data(current.scope.empty?['No overlapping dates']:[]).join('text')
      .attr('class','plot-label').attr('x',margin.left+10).attr('y',margin.top+15).text(text=>text);

    // Crosshair: all series of the nearest period. The overlay carries the attributes the click handlers read.
    const front=svg.select('.chart-front'), active=d3.range(n).filter(i=>periods[i].active);
    const guide=front.selectAll('line').data([null]).join('line').attr('class','chart-guide')
      .attr('y1',margin.top).attr('y2',margin.top+h);
    const dots=front.selectAll('circle').data(lines,s=>s.name).join('circle').attr('class','chart-guide-dot')
      .attr('r',4).attr('fill',s=>s.color);
    const overlay=front.selectAll('rect').data([null]).join('rect').attr('class','chart-hover')
      .attr('x',margin.left-6).attr('y',margin.top-6).attr('width',w+12).attr('height',h+12);
    // The overlay must stay above the dots (joined dots are appended after it).
    overlay.raise();

    function hide() {
      guide.style('display','none');dots.style('display','none');
      for(const name of ['data-tooltip','data-series-mode','data-series-index','data-overview-kind','data-value'])overlay.attr(name,null);
      overlay.style('cursor','default');
      svg.selectAll('.series-path').classed('is-muted',false);
    }
    function update(event) {
      hide();
      if(!active.length||!lines.length)return;
      const [mx,my]=d3.pointer(event,svg.node());
      const i=d3.least(active,k=>Math.abs(px(k)-mx)), period=periods[i];
      const distance=s=>Math.abs(y(s.points[i].value)-my), nearest=d3.least(lines,distance);
      const onLine=!ungrouped&&distance(nearest)<=LINE_REACH?nearest:null;
      guide.style('display',null).attr('x1',px(i)).attr('x2',px(i));
      dots.style('display',null).attr('cx',px(i)).attr('cy',s=>y(s.points[i].value));
      svg.selectAll('.series-path').classed('is-muted',s=>onLine!==null&&s!==onLine);
      const dates=period.start===period.end?dateLabel(period.start):`${dateLabel(period.start)} – ${dateLabel(period.end)}`;
      const value=s=>number(s.points[i].count)+(share?` · ${percent(s.points[i].value)}`:'');
      const rows=ungrouped?[`${value(lines[0])} accidents`]:lines.map(s=>`${s.name}: ${value(s)}`);
      const hint=ungrouped?'Click to filter this time period':
        onLine?`Click to filter ${onLine.name}`:`Click a line to filter this ${mode==='groups'?'group':'category'}`;
      overlay.attr('data-tooltip',[dates,...rows,hint].join('\n'));
      if(ungrouped)overlay.attr('data-overview-kind','period').attr('data-value',i).style('cursor','pointer');
      else if(onLine)overlay.attr('data-series-mode',mode).attr('data-series-index',onLine.index).style('cursor','pointer');
    }
    hide();
    overlay.on('pointermove pointerdown',update).on('pointerleave',hide);
  }

  function drawCategoryLegend() {
    const host=byId('overview-legend');
    if(!host)return;
    if(state.categoryView==='none'){host.innerHTML='';return;}
    const attr=ATTRIBUTES[state.attribute], selected=[...new Set(ctx.visibleSelections().flatMap(s=>s.filters[state.attribute]))];
    host.innerHTML=attr.values.map((value,i)=>`<button class="legend-item ${selected.length&&!selected.includes(value)?'is-dimmed':''}" style="--series:${attr.colors[i]}" data-category="${value}" aria-pressed="${selected.includes(value)}"><span class="legend-dot"></span>${escape(attr.labels[i])}</button>`).join('');
  }
  return {drawTimeline,drawCategoryLegend};
}
