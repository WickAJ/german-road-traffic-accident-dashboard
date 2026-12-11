import {validAdvanced,isolateLegacy} from './advanced-filter.js';
import {monthsOfYear,migrateYears} from './month-selection.js';
import {emptyCommon,validCommon,commonSelection} from './filter-editor.js';
import {MAX_FILTER_GROUPS,selectionScope,hasSelection,snapshot} from './filter-groups.js';
import {exactVehicleStatus} from './vehicles.js';
const IO_FORMAT='accident-dashboard-filters',CYCLE_SIZES={weekday:7,month:12,hour:24};

export function createSharedFilters(ctx) {
  const {state, current, SOURCE, DATA, DATES, INDEX, LAST, MONTHS, ATTRIBUTES, byId, escape, dateLabel, commit, setRange} = ctx;
  const root = byId('shared-filter-controls');
  const dimensions = [
    {key:'years', title:'Years', values:[2020,2021,2022,2023,2024,2025]},
    {key:'month', title:'Months', values:MONTHS.map((_,i)=>i), labels:MONTHS},
    {key:'hour', title:'Hours', values:Array.from({length:24},(_,i)=>i), labels:Array.from({length:24},(_,i)=>String(i).padStart(2,'0'))},
    {key:'weekday', title:'Weekdays', values:[0,1,2,3,4,5,6], labels:['Mon','Tue','Wed','Thu','Fri','Sat','Sun']},
    ...['vehicles','surface','light','severity'].map(key=>({key,title:ATTRIBUTES[key].name,...ATTRIBUTES[key]})),
    {key:'regions',title:'Federal states',values:DATA.landNames},
  ];
  // Show the time selection from every source, including heatmap cells and timeline points.
  // Keep exact month/year pairs in state.months until the user edits a sidebar dimension.
  function temporalSelection() {
    const constrained=state.months.length||state.time||state.from!==0||state.to!==DATES.length-1;
    if(!constrained)return {years:state.years,month:state.cycles.month};
    const months=ctx.selectionScope().months.filter(m=>!state.cycles.month.length||state.cycles.month.includes(m%12));
    return {years:[...new Set(months.map(m=>2020+Math.floor(m/12)))],month:[...new Set(months.map(m=>m%12))]};
  }
  function selected(key,display=false) {
    if(key==='month')return state.cycles.month;
    if(display&&state.filterGroupMode&&(state.groupOverview||!hasSelection(state,LAST))){
      const lists=ctx.visibleSelections().map(s=>{
        if(key==='years'||key==='month'){
          if(!s.months.length&&!s.time&&s.from===0&&s.to===LAST)return key==='years'?s.years:s.cycles.month;
          const months=selectionScope(s,DATES).months;return [...new Set(months.map(m=>key==='years'?2020+Math.floor(m/12):m%12))];
        }
        return key==='regions'?s.regions:s.cycles[key]||s.filters[key];
      });
      return lists.some(v=>!v.length)?[]:[...new Set(lists.flat())];
    }
    if(key==='years'||key==='month')return temporalSelection()[key];
    return key==='regions' ? state.regions : state.cycles[key] || state.filters[key];
  }
  function assign(key, values) {
    if(key==='month')state.cycles.month=values;
    else if(key==='regions')state.regions=values;
    else if(key in state.cycles)state.cycles[key]=values;
    else state.filters[key]=values;

  }
  function options(key) {
    const d=dimensions.find(d=>d.key===key);
    return `<fieldset class="filter-options"><legend><span>${escape(d.title)}</span><button type="button" class="filter-option filter-all" data-filter-key="${key}" data-filter-all aria-label="All ${escape(d.title.toLowerCase())}">All</button></legend><div class="filter-option-values filter-options-${key}">`+
      d.values.map((value,i)=>`<button type="button" class="filter-option" data-filter-key="${key}" data-filter-index="${i}" title="Click to toggle; double-click to select all other options">${escape(d.labels?.[i]??value)}</button>`).join('')+'</div></fieldset>';
  }
  function yearOptions(){return `<fieldset class="filter-options"><legend><span>Year / month</span><button type="button" class="filter-option filter-all" data-clear-year-months>All</button></legend><p class="filter-hint">OR between selected year–month pairs. The Months buttons below narrow these down (AND).</p>${[2020,2021,2022,2023,2024,2025].map(year=>`<div class="year-month-row"><button type="button" class="filter-option" data-select-year="${year}" aria-label="Select all months in ${year}">${year}</button><button type="button" class="year-month-expand" data-expand-year="${year}" aria-expanded="false" aria-controls="months-${year}" aria-label="Show months in ${year}">▾</button><div class="year-month-options" id="months-${year}" hidden>${MONTHS.map((name,i)=>`<button type="button" class="filter-option" data-exact-month="${(year-2020)*12+i}" aria-label="${name} ${year}">${name}</button>`).join('')}</div></div>`).join('')}</fieldset>`;}
  function vehicleOptions(){
    const attr=ATTRIBUTES.vehicles;
    return `<fieldset class="filter-options"><legend><span>Vehicles involved</span><button type="button" class="filter-option filter-all" data-filter-key="vehicles" data-filter-all aria-label="All vehicles involved">All</button></legend><div class="vehicle-filter-rows">${attr.values.map((bit,i)=>`<div class="vehicle-filter-row"><button type="button" class="filter-option" data-filter-key="vehicles" data-filter-index="${i}" title="Any accident involving this mode; double-click for all other modes">${escape(attr.labels[i])} · All</button><button type="button" class="filter-option vehicle-exact" data-exact-vehicle="${bit}" aria-label="Include ${escape(attr.labels[i])} in exact combination" title="Toggle this mode in your exact combination">Combine</button></div>`).join('')}</div><p class="filter-hint">All: at least one selected mode involved. Combine: exactly the selected modes, with no additional modes. All and Combine selections are joined with OR.</p><p id="vehicle-combination-status" class="filter-hint" role="status"></p></fieldset>`;
  }
  function section(title, content, open=false) {
    return `<details class="filter-section" ${open?'open':''}><summary>${title}</summary><div class="filter-section-body">${content}</div></details>`;
  }

  // ---- Import / export ----
  let ioStatus,ioText;
  const say=(text,error=false)=>{ioStatus.textContent=text;ioStatus.dataset.error=String(error);};
  const serializeSelection=(state)=>({format:IO_FORMAT,version:1,
    range:{from:DATES[state.from],to:DATES[state.to]},
    time:state.time?{start:DATES[state.time.start],end:DATES[state.time.end],label:state.time.label}:null,
    years:state.years,months:state.months,regions:state.regions,kreise:state.kreise,
    filters:state.filters,combinations:state.combinations,cycles:state.cycles});
  const serializeGroups=()=>state.filterGroupMode?{format:IO_FORMAT,version:2,groups:state.filterGroups.map(serializeSelection),draft:serializeSelection(state),editingGroup:state.editingFilterGroup,overview:!!state.groupOverview}:serializeSelection(state);
  const serializeLegacy=()=>Object.values(state.commonFilters).some(v=>v!==null)?{format:IO_FORMAT,version:3,common:state.commonFilters,selection:serializeGroups()}:serializeGroups();
  const serialize=()=>state.advancedFilter?{format:IO_FORMAT,version:4,normal:serializeLegacy(),advanced:state.advancedFilter}:serializeLegacy();
  const json=()=>JSON.stringify(serialize(),null,2);
    function parseSelection(o){
    const errors=[],isObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v),range=n=>Array.from({length:n},(_,i)=>i);
    if(!isObj(o)||o.format!==IO_FORMAT)throw new Error(`Not a filter file (format must be "${IO_FORMAT}").`);
    const unknown=(obj,allowed,where)=>{for(const k of Object.keys(obj))if(!allowed.includes(k))errors.push(`${where}${k}: unknown key`);};
    const describe=(valid,labels)=>(valid.length>20?valid.slice(0,20).map(String).concat('…'):valid.map((v,i)=>labels?`${v} = ${labels[i]}`:String(v))).join(', ');
    function list(value,where,valid,{sorted=false,labels}={}){
      if(value===undefined)return [];
      if(!Array.isArray(value)){errors.push(`${where}: must be a list`);return [];}
      const out=[];
      for(const v of value){
        if(!valid.includes(v))errors.push(`${where}: ${JSON.stringify(v)} is invalid (valid: ${describe(valid,labels)})`);
        else if(!out.includes(v))out.push(v);
      }
      return sorted?out.sort((a,b)=>a-b):out;
    }
    const date=(v,where)=>{const i=INDEX.get(v);if(i===undefined)errors.push(`${where}: ${JSON.stringify(v)} is not a dataset date (YYYY-MM-DD, ${DATES[0]} to ${DATES[LAST]})`);return i;};
    unknown(o,['format','version','range','time','years','months','regions','kreise','filters','combinations','cycles'],'');
    if(o.version!==undefined&&o.version!==1)errors.push('version: only 1 is supported');

    let from=0,to=LAST;
    if(o.range!==undefined){
      if(!isObj(o.range))errors.push('range: must be an object with "from" and "to"');
      else{
        unknown(o.range,['from','to'],'range.');
        const f=date(o.range.from,'range.from'),t=date(o.range.to,'range.to');
        if(f!==undefined&&t!==undefined){if(f>t)errors.push('range: "from" must not be after "to"');else{from=f;to=t;}}
      }
    }
    let time=null;
    if(o.time!==undefined&&o.time!==null){
      if(!isObj(o.time))errors.push('time: must be an object or null');
      else{
        unknown(o.time,['start','end','label'],'time.');
        const s=date(o.time.start,'time.start'),e=date(o.time.end,'time.end');
        if(s!==undefined&&e!==undefined){
          if(s>e)errors.push('time: "start" must not be after "end"');
          else time={start:s,end:e,label:String(o.time.label||'').slice(0,60)||`${dateLabel(s)} – ${dateLabel(e)}`};
        }
      }
    }
    if(o.filters!==undefined&&!isObj(o.filters))errors.push('filters: must be an object');
    const fo=isObj(o.filters)?o.filters:{};
    unknown(fo,Object.keys(ATTRIBUTES),'filters.');
    const filters=Object.fromEntries(Object.entries(ATTRIBUTES).map(([key,attr])=>[key,list(fo[key],'filters.'+key,attr.values,{labels:attr.labels})]));

    if(o.cycles!==undefined&&!isObj(o.cycles))errors.push('cycles: must be an object');
    const co=isObj(o.cycles)?o.cycles:{};
    unknown(co,Object.keys(CYCLE_SIZES),'cycles.');
    const cycles=Object.fromEntries(Object.entries(CYCLE_SIZES).map(([key,n])=>[key,list(co[key],'cycles.'+key,range(n),{sorted:true})]));

    const combinations=list(o.combinations,'combinations',range(64),{sorted:true});

    const result={from,to,time,special:[],
      years:list(o.years,'years',[2020,2021,2022,2023,2024,2025],{sorted:true}),
      months:list(o.months,'months',range(72),{sorted:true}),
      regions:list(o.regions,'regions',SOURCE.states),
      kreise:list(o.kreise,'kreise',DATA.kreisKeys),
      filters,combinations,cycles};
    if(errors.length)throw new Error(errors.slice(0,3).join(' · ')+(errors.length>3?` (+${errors.length-3} more)`:''));
    return migrateYears(result);
  }
  function parseFilters(o){
    if(o?.format===IO_FORMAT&&o.version===4){
      if(Object.keys(o).some(k=>!['format','version','normal','advanced'].includes(k))||o.normal?.version!==1||!validAdvanced(o.advanced,DATA))throw new Error('Invalid advanced-filter configuration');
      return {...parseFilters(o.normal),advancedFilter:structuredClone(o.advanced)};
    }
    if(o?.format===IO_FORMAT&&o.version===3){
      if(Object.keys(o).some(k=>!['format','version','common','selection'].includes(k))||!validCommon(o.common,DATA)||![1,2].includes(o.selection?.version))throw new Error('Invalid common-filter editor configuration');
      return {...parseFilters(o.selection),commonFilters:{...emptyCommon(),...o.common}};
    }
    if(o?.format===IO_FORMAT&&o.version===2){
      if(Object.keys(o).some(k=>!['format','version','groups','draft','editingGroup','overview'].includes(k)))throw new Error('Unknown group configuration key');
      if(!Array.isArray(o.groups)||o.groups.length>MAX_FILTER_GROUPS)throw new Error(`groups: expected up to ${MAX_FILTER_GROUPS} groups`);
      const filterGroups=o.groups.map(parseSelection),draft=parseSelection(o.draft),editingFilterGroup=o.editingGroup??null;
      if(editingFilterGroup!==null&&(!Number.isInteger(editingFilterGroup)||editingFilterGroup<0||editingFilterGroup>=filterGroups.length))throw new Error('editingGroup: invalid group index');
      if(o.overview!==undefined&&typeof o.overview!=='boolean')throw new Error('overview: expected a boolean');
      if(o.overview&&(editingFilterGroup!==null||hasSelection(draft,LAST)))throw new Error('overview: cannot contain an edited group or active draft');
      if(filterGroups.length===MAX_FILTER_GROUPS&&editingFilterGroup===null&&!o.overview){
        if(hasSelection(draft,LAST))throw new Error('Maximum of 10 groups, including the current selection');
        return {commonFilters:emptyCommon(),...snapshot(filterGroups[MAX_FILTER_GROUPS-1]),groupOverview:false,filterGroupMode:true,filterGroups,editingFilterGroup:MAX_FILTER_GROUPS-1};
      }
      return {commonFilters:emptyCommon(),...draft,groupOverview:!!o.overview,filterGroupMode:true,filterGroups,editingFilterGroup};
    }
    return {commonFilters:emptyCommon(),...parseSelection(o),groupOverview:false,filterGroupMode:false,filterGroups:[],editingFilterGroup:null};
  }
  function applyPatch(patch){
    if(patch.kreise.length||patch.commonFilters.kreis)state.mapLevel='districts';
    Object.assign(state,{advancedFilter:null},patch);isolateLegacy(state,LAST,commonSelection(state.commonFilters,LAST));state.commonFilters=emptyCommon();state.advancedFilters=false;commit();
  }
  function applyFilters(text){
    try{applyPatch(parseFilters(JSON.parse(text)));say('Filters imported successfully');}
    catch(e){say('Import failed: '+e.message,true);}
  }
  // Live view: called from syncControls() after every state change.
  function setInvalid(bad){ioText.style.borderColor=bad?'#c00':'';ioText.style.outline=bad?'1px solid #c00':'';ioText.setAttribute('aria-invalid',String(bad));}
  function syncIO(){
    if(!ioText||document.activeElement===ioText)return;
    ioText.value=json();setInvalid(false);
  }
  function initIO(host){
    host.innerHTML=`<details class="filter-section io-section"><summary>Import / Export Filter Configurations</summary><div class="filter-section-body">
      <textarea id="io-text" rows="8" spellcheck="false" aria-label="Current filters as JSON" style="width:100%;font:inherit;font-size:12px;resize:vertical;box-sizing:border-box"></textarea>
      <div class="filter-option-values">
        <button type="button" class="filter-option" data-io="download">Export Current</button>
        <button type="button" class="filter-option" data-io="file">Import & Replace</button>
      </div>
      <input type="file" accept="application/json,.json" hidden data-io-file>
      <p class="filter-hint" role="status" data-io-status></p></div></details>`;
    ioStatus=host.querySelector('[data-io-status]');ioText=host.querySelector('#io-text');
    const fileInput=host.querySelector('[data-io-file]');
    ioText.addEventListener('input',()=>{
      let patch;
      try{patch=parseFilters(JSON.parse(ioText.value));}
      catch(e){setInvalid(true);say('Invalid: '+e.message,true);return;}
      setInvalid(false);say('Filters applied from editor.');applyPatch(patch);
    });
  ioText.addEventListener('blur',()=>{if(ioText.getAttribute('aria-invalid')!=='true')syncIO();});
    host.addEventListener('click',e=>{
      const action=e.target.closest('[data-io]')?.dataset.io;if(!action)return;
      if(action==='download'){
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([json()],{type:'application/json'}));
        a.download='accident-filters.json';a.click();URL.revokeObjectURL(a.href);say('Filters downloaded.');
      }else if(action==='file')fileInput.click();
    });
    fileInput.addEventListener('change',async()=>{const f=fileInput.files[0];fileInput.value='';if(f)applyFilters(await f.text());});
    syncIO();
  }

  // [what, label, dataset URL, licence, optional fallback URL]
  const DATA_SOURCES=[
    ['Accident data','Statistische Ämter des Bundes und der Länder, Unfallatlas','https://unfallatlas.statistikportal.de','dl-de/by-2-0'],
    ['Map borders','© GeoBasis-DE / BKG (2025), VG2500','https://daten.gdz.bkg.bund.de/produkte/vg/vg2500/aktuell/','dl-de/by-2-0','https://gdz.bkg.bund.de'],
    ['Population','Statistische Ämter des Bundes und der Länder, Gemeindeverzeichnis (GV-ISys), population 31 Dec 2024, Zensus 2022 basis','https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/_inhalt.html','dl-de/by-2-0'],
  ];
  const ext=(url,text)=>`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(text)}</a>`;
  const dataSourceHtml=()=>`<details class="filter-section source-section"><summary>Sources</summary><div class="filter-section-body"><ul>${DATA_SOURCES.map(([what,label,url,lic,fallback])=>`<li><b>${escape(what)}:</b> ${ext(url,label)} · ${ext('https://www.govdata.de/dl-de/by-2-0',lic)}${fallback?` · ${ext(fallback,'provider')}`:''}</li>`).join('')}</ul><small class="source-date" style="display:block;opacity:.7;margin-bottom:6px">as of 01.12.2026</small></div></details>`;  
  
