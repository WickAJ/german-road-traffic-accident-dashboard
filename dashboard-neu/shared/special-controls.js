import {SPECIAL_EVENTS,SPECIAL_GROUPS,SPECIAL_BY_ID,SOURCES} from './special-events.js';

export function createSpecialControls({state,current,commit,escape}) {
 let root;
 const available=group=>SPECIAL_EVENTS.filter(e=>e.group===group&&!e.disabled).map(e=>e.id);
 const date=d=>d.split('-').reverse().join('.');
 const sourceLink=id=>{const [label,url]=SOURCES[id];return `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>`;};
 function init(host){
  root=host;
  root.innerHTML=`<details class="filter-section special-section" open><summary>Special filters</summary><div class="filter-section-body">
   <p class="filter-hint">Select one or more events. Events combine with OR; all regular filters still apply. Click to toggle; double-click for all other options in the group.</p>
   <p class="filter-hint special-status" role="status"></p>
   ${SPECIAL_GROUPS.map(group=>`<fieldset class="filter-options"><legend><span>${escape(group.label)}</span><button type="button" class="filter-option filter-all" data-special-all="${group.id}" aria-label="Select all ${escape(group.label.toLowerCase())}">All</button></legend><div class="filter-option-values">${SPECIAL_EVENTS.filter(e=>e.group===group.id).map(event=>`<button type="button" class="filter-option" data-special="${event.id}" ${event.disabled?'disabled title="No accident data for 2026"':''}>${escape(event.label)}</button>`).join('')}</div><p class="filter-hint">${escape(group.hint)}</p></fieldset>`).join('')}
   <details class="special-provenance"><summary>Dates & official sources</summary><p class="filter-hint">Coverage: 2020–2025. Dates include both endpoints. Calendar selection does not establish a cause of an accident.</p>
   ${SPECIAL_EVENTS.filter(e=>!e.disabled).map(event=>`<details class="special-event-dates"><summary>${escape(event.group==='summer'?'Summer · '+event.label:event.label)}</summary><ul>${[...new Set(event.ranges.map(r=>`${date(r.from)}${r.to!==r.from?' – '+date(r.to):''}`))].map(d=>`<li>${d}</li>`).join('')}</ul>${event.sources.map(id=>sourceLink(id)).join('')}${event.id==='silvester'?'<p class="filter-hint">Calendar definition: 31 December each year.</p>':''}</details>`).join('')}
   </details></div></details>`;
  root.addEventListener('click',event=>{
   const button=event.target.closest('[data-special], [data-special-all]');if(!button||button.disabled)return;
   if(button.dataset.specialAll){
    const ids=available(button.dataset.specialAll),all=ids.every(id=>state.special.includes(id));
    state.special=all?state.special.filter(id=>!ids.includes(id)):[...new Set([...state.special,...ids])];
   }else{const id=button.dataset.special;state.special=state.special.includes(id)?state.special.filter(v=>v!==id):[...state.special,id];}
   commit();
  });
  root.addEventListener('dblclick',event=>{
   const button=event.target.closest('[data-special]');if(!button||button.disabled)return;
   event.preventDefault();const id=button.dataset.special,ids=available(SPECIAL_BY_ID.get(id).group);
   state.special=[...state.special.filter(v=>!ids.includes(v)),...ids.filter(v=>v!==id)];commit();
  });
 }
 function sync(){
  root.querySelectorAll('[data-special]').forEach(button=>button.setAttribute('aria-pressed',String(state.special.includes(button.dataset.special))));
  root.querySelectorAll('[data-special-all]').forEach(button=>button.setAttribute('aria-pressed',String(available(button.dataset.specialAll).every(id=>state.special.includes(id)))));
  root.querySelector('.special-status').textContent=state.special.length?(current.total?'Special filters active · remove them using the chips above.':'No accidents match these events and the current filters. Check the selected years, period and location.'):'No special filter selected.';
 }
 return {init,sync};
}
