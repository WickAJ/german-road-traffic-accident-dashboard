/** Vehicle intersections · danger map (proposal "danger-map"): overview first, details on demand.
 *    Left:  scatter plot, one dot per exact vehicle combination; x = number of accidents (log), y = share of fatal
 *           (or killed / seriously injured) accidents. The most striking combinations are labelled automatically.
 *    Right: fingerprint of the clicked combination: how often each circumstance occurs compared with all accidents
 *           (×1 = same share), optionally overlaid with a second combination.
 *  Panels 2 and 3 of the page, below the UpSet; it shows the same combinations (Top 15 / All).
 *  Both charts are drawn with D3 (keyed joins, no animations); the text above the fingerprint stays HTML. */

export function createDangerMap(ctx) {
  const {state, current, DATA, FILTER, COLORS, ATTRIBUTES, createFilter, revision, byId, escape, number, commit, chooseCombination, combinationName, combinations, plotLeft, setChartStatus}=ctx;
  const d3=window.d3;
  const range=(a,b)=>Array.from({length:b-a},(_,i)=>a+i);
  const VEHICLES=ATTRIBUTES.vehicles.values.map((bit,k)=>({bit,label:ATTRIBUTES.vehicles.labels[k]}));
  const MEASURES={fatal:{axis:'Fatal (%)',size:'fatal accidents'},ksi:{axis:'Killed or seriously injured (%)',size:'accidents with killed or seriously injured'}};
  /* Fingerprint rows. Each group ignores the shared filter on its own circumstance,
     otherwise e.g. a "darkness" filter would make every combination 100% dark. */
  const GROUPS=[
    {title:'Severity',rows:['Killed','Seriously injured']},
    {title:'Light',rows:['Twilight','Darkness']},
    {title:'Road surface',rows:['Wet or damp','Winter-slippery']},
    {title:'When',rows:['Night (22–6 h)','Weekend']}
  ];
  const ROWS=GROUPS.flatMap((g,gi)=>g.rows.map((label,k)=>({g:gi,label,k}))),NR=ROWS.length,G=GROUPS.length;
  const OFFSET=GROUPS.map((g,gi)=>GROUPS.slice(0,gi).reduce((s,x)=>s+x.rows.length,0));
  const MIN_N=30,MIN_PROFILE=100,MIN_EVENTS=10;
  /* Fingerprint colours by role, as in the severity / light / surface charts (shared/colors.js): more often = critical red,
     less often = normal blue, no clear difference = Tol grey. Orange stays reserved for the selection. */
  const UP=COLORS.ROLE.critical,DOWN=COLORS.ROLE.normal,SAME=COLORS.OTHER;
  let measure='fatal',selected=null,compare=null,cache=null,cacheKey=-1,lastSet='',focus=[],members=[];

  const ALL=range(0,64),bits=m=>VEHICLES.reduce((n,v)=>n+(m&v.bit?1:0),0);
  const pct=v=>v>0&&v<.0005?'<0.1%':(v*100).toFixed(v<.0995?1:0)+'%';
  const times=r=>r>=9.95?'×'+r.toFixed(0):r>=.995?'×'+r.toFixed(1):r>0?'×'+r.toFixed(2):'×0';
  const nameOf=m=>bits(m)===1?`${combinationName(m)} only`:combinationName(m);
  /** 95% Wilson interval of a share. */
  function interval(k,n){const z=1.96,p=k/n,d=1+z*z/n,c=(p+z*z/2/n)/d,h=z*Math.sqrt(p*(1-p)/n+z*z/4/n/n)/d;return [Math.max(0,c-h),Math.min(1,c+h)];}
  /** Two-proportion z test (k1 of n1 against k2 of n2): +1 clearly higher, -1 clearly lower, 0 unclear. */
  function differs(k1,n1,k2,n2){if(n1<MIN_PROFILE||n2<MIN_PROFILE)return 0;const p=(k1+k2)/(n1+n2),se=Math.sqrt(p*(1-p)*(1/n1+1/n2));if(!se)return 0;const z=(k1/n1-k2/n2)/se;return z>1.96?1:z<-1.96?-1:0;}

  /** One pass: per combination accidents / severe / fatal, and per fingerprint group its own total and row counts.
   *  Vehicle filters are ignored (the dots are combinations), the severity filter too (the height is severity). */
  function aggregate(){
    const key=revision();if(cache&&cacheKey===key)return cache;
    const stage=new Float64Array(64*3),tot=new Float64Array(64*G),cnt=new Float64Array(64*NR);
    const {vehicles,severity,light,surface,hour,weekday}=DATA,filter=createFilter();
    const base=~(FILTER.VEHICLES|FILTER.COMBINATIONS),own=FILTER.SEVERITY|FILTER.LIGHT|FILTER.SURFACE|FILTER.HOUR|FILTER.WEEKDAY;
    for(let i=filter.start;i<filter.end;i++){
      if(!filter.matches(i,base&~own))continue;
      const m=vehicles[i],t=m*G,c=m*NR,s=severity[i];
      if(filter.matches(i,base&~FILTER.SEVERITY)){
        stage[m*3]++;if(s<3)stage[m*3+1]++;if(s===1)stage[m*3+2]++;
        tot[t]++;if(s<3)cnt[c+s-1]++;
      }
      if(filter.matches(i,base&~FILTER.LIGHT)){tot[t+1]++;if(light[i])cnt[c+OFFSET[1]+light[i]-1]++;}
      if(filter.matches(i,base&~FILTER.SURFACE)){tot[t+2]++;if(surface[i])cnt[c+OFFSET[2]+surface[i]-1]++;}
      if(filter.matches(i,base&~(FILTER.HOUR|FILTER.WEEKDAY))){tot[t+3]++;const h=hour[i];if(h>=22||h<6)cnt[c+OFFSET[3]]++;if(weekday[i]>4)cnt[c+OFFSET[3]+1]++;}
    }
    cache={stage,tot,cnt};cacheKey=key;return cache;
  }
  function stats(masks){
    const a=aggregate();let n=0,ksi=0,fatal=0;for(const m of masks){n+=a.stage[m*3];ksi+=a.stage[m*3+1];fatal+=a.stage[m*3+2];}
    const e=measure==='fatal'?fatal:ksi;return {n,ksi,fatal,e,p:n?e/n:0};
  }
  /** Fingerprint of one or more combinations (added up): per row its share, the share among all accidents
   *  and a 95% test against the rest. */
  function profile(masks){
    const a=aggregate();
    return ROWS.map((r,j)=>{let N=0,K=0,n=0,k=0;for(let q=0;q<64;q++){N+=a.tot[q*G+r.g];K+=a.cnt[q*NR+j];}
      for(const m of masks){n+=a.tot[m*G+r.g];k+=a.cnt[m*NR+j];}
      const p=n?k/n:0,P=N?K/N:0;
      return {...r,n,k,p,P,ratio:P?p/P:0,sig:differs(k,n,K-k,N-n)};});
  }
  /** Combinations selected by the shared filter (exact combinations or "Vehicle · All"), with accidents, most first.
   *  Same rule as the dashboard filter; not limited to the dots shown (Top 15). */
  function filterSet(){
    const f=state.filters.vehicles,c=state.combinations;if(!f.length&&!c.length)return [];
    return ALL.map(m=>({m,n:stats([m]).n})).filter(d=>d.n>0&&(c.includes(d.m)||f.some(b=>d.m&b))).sort((a,b)=>b.n-a.n||a.m-b.m).map(d=>d.m);
  }
  /** The combinations shown in the UpSet; those with fewer than MIN_N accidents are left out (share not reliable). */
  function points(){
    const masks=combinations().shown.map(([m])=>m);
    const list=masks.map(m=>({m,...stats([m])})).filter(d=>d.n>=MIN_N);
    return list;
  }
  /** Show a warning button (round "!" next to "?", as on the Ranking page) with this text, or hide it (text false). */
  function setWarning(id,html){
    const w=byId(id);if(!w)return;
    w.hidden=!html;if(!html)w.open=false;else byId(`${id}-text`).innerHTML=html;
  }
  /** Danger map warning: only when the 15 most frequent combinations are affected (rare combinations in
   *  "All combinations" always have few cases; the "?" explains them). Hidden without filters. */
  function warnMap(){
    const top=ALL.map(m=>({m,...stats([m])})).filter(d=>d.n>0).sort((a,b)=>b.n-a.n).slice(0,15);
    const hidden=top.filter(d=>d.n<MIN_N).length,hollow=top.filter(d=>d.n>=MIN_N&&d.e<MIN_EVENTS).length,what=measure==='fatal'?'fatal accidents':'accidents with people killed or seriously injured';
    const parts=[hidden?`${hidden} of the 15 most frequent combinations ${hidden>1?'have':'has'} fewer than ${MIN_N} accidents and ${hidden>1?'are':'is'} not shown.`:'',
      hollow?`${hollow} dot${hollow>1?'s are':' is'} based on fewer than ${MIN_EVENTS} ${what} (hollow): ${hollow>1?'their':'its'} height is uncertain.`:''].filter(Boolean);
    setWarning('dm-warning',parts.length&&`<b>Few cases: some dots are not reliable.</b><br>${parts.join(' ')}<br>Select a longer period or fewer filters to get more stable results${hollow&&measure==='fatal'?', or switch to <i>Killed or seriously injured</i> (more cases)':''}.`);
  }
  /** Combinations that stand out: the most severe reliable ones, and the mildest very frequent one. */
  function standouts(list,avg){
    const reliable=list.filter(d=>d.e>=30&&d.n>=300);
    const high=[...reliable].sort((a,b)=>b.p-a.p).slice(0,3);
    const low=reliable.filter(d=>d.n>=1e5).sort((a,b)=>a.p-b.p)[0];
    return [...high,...(low&&low.p<avg*.8?[low]:[])];
  }

  function draw(){
    if(state.page!=='relationships'||!current.scope)return;
    document.querySelectorAll('[data-dm-measure]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dmMeasure===measure)));
    const all=stats(ALL),list=points();
    const ignored=[state.filters.vehicles.length||state.combinations.length?'vehicle':'',state.filters.severity.length?'severity':''].filter(Boolean);
    //byId('dm-note').textContent=ignored.length?`Danger map ignores the ${ignored.join(' and ')} filter`:'';
    warnMap();
    // One selection for both charts: the shared vehicle filter. Clicking a dot or an UpSet column toggles its
    // combination, so several can be selected; they are added up in the fingerprint. One of them can be shown
    // alone through the fingerprint's menu; that choice is cleared when the selection changes.
    members=filterSet();
    const key=members.join(',');if(key!==lastSet){lastSet=key;selected=null;}
    if(selected!==null&&!stats([selected]).n)selected=null;
    focus=selected!==null?[selected]:members;
    if(!list.some(d=>d.m===compare)||(focus.length===1&&compare===focus[0]))compare=null;
    // vehicle chips: "Select" + one button per vehicle type; a chip selects every combination with that vehicle
    // (shared filter "Vehicle · All", same as clicking the vehicle name in the UpSet), so the fingerprint shows them added up
    const chips=d3.select(byId('dm-vehicles'));
    chips.selectAll('span').data(['Select']).join('span').text(t=>t);
    chips.selectAll('button').data(VEHICLES,v=>v.bit).join('button')
      .attr('type','button').attr('class','dm-chip').attr('data-dm-vehicle',v=>v.bit)
      .attr('aria-pressed',v=>String(state.filters.vehicles.includes(v.bit))).attr('data-tooltip',v=>`Select every combination with ${v.label}`).text(v=>v.label);
    drawMap(list,all);drawProfile(list,all);
    // status lines below both charts: counts left, what the user can do right
    const shownSel=list.filter(d=>members.includes(d.m)).length;
    setChartStatus('dm-map-status','Click a dot to select its combination · Select a vehicle to select all its combinations',
      `${list.length} combination${list.length===1?'':'s'}${shownSel?` · ${shownSel} selected`:''}`);
    const n=focus.length?stats(focus).n:0;
    setChartStatus('dm-profile-status',focus.length?'Hover a row for the exact shares · Compare with adds a second combination':'Select dots or columns to see their profile',
      focus.length?`${number(n)} accident${n===1?'':'s'}`:'');
  }

  /** SVG for one chart (kind = map | fingerprint). A different kind or a missing SVG starts empty with the given layers. */
  function frame(host,kind,layers){
    let svg=d3.select(host).select(`svg[data-chart="${kind}"]`);
    if(svg.empty()){
      host.replaceChildren();
      svg=d3.select(host).append('svg').attr('data-chart',kind);
      for(const layer of layers)svg.append('g').attr('class',layer);
    }
    return svg;
  }

  function drawMap(list,all){
    const host=byId('dm-map'),width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;
    if(!list.length){
      host.replaceChildren();
      d3.select(host).append('svg').attr('width',width).attr('height',height)
        .append('text').attr('class','dm-small').attr('x',12).attr('y',30).text('No accidents match the current filters.');
      return;
    }
    const left=plotLeft(),right=14,top=24,R=Math.max(11,Math.min(18,(height-90)/18)),bottom=height-40-2*R; // the size legend sits below the axis
    const lo=10**Math.floor(Math.log10(d3.min(list,d=>d.n))),hi=10**Math.ceil(Math.log10(d3.max(list,d=>d.n)));
    const ymax=Math.max(all.p*2,...list.filter(d=>d.e>=MIN_EVENTS).map(d=>d.p))*1.08;
    const x=d3.scaleLog([lo,hi],[left,width-right]);                  // accidents (log)
    const y=d3.scaleLinear([0,ymax],[bottom,top]).clamp(true);         // share fatal / KSI; higher values sit at the top edge
    /* Dot area = number of fatal (or KSI) accidents: height = how severe, area = how many. */
    const emax=Math.max(1,d3.max(list,d=>d.e)),area=d3.scaleSqrt([0,emax],[0,R]),rad=e=>Math.max(2.5,area(e));
    const step=[.005,.01,.02,.025,.05,.1,.2].find(s=>ymax/s<=6)||.2;
    const yTicks=d3.range(0,ymax+1e-9,step),xTicks=[];for(let v=lo;v<=hi;v*=10)xTicks.push(v);

    const svg=frame(host,'map',['dm-y','dm-x','dm-axes','dm-average','dm-dots','dm-labels','dm-size-key'])
      .attr('width',width).attr('height',height).attr('role','group').attr('aria-label','Danger map of vehicle combinations');
    const gridTick=enter=>{const g=enter.append('g');g.append('line');g.append('text').attr('class','dm-tick');return g;};

    // grid and axes
    const yt=svg.select('.dm-y').selectAll('g').data(yTicks).join(gridTick);
    yt.select('line').attr('class',v=>`dm-grid${v?'':' base'}`).attr('x1',left).attr('x2',width-right).attr('y1',y).attr('y2',y);
    yt.select('text').attr('x',left-6).attr('y',v=>y(v)+3).attr('text-anchor','end').text(v=>`${+(v*100).toFixed(1)}%`);
    const xt=svg.select('.dm-x').selectAll('g').data(xTicks).join(gridTick);
    xt.select('line').attr('class','dm-grid').attr('x1',x).attr('x2',x).attr('y1',top).attr('y2',bottom);
    xt.select('text').attr('x',x).attr('y',bottom+14).attr('text-anchor','middle').text(v=>v>=1e6?v/1e6+'M':v>=1e3?v/1e3+'k':v);
    svg.select('.dm-axes').selectAll('text').data([
      {cls:'dm-axis',x:width-right,y:bottom+30,anchor:'end',text:'Accidents (log scale) →'},
      {cls:'dm-axis',x:left,y:top-10,anchor:null,text:`↑ ${MEASURES[measure].axis}`},
      {cls:'dm-quadrant',x:left+8,y:top+14,anchor:null,text:'RARE BUT SEVERE'}]).join('text')
      .attr('class',t=>t.cls).attr('x',t=>t.x).attr('y',t=>t.y).attr('text-anchor',t=>t.anchor).text(t=>t.text);

    // average of all accidents
    const avg=svg.select('.dm-average');
    avg.selectAll('line').data([all.p]).join('line').attr('class','dm-avg').attr('data-key','avg')
      .attr('x1',left).attr('x2',width-right).attr('y1',y).attr('y2',y);
    avg.selectAll('text').data([all.p]).join('text').attr('class','dm-avg-label')
      .attr('x',left+6).attr('y',p=>y(p)+13).text(p=>`Ø ${pct(p)}`);

    // dots: big dots first, small ones stay visible on top; selected and compared last
    // drawing order depends only on the size (big dots first, small ones stay visible on top), not on the selection:
    // moving a node in the DOM would cancel the fade of the other dots (CSS transition, as in the Ranking scatter plot)
    const dots=[...list].sort((a,b)=>b.e-a.e||a.m-b.m).map(d=>{
      const few=d.e<MIN_EVENTS,sel=members.includes(d.m),cmp=d.m===compare,muted=members.length>0&&!sel&&!cmp,ci=interval(d.e,d.n);
      const tip=`${nameOf(d.m)}\n${number(d.n)} accidents · ${number(d.fatal)} fatal (${pct(d.fatal/d.n)}) · ${pct(d.ksi/d.n)} killed or seriously injured\n${number(d.e)} ${MEASURES[measure].size} (dot area)\n95% interval of the height: ${pct(ci[0])} – ${pct(ci[1])}${few?`\nFewer than ${MIN_EVENTS} cases: position uncertain`:''}\n${d.m===selected?'Shown alone in the fingerprint · click to remove it from the selection':sel?'Click to remove it from the selection':'Click to select it (click more dots or columns to add them)'}`;
      return {...d,few,sel,cmp,muted,tip,r:rad(d.e),px:x(d.n),py:y(d.p)};
    });
    const marks=svg.select('.dm-dots').selectAll('g.dm-dot').data(dots,d=>d.m)
      .join(enter=>{const g=enter.append('g').attr('role','button').attr('tabindex',0);g.append('circle').attr('fill','transparent');g.append('circle').attr('class','dm-mark');return g;})
      .attr('class',function(d){return `dm-dot${d.sel?' selected':''}${d.m===selected?' alone':''}${d.cmp?' compared':''}${this.classList.contains('muted')?' muted':''}${d.few?' few':''}`;})
      .attr('data-dm-combo',d=>d.m).attr('aria-pressed',d=>String(d.sel)).attr('data-tooltip',d=>d.tip).attr('aria-label',d=>d.tip);
    marks.order();
    // "muted" (the fade of the unselected dots) is switched two frames later, once the whole dashboard has been redrawn
    // and painted: started during the (long) redraw, the 0.15 s transition would already be over at the first paint
    requestAnimationFrame(()=>requestAnimationFrame(()=>marks.classed('muted',d=>d.muted)));
    marks.select('circle:not(.dm-mark)').attr('cx',d=>d.px).attr('cy',d=>d.py).attr('r',d=>Math.max(11,d.r));
    marks.select('.dm-mark').attr('cx',d=>d.px).attr('cy',d=>d.py).attr('r',d=>d.r);
    marks.selectAll('text').data(d=>d.p>ymax?[d]:[]).join('text').attr('class','dm-small')
      .attr('x',d=>d.px).attr('y',top-1).attr('text-anchor','middle').text('▲');

    // labels: standouts plus selected / compared, beside their dot, pushed apart vertically
    const mine=members.length<=5?members:selected!==null?[selected]:[],isSel=m=>mine.includes(m);
    const named=new Map(standouts(list,all.p).map(d=>[d.m,d]));[...mine,compare].forEach(m=>{const d=list.find(v=>v.m===m);if(d)named.set(m,d);});
    const labels=[...named.values()].map(d=>{const px=x(d.n),py=y(d.p),side=px>width*.6?-1:1;return {d,px,py,side,ly:py,r:rad(d.e)};});
    for(const side of [-1,1]){const own=labels.filter(l=>l.side===side).sort((a,b)=>a.ly-b.ly);own.forEach((l,i)=>{if(i&&l.ly-own[i-1].ly<14)l.ly=own[i-1].ly+14;});}
    const tags=svg.select('.dm-labels').selectAll('g').data(labels,l=>l.d.m)
      .join(enter=>{const g=enter.append('g');g.append('path').attr('class','dm-leader');g.append('text');return g;});
    tags.select('path').attr('d',l=>`M${l.px+l.side*(l.r+1)},${l.py}L${l.px+l.side*(l.r+6)},${l.ly}`);
    tags.select('text').attr('class',l=>`dm-label${isSel(l.d.m)?' selected':''}${l.d.m===selected?' alone':l.d.m===compare?' compared':''}`)
      .attr('x',l=>l.px+l.side*(l.r+8)).attr('y',l=>l.ly+4).attr('text-anchor',l=>l.side>0?'start':'end')
      .text(l=>`${nameOf(l.d.m)} · ${pct(l.d.p)}`);

    // size legend below the x axis, on the left: two circles side by side, bottom-aligned, to interpolate between.
    // Big = the largest value rounded down to one digit (about the biggest dot); small = a quarter of it (half the radius),
    // which falls among the medium dots (e.g. fatal: 4,000 and 1,000; KSI: 70,000 and 20,000 for all years).
    const oneDigit=(v,round)=>{const p=10**Math.floor(Math.log10(v));return round(v/p)*p;};
    const big=oneDigit(emax,Math.floor),small=oneDigit(big/4,Math.round);
    let kx=0;const keys=[small,big].filter((v,i,a)=>a.indexOf(v)===i&&rad(v)>=3).map(v=>{const r=rad(v),k={v,r,cx:kx+r,tx:kx+2*r+4};kx+=2*r+4+String(number(v)).length*6+12;return k;});
    const key=svg.select('.dm-size-key').attr('transform',`translate(${left},${height-4})`);
    key.selectAll(':scope > text').data([MEASURES[measure].size]).join('text').attr('class','dm-small').attr('y',-3).text(s=>`Area = ${s}`);
    const circles=key.selectAll(':scope > g').data([keys]).join('g');
    circles.selectAll('circle').data(k=>k).join('circle').attr('class','dm-key-circle').attr('cx',k=>k.cx).attr('cy',k=>-k.r).attr('r',k=>k.r);
    circles.selectAll('text').data(k=>k).join('text').attr('class','dm-small').attr('x',k=>k.tx).attr('y',-3).text(k=>number(k.v));
    // place the legend circles right after the measured label
    circles.attr('transform',`translate(${key.select('text').node().getComputedTextLength()+12},0)`);
  }

  function drawProfile(list,all){
    const host=byId('dm-profile'),head=byId('dm-title');
    // the focus: one combination, or several added up (name = "Combination" with a menu of its members)
    const d=focus.length?{masks:focus,...stats(focus),name:focus.length===1?nameOf(focus[0]):`${focus.length} combinations`}:null;
    // nothing selected: the same text block with placeholders (so the chart below does not move);
    // the chart keeps its axis, group titles and row names, but has no bars
    setWarning('dm-profile-warning',!!d&&d.n<MIN_PROFILE&&`<b>Few cases: this fingerprint is not reliable.</b><br>The selection has only ${number(d.n)} accident${d.n===1?'':'s'} (at least ${MIN_PROFILE} are needed), so the bars stay grey and no difference is marked as clear.<br>Select a longer period, fewer filters or more combinations.`);
    if(d)drawProfileHead(list,all,d);
    else head.innerHTML=`<div class="dm-name"><h3 class="dm-empty">No combination selected</h3></div>
      <p class="dm-stats dm-empty">Click one or more dots in the danger map (or columns in the UpSet) to see their number of accidents and how severe they are.</p>
      <p class="dm-text dm-empty">The bars below then show which circumstances are more or less common than in all accidents.</p>
      <div class="dm-compare"><label for="dm-compare">Compare with</label><select id="dm-compare" disabled><option value="">—</option></select></div>`;
    const c=d?list.find(v=>v.m===compare):null,rows=d?profile(d.masks):ROWS.map(r=>({...r,empty:true})),rowsC=c?profile([c.m]):null,few=!!d&&d.n<MIN_PROFILE;
    const width=host.clientWidth-2;if(width<=0)return;
    const labelW=width<380?128:162,valueW=92,cx=labelW+(width-labelW-valueW)/2,half=(width-labelW-valueW)/2-4;
    // row height: fill the free height of the panel (below the text and the colour key), between 17 and 30 px
    const side=host.parentElement,keyH=host.querySelector('.dm-key')?.offsetHeight??16;
    const free=side.clientHeight-byId('dm-title').offsetHeight-keyH-8,fixed=22+G*17;
    const rowH=Math.max(17,Math.min(30,Math.floor((free-fixed)/NR)));
    // ratio scale: log2 from 1/16 to ×16, ×1 in the middle; larger ratios stay at the edge
    const ratioScale=d3.scaleLog().base(2).domain([1/16,16]).range([-half,half]).clamp(true),pos=r=>r>0?ratioScale(r):-half;

    // layout: group title, then its rows
    let yy=22;const titles=[],lines=[];
    GROUPS.forEach((g,gi)=>{
      titles.push({gi,title:g.title.toUpperCase(),y:yy+10});yy+=13;
      rows.forEach((r,j)=>{
        if(r.g!==gi)return;
        if(r.empty){lines.push({j,r,y:yy,none:true,w:0,rc:null,cmp:null,fill:SAME,tip:null,value:'',strong:false});yy+=rowH;return;}
        const none=!r.P||!r.n,w=none?0:pos(r.ratio),rc=rowsC?.[j],cmp=rc&&rc.P&&rc.n?pos(rc.ratio):null;
        const fill=few||r.n<MIN_PROFILE?SAME:r.sig>0?UP:r.sig<0?DOWN:SAME;
        const tip=`${r.label}\n${d.name}: ${pct(r.p)} (${number(r.k)} of ${number(r.n)})\nAll accidents: ${pct(r.P)} → ${times(r.ratio)}\n${r.sig?`Clearly ${r.sig>0?'more':'less'} often (95% test)`:'No clear difference'}${rc?`\n${nameOf(c.m)}: ${pct(rc.p)} (${times(rc.ratio)})`:''}`;
        lines.push({j,r,y:yy,none,w,rc,cmp,fill,tip,value:none?'–':`${times(r.ratio)} · ${pct(r.p)}`,strong:!!(r.sig&&!few)});
        yy+=rowH;
      });
      yy+=4;
    });
    drawProfileChart(host,{width,cx,pos,rowH,k:rowH/17,yy,titles,lines,c,label:d?`Fingerprint of ${d.name}`:'Fingerprint: no combination selected'});
  }

  /** Text above the fingerprint: name, statistics, the clearest deviations in words, compare menu. */
  function drawProfileHead(list,all,d){
    const head=byId('dm-title'),rows=profile(d.masks),few=d.n<MIN_PROFILE;
    // several filtered combinations: "Combination" + menu (all added up, or one of them); the button removes the filter
    const several=members.length>1;
    const fatal=d.fatal/d.n,ratio=all.p?d.p/all.p:0;
    // the two clearest deviations in words (severity is already in the statistics line)
    const clear=rows.filter(r=>r.sig&&r.g>0&&(r.p>=.05||r.P>=.05)),more=clear.filter(r=>r.ratio>1).sort((a,b)=>b.ratio-a.ratio),less=clear.filter(r=>r.ratio<1).sort((a,b)=>a.ratio-b.ratio);
    const strong=[...more,...less].slice(0,2);
    const it=d.masks.length>1?'them':'it';
    const sentence=few?'Fewer than 100 accidents: this fingerprint is not reliable.':strong.length?`What makes ${it} different: ${strong.map(r=>`<b>${escape(r.label.toLowerCase())}</b> ${pct(r.p)} instead of ${pct(r.P)} (${times(r.ratio)})`).join(', ')}.`:`${d.masks.length>1?'Their':'Its'} circumstances are close to those of all accidents.`;
    const options=[...list].filter(v=>d.masks.length>1||v.m!==d.masks[0]).sort((a,b)=>b.n-a.n).map(v=>`<option value="${v.m}"${v.m===compare?' selected':''}>${escape(nameOf(v.m))}</option>`).join('');
    const stat=m=>stats([m]).n;
    // several selected: the menu shows them all added up, or one of them alone; it opens on click and closes on any click outside
    const item=(m,label,n)=>`<li><button type="button" data-dm-alone="${m??''}" aria-pressed="${selected===m}"><span>${escape(label)}</span><span>${number(n)}</span></button></li>`;
    const title=several?`<h3 class="dm-combined">Combination<details class="dm-members"><summary>${selected===null?`${members.length} added up (${number(d.n)})`:`${escape(nameOf(selected))} · 1 of ${members.length}`}</summary><ul>${item(null,`All ${members.length} added up`,stats(members).n)}${members.map(m=>item(m,nameOf(m),stat(m))).join('')}</ul></details></h3>`:`<h3>${escape(d.name)}</h3>`;
    head.innerHTML=`<div class="dm-name">${title}</div>
      <p class="dm-stats"><b>${number(d.n)}</b> accidents · <b>${number(d.fatal)}</b> fatal (<b>${pct(fatal)}</b>${fatal>=.02?`, 1 in ${Math.round(1/fatal)}`:''}) · <b>${pct(d.ksi/d.n)}</b> killed or seriously injured · <b>${times(ratio)}</b> the average</p>
      <p class="dm-text">${sentence}</p>
      <div class="dm-compare"><label for="dm-compare">Compare with</label><select id="dm-compare"><option value="">—</option>${options}</select></div>`;
  }

  /** Fingerprint chart (D3): ratio axis, group titles, one row per circumstance (bars only with a selection). */
  function drawProfileChart(host,{width,cx,pos,rowH,k,yy,titles,lines,c,label}){
    const svg=frame(host,'fingerprint',['dm-ticks','dm-axis-one','dm-titles','dm-rows']);
    // legend above the chart: colour key, plus the compared combination
    let legend=d3.select(host).select('.dm-key');
    if(legend.empty())legend=d3.select(host).insert('p','svg').attr('class','dm-key');
    legend.text('');
    for(const [cls,color,text] of [[null,UP,'more often than in all accidents'],[null,DOWN,'less often'],[null,SAME,'no clear difference'],...(c?[['dm-kc',null,nameOf(c.m)]]:[])]){
      legend.append('i').attr('class',cls).attr('style',color?`background:${color}`:null);legend.node().append(text);
    }
    svg.attr('width',width).attr('height',yy).attr('role','img').attr('aria-label',label);

    svg.select('.dm-ticks').selectAll('text').data([[1/16,'1/16'],[1/4,'¼'],[1/2,'½'],[1,'×1'],[2,'×2'],[4,'×4'],[16,'×16']]).join('text')
      .attr('class',([r])=>`dm-tick${r===1?' one':''}`).attr('x',([r])=>cx+pos(r)).attr('y',12).attr('text-anchor','middle').text(([,t])=>t);
    svg.select('.dm-axis-one').selectAll('line').data([yy]).join('line').attr('class','dm-one')
      .attr('x1',cx).attr('x2',cx).attr('y1',17).attr('y2',h=>h-4);
    svg.select('.dm-titles').selectAll('text').data(titles,t=>t.gi).join('text').attr('class','dm-group')
      .attr('x',0).attr('y',t=>t.y).text(t=>t.title);

    // one row per circumstance: name, bar (this combination), thin dark bar (compared combination), value
    const rowsSel=svg.select('.dm-rows').selectAll('g').data(lines,l=>l.j)
      .join(enter=>{const g=enter.append('g');g.append('rect').attr('fill','transparent');g.append('text').attr('class','dm-row');g.append('text');return g;})
      .attr('data-tooltip',l=>l.tip);
    rowsSel.select('rect').attr('x',0).attr('y',l=>l.y).attr('width',width).attr('height',rowH);
    const mid=rowH/2+4,font=`${Math.min(13,11+(rowH-17)/6).toFixed(1)}px`; // text baseline and size grow with the rows
    rowsSel.select('text').attr('x',0).attr('y',l=>l.y+mid).style('font-size',font).text(l=>l.r.label);
    rowsSel.selectAll('rect.dm-fbar').data(l=>l.none?[]:[l]).join(enter=>enter.insert('rect',':scope > rect.dm-cbar, :scope > text:last-of-type').attr('class','dm-fbar').attr('rx',2))
      .attr('data-row',l=>l.j).attr('x',l=>Math.min(cx,cx+l.w)).attr('y',l=>l.y+(l.rc?1:3)*k)
      .attr('width',l=>Math.max(1.5,Math.abs(l.w))).attr('height',l=>(l.rc?8:11)*k).attr('fill',l=>l.fill);
    rowsSel.selectAll('rect.dm-cbar').data(l=>l.cmp===null?[]:[l]).join(enter=>enter.insert('rect',':scope > text:last-of-type').attr('class','dm-cbar').attr('rx',1))
      .attr('x',l=>Math.min(cx,cx+l.cmp)).attr('y',l=>l.y+10*k).attr('width',l=>Math.max(1.5,Math.abs(l.cmp))).attr('height',5*k);
    rowsSel.select('text:last-of-type').attr('class',l=>`dm-row${l.strong?' strong':''}`)
      .attr('x',width).attr('y',l=>l.y+mid).style('font-size',font).attr('text-anchor','end').text(l=>l.value);
  }

  /** Click a dot: toggle its combination in the shared selection, exactly like clicking its column in the UpSet. */
  function choose(m){
    if(compare===m)compare=null;
    if(state.filters.vehicles.length&&members.includes(m)&&!state.combinations.includes(m)){
      // selected through "Vehicle · All": keep the others as an explicit list without this one
      state.combinations=members.filter(v=>v!==m);state.filters.vehicles=[];commit();
    }else chooseCombination(m);
  }
  /** Fingerprint menu: show one of the selected combinations alone (null = all added up). */
  function alone(m){selected=m;draw();ctx.onSelect?.();}
  function init(){
    // Controls, dots and the fingerprint sit in two panels: listen on the whole page.
    const page=byId('relationships-page');
    // when the row changes size, redraw the map and the fingerprint (its rows fill the panel height)
    let size='';new ResizeObserver(([e])=>{const s=`${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;if(s!==size){const first=!size;size=s;if(!first)draw();}}).observe(byId('dm-map'));
    page.addEventListener('click',e=>{
      page.querySelectorAll('.dm-members[open]').forEach(m=>{if(!m.contains(e.target))m.open=false;});
      const ms=e.target.closest('[data-dm-measure]');if(ms){measure=ms.dataset.dmMeasure;draw();ctx.onMeasure?.();return;}
      const v=e.target.closest('[data-dm-vehicle]');if(v){ctx.toggleCategory('vehicles',+v.dataset.dmVehicle);return;}
      const a=e.target.closest('[data-dm-alone]');if(a){alone(a.dataset.dmAlone===''?null:+a.dataset.dmAlone);return;}
      const d=e.target.closest('[data-dm-combo]');if(d)choose(+d.dataset.dmCombo);
    });
    page.addEventListener('change',e=>{
      if(e.target.id==='dm-compare'){compare=e.target.value===''?null:+e.target.value;draw();}
    });
    page.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('[data-dm-combo]')){e.preventDefault();choose(+e.target.dataset.dmCombo);}});
  }
  return {init,render:draw,alone:()=>selected,severity:m=>stats([m]),measure:()=>measure,MIN_N};
}
