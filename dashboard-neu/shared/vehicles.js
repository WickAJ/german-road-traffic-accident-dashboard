/** One exact-combination builder shared by the sidebar and UpSet row labels. */
export function toggleExactVehicleSelection(state,bit){
  if(![1,2,4,8,16,32].includes(bit))return;
  const masks=state.combinations;
  const code=masks.reduce((a,b)=>a|b,0)^bit;
  state.combinations=code?[code]:[];
}
export function exactVehicleStatus(combinations,bit){
  const count=combinations.filter(mask=>mask&bit).length;
  return !count?'false':count===combinations.length?'true':'mixed';
}
