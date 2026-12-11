import assert from 'node:assert/strict';
import {createSharedFilters} from '../shared/filters.js';
import {emptySelection,saveSelection} from '../shared/filter-groups.js';
import {emptyCommon,validCommon} from '../shared/filter-editor.js';
const dates=Array.from({length:2192},(_,i)=>new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10));
const state={...emptySelection(dates.length-1),commonFilters:emptyCommon(),filterGroupMode:false,filterGroups:[],editingFilterGroup:null};
const attrs=Object.fromEntries(['vehicles','surface','light','severity'].map(k=>[k,{name:k,values:k==='severity'?[1,2,3]:[0,1,2],labels:['a','b','c']}]));
const data={dates,landNames:['A','B'],kreisKeys:['01','02']};
const api=createSharedFilters({state,DATA:data,SOURCE:{states:data.landNames},DATES:dates,INDEX:new Map(dates.map((d,i)=>[d,i])),LAST:dates.length-1,MONTHS:Array.from({length:12},(_,i)=>String(i)),ATTRIBUTES:attrs,byId:()=>null,dateLabel:i=>dates[i]});
const roundtrip=()=>api.parseFilters(JSON.parse(JSON.stringify(api.serialize())));
state.months=[0,13];state.cycles.month=[2];
let restored=roundtrip();assert.deepEqual(restored.months,[0,13]);assert.deepEqual(restored.cycles.month,[2]);assert.equal(restored.filterGroupMode,false);
state.commonFilters={...emptyCommon(),kreis:'02',severity:2};
assert.equal(api.serialize().version,3);restored=roundtrip();assert.deepEqual(restored.commonFilters,state.commonFilters);assert.deepEqual(restored.months,[0,13]);
state.filterGroupMode=true;saveSelection(state,dates.length-1);restored=roundtrip();assert.equal(restored.groupOverview,true);assert.deepEqual(restored.filterGroups,state.filterGroups);assert.deepEqual(restored.commonFilters,state.commonFilters);
const old=JSON.parse(JSON.stringify(api.serialize()));delete old.common.kreis;delete old.common.severity;
restored=api.parseFilters(old);assert.equal(restored.commonFilters.kreis,null);assert.equal(restored.commonFilters.severity,null);
assert.equal(validCommon({...emptyCommon(),kreis:'invalid'},data),false);assert.equal(validCommon({...emptyCommon(),severity:0},data),false);
old.common.severity=4;assert.throws(()=>api.parseFilters(old));
console.log('Passed: v1 selection, v3 district/severity and OR-group export/import, legacy compatibility, invalid values.');

// Version 4 keeps the normal selection separate from the entire advanced expression.
Object.assign(state,emptySelection(dates.length-1),{commonFilters:emptyCommon(),filterGroupMode:false,filterGroups:[],editingFilterGroup:null,groupOverview:false});
state.cycles.month=[2];const adv=emptySelection(dates.length-1);adv.months=[0,13];
state.advancedFilter={common:emptySelection(dates.length-1),groups:[adv]};
assert.equal(api.serialize().version,4);restored=roundtrip();assert.deepEqual(restored.advancedFilter,state.advancedFilter);assert.deepEqual(restored.cycles.month,[2]);
const invalid=api.serialize();invalid.advanced={...invalid.advanced,groups:Array(11).fill(adv)};assert.throws(()=>api.parseFilters(invalid));
console.log('Passed: v4 advanced/normal roundtrip and group-limit validation.');
