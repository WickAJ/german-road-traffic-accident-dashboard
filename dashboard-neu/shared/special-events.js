/** Confirmed event dates for the accident dataset (2020–2025).
 * Dates are inclusive local calendar dates, never UTC conversions of accident times.
 * Provenance and coverage are displayed by the filter UI; no remote API is needed.
 */
export const SOURCES = {
  summer: ['KMK · school holiday calendars', 'https://www.kmk.org/service/ferienregelung.html'],
  summer2020: ['KMK · summer 2020', 'https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER19_20.pdf'],
  summer2021: ['KMK · summer 2021', 'https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2020_21-neu.pdf'],
  summer2022: ['KMK · summer 2022', 'https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2021_22-neu.pdf'],
  summer2023: ['KMK · summer 2023', 'https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2022_23-neu.pdf'],
  summer2024: ['KMK · summer 2024', 'https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2023_24-neu.pdf'],
  summer2025: ['KMK · summer 2025', 'https://www.kmk.org/fileadmin/Dateien/pdf/Ferienkalender/FER2024_25.pdf'],
  bavariaSummer: ['Bavarian Ministry of Education · 1 August 2025', 'https://www.gesetze-bayern.de/Content/Document/BayVV_2230_1_1_0_K_13479/true'],
  holidays: ['Bundesbank · national and state holiday rules', 'https://www.bundesbank.de/resource/blob/749314/de7685b814950661317775bed56add08/mL/feiertage-in-deutschland-1-data.pdf'],
  brandenburg: ['Brandenburg · public holiday law', 'https://bravors.brandenburg.de/gesetze/ftg_2015'],
  bavaria: ['Bavaria · public holiday law', 'https://www.gesetze-bayern.de/Content/Document/BayFTG/true'],
  berlin: ['Berlin · 8 May in 2020 and 2025', 'https://www.berlin.de/aktuelles/9188766-958090-einmaliger-feiertag-am-8-mai-2025.html'],
  mv: ['MV government · Women’s Day from 2023', 'https://www.regierung-mv.de/static/Regierungsportal/Ministerpr%C3%A4sidentin%20und%20Staatskanzlei/Dateien/pdf-Dokumente/Regierungsbilanz1.pdf'],
  euro: ['Berlin.de / UEFA · EURO 2024 match schedule', 'https://www.berlin.de/kultur-und-tickets/tipps/em-2024/8017502-8017388-spielplan-em-2024-eroeffnungsspiel-final.html'],
  speed2021: ['Saxony Police · 19–25 April 2021', 'https://www.polizei.sachsen.de/de/80739.htm'],
  speed2022: ['Berlin Police · 21–27 March 2022', 'https://www.berlin.de/polizei/polizeimeldungen/2022/pressemitteilung.1192829.php'],
  speed2023: ['Interior Ministry Saxony-Anhalt · April and August 2023', 'https://presse.sachsen-anhalt.de/wp-content/uploads/pdf/ministerium-fur-inneres-und-sport_03_08_2023_Pressemitteilung_landespolizei-beteiligt-sich-erneut-an-europaweiten-geschwindigkeitskontrollen.pdf'],
  speed2024: ['Interior Ministry Saxony-Anhalt · 2024 campaign dates', 'https://mi.sachsen-anhalt.de/fileadmin/tsa_rssinclude/ministerium-fur-inneres-und-sport_27_01_2024_pressemitteilung_landespolizei-wieder-bei-zahlreichen-roadpol-aktionswochen-dabei.pdf'],
  speed2025a: ['Interior Ministry Saxony-Anhalt · April 2025', 'https://mi.sachsen-anhalt.de/fileadmin/tsa_rssinclude/ministerium-fur-inneres-und-sport_03_04_2025_pressemitteilung_landespolizei-sachsen-anhalt-beteiligt-sich-an-europaweiten-geschwindigkeitskontrollen.pdf'],
  speed2025b: ['Police Rhein-Kreis Neuss · August 2025', 'https://www.presseportal.de/blaulicht/pm/65851/6092407'],
  cannabis: ['Federal Drug Commissioner · Cannabis Act', 'https://www.bundesdrogenbeauftragter.de/themen/suchtstoffe-und-suchtformen/cannabis/'],
};
const YEARS=[2020,2021,2022,2023,2024,2025];
// First and last summer holiday day, in MM-DD order. Annual KMK tables above.
const SUMMER = {
 '01':['06-29/08-08','06-21/07-31','07-04/08-13','07-17/08-26','07-22/08-31','07-28/09-06'],
 '02':['06-25/08-05','06-24/08-04','07-07/08-17','07-13/08-23','07-18/08-28','07-24/09-03'],
 '03':['07-16/08-26','07-22/09-01','07-14/08-24','07-06/08-16','06-24/08-02','07-03/08-13'],
 '04':['07-16/08-26','07-22/09-01','07-14/08-24','07-06/08-16','06-24/08-02','07-03/08-13'],
 '05':['06-29/08-11','07-05/08-17','06-27/08-09','06-22/08-04','07-08/08-20','07-14/08-26'],
 '06':['07-06/08-14','07-19/08-27','07-25/09-02','07-24/09-01','07-15/08-23','07-07/08-15'],
 '07':['07-06/08-14','07-19/08-27','07-25/09-02','07-24/09-01','07-15/08-23','07-07/08-15'],
 '08':['07-30/09-12','07-29/09-11','07-28/09-10','07-27/09-09','07-25/09-07','07-31/09-13'],
 '09':['07-27/09-07','07-30/09-13','08-01/09-12','07-31/09-11','07-29/09-09','08-01/09-15'],
 '10':['07-06/08-14','07-19/08-27','07-25/09-02','07-24/09-01','07-15/08-23','07-07/08-14'],
 '11':['06-25/08-07','06-24/08-06','07-07/08-19','07-13/08-25','07-18/08-30','07-24/09-06'],
 '12':['06-25/08-08','06-24/08-07','07-07/08-20','07-13/08-26','07-18/08-31','07-24/09-06'],
 '13':['06-22/08-01','06-21/07-31','07-04/08-13','07-17/08-26','07-22/08-31','07-28/09-06'],
 '14':['07-20/08-28','07-26/09-03','07-18/08-26','07-10/08-18','06-20/07-31','06-28/08-08'],
 '15':['07-16/08-26','07-22/09-01','07-14/08-24','07-06/08-16','06-24/08-03','06-28/08-08'],
 '16':['07-20/08-29','07-26/09-04','07-18/08-27','07-10/08-19','06-20/07-31','06-28/08-08'],
};
const STATES={'01':'Schleswig-Holstein','02':'Hamburg','03':'Niedersachsen','04':'Bremen','05':'Nordrhein-Westfalen','06':'Hessen','07':'Rheinland-Pfalz','08':'Baden-Württemberg','09':'Bayern','10':'Saarland','11':'Berlin','12':'Brandenburg','13':'Mecklenburg-Vorpommern','14':'Sachsen','15':'Sachsen-Anhalt','16':'Thüringen'};
const iso=d=>d.toISOString().slice(0,10);
function easter(year) {
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;
 return new Date(Date.UTC(year,Math.floor(n/31)-1,n%31+1));
}
const day=(date,land=null,kreis=null,source=null)=>({from:date,to:date,land,kreis,source});
const fixed=(md,lands=null)=>YEARS.flatMap(y=>(lands||[null]).map(land=>day(`${y}-${md}`,land)));
const movable=(offset,lands=null)=>YEARS.flatMap(y=>{const d=easter(y);d.setUTCDate(d.getUTCDate()+offset);return (lands||[null]).map(land=>day(iso(d),land));});
const holiday=(id,label,ranges,sources=['holidays'])=>({id:`holiday-${id}`,label,group:'holidays',ranges,sources});
export const SPECIAL_EVENTS = [
 ...Object.keys(STATES).sort((a,b)=>STATES[a].localeCompare(STATES[b],'de')).map(land=>({id:`summer-${land}`,label:STATES[land],group:'summer',sources:[...YEARS.map(y=>`summer${y}`),...(land==='09'?['bavariaSummer']:[])],ranges:SUMMER[land].map((range,i)=>{const [from,to]=range.split('/');return {from:`${YEARS[i]}-${from}`,to:`${YEARS[i]}-${to}`,land,source:`summer${YEARS[i]}`};})})),
 holiday('newyear','Neujahr',fixed('01-01')),
 holiday('epiphany','Heilige Drei Könige',fixed('01-06',['08','09','15'])),
 holiday('women','Internationaler Frauentag',[...fixed('03-08',['11']),...YEARS.filter(y=>y>=2023).map(y=>day(`${y}-03-08`,'13'))],['holidays','mv']),
 holiday('goodfriday','Karfreitag',movable(-2)),
 holiday('easter','Ostersonntag · Brandenburg',movable(0,['12']),['brandenburg']),
 holiday('eastermonday','Ostermontag',movable(1)),
 holiday('labour','Tag der Arbeit',fixed('05-01')),
 holiday('liberation','8. Mai · Berlin 2020 / 2025',[2020,2025].map(y=>day(`${y}-05-08`,'11')),['berlin']),
 holiday('ascension','Christi Himmelfahrt',movable(39)),
 holiday('pentecost','Pfingstsonntag · Brandenburg',movable(49,['12']),['brandenburg']),
 holiday('pentecostmonday','Pfingstmontag',movable(50)),
 holiday('corpus','Fronleichnam',movable(60,['08','09','06','05','07','10'])),
 holiday('peace','Friedensfest · Stadt Augsburg',YEARS.map(y=>day(`${y}-08-08`,'09','09761')),['bavaria']),
 holiday('assumption','Mariä Himmelfahrt · Saarland',fixed('08-15',['10'])),
 holiday('children','Weltkindertag · Thüringen',fixed('09-20',['16'])),
 holiday('unity','Tag der Deutschen Einheit',fixed('10-03')),
 holiday('reformation','Reformationstag',fixed('10-31',['01','02','03','04','12','13','14','15','16'])),
 holiday('saints','Allerheiligen',fixed('11-01',['08','09','05','07','10'])),
 holiday('repentance','Buß- und Bettag · Sachsen',YEARS.map(y=>{const d=new Date(Date.UTC(y,10,22));d.setUTCDate(22-(d.getUTCDay()+4)%7);return day(iso(d),'14');})),
 holiday('christmas1','1. Weihnachtstag',fixed('12-25')),
 holiday('christmas2','2. Weihnachtstag',fixed('12-26')),
 {id:'euro-de',label:'EM 2024 · Deutschland',group:'football',sources:['euro'],ranges:['06-14','06-19','06-23','06-29','07-05'].map(d=>day(`2024-${d}`))},
 {id:'euro-tr',label:'EM 2024 · Türkei',group:'football',sources:['euro'],ranges:['06-18','06-22','06-26','07-02','07-06'].map(d=>day(`2024-${d}`))},
 {id:'world-de',label:'WM 2026 · Deutschland',group:'football',disabled:true,ranges:[],sources:[]},
 {id:'world-tr',label:'WM 2026 · Türkei',group:'football',disabled:true,ranges:[],sources:[]},
 {id:'speed',label:'Blitzerwochen · verified dates',group:'other',sources:['speed2021','speed2022','speed2023','speed2024','speed2025a','speed2025b'],ranges:[
 ['2021-04-19','2021-04-25','speed2021'],['2022-03-21','2022-03-27','speed2022'],
 ['2023-04-17','2023-04-23','speed2023'],['2023-08-07','2023-08-13','speed2023'],
 ['2024-04-15','2024-04-21','speed2024'],['2024-08-05','2024-08-11','speed2024'],
 ['2025-04-07','2025-04-13','speed2025a'],['2025-08-04','2025-08-10','speed2025b'],
 ].map(([from,to,source])=>({from,to,source}))},
 {id:'cannabis',label:'Cannabisgesetz · 01.04.2024',group:'other',sources:['cannabis'],ranges:[day('2024-04-01')]},
 {id:'silvester',label:'Silvester · 31 December',group:'other',sources:[],ranges:fixed('12-31')},
];
export const SPECIAL_GROUPS = [
 {id:'summer',label:'Summer holidays',hint:'Accidents in the selected state during its summer holidays (2020–2025). Standard state dates; island and school-specific exceptions are not included.'},
 {id:'holidays',label:'Public holidays',hint:'Only accidents where the holiday applies. State-wide holidays plus Augsburg city. Municipal exceptions for Mariä Himmelfahrt in Bavaria and Fronleichnam in Saxony / Thuringia are not included: the dashboard has no municipality-level filter.'},
 {id:'football',label:'National team matches',hint:'Full match days, across Germany. World Cup 2026 is unavailable because accident data ends on 31 December 2025.'},
 {id:'other',label:'Other events',hint:'Blitzerwochen: 8 confirmed ROADPOL weeks, listed below. 2020 and the summer campaigns of 2021/2022 are not covered. Dates do not imply checks in every state. Cannabis: only 1 April 2024; Silvester: only 31 December, without the following night.'},
];
export const SPECIAL_BY_ID=new Map(SPECIAL_EVENTS.map(event=>[event.id,event]));
export function sanitizeSpecial(values){return [...new Set(Array.isArray(values)?values:[])].filter(id=>SPECIAL_BY_ID.has(id)&&!SPECIAL_BY_ID.get(id).disabled);}
export function specialTokens(values){
 const remaining=new Set(values),tokens=[];
 for(const group of SPECIAL_GROUPS){
  const all=SPECIAL_EVENTS.filter(e=>e.group===group.id&&!e.disabled);
  if(group.id!=='other'&&all.every(e=>remaining.has(e.id))){
   tokens.push({kind:'special',values:all.map(e=>e.id),label:`${group.label}: All`});all.forEach(e=>remaining.delete(e.id));
  }
 }
 for(const id of remaining){const event=SPECIAL_BY_ID.get(id);if(event)tokens.push({kind:'special',values:[id],label:`${event.group==='summer'?'Summer: ':''}${event.label}`});}
 return tokens;
}
// Cache the current union only, avoiding an unbounded cache of combinations.
const cache=new WeakMap();
export function specialMask(data,values=[]){
 if(!values.length)return null;
 const key=[...values].sort().join('|'),cached=cache.get(data);
 if(cached?.key===key)return cached.mask;
 const n=data.kreisKeys.length,mask=new Uint8Array(data.dates.length*n);
 for(const id of values){const event=SPECIAL_BY_ID.get(id);if(!event||event.disabled)continue;
  for(const range of event.ranges){
   const districts=data.kreisKeys.map((key,k)=>({key,k})).filter(({key,k})=>range.kreis?key===range.kreis:!range.land||data.landKeys[data.regions.kreise.land[k]]===range.land).map(({k})=>k);
   for(let d=0;d<data.dates.length;d++)if(data.dates[d]>=range.from&&data.dates[d]<=range.to){
    if(districts.length===n)mask.fill(1,d*n,(d+1)*n);
    else for(const k of districts)mask[d*n+k]=1;
   }
  }
 }
 cache.set(data,{key,mask});return mask;
}
