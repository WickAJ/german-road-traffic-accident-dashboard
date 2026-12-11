/** Overview. This module owns this page's charts and event listeners. The map is drawn by map.js (D3). */
import {createOverviewMap} from './map.js';

export function createOverviewPage(ctx) {
  const {state, current, SOURCE, LAST, MONTHS, MONTH_STARTS, ATTRIBUTES, byId, escape, number, dateLabel, commit, choosePeriod, selectMonths, combinationName, periodFor, DATA, FILTER, createFilter, drawTimeline, drawCategoryLegend, toggleCategory, chooseSeries, toggleKreis, setChartStatus}=ctx;
  const map=createOverviewMap(ctx);
  function activateOverview(mark){
    const kind=mark.dataset.overviewKind,value=mark.dataset.value;
    if(kind==='period'){choosePeriod(+value);return;}
    if(kind==='district'){toggleKreis(value);return;}
    if(kind==='region'){state.regions=state.regions.includes(value)?state.regions.filter(v=>v!==value):[...state.regions,value];}
    else{const months=kind==='year'?Array.from({length:12},(_,i)=>(+value-2020)*12+i):kind==='month-column'?Array.from({length:6},(_,i)=>i*12+(+value)):[+value];
      selectMonths(months);}
    commit();
  }
function heatSelectionActive(){return ctx.visibleSelections().some(state=>state.months.length||state.years.length||state.time||state.cycles.month.length||state.from!==0||state.to!==LAST);}
  function overviewSelected(m){const period=periodFor(m,1);return !!heatSelectionActive()&&ctx.visibleSelections().some(state=>period.start<=state.to&&period.end>=state.from&&(!state.months.length||state.months.includes(m))&&(!state.years.length||state.years.includes(2020+Math.floor(m/12)))&&(!state.cycles.month.length||state.cycles.month.includes(m%12))&&(!state.time||period.start<=state.time.end&&period.end>=state.time.start));}
  function drawOverview(){
    if(state.page!=='overview'||!current.scope)return;
    map.draw();
    drawCategoryLegend();drawTimeline();
    if(state.timePattern==='weekdayHour')drawWeekdayHourHeatmap();else drawMonthYearHeatmap();
    setHints();
  }

  /** Hint lines below the timeline and the heatmap (like the one below the map): what a click filters. */
  function setHints(){
    const byCategory=state.categoryView!=='none';
    const line=state.axis==='timeline'?
      (byCategory?'Click a line or legend entry to filter its category':'Click the chart to filter a time period'):
      (byCategory?`Click a bar to filter its category, an axis label to filter the ${state.axis}`:`Click a bar or axis label to filter the ${state.axis}`);
    const heat=state.timePattern==='weekdayHour'?
      'Click a box to filter a weekday and hour, a label for the whole row or column':
      'Click a box to filter a month, a label for the whole row or column';
    setChartStatus('overview-line-status',line);
    setChartStatus('overview-heat-status',heat);
  }


  /* ---------- Time patterns: both heatmaps are drawn with D3 ----------
     drawHeatmap() is shared. Each view only describes its rows, columns and cells.
     Clicks are not handled here: cells and labels carry data-* attributes that the
     existing click handlers read (data-overview-kind for Month × year in init(),
     data-wh-* for Hour × weekday). */
  const WEEKDAY_SHORT=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const WEEKDAY_LONG=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const hourLabel=h=>`${String(h).padStart(2,'0')}:00–${String(h).padStart(2,'0')}:59`;
  const range=n=>Array.from({length:n},(_,i)=>i);

  /**
   * host     – container element (the SVG fills it)
   * rows     – [{key, label, selected, attrs}]  row labels on the left
   * columns  – [{key, label, selected, attrs}]  column labels on top
   * cells    – [{row, col, count, selected, dimmed, tooltip, attrs}]
   * options  – {labelWidth, labelEvery}: labelEvery shows only every n-th column label; all columns stay clickable
   * attrs are written as attributes onto the element (e.g. data-overview-kind).
   */
  function drawHeatmap(host,rows,columns,cells,{labelWidth=30,labelEvery=1,unit='accidents'}={}){
    const d3=window.d3;
    if(!d3){host.textContent='D3 not found – check lib/d3.min.js';return;}
    host.querySelectorAll(':scope > :not(svg)').forEach(node=>node.remove());
    const width=host.clientWidth,height=host.clientHeight;
    if(width<1||height<1)return;

    // Label column, 18px header row, 2px gaps between the boxes.
    const gap=2,headerHeight=18,left=labelWidth+gap,top=headerHeight+gap;
    const x=d3.scaleBand().domain(columns.map(c=>c.key)).range([left,width]).paddingInner(Math.min(.5,gap*columns.length/Math.max(1,width-left)));
    const y=d3.scaleBand().domain(rows.map(r=>r.key)).range([top,height]).paddingInner(Math.min(.5,gap*rows.length/Math.max(1,height-top)));

    // Quantity palette (shared/colors.js), the same blue scale as the map: fewest = lightest, most = darkest.
    const [min,max]=d3.extent(cells,c=>c.count);
    // Legend below the heatmap: lowest and highest box, the bar between them uses the same colours.
    byId('heat-scale-low').textContent=number(min??0);
    byId('heat-scale-high').textContent=`${number(max??0)} ${unit}`;
    const share=d3.scaleLinear().domain([min,min+Math.max(1,max-min)]).range([0,1]);
    const color=c=>ctx.COLORS.quantity(share(c.count));
    const bar=host.closest('.overview-heat-panel')?.querySelector('.heat-scale i');
    if(bar)bar.style.background=`linear-gradient(90deg,${d3.range(0,1.001,.25).map(ctx.COLORS.quantity).join(',')})`;
    const setAttrs=selection=>selection.each(function(item){for(const [name,value] of Object.entries(item.attrs||{}))this.setAttribute(name,value);});

    const svg=d3.select(host).selectAll('svg').data([null]).join('svg').attr('width',width).attr('height',height).attr('role','group');

    // Cells: enter with their colour, then fade to new colours when the data changes.
    svg.selectAll('rect.tp-cell').data(cells,c=>`${c.row}|${c.col}`)
      .join(enter=>enter.append('rect').attr('fill',color))
      .attr('class',c=>`tp-cell${c.selected?' selected':c.dimmed?' is-dimmed':''}`)
      .attr('x',c=>x(c.col)).attr('y',c=>y(c.row)).attr('width',x.bandwidth()).attr('height',y.bandwidth())
      .attr('rx',Math.min(4,x.bandwidth()/4)).attr('data-tooltip',c=>c.tooltip)
      .call(setAttrs)
      .transition().duration(250).attr('fill',color);

    // Column labels (top) and row labels (left).
    svg.selectAll('text.tp-col').data(columns.filter((c,i)=>i%labelEvery===0),c=>c.key).join('text')
      .attr('class',c=>`tp-label tp-col${c.selected?' selected':''}`)
      .attr('x',c=>x(c.key)+x.bandwidth()/2).attr('y',headerHeight-5).attr('text-anchor','middle')
      .text(c=>c.label).call(setAttrs);
    // Click areas for every column head, also where the label is left out for lack of space (on top of the label text).
    svg.selectAll('rect.tp-col-hit').data(columns,c=>c.key).join('rect')
      .attr('class','tp-col-hit').attr('x',c=>x(c.key)).attr('y',0).attr('width',x.bandwidth()).attr('height',headerHeight)
      .call(setAttrs);
    svg.selectAll('text.tp-row').data(rows,r=>r.key).join('text')
      .attr('class',r=>`tp-label tp-row${r.selected?' selected':''}`)
      .attr('x',0).attr('y',r=>y(r.key)+y.bandwidth()/2).attr('dominant-baseline','middle')
      .text(r=>r.label).call(setAttrs);
    // Click areas for the row labels (same hover box as the column heads), on top of the label text.
    svg.selectAll('rect.tp-row-hit').data(rows,r=>r.key).join('rect')
      .attr('class','tp-row-hit').attr('x',0).attr('y',r=>y(r.key)).attr('width',labelWidth).attr('height',y.bandwidth())
      .call(setAttrs);
  }

  // Month × year: 12 months × 6 years. Uses current.heatContext (counts keep their full context).
  function drawMonthYearHeatmap(){
    const years=range(6),months=range(12),active=!!heatSelectionActive();
    // A year or month label is marked when all of its months are selected.
    const rows=years.map(y=>({key:y,label:String(2020+y),selected:active&&months.every(m=>overviewSelected(y*12+m)),
      attrs:{'data-overview-kind':'year','data-value':2020+y,'aria-label':`Toggle all months in ${2020+y}`,'data-tooltip':`${2020+y}\nClick to select or remove all months`}}));
    const columns=months.map(m=>({key:m,label:MONTHS[m],selected:active&&years.every(y=>overviewSelected(y*12+m)),
      attrs:{'data-overview-kind':'month-column','data-value':m,'aria-label':`Toggle ${MONTHS[m]} across all years`,'data-tooltip':`${MONTHS[m]}, all years\nClick to select or remove`}}));
    const cells=years.flatMap(y=>months.map(m=>{
      const i=y*12+m,count=current.heatContext[i],selected=!!overviewSelected(i);
      return {row:y,col:m,count,selected,dimmed:!selected&&active,tooltip:`${MONTHS[m]} ${2020+y}\n${number(count)} accidents`,
        attrs:{'data-overview-kind':'month','data-value':i,'aria-pressed':String(selected),'aria-label':`${MONTHS[m]} ${2020+y}: ${number(count)} accidents; toggle month`}};
    }));
    drawHeatmap(byId('overview-heatmap'),rows,columns,cells,{labelWidth:30,unit:'accidents per month'});
  }

  // Hour × weekday: 24 hours × 7 weekdays. Uses current.weekdayHour (needs the hour data, see app.js).
  function drawWeekdayHourHeatmap(){
    const counts=current.weekdayHour;
    if(!counts)return; // app.js shows a loading message until the hour data is available
    const host=byId('overview-weekday-heatmap'),days=range(7),hours=range(24);
    const selections=ctx.visibleSelections(),active=selections.some(s=>s.cycles.weekday.length||s.cycles.hour.length);
    const picked=(d,h)=>active&&selections.some(s=>(!s.cycles.weekday.length||s.cycles.weekday.includes(d))&&(!s.cycles.hour.length||s.cycles.hour.includes(h)));
    // A label is marked when its whole row or column is selected.
    const rows=days.map(d=>({key:d,label:WEEKDAY_SHORT[d],selected:hours.every(h=>picked(d,h)),
      attrs:{'data-wh-row':d,'aria-label':`Select all hours on ${WEEKDAY_LONG[d]}`,'data-tooltip':`${WEEKDAY_LONG[d]}, all hours\nClick to select or remove`}}));
    const columns=hours.map(h=>({key:h,label:String(h).padStart(2,'0'),selected:days.every(d=>picked(d,h)),
      attrs:{'data-wh-col':h,'aria-label':`Select ${hourLabel(h)} on all weekdays`,'data-tooltip':`${hourLabel(h)}, all weekdays\nClick to select or remove`}}));
    const cells=days.flatMap(d=>hours.map(h=>{
      const count=counts[d*24+h],selected=picked(d,h);
      return {row:d,col:h,count,selected,dimmed:!selected&&active,tooltip:`${WEEKDAY_LONG[d]}, ${hourLabel(h)}\n${number(count)} accidents\nClick to filter this weekday and hour`,
        attrs:{'data-wh-day':d,'data-wh-hour':h,'aria-pressed':String(selected),'aria-label':`${WEEKDAY_LONG[d]} ${hourLabel(h)}: ${number(count)} accidents; filter this weekday and hour`}};
    }));
    const step=(host.clientWidth-34)/24;
    drawHeatmap(host,rows,columns,cells,{labelWidth:30,labelEvery:step<14?3:step<22?2:1,unit:'accidents per weekday and hour'});
  }

  // Cell click: select exactly this weekday + hour, or clear it if it is already the only selection.
  function chooseWeekdayHour(day,hour){
    ctx.selectPlot({'cycles.weekday':[day],'cycles.hour':[hour]});
  }

  // Label click: the whole row (weekday) or column (hour). Several rows, or several columns, combine;
  // coming from a single cell or from columns, a row click starts a new row selection (and vice versa).
  function chooseWeekdayLine(key,value){
    const other=key==='weekday'?'hour':'weekday',values=state.cycles[key];
    if(state.cycles[other].length){state.cycles[other]=[];state.cycles[key]=[value];}
    else state.cycles[key]=values.includes(value)?values.filter(v=>v!==value):[...values,value].sort((a,b)=>a-b);
    commit();
  }

  function syncControls() {
    const weekdayHour=state.timePattern==='weekdayHour';
    byId('overview-page').querySelectorAll('[data-time-pattern]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.timePattern===state.timePattern)));
    byId('overview-heatmap').hidden=weekdayHour;byId('overview-weekday-heatmap').hidden=!weekdayHour;
    byId('overview-time-axis').querySelectorAll('[data-overview-axis]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.overviewAxis===state.axis)));byId('overview-category').value=state.categoryView==='none'?'none':state.attribute;
  }
  function init() {
    byId('overview-page').querySelectorAll('[data-time-pattern]').forEach(button=>button.addEventListener('click',()=>{if(state.timePattern===button.dataset.timePattern)return;state.timePattern=button.dataset.timePattern;commit();}));
    const chooseWeekdayMark=mark=>{
      if(mark.dataset.whDay!==undefined)chooseWeekdayHour(+mark.dataset.whDay,+mark.dataset.whHour);
      else if(mark.dataset.whRow!==undefined)chooseWeekdayLine('weekday',+mark.dataset.whRow);
      else chooseWeekdayLine('hour',+mark.dataset.whCol);
    };
    byId('overview-weekday-heatmap').addEventListener('click',e=>{const mark=e.target.closest('[data-wh-day],[data-wh-row],[data-wh-col]');if(mark)chooseWeekdayMark(mark);});
    byId('overview-weekday-heatmap').addEventListener('keydown',e=>{const mark=e.target.closest('[data-wh-day],[data-wh-row],[data-wh-col]');if(mark&&['Enter',' '].includes(e.key)){e.preventDefault();chooseWeekdayMark(mark);}});
    byId('overview-category').addEventListener('change',e=>{state.categoryView=e.target.value;if(e.target.value!=='none')state.attribute=e.target.value;commit();});
    byId('overview-page').addEventListener('click',e=>{const category=e.target.closest('[data-category]'),series=e.target.closest('[data-series-mode]');if(category)toggleCategory(state.attribute,+category.dataset.category);else if(series)chooseSeries(series.dataset.seriesMode,+series.dataset.seriesIndex);});
    byId('overview-page').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('[data-series-mode]')&&e.target.tagName.toLowerCase()!=='button'){e.preventDefault();chooseSeries(e.target.dataset.seriesMode,+e.target.dataset.seriesIndex);}});

  map.init();

    byId('overview-time-axis').addEventListener('click',e=>{const button=e.target.closest('[data-overview-axis]');if(!button||button.dataset.overviewAxis===state.axis)return;state.axis=button.dataset.overviewAxis;commit();});
    byId('overview-page').addEventListener('click',e=>{
      // "Map shows": one choice for display and measure (areas per 100k / areas total / accident locations).
      const show=e.target.closest('[data-map-show]');if(show){const v=show.dataset.mapShow;if(v==='scatter')state.mapMode='scatter';else{state.mapMode='choropleth';state.mapMeasure=v;}commit(false);return;}
      const level=e.target.closest('[data-map-level]');if(level){state.mapLevel=level.dataset.mapLevel;commit(false);return;}
      const overview=e.target.closest('[data-overview-kind]');if(overview){activateOverview(overview);return;}
    });
    byId('overview-page').addEventListener('keydown',e=>{
      if(!['Enter',' '].includes(e.key))return;
      if(e.target.matches('[data-overview-kind]')&&e.target.tagName.toLowerCase()!=='button'){e.preventDefault();activateOverview(e.target);return;}
    });

  }
  return {init,syncControls,render(){drawOverview();}};
}
