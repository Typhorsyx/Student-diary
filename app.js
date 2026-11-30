const DAYS=['Понеділок','Вівторок','Середа','Четвер','П’ятниця','Субота','Неділя'];
const TABS={lessons:'Розклад',hw:'Домашнє',notes:'Нотатки',settings:'Налаштування'};
const SHORT=['Пн','Вт','Ср','Чт','Пт','Сб','Нд'];
const FORMS={
lessons:['урок',[['subject','Предмет','text',1],['day','День','day'],['start','Початок','time'],['end','Кінець','time'],['room','Кабінет або посилання','text']]],
hw:['завдання',[['subject','Предмет','text'],['text','Що зробити','area',1],['due','Здати до','date']]],
notes:['нотатку',[['title','Назва','text',1],['text','Текст','area']]]};
const KEY='study-planner';
const $=id=>document.getElementById(id);
const clean=d=>({t:d?.t||0,lessons:d?.lessons||[],hw:d?.hw||[],notes:d?.notes||[],hidden:d?.hidden||[]});
let picked=null;
const dow=d=>(d.getDay()+6)%7;
const shift=(s,n)=>{const d=new Date(s+'T12:00');d.setDate(d.getDate()+n);return isoOf(d)};
const norm=s=>(s||'').trim().toLowerCase();
const isoOf=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const fmt=s=>new Date(s+'T12:00').toLocaleDateString('uk-UA',{weekday:'short',day:'numeric',month:'long'});
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function subjects(){
  const m=new Map();
  for(const x of [...data.lessons,...data.hw]){const k=norm(x.subject);if(!m.has(k))m.set(k,(x.subject||'').trim()||'Без предмета')}
  return [...m].sort((a,b)=>a[1].localeCompare(b[1],'uk'));
}
function nextDay(){
  for(let i=1;i<=7;i++){const d=new Date();d.setDate(d.getDate()+i);if(data.lessons.some(l=>+l.day===dow(d)))return isoOf(d)}
  return isoOf(new Date());
}
function field(name,item,day){
  const box=el('div',{className:'box'+(item?.done?' done':'')});
  const check=el('input',{type:'checkbox',checked:!!item?.done,disabled:!item,ariaLabel:'Виконано: '+name,onchange:()=>{item.done=check.checked;box.classList.toggle('done',item.done);save()}});
  const text=el('textarea',{className:'hw',rows:2,maxLength:4000,value:item?.text||'',placeholder:'Що задали?',ariaLabel:'Домашнє завдання: '+name,
    oninput:()=>{
      if(!item){if(!text.value.trim())return;item={id:newId(),subject:name,text:'',due:day};data.hw.push(item);check.disabled=false}
      item.text=text.value;save();
    },
    onchange:()=>{
      if(item&&!text.value.trim()){data.hw=data.hw.filter(x=>x.id!==item.id);item=null;check.checked=false;check.disabled=true;box.classList.remove('done');save()}
    }});
  box.append(el('div',{className:'hwhead'},check,el('strong',{textContent:name})),text);
  return box;
}
const byDue=(a,b)=>(!!a.done-!!b.done)||(a.due||'9').localeCompare(b.due||'9');
const isLate=it=>!it.done&&!!it.due&&it.due<isoOf(new Date());
function renderHw(view){
  const day=picked||nextDay(),wd=dow(new Date(day+'T12:00')),monday=shift(day,-wd);
  const go=d=>{picked=d;render()};
  const chips=[...DAYS.keys()].map(i=>({i,d:shift(monday,i)}))
    .filter(({i,d})=>d===day||data.lessons.some(l=>+l.day===i)||data.hw.some(x=>x.due===d))
    .map(({i,d})=>el('button',{ariaCurrent:String(d===day),onclick:()=>go(d)},
      el('div',{textContent:['Пн','Вт','Ср','Чт','Пт','Сб','Нд'][i]}),el('div',{textContent:String(+d.slice(8))})));
  const lessons=data.lessons.filter(l=>+l.day===wd).sort((a,b)=>(a.start||'').localeCompare(b.start||''));
  const names=new Map(lessons.map(l=>[norm(l.subject),l.subject.trim()]));
  const today=data.hw.filter(x=>x.due===day);
  const fields=[...names].flatMap(([key,name])=>{
    const items=today.filter(x=>norm(x.subject)===key);
    return (items.length?items:[null]).map(it=>field(name,it,day));
  }).concat(today.filter(x=>!names.has(norm(x.subject))).map(it=>field(it.subject||'Без предмета',it,day)));
  const rest=data.hw.filter(x=>x.due!==day&&(isLate(x)||(!x.due&&!x.done))).sort(byDue);
  view.replaceChildren(...[
    el('div',{className:'head'},el('button',{textContent:'‹',ariaLabel:'Попередній тиждень',onclick:()=>go(shift(day,-7))}),
      el('h2',{textContent:fmt(day)}),el('button',{textContent:'›',ariaLabel:'Наступний тиждень',onclick:()=>go(shift(day,7))})),
    el('div',{className:'days'},...chips),
    el('div',{className:'list'},...fields),
    !fields.length&&el('p',{className:'mut',textContent:'У цей день уроків немає.'}),
    el('div',{className:'chips'},addBtn('hw',{due:day},'Інше завдання')),
    rest.length&&el('div',{className:'list'},el('h2',{textContent:'Невиконане без дати або прострочене'}),
      ...rest.map(it=>el('div',{className:'box'},row('hw',it,(it.subject?it.subject+': ':'')+it.text,it.due&&'Здати до '+fmt(it.due),isLate(it)))))
  ].filter(Boolean));
}
let data=clean();
try{data=clean(JSON.parse(localStorage.getItem(KEY)))}catch(e){}
let tab=TABS[location.hash.slice(1)]?location.hash.slice(1):'lessons';
let editing=null;
const status=s=>$('status').textContent=s;
let slide=null,theme='';
const baseTheme=document.documentElement.dataset.theme;
function setTheme(v){
  theme=v;const r=document.documentElement,t=v||baseTheme;
  if(t)r.dataset.theme=t;else delete r.dataset.theme;
  try{localStorage.setItem(KEY+'-theme',v)}catch(e){}
}
try{const v=localStorage.getItem(KEY+'-theme');if(v)setTheme(v)}catch(e){}
const LISTS=['lessons','hw','notes'];
let notice='';
function readBackup(source){
  const raw=JSON.parse(source);
  if(!raw||!LISTS.every(k=>Array.isArray(raw[k])))throw new Error('format');
  const out=clean();
  for(const k of LISTS)out[k]=raw[k].filter(x=>x&&typeof x==='object').map(x=>{
    const o={id:String(x.id||newId())};
    for(const [f] of FORMS[k][1])o[f]=String(x[f]??'');
    if(k==='hw')o.done=!!x.done;
    if(k==='lessons')o.day=String(Math.min(6,Math.max(0,parseInt(x.day,10)||0)));
    return o;
  });
  out.hidden=(Array.isArray(raw.hidden)?raw.hidden:[]).map(Number).filter(i=>DAYS[i]);
  return out;
}
const backupText=()=>JSON.stringify({lessons:data.lessons,hw:data.hw,notes:data.notes,hidden:data.hidden});
function backupBox(){
  const msg=el('p',{className:'mut',role:'status',textContent:notice});notice='';
  const say=s=>msg.textContent=s;
  const reset=()=>{apply.textContent='Імпортувати';ready=false};
  let ready=false;
  const area=el('textarea',{className:'hw',rows:3,placeholder:'Або вставте сюди скопійовані дані',ariaLabel:'Дані для імпорту',oninput:()=>reset()});
  const file=el('input',{type:'file',accept:'.json,application/json,text/plain',onchange:async()=>{
    if(!file.files[0])return;
    try{area.value=await file.files[0].text();reset();say('Файл прочитано. Натисніть «Імпортувати».')}
    catch(e){say('Не вдалося прочитати файл.')}
  }});
  const apply=el('button',{className:'primary',textContent:'Імпортувати',onclick:()=>{
    let next;
    try{next=readBackup(area.value)}catch(e){say('Це не схоже на дані щоденника. Виберіть файл або вставте весь скопійований текст.');return}
    if(!ready){ready=true;apply.textContent='Так, замінити всі дані';say('Уроків: '+next.lessons.length+', завдань: '+next.hw.length+', нотаток: '+next.notes.length+'. Поточні записи буде замінено.');return}
    
    data=next;picked=null;slide=null;notice='Дані імпортовано.';save();render();
  }});
  const copy=el('button',{textContent:'Скопіювати дані',onclick:async()=>{
    const value=backupText();
    try{await navigator.clipboard.writeText(value);say('Скопійовано.')}
    catch(e){area.value=value;reset();area.focus();area.select();say('Скопіюйте виділений текст вручну.')}
  }});
  const download=el('button',{textContent:'Зберегти у файл',onclick:async()=>{
    try{const a=el('a',{href:URL.createObjectURL(new Blob([backupText()],{type:'application/json'})),download:'shchodennyk.json'});
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);say('Файл збережено в завантаженнях.')}catch(e){say('Файл не збережено. Спробуйте «Скопіювати дані».')}
  }});
  return el('div',{className:'box'},el('h2',{textContent:'Експорт та імпорт'}),
    el('div',{className:'chips',style:'margin:10px 0 16px'},download,copy),
    el('label',{textContent:'Файл для імпорту'},file),area,el('div',{className:'chips'},apply),msg);
}
function themeBox(){
  const s=el('select',{onchange:()=>setTheme(s.value)},...[['','Як на пристрої'],['light','Світла'],['dark','Темна']].map(([value,textContent])=>el('option',{value,textContent})));
  s.value=theme;
  return el('div',{className:'box quick',style:'margin-top:20px'},el('label',{textContent:'Тема оформлення'},s));
}
function fit(){
  const c=document.querySelector('.car');
  if(c)c.style.height=Math.max(280,innerHeight-c.getBoundingClientRect().top-scrollY-$('nav').offsetHeight-12)+'px';
}
window.onresize=fit;
document.fonts?.ready.then(fit);
function renderWeek(view){
  if(!data.lessons.length){view.replaceChildren(el('p',{className:'mut',textContent:'Уроків поки немає. Додайте їх у вкладці «Налаштування».'}));return}
  const of=i=>data.lessons.filter(l=>+l.day===i).sort((a,b)=>(a.start||'').localeCompare(b.start||''));
  const days=[...DAYS.keys()].filter(i=>of(i).length||!data.hidden.includes(i)),today=dow(new Date());
  let k=days.indexOf(slide);
  if(k<0)k=Math.max(days.findIndex(i=>i>=today),0);
  slide=days[k];
  const cards=days.map(i=>el('section',{className:'box slide'+(i===today?' today':'')},
    el('div',{className:'head'},el('h2',{textContent:DAYS[i]}),i===today&&el('span',{className:'mut',textContent:'сьогодні'})),
    ...of(i).map((l,n)=>el('div',{className:'lesson'},el('b',{textContent:n+1}),el('div',{},el('strong',{textContent:l.subject}),
      el('div',{className:'mut',textContent:[[l.start,l.end].filter(Boolean).join('–'),l.room].filter(Boolean).join(', ')})))),
    !of(i).length&&el('p',{className:'mut',textContent:'Уроків немає'})));
  const tabs=days.map((i,n)=>el('button',{textContent:SHORT[i],onclick:()=>car.scrollTo({left:cards[n].offsetLeft,behavior:'smooth'})}));
  const mark=()=>tabs.forEach((b,n)=>b.ariaCurrent=String(days[n]===slide));
  const car=el('div',{className:'car',onscroll:()=>{const n=Math.round(car.scrollLeft/(car.clientWidth+12));if(days[n]!==undefined){slide=days[n];mark()}}},...cards);
  view.replaceChildren(el('div',{className:'days'},...tabs),car);
  fit();car.scrollLeft=cards[k].offsetLeft;mark();
}

