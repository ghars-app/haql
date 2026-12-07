'use strict';
/* دفتر الحقل — تطبيق أعمال المزرعة. كل البيانات على الجهاز (localStorage). */

const DB_KEY = 'haql.v1';
const APP_VERSION = '1.0';
const WEEK = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

const SUG = {
  ops: ['ري','تسميد','رش','زراعة','شتل','حصاد','عزق','تقليم','تعشيب','تحضير أرض','تغطية','تحويض'],
  units: ['م³','لتر','كجم','شكارة','ساعة','فدان','قيراط','نقلة','عدد','طن'],
  materials: ['سماد يوريا','نترات نشادر','سوبر فوسفات','سلفات بوتاسيوم','سماد ورقي','مبيد حشري','مبيد فطري','محلول مغذي'],
  crops: ['قمح','برسيم','طماطم','خيار','بطيخ','بصل','بطاطس','بنجر','فلفل','باذنجان','ذرة','فول','فراولة','موالح','عنب','مانجو','ورد'],
  expCats: ['بذور','شتلات','أسمدة','مبيدات','عمالة','وقود','نقل','صيانة','إيجار أرض','كهرباء','مياه','أخرى'],
  items: ['سماد يوريا','نترات نشادر','سوبر فوسفات','سلفات بوتاسيوم','مبيد حشري','مبيد فطري','خرطوم ري','مواسير','شكاير','بذور'],
  itemUnits: ['كجم','شكارة','لتر','عدد','طن','متر'],
  areaUnits: ['فدان','قيراط','دونم','متر مربع']
};

/* ---------- التخزين ---------- */
function blank(){
  return { v:1, farms:[], plots:[], ops:[], workers:[], att:[], pay:[], items:[], moves:[], expenses:[], tasks:[], done:[], meta:{created:new Date().toISOString()} };
}
function loadDB(){
  try{
    const raw = localStorage.getItem(DB_KEY);
    if(!raw) return blank();
    const d = JSON.parse(raw);
    const base = blank();
    Object.keys(base).forEach(k=>{ if(d[k]===undefined) d[k]=base[k]; });
    /* ترحيل: منجز قديم من غير workerId ياخده من المهمة */
    d.done.forEach(x=>{
      if(!x.workerId && x.taskId){ const t=byId(d.tasks, x.taskId); if(t) x.workerId=t.workerId; }
    });
    return d;
  }catch(e){ return blank(); }
}
let DB = loadDB();
function saveDB(){
  try{
    localStorage.setItem(DB_KEY, JSON.stringify(DB));
    return true;
  }catch(e){
    toast('مش قادر يحفظ على الجهاز — المساحة مليانة');
    return false;
  }
}
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }

