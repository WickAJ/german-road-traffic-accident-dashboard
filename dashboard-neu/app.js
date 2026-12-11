import {validAdvanced,isolateLegacy,advancedAllowsDay} from './shared/advanced-filter.js';
import {monthsOfYear,migrateYears,toggleMonths,monthChips,FULL_MONTHS} from './shared/month-selection.js';
import {createFilterEditor,emptyCommon,validCommon,commonSelection} from './shared/filter-editor.js';
import {SELECTION_KEYS,hasSelection,emptySelection,visibleSelections,selectionAllowsDay,togglePlotPatch,toggleMonthCells,MAX_FILTER_GROUPS,validSelection,snapshot,effectiveSelections,selectionScope,createFilterGroupUI} from './shared/filter-groups.js';

import {createSharedFilters} from './shared/filters.js';
import {createComparisonChart} from './shared/comparison.js';
import {loadPage, protectPage} from './shared/pages.js';
import {createChartTools} from './shared/charts.js';
import {toggleExactVehicleSelection} from './shared/vehicles.js';
import {loadAccidents, createFilter, FILTER} from './shared/data.js';
import * as COLORS from './shared/colors.js';
import {createLogo} from './shared/easteregg.js';

/* Browser-local dashboard: one value per accident and column (data/accidents.bin), no external services. */
function createDashboard(factories={},DATA) {
  // SOURCE keeps the shape the pages already use; the accidents themselves live in DATA (shared/data.js).
  const SOURCE={states:DATA.landNames,total:DATA.count,dates:DATA.dates,monthByDay:DATA.monthByDay},DATES=SOURCE.dates,LAST=DATES.length-1;
  const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const WEEKDAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const DAY_WEEKDAY=DATES.map(date=>(new Date(date+'T00:00:00Z').getUTCDay()+6)%7);
  const CYCLES={weekday:WEEKDAYS,month:MONTHS,hour:Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00')};
  // All colours are defined in shared/colors.js. PALETTE[0] = dashboard blue, PALETTE[1] = selection (orange).
  const PALETTE=[COLORS.BLUE,COLORS.SELECTION];
  // Colours of the comparison lines; the number of colours is the maximum number of lines.
  const LINE_COLORS=COLORS.GROUPS;
  const MAX_LINES=LINE_COLORS.length;
  const PAGES=['overview','time','ranking','relationships'];
  const ATTRIBUTES={
    vehicles:{name:'Vehicles involved',index:4,values:[1,2,4,8,16,32],labels:['Passenger car','Bicycle','Pedestrian','Motorcycle','Goods vehicle','Other'],colors:[...COLORS.GROUPS,COLORS.OTHER]},
    light:{name:'Light conditions',index:2,values:[0,1,2],labels:['Daylight','Twilight','Darkness'],colors:COLORS.LIGHT},
    severity:{name:'Accident severity',index:1,values:[1,2,3],labels:['Persons killed','Seriously injured','Slightly injured'],colors:COLORS.SEVERITY},
    surface:{name:'Road surface',index:3,values:[0,1,2],labels:['Dry','Wet / damp / slippery','Slippery (winter)'],colors:COLORS.SURFACE}
  };
  // Categories of the Overview chart; vehicles have their own chart (Vehicle intersections page).
  const CATEGORIES=['light','severity','surface'];
  const INDEX=new Map(DATES.map((date,i)=>[date,i]));
  const MONTH_STARTS=Array.from({length:73},(_,m)=>(Date.UTC(2020+Math.floor(m/12),m%12,1)-Date.UTC(2020,0,1))/86400000);
  const fmt=new Intl.NumberFormat('en-US');
  const number=n=>fmt.format(Math.round(n)),percent=n=>`${n.toFixed(1)}%`;
  const dateLabel=day=>DATES[day].split('-').reverse().join('.');
  const parseDate=text=>{const m=/^(\d{2})\.(\d{2})\.(202[0-5])$/.exec(text.trim());return m?INDEX.get(`${m[3]}-${m[2]}-${m[1]}`):undefined;};
  const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const byId=id=>document.getElementById(id);
  const fresh=()=>({version:3,page:'overview',attribute:'light',categoryView:'none',axis:'timeline',cycles:{weekday:[],month:[],hour:[]},grain:'auto',resolutionVersion:1,measure:'count',from:0,to:LAST,
    filters:{light:[],severity:[],surface:[],vehicles:[]},special:[],time:null,combinations:[],years:[],regions:[],kreise:[],months:[],mapMode:'choropleth',mapMeasure:'perCapita',mapLevel:'states',timePattern:'monthYear',intersectionAttribute:'severity',intersectionView:'top',
    advancedFilter:null,advancedFilters:false,commonFilters:emptyCommon(),groupOverview:false,filterGroupMode:false,filterGroups:[],editingFilterGroup:null,groups:[],collapsed:innerWidth<=680});
  let state=fresh(),chartRevision=0;
  let headerLogo=null,headerName=null; // header logo (created once in render, see shared/easteregg.js)
  // Page modules retain these references; update their contents, never replace them.
  const current={};
  const chartFrames=new WeakMap();
  function shouldDraw(host,width,height,key){const signature=`${chartRevision}|${width}|${height}|${key}`;if(chartFrames.get(host)===signature)return false;chartFrames.set(host,signature);return true;}
  try{
    const saved=JSON.parse(localStorage.getItem('dashboard-comparison-v3'));
    if(saved?.version===3&&ATTRIBUTES[saved.attribute]&&Number.isInteger(saved.from)&&Number.isInteger(saved.to)&&saved.from>=0&&saved.to<=LAST&&saved.from<=saved.to&&['auto','day','week',1,3,12].includes(saved.grain)){
      state={...state,...saved,filters:Object.fromEntries(Object.keys(ATTRIBUTES).map(key=>[key,Array.isArray(saved.filters?.[key])?saved.filters[key]:[]]))};
      if(!['timeline',...Object.keys(CYCLES)].includes(state.axis))state.axis='timeline';
      state.cycles=Object.fromEntries(Object.entries(CYCLES).map(([key,labels])=>[key,(Array.isArray(saved.cycles?.[key])?saved.cycles[key]:[]).filter(v=>Number.isInteger(v)&&v>=0&&v<labels.length)]));
      state.resolutionVersion=1;
      for(const [key,attr]of Object.entries(ATTRIBUTES))state.filters[key]=(state.filters[key]||[]).filter(v=>attr.values.includes(v));
      if(!['top','all'].includes(state.intersectionView))state.intersectionView='top';
      if(!['severity','surface','light'].includes(state.intersectionAttribute))state.intersectionAttribute='severity';
      if(!['choropleth','scatter'].includes(state.mapMode))state.mapMode='choropleth';
      if(!['perCapita','count'].includes(state.mapMeasure))state.mapMeasure='perCapita';
      if(!['states','districts'].includes(state.mapLevel))state.mapLevel='states';
      state.regions=(Array.isArray(state.regions)?state.regions:[]).filter(v=>SOURCE.states.includes(v));state.kreise=(Array.isArray(state.kreise)?state.kreise:[]).filter(k=>DATA.kreisKeys.includes(k));state.months=(Array.isArray(state.months)?state.months:[]).filter(v=>Number.isInteger(v)&&v>=0&&v<72);
      state.years=Array.isArray(state.years)?[...new Set(state.years.filter(y=>Number.isInteger(y)&&y>=2020&&y<=2025))]:[];
      state.combinations=(Array.isArray(state.combinations)?state.combinations:[]).filter(v=>Number.isInteger(v)&&v>=0&&v<64);
      if(!PAGES.includes(state.page))state.page='time';
      if(!['count','share'].includes(state.measure))state.measure='count';
      state.filterGroupMode=typeof saved.filterGroupMode==='boolean'?saved.filterGroupMode:!!saved.filterGroups?.length;
      state.groups=[]; // comparison lines always start empty
      for(const group of state.groups)for(const [key,attr]of Object.entries(ATTRIBUTES))if(group[key]!==null&&!attr.values.includes(group[key]))group[key]=null;
      for(const group of state.groups){
        if(!SOURCE.states.includes(group.region))group.region=null;
        if(!DATA.kreisKeys.includes(group.kreis))group.kreis=null;
      }
      if(state.time&&(!Number.isInteger(state.time.start)||!Number.isInteger(state.time.end)||state.time.start<0||state.time.end>LAST||state.time.start>state.time.end))state.time=null;
    }
  }catch(_){/* Storage is optional, including when opened directly as a file. */}
  if(!validCommon(state.commonFilters,DATA))state.commonFilters=emptyCommon();
  else state.commonFilters={...emptyCommon(),...state.commonFilters};
  migrateYears(state);
  state.advancedFilters=state.advancedFilters===true||state.filterGroupMode||Object.values(state.commonFilters).some(v=>v!==null);
  delete state.timeSieve; // Remove the retired prototype from browser storage.
  if(!Array.isArray(state.filterGroups)||state.filterGroups.length>MAX_FILTER_GROUPS||!state.filterGroups.every(s=>validSelection(s,DATA))){state.filterGroups=[];state.editingFilterGroup=null;}
  state.filterGroups.forEach(migrateYears);
  if(!Number.isInteger(state.editingFilterGroup)||!state.filterGroups[state.editingFilterGroup])state.editingFilterGroup=null;
  if(state.filterGroups.length===MAX_FILTER_GROUPS&&state.editingFilterGroup===null&&!state.groupOverview){state.editingFilterGroup=MAX_FILTER_GROUPS-1;Object.assign(state,snapshot(state.filterGroups[state.editingFilterGroup]));}
  if(state.advancedFilter&&!validAdvanced(state.advancedFilter,DATA))state.advancedFilter=null;
  isolateLegacy(state,LAST,commonSelection(state.commonFilters,LAST));state.commonFilters=emptyCommon();state.advancedFilters=false;
  delete state.mapClassification; // retired: districts use the continuous scale
  state.special=[]; // Retired special filters must not survive in saved selections.
  state.grain='auto';
  state.measure='count';
  if(!CATEGORIES.includes(state.attribute)){state.attribute='light';state.categoryView='none';} // e.g. saved 'vehicles' from earlier versions
  if(!['none',...CATEGORIES].includes(state.categoryView))state.categoryView='none';
  if(!['monthYear','weekdayHour'].includes(state.timePattern))state.timePattern='monthYear';
  const persist=()=>{try{localStorage.setItem('dashboard-comparison-v3',JSON.stringify(state));}catch(_){}};

  // Vehicle line rules:
  // - null / undefined: any vehicle
  // - number (bit): at least one vehicle of that mode (legacy / direct bit)
  // - {kind:'all', bit}: at least one vehicle of that mode (including combinations)
  // - {kind:'only', bit}: only that single vehicle mode (mask === bit)
  // - {kind:'pair', a, b}: pairwise accidents with only those two vehicle modes (mask === (a | b))
  function vehicleMatch(mask,rule){
    if(rule===null||rule===undefined)return true;
    if(typeof rule==='number')return !!(mask&rule);
    if(rule.kind==='all')return !!(mask&rule.bit);
    if(rule.kind==='only')return mask===rule.bit;
    if(rule.kind==='pair')return Boolean(rule.a&&rule.b&&rule.a!==rule.b&&mask===(rule.a|rule.b));
    return true;
  }
  function vehicleLabel(rule){
    if(rule===null||rule===undefined)return null;
    const attr=ATTRIBUTES.vehicles;
    const nameOf=bit=>attr.labels[attr.values.indexOf(bit)]??String(bit);
    if(typeof rule==='number')return nameOf(rule);
    if(rule.kind==='all')return `All ${nameOf(rule.bit)}`;
    if(rule.kind==='only')return `Only ${nameOf(rule.bit)}`;
    if(rule.kind==='pair')return `${nameOf(rule.a)} + ${nameOf(rule.b)}`;
    return null;
  }

  // Shared facets evaluate complete OR branches via filter.matches(i, keep).
  function groupMatch(i,group){return vehicleMatch(DATA.vehicles[i],group.vehicles)&&(group.light===null||DATA.light[i]===group.light)&&(group.severity===null||DATA.severity[i]===group.severity)&&(group.surface===null||DATA.surface[i]===group.surface)&&(!group.region||SOURCE.states[DATA.land[i]]===group.region)&&(!group.kreis||DATA.kreisKeys[DATA.kreis[i]]===group.kreis);}
  function groupName(group){
    const parts=Object.entries(ATTRIBUTES).flatMap(([key,attr])=>{
      if(group[key]===null||group[key]===undefined)return [];
      if(key==='vehicles'){const label=vehicleLabel(group.vehicles);return label?[label]:[];}
      return [attr.labels[attr.values.indexOf(group[key])]];
    });
    if(group.region)parts.push(group.region);
    if(group.kreis)parts.push(kreisName(group.kreis));
    return parts.join(' · ')||'All selected accidents';
  }
  function periodFor(bucket,grain=1){const m=bucket*grain;return{start:MONTH_STARTS[m],end:MONTH_STARTS[Math.min(72,m+grain)]-1,
    label:grain===12?String(2020+bucket):grain===3?`Q${bucket%4+1} ${2020+Math.floor(bucket/4)}`:`${MONTHS[m%12]} ${2020+Math.floor(m/12)}`};}
  function timeScope(){
    const selections=effectiveSelections(state,LAST),days=[];
    for(let d=0;d<DATES.length;d++)if(selections.some(s=>selectionAllowsDay(s,d,DATES,{weekday:false}))&&advancedAllowsDay(state.advancedFilter,d,DATES))days.push(d);
    return {from:days[0]??0,to:days.at(-1)??LAST,months:[...new Set(days.map(d=>SOURCE.monthByDay[d]))],empty:!days.length};
  }

  function calendarLimit(day,months){const date=new Date(Date.UTC(2020,0,1+day)),year=date.getUTCFullYear(),month=date.getUTCMonth()+months,last=new Date(Date.UTC(year,month+1,0)).getUTCDate();return(Date.UTC(year,month,Math.min(date.getUTCDate(),last))-Date.UTC(2020,0,1))/86400000;}
  function buildTimeBuckets(scope,requested=state.grain){
    const unit=requested==='auto'?(scope.to+1<=calendarLimit(scope.from,3)?'day':scope.to+1<=calendarLimit(scope.from,24)?'week':'month'):requested===1?'month':requested===3?'quarter':requested===12?'year':requested;
    const periods=[],dayToBucket=new Int16Array(DATES.length).fill(-1),activeMonths=new Set(scope.months);let first=0,last=0;
    function add(start,end,label,tick){const low=Math.max(scope.from,start,0),high=Math.min(scope.to,end,LAST),days=[];for(let day=low;day<=high;day++)if(!scope.empty&&activeMonths.has(SOURCE.monthByDay[day]))days.push(day);
      const index=periods.length,active=days.length>0;periods.push({start:low,end:high,label,tick,active});for(const day of days)dayToBucket[day]=index;}
    if(unit==='day'){first=scope.from;last=scope.to;for(let day=scope.from;day<=scope.to;day++)add(day,day,dateLabel(day),dateLabel(day).slice(0,6)+DATES[day].slice(2,4));}
    else if(unit==='week'){const weekday=day=>(new Date(Date.UTC(2020,0,1+day)).getUTCDay()+6)%7,begin=scope.from-weekday(scope.from);first=Math.floor((begin+2)/7);last=first+Math.floor((scope.to-begin)/7);for(let day=begin;day<=scope.to;day+=7){const start=Math.max(scope.from,day,0),end=Math.min(scope.to,day+6,LAST);add(day,day+6,`${dateLabel(start)} – ${dateLabel(end)}`,dateLabel(start).slice(0,6)+DATES[start].slice(2,4));}}
    else{const step=unit==='year'?12:unit==='quarter'?3:1;first=Math.floor(SOURCE.monthByDay[scope.from]/step);last=Math.floor(SOURCE.monthByDay[scope.to]/step);for(let bucket=first;bucket<=last;bucket++){const period=periodFor(bucket,step);add(period.start,period.end,period.label,step===1?`${MONTHS[(bucket*step)%12]} '${String(2020+Math.floor(bucket*step/12)).slice(2)}`:period.label);}}
    return{unit,periods,dayToBucket,first,last,automatic:requested==='auto'};
  }

  function comparisonBuckets(scope,timeline){
    if(state.axis==='timeline')return timeline;
    const labels=CYCLES[state.axis],dayToBucket=new Int16Array(DATES.length).fill(-1);
    for(let day=scope.from;day<=scope.to;day++)if(!scope.empty&&scope.months.includes(SOURCE.monthByDay[day]))dayToBucket[day]=state.axis==='weekday'?DAY_WEEKDAY[day]:SOURCE.monthByDay[day]%12;
    return{unit:state.axis,first:0,last:labels.length-1,automatic:false,dayToBucket,periods:labels.map((label,value)=>({label,tick:state.axis==='weekday'?label.slice(0,3):label,active:!scope.empty,value}))};
  }
  function toggleCycle(key,value){const values=state.cycles[key];state.cycles[key]=values.includes(value)?values.filter(v=>v!==value):[...values,value];commit();}
  function calculate(){
    const scope=timeScope(),buckets=buildTimeBuckets(scope),attr=ATTRIBUTES[state.attribute],comparison=comparisonBuckets(scope,buckets),{first,last}=comparison;
    const groupSeries=state.groups.map((g,i)=>({name:groupName(g),color:LINE_COLORS[i],dash:COLORS.GROUP_DASH[i],counts:Array(last-first+1).fill(0)})),categorySeries=attr.values.map((value,i)=>({value,name:attr.labels[i],color:attr.colors[i],dash:i>2?'4 3':'',counts:Array(last-first+1).fill(0)}));
    const groupTrend={first,last,series:groupSeries,denominators:Array(last-first+1).fill(0)},categoryTrend={first,last,series:categorySeries,denominators:Array(last-first+1).fill(0)};
    const result={scope,buckets,comparison,cycleCounts:Array(comparison.periods.length).fill(0),heatContext:Array(72).fill(0),overviewCounts:Array(buckets.periods.length).fill(0),regions:SOURCE.states.map(()=>0),kreise:new Uint32Array(DATA.kreisKeys.length),weekdayHour:Array(7*24).fill(0),total:0,groupTotals:state.groups.map(()=>0),overlap:0,combinations:new Map(),combinationDetails:new Map(),groupTrend,categoryTrend};
    // Which filters each count ignores (the chart's own dimension stays visible as context).
    const AXIS_BIT={weekday:FILTER.WEEKDAY,month:FILTER.MONTH,hour:FILTER.HOUR}[state.axis]||0,ATTRIBUTE_BIT={light:FILTER.LIGHT,severity:FILTER.SEVERITY,surface:FILTER.SURFACE}[state.attribute];
    const KEEP_HEAT=~(FILTER.TIME|FILTER.YEARS|FILTER.MONTH),KEEP_REGIONS=~(FILTER.REGIONS|FILTER.KREISE),KEEP_WEEKDAY_HOUR=~(FILTER.WEEKDAY|FILTER.HOUR),KEEP_CYCLE=~AXIS_BIT,KEEP_CATEGORY=~(AXIS_BIT|ATTRIBUTE_BIT),KEEP_COMBINATIONS=~(FILTER.COMBINATIONS|FILTER.VEHICLES),KEEP_KREISE=~(FILTER.REGIONS|FILTER.KREISE);
    const {day,land,kreis,severity,light,surface,vehicles,hour,weekday}=DATA,attrColumn=DATA[state.attribute],cyclicAxis=state.axis==='hour'?hour:state.axis==='weekday'?weekday:null;
    const filter=createFilter(DATA,state),dayToBucket=buckets.dayToBucket,comparisonDay=comparison.dayToBucket,monthByDay=SOURCE.monthByDay;
    // Plain typed arrays inside the loop (1.5 million accidents); converted to the result shape afterwards.
    const heat=new Float64Array(72),regions=new Float64Array(SOURCE.states.length),grid=new Float64Array(7*24),overviewCounts=new Float64Array(buckets.periods.length),size=last-first+1;
    const cycle=new Float64Array(comparison.periods.length),groupDen=new Float64Array(size),groupCounts=state.groups.map(()=>new Float64Array(size)),categoryDen=new Float64Array(size),category=attr.values.map(()=>new Float64Array(size));
    const combos=new Float64Array(64),comboDetails=new Float64Array(64*9),comboOrder=[];
    // Line membership for every (vehicles, light, severity, surface) combination: 64·3·4·3 entries, one bit per line.
    const groupKey=(m,l,s,f)=>((m*3+l)*4+s)*3+f,groupTable=new Uint8Array(64*3*4*3);
    for(let m=0;m<64;m++)for(let l=0;l<3;l++)for(let s=1;s<4;s++)for(let f=0;f<3;f++)state.groups.forEach((g,k)=>{if(vehicleMatch(m,g.vehicles)&&(g.light===null||l===g.light)&&(g.severity===null||s===g.severity)&&(g.surface===null||f===g.surface))groupTable[groupKey(m,l,s,f)]|=1<<k;});
    // Lines with a state or district: removed from the membership bits of accidents elsewhere.
    const groupLand=state.groups.map(g=>g.region?SOURCE.states.indexOf(g.region):-1);
    const groupKreis=state.groups.map(g=>g.kreis?DATA.kreisKeys.indexOf(g.kreis):-1);
    const geoGroups=state.groups.map((g,k)=>k).filter(k=>groupLand[k]>=0||groupKreis[k]>=0);
    let total=0,overlap=0;const groupTotals=state.groups.map(()=>0);
    for(let i=filter.start;i<filter.end;i++){
      const d=day[i],overviewBucket=dayToBucket[d],bucket=cyclicAxis?(overviewBucket>=0?cyclicAxis[i]:-1):comparisonDay[d];
      if(filter.matches(i,KEEP_HEAT))heat[monthByDay[d]]++;
      if(filter.matches(i,KEEP_REGIONS))regions[land[i]]++;
      // Per district: all filters except the district selection itself, so unselected districts stay visible as context.
      if(filter.matches(i,KEEP_KREISE))result.kreise[kreis[i]]++;
      // Hour × weekday grid: keeps its own weekday/hour selection as context (like Monthly patterns).
      if(filter.matches(i,KEEP_WEEKDAY_HOUR))grid[weekday[i]*24+hour[i]]++;
      const mask=vehicles[i],sev=severity[i],lig=light[i],sur=surface[i];
      let groups=groupTable[groupKey(mask,lig,sev,sur)];
      for(const k of geoGroups)if((groupLand[k]>=0&&land[i]!==groupLand[k])||(groupKreis[k]>=0&&kreis[i]!==groupKreis[k]))groups&=~(1<<k);
      if(filter.matches(i)){if(overviewBucket>=0)overviewCounts[overviewBucket]++;total++;for(let k=0;k<groupTotals.length;k++)if(groups>>k&1)groupTotals[k]++;if(groups&(groups-1))overlap++;}
      if(bucket>=0&&filter.matches(i,KEEP_CYCLE)){cycle[bucket]++;groupDen[bucket]++;for(let k=0;k<groupCounts.length;k++)if(groups>>k&1)groupCounts[k][bucket]++;}
      if(bucket>=0&&filter.matches(i,KEEP_CATEGORY)){categoryDen[bucket]++;const value=attrColumn[i];for(let k=0;k<category.length;k++)if(value===attr.values[k])category[k][bucket]++;}
      if(filter.matches(i,KEEP_COMBINATIONS)){if(!combos[mask]++)comboOrder.push(mask);const at=mask*9;comboDetails[at+sev-1]++;comboDetails[at+3+lig]++;comboDetails[at+6+sur]++;}
    }
    // Same result shape as before (pages read these fields).
    Object.assign(result,{total,groupTotals,overlap,heatContext:Array.from(heat),regions:Array.from(regions),weekdayHour:Array.from(grid),overviewCounts:Array.from(overviewCounts),cycleCounts:Array.from(cycle)});
    groupTrend.denominators=Array.from(groupDen);groupSeries.forEach((s,k)=>{s.counts=Array.from(groupCounts[k]);});
    categoryTrend.denominators=Array.from(categoryDen);category.forEach((counts,k)=>{categorySeries[k].counts=Array.from(counts);});
    for(const mask of comboOrder){const at=mask*9,d=comboDetails;result.combinations.set(mask,combos[mask]);result.combinationDetails.set(mask,{severity:[d[at],d[at+1],d[at+2]],surface:[d[at+6],d[at+7],d[at+8]],light:[d[at+3],d[at+4],d[at+5]]});}
    return result;
  }
  function tokens(selection=state){
    const state=selection,out=[];
    if(state.advancedFilter)out.push({kind:'advanced',label:'Advanced'});
    if(state.from!==0||state.to!==LAST)out.push({kind:'range',label:`${dateLabel(state.from)} – ${dateLabel(state.to)}`});
    for(const value of state.regions)out.push({kind:'region',value,label:value});
    for(const key of state.kreise)out.push({kind:'kreis',value:key,label:`District: ${kreisName(key)}`});
    out.push(...monthChips(state.months));
    for(const year of state.years)out.push({kind:'year',value:year,label:String(year)});
    for(const[key,attr]of Object.entries(ATTRIBUTES))for(const value of state.filters[key])out.push({kind:key,value,label:attr.labels[attr.values.indexOf(value)]+(key==='vehicles'?' · All':'')});
    for(const value of state.combinations)out.push({kind:'combination',value,label:combinationName(value)});
    for(const [key,values]of Object.entries(state.cycles))for(const value of values)out.push({kind:'cycle',key,value,label:key==='month'?FULL_MONTHS[value]:key==='weekday'?WEEKDAYS[value]:`Hour: ${CYCLES[key][value]}`});
    if(state.time)out.push({kind:'time',label:state.time.label});
    return out;
  }
  const hasActiveDraft=()=>hasSelection(state,LAST);
  function commit(recalculate=true){if(state.groupOverview&&hasActiveDraft()){
    if(state.filterGroups.length>=MAX_FILTER_GROUPS){Object.assign(state,emptySelection(LAST));byId('announcement').textContent='Maximum of 10 groups. Edit or delete a group first.';return;}
    state.groupOverview=false;
  }if(Number.isInteger(state.editingFilterGroup))state.filterGroups[state.editingFilterGroup]=snapshot(state);persist();render(recalculate);}
  function toggleCategory(key,value){const values=state.filters[key];state.filters[key]=values.includes(value)?values.filter(v=>v!==value):[...values,value];commit();}
  function removeToken(token){if(token.kind==='advanced')state.advancedFilter=null;else if(token.kind==='yearMonths')state.months=state.months.filter(m=>!token.values.includes(m));else if(token.kind==='special')state.special=state.special.filter(id=>!token.values.includes(id));else if(token.kind==='cycle')state.cycles[token.key]=state.cycles[token.key].filter(v=>v!==token.value);else if(token.kind==='range'){state.from=0;state.to=LAST;}else if(token.kind==='time')state.time=null;else if(token.kind==='region')state.regions=state.regions.filter(v=>v!==token.value);else if(token.kind==='kreis')state.kreise=state.kreise.filter(v=>v!==token.value);else if(token.kind==='month')state.months=state.months.filter(v=>v!==token.value);else if(token.kind==='year')state.years=state.years.filter(y=>y!==token.value);else if(token.kind==='combination')state.combinations=state.combinations.filter(v=>v!==token.value);else state.filters[token.kind]=state.filters[token.kind].filter(v=>v!==token.value);commit();}
  // "Reset filters" clears the selection only: time (period, years, months, weekday, hour, calendar month), location,
  // vehicles, combinations and conditions. Views and chart settings stay (map mode and level, time axis, categories,
  // heatmap view, page-local chart buttons, comparison groups).
  const FILTER_KEYS=[...SELECTION_KEYS,'filterGroups','editingFilterGroup','filterGroupMode','groupOverview','commonFilters','advancedFilters','advancedFilter'];
  function reset(){
    const initial=fresh();
    for(const key of FILTER_KEYS)state[key]=initial[key];
    sharedFilters.reset();
    commit();
  }
  function setRange(from,to){state.from=from;state.to=to;state.time=null;state.months=[];commit();}
  // District filter (state.kreise, 5-digit keys as in DATA.kreisKeys). Several districts combine with OR.
  function kreisName(key){const k=DATA.kreisKeys.indexOf(key);return k<0?key:DATA.regions.kreise.displayName[k];}
  function toggleKreis(key){if(!DATA.kreisKeys.includes(key))return;state.kreise=state.kreise.includes(key)?state.kreise.filter(k=>k!==key):[...state.kreise,key];commit();}
  function toggleYear(year){selectMonths(monthsOfYear(year));commit();}
  function selectMonths(months){if(state.time)state.months=selectionScope(state,DATES).months;toggleMonths(state,months);}

  function plotResult(ok){if(!ok)byId('announcement').textContent='Maximum of 10 groups. Delete a group before adding another.';return ok;}
  function selectPlot(patch){
    if(state.advancedFilters)plotResult(togglePlotPatch(state,patch,LAST));
    else {
      const entries=Object.entries(patch),same=entries.every(([key,value])=>JSON.stringify(key.split('.').reduce((s,k)=>s[k],state))===JSON.stringify(value));
      for(const [key,value]of entries){const path=key.split('.'),last=path.pop();let target=state;for(const p of path)target=target[p];target[last]=same?(Array.isArray(value)?[]:null):structuredClone(value);}
    }
    commit();
  }

  function applyGroupFilters(index){
    const group=state.groups[index];if(!group)return;
    const patch=Object.fromEntries(Object.keys(ATTRIBUTES).filter(key=>key!=='vehicles').map(key=>['filters.'+key,group[key]==null?[]:[group[key]]]));
    const rule=group.vehicles;
    patch['filters.vehicles']=typeof rule==='number'?[rule]:rule?.kind==='all'?[rule.bit]:[];
    patch.combinations=rule?.kind==='only'?[rule.bit]:rule?.kind==='pair'?[rule.a|rule.b]:[];
    patch.regions=group.region?[group.region]:[];patch.kreise=group.kreis?[group.kreis]:[];
    if(state.advancedFilters)plotResult(togglePlotPatch(state,patch,LAST));
    else for(const [key,value]of Object.entries(patch)){const [a,b]=key.split('.');if(b)state[a][b]=value;else state[a]=value;}
  }
  function chooseSeries(mode,index){if(mode==='groups')applyGroupFilters(index);else{toggleCategory(state.attribute,index);return;}commit();}
  function choosePeriod(index){const period=current.buckets.periods[index];if(!period?.active)return;selectPlot({time:{start:period.start,end:period.end,label:period.label}});}


  function combinationName(code){return code===0?'No mode flagged':ATTRIBUTES.vehicles.values.flatMap((bit,i)=>code&bit?[ATTRIBUTES.vehicles.labels[i]]:[]).join(' + ');}
  function toggleExactVehicle(bit){
    toggleExactVehicleSelection(state,bit);
    if(state.combinations.length)state.intersectionView='all';
    commit();
  }
  function chooseCombination(code){state.combinations=state.combinations.includes(code)?state.combinations.filter(v=>v!==code):[...state.combinations,code];commit();}
  function renderSidebar(){
    const filterCount=effectiveSelections(state,LAST).reduce((n,s)=>n+tokens(s).length,0)+Object.values(state.commonFilters).filter(v=>v!==null).length,total=current.total;
    byId('total').textContent=number(total);byId('selection-share').textContent=`${percent(total/SOURCE.total*100)} of the dataset`;
    const scope=current.scope;byId('period-label').textContent=scope.empty?'No overlapping dates':`${dateLabel(scope.from)} — ${dateLabel(scope.to)}`;
    byId('active-filter-count').textContent=String(filterCount);
    byId('filter-logic-hint').hidden=filterCount===0;
    filterGroupUI.render();
    const pageNames={time:'Time & Categories',overview:'German Road Traffic Accidents',relationships:'Vehicle Intersections',ranking:'Ranking'};
    // Logo (inline SVG, created once; click = easter egg, shared/easteregg.js) and page name; only the text changes.
    const title=byId('header-page-title');
    if(!headerLogo){headerLogo=createLogo();headerName=document.createTextNode('');title.replaceChildren(headerLogo,headerName);}
    headerName.data=pageNames[state.page];
    document.querySelectorAll('[data-placeholder-total]').forEach(el=>el.textContent=`${number(total)} accidents in the shared selection`);
    byId('workspace').classList.toggle('is-overview',state.page==='overview');byId('workspace').classList.toggle('sidebar-collapsed',state.collapsed);byId('sidebar-content').hidden=state.collapsed;
    byId('toggle-sidebar').textContent=state.collapsed?'←':'→';byId('toggle-sidebar').setAttribute('aria-expanded',String(!state.collapsed));byId('toggle-sidebar').setAttribute('aria-label',`${state.collapsed?'Expand':'Collapse'} filters`);
    byId('announcement').textContent=`${number(total)} accidents selected. ${current.groupTotals.map((t,i)=>`Line ${i+1}: ${number(t)}`).join('. ')}${current.groupTotals.length?'. ':''}${filterCount} shared filter values.`;
  }
  const context={selectPlot,visibleSelections:()=>visibleSelections(state,LAST),tokens,removeToken,selectionScope:()=>selectionScope(state,DATES),state,current,SOURCE,DATES,LAST,MONTHS,MONTH_STARTS,INDEX,ATTRIBUTES,PALETTE,COLORS,LINE_COLORS,MAX_LINES,byId,escape,number,percent,dateLabel,parseDate,commit,setRange,toggleYear,toggleCategory,chooseSeries,choosePeriod,selectMonths,toggleExactVehicle,chooseCombination,toggleKreis,kreisName,combinationName,groupName,vehicleMatch,periodFor,shouldDraw,revision:()=>chartRevision,DATA,FILTER,createFilter:()=>createFilter(DATA,state)};
  Object.assign(context,createChartTools(context));
  Object.assign(context,createComparisonChart(context));
  const sharedFilters=createSharedFilters(context);
  const filterGroupUI=createFilterGroupUI(context);
  const filterEditor=createFilterEditor(context);context.openAdvanced=()=>filterEditor.open();
  const pages=Object.fromEntries(PAGES.map(id=>[id,protectPage(id,()=>factories[id]?.(context),byId)]));
  function render(recalculate=true){
    byId('tooltip').hidden=true;
    if(recalculate||!current.scope){Object.assign(current,calculate());chartRevision++;}
    for(const page of PAGES){byId(page+'-page').hidden=state.page!==page;const tab=byId('tab-'+page);tab.classList.toggle('active',state.page===page);tab.setAttribute('aria-selected',String(state.page===page));}
    for(const controller of Object.values(pages))controller.syncControls();
    sharedFilters.syncControls();filterEditor.sync();renderSidebar();pages[state.page].render();
  }
  function changePage(page){state.page=page;byId('main').scrollTop=0;history.replaceState(null,'','#'+page);commit(false);}
  // Bootstrap interface (model tests stop before this point).
  sharedFilters.init();filterGroupUI.init();filterEditor.init();
  for(const controller of Object.values(pages))controller.init();
  byId('reset').addEventListener('click',reset);
  byId('toggle-active-filters').addEventListener('click',()=>{
    const button=byId('toggle-active-filters'),open=button.getAttribute('aria-expanded')!=='true';
    button.setAttribute('aria-expanded',String(open));byId('filter-chips').hidden=!open;byId('filter-group-shortcuts').hidden=open||!state.filterGroupMode;
  });
  byId('toggle-sidebar').addEventListener('click',()=>{state.collapsed=!state.collapsed;persist();renderSidebar();});
  document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>changePage(b.dataset.page)));
  document.querySelectorAll('[data-go-time]').forEach(b=>b.addEventListener('click',()=>changePage('time')));
  document.querySelector('.bottom-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const pages=PAGES,i=pages.indexOf(state.page),next=e.key==='Home'?0:e.key==='End'?pages.length-1:(i+(e.key==='ArrowRight'?1:pages.length-1))%pages.length;changePage(pages[next]);byId('tab-'+pages[next]).focus();});
  document.addEventListener('click',e=>{
    const cycle=e.target.closest('[data-cycle-key]');if(cycle){toggleCycle(cycle.dataset.cycleKey,+cycle.dataset.cycleValue);return;}
    document.querySelectorAll('details[open]:not(.filter-section)').forEach(help=>{if(!help.closest('.advanced-dialog')&&!help.contains(e.target))help.open=false;});
  });
  document.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('[data-cycle-key]')){e.preventDefault();toggleCycle(e.target.dataset.cycleKey,+e.target.dataset.cycleValue);}});
  const tip=byId('tooltip');
  document.addEventListener('pointermove',e=>{const mark=e.target.closest('[data-tooltip]');if(!mark){tip.hidden=true;return;}tip.textContent=mark.dataset.tooltip;tip.hidden=false;const rect=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-rect.width-8,e.clientX+14))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-rect.height-8,e.clientY+14))+'px';});
  document.addEventListener('pointerleave',()=>{tip.hidden=true;});byId('main').addEventListener('scroll',()=>{tip.hidden=true;},{passive:true});
  window.addEventListener('hashchange',()=>{const page=location.hash.slice(1);if(PAGES.includes(page))changePage(page);});
  if(PAGES.includes(location.hash.slice(1)))state.page=location.hash.slice(1);
  let frame,resizeTimer,lastLayout='';
  function drawVisibleCharts(){pages[state.page].render();}
  function scheduleLayout(){clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const main=byId('main'),key=`${state.page}|${main.clientWidth}|${main.clientHeight}`;if(key===lastLayout)return;lastLayout=key;drawVisibleCharts();});},100);}
  // Observe the outer layout, never the SVG containers that rendering itself changes.
  const resizeObserver=new ResizeObserver(scheduleLayout);resizeObserver.observe(byId('main'));

  window.AtlasPrototype={getState:()=>structuredClone(state),toggleKreis,data:DATA,filter:()=>createFilter(DATA,state),groupMatch,vehicleMatch,calculate,reset,setRange,toggleCategory,chooseCombination,removeToken,tokens,parseDate,toggleYear,timeScope,buildTimeBuckets,applyGroupFilters};
  render();
}

// Optional pages fail independently: missing files or a broken page keep the shell usable.
async function bootstrap(){
  const ids=['overview','time','relationships','ranking'];
  const [data,...entries]=await Promise.all([loadAccidents(new URL('./data/',import.meta.url)),...ids.map(id=>loadPage(id,import.meta.url))]);
  createDashboard(Object.fromEntries(ids.map((id,i)=>[id,entries[i]])),data);
  document.getElementById('main').setAttribute('aria-busy','false');
}
bootstrap().catch(error=>{
  console.error('Dashboard startup:',error);
  document.getElementById('main').innerHTML='<p role="alert">Shared dashboard files could not be loaded. Please check the local server and reload.</p>';
});