function el(tag,props,...kids){const n=Object.assign(document.createElement(tag),props);n.append(...kids.filter(Boolean));return n}
function row(type,it,main,meta,late){
  const open=el('button',{className:'open',onclick:()=>edit(type,it)},el('div',{textContent:main}),meta&&el('div',{className:late?'late':'mut',textContent:meta}));
  const check=type==='hw'&&el('input',{type:'checkbox',checked:!!it.done,ariaLabel:'Виконано: '+main,onchange:e=>{it.done=e.target.checked;save();render()}});
  return el('div',{className:'item'+(it.done?' done':'')},check,open);
}
function addBtn(type,preset,text){return el('button',{className:text?'add primary':'',textContent:text||'+',ariaLabel:text||'Додати урок: '+DAYS[preset.day],onclick:()=>edit(type,null,preset)})}

function render(){
  $('nav').replaceChildren(...Object.entries(TABS).map(([k,v])=>el('button',{textContent:v,ariaCurrent:String(k===tab),onclick:()=>{tab=k;picked=null;slide=null;location.hash=k;render();scrollTo(0,0)}})));
  const view=$('view');
  if(tab==='lessons'){renderWeek(view);return}
  if(tab==='settings'){
    const today=(new Date().getDay()+6)%7;
    const of=i=>data.lessons.filter(l=>+l.day===i).sort((a,b)=>(a.start||'').localeCompare(b.start||''));
    const gone=i=>data.hidden.includes(i)&&!of(i).length;
    const all=[...DAYS.keys()],off=all.filter(gone);
    view.replaceChildren(el('h2',{textContent:'Редактор розкладу',style:'margin-bottom:10px'}),el('div',{className:'week'},...all.filter(i=>!gone(i)).map(i=>{
      const name=DAYS[i],list=of(i);
      return el('section',{className:'box'+(i===today?' today':'')},
        el('div',{className:'head'},el('h2',{textContent:name}),addBtn('lessons',{day:i})),
        ...list.map(l=>row('lessons',l,l.subject,[[l.start,l.end].filter(Boolean).join('–'),l.room].filter(Boolean).join(', '))),
        !list.length&&el('div',{className:'mut',textContent:'Уроків немає'}),
        !list.length&&el('button',{className:'link',textContent:'Прибрати день',ariaLabel:'Прибрати день: '+name,onclick:()=>{data.hidden=[...new Set([...data.hidden,i])];save();render()}}));
    })),off.length?el('div',{className:'chips'},el('span',{className:'mut',textContent:'Повернути день:'}),
      ...off.map(i=>el('button',{textContent:'+ '+DAYS[i],onclick:()=>{data.hidden=data.hidden.filter(x=>x!==i);save();render()}}))):'');
    view.append(themeBox(),backupBox());
    return;
  }
  if(tab==='hw'){renderHw(view);return}
  const list=[...data.notes].sort((a,b)=>b.id.localeCompare(a.id));
  view.replaceChildren(addBtn(tab,{},'Додати нотатку'),el('div',{className:'list'},...list.map(it=>el('div',{className:'box'},row(tab,it,it.title,it.text)))),
    list.length?'':el('p',{className:'mut',textContent:'Нотаток поки немає. Запишіть першу.'}));
}

