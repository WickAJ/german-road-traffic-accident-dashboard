import {emptySelection,hasSelection} from './filter-groups.js';
import {emptyAdvanced,advancedActive} from './advanced-filter.js';
import {monthsOfYear,SHORT_MONTHS,FULL_MONTHS,toggleMonths} from './month-selection.js';
export const emptyCommon=()=>({region:null,kreis:null,surface:null,light:null,severity:null});
export function validCommon(value,data){
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!Object.keys(emptyCommon()).includes(k)))return false;
  const c={...emptyCommon(),...value};
  return (c.region===null||data.landNames.includes(c.region))&&(c.kreis===null||data.kreisKeys.includes(c.kreis))&&['surface','light'].every(k=>c[k]===null||[0,1,2].includes(c[k]))&&(c.severity===null||[1,2,3].includes(c.severity));
}
export function commonSelection(value,last){const s=emptySelection(last);if(value?.region)s.regions=[value.region];if(value?.kreis)s.kreise=[value.kreis];for(const k of ['surface','light','severity'])if(value?.[k]!=null)s.filters[k]=[value[k]];return s;}
export function createFilterEditor(ctx){
  const {state,DATA,DATES,LAST,ATTRIBUTES,byId,escape,commit}=ctx;
  let draft=null,active=0,dialog;
  let expanded={time:true,location:false,vehicles:false,combinations:false,categories:false};
  const target=()=>active==='common'?draft.common:draft.groups[active];
  const read=(s,key)=>key.split('.').reduce((v,k)=>v[k],s);
  const write=(s,key,value)=>{const path=key.split('.'),last=path.pop();let at=s;for(const k of path)at=at[k];at[last]=value;};
  const labels={regions:'Federal states',kreise:'Districts','cycles.month':'Recurring months','cycles.weekday':'Weekdays','cycles.hour':'Hours','filters.vehicles':'Vehicles involved','filters.surface':'Road surface','filters.light':'Light','filters.severity':'Severity',combinations:'Exact vehicle combinations'};
  function choices(key,values,names){return `<fieldset><legend>${labels[key]} <span>OR</span><button type="button" data-adv-clear="${key}" title="No restriction in this category">Any</button></legend><div class="adv-options">${values.map((v,i)=>`<button type="button" data-adv-key="${key}" data-adv-value="${escape(String(v))}" aria-pressed="${read(target(),key).includes(v)}">${escape(names[i])}</button>`).join('')}</div></fieldset>`;}
  function tabs(){byId('adv-tabs').innerHTML=`${draft.groups.length>1||hasSelection(draft.common,LAST)?`<button type="button" data-adv-tab="common" aria-pressed="${active==='common'}">Shared conditions</button>`:''}${draft.groups.map((g,i)=>`<button type="button" data-adv-tab="${i}" aria-pressed="${active===i}">${i?'OR · ':''}Group ${i+1}${hasSelection(g,LAST)?' •':''}</button>`).join('')}<button type="button" data-adv-action="add" ${draft.groups.length>=10?'disabled':''} title="Add another alternative. An accident only needs to match one group.">+ OR group</button>`;}
  function render(){
    const host=byId('adv-fields'),scrollTop=host.scrollTop;
    host.querySelectorAll('details[data-adv-section]').forEach(d=>expanded[d.dataset.advSection]=d.open);
    const s=target();tabs();
    byId('adv-fields').innerHTML=`<div class="adv-group-heading"><h3>${active==='common'?'Conditions for every group':'Group '+(active+1)}</h3><button type="button" data-adv-action="clear">Clear this selection</button>${active!=='common'?`<button type="button" data-adv-action="duplicate" ${draft.groups.length>=10?'disabled':''}>Duplicate</button><button type="button" data-adv-action="delete" ${draft.groups.length===1?'disabled':''}>Delete group</button>`:''}</div>
      <p class="adv-explanation">${active==='common'?'These conditions must match <strong>every group</strong>. For example, choose Dry here to keep all alternatives on dry roads.':'Choose what must match in this group. <strong>Different categories narrow the result (AND)</strong>; multiple values in one category are alternatives (OR).'}</p><p class="adv-hint">Click an option to select or remove it. Blue means selected. <strong>Any</strong> means no restriction.</p>
      <details data-adv-section="time"><summary>Time</summary><p>Click a year to select its row, a month heading to select its column across all years, or individual cells. Recurring months, weekdays, hours and the date range further narrow this selection.</p><div class="adv-date-range"><label>From<input type="date" data-adv-date="from" min="${DATES[0]}" max="${DATES[LAST]}" value="${DATES[s.from]}" required></label><label>To<input type="date" data-adv-date="to" min="${DATES[0]}" max="${DATES[LAST]}" value="${DATES[s.to]}" required></label><button type="button" data-adv-action="dates">All dates</button></div>
      ${s.time?`<p>Selected plot period: ${escape(s.time.label)} <button type="button" data-adv-action="period">Remove period</button></p>`:''}
      <fieldset><legend>Year / month <span>OR</span><button type="button" data-adv-clear="months" title="No restriction in this category">Any</button></legend><div class="adv-years"><div class="adv-month-columns"><span aria-hidden="true"></span>${SHORT_MONTHS.map((m,i)=>`<button type="button" data-adv-column="${i}" aria-label="Select ${FULL_MONTHS[i]} across all years" title="Toggle ${FULL_MONTHS[i]} across all years" aria-pressed="false">${m}</button>`).join('')}</div>${[2020,2021,2022,2023,2024,2025].map(y=>`<div><button type="button" data-adv-year="${y}" aria-pressed="${monthsOfYear(y).every(m=>s.months.includes(m))}">${y}</button>${SHORT_MONTHS.map((m,i)=>`<button type="button" aria-label="${FULL_MONTHS[i]} ${y}" data-adv-key="months" data-adv-value="${(y-2020)*12+i}" aria-pressed="${s.months.includes((y-2020)*12+i)}">${m}</button>`).join('')}</div>`).join('')}</div></fieldset>
      ${choices('cycles.month',Array.from({length:12},(_,i)=>i),FULL_MONTHS)}${choices('cycles.weekday',[0,1,2,3,4,5,6],['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])}${choices('cycles.hour',Array.from({length:24},(_,i)=>i),Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00'))}</details>
      <details data-adv-section="location"><summary>Location</summary><p>Federal states OR districts; combined with other categories using AND.</p>${choices('regions',DATA.landNames,DATA.landNames)}<label>Find districts<input type="search" id="adv-district-search" placeholder="Search by district name"></label><fieldset><legend>Districts <span>OR</span><button type="button" data-adv-clear="kreise" title="No restriction in this category">Any</button></legend><div class="adv-districts">${[...DATA.kreisKeys].sort((a,b)=>ctx.kreisName(a).localeCompare(ctx.kreisName(b))).map(k=>`<button type="button" data-adv-key="kreise" data-adv-value="${k}" aria-pressed="${s.kreise.includes(k)}">${escape(ctx.kreisName(k))}</button>`).join('')}</div></fieldset></details>
      <details data-adv-section="vehicles"><summary>Vehicles</summary><p>Involvement OR exact combinations. An exact combination excludes other vehicle types.</p>${choices('filters.vehicles',ATTRIBUTES.vehicles.values,ATTRIBUTES.vehicles.labels)}<details data-adv-section="combinations"><summary>Exact combinations</summary>${choices('combinations',Array.from({length:64},(_,i)=>i),Array.from({length:64},(_,i)=>ctx.combinationName(i)))}</details></details>
      <details data-adv-section="categories"><summary>Road, light & severity</summary>${['surface','light','severity'].map(k=>choices('filters.'+k,ATTRIBUTES[k].values,ATTRIBUTES[k].labels)).join('')}</details>`;
    host.querySelectorAll('details[data-adv-section]').forEach(d=>d.open=expanded[d.dataset.advSection]);
    refresh();host.scrollTop=scrollTop;
  }
  function refresh(){
    const s=target();dialog.querySelectorAll('[data-adv-key]').forEach(b=>{const key=b.dataset.advKey,v=['regions','kreise'].includes(key)?b.dataset.advValue:+b.dataset.advValue;b.setAttribute('aria-pressed',String(read(s,key).includes(v)));});
    dialog.querySelectorAll('[data-adv-year]').forEach(b=>{const n=monthsOfYear(+b.dataset.advYear).filter(m=>s.months.includes(m)).length;b.setAttribute('aria-pressed',n===12?'true':n?'mixed':'false');});
    dialog.querySelectorAll('[data-adv-column]').forEach(b=>{const values=Array.from({length:6},(_,y)=>y*12+(+b.dataset.advColumn)),n=values.filter(m=>s.months.includes(m)).length;b.setAttribute('aria-pressed',n===6?'true':n?'mixed':'false');});
    dialog.querySelectorAll('[data-adv-clear]').forEach(b=>b.setAttribute('aria-pressed',String(!read(s,b.dataset.advClear).length)));
    const groups=draft.groups.filter(g=>hasSelection(g,LAST));
    byId('adv-formula').textContent=`Normal filters AND [${hasSelection(draft.common,LAST)?'Common conditions AND ':''}(${groups.length?draft.groups.flatMap((g,i)=>hasSelection(g,LAST)?['Group '+(i+1)]:[]).join(' OR '):'Any accident'})]`;
    byId('adv-error').textContent='';
    byId('adv-group-help').textContent=draft.groups.length>1?'An accident can match any one group. Shared conditions apply to every group. Empty groups are ignored.':'One group is enough for most filters. Optional: use + OR group for alternatives, e.g. Wednesday in February 2020 OR Sunday in December 2024.';
    tabs();
  }
  function open(){draft=structuredClone(state.advancedFilter||emptyAdvanced(LAST));active=0;render();dialog.showModal();}
  function init(){
    dialog=document.createElement('dialog');dialog.id='advanced-dialog';dialog.className='advanced-dialog';dialog.setAttribute('aria-labelledby','adv-title');
    dialog.innerHTML=`<div class="adv-header"><div><h2 id="adv-title">Advanced filters</h2><p>1. Choose conditions below. 2. Add an OR group only if needed. 3. Apply to update the dashboard.</p></div><button type="button" data-adv-action="cancel" aria-label="Close advanced filters">×</button></div><nav id="adv-tabs" aria-label="Filter groups"></nav><p class="adv-group-help" id="adv-group-help"></p><div id="adv-fields"></div><footer><p class="adv-hint">Draft only until Apply. Normal sidebar filters will further narrow these results.</p><p id="adv-formula"></p><p id="adv-error" role="alert"></p><div><button type="button" data-adv-action="reset">Clear advanced draft</button><button type="button" data-adv-action="cancel">Cancel</button><button type="button" class="adv-apply" data-adv-action="apply">Apply</button></div></footer>`;document.body.append(dialog);
    byId('advanced-filters').addEventListener('click',open);
    dialog.addEventListener('click',e=>{
      const tab=e.target.closest('[data-adv-tab]');if(tab){if(!validDates())return;active=tab.dataset.advTab==='common'?'common':+tab.dataset.advTab;render();return;}
      const b=e.target.closest('[data-adv-key]');if(b){const key=b.dataset.advKey,v=['regions','kreise'].includes(key)?b.dataset.advValue:+b.dataset.advValue,list=read(target(),key);write(target(),key,list.includes(v)?list.filter(x=>x!==v):[...list,v]);refresh();return;}
      const column=e.target.closest('[data-adv-column]');if(column){toggleMonths(target(),Array.from({length:6},(_,y)=>y*12+(+column.dataset.advColumn)));refresh();return;}
      const year=e.target.closest('[data-adv-year]');if(year){toggleMonths(target(),monthsOfYear(+year.dataset.advYear));refresh();return;}
      const clear=e.target.closest('[data-adv-clear]');if(clear){write(target(),clear.dataset.advClear,[]);refresh();return;}
      const action=e.target.closest('[data-adv-action]')?.dataset.advAction;if(!action)return;
      if(action==='cancel'){dialog.close();return;}
      if(action==='apply'){if(!validDates())return;state.advancedFilter=advancedActive(draft,LAST)?structuredClone(draft):null;dialog.close();commit();return;}
      if(action==='dates'){target().from=0;target().to=LAST;render();return;}
      if(action==='period'){target().time=null;render();return;}
      if(action==='reset'){draft=emptyAdvanced(LAST);active=0;render();return;}
      if(action==='clear'){if(active==='common')draft.common=emptySelection(LAST);else draft.groups[active]=emptySelection(LAST);render();return;}
      if(!validDates())return;
      if(action==='add'&&draft.groups.length<10){draft.groups.push(emptySelection(LAST));active=draft.groups.length-1;}
      if(action==='duplicate'&&active!=='common'&&draft.groups.length<10){draft.groups.push(structuredClone(target()));active=draft.groups.length-1;}
      if(action==='delete'&&active!=='common'&&draft.groups.length>1){draft.groups.splice(active,1);active=Math.min(active,draft.groups.length-1);}
      render();
    });
    dialog.addEventListener('input',e=>{if(e.target.id==='adv-district-search'){const q=e.target.value.toLocaleLowerCase();dialog.querySelectorAll('.adv-districts button').forEach(b=>b.hidden=!b.textContent.toLocaleLowerCase().includes(q));}});
    dialog.addEventListener('change',e=>{if(e.target.dataset.advDate)validDates();});
  }
  function validDates(){const inputs=[...dialog.querySelectorAll('[data-adv-date]')],from=DATES.indexOf(inputs[0].value),to=DATES.indexOf(inputs[1].value);if(inputs.some(i=>!i.validity.valid)||from<0||to<from){byId('adv-error').textContent='Choose valid dataset dates with From on or before To.';return false;}target().from=from;target().to=to;return true;}
  function sync(){byId('filter-editor').hidden=true;byId('filter-group-mode').closest('label').hidden=true;byId('advanced-filters').textContent='Advanced Filter';byId('advanced-filters').setAttribute('aria-label',state.advancedFilter?'Advanced Filter — edit applied filter':'Advanced Filter');}
  return {init,sync,open};
}
