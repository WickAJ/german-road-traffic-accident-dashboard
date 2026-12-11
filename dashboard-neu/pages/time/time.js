/** Time page: event check and comparison lines. The calendar belongs to the shared header. */
import {createEventChart} from './event.js';
export function createTimePage(ctx) {
  const eventChart=createEventChart(ctx);
  const {state, current, groupName, vehicleMatch, ATTRIBUTES, LINE_COLORS, SOURCE, DATA, FILTER, createFilter, kreisName, MAX_LINES,
    byId, escape, commit,
    chooseSeries, drawTimeline}=ctx;
  const root=byId('time-page');

  // ---- Field definitions: the four attributes plus one combined "State / District" field ----
  // Place values: "s:<state name>" or "k:<district key>"; stored on a line as group.region / group.kreis.
  // Vehicle values:
  // - "" -> null (Any)
  // - "all:<bit>" -> {kind:'all', bit} (at least this mode, including combinations)
  // - "only:<bit>" -> {kind:'only', bit} (only this single mode)
  // - "pair:<a>:<b>" -> {kind:'pair', a, b} (pairwise with only these two modes, a < b)
  const opt=(value,label,current)=>`<option value="${escape(value)}"${String(current??'')===String(value)?' selected':''}>${escape(label)}</option>`;
  const districts=[...DATA.kreisKeys].sort((a,b)=>kreisName(a).localeCompare(kreisName(b)));
  const stateIndex=new Map(SOURCE.states.map((s,i)=>[s,i])), kreisIndex=new Map(DATA.kreisKeys.map((k,i)=>[k,i]));
  const vehAttr=ATTRIBUTES.vehicles;
  const vehiclePairs=[];
  for(let i=0;i<vehAttr.values.length;i++){
    for(let j=i+1;j<vehAttr.values.length;j++){
      const a=vehAttr.values[i], b=vehAttr.values[j];
      vehiclePairs.push({value:`pair:${a}:${b}`,label:`${vehAttr.labels[i]} + ${vehAttr.labels[j]}`,a,b});
    }
  }
  const vehicleValueOf=rule=>{
    if(rule===null||rule===undefined)return '';
    if(typeof rule==='number')return `all:${rule}`;
    if(rule.kind==='all')return `all:${rule.bit}`;
    if(rule.kind==='only')return `only:${rule.bit}`;
    if(rule.kind==='pair')return `pair:${rule.a}:${rule.b}`;
    return '';
  };
  const parseVehicleValue=raw=>{
    if(!raw)return null;
    const str=String(raw);
    if(str.startsWith('all:'))return {kind:'all',bit:+str.slice(4)};
    if(str.startsWith('only:'))return {kind:'only',bit:+str.slice(5)};
    if(str.startsWith('pair:')){
      const [,aStr,bStr]=str.split(':');
      const a=+aStr, b=+bStr;
      return a&&b&&a!==b?{kind:'pair',a,b}:null;
    }
    return +str||null;
  };
  const vehicleSelectOptions=currentVal=>{
    const sel=vehicleValueOf(currentVal);
    const allOpts=vehAttr.values.map((bit,i)=>opt(`all:${bit}`,`All ${vehAttr.labels[i]}`,sel)).join('');
    const onlyOpts=vehAttr.values.map((bit,i)=>opt(`only:${bit}`,`Only ${vehAttr.labels[i]}`,sel)).join('');
    const pairOpts=vehiclePairs.map(p=>opt(p.value,p.label,sel)).join('');
    return `<optgroup label="All accidents involving mode">${allOpts}</optgroup>`
      +`<optgroup label="Only this single mode">${onlyOpts}</optgroup>`
      +`<optgroup label="Pairwise combinations (only this two)">${pairOpts}</optgroup>`;
  };
  const sameVehicleRule=(a,b)=>vehicleValueOf(a)===vehicleValueOf(b);

  const FIELDS=[
    ...Object.keys(ATTRIBUTES).map(key=>{
      const attr=ATTRIBUTES[key];
      return {
        key,
        label:key==='vehicles'?'Vehicle':key==='light'?'Light':attr.name,
        options:key==='vehicles'
          ?currentVal=>vehicleSelectOptions(currentVal)
          :currentVal=>attr.values.map((v,j)=>opt(v,attr.labels[j],currentVal)).join('')
      };
    }),
    {key:'place',label:'State / District',
      options:currentVal=>`<optgroup label="States">${SOURCE.states.map(s=>opt('s:'+s,s,currentVal)).join('')}</optgroup>`
        +`<optgroup label="Districts">${districts.map(k=>opt('k:'+k,kreisName(k),currentVal)).join('')}</optgroup>`}
  ];
  const placeOf=group=>group.region?'s:'+group.region:group.kreis?'k:'+group.kreis:null;
  const valuesOf=group=>({...Object.fromEntries(Object.keys(ATTRIBUTES).map(k=>[k,k==='vehicles'?vehicleValueOf(group.vehicles):(group[k]??null)])),place:placeOf(group)});
  /** Writes one field value into a line. */
  function setValue(group,key,raw) {
    raw=raw==null?'':String(raw);
    if(key==='place') {
      group.region=raw.startsWith('s:')?raw.slice(2):null;
      group.kreis=raw.startsWith('k:')?raw.slice(2):null;
    } else if(key==='vehicles') {
      group.vehicles=parseVehicleValue(raw);
    } else group[key]=raw===''?null:+raw;
  }
  /** Readable text colour (dark or white) on a line's background colour. */
  function textOn(hex) {
    const n=parseInt(hex.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;
    return 0.299*r+0.587*g+0.114*b>160?'#1d2430':'#ffffff';
  }

  // ---- Which values do not contradict the global filters? ----
  // A value is selectable if at least one accident passes all global filters (time filters ignored) and has it.
  let feasCache=null, feasKey=null;
  function feasible() {
    const key=JSON.stringify([state.filters,state.regions,state.kreise,state.cycles,state.combinations,state.special,state.filterGroups,state.editingFilterGroup,state.from,state.to,state.commonFilters]);
    if(feasCache&&feasKey===key)return feasCache;
    const filter=createFilter(), KEEP=~(FILTER.YEARS|FILTER.TIME|FILTER.MONTH);
    const {vehicles,light,severity,surface,land,kreis}=DATA;
    const f={vehicles:0,onlyVehicles:0,pairMasks:new Set(),light:0,severity:0,surface:0,lands:new Uint8Array(SOURCE.states.length),kreise:new Uint8Array(DATA.kreisKeys.length)};
    for(let i=filter.start;i<filter.end;i++) {
      if(!filter.matches(i,KEEP))continue;
      const m=vehicles[i];
      f.vehicles|=m;
      if(m>0&&(m&(m-1))===0)f.onlyVehicles|=m;
      if(m>0&&(m&(m-1))!==0)f.pairMasks.add(m);
      f.light|=1<<light[i];f.severity|=1<<severity[i];f.surface|=1<<surface[i];
      f.lands[land[i]]=1;f.kreise[kreis[i]]=1;
    }
    feasKey=key;feasCache=f;
    return f;
  }
  function allowed(key,raw) {
    if(raw===null||raw===undefined||raw==='')return true;
    const f=feasible();
    if(key==='vehicles'){
      const rule=typeof raw==='object'?raw:parseVehicleValue(raw);
      if(!rule)return true;
      if(rule.kind==='all')return !!(f.vehicles&rule.bit);
      if(rule.kind==='only')return !!(f.onlyVehicles&rule.bit);
      if(rule.kind==='pair')return f.pairMasks.has(rule.a|rule.b);
      return vehicleMatch(f.vehicles,rule);
    }
    if(key==='place') {
      raw=String(raw);
      return raw.startsWith('s:')?!!f.lands[stateIndex.get(raw.slice(2))]:!!f.kreise[kreisIndex.get(raw.slice(2))];
    }
    return !!((f[key]>>+raw)&1);   // light, severity, surface
  }
  const contradicts=group=>{const v=valuesOf(group);return FIELDS.some(f=>!allowed(f.key,v[f.key]));};

  // ---- The selection boxes: parameters of the next line, or of the line being edited ----
  const draft=Object.fromEntries(FIELDS.map(f=>[f.key,null]));
  let editing=null;      // index of the line loaded into the boxes, or null
  let presetKey=null;    // last global-filter selection the boxes were preset from
  let wasOnPage=false, noteTimer=null;

  function setupBuilder() {
    const selects=FIELDS.map(f=>
      `<label class="group-field"><span>${escape(f.label)}</span><select data-draft-key="${f.key}" aria-label="${escape(f.label)}">`
      +`<option value="">Any</option>${f.options(null)}</select></label>`).join('');
    byId('comparison-builder').innerHTML=`<div class="line-builder"><div class="line-row">${selects}`
      +`<div class="line-add"><button type="button" class="group-add" data-add-line aria-label="Add line to chart" data-tooltip="Add line to chart">+</button>`
      +`<button type="button" class="group-add line-done" data-done-line hidden aria-label="Finish editing" data-tooltip="Finish editing">✓</button>`
      +`<span class="line-count" id="line-count" aria-live="polite"></span></div>`
      +`</div><div class="line-chips" id="line-chips"></div><p class="line-note" id="line-note" role="status" hidden></p></div>`;
  }

  /** Small message under the boxes: editing hint, or a temporary notice. */
  function updateNote() {
    const note=byId('line-note');if(!note)return;
    const text=editing!==null?`Editing line ${editing+1} – changes apply immediately. Press ✓ when done.`:'';
    note.textContent=text;note.hidden=!text;
  }
  function showNote(text,ms) {
    const note=byId('line-note');if(!note)return;
    note.textContent=text;note.hidden=false;
    clearTimeout(noteTimer);noteTimer=setTimeout(updateNote,ms);
  }

  // Not editing: the boxes take the global filters (a field takes the value if exactly one is selected, else "Any").
  function presetFromFilters() {
    const preset=Object.fromEntries(Object.keys(ATTRIBUTES).map(k=>{
      if(k==='vehicles')return [k,state.filters.vehicles.length===1?`all:${state.filters.vehicles[0]}`:null];
      return [k,state.filters[k].length===1?state.filters[k][0]:null];
    }));
    preset.place=state.kreise.length===1?'k:'+state.kreise[0]
      :state.regions.length===1&&!state.kreise.length?'s:'+state.regions[0]:null;
    return preset;
  }

  function syncControls() {
    eventChart.syncControls();
    const on=state.page==='time';
    // Returning to this page always starts from the current global filters.
    if(on&&!wasOnPage){editing=null;presetKey=null;}
    wasOnPage=on;
    if(!on)return;
    if(editing!==null&&!state.groups[editing]){editing=null;presetKey=null;}
    const key=JSON.stringify([state.filters,state.regions,state.kreise]);
    if(editing===null) {
      if(key!==presetKey){presetKey=key;Object.assign(draft,presetFromFilters());}
      for(const f of FIELDS)if(!allowed(f.key,draft[f.key]))draft[f.key]=null;
    }
    // Values that contradict the global filters cannot be chosen.
    root.querySelectorAll('select[data-draft-key]').forEach(s=>{
      const k=s.dataset.draftKey;
      for(const o of s.options)if(o.value!=='')o.disabled=!allowed(k,o.value);
      s.value=draft[k]??'';
    });
    const add=root.querySelector('[data-add-line]'), done=root.querySelector('[data-done-line]');
    if(add){add.hidden=editing!==null;add.classList.toggle('is-limit',state.groups.length>=MAX_LINES);}
    if(done)done.hidden=editing===null;
    const count=byId('line-count');if(count)count.textContent=`${state.groups.length}/${MAX_LINES}`;
    updateNote();
  }

  function init() {
    setupBuilder();
    eventChart.init();
    root.addEventListener('change',event=>{
      const sel=event.target.closest('select[data-draft-key]');if(!sel)return;
      const key=sel.dataset.draftKey;
      draft[key]=sel.value===''?null:sel.value;
      if(editing!==null) {   // editing: the line changes right away
        const group=state.groups[editing];
        if(group){setValue(group,key,sel.value);commit();}
      }
    });
    root.addEventListener('click',event=>{
      if(event.target.closest('[data-add-line]')) {
        if(state.groups.length>=MAX_LINES){showNote(`You can add at most ${MAX_LINES} lines. Remove one to add another.`,4000);return;}
        const group={};
        for(const f of FIELDS)setValue(group,f.key,draft[f.key]);
        const keys=[...Object.keys(ATTRIBUTES),'region','kreis'];
        if(state.groups.some(g=>keys.every(k=>k==='vehicles'?sameVehicleRule(g.vehicles,group.vehicles):(g[k]??null)===(group[k]??null)))){showNote('This line is already in the chart.',3000);return;}
        state.groups.push({...Object.fromEntries(keys.map(k=>[k,null])),...group});
        commit();return;
      }
      if(event.target.closest('[data-done-line]')) {editing=null;presetKey=null;render();return;}
      const edit=event.target.closest('[data-edit-line]');
      if(edit) {   // gear: load the line into the boxes; pressing it again returns to a new line
        const i=+edit.dataset.editLine;
        if(editing===i){editing=null;presetKey=null;}
        else{editing=i;Object.assign(draft,valuesOf(state.groups[i]));}
        render();return;
      }
      const remove=event.target.closest('[data-remove-line]');
      if(remove) {
        const i=+remove.dataset.removeLine;
        if(editing===i){editing=null;presetKey=null;}else if(editing!==null&&editing>i)editing--;
        state.groups.splice(i,1);commit();return;
      }
      const series=event.target.closest('[data-series-mode]');
      if(series)chooseSeries(series.dataset.seriesMode,+series.dataset.seriesIndex);
    });
    root.addEventListener('keydown',event=>{
      if(!['Enter',' '].includes(event.key))return;
      if(event.target.matches('[data-series-mode]')&&event.target.tagName.toLowerCase()!=='button') {
        event.preventDefault();chooseSeries(event.target.dataset.seriesMode,+event.target.dataset.seriesIndex);
      }
    });
  }

  function render() {
    syncControls();
    // Lines sit right of the selection boxes, filled with their line's colour; shaded if they contradict the global filters.
    byId('line-chips').innerHTML=state.groups.map((group,i)=>{
      const color=LINE_COLORS[i], name=escape(groupName(group)), conflict=contradicts(group), current=editing===i;
      return `<span class="line-chip${conflict?' is-conflict':''}${current?' is-editing':''}" `
        +`style="background:${color};border-color:${color};color:${textOn(color)}"`
        +`${conflict?' data-tooltip="Contradicts the global filters – line hidden"':''}>`
        +`<span class="line-chip-name">${name}</span>`
        +`<button type="button" class="line-chip-btn" data-edit-line="${i}" aria-pressed="${current}" aria-label="Edit line ${i+1}" data-tooltip="Edit this line">\u2699\uFE0E</button>`
        +`<button type="button" class="line-chip-btn" data-remove-line="${i}" aria-label="Remove line ${i+1}" data-tooltip="Remove this line">×</button></span>`;
    }).join('');
    const legend=byId('groups-legend');if(legend)legend.innerHTML='';
    // Lines that contradict a global filter are not drawn (the chart reads this flag).
    current.groupTrend?.series.forEach((series,i)=>{series.hidden=!!state.groups[i]&&contradicts(state.groups[i]);});
    drawTimeline('groups');
    eventChart.render();
  }
  return {init,syncControls,render};
}