import assert from 'node:assert/strict';
import {monthsOfYear,monthChips,migrateYears} from '../shared/month-selection.js';
import {createFilter,FILTER} from '../shared/data.js';
import {saveSelection,toggleMonthCells,togglePlotPatch,visibleSelections,setGroupMode,emptySelection,snapshot,hasSelection,effectiveSelections,saveAndNew,editSelection,removeSelection,selectionScope,validSelection} from '../shared/filter-groups.js';
const dates=Array.from({length:2192},(_,d)=>new Date(Date.UTC(2020,0,1+d)).toISOString().slice(0,10));
const n=dates.length;
const data={dates,monthByDay:dates.map(d=>(+d.slice(0,4)-2020)*12+(+d.slice(5,7)-1)),dayStart:Array.from({length:n+1},(_,i)=>i),day:Array.from({length:n},(_,i)=>i),landNames:['A','B'],kreisKeys:['01','02'],regions:{kreise:{land:[0,1]}},land:dates.map((_,i)=>i%2),kreis:dates.map((_,i)=>i%2),vehicles:dates.map((_,i)=>i%2?3:1),light:dates.map((_,i)=>i%3),severity:dates.map((_,i)=>i%3+1),surface:dates.map((_,i)=>i%2),hour:dates.map((_,i)=>i%24),weekday:dates.map(d=>(new Date(d+'T00:00:00Z').getUTCDay()+6)%7)};
const fresh=()=>({...emptySelection(n-1),filterGroups:[],editingFilterGroup:null,mapMode:'scatter',groups:[{test:'chart setting'}]});
const count=s=>{const f=createFilter(data,s);return Array.from({length:n},(_,i)=>i).filter(i=>f.matches(i));};
let s=fresh();assert.equal(count(s).length,n);
s.years=[2020];s.cycles.month=[1];s.cycles.weekday=[2];s.filters.surface=[0];
const first=snapshot(s);assert.ok(validSelection(first,data));assert.ok(saveAndNew(s,n-1));
assert.equal(s.mapMode,'scatter');assert.equal(s.groups.length,1);
assert.equal(hasSelection(s,n-1),false);assert.equal(saveAndNew(s,n-1),false);
assert.deepEqual(count(s),count({...fresh(),...first})); // empty pending group must not select everything
s.years=[2024];s.cycles.month=[11];s.cycles.weekday=[6];s.filters.surface=[0];
const second=snapshot(s);
const expected=dates.flatMap((date,i)=>((date.startsWith('2020-02')&&data.weekday[i]===2)||(date.startsWith('2024-12')&&data.weekday[i]===6))&&data.surface[i]===0?[i]:[]);
assert.deepEqual(count(s),expected);
saveAndNew(s,n-1);assert.deepEqual(count(s),expected);
editSelection(s,0,n-1);s.filters.surface=[];assert.equal(s.filterGroups.length,2);
assert.deepEqual(count(s),[...new Set([...count({...fresh(),...first,filters:{...first.filters,surface:[]}}),...count({...fresh(),...second})])].sort((a,b)=>a-b));
saveAndNew(s,n-1);assert.equal(s.filterGroups.length,2); // editing replaces, not duplicates
editSelection(s,1,n-1);removeSelection(s,0,n-1);assert.equal(s.editingFilterGroup,0);removeSelection(s,0,n-1);assert.equal(s.editingFilterGroup,null);assert.equal(count(s).length,n);
// Overlap counted only once, including a live duplicate group.
s=fresh();s.years=[2024];saveAndNew(s,n-1);s.years=[2024];assert.equal(count(s).length,366);
// Disjoint calendar ranges remain local to each branch, including facets.
s=fresh();s.from=0;s.to=3;s.filters.light=[0];saveAndNew(s,n-1);s.from=10;s.to=13;s.filters.surface=[1];
assert.deepEqual(count(s),[0,3,11,13]);let f=createFilter(data,s);
assert.equal(f.matches(5,~FILTER.LIGHT),false);assert.equal(f.matches(1,~FILTER.LIGHT),true);
// Never combine partial matches from separate branches into an accidental match.
s=fresh();s.filters.light=[0];s.filters.surface=[0];saveAndNew(s,n-1);s.filters.light=[1];s.filters.severity=[1];
f=createFilter(data,s);
for(let i=0;i<n;i++){
 assert.equal(f.matches(i),(data.light[i]===0&&data.surface[i]===0)||(data.light[i]===1&&data.severity[i]===1));
 assert.equal(f.matches(i,~FILTER.LIGHT),data.surface[i]===0||data.severity[i]===1);
 assert.equal(f.matches(i,~FILTER.SURFACE),data.light[i]===0||(data.light[i]===1&&data.severity[i]===1));
}
const restored=JSON.parse(JSON.stringify(s));assert.deepEqual(count(restored),count(s));assert.ok(restored.filterGroups.every(g=>validSelection(g,data)));
s=fresh();s.years=[2020];s.cycles.month=[1];const scope=selectionScope(s,dates);assert.equal(dates[scope.from],'2020-02-01');assert.equal(dates[scope.to],'2020-02-29');
console.log('Passed: OR groups, empty draft, exact Wednesday/February + Sunday/December query, editing/deleting, deduplication, calendar ranges, branch-local facets and persistence.');