function init() {
    root.innerHTML=section('Time',yearOptions()+['month','hour','weekday'].map(options).join(''))
      +section('Vehicles',vehicleOptions())
      +section('Road, light & severity',['surface','light','severity'].map(options).join(''))
      +section('Location',options('regions')+`<form id="district-search-form" class="district-search-form"><label for="district-search">Find district</label><div class="district-search-row"><input id="district-search" type="search" list="district-search-options" placeholder="District name…" autocomplete="off"><button type="submit">Add</button></div><datalist id="district-search-options"></datalist><p id="district-search-message" class="filter-hint" role="status"></p></form><div id="selected-districts" class="filter-chips"></div>`);
    const ioHost=document.createElement('div');ioHost.className='io-filter-area';root.append(ioHost);initIO(ioHost);
    const advancedButton=document.createElement('button');advancedButton.type='button';advancedButton.id='advanced-filters';advancedButton.className='advanced-filter-section';advancedButton.textContent='Advanced Filter';advancedButton.setAttribute('aria-haspopup','dialog');root.append(advancedButton);
    const dataSrcHost=document.createElement('div');dataSrcHost.className='sidebar-sources';dataSrcHost.innerHTML=dataSourceHtml();root.after(dataSrcHost);
    const names=DATA.regions.kreise.displayName;
    byId('district-search-options').replaceChildren(...[...names].sort((a,b)=>a.localeCompare(b,'de')).map(value=>Object.assign(document.createElement('option'),{value})));
    byId('district-search-form').addEventListener('submit',event=>{
      event.preventDefault();
      const input=byId('district-search'), text=input.value.trim().toLocaleLowerCase('de');
      if(!text)return;
      let matches=names.map((name,i)=>({name,i})).filter(r=>r.name.toLocaleLowerCase('de')===text);
      if(!matches.length)matches=names.map((name,i)=>({name,i})).filter(r=>r.name.toLocaleLowerCase('de').includes(text));
      if(matches.length!==1){byId('district-search-message').textContent=matches.length?'Choose a specific district from the suggestions.':'No district found.';return;}
      const key=DATA.kreisKeys[matches[0].i];
      if(!state.kreise.includes(key))state.kreise=[...state.kreise,key];
      state.mapLevel='districts';input.value='';byId('district-search-message').textContent='';commit();
    });
    root.addEventListener('click',event=>{
      const year=event.target.closest('[data-select-year]'),month=event.target.closest('[data-exact-month]'),expand=event.target.closest('[data-expand-year]');
      if(expand){const open=expand.getAttribute('aria-expanded')!=='true';expand.setAttribute('aria-expanded',String(open));byId('months-'+expand.dataset.expandYear).hidden=!open;return;}
      if(year){ctx.toggleYear(+year.dataset.selectYear);return;}
      if(month){ctx.selectMonths([+month.dataset.exactMonth]);commit();return;}
      if(event.target.closest('[data-clear-year-months]')){state.months=[];state.years=[];commit();return;}

      const exact=event.target.closest('[data-exact-vehicle]');
      if(exact){ctx.toggleExactVehicle(+exact.dataset.exactVehicle);return;}
      const button=event.target.closest('[data-filter-key]');
      if(button){
        const key=button.dataset.filterKey,d=dimensions.find(d=>d.key===key),values=selected(key);
        if(button.hasAttribute('data-filter-all')){assign(key,[]);if(key==='vehicles')state.combinations=[];}
        else {const value=d.values[+button.dataset.filterIndex];assign(key,values.includes(value)?values.filter(v=>v!==value):[...values,value]);}
        commit();
      }
      const district=event.target.closest('[data-remove-district]');
      if(district){state.kreise=state.kreise.filter(k=>k!==district.dataset.removeDistrict);commit();}
    });
    root.addEventListener('dblclick',event=>{
      const button=event.target.closest('[data-filter-index]');
      if(!button)return;
      event.preventDefault();
      const key=button.dataset.filterKey,d=dimensions.find(d=>d.key===key);
      assign(key,d.values.filter((_,i)=>i!==+button.dataset.filterIndex));
      commit();
    });
    window.createDateRangePicker({dates:DATES,index:INDEX,format:dateLabel,
      getRange:()=>({from:ctx.selectionScope().from,to:ctx.selectionScope().to}),
      onApply:(from,to)=>setRange(from,to)});
  }
  function syncControls() {
    root.querySelectorAll('[data-select-year]').forEach(b=>{const values=monthsOfYear(+b.dataset.selectYear),n=values.filter(m=>state.months.includes(m)).length;b.setAttribute('aria-pressed',n===12?'true':n?'mixed':'false');});
    root.querySelectorAll('[data-exact-month]').forEach(b=>b.setAttribute('aria-pressed',String(state.months.includes(+b.dataset.exactMonth))));
    root.querySelector('[data-clear-year-months]').setAttribute('aria-pressed',String(!state.months.length));

    root.querySelectorAll('[data-exact-vehicle]').forEach(button=>button.setAttribute('aria-pressed',exactVehicleStatus(state.combinations,+button.dataset.exactVehicle)));
    byId('vehicle-combination-status').textContent=state.combinations.length===1
      ? `Exact combination: ${ctx.combinationName(state.combinations[0])}`
      :state.combinations.length>1?`${state.combinations.length} exact combinations selected in the plots. Combine edits their combined modes as one new exact combination.`:'';
    syncIO();
    root.querySelectorAll('[data-filter-key]').forEach(button=>{
      const key=button.dataset.filterKey,values=selected(key,true),d=dimensions.find(d=>d.key===key);
      const constrainedTime=(key==='years')&&(state.months.length||state.time||state.from!==0||state.to!==DATES.length-1);
      const active=button.hasAttribute('data-filter-all') ? values.length===0 && !constrainedTime && !(key==='vehicles'&&state.combinations.length) : values.includes(d.values[+button.dataset.filterIndex]);
      button.setAttribute('aria-pressed',String(active));
    });
    byId('selected-districts').innerHTML=state.kreise.map(key=>`<button type="button" class="filter-chip" data-remove-district="${key}" aria-label="Remove district ${escape(ctx.kreisName(key))}">${escape(ctx.kreisName(key))}<span aria-hidden="true">×</span></button>`).join('');
  }
  function reset() {
    byId('district-search').value='';
    byId('district-search-message').textContent='';
    byId('date-dialog').close();
  }
  return {init,syncControls,reset,serialize,parseFilters};
}
