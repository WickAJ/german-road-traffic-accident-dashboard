import {toggleMonths} from './month-selection.js';
/** OR of complete selections. The sidebar edits one selection; chart settings are never copied. */
export const SELECTION_KEYS=['from','to','time','years','months','cycles','regions','kreise','filters','combinations','special'];
export const MAX_FILTER_GROUPS=10;
export const snapshot=s=>structuredClone(Object.fromEntries(SELECTION_KEYS.map(k=>[k,s[k]])));
export function emptySelection(last){return {from:0,to:last,time:null,years:[],months:[],cycles:{weekday:[],month:[],hour:[]},regions:[],kreise:[],filters:{light:[],severity:[],surface:[],vehicles:[]},combinations:[],special:[]};}
export function hasSelection(s,last){return s.from!==0||s.to!==last||!!s.time||['years','months','regions','kreise','combinations','special'].some(k=>s[k]?.length)||Object.values(s.filters).some(v=>v.length)||Object.values(s.cycles).some(v=>v.length);}
/** Validate browser-local snapshots before they reach the counting engine. */
export function validSelection(s,data){
  const list=(a,test)=>Array.isArray(a)&&a.every(test),int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max,last=data.dates.length-1;
  return !!s&&int(s.from,0,last)&&int(s.to,s.from,last)
    &&(s.time===null||(s.time&&int(s.time.start,0,last)&&int(s.time.end,s.time.start,last)&&typeof s.time.label==='string'))
    &&list(s.years,v=>int(v,+data.dates[0].slice(0,4),+data.dates.at(-1).slice(0,4)))&&list(s.months,v=>int(v,0,71))
    &&list(s.regions,v=>data.landNames.includes(v))&&list(s.kreise,v=>data.kreisKeys.includes(v))
    &&list(s.combinations,v=>int(v,0,63))&&list(s.special,v=>typeof v==='string')
    &&s.cycles&&Object.entries({month:11,weekday:6,hour:23}).every(([k,max])=>list(s.cycles[k],v=>int(v,0,max)))
    &&s.filters&&Object.entries({light:[0,1,2],surface:[0,1,2],severity:[1,2,3],vehicles:[1,2,4,8,16,32]}).every(([k,values])=>list(s.filters[k],v=>values.includes(v)));
}
export function setGroupMode(state,enabled){
  state.filterGroupMode=enabled;state.groupOverview=false;
  if(!enabled){state.filterGroups=[];state.editingFilterGroup=null;}
}
export function effectiveSelections(state,last){
  if(state.filterGroupMode===false)return [state];
  const groups=(state.filterGroups||[]).filter((_,i)=>i!==state.editingFilterGroup).filter(s=>hasSelection(s,last));
  if(hasSelection(state,last)||!groups.length)groups.push(state);
  return groups;
}
export function saveSelection(state,last){
  if(hasSelection(state,last)){
    if(Number.isInteger(state.editingFilterGroup))state.filterGroups[state.editingFilterGroup]=snapshot(state);
    else {if(state.filterGroups.length>=MAX_FILTER_GROUPS)return false;state.filterGroups.push(snapshot(state));}
  }
  state.filterGroupMode=true;state.editingFilterGroup=null;state.groupOverview=true;Object.assign(state,emptySelection(last));return true;
}
export function saveAndNew(state,last){
  if(state.groupOverview&&state.filterGroups.length<MAX_FILTER_GROUPS){state.groupOverview=false;Object.assign(state,emptySelection(last));return true;}
  state.groupOverview=false;
  if(!hasSelection(state,last))return false;
  if(Number.isInteger(state.editingFilterGroup))state.filterGroups[state.editingFilterGroup]=snapshot(state);
  else {if(state.filterGroups.length>=MAX_FILTER_GROUPS)return false;state.filterGroups.push(snapshot(state));}
  if(state.filterGroups.length>=MAX_FILTER_GROUPS){state.editingFilterGroup=state.filterGroups.length-1;Object.assign(state,snapshot(state.filterGroups[state.editingFilterGroup]));return true;}
  state.editingFilterGroup=null;Object.assign(state,emptySelection(last));return true;
}
export function editSelection(state,index,last){
  if(index===state.editingFilterGroup)return;
  state.groupOverview=false;
  if(Number.isInteger(state.editingFilterGroup))state.filterGroups[state.editingFilterGroup]=snapshot(state);
  else if(hasSelection(state,last)){
    if(state.filterGroups.length>=MAX_FILTER_GROUPS)return;
    state.filterGroups.push(snapshot(state));
  }
  state.editingFilterGroup=index;Object.assign(state,snapshot(state.filterGroups[index]));
}
export function removeSelection(state,index,last){
  state.filterGroups.splice(index,1);
  if(state.editingFilterGroup===index){state.editingFilterGroup=null;Object.assign(state,emptySelection(last));}
  else if(state.editingFilterGroup>index)state.editingFilterGroup--;
}
/** Date predicate for axes/denominators; category predicates remain accident-specific. */
export function selectionAllowsDay(s,day,dates,{years=true,weekday=true}={}){
  const date=dates[day],year=+date.slice(0,4),month=+date.slice(5,7)-1,mi=(year-+dates[0].slice(0,4))*12+month;
  return day>=s.from&&day<=s.to&&(!s.time||(day>=s.time.start&&day<=s.time.end))
    &&(!years||!s.years.length||s.years.includes(year))&&(!s.months.length||s.months.includes(mi))
    &&(!s.cycles.month.length||s.cycles.month.includes(month))
    &&(!weekday||!s.cycles.weekday.length||s.cycles.weekday.includes((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
}
export function selectionScope(s,dates){
  const days=[];for(let d=0;d<dates.length;d++)if(selectionAllowsDay(s,d,dates,{weekday:false}))days.push(d);
  const firstYear=+dates[0].slice(0,4),months=[...new Set(days.map(d=>(+dates[d].slice(0,4)-firstYear)*12+(+dates[d].slice(5,7)-1)))];
  return {from:days[0]??s.from,to:days.at(-1)??s.to,months,empty:!days.length};
}
export function tokenCategory(t){
  const key=['region','kreis'].includes(t.kind)?'location':['vehicles','combination'].includes(t.kind)?'vehicles':t.kind==='cycle'?t.key:t.kind;
  const names={advanced:'Advanced',location:'Location',vehicles:'Vehicles',yearMonths:'Year / month',month:'Months',weekday:'Weekdays',hour:'Hours',surface:'Road surface',light:'Light',severity:'Severity',range:'Current period',time:'Selected period',year:'Years'};
  return {key,label:names[key]||key};
}
export function createFilterGroupUI(ctx){
  const {state,LAST,byId,commit,tokens,removeToken,escape}=ctx;
  function categoryBoxes(host,chips,editable){
    const categories=new Map();
    for(const t of chips){const {key,label}=tokenCategory(t);if(!categories.has(key))categories.set(key,{label,tokens:[]});categories.get(key).tokens.push(t);}
    for(const [key,category]of categories){
      const box=document.createElement('section');box.className='active-filter-category';box.dataset.category=key;
      const heading=document.createElement('div');heading.className='filter-category-title';heading.textContent=category.label;box.append(heading);
      const values=document.createElement('div');values.className='filter-category-values';
      category.tokens.forEach((token,i)=>{if(i){const or=document.createElement('span');or.className='filter-category-or';or.textContent='OR';values.append(or);}
        if(token.kind==='advanced'&&editable){const wrap=document.createElement('span');wrap.className='advanced-token';const edit=document.createElement('button');edit.type='button';edit.textContent='Advanced';edit.setAttribute('aria-label','Edit advanced filter');edit.addEventListener('click',()=>ctx.openAdvanced());const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove advanced filter');remove.addEventListener('click',()=>removeToken(token));wrap.append(edit,remove);values.append(wrap);return;}
        const chip=document.createElement(editable?'button':'span');chip.className='filter-chip';chip.textContent=token.label+(editable?' ×':'');
        if(editable){chip.type='button';chip.setAttribute('aria-label',`Remove filter: ${token.label}`);chip.addEventListener('click',()=>removeToken(token));}values.append(chip);
      });box.append(values);host.append(box);
    }
  }
  function render(){
    const host=byId('filter-chips');host.replaceChildren();
    const mode=byId('filter-group-mode');mode.checked=!!state.filterGroupMode;
    host.classList.toggle('plain-filter-list',!state.filterGroupMode);
    if(!state.filterGroupMode){
      byId('filter-group-shortcuts').replaceChildren();byId('filter-group-shortcuts').hidden=true;
      categoryBoxes(host,tokens(),true);
      return;
    }
    const active=state.editingFilterGroup,groups=state.filterGroups;
    const compact=byId('filter-group-shortcuts');compact.replaceChildren();
    const entries=groups.map((_,i)=>({index:i,editing:i===active}));
    if(active===null&&!state.groupOverview&&groups.length<MAX_FILTER_GROUPS)entries.push({index:groups.length,editing:true,draft:true});
    for(const entry of entries){
      const wrap=document.createElement('span');wrap.className='filter-group-shortcut'+(entry.editing?' is-editing':'');
      const title=`Group ${entry.index+1}${entry.draft?' (new)':''}`;
      wrap.innerHTML=`<button type="button" ${entry.draft?'data-group-draft':`data-group-edit="${entry.index}"`} aria-label="Edit ${title.toLowerCase()}" aria-pressed="${entry.editing}" title="${title}">${entry.index+1}</button><button type="button" class="filter-group-shortcut-delete" ${entry.draft?'data-group-clear':`data-group-delete="${entry.index}"`} aria-label="Delete ${title.toLowerCase()}" title="Delete ${title.toLowerCase()}">×</button>`;
      compact.append(wrap);
    }
    const add=document.createElement('button');add.type='button';add.className='filter-group-quick-add';add.dataset.groupAdd='';add.textContent='+';add.setAttribute('aria-label','Save group and add another');add.title='Save current selection and start another group';add.disabled=(!hasSelection(state,LAST)&&!state.groupOverview)||groups.length>=MAX_FILTER_GROUPS;compact.append(add);
    if(!state.groupOverview){const save=document.createElement('button');save.type='button';save.dataset.groupSave='';save.className='filter-group-save';save.textContent='Save';save.disabled=!hasSelection(state,LAST);compact.append(save);}
    compact.hidden=byId('toggle-active-filters').getAttribute('aria-expanded')==='true';
    function card(s,index,editing,isDraft=false){
      const el=document.createElement('section');el.className='filter-group-card'+(editing?' is-editing':'');
      const title=isDraft?(groups.length?'New group':'Current group'):`Group ${index+1}`;
      const chips=tokens(s);
      el.innerHTML=`<div class="filter-group-heading"><strong>${title}</strong>${editing?'<span class="filter-group-badge">Editing</span>':`<button type="button" data-group-edit="${index}" aria-label="Edit group ${index+1}" ${active===null&&hasSelection(state,LAST)&&groups.length>=MAX_FILTER_GROUPS?'disabled title="Delete a saved group before switching; your current selection is preserved"':''}>Edit</button>`}${!isDraft?`<button type="button" data-group-delete="${index}" aria-label="Delete group ${index+1}">×</button>`:''}</div>`;
      const body=document.createElement('div');body.className='filter-group-values';
      categoryBoxes(body,chips,editing);
      if(!editing&&!chips.length)body.textContent='Empty group — not included';
      if(editing&&!chips.length)body.textContent=groups.length?'Choose filters below. This empty group is not included.':'Choose filters below or in a plot.';
      el.append(body);host.append(el);
    }
    groups.forEach((g,i)=>{if(i){const or=document.createElement('div');or.className='filter-group-or';or.textContent='OR';host.append(or);}card(i===active?state:g,i,i===active);});
    if(active===null&&!state.groupOverview){if(groups.length){const or=document.createElement('div');or.className='filter-group-or';or.textContent=hasSelection(state,LAST)?'OR':'Next group';host.append(or);}card(state,groups.length,true,true);}
    const footer=document.createElement('div');footer.className='filter-group-footer';
    footer.innerHTML=`${state.groupOverview?'<p role="status">All groups selected. Choose a group to edit, or + to start another.</p>':`<button type="button" data-group-save ${!hasSelection(state,LAST)?'disabled':''}>Save</button>`}<button type="button" data-group-add aria-label="Save group and add another" ${(!hasSelection(state,LAST)&&!state.groupOverview)||groups.length>=MAX_FILTER_GROUPS?'disabled':''}>＋ Save & add group</button><p>Within each group: AND between categories, OR within a category. Groups are joined with OR.</p>${groups.length>=MAX_FILTER_GROUPS?'<p>Maximum of 10 groups reached. Delete a group to add another.</p>':''}`;host.append(footer);
  }
  function init(){byId('filter-group-mode').addEventListener('change',e=>{setGroupMode(state,e.target.checked);commit();});for(const id of ['filter-chips','filter-group-shortcuts'])byId(id).addEventListener('click',e=>{
    if(e.target.closest('[data-group-clear]')){Object.assign(state,emptySelection(LAST));commit();}
    if(e.target.closest('[data-group-save]')){saveSelection(state,LAST);commit();}
    if(e.target.closest('[data-group-add]')){saveAndNew(state,LAST);commit();}
    const edit=e.target.closest('[data-group-edit]');if(edit){editSelection(state,+edit.dataset.groupEdit,LAST);commit();}
    const del=e.target.closest('[data-group-delete]');if(del){removeSelection(state,+del.dataset.groupDelete,LAST);commit();}
  });}
  return {init,render};
}

/** Highlights show the union when saved or when the next draft is still empty. */
export function visibleSelections(state,last){return state.filterGroupMode&&(state.groupOverview||!hasSelection(state,last))?effectiveSelections(state,last):[state];}
const readPath=(s,key)=>key.split('.').reduce((o,k)=>o[k],s);
const writePath=(s,key,value)=>{const parts=key.split('.'),last=parts.pop();let o=s;for(const k of parts)o=o[k];o[last]=structuredClone(value);};
/** Compound plot marks are complete alternatives, never a Cartesian product of their dimensions. */
export function togglePlotPatch(state,patch,last){
  const keys=Object.keys(patch),eq=(s)=>keys.every(k=>JSON.stringify(readPath(s,k))===JSON.stringify(patch[k]));
  const base=snapshot(state.groupOverview?state.filterGroups[0]||state:state);
  const next=structuredClone(base);for(const k of keys)writePath(next,k,patch[k]);
  if(state.groupOverview){
    const found=state.filterGroups.findIndex(eq);
    if(found>=0)state.filterGroups.splice(found,1);
    else {if(state.filterGroups.length>=MAX_FILTER_GROUPS)return false;state.filterGroups.push(next);}
    Object.assign(state,emptySelection(last));return true;
  }
  if(eq(state)){for(const k of keys)writePath(state,k,readPath(emptySelection(last),k));return true;}
  const occupied=keys.some(k=>{const v=readPath(base,k);return Array.isArray(v)?v.length:v!==null;});
  const changed=keys.filter(k=>JSON.stringify(readPath(base,k))!==JSON.stringify(patch[k]));
  if(occupied&&changed.length===1&&Array.isArray(patch[changed[0]])&&readPath(base,changed[0]).length){
    const k=changed[0],previous=readPath(base,k),removing=patch[k].length&&patch[k].every(v=>previous.includes(v));writePath(state,k,removing?previous.filter(v=>!patch[k].includes(v)):[...new Set([...previous,...patch[k]])]);return true;
  }
  if(occupied){
    const existing=(state.filterGroups||[]).filter((_,i)=>i!==state.editingFilterGroup);
    if(existing.length+2>MAX_FILTER_GROUPS)return false;
    state.filterGroups=[...existing,base,next];state.filterGroupMode=true;state.groupOverview=true;state.editingFilterGroup=null;Object.assign(state,emptySelection(last));
  }else Object.assign(state,next);
  return true;
}
/** Month-year cells on separate rows and columns require visible OR groups. */
export function toggleMonthCells(state,months,last){toggleMonths(state,months);return true;}
