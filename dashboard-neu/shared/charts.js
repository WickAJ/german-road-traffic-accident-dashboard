/** Chart helpers shared by Overview and Time & categories (drawn with D3). */
export function createChartTools(ctx){
  const {state,number,percent}=ctx;
  const d3=window.d3;
  const MARGIN={left:43,right:14,top:12,bottom:25};

  function niceMax(value){if(!value)return 4;const step=value/4,power=10**Math.floor(Math.log10(step)),nice=[1,2,2.5,5,10].find(n=>n*power>=step)*power;return Math.ceil(value/nice)*nice;}

  /** SVG with horizontal grid lines and y axis (0 … max, five values).
   *  kind separates chart types that share one host: a different kind starts with an empty SVG.
   *  Layers in drawing order: chart-y, chart-x, chart-marks, chart-front. */
  function chartFrame(host,kind,max,share,label){
    const width=host.clientWidth,height=host.clientHeight;
    const w=Math.max(1,width-MARGIN.left-MARGIN.right),h=Math.max(8,height-MARGIN.top-MARGIN.bottom);
    let svg=d3.select(host).select('svg');
    if(svg.empty()||svg.attr('data-chart')!==kind){
      host.replaceChildren();
      svg=d3.select(host).append('svg').attr('data-chart',kind).attr('role','group');
      for(const layer of ['chart-y','chart-x','chart-marks','chart-front'])svg.append('g').attr('class',layer);
    }
    svg.attr('width',width).attr('height',height).attr('aria-label',label);
    const y=d3.scaleLinear([0,max],[MARGIN.top+h,MARGIN.top]);
    const axis=d3.axisLeft(y).tickValues([0,.25,.5,.75,1].map(part=>part*max)).tickSize(-w).tickPadding(8)
      .tickFormat(value=>share?`${value}%`:value>=1000?`${value/1000}k`:number(value));
    const layer=svg.select('.chart-y').attr('transform',`translate(${MARGIN.left},0)`).call(axis);
    layer.select('.domain').remove();
    layer.selectAll('line').attr('class','plot-grid');
    layer.selectAll('text').attr('class','plot-label');
    return {svg,width,height,w,h,y,margin:MARGIN};
  }

  /** Grouped bars per weekday, calendar month or hour.
   *  Axis labels always toggle the time filter (app.js reads the data-cycle-* attributes).
   *  Bars do the same, unless seriesMode is given: then, like a line in the timeline, a bar filters its series
   *  (data-series-mode / data-series-index, read by the page; series need an index). */
  function drawCycleBars(host,series,denominators,periods,share=false,seriesMode=null){
    if(host.clientWidth<1||host.clientHeight<1)return;
    const axis=state.axis,selected=state.cycles[axis],n=periods.length;
    const values=series.map(s=>({...s,ys:s.counts.map((count,i)=>share?(denominators[i]?count/denominators[i]*100:0):count)}));
    const max=share?100:niceMax(d3.max(values,s=>d3.max(s.ys))||0);
    const {svg,width,height,w,h,y,margin}=chartFrame(host,'cycle',max,share,`Cumulative accidents by ${axis}, grouped bars`);
    const x=d3.scaleBand(d3.range(n),[margin.left,margin.left+w]).paddingInner(.18).paddingOuter(.09);
    const inner=d3.scaleBand(d3.range(values.length),[0,x.bandwidth()]);
    const isSelected=i=>selected.includes(i),isDimmed=i=>selected.length>0&&!isSelected(i);

    const every=axis==='hour'?(width<450?4:2):axis==='month'&&width<420?2:1;
    const labels=svg.select('.chart-x').selectAll('text').data(d3.range(0,n,every),i=>i).join('text')
      .attr('class',i=>`plot-label cycle-label${isSelected(i)?' is-selected':''}`).attr('text-anchor','middle')
      .attr('x',i=>x(i)+x.bandwidth()/2).attr('y',height-4)
      .text(i=>periods[i].tick);
    // Click areas below every bar group (also where the label is left out for lack of space), on top of the labels;
    // same hover box and orange label as the row and column labels of the Time patterns heatmap.
    svg.select('.chart-x').selectAll('rect.cycle-hit').data(d3.range(n),i=>i).join('rect')
      .attr('class','cycle-hit').attr('x',i=>x(i)).attr('width',x.bandwidth())
      .attr('y',height-17).attr('height',16).attr('rx',3)
      .attr('data-cycle-key',axis).attr('data-cycle-value',i=>i).attr('role','button').attr('tabindex',0)
      .attr('aria-pressed',i=>String(isSelected(i))).attr('aria-label',i=>`Filter by ${periods[i].label}`)
      .attr('data-tooltip',i=>`${periods[i].label}\nClick to select or remove`)
      .on('pointerenter',(event,i)=>labels.classed('is-hover',j=>j===i))
      .on('pointerleave',()=>labels.classed('is-hover',false));

    const bars=values.flatMap((s,j)=>d3.range(n).map(i=>({s,j,i,count:s.counts[i],value:s.ys[i]})));
    svg.select('.chart-marks').selectAll('rect').data(bars,b=>`${b.j}|${b.i}`).join('rect')
      .attr('class',b=>`cycle-bar${isDimmed(b.i)?' is-dimmed':''}${isSelected(b.i)?' is-selected':''}`)
      .attr('x',b=>x(b.i)+inner(b.j)).attr('width',Math.max(.5,inner.bandwidth()-1))
      .attr('y',b=>y(b.value)).attr('height',b=>Math.max(2,h*b.value/max))
      .attr('fill',b=>b.s.color)
      .attr('data-count',b=>b.count)
      .attr('data-cycle-key',seriesMode?null:axis).attr('data-cycle-value',b=>seriesMode?null:b.i)
      .attr('data-series-mode',seriesMode).attr('data-series-index',b=>seriesMode?b.s.index:null)
      .attr('role','button').attr('tabindex',0).attr('aria-pressed',b=>seriesMode?null:String(isSelected(b.i)))
      .attr('aria-label',b=>`${periods[b.i].label}: ${b.s.name}, ${number(b.count)} accidents; ${seriesMode?`filter ${b.s.name}`:'toggle time filter'}`)
      .attr('data-tooltip',b=>{const label=periods[b.i].label;
        return `${b.s.name}\n${label}${axis==='hour'?`–${label.slice(0,2)}:59`:''}\n${number(b.count)} accidents${share?` · ${percent(b.value)}`:''}\n${seriesMode?`Click to filter ${b.s.name}`:'Click to toggle this time filter'}`;});
  }

  /** Status line below a chart: <div id="…" class="chart-status" role="status"></div> in the page HTML.
   *  hint (right, e.g. what a click does) and optional count (left). target = element or id. */
  function setChartStatus(target,hint='',count=''){
    const status=typeof target==='string'?document.getElementById(target):target;
    if(!status)return;
    let left=status.querySelector('.chart-status-count'),right=status.querySelector('.chart-status-hint');
    if(!left){
      status.replaceChildren(left=document.createElement('span'),right=document.createElement('span'));
      left.className='chart-status-count';right.className='chart-status-hint';
    }
    left.textContent=count;right.textContent=hint;
    status.title=[count,hint].filter(Boolean).join(' · ');
  }

  return {niceMax,chartFrame,drawCycleBars,setChartStatus};
}