// The tenth selection stays editable instead of opening an eleventh draft.
s=fresh();for(let i=0;i<10;i++){s.years=[2020+i%6];assert.equal(saveAndNew(s,n-1),true);}
assert.equal(s.filterGroups.length,10);assert.equal(s.editingFilterGroup,9);
editSelection(s,0,n-1);assert.equal(s.filterGroups.length,10);
removeSelection(s,0,n-1);assert.equal(s.filterGroups.length,9);assert.equal(s.editingFilterGroup,null);

// Turning grouping off retains the current filters and removes other branches.
s=fresh();s.years=[2020];saveAndNew(s,n-1);s.years=[2024];
setGroupMode(s,false);assert.equal(s.filterGroups.length,0);assert.deepEqual(s.years,[2024]);assert.equal(count(s).length,366);
setGroupMode(s,true);assert.deepEqual(s.years,[2024]);assert.equal(count(s).length,366);

// Save finishes editing and highlights every saved branch; + begins a separate empty draft.
s=fresh();s.years=[2020];saveAndNew(s,n-1);s.years=[2024];saveSelection(s,n-1);
assert.equal(s.groupOverview,true);assert.equal(s.editingFilterGroup,null);assert.equal(visibleSelections(s,n-1).length,2);
assert.equal(count(s).length,732);saveAndNew(s,n-1);assert.equal(s.groupOverview,false);assert.equal(count(s).length,732);
// Non-aligned month-year marks produce only the selected cells, never cross pairs.
s=fresh();s.filterGroupMode=false;toggleMonthCells(s,[1],n-1);toggleMonthCells(s,[59],n-1);
assert.equal(s.filterGroupMode,false);assert.equal(s.filterGroups.length,0);assert.deepEqual(s.months,[1,59]);
assert.equal(count(s).length,60);toggleMonthCells(s,[1],n-1);assert.equal(count(s).length,31);
// Same-row selections need no OR group.
s=fresh();s.filterGroupMode=false;toggleMonthCells(s,[1],n-1);toggleMonthCells(s,[2],n-1);assert.equal(s.filterGroupMode,false);
// Weekday-hour marks are exact pairs, preserving an unrelated dry-road filter.
s=fresh();s.filterGroupMode=false;s.filters.surface=[0];
togglePlotPatch(s,{'cycles.weekday':[2],'cycles.hour':[8]},n-1);
togglePlotPatch(s,{'cycles.weekday':[6],'cycles.hour':[18]},n-1);
assert.equal(s.filterGroups.length,2);assert.ok(s.filterGroups.every(g=>g.filters.surface[0]===0));
assert.deepEqual(count(s),dates.flatMap((_,i)=>data.surface[i]===0&&((data.weekday[i]===2&&data.hour[i]===8)||(data.weekday[i]===6&&data.hour[i]===18))?[i]:[]));
// Save overview state survives JSON round-trip.
assert.deepEqual(count(JSON.parse(JSON.stringify(s))),count(s));

