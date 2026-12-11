/** Vehicle intersections · UpSet (panel 1, drawn with D3).
 *  Every column is one exact vehicle combination: the bar counts its accidents, the connected dots in the
 *  matrix below show which vehicle types were involved. Click a column to filter that combination,
 *  click a vehicle name to select every combination with that vehicle (shared filter "Vehicle · All").
 *  Elements are joined by key (combination code, vehicle bit), so they stay in place between redraws. No animations. */

export function createUpset(ctx) {
  const {state, current, ATTRIBUTES, PALETTE, byId, number, chooseCombination, combinationName, niceMax, commit, combinations, plotLeft, setChartStatus}=ctx;
  const d3=window.d3;
  const axisLabel=value=>value>=1000?(value/1000).toFixed(value>=100000?0:1)+'k':number(value);
  const LAYERS=['ix-cols','ix-section','ix-y','ix-rows','ix-combos','ix-empty'];

  /** SVG with one layer per part (drawing order = LAYERS). */
  function frame(host,width,height){
    let svg=d3.select(host).select('svg');
    if(svg.empty()){
      svg=d3.select(host).append('svg').attr('role','group').attr('aria-label','Accidents per exact vehicle combination');
      for(const layer of LAYERS)svg.append('g').attr('class',layer);
    }
    return svg.attr('width',width).attr('height',height);
  }

  function draw(){
    if(state.page!=='relationships'||!current.scope)return;
    const host=byId('upset-plot'),width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;
    const {sorted,shown,order}=combinations();
    const all=state.intersectionView==='all',what=all?`All ${sorted.length} combinations`:`${shown.length} most frequent of ${sorted.length} combinations`;
    const by=order==='severe'?`sorted by share of ${ctx.measure?.()==='ksi'?'accidents with killed or seriously injured':'fatal accidents'}${all?' (fewer than 30 accidents last)':''}`:'sorted by number of accidents';
    byId('upset-range').textContent=sorted.length?`${what} · ${by}`:'No matching combinations';byId('upset-message').hidden=true;
    document.querySelectorAll('[data-intersection-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.intersectionView===state.intersectionView)));
    byId('ix-clear').hidden=!state.combinations.length&&!state.filters.vehicles.length; // "Remove selection" only with a selection
    document.querySelectorAll('[data-ix-order]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ixOrder===order)));

    // layout: bars on top, vehicle matrix below; the matrix keeps its row height, the bars take the rest
    const vehicles=ATTRIBUTES.vehicles,rowsN=vehicles.values.length;
    const left=plotLeft(),right=14,plotW=width-left-right,step=plotW/Math.max(1,shown.length);
    const rowGap=Math.max(12,Math.min(18,(height-90)/rowsN*.55)),matrixBottom=height-rowGap/2-4,matrixTop=matrixBottom-(rowsN-1)*rowGap;
    const top=16,barBottom=matrixTop-rowGap/2-12,bw=Math.min(30,step*.6),max=niceMax(d3.max(shown,([,n])=>n)||0);
    const x=d3.scaleBand(d3.range(shown.length),[left,width-right]),cx=i=>x(i)+x.bandwidth()/2; // column centre
    const y=d3.scaleLinear([0,max],[barBottom,top]);                                                 // accidents
    const row=d3.scalePoint(d3.range(rowsN),[matrixTop,matrixBottom]);                               // vehicle rows
    // vehicles selected by name ("Vehicle · All"): every column that contains one of them counts as selected
    const vehicleFilter=state.filters.vehicles;
    const columns=shown.map(([code,count],i)=>{
      const selected=state.combinations.includes(code)||vehicleFilter.some(bit=>code&bit),label=combinationName(code);
      return {code,count,i,selected,label,color:selected?PALETTE[1]:PALETTE[0],cx:cx(i),
        rows:vehicles.values.flatMap((bit,j)=>code&bit?[j]:[])};
    });

    const svg=frame(host,width,height);

    // column backgrounds (hover, selected, focus from the danger map)
    svg.select('.ix-cols').selectAll('rect').data(columns,c=>c.code).join('rect')
      .attr('class',c=>`ix-col${c.selected?' selected':''}${ctx.focus?.()===c.code?' focus':''}`)
      .attr('data-col',c=>c.i).attr('data-code',c=>c.code)
      .attr('x',c=>c.cx-step/2+1).attr('y',top-6).attr('width',step-2).attr('height',matrixBottom+rowGap/2-top+6).attr('rx',3);
    svg.select('.ix-section').selectAll('text').data(['ACCIDENTS']).join('text')
      .attr('class','intersection-section').attr('x',0).attr('y',top-4).text(t=>t);

    // y axis: three grid lines with labels
    const ticks=svg.select('.ix-y').selectAll('g').data([0,1,2]).join(enter=>{const g=enter.append('g');g.append('line');g.append('text');return g;});
    ticks.select('line').attr('class',j=>`plot-grid${j?'':' base'}`)
      .attr('x1',left).attr('x2',width-right).attr('y1',j=>y(max*j/2)).attr('y2',j=>y(max*j/2));
    ticks.select('text').attr('class','plot-label').attr('text-anchor','end')
      .attr('x',left-8).attr('y',j=>y(max*j/2)+3).text(j=>axisLabel(max*j/2));

    // vehicle rows: striped background and the name (click = toggle it in the exact combination)
    const rows=svg.select('.ix-rows').selectAll('g.ix-row').data(vehicles.values.map((bit,j)=>({bit,j,label:vehicles.labels[j],selected:vehicleFilter.includes(bit)})),r=>r.bit)
      .join(enter=>{
        const g=enter.append('g').attr('class','ix-row');
        g.append('rect').attr('fill-opacity',.6);
        const button=g.append('g').attr('role','button').attr('tabindex',0);
        button.append('rect');button.append('text').attr('text-anchor','end');
        return g;
      });
    rows.select('rect').attr('x',left).attr('y',r=>row(r.j)-rowGap/2).attr('width',plotW).attr('height',rowGap)
      .attr('fill',r=>r.j%2?'#f4f7fc':'#fff');
    const names=rows.select('g').attr('data-vehicle-bit',r=>r.bit).attr('aria-pressed',r=>String(r.selected))
      .attr('aria-label',r=>`Select all combinations with ${r.label}`)
      .attr('data-tooltip',r=>`${r.label}
Click to ${r.selected?'remove':'select'} all combinations with ${r.label}`);
    names.select('rect').attr('x',0).attr('y',r=>row(r.j)-rowGap/2).attr('width',left-5).attr('height',rowGap)
      .attr('fill',r=>r.selected?'#fff0df':'transparent');
    names.select('text').attr('class',r=>`upset-mode-label ${r.selected?'selected':''}`)
      .attr('x',left-10).attr('y',r=>row(r.j)+3).text(r=>r.label);

    // columns: bar + matrix dots (click = filter exact combination)
    const combos=svg.select('.ix-combos').selectAll('g').data(columns,c=>c.code)
      .join(enter=>{
        const g=enter.append('g').attr('role','button').attr('tabindex',0);
        g.append('rect').attr('fill','transparent');
        g.append('rect').attr('class','intersection-bar').attr('rx',2);
        return g;
      })
      .attr('data-combo',c=>c.code).attr('data-col',c=>c.i).attr('aria-pressed',c=>String(c.selected))
      .attr('aria-label',c=>`${c.label}: ${number(c.count)} accidents; toggle exact combination`)
      .attr('data-tooltip',c=>`${c.label}\n${number(c.count)} accidents`);
    combos.order();
    combos.select('rect').attr('x',c=>c.cx-step/2+1).attr('y',top).attr('width',step-2).attr('height',matrixBottom+rowGap/2-top);
    combos.select('.intersection-bar').attr('x',c=>c.cx-bw/2).attr('y',c=>y(c.count))
      .attr('width',bw).attr('height',c=>Math.max(1,barBottom-y(c.count))).attr('fill',c=>c.color);
    // connector between the involved vehicles (below the dots)
    combos.selectAll('line').data(c=>c.rows.length>1?[c]:[]).join(enter=>enter.insert('line','circle'))
      .attr('x1',c=>c.cx).attr('x2',c=>c.cx).attr('y1',c=>row(c.rows[0])).attr('y2',c=>row(c.rows.at(-1)))
      .attr('stroke',c=>c.color).attr('stroke-width',2);
    combos.selectAll('circle').data(c=>vehicles.values.map((bit,j)=>({c,j,on:!!(c.code&bit)}))).join('circle')
      .attr('cx',d=>d.c.cx).attr('cy',d=>row(d.j)).attr('r',d=>Math.min(d.on?4:2.3,step*(d.on?.3:.18)))
      .attr('fill',d=>d.on?d.c.color:'#d8e1ed');

    // status line below the chart: selected columns left, what a click does right
    const chosen=columns.filter(c=>c.selected).length;
    setChartStatus('upset-status','Click a column to select its combination · click a vehicle name to select all its combinations',chosen?`${chosen} of ${shown.length} combinations selected`:'');

    svg.select('.ix-empty').selectAll('text').data(shown.length?[]:['No matching records']).join('text')
      .attr('class','plot-label').attr('x',left+20).attr('y',top+30).text(t=>t);
  }

  function init(){
    const panel=byId('ix-panel'),plot=byId('upset-plot');
    byId('ix-clear').addEventListener('click',()=>{state.combinations=[];state.filters.vehicles=[];commit();});
    panel.querySelectorAll('[data-intersection-view]').forEach(b=>b.addEventListener('click',()=>{state.intersectionView=b.dataset.intersectionView;commit(false);}));
    const act=el=>{
      const combo=el.closest('[data-combo]');if(combo){chooseCombination(+combo.dataset.combo);return true;}
      const vehicle=el.closest('[data-vehicle-bit]');if(vehicle){ctx.toggleCategory('vehicles',+vehicle.dataset.vehicleBit);return true;}
      return false;
    };
    plot.addEventListener('click',e=>act(e.target));
    plot.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&act(e.target))e.preventDefault();});
    // hovering a column highlights it from the bar down to the matrix
    let hot=null;
    const heat=col=>{if(col===hot)return;plot.querySelectorAll('.ix-col.hot').forEach(n=>n.classList.remove('hot'));hot=col;
      if(col!==null)plot.querySelector(`.ix-col[data-col="${col}"]`)?.classList.add('hot');};
    plot.addEventListener('pointerover',e=>{const el=e.target.closest('[data-col]');heat(el?el.dataset.col:null);});
    plot.addEventListener('pointerleave',()=>heat(null));
  }
  return {init,render:draw};
}
