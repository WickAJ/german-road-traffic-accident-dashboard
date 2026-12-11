import {emptySelection,validSelection,hasSelection,effectiveSelections,snapshot,selectionAllowsDay} from './filter-groups.js';
export const emptyAdvanced=last=>({common:emptySelection(last),groups:[emptySelection(last)]});
export function validAdvanced(value,data){return value&&Object.keys(value).every(k=>['common','groups'].includes(k))&&validSelection(value.common,data)&&Array.isArray(value.groups)&&value.groups.length>0&&value.groups.length<=10&&value.groups.every(s=>validSelection(s,data));}
export function advancedGroups(value,last){const groups=value.groups.filter(s=>hasSelection(s,last));return groups.length?groups:[emptySelection(last)];}
export function advancedActive(value,last){return !!value&&(hasSelection(value.common,last)||value.groups.some(s=>hasSelection(s,last)));}
export function advancedAllowsDay(value,d,dates){return !value||(selectionAllowsDay(value.common,d,dates)&&advancedGroups(value,dates.length-1).some(s=>selectionAllowsDay(s,d,dates)));}
export function isolateLegacy(state,last,common){
  if(!state.filterGroupMode&&!hasSelection(common,last))return;
  state.advancedFilter={common:snapshot(common),groups:effectiveSelections(state,last).map(snapshot)};
  Object.assign(state,emptySelection(last));state.filterGroups=[];state.filterGroupMode=false;state.editingFilterGroup=null;state.groupOverview=false;
}