// Removing a mark from a same-row selection removes only that value.
s=fresh();togglePlotPatch(s,{'cycles.weekday':[2],'cycles.hour':[8]},n-1);togglePlotPatch(s,{'cycles.weekday':[2],'cycles.hour':[9]},n-1);
assert.deepEqual(s.cycles.hour,[8,9]);togglePlotPatch(s,{'cycles.weekday':[2],'cycles.hour':[8]},n-1);assert.deepEqual(s.cycles.hour,[9]);

// Common editor conditions constrain the union, not one branch or a new alternative.
s=fresh();s.years=[2020];saveAndNew(s,n-1);s.years=[2024];saveSelection(s,n-1);
s.commonFilters={region:'A',surface:0,light:1};
assert.deepEqual(count(s),dates.flatMap((d,i)=>[2020,2024].includes(+d.slice(0,4))&&data.land[i]===0&&data.surface[i]===0&&data.light[i]===1?[i]:[]));
f=createFilter(data,s);assert.equal(f.matches(1),false);
s.filterGroups.forEach(g=>g.regions=['B']);assert.equal(count(s).length,0);
s.commonFilters={region:null,surface:null,light:null};assert.ok(count(s).length>0);

// Whole years and individual cells share a concrete month selection, independent of recurring months.
s=fresh();toggleMonthCells(s,monthsOfYear(2022));
assert.equal(monthChips(s.months)[0].label,'2022: Jan–Dec');
toggleMonthCells(s,[24]);toggleMonthCells(s,[25]);
assert.equal(monthChips(s.months)[0].label,'2022: Mar–Dec');
s=fresh();toggleMonthCells(s,[0]);toggleMonthCells(s,[13]);
assert.deepEqual(monthChips(s.months).map(c=>c.label),['2020: Jan','2021: Feb']);
assert.equal(count(s).length,59);s.cycles.month=[2];assert.equal(count(s).length,0);
assert.deepEqual(s.months,[0,13]);
s=fresh();toggleMonthCells(s,monthsOfYear(2020));s.cycles.month=[3];
assert.deepEqual(count(s),dates.flatMap((d,i)=>d.startsWith('2020-04')?[i]:[]));
assert.deepEqual(count(JSON.parse(JSON.stringify(s))),count(s));
s=fresh();s.years=[2020];s.cycles.month=[3];migrateYears(s);
assert.deepEqual(s.years,[]);assert.deepEqual(s.months,monthsOfYear(2020));assert.equal(count(s).length,30);
console.log('Passed: exact month pairs, year expansion, compact labels, recurring months AND and legacy migration.');

// Newly supported common district/severity conditions use the same location union.
s=fresh();s.commonFilters={region:'A',kreis:'02',surface:null,light:null,severity:2};
assert.deepEqual(count(s),dates.flatMap((_,i)=>data.severity[i]===2?[i]:[]));
s.commonFilters.region=null;
assert.deepEqual(count(s),dates.flatMap((_,i)=>data.kreis[i]===1&&data.severity[i]===2?[i]:[]));

// An applied advanced filter is an independent AND restriction, also for faceted charts.
s=fresh();const g1=emptySelection(n-1),g2=emptySelection(n-1),common=emptySelection(n-1);
g1.months=[1];g1.cycles.weekday=[2];g2.months=[59];g2.cycles.weekday=[6];common.filters.surface=[0];
s.advancedFilter={common,groups:[g1,g2]};
assert.deepEqual(count(s),expected);
s.cycles.month=[2];assert.equal(count(s).length,0);
s.cycles.month=[];s.regions=['A'];assert.deepEqual(count(s),expected.filter(i=>data.land[i]===0));
f=createFilter(data,s);assert.equal(f.matches(dates.indexOf('2020-03-01'),0),false);
s.advancedFilter=null;assert.equal(count(s).length,dates.filter((_,i)=>data.land[i]===0).length);
console.log('Passed: independent advanced OR groups, common conditions, normal AND, incompatible selection and removal.');
