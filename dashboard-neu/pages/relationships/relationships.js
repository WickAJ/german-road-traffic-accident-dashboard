/** Relationships. This module owns this page's charts and event listeners.
 *  Panel 1 · UpSet (upset.js), full width on top.
 *  Panel 2 · danger map and panel 3 · fingerprint of the clicked dot (both dangermap.js), side by side below.
 *  UpSet and danger map show the same combinations ("Top 15" / "All combinations"). */
import {createUpset} from './upset.js';
import {createDangerMap} from './dangermap.js';

export function createRelationshipsPage(ctx) {
  const {state, current, byId}=ctx;
  /** Combinations shown in both charts: most accidents first; Top 15 or all observed ones. */
  let order='count'; // display-only: 'count' (most accidents first) or 'severe' (highest share on the danger map's y axis first)
  function combinations(){
    const sorted=[...current.combinations].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
    let shown=state.intersectionView==='all'?sorted:sorted.slice(0,15);
    if(order==='severe'){const key=m=>{const s=danger.severity(m);return s.n<danger.MIN_N?-1:s.p;};shown=[...shown].sort((a,b)=>key(b[0])-key(a[0])||b[1]-a[1]);}
    return {sorted,shown,order};
  }
  /** Left edge of both plots, so the UpSet columns and the danger map start on the same line. */
  const plotLeft=()=>byId('upset-plot').clientWidth<520?92:118;
  /* Linking: both charts share one selection (the vehicle filter): clicking a column or a dot selects the
     combination in both. The one shown alone in the fingerprint is marked in the UpSet (focus), and hovering a
     column or a dot marks the same combination in the other chart. */
  const shared={...ctx,combinations,plotLeft,measure:()=>danger.measure(),focus:()=>danger.alone(),onSelect:()=>upset.render(),onMeasure:()=>{if(order==='severe')upset.render();}};
  const upset=createUpset(shared),danger=createDangerMap(shared);
  function linkHover(){
    const panel=byId('relationships-page');let on=null;
    const mark=code=>{if(code===on)return;panel.querySelectorAll('.linked').forEach(n=>n.classList.remove('linked'));on=code;
      if(code!==null)panel.querySelectorAll(`#upset-plot .ix-col[data-code="${code}"],#dm-map .dm-dot[data-dm-combo="${code}"]`).forEach(n=>n.classList.add('linked'));};
    panel.addEventListener('pointerover',e=>{const el=e.target.closest('#upset-plot [data-combo],#dm-map [data-dm-combo]');mark(el?(el.dataset.combo??el.dataset.dmCombo):null);});
    panel.addEventListener('pointerleave',()=>mark(null));
  }
  return {
    init(){
      upset.init();danger.init();linkHover();
      byId('ix-panel').querySelectorAll('[data-ix-order]').forEach(b=>b.addEventListener('click',()=>{order=b.dataset.ixOrder;upset.render();}));
    },
    syncControls(){},
    // the danger map first: it may change its selected dot, which the UpSet then marks
    render(){danger.render();upset.render();}
  };
}