/* ---------- أدوات ---------- */
const $ = (s,r=document)=>r.querySelector(s);
function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function money(n){ const v=Math.round((+n||0)*100)/100; return v.toLocaleString('en-US',{maximumFractionDigits:2}); }
function iso(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function today(){ return iso(new Date()); }
function fmtDate(s){ if(!s) return ''; const p=String(s).split('-'); return (+p[2])+'/'+(+p[1])+'/'+p[0]; }
function weekdayOf(s){ const d=new Date(s+'T12:00:00'); return WEEK[d.getDay()]||''; }
function monthKey(s){ return String(s||'').slice(0,7); }
function fmtMonth(k){ const p=k.split('-'); return MONTHS[(+p[1])-1]+' '+p[0]; }
function sum(arr,key){ return arr.reduce((s,x)=>s+(+x[key]||0),0); }
function byId(arr,id){ return arr.find(x=>x.id===id); }
function uniq(a){ return [...new Set(a.filter(Boolean))]; }
function toast(msg){
  const t=$('#toast'); t.textContent=msg; t.hidden=false;
  clearTimeout(toast._t); toast._t=setTimeout(()=>{ t.hidden=true; }, 1800);
}
function farmName(id){ const f=byId(DB.farms,id); return f?f.name:''; }
function plotLabel(id){ const p=byId(DB.plots,id); if(!p) return ''; const f=farmName(p.farmId); return (f? f+' / ':'')+p.name; }
function workerName(id){ const w=byId(DB.workers,id); return w?w.name:''; }
function itemName(id){ const i=byId(DB.items,id); return i?i.name:''; }

/* أرصدة */
function workerDues(wid){
  const earned = sum(DB.att.filter(a=>a.workerId===wid), 'wage') + sum(DB.done.filter(d=>d.workerId===wid), 'wage');
  const paid = sum(DB.pay.filter(p=>p.workerId===wid), 'amount');
  return earned - paid;
}
function stockQty(iid){
  let q=0;
  DB.moves.filter(m=>m.itemId===iid).forEach(m=>{ q += (m.type==='in'? 1 : -1) * (+m.qty||0); });
  return Math.round(q*1000)/1000;
}
function plotOps(pid){ return DB.ops.filter(o=>o.plotId===pid); }
function plotSpend(pid){ return sum(plotOps(pid),'cost') + sum(DB.expenses.filter(e=>e.plotId===pid),'amount'); }

/* ---------- النوافذ ---------- */
function openSheet(html){
  const s=$('#sheet');
  s.innerHTML='<div class="sheet-card">'+html+'</div>';
  s.hidden=false;
}
function closeSheet(){ const s=$('#sheet'); s.hidden=true; s.innerHTML=''; }
function sheetHead(title){
  return '<div class="sheet-head"><h2>'+esc(title)+'</h2><button type="button" class="x" data-act="close">✕</button></div>';
}
function fieldHTML(f, value){
  const v = value==null ? '' : String(value);
  const req = f.required ? ' required' : '';
  if(f.type==='select'){
    const opts=(f.options||[]).map(o=>'<option value="'+esc(o.value)+'"'+(String(o.value)===v?' selected':'')+'>'+esc(o.label)+'</option>').join('');
    return '<label class="fld"><span>'+esc(f.label)+'</span><select name="'+f.name+'"'+req+'>'+opts+'</select></label>';
  }
  if(f.type==='textarea'){
    return '<label class="fld"><span>'+esc(f.label)+'</span><textarea name="'+f.name+'" rows="2">'+esc(v)+'</textarea></label>';
  }
  if(f.type==='number'){
    return '<label class="fld"><span>'+esc(f.label)+'</span><input name="'+f.name+'" type="number" step="any" inputmode="decimal" value="'+esc(v)+'"'+req+'/></label>';
  }
  if(f.type==='date'){
    return '<label class="fld"><span>'+esc(f.label)+'</span><input name="'+f.name+'" type="date" value="'+esc(v)+'"'+req+'/></label>';
  }
  const list = (f.suggest&&f.suggest.length) ? ' list="dl-'+f.name+'"' : '';
  const dl = list ? '<datalist id="dl-'+f.name+'">'+f.suggest.map(s=>'<option value="'+esc(s)+'"></option>').join('')+'</datalist>' : '';
  return '<label class="fld"><span>'+esc(f.label)+'</span><input name="'+f.name+'" type="text" value="'+esc(v)+'"'+list+req+'/>'+dl+'</label>';
}
function openForm(cfg){
  const fields = cfg.fields;
  const vals = cfg.values || {};
  const body = fields.map(f=>{
    if(f.half) return '';
    return fieldHTML(f, vals[f.name]!==undefined?vals[f.name]:f.value);
  }).join('');
  openSheet(
    sheetHead(cfg.title)+
    '<form class="form" id="theform">'+body+
      '<div class="form-actions">'+
        '<button type="submit" class="btn primary">'+esc(cfg.submitLabel||'حفظ')+'</button>'+
        (cfg.onDelete?'<button type="button" class="btn danger" data-act="formDelete">حذف</button>':'')+
        '<button type="button" class="btn ghost" data-act="close">إلغاء</button>'+
      '</div>'+
    '</form>'
  );
  const form=$('#theform');
  if(cfg.onMount) cfg.onMount(form);
  form.addEventListener('submit', ev=>{
    ev.preventDefault();
    const fd=new FormData(form);
    const out={};
    fields.forEach(f=>{ out[f.name]= fd.get(f.name)!=null ? String(fd.get(f.name)).trim() : ''; });
    cfg.onSave(out);
  });
  if(cfg.onDelete){
    $('#sheet').querySelector('[data-act="formDelete"]').addEventListener('click', ()=>{
      askConfirm('متأكد إنك عايز تحذف؟ مفيش رجوع بعد كده.', cfg.onDelete, 'أيوه، احذف');
    });
  }
}
function plotOptions(includeEmpty){
  const opts=[];
  if(includeEmpty) opts.push({value:'',label:'— من غير قطعة —'});
  DB.farms.forEach(f=>{
    const ps=DB.plots.filter(p=>p.farmId===f.id);
    ps.forEach(p=>opts.push({value:p.id,label:f.name+' / '+p.name}));
  });
  DB.plots.filter(p=>!byId(DB.farms,p.farmId)).forEach(p=>opts.push({value:p.id,label:p.name}));
  return opts;
}
function farmOptions(includeEmpty){
  const o = DB.farms.map(f=>({value:f.id,label:f.name}));
  if(includeEmpty) o.unshift({value:'',label:'— من غير مزرعة —'});
  return o;
}

/* ---------- التوجيه ---------- */
const state = { route:'home', opsMonth:'', opsPlot:'', expMonth:'' };

function go(route){
  state.route = route;
  if(location.hash !== '#/'+route){ location.hash = '#/'+route; }
  render(true);
}
function render(scrollTop){
  const r = state.route || 'home';
  let h='';
  if(r==='ops') h=vOps();
  else if(r==='workers') h=vWorkers();
  else if(r==='store') h=vStore();
  else if(r==='expenses') h=vExpenses();
  else if(r==='plots') h=vPlots();
  else if(r==='backup') h=vBackup();
  else h=vHome();
  $('#app').innerHTML = h;
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on', b.dataset.route===r));
  const d=new Date();
  $('#todayline').textContent = WEEK[d.getDay()]+' '+d.getDate()+' '+MONTHS[d.getMonth()]+' '+d.getFullYear();
  if(scrollTop!==false) window.scrollTo(0,0);
}
function emptyBox(title, text, actionHtml){
  return '<div class="empty"><b>'+esc(title)+'</b>'+esc(text)+(actionHtml?'<div style="margin-top:12px">'+actionHtml+'</div>':'')+'</div>';
}
function opRow(o){
  const sub=[];
  if(o.qty) sub.push(o.qty+(o.unit?' '+o.unit:''));
  if(o.material) sub.push(o.material);
  if(o.workers) sub.push(o.workers+' عامل');
  if(o.note) sub.push(o.note);
  return '<button class="row" data-act="editOp" data-id="'+o.id+'">'
    +'<div class="row-main"><div class="row-title">'+esc(o.type||'عملية')
    +(o.plotId?' <span class="muted" style="font-weight:400;font-size:13px">'+esc(plotLabel(o.plotId))+'</span>':'')+'</div>'
    +(sub.length?'<div class="row-sub">'+esc(sub.join(' · '))+'</div>':'')
    +(state.route!=='ops'?'<div class="row-sub">'+esc(fmtDate(o.date))+'</div>':'')
    +'</div>'
    +(o.cost?'<div class="row-end">'+money(o.cost)+' ج.م</div>':'')
    +'</button>';
}
function attRow(a){
  const w=byId(DB.workers,a.workerId);
  return '<button class="row" data-act="editAtt" data-id="'+a.id+'">'
    +'<div class="row-main"><div class="row-title">'+esc(w?w.name:'عامل')+' <span class="badge">'+esc(a.days==0.5?'نص يوم':'يوم')+'</span></div>'
    +'<div class="row-sub">'+esc(fmtDate(a.date))+(a.plotId?' · '+esc(plotLabel(a.plotId)):'')+(a.note?' · '+esc(a.note):'')+'</div></div>'
    +'<div class="row-end">'+money(a.wage)+' ج.م</div></button>';
}

/* ---------- الرئيسية ---------- */
function vHome(){
  const t=today(), mk=monthKey(t);
  const opsToday=DB.ops.filter(o=>o.date===t);
  const attToday=DB.att.filter(a=>a.date===t);
  const spent=sum(DB.expenses.filter(x=>monthKey(x.date)===mk),'amount')+sum(DB.ops.filter(o=>monthKey(o.date)===mk),'cost');
  const low=DB.items.filter(i=>i.min!=='' && i.min!=null && stockQty(i.id)<=+i.min);
  const dues=DB.workers.map(w=>({w:w,b:workerDues(w.id)})).filter(x=>x.b>0.009);
  const openTasks=DB.tasks.filter(t=>taskStatus(t)!=='done');
  const recent=DB.ops.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5);
  let h='';
  h+='<div class="stats">'
    +'<div class="stat"><b>'+opsToday.length+'</b><span>عمليات النهاردة</span></div>'
    +'<div class="stat"><b>'+(Math.round(attToday.reduce((s,a)=>s+(+a.days||0),0)*10)/10)+'</b><span>عمال النهاردة</span></div>'
    +'<div class="stat"><b>'+money(spent)+'</b><span>مصاريف الشهر (ج.م)</span></div>'
    +'</div>';
  h+='<div class="quick">'
    +'<button class="q" data-act="addOp"><i>＋</i><span>عملية</span></button>'
    +'<button class="q" data-act="addAtt"><i>👷</i><span>حضور عمال</span></button>'
    +'<button class="q" data-act="addExpense"><i>💵</i><span>مصروف</span></button>'
    +'<button class="q" data-act="addMove"><i>📦</i><span>حركة مخزن</span></button>'
    +'</div>';
  if(!DB.farms.length && !DB.plots.length && !DB.ops.length){
    h+='<div class="card intro"><h3>ابدأ من هنا</h3>'
      +'<ol><li>ضيف مزرعة أو عميل، وبعدها قطع الأرض اللي بتشتغل عليها.</li>'
      +'<li>سجل شغل النهاردة: ري، تسميد، رش، حصاد — بالكمية والتكلفة.</li>'
      +'<li>سجل حضور العمال بأجرهم، والمصاريف، والمخزن.</li></ol>'
      +'<button class="btn primary wide" data-act="addFarm">ضيف أول مزرعة</button>'
      +'<div class="hint">كل حاجة بتتحفظ على جهازك انت بس، والتطبيق بيشتغل بدون إنترنت.</div></div>';
  }
  if(low.length || dues.length || openTasks.length){
    let al='';
    low.forEach(i=>{ al+='<div class="kv"><span>'+esc(i.name)+' في المخزن</span><b class="badge warn">'+stockQty(i.id)+' '+(i.unit||'')+'</b></div>'; });
    dues.forEach(x=>{ al+='<div class="kv"><span>مستحق لـ '+esc(x.w.name)+'</span><b>'+money(x.b)+' ج.م</b></div>'; });
    openTasks.forEach(t=>{ al+='<div class="kv"><span>مهمة مفتوحة: '+esc(t.title)+'</span><b>'+esc(((byId(DB.workers,t.workerId)||{}).name)||'')+'</b></div>'; });
    h+='<div class="card"><div class="sec-h" style="margin-bottom:6px"><h2>محتاج نظرة</h2></div>'+al+'</div>';
  }
  h+='<div class="sec-h"><h2>آخر العمليات</h2><button data-act="go" data-route="ops">الكل</button></div>';
  h+= recent.length ? '<div class="rows">'+recent.map(opRow).join('')+'</div>'
     : emptyBox('مفيش عمليات لسه','اضغط «عملية» وسجل أول شغل.');
  h+='<div style="height:14px"></div>';
  h+='<div class="rows"><button class="row" data-act="go" data-route="plots">'
    +'<div class="row-main"><div class="row-title">المزارع والقطع</div><div class="row-sub">'
    +esc(DB.farms.length? DB.farms.length+' مزرعة · '+DB.plots.length+' قطعة' : 'ضيف مزرعتك وقطعها')
    +'</div></div><div class="row-end">›</div></button></div>';
  return h;
}

