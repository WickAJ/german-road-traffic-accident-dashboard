/* Large, offline, two-month range picker. Dates use the dataset's UTC day keys. */
window.createDateRangePicker=({dates,index,format,getRange,onApply})=>{
  const el=id=>document.getElementById(id),dialog=el('date-dialog');
  const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
  let draft={from:0,to:dates.length-1},active='from',viewMonth=0;
  el('calendar-month').innerHTML=MONTHS.map((name,i)=>`<option value="${i}">${name}</option>`).join('');
  el('calendar-year').innerHTML=Array.from({length:6},(_,i)=>`<option>${2020+i}</option>`).join('');
  function monthMarkup(m){
    const year=2020+Math.floor(m/12),month=m%12,offset=(new Date(Date.UTC(year,month,1)).getUTCDay()+6)%7,length=new Date(Date.UTC(year,month+1,0)).getUTCDate();
    let html=`<section class="calendar-month"><h3>${MONTHS[month]} ${year}</h3><div class="calendar-grid">`+['Mo','Tu','We','Th','Fr','Sa','Su'].map(name=>`<span class="calendar-weekday">${name}</span>`).join('');
    for(let i=0;i<offset;i++)html+='<span></span>';
    for(let d=1;d<=length;d++){
      const key=`${year}-${String(month+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`,day=index.get(key),edge=day===draft.from||day===draft.to,inside=draft.to!==null&&day>draft.from&&day<draft.to;
      html+=`<button type="button" class="calendar-day ${edge?'is-endpoint':''} ${inside?'in-range':''}" data-calendar-day="${day}" aria-label="${format(day)}" aria-pressed="${edge}">${d}</button>`;
    }
    return html+'</div></section>';
  }
  function draw(){
    el('calendar-from-value').textContent=format(draft.from);el('calendar-to-value').textContent=draft.to===null?'DD.MM.YYYY':format(draft.to);
    for(const key of ['from','to'])el('calendar-'+key).setAttribute('aria-pressed',String(active===key));
    el('calendar-month').value=viewMonth%12;el('calendar-year').value=2020+Math.floor(viewMonth/12);
    const months=viewMonth===71?[71]:[viewMonth,viewMonth+1];el('calendar-months').classList.toggle('single',months.length===1);el('calendar-months').innerHTML=months.map(monthMarkup).join('');
    el('calendar-prev').disabled=viewMonth===0;el('calendar-next').disabled=viewMonth===71;
    const valid=draft.to!==null&&draft.from<=draft.to;el('calendar-apply').disabled=!valid;
    el('calendar-span').textContent=valid?`${draft.to-draft.from+1} days · inclusive`:'Choose an end date';
  }
  function open(which){draft={...getRange()};active=which;const day=which==='from'?draft.from:draft.to;const date=dates[day];viewMonth=(+date.slice(0,4)-2020)*12+(+date.slice(5,7)-1);draw();dialog.showModal();}
  document.querySelectorAll('[data-open-calendar]').forEach(button=>button.addEventListener('click',()=>open(button.dataset.openCalendar)));
  document.querySelectorAll('[data-calendar-endpoint]').forEach(button=>button.addEventListener('click',()=>{active=button.dataset.calendarEndpoint;draw();}));
  for(const id of ['calendar-close','calendar-cancel'])el(id).addEventListener('click',()=>dialog.close());
  el('calendar-prev').addEventListener('click',()=>{viewMonth=Math.max(0,viewMonth-1);draw();});el('calendar-next').addEventListener('click',()=>{viewMonth=Math.min(71,viewMonth+1);draw();});
  for(const id of ['calendar-month','calendar-year'])el(id).addEventListener('change',()=>{viewMonth=(+el('calendar-year').value-2020)*12+(+el('calendar-month').value);draw();});
  el('calendar-months').addEventListener('click',event=>{
    const button=event.target.closest('[data-calendar-day]');if(!button)return;const day=+button.dataset.calendarDay;
    if(active==='from'){draft.from=day;if(draft.to!==null&&draft.to<day)draft.to=null;active='to';}
    else if(day<draft.from){draft.from=day;draft.to=null;active='to';}else draft.to=day;
    draw();
  });
  el('calendar-months').addEventListener('keydown',event=>{
    if(!event.target.matches('[data-calendar-day]')||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();const day=Math.max(0,Math.min(dates.length-1,+event.target.dataset.calendarDay+({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key]))),month=(+dates[day].slice(0,4)-2020)*12+(+dates[day].slice(5,7)-1);
    if(!el('calendar-months').querySelector(`[data-calendar-day="${day}"]`)){viewMonth=month;draw();}
    el('calendar-months').querySelector(`[data-calendar-day="${day}"]`).focus();
  });
  el('calendar-apply').addEventListener('click',()=>{if(draft.to===null||draft.from>draft.to)return;onApply(draft.from,draft.to);dialog.close();});
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
};