function edit(type,item,preset={}){
  editing={type,id:item?.id};
  const v=item||preset;
  $('ftitle').textContent=(item?'Змінити ':'Додати ')+FORMS[type][0];
  $('fields').replaceChildren(...FORMS[type][1].map(([name,label,kind,req])=>{
    let input;
    if(kind==='day')input=el('select',{},...DAYS.map((d,i)=>el('option',{value:i,textContent:d})));
    else if(kind==='area')input=el('textarea',{rows:4,maxLength:4000});
    else input=el('input',{type:kind,maxLength:300});
    input.name=name;input.required=!!req;input.value=v[name]??'';
    if(name==='subject'){input.setAttribute('list','subs');$('subs').replaceChildren(...subjects().filter(([k])=>k).map(([,n])=>el('option',{value:n})))}
    return el('label',{textContent:label},input);
  }));
  $('del').hidden=!item;$('del').textContent='Видалити';
  $('dlg').showModal();
}
$('cancel').onclick=()=>$('dlg').close();
$('del').onclick=()=>{
  if($('del').textContent==='Видалити'){$('del').textContent='Точно видалити?';return}
  data[editing.type]=data[editing.type].filter(x=>x.id!==editing.id);
  $('dlg').close();save();render();
};
$('form').onsubmit=e=>{
  e.preventDefault();
  const values=Object.fromEntries(new FormData(e.target));
  const found=data[editing.type].find(x=>x.id===editing.id);
  if(found)Object.assign(found,values);
  else data[editing.type].push({id:newId(),...values});
  $('dlg').close();save();render();
};

function save(){
  data.t=Date.now();
  try{localStorage.setItem(KEY,JSON.stringify(data));status('Збережено в цьому браузері')}
  catch(e){status('Браузер не дозволяє зберігати дані')}
}
window.onhashchange=()=>{const h=location.hash.slice(1),next=TABS[h]?h:'lessons';if(next!==tab){tab=next;picked=null;render()}};
render();
status('Дані зберігаються в цьому браузері');
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