/* ---------- العمليات ---------- */
function vOps(){
  const months=uniq(DB.ops.map(o=>monthKey(o.date))).sort().reverse();
  let list=DB.ops.slice();
  if(state.opsMonth) list=list.filter(o=>monthKey(o.date)===state.opsMonth);
  if(state.opsPlot) list=list.filter(o=>o.plotId===state.opsPlot);
  list.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  let h='<div class="filters">'
    +'<select data-act="filterMonth"><option value="">كل الشهور</option>'
    +months.map(m=>'<option value="'+m+'"'+(state.opsMonth===m?' selected':'')+'>'+fmtMonth(m)+'</option>').join('')
    +'</select>'
    +'<select data-act="filterPlot"><option value="">كل القطع</option>'
    +plotOptions(false).map(o=>'<option value="'+o.value+'"'+(state.opsPlot===o.value?' selected':'')+'>'+esc(o.label)+'</option>').join('')
    +'</select></div>';
  h+='<button class="btn primary wide" data-act="addOp">+ عملية جديدة</button><div style="height:12px"></div>';
  if(!list.length){
    h+=emptyBox('مفيش عمليات هنا','سجل ري، تسميد، رش، حصاد أو أي شغل بالكمية والتكلفة.');
  }else{
    let cur=null, group=[];
    const flush=()=>{ if(!group.length) return; h+='<div class="rows">'+group.join('')+'</div>'; group=[]; };
    list.forEach(o=>{
      if(o.date!==cur){ flush(); cur=o.date; h+='<div class="day-h">'+esc(weekdayOf(cur)+' · '+fmtDate(cur))+'</div>'; }
      group.push(opRow(o));
    });
    flush();
  }
  return h;
}

