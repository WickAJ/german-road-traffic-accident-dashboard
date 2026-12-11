/** Optional page loading and fault isolation. No page is a prerequisite for another. */
export async function loadPage(id,base,dependencies={}) {
  const fetchFile=dependencies.fetchFile||fetch;
  const importFile=dependencies.importFile||(url=>import(url));
  const mount=dependencies.mount||((html)=>{document.getElementById(id+'-page').innerHTML=html;});
  try {
    // Load each template before its module: fewer concurrent requests, and no
    // module side effects for a page whose template is absent.
    const response=await fetchFile(new URL(`./pages/${id}/${id}.html`,base));
    if(!response.ok)throw new Error(`Missing template: ${id}`);
    const html=await response.text();
    const module=await importFile(new URL(`./pages/${id}/${id}.js`,base).href);
    const factory=module[`create${id[0].toUpperCase()+id.slice(1)}Page`];
    if(typeof factory!=='function')throw new Error(`Missing page factory: ${id}`);
    mount(html);
    return factory;
  } catch(error) {
    console.warn(`Page unavailable: ${id}`,error);
    return null;
  }
}

export function protectPage(id,create,byId){
  let controller,failed=false;
  function unavailable(error){
    failed=true;
    if(error)console.warn(`Page failed: ${id}`,error);
    const host=byId(id+'-page');
    if(host)host.innerHTML='<section class="chart-panel page-placeholder"><h2>Page unavailable</h2><p>This page is missing or being edited. The other pages remain available.</p></section>';
  }
  try{controller=create();if(!controller)unavailable();}catch(error){unavailable(error);}
  return Object.fromEntries(['init','syncControls','render','reset'].map(method=>[method,()=>{
    if(failed)return;
    try{controller[method]?.();}catch(error){unavailable(error);}
  }]));
}
