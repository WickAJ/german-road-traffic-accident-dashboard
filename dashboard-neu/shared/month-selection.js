export const SHORT_MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const FULL_MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export const monthsOfYear=year=>Array.from({length:12},(_,i)=>(year-2020)*12+i);
export function migrateYears(s){
  if(!s.years?.length)return s;
  const allowed=s.years.flatMap(monthsOfYear),months=s.months.length?s.months.filter(m=>allowed.includes(m)):allowed;
  // Retain a contradictory legacy predicate rather than turn no results into all results.
  if(months.length){s.months=[...new Set(months)].sort((a,b)=>a-b);s.years=[];}
  return s;
}
export function toggleMonths(s,values){
  migrateYears(s);const all=values.every(m=>s.months.includes(m));s.time=null;
  s.months=(all?s.months.filter(m=>!values.includes(m)):[...new Set([...s.months,...values])]).sort((a,b)=>a-b);
}
export function monthChips(months){
  return [...new Set(months.map(m=>2020+Math.floor(m/12)))].sort().map(year=>{
    const values=[...new Set(months.filter(m=>2020+Math.floor(m/12)===year))].sort((a,b)=>a-b),parts=[];
    for(let i=0;i<values.length;i++){const start=values[i];let end=start;while(i+1<values.length&&values[i+1]===end+1)end=values[++i];parts.push(start===end?SHORT_MONTHS[start%12]:`${SHORT_MONTHS[start%12]}–${SHORT_MONTHS[end%12]}`);}
    return {kind:'yearMonths',year,values,label:`${year}: ${parts.join(', ')}`};
  });
}