/* ---------- العمال ---------- */
function vWorkers(){
  const total=DB.workers.reduce((s,w)=>s+Math.max(0,workerDues(w.id)),0);
  const t=today();
  const todayRows=DB.att.filter(a=>a.date===t);
  let h='<div class="stats" style="grid-template-columns:1fr 1fr">'
    +'<div class="stat"><b>'+DB.workers.length+'</b><span>عمال مسجلين</span></div>'
    +'<div class="stat"><b>'+money(total)+'</b><span>مستحقات (ج.م)</span></div></div>';
  h+='<div class="quick" style="grid-template-columns:1fr 1fr">'
    +'<button class="q" data-act="addAtt"><i>👷</i><span>تسجيل حضور</span></button>'
    +'<button class="q" data-act="addWorker"><i>＋</i><span>عامل جديد</span></button></div>';
  if(!DB.workers.length) return h+emptyBox('مفيش عمال','ضيف العمال اللي بيشتغلوا معاك بأجر اليوم، وبعدها سجل حضورهم وأجورهم.');
  h+='<div class="sec-h"><h2>العمال</h2></div>';
  h+='<div class="rows">'+DB.workers.map(w=>{
    const b=workerDues(w.id);
    const days=DB.att.filter(a=>a.workerId===w.id).length;
    return '<button class="row" data-act="openWorker" data-id="'+w.id+'">'
      +'<div class="row-main"><div class="row-title">'+esc(w.name)+'</div>'
      +'<div class="row-sub">'+esc((w.type==='fixed'? 'ثابت' : 'باليومية')+(w.wage? ' · '+money(w.wage)+' ج.م/يوم' : ' · من غير أجر محدد'))
      +esc(days? ' · '+days+' يوم مسجل':'')+'</div></div>'
      +(b>0.009? '<div class="row-end">'+money(b)+' ج.م</div>' : '<div class="row-end muted" style="font-weight:400">مسدد</div>')
      +'</button>';
  }).join('')+'</div>';
  h+='<div style="height:16px"></div>'+tasksSection();
  if(todayRows.length){
    h+='<div class="day-h">حضور النهاردة</div><div class="rows">'+todayRows.map(attRow).join('')+'</div>';
  }
  return h;
}
function openWorker(id){
  const w=byId(DB.workers,id); if(!w) return;
  const att=DB.att.filter(a=>a.workerId===id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const pay=DB.pay.filter(p=>p.workerId===id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const b=workerDues(id);
  let html=sheetHead(w.name);
  html+='<div class="kv"><span>نوع العامل</span><b>'+(w.type==='fixed'? 'ثابت':'باليومية (متغير)')+'</b></div>';
  html+='<div class="kv"><span>أجر اليوم</span><b>'+(w.wage? money(w.wage)+' ج.م':'—')+'</b></div>';
  html+='<div class="kv"><span>المستحق له</span><b>'+(b>0.009? money(b)+' ج.م':'مسدد')+'</b></div>';
  if(w.phone) html+='<div class="kv"><span>تليفون</span><b dir="ltr">'+esc(w.phone)+'</b></div>';
  html+='<div class="form-actions" style="margin:12px 0">'
    +'<button type="button" class="btn primary" data-act="attFor" data-id="'+w.id+'">تسجيل حضور</button>'
    +'<button type="button" class="btn ghost" data-act="payFor" data-id="'+w.id+'">تسجيل دفعة</button>'
    +'<button type="button" class="btn ghost" data-act="editWorker" data-id="'+w.id+'">تعديل بيانات العامل</button>'
    +'</div>';
  if(att.length) html+='<div class="day-h">الحضور</div><div class="rows">'+att.slice(0,30).map(attRow).join('')+'</div>';
  if(pay.length){
    html+='<div class="day-h">الدفعات</div><div class="rows">'+pay.slice(0,30).map(p=>
      '<button class="row" data-act="editPay" data-id="'+p.id+'"><div class="row-main"><div class="row-title">دفعة</div>'
      +'<div class="row-sub">'+esc(fmtDate(p.date)+(p.note? ' · '+p.note : ''))+'</div></div>'
      +'<div class="row-end">'+money(p.amount)+' ج.م</div></button>').join('')+'</div>';
  }
  if(!att.length && !pay.length) html+='<div class="hint">لسه مفيش حضور ولا دفعات مسجلة.</div>';
  openSheet(html);
}

/* ---------- المخزن ---------- */
function vStore(){
  const low=DB.items.filter(i=>i.min!=='' && i.min!=null && stockQty(i.id)<=+i.min);
  let h='<div class="quick" style="grid-template-columns:1fr 1fr">'
    +'<button class="q" data-act="addMove"><i>📦</i><span>حركة مخزن</span></button>'
    +'<button class="q" data-act="addItem"><i>＋</i><span>صنف جديد</span></button></div>';
  if(!DB.items.length) return h+emptyBox('المخزن فاضي','ضيف الأصناف اللي بتتعامل بيها: أسمدة، مبيدات، خراطيم، شكاير... وبعدها سجل اللي داخل واللي خارج.');
  h+='<div class="sec-h"><h2>الأصناف ('+DB.items.length+')</h2>'
    +(low.length? '<span class="badge warn">'+low.length+' تحت الحد الأدنى</span>':'')+'</div>';
  h+='<div class="rows">'+DB.items.map(i=>{
    const q=stockQty(i.id);
    const isLow = i.min!=='' && i.min!=null && q<=+i.min;
    return '<button class="row" data-act="openItem" data-id="'+i.id+'">'
      +'<div class="row-main"><div class="row-title">'+esc(i.name)+'</div>'
      +'<div class="row-sub">'+esc((i.min!==''&&i.min!=null)? 'حد أدنى '+i.min+' '+(i.unit||'') : 'من غير حد أدنى')+'</div></div>'
      +'<div class="row-end">'+(isLow? '<span class="badge off">'+q+' '+esc(i.unit||'')+'</span>' : q+' '+esc(i.unit||''))+'</div>'
      +'</button>';
  }).join('')+'</div>';
  return h;
}
function openItem(id){
  const it=byId(DB.items,id); if(!it) return;
  const moves=DB.moves.filter(m=>m.itemId===id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  let html=sheetHead(it.name);
  html+='<div class="kv"><span>الرصيد الحالي</span><b>'+stockQty(id)+' '+esc(it.unit||'')+'</b></div>';
  if(it.min!=='' && it.min!=null) html+='<div class="kv"><span>الحد الأدنى</span><b>'+esc(it.min)+' '+esc(it.unit||'')+'</b></div>';
  html+='<div class="form-actions" style="margin:12px 0">'
    +'<button type="button" class="btn primary" data-act="moveFor" data-id="'+it.id+'" data-type="in">وارد للمخزن</button>'
    +'<button type="button" class="btn ghost" data-act="moveFor" data-id="'+it.id+'" data-type="out">منصرف من المخزن</button>'
    +'<button type="button" class="btn ghost" data-act="editItem" data-id="'+it.id+'">تعديل الصنف</button>'
    +'</div>';
  if(moves.length){
    html+='<div class="day-h">الحركات</div><div class="rows">'+moves.slice(0,30).map(m=>
      '<button class="row" data-act="editMove" data-id="'+m.id+'"><div class="row-main"><div class="row-title">'
      +(m.type==='in'? '<span class="badge">وارد</span>' : '<span class="badge off">منصرف</span>')
      +'</div><div class="row-sub">'+esc(fmtDate(m.date)+(m.note? ' · '+m.note : ''))+'</div></div>'
      +'<div class="row-end">'+esc(m.qty)+' '+esc(it.unit||'')+'</div></button>').join('')+'</div>';
  }else{
    html+='<div class="hint">لسه مفيش حركات على الصنف ده.</div>';
  }
  openSheet(html);
}

/* ---------- المصاريف ---------- */
function vExpenses(){
  const months=uniq(DB.expenses.map(e=>monthKey(e.date))).sort().reverse();
  if(!state.expMonth) state.expMonth=monthKey(today());
  let list=DB.expenses.slice();
  if(state.expMonth) list=list.filter(e=>monthKey(e.date)===state.expMonth);
  list.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const total=sum(list,'amount');
  const cats={};
  list.forEach(e=>{ const k=e.category||'أخرى'; cats[k]=(cats[k]||0)+(+e.amount||0); });
  const catRows=Object.keys(cats).sort((a,b)=>cats[b]-cats[a]).map(k=>
    '<div class="kv"><span>'+esc(k)+'</span><b>'+money(cats[k])+' ج.م</b></div>').join('');
  let h='<div class="filters"><select data-act="filterExpMonth">'
    +'<option value="">كل الشهور</option>'
    +months.map(m=>'<option value="'+m+'"'+(state.expMonth===m?' selected':'')+'>'+fmtMonth(m)+'</option>').join('')
    +'</select></div>';
  h+='<div class="stats" style="grid-template-columns:1fr 1fr">'
    +'<div class="stat"><b>'+money(total)+'</b><span>إجمالي المصاريف (ج.م)</span></div>'
    +'<div class="stat"><b>'+list.length+'</b><span>عدد المصاريف</span></div></div>';
  h+='<button class="btn primary wide" data-act="addExpense">+ مصروف جديد</button><div style="height:12px"></div>';
  if(catRows) h+='<div class="card"><div class="sec-h" style="margin-bottom:4px"><h2>حسب النوع</h2></div>'+catRows+'</div>';
  if(!list.length){
    h+=emptyBox('مفيش مصاريف هنا','سجل أي مبلغ دفعته: بذور، أسمدة، مبيدات، عمالة، نقل...');
  }else{
    let cur=null, group=[];
    const flush=()=>{ if(group.length) h+='<div class="rows">'+group.join('')+'</div>'; group=[]; };
    list.forEach(e=>{
      if(e.date!==cur){ flush(); cur=e.date; h+='<div class="day-h">'+esc(weekdayOf(cur)+' · '+fmtDate(cur))+'</div>'; }
      group.push('<button class="row" data-act="editExpense" data-id="'+e.id+'">'
        +'<div class="row-main"><div class="row-title">'+esc(e.category||'مصروف')+'</div>'
        +'<div class="row-sub">'+esc([plotLabel(e.plotId), e.note].filter(Boolean).join(' · ')||'—')+'</div></div>'
        +'<div class="row-end">'+money(e.amount)+' ج.م</div></button>');
    });
    flush();
  }
  return h;
}

/* ---------- المزارع والقطع ---------- */
function vPlots(){
  let h='<div class="quick" style="grid-template-columns:1fr 1fr">'
    +'<button class="q" data-act="addFarm"><i>＋</i><span>مزرعة / عميل</span></button>'
    +'<button class="q" data-act="addPlot"><i>🌱</i><span>قطعة أرض</span></button></div>';
  if(!DB.farms.length && !DB.plots.length){
    return h+emptyBox('مفيش مزارع ولا قطع','ضيف المزرعة أو العميل اللي بتشتغل معاه، وبعدها قطع الأرض اللي فيها المحصول.');
  }
  h+=DB.farms.map(f=>{
    const ps=DB.plots.filter(p=>p.farmId===f.id);
    let card='<div class="card"><div class="sec-h" style="margin-bottom:4px">'
      +'<h2 style="color:var(--ink);font-size:16px">'+esc(f.name)+'</h2>'
      +'<button class="linklike" data-act="editFarm" data-id="'+f.id+'">تعديل</button></div>';
    if(f.owner) card+='<div class="row-sub" style="margin-bottom:4px">'+esc(f.owner)+(f.phone? ' · '+esc(f.phone):'')+'</div>';
    if(ps.length){
      card+='<div class="rows" style="box-shadow:none">'+ps.map(p=>
        '<button class="row" data-act="editPlot" data-id="'+p.id+'" style="padding-inline:0">'
        +'<div class="row-main"><div class="row-title">'+esc(p.name)+'</div>'
        +'<div class="row-sub">'+esc([p.crop, (p.area? p.area+' '+(p.areaUnit||'فدان'):''), (plotOps(p.id).length? plotOps(p.id).length+' عملية':'')].filter(Boolean).join(' · ')||'—')+'</div></div>'
        +'<div class="row-end">'+money(plotSpend(p.id))+' ج.م</div></button>').join('')+'</div>';
    }else{
      card+='<div class="hint">مفيش قطع في المزرعة دي لسه.</div>';
    }
    card+='<button class="btn ghost small" style="margin-top:10px" data-act="addPlot" data-id="'+f.id+'">+ قطعة في '+esc(f.name)+'</button>';
    card+='</div>';
    return card;
  }).join('');
  const orphans=DB.plots.filter(p=>!byId(DB.farms,p.farmId));
  if(orphans.length){
    h+='<div class="card"><div class="sec-h" style="margin-bottom:4px"><h2 style="color:var(--ink);font-size:16px">قطع من غير مزرعة</h2></div>'
      +'<div class="rows" style="box-shadow:none">'+orphans.map(p=>
        '<button class="row" data-act="editPlot" data-id="'+p.id+'" style="padding-inline:0"><div class="row-main">'
        +'<div class="row-title">'+esc(p.name)+'</div><div class="row-sub">'+esc(p.crop||'—')+'</div></div><div class="row-end">›</div></button>').join('')
      +'</div></div>';
  }
  return h;
}

/* ---------- الإعدادات والنسخ الاحتياطي ---------- */
function vBackup(){
  let bytes=0;
  try{ bytes=new Blob([JSON.stringify(DB)]).size; }catch(e){}
  const counts=[
    ['مزارع', DB.farms.length], ['قطع', DB.plots.length], ['عمليات', DB.ops.length],
    ['عمال', DB.workers.length], ['حضور', DB.att.length], ['دفعات', DB.pay.length],
    ['أصناف مخزن', DB.items.length], ['حركات مخزن', DB.moves.length], ['مصاريف', DB.expenses.length],
    ['مهام', DB.tasks.length], ['منجز مهام', DB.done.length]
  ];
  let h='<div class="card"><div class="sec-h" style="margin-bottom:6px"><h2 style="color:var(--ink);font-size:16px">نسخة احتياطية</h2></div>'
    +'<div class="hint" style="margin-top:0">بياناتك محفوظة على جهازك انت بس. اعمل نسخة احتياطية كل فترة، أو قبل ما تمسح التطبيق أو تغير الموبايل.</div>'
    +'<div class="form-actions" style="margin-top:12px">'
    +'<button class="btn primary" data-act="export">تنزيل نسخة احتياطية (ملف)</button>'
    +'<label class="btn ghost" style="text-align:center">استرجاع من ملف<input type="file" id="importfile" accept=".json,application/json" hidden/></label>'
    +'</div></div>';
  h+='<div class="card"><div class="sec-h" style="margin-bottom:6px"><h2 style="color:var(--ink);font-size:16px">البيانات</h2></div>'
    +counts.map(c=>'<div class="kv"><span>'+c[0]+'</span><b>'+c[1]+'</b></div>').join('')
    +'<div class="kv"><span>حجم البيانات</span><b>'+(Math.round(bytes/1024*10)/10)+' ك.ب</b></div></div>';
  h+='<div class="card"><div class="sec-h" style="margin-bottom:6px"><h2 style="color:var(--ink);font-size:16px">التطبيق</h2></div>'
    +'<div class="kv"><span>الإصدار</span><b>'+APP_VERSION+'</b></div>'
    +'<div class="kv"><span>يشتغل بدون إنترنت</span><b>'+(navigator.serviceWorker&&navigator.serviceWorker.controller? 'أيوه، جاهز' : 'لسه بيتجهز')+'</b></div>'
    +'<div id="installwrap" style="margin-top:12px"></div>'
    +'<div class="hint">لو التطبيق مش متثبت: افتحه من كروم على الأندرويد، دوس على قائمة النقط التلاتة ⋮ واختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</div></div>';
  h+='<div class="card"><div class="sec-h" style="margin-bottom:6px"><h2 style="color:var(--red);font-size:16px">مسح البيانات</h2></div>'
    +'<div class="hint" style="margin-top:0">ده بيمسح كل حاجة على الجهاز نهائي. نزّل نسخة احتياطية الأول.</div>'
    +'<button class="btn danger wide" style="margin-top:12px" data-act="wipe">مسح كل البيانات</button></div>';
  return h;
}

/* ---------- النماذج ---------- */
function sugOps(){ return uniq(DB.ops.map(o=>o.type)).concat(SUG.ops); }
function sugUnits(){ return uniq(DB.ops.map(o=>o.unit)).concat(SUG.units); }
function sugMaterials(){ return uniq(DB.ops.map(o=>o.material)).concat(SUG.materials); }
function sugCrops(){ return uniq(DB.plots.map(p=>p.crop)).concat(SUG.crops); }
function sugExpCats(){ return uniq(DB.expenses.map(e=>e.category)).concat(SUG.expCats); }
function sugItems(){ return uniq(DB.items.map(i=>i.name)).concat(SUG.items); }

function opForm(existing){
  const isNew = !existing;
  openForm({
    title: isNew? 'عملية جديدة' : 'تعديل العملية',
    values: existing || {date: today()},
    fields: [
      {name:'date', label:'التاريخ', type:'date', required:true},
      {name:'plotId', label:'القطعة', type:'select', options:plotOptions(true)},
      {name:'type', label:'نوع العملية', type:'text', required:true, suggest:sugOps()},
      {name:'qty', label:'الكمية', type:'number'},
      {name:'unit', label:'الوحدة', type:'text', suggest:sugUnits()},
      {name:'material', label:'المادة / الصنف', type:'text', suggest:sugMaterials()},
      {name:'cost', label:'التكلفة (ج.م)', type:'number'},
      {name:'workers', label:'عدد العمال', type:'number'},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.ops.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast(isNew? 'اتسجلت العملية' : 'اتعدلت'); }
    },
    onDelete: existing? ()=>{
      DB.ops = DB.ops.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذفت'); }
    } : null
  });
}
function attForm(existing, opts){
  opts = opts||{};
  if(!DB.workers.length){ toast('ضيف عامل الأول'); return workerForm(null); }
  const wid = existing? existing.workerId : (opts.workerId||DB.workers[0].id);
  const w = byId(DB.workers, wid);
  openForm({
    title: existing? 'تعديل الحضور' : 'تسجيل حضور',
    values: existing ? {date:existing.date, workerId:existing.workerId, days:String(existing.days||1), wage:(existing.dayWage!==undefined? existing.dayWage : Math.round(((+existing.wage||0)/(+existing.days||1))*100)/100), plotId:existing.plotId, note:existing.note}
                    : {date: today(), workerId: wid, days:'1', wage: w? w.wage : ''},
    fields: [
      {name:'date', label:'التاريخ', type:'date', required:true},
      {name:'workerId', label:'العامل', type:'select', options:DB.workers.map(x=>({value:x.id,label:x.name}))},
      {name:'days', label:'الحضور', type:'select', options:[{value:'1',label:'يوم كامل'},{value:'0.5',label:'نص يوم'}]},
      {name:'wage', label:'أجر اليوم ده (ج.م)', type:'number'},
      {name:'plotId', label:'القطعة', type:'select', options:plotOptions(true)},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onMount(form){
      const sel=form.querySelector('[name=workerId]');
      if(!sel || existing) return;
      sel.addEventListener('change', ()=>{
        const ww=byId(DB.workers, sel.value);
        const wf=form.querySelector('[name=wage]');
        if(ww && wf && !wf.value) wf.value = ww.wage||'';
      });
    },
    onSave(v){
      const days = v.days==='0.5'? 0.5 : 1;
      const dayWage = +v.wage||0;
      const rec = Object.assign({}, v, {days:days, dayWage:dayWage, wage: Math.round(dayWage*days*100)/100});
      if(existing){ Object.assign(existing, rec); }
      else { rec.id=uid(); DB.att.push(rec); }
      if(saveDB()){ closeSheet(); render(false); toast('اتسجل الحضور'); }
    },
    onDelete: existing? ()=>{
      DB.att = DB.att.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذف'); }
    } : null
  });
}
function payForm(existing, opts){
  opts = opts||{};
  if(!DB.workers.length){ toast('ضيف عامل الأول'); return workerForm(null); }
  const wid = existing? existing.workerId : (opts.workerId||DB.workers[0].id);
  openForm({
    title: existing? 'تعديل الدفعة' : 'تسجيل دفعة',
    values: existing || {date: today(), workerId: wid, amount: opts.amount||''},
    fields: [
      {name:'date', label:'التاريخ', type:'date', required:true},
      {name:'workerId', label:'العامل', type:'select', options:DB.workers.map(x=>({value:x.id,label:x.name}))},
      {name:'amount', label:'المبلغ (ج.م)', type:'number', required:true},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.pay.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتسجلت الدفعة'); }
    },
    onDelete: existing? ()=>{
      DB.pay = DB.pay.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذفت'); }
    } : null
  });
}
function workerForm(existing){
  openForm({
    title: existing? 'تعديل العامل' : 'عامل جديد',
    values: existing || {type:'daily'},
    fields: [
      {name:'name', label:'الاسم', type:'text', required:true},
      {name:'type', label:'نوع العامل', type:'select', options:[{value:'daily',label:'باليومية (متغير)'},{value:'fixed',label:'ثابت'}]},
      {name:'phone', label:'التليفون', type:'text'},
      {name:'wage', label:'أجر اليوم (ج.م)', type:'number'},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.workers.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتحفظ'); }
    },
    onDelete: existing? ()=>{
      DB.workers = DB.workers.filter(x=>x.id!==existing.id);
      DB.att = DB.att.filter(x=>x.workerId!==existing.id);
      DB.pay = DB.pay.filter(x=>x.workerId!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذف'); }
    } : null
  });
}
function itemForm(existing){
  openForm({
    title: existing? 'تعديل الصنف' : 'صنف جديد',
    values: existing || {},
    fields: [
      {name:'name', label:'اسم الصنف', type:'text', required:true, suggest:sugItems()},
      {name:'unit', label:'الوحدة', type:'text', suggest:SUG.itemUnits},
      {name:'min', label:'الحد الأدنى (تنبيه لما يوصل له)', type:'number'},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.items.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتحفظ'); }
    },
    onDelete: existing? ()=>{
      DB.items = DB.items.filter(x=>x.id!==existing.id);
      DB.moves = DB.moves.filter(x=>x.itemId!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذف'); }
    } : null
  });
}
function moveForm(existing, opts){
  opts = opts||{};
  if(!DB.items.length){ toast('ضيف صنف الأول'); return itemForm(null); }
  const iid = existing? existing.itemId : (opts.itemId||DB.items[0].id);
  openForm({
    title: existing? 'تعديل الحركة' : 'حركة مخزن',
    values: existing || {date: today(), itemId: iid, type: opts.type||'in'},
    fields: [
      {name:'date', label:'التاريخ', type:'date', required:true},
      {name:'itemId', label:'الصنف', type:'select', options:DB.items.map(x=>({value:x.id,label:x.name}))},
      {name:'type', label:'الحركة', type:'select', options:[{value:'in',label:'وارد (دخل المخزن)'},{value:'out',label:'منصرف (خرج من المخزن)'}]},
      {name:'qty', label:'الكمية', type:'number', required:true},
      {name:'price', label:'سعر الوحدة (ج.م)', type:'number'},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.moves.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتحفظت الحركة'); }
    },
    onDelete: existing? ()=>{
      DB.moves = DB.moves.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذفت'); }
    } : null
  });
}
function expenseForm(existing){
  openForm({
    title: existing? 'تعديل المصروف' : 'مصروف جديد',
    values: existing || {date: today()},
    fields: [
      {name:'date', label:'التاريخ', type:'date', required:true},
      {name:'category', label:'النوع', type:'text', required:true, suggest:sugExpCats()},
      {name:'amount', label:'المبلغ (ج.م)', type:'number', required:true},
      {name:'plotId', label:'القطعة', type:'select', options:plotOptions(true)},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.expenses.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتحفظ المصروف'); }
    },
    onDelete: existing? ()=>{
      DB.expenses = DB.expenses.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذف'); }
    } : null
  });
}
function farmForm(existing){
  openForm({
    title: existing? 'تعديل المزرعة' : 'مزرعة / عميل جديد',
    values: existing || {},
    fields: [
      {name:'name', label:'اسم المزرعة أو العميل', type:'text', required:true},
      {name:'owner', label:'صاحب المزرعة', type:'text'},
      {name:'phone', label:'التليفون', type:'text'},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.farms.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتحفظ'); }
    },
    onDelete: existing? ()=>{
      DB.farms = DB.farms.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذفت'); }
    } : null
  });
}
function plotForm(existing, opts){
  opts = opts||{};
  openForm({
    title: existing? 'تعديل القطعة' : 'قطعة جديدة',
    values: existing || {farmId: opts.farmId || (DB.farms[0]? DB.farms[0].id : ''), areaUnit:'فدان'},
    fields: [
      {name:'name', label:'اسم القطعة', type:'text', required:true},
      {name:'farmId', label:'المزرعة', type:'select', options:farmOptions(true)},
      {name:'crop', label:'المحصول الحالي', type:'text', suggest:sugCrops()},
      {name:'area', label:'المساحة', type:'number'},
      {name:'areaUnit', label:'وحدة المساحة', type:'select', options:SUG.areaUnits.map(u=>({value:u,label:u}))},
      {name:'planting', label:'تاريخ الزراعة', type:'date'},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); }
      else { v.id=uid(); DB.plots.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast('اتحفظت القطعة'); }
    },
    onDelete: existing? ()=>{
      DB.plots = DB.plots.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذفت'); }
    } : null
  });
}

/* ---------- النسخ الاحتياطي ---------- */
function exportBackup(){
  const blob = new Blob([JSON.stringify(DB, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'haql-backup-'+today()+'.json';
  document.body.appendChild(a);
  a.click();
  setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 3000);
  toast('اتنزلت النسخة الاحتياطية');
}
function importFile(file){
  if(!file) return;
  const rd = new FileReader();
  rd.onload = ()=>{
    try{
      const d = JSON.parse(String(rd.result));
      if(!d || typeof d!=='object' || !d.v) throw new Error('bad');
      askConfirm('هيتم استبدال البيانات اللي على الجهاز باللي في الملف. تكمل؟', function(){
        const base = blank();
        Object.keys(base).forEach(k=>{ if(d[k]===undefined) d[k]=base[k]; });
        DB = d;
        if(saveDB()){ render(false); toast('اتسترجعت البيانات'); }
      }, 'أيوه، استرجع');
    }catch(err){ toast('الملف مش نسخة احتياطية صالحة'); }
  };
  rd.readAsText(file);
}
function wipe(){
  askConfirm('هيتم مسح كل البيانات من على الجهاز نهائي، ومفيش رجوع. نزّل نسخة احتياطية الأول لو محتاجها.', function(){
    DB = blank();
    saveDB();
    render(true);
    toast('اتمسحت كل البيانات');
  }, 'أيوه، امسح كل حاجة');
}

/* ---------- الأحداث ---------- */
document.addEventListener('click', function(e){
  const el = e.target.closest ? e.target.closest('[data-act]') : null;
  if(!el) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  if(act==='go'){ go(el.dataset.route); return; }
  if(act==='close'){ closeSheet(); return; }
  if(act==='addOp'){ opForm(null); return; }
  if(act==='editOp'){ const o=byId(DB.ops,id); if(o) opForm(o); return; }
  if(act==='addAtt'){ attForm(null,{}); return; }
  if(act==='editAtt'){ const a=byId(DB.att,id); if(a) attForm(a); return; }
  if(act==='attFor'){ closeSheet(); attForm(null,{workerId:id}); return; }
  if(act==='addPay'){ payForm(null,{}); return; }
  if(act==='editPay'){ const p=byId(DB.pay,id); if(p) payForm(p); return; }
  if(act==='payFor'){ closeSheet(); payForm(null,{workerId:id, amount: workerDues(id)>0? Math.round(workerDues(id)*100)/100 : ''}); return; }
  if(act==='addWorker'){ workerForm(null); return; }
  if(act==='editWorker'){ const w=byId(DB.workers,id); closeSheet(); if(w) workerForm(w); return; }
  if(act==='openWorker'){ openWorker(id); return; }
  if(act==='addItem'){ itemForm(null); return; }
  if(act==='editItem'){ const it=byId(DB.items,id); closeSheet(); if(it) itemForm(it); return; }
  if(act==='openItem'){ openItem(id); return; }
  if(act==='addMove'){ moveForm(null,{}); return; }
  if(act==='editMove'){ const m=byId(DB.moves,id); if(m) moveForm(m); return; }
  if(act==='moveFor'){ const t=el.dataset.type; closeSheet(); moveForm(null,{itemId:id, type:t}); return; }
  if(act==='addExpense'){ expenseForm(null); return; }
  if(act==='editExpense'){ const x=byId(DB.expenses,id); if(x) expenseForm(x); return; }
  if(act==='addFarm'){ farmForm(null); return; }
  if(act==='editFarm'){ const f=byId(DB.farms,id); if(f) farmForm(f); return; }
  if(act==='addPlot'){ plotForm(null,{farmId:id||''}); return; }
  if(act==='editPlot'){ const p=byId(DB.plots,id); if(p) plotForm(p); return; }
  if(act==='addTask'){ taskForm(null); return; }
  if(act==='openTask'){ openTask(id); return; }
  if(act==='editTask'){ const t=byId(DB.tasks,id); closeSheet(); if(t) taskForm(t); return; }
  if(act==='doneFor'){ closeSheet(); doneForm(null,{taskId:id}); return; }
  if(act==='editDone'){ const d=byId(DB.done,id); if(d) doneForm(d); return; }
  if(act==='export'){ exportBackup(); return; }
  if(act==='wipe'){ wipe(); return; }
  if(act==='install'){ doInstall(); return; }
});
document.addEventListener('change', function(e){
  const t = e.target;
  if(t && t.id==='importfile'){ importFile(t.files && t.files[0]); return; }
  if(!t || !t.dataset || !t.dataset.act) return;
  if(t.dataset.act==='filterMonth'){ state.opsMonth=t.value; render(false); }
  else if(t.dataset.act==='filterPlot'){ state.opsPlot=t.value; render(false); }
  else if(t.dataset.act==='filterExpMonth'){ state.expMonth=t.value; render(false); }
});

/* ---------- التثبيت ---------- */
let deferredPrompt = null;
function showInstall(){
  const wrap = document.getElementById('installwrap');
  if(!wrap) return;
  if(window.matchMedia('(display-mode: standalone)').matches){
    wrap.innerHTML = '<div class="kv"><span>الحالة</span><b>متثبت على الشاشة الرئيسية</b></div>';
    return;
  }
  wrap.innerHTML = (deferredPrompt? '<button class="btn primary wide" data-act="install">تثبيت التطبيق على الموبايل</button>' : '')
    + '<div class="hint">التثبيت: من كروم ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</div>';
}
function doInstall(){
  if(!deferredPrompt) return;
  deferredPrompt.prompt();
  deferredPrompt.userChoice.then(()=>{ deferredPrompt=null; showInstall(); });
}
window.addEventListener('beforeinstallprompt', function(e){
  e.preventDefault();
  deferredPrompt = e;
  showInstall();
});

/* ---------- الإقلاع ---------- */
let booted = false;
function boot(){
  if(booted) return;
  booted = true;
  const h = (location.hash||'').replace(/^#\/?/,'');
  if(h) state.route = h;
  render(true);
  const bar = document.getElementById('offlinebar');
  const upd = ()=>{ if(bar) bar.hidden = !!navigator.onLine; };
  window.addEventListener('online', upd);
  window.addEventListener('offline', upd);
  upd();
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('sw.js?v=7').then(()=>{}).catch(()=>{});
  }
  if(location.hash==='#/backup') showInstall();
  window.addEventListener('hashchange', function(){
    const r=(location.hash||'').replace(/^#\/?/,'') || 'home';
    state.route = r;
    render(true);
    if(r==='backup') showInstall();
  });
}
window.addEventListener('load', boot);
if(document.readyState==='complete' || document.readyState==='interactive'){ setTimeout(boot, 0); }

/* ---------- المهام والمنجز ---------- */
function taskPortion(tid){
  return DB.done.filter(d=>d.taskId===tid).reduce((s,d)=>s+(d.portion==='half'?0.5:1),0);
}
function taskStatus(t){
  const p=taskPortion(t.id);
  if(p>=1) return 'done';
  if(p>0) return 'partial';
  return 'open';
}
function doneRow(d){
  const w=byId(DB.workers,d.workerId); const t=byId(DB.tasks,d.taskId);
  return '<button class="row" data-act="editDone" data-id="'+d.id+'">'
    +'<div class="row-main"><div class="row-title">'+esc(w? w.name:'عامل')
    +' <span class="badge">'+(d.portion==='half'? 'نص يوم':'يوم')+'</span></div>'
    +'<div class="row-sub">'+esc((t? t.title:'مهمة')+(d.note? ' · '+d.note:'')+' · '+fmtDate(d.date))+'</div></div>'
    +'<div class="row-end">'+money(d.wage)+' ج.م</div></button>';
}
function tasksSection(){
  const open=DB.tasks.filter(t=>taskStatus(t)!=='done');
  const from=iso(new Date(Date.now()-6*86400000));
  const recentDone=DB.done.filter(d=>d.date && d.date>=from).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  let h='<div class="sec-h"><h2>المهام</h2><button data-act="addTask">إسناد مهمة</button></div>';
  if(!open.length && !recentDone.length){
    return h+'<div class="empty" style="padding:16px"><b>مفيش مهام</b>أسند مهمة لعامل بتاريخ، وسجل كل يوم خلّص فيه إيه.</div>';
  }
  if(open.length){
    h+='<div class="rows">'+open.map(t=>{
      const st=taskStatus(t);
      const w=byId(DB.workers,t.workerId);
      return '<button class="row" data-act="openTask" data-id="'+t.id+'">'
        +'<div class="row-main"><div class="row-title">'+esc(t.title)
        +' <span class="badge'+(st==='partial'?' warn':'')+'">'+(st==='partial'? 'شغال عليها':'مفتوحة')+'</span></div>'
        +'<div class="row-sub">'+esc([(w? w.name:''), (t.plotId? plotLabel(t.plotId):''), fmtDate(t.date)].filter(Boolean).join(' · '))+'</div></div>'
        +'<div class="row-end">'+(Math.round(taskPortion(t.id)*10)/10)+' يوم</div></button>';
    }).join('')+'</div>';
  }
  if(recentDone.length){
    const byDate={};
    recentDone.forEach(d=>{ (byDate[d.date]=byDate[d.date]||[]).push(d); });
    h+=Object.keys(byDate).sort().reverse().map(function(dt){
      return '<div class="day-h">'+(dt===today()? 'منجز النهاردة' : weekdayOf(dt)+' '+fmtDate(dt))+'</div>'
        +'<div class="rows">'+byDate[dt].map(doneRow).join('')+'</div>';
    }).join('');
  }
  return h;
}
function openTask(tid){
  const t=byId(DB.tasks,tid); if(!t) return;
  const st=taskStatus(t);
  const rows=DB.done.filter(d=>d.taskId===tid).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const w=byId(DB.workers,t.workerId);
  let html=sheetHead(t.title);
  html+='<div class="kv"><span>العامل</span><b>'+esc(w? w.name:'—')+'</b></div>';
  html+='<div class="kv"><span>القطعة</span><b>'+esc(t.plotId? plotLabel(t.plotId):'—')+'</b></div>';
  html+='<div class="kv"><span>تاريخ الإسناد</span><b>'+esc(fmtDate(t.date))+'</b></div>';
  html+='<div class="kv"><span>الحالة</span><b>'+(st==='done'? 'خلصت':st==='partial'? 'شغال عليها':'لسه مفتوحة')+'</b></div>';
  html+='<div class="kv"><span>إجمالي المنجز</span><b>'+(Math.round(taskPortion(tid)*10)/10)+' يوم</b></div>';
  if(t.note) html+='<div class="kv"><span>ملاحظات</span><b>'+esc(t.note)+'</b></div>';
  html+='<div class="form-actions" style="margin:12px 0">'
    +'<button type="button" class="btn primary" data-act="doneFor" data-id="'+t.id+'">تسجيل منجز</button>'
    +'<button type="button" class="btn ghost" data-act="editTask" data-id="'+t.id+'">تعديل المهمة</button></div>';
  if(rows.length) html+='<div class="day-h">المنجز يوم بيوم</div><div class="rows">'+rows.map(doneRow).join('')+'</div>';
  else html+='<div class="hint">لسه مفيش منجز متسجل على المهمة دي.</div>';
  openSheet(html);
}
function taskForm(existing){
  if(!DB.workers.length){ toast('ضيف عامل الأول'); return workerForm(null); }
  openForm({
    title: existing? 'تعديل المهمة':'إسناد مهمة',
    values: existing || {date: today(), workerId: DB.workers[0].id},
    fields: [
      {name:'title', label:'المهمة', type:'text', required:true},
      {name:'workerId', label:'العامل', type:'select', options:DB.workers.map(w=>({value:w.id,label:w.name}))},
      {name:'date', label:'تاريخ الإسناد', type:'date', required:true},
      {name:'plotId', label:'القطعة', type:'select', options:plotOptions(true)},
      {name:'note', label:'ملاحظات', type:'textarea'}
    ],
    onSave(v){
      if(existing){ Object.assign(existing, v); } else { v.id=uid(); DB.tasks.push(v); }
      if(saveDB()){ closeSheet(); render(false); toast(existing? 'اتعدلت':'اتسندت المهمة'); }
    },
    onDelete: existing? ()=>{
      DB.tasks=DB.tasks.filter(x=>x.id!==existing.id);
      DB.done=DB.done.filter(d=>d.taskId!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذفت المهمة'); }
    } : null
  });
}
function doneForm(existing, opts){
  opts=opts||{};
  if(!DB.tasks.length){ toast('أسند مهمة الأول'); return taskForm(null); }
  const tid = existing? existing.taskId : (opts.taskId || DB.tasks[0].id);
  const t = byId(DB.tasks, tid);
  const w = t? byId(DB.workers, t.workerId) : null;
  const vals = existing
    ? {date:existing.date, taskId:existing.taskId, portion:existing.portion||'full',
       wage:(existing.dayWage!==undefined? existing.dayWage : existing.wage), note:existing.note}
    : {date: today(), taskId: tid, portion:'full', wage: (w && w.wage)? w.wage : ''};
  openForm({
    title: existing? 'تعديل المنجز':'تسجيل منجز',
    values: vals,
    fields: [
      {name:'date', label:'تاريخ الشغل', type:'date', required:true},
      {name:'taskId', label:'المهمة', type:'select', options:DB.tasks.map(x=>({value:x.id, label:x.title+' — '+((byId(DB.workers,x.workerId)||{}).name||'')}))},
      {name:'portion', label:'المنجز', type:'select', options:[{value:'full',label:'يوم كامل'},{value:'half',label:'نص يوم'}]},
      {name:'wage', label:'أجر اليوم ده (ج.م)', type:'number'},
      {name:'note', label:'عمل إيه بالظبط', type:'textarea'}
    ],
    onSave(v){
      const portion = v.portion==='half'? 0.5 : 1;
      const dayWage = +v.wage||0;
      const dup = DB.done.find(d=>d.taskId===v.taskId && d.date===v.date && (!existing || d.id!==existing.id));
      if(dup){ toast('فيه منجز مسجل للمهمة دي في نفس اليوم'); return; }
      const tk = byId(DB.tasks, v.taskId);
      const wid = tk? tk.workerId : ((existing&&existing.workerId)||'');
      const rec = Object.assign({}, v, {workerId:wid, portion:v.portion, dayWage:dayWage, wage: Math.round(dayWage*portion*100)/100});
      if(existing){ Object.assign(existing, rec); } else { rec.id=uid(); DB.done.push(rec); }
      if(saveDB()){ closeSheet(); render(false); toast('اتسجل المنجز'); }
    },
    onDelete: existing? ()=>{
      DB.done=DB.done.filter(x=>x.id!==existing.id);
      if(saveDB()){ closeSheet(); render(false); toast('اتحذف'); }
    } : null
  });
}
function askConfirm(msg, onYes, yesLabel){
  openSheet(sheetHead('تأكيد')
    +'<p style="margin:0 0 16px;font-size:15px;line-height:1.7">'+esc(msg)+'</p>'
    +'<div class="form-actions">'
    +'<button type="button" class="btn danger" id="yesBtn">'+esc(yesLabel||'أيوه، كمل')+'</button>'
    +'<button type="button" class="btn ghost" data-act="close">إلغاء</button>'
    +'</div>');
  document.getElementById('yesBtn').onclick=function(){ closeSheet(); onYes(); };
}
