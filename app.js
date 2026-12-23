if(top!==self){document.body.textContent='';throw Error('framed')}
const $=id=>document.getElementById(id);
const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const ROW=/^(\d{1,2}) ?([A-Z0]{3}) (\d{1,2}) ?([A-Z0]{3}) (\d{8}) (.+?) (-?£?[\d,]*\d\.?\d{2})( ?CR)?$/i;
let deps=[],items=[],db,cur,rec,selected=new Set();
const say=t=>$('status').textContent=t;
const iso=(y,m,d)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const uk=s=>s.split('-').reverse().join('/');
const pence=a=>Math.round(a*100);
const valid=s=>{const d=new Date(s+'T00:00Z');return /^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(d)&&d.toISOString().startsWith(s)};

// storage on this device
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('expenses',1);r.onupgradeneeded=()=>r.result.createObjectStore('x',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=fn=>new Promise((ok,no)=>{const t=db.transaction('x','readwrite'),r=fn(t.objectStore('x'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>{say('Could not save. Your phone may be out of space.');no(t.error)}});
const put=list=>tx(s=>{let r;for(const i of list)r=s.put(i);return r||s.count()});
async function load(){const all=await tx(s=>s.getAll());deps=all.filter(x=>x.kind==='dep');items=all.filter(x=>x.kind!=='dep');items.sort((a,b)=>b.date.localeCompare(a.date));render()}

let month=new Date().toLocaleDateString('en-CA').slice(0,7),range=null,op='*';
const CATS=['Misc','Subsistence','Evening Meal','Parking/Tolls','Train/Tube','Actual/Cover','Car Administration','Equipment - Admin','Equipment - Operational'];
const cat=i=>i.cat||'Misc',capped=i=>cat(i)==='Subsistence'||cat(i)==='Evening Meal';
const gbp=p=>'£'+(p/100).toFixed(2),total=l=>l.reduce((n,i)=>n+pence(i.amount),0);
const dep=k=>deps.find(d=>d.key===k);
function first(k){const l=items.filter(i=>i.dep===k),live=l.filter(i=>!i.removed);return(live.length?live:l).map(i=>i.date).sort()[0]}
const eff=i=>!i.removed&&capped(i)&&dep(i.dep)?first(i.dep):i.date;
const timed=d=>d&&d.mins!=null;
function depName(d){const f=first(d.key),op=items.find(i=>i.dep===d.key&&i.date===f)?.tag;
 return[new Date(f+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'}),timed(d)?`${Math.floor(d.mins/60)}h ${d.mins%60}m`:'duration not set',d.night&&'overnight',op].filter(Boolean).join(', ')}
function whole(l){const k=new Set(l.filter(i=>!i.removed&&capped(i)&&dep(i.dep)).map(i=>i.dep));return[...new Set([...l,...items.filter(i=>!i.removed&&capped(i)&&k.has(i.dep))])]}
function claim(l){l=l.filter(i=>!i.removed);const lines=[];let all=0,subS=0,subC=0,mealS=0,mealC=0;
 for(const c of CATS){const x=l.filter(i=>cat(i)===c);if(x.length&&!capped(x[0])){all+=total(x);lines.push(`${c}: spent ${gbp(total(x))}, claim ${gbp(total(x))}`)}}
 for(const k of new Set(l.filter(capped).map(i=>i.dep||''))){const x=l.filter(i=>capped(i)&&(i.dep||'')===k),d=dep(k);
  const s=total(x.filter(i=>cat(i)==='Subsistence')),m=total(x.filter(i=>cat(i)==='Evening Meal'));subS+=s;mealS+=m;
  if(!timed(d)){lines.push(`CHECK ${d?depName(d):'No deployment'}: ${gbp(s+m)} spent, not in claim`);continue}
  const meal=d.night?Math.max(0,Math.min(m,2600)):0;let max=d.mins>=720?1800:d.mins>=600?1310:d.mins>=300?730:0;if(meal&&max===1800)max=1310;
  const sub=Math.max(0,Math.min(s,max));subC+=sub;mealC+=meal;
  lines.push(`Deployment ${depName(d)}: `+[s&&`Subsistence spent ${gbp(s)}, claim ${gbp(sub)}`,m&&`Evening Meal spent ${gbp(m)}, claim ${gbp(meal)}${d.night?'':' (no overnight stay)'}`].filter(Boolean).join('; '))}
 if(subS)lines.push(`Subsistence total: spent ${gbp(subS)}, claim ${gbp(subC)}`);if(mealS)lines.push(`Evening Meal total: spent ${gbp(mealS)}, claim ${gbp(mealC)}`);
 return{lines,pence:all+subC+mealC}}
function shown(){return items.filter(i=>!!i.removed===(op==='-')&&(range?(!range[0]||eff(i)>=range[0])&&(!range[1]||eff(i)<=range[1]):eff(i).startsWith(month))&&(op==='*'||op==='-'||i.tag===op))}
const chosen=()=>shown().filter(i=>selected.has(i.key));
const money=l=>'£'+(l.reduce((n,i)=>n+pence(i.amount),0)/100).toFixed(2);
function render(){
 const ops=[...new Set(items.map(i=>i.tag).filter(Boolean))].sort();
 if(op&&op!=='*'&&op!=='-'&&!items.some(i=>!i.removed&&i.tag===op))op='*';
 $('ops').replaceChildren(...ops.map(t=>new Option(t,t)));
 $('filter').replaceChildren(new Option('All operations','*'),new Option('No operation',''),...ops.map(t=>new Option(t,t)),new Option('Removed (not expenses)','-'));$('filter').value=op;
 $('period').textContent=range?range.map(d=>d?uk(d):'any').join(' to '):new Date(month+'-15').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 $('prev').disabled=$('next').disabled=!!range;
 const list=shown();$('list').textContent=list.length?'':'No expenses here. Add one or import a statement.';
 for(const i of list){const r=document.createElement('div');r.className='row';
  const c=document.createElement('input');c.type='checkbox';c.checked=selected.has(i.key);c.ariaLabel='Select '+i.desc;
  c.onchange=()=>{c.checked?selected.add(i.key):selected.delete(i.key);sum()};
  const d=document.createElement('div');d.textContent=i.desc;
  const twin=items.some(o=>!o.removed&&o.key!==i.key&&o.date===i.date&&pence(o.amount)===pence(i.amount));
  const s=document.createElement('small');s.textContent=[uk(i.date),i.tag||'⚠ No operation',cat(i),!i.removed&&capped(i)&&!timed(dep(i.dep))&&'⚠ needs deployment duration',i.receipt&&'📎',i.check&&'check amount',twin&&'possible duplicate'].filter(Boolean).join(', ');d.append(s);d.onclick=()=>edit(i);
  const v=document.createElement('b');v.textContent='£'+i.amount.toFixed(2);r.append(c,d,v);$('list').append(r)}
 sum()}
function sum(){const l=shown(),c=chosen();$('total').textContent=`${l.length} expenses, spent ${money(l)}, claimable ${gbp(claim(whole(l)).pence)}`+(c.length?`. ${c.length} selected, claimable ${gbp(claim(whole(c)).pence)}`:'');
 $('summary').textContent=claim(whole(c.length?c:l)).lines.join('\n');
 $('actions').hidden=!c.length;$('setdep').hidden=$('setop').hidden=$('pdf').hidden=op==='-';$('remove').textContent=op==='-'?'Restore':'Not an expense';$('all').checked=!!l.length&&c.length===l.length}
const step=n=>{const [y,m]=month.split('-').map(Number),d=new Date(y,m-1+n,1);selected.clear();month=iso(d.getFullYear(),d.getMonth()+1,1).slice(0,7);render()};
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('period').onclick=()=>{$('month').value=month;$('when').showModal()};
$('show').onclick=()=>{const f=$('from').value,t=$('to').value;range=f||t?(f&&t&&f>t?[t,f]:[f,t]):null;selected.clear();month=$('month').value||month;$('when').close();render()};
$('back').onclick=()=>{range=null;$('from').value=$('to').value='';$('when').close();render()};
$('filter').onchange=()=>{op=$('filter').value;selected.clear();render()};
$('all').onchange=()=>{shown().forEach(i=>$('all').checked?selected.add(i.key):selected.delete(i.key));render()};
$('setop').onclick=()=>{$('bulkop').value='';$('bulk').showModal()};$('bulkno').onclick=()=>$('bulk').close();
$('bulkok').onclick=async()=>{const t=$('bulkop').value.trim(),l=chosen();l.forEach(i=>i.tag=t);await put(l);$('bulk').close();load()};

async function setRemoved(list,v){list.forEach(i=>i.removed=v);await put(list);selected.clear();await load();say(v?`Removed ${list.length}. To undo, choose Removed in the Operation filter.`:`Restored ${list.length}.`)}
$('remove').onclick=()=>setRemoved(chosen(),op!=='-');

// deployments
$('cat').replaceChildren(...CATS.map(c=>new Option(c,c)));
function fillDep(){const d=dep($('dsel').value);$('hrs').value=timed(d)?Math.floor(d.mins/60):'';$('mins').value=timed(d)?d.mins%60:0;$('night').checked=!!d?.night;$('dfields').hidden=!$('dsel').value}
function depBox(slot,k){$(slot).append($('depbox'));$('dsel').replaceChildren(new Option('No deployment yet',''),new Option('New deployment','new'),...deps.filter(d=>first(d.key)).sort((a,b)=>first(b.key).localeCompare(first(a.key))).map(d=>new Option(depName(d),d.key)));$('dsel').value=dep(k)?k:'';fillDep()}
$('dsel').onchange=fillDep;
async function saveDep(){const v=$('dsel').value;if(!v)return'';const key=v==='new'?crypto.randomUUID():v,h=$('hrs').value,m=+$('mins').value;
 await put([{key,kind:'dep',date:'',mins:h===''&&!m?null:Math.max(0,Math.floor(+h))*60+m,night:$('night').checked}]);return key}
const showDep=()=>$('depbox').hidden=!capped({cat:$('cat').value});$('cat').onchange=showDep;
$('setdep').onclick=()=>{if(!chosen().some(capped))return say('Set the category to Subsistence or Evening Meal first.');depBox('depslot');$('depbox').hidden=false;$('depdlg').showModal()};
$('depno').onclick=()=>$('depdlg').close();
$('depok').onclick=async()=>{const l=chosen().filter(capped),k=await saveDep();l.forEach(i=>i.dep=k);await put(l);$('depdlg').close();selected.clear();await load();say(`Linked ${l.length} expenses.`)};

// add and edit
async function shrink(file){const img=await createImageBitmap(file),k=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement('canvas');
 c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)}
function showRec(){$('preview').hidden=$('norec').hidden=!rec;if(rec)$('preview').src=rec}
let job=0;
function edit(i){cur=i;job++;rec=i.receipt||null;for(const [f,k] of [['date','date'],['tid','id'],['desc','desc'],['amount','amount'],['tag','tag'],['note','note']])$(f).value=i[k]??'';
 $('camera').value=$('receipt').value='';$('scan').textContent='';$('ok').disabled=false;$('del').hidden=!i.key;$('del').textContent=i.removed?'Restore':'Not an expense';showRec();$('cat').value=cat(i);depBox('dephome',i.dep);showDep();$('dlg').showModal()}
$('add').onclick=()=>edit({});
function readReceipt(lines){const l=lines.map(x=>x.trim()).filter(Boolean),out={};
 const nums=x=>[...x.matchAll(/(\d{1,3}(?:,\d{3})+|\d+) ?\. ?(\d{2})(?![\d.\/-])/g)].map(m=>+(m[1].replace(/,/g,'')+'.'+m[2]));
 const totals=l.filter(x=>/total|amount due|to pay|balance due/i.test(x)&&!/sub.?total|vat|tax|saving|discount/i.test(x)).flatMap(nums);
 if(totals.length)out.amount=Math.max(...totals).toFixed(2);
 for(const x of l){const m=x.match(/\b(\d{1,2})(?:[\/.-](\d{1,2})[\/.-]| ?-?(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]* ?-?'?)(\d{4}|\d\d)\b/i);if(!m)continue;
  const mo=m[2]?+m[2]:MONTHS.indexOf(m[3].toUpperCase())+1,y=m[4].length===2?'20'+m[4]:m[4];
  if(valid(iso(y,mo,+m[1]))){out.date=iso(y,mo,+m[1]);break}}
 out.desc=l.find(x=>/[A-Za-z]{3}/.test(x)&&!/receipt|welcome|invoice|copy/i.test(x));return out}
async function photo(e){const f=e.target.files[0];if(!f)return;const mine=++job;$('ok').disabled=true;$('scan').textContent='Reading receipt…';
 try{const small=await shrink(f);if(mine!==job)return;rec=small;showRec();const r=readReceipt(await ocr(f,2200));if(mine!==job)return;
  for(const k of ['date','desc','amount'])if(!$(k).value&&r[k])$(k).value=r[k];
  $('scan').textContent='Check the date, description and amount against the receipt. Fill in anything blank.'}
 catch{if(mine===job)$('scan').textContent='Could not read the photo. Fill in the details by hand.'}
 if(mine===job)$('ok').disabled=false}
$('camera').onchange=$('receipt').onchange=photo;
$('norec').onclick=()=>{rec=null;$('camera').value=$('receipt').value='';showRec()};
$('cancel').onclick=()=>$('dlg').close();
$('ok').onclick=async()=>{const amount=parseFloat($('amount').value),date=$('date').value,desc=$('desc').value.trim();
 if(!valid(date)||!desc||!Number.isFinite(amount))return alert('Add a date, description and amount.');
 if(!cur.key&&items.some(i=>!i.removed&&pence(i.amount)===pence(amount)&&Math.abs(new Date(i.date)-new Date(date))<=3*864e5)&&!confirm('An expense with this amount is already saved within 3 days. Save another?'))return;
 $('ok').disabled=true;
 const k=capped({cat:$('cat').value})?await saveDep():'';
 await put([{cat:$('cat').value,dep:k,src:cur.src,removed:cur.removed,key:cur.key||crypto.randomUUID(),date,id:$('tid').value.trim(),desc,amount:pence(amount)/100,tag:$('tag').value.trim(),note:$('note').value.trim(),receipt:rec}]);
 $('dlg').close();if(!range)month=date.slice(0,7);load()};
$('del').onclick=async()=>{$('dlg').close();await setRemoved([cur],!cur.removed)};

// import
function parseLines(lines){const rows=[],bad=[],now=new Date();
 for(const raw of lines){const line=raw.trim().replace(/\s+/g,' '),m=line.match(ROW),mo=m?MONTHS.indexOf(m[2].toUpperCase().replace('0','O')):-1;
  if(mo>=0&&valid(iso(2024,mo+1,+m[1]))){let y=now.getFullYear();if(new Date(y,mo,+m[1])>now)y--;
   rows.push({date:iso(y,mo+1,+m[1]),id:m[5],desc:m[6],amount:Number(m[7].replace(/[£,.]/g,''))/100*(m[8]?-1:1),check:!m[7].includes('.')})}
  else if(/^\d{1,2} ?[A-Z0]{3} /i.test(line))bad.push(line)}
 return{rows,bad}}
function csvRows(text){const out=[[]];let v='',q=false;
 for(let n=0;n<text.length;n++){const c=text[n];
  if(q){if(c==='"'){if(text[n+1]==='"'){v+='"';n++}else q=false}else v+=c}
  else if(c==='"')q=true;else if(c===','){out.at(-1).push(v);v=''}else if(c==='\n'){out.at(-1).push(v);v='';out.push([])}else if(c!=='\r')v+=c}
 out.at(-1).push(v);return out.filter(r=>r.some(x=>x.trim()))}
function toDate(s){let m=s.trim().match(/^(\d{4})-(\d\d)-(\d\d)/);if(m)return valid(m[0])?m[0]:null;
 m=s.trim().match(/^(\d{1,2})[\/ -](\d{1,2}|[A-Za-z]{3})[A-Za-z]*[\/ -](\d{2,4})$/);if(!m)return null;
 const mo=+m[2]||MONTHS.indexOf(m[2].toUpperCase())+1;const d=iso(m[3].length===2?'20'+m[3]:m[3],mo,m[1]);return valid(d)?d:null}
function parseCsv(text){const all=csvRows(text.replace(/^\uFEFF/,''));
 const h=all.findIndex(r=>r.some(x=>/date/i.test(x))&&r.some(x=>/amount|value/i.test(x)));
 if(h<0)throw Error('No Date and Amount columns found in the CSV.');
 const col=re=>all[h].findIndex(x=>re.test(x)),D=col(/date/i),A=col(/amount|value/i),N=col(/desc|merchant|narrative/i),I=col(/transaction id|reference/i);
 const rows=[],bad=[];
 for(const r of all.slice(h+1)){const date=toDate(r[D]||''),amount=parseFloat((r[A]||'').replace(/[£,\s']/g,''));
  if(date&&!isNaN(amount))rows.push({date,amount,desc:(r[N]||'').trim()||'No description',id:(r[I]||'').trim()});else bad.push(r.join(' '))}
 return{rows,bad}}
async function pdfLines(file){const pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='pdf.worker.min.mjs';
 const doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise,out=[];
 for(let p=1;p<=doc.numPages;p++){const parts=(await(await doc.getPage(p)).getTextContent()).items.filter(i=>i.str.trim()),lines=[];
  for(const i of parts){const y=i.transform[5];let l=lines.find(l=>Math.abs(l.y-y)<3);if(!l)lines.push(l={y,parts:[]});l.parts.push(i)}
  lines.sort((a,b)=>b.y-a.y).forEach(l=>out.push(l.parts.sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str).join(' ')))}
 return out}
async function ocr(file,max){const w=await Tesseract.createWorker('eng',1,{workerPath:'worker.min.js',workerBlobURL:false,corePath:'tesseract-core-simd-lstm.wasm.js',langPath:'.',cacheMethod:'none'});
 try{await w.setParameters({tessedit_pageseg_mode:'6'});const img=await createImageBitmap(file),c=document.createElement('canvas');const k=max?Math.min(2,max/Math.max(img.width,img.height)):2;c.width=img.width*k;c.height=img.height*k;
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);return(await w.recognize(c)).data.text.split('\n')}finally{await w.terminate()}}
const sig=i=>[i.date,pence(i.amount),i.id||i.desc.toUpperCase()].join('|');
$('files').onchange=async()=>{let added=0,skipped=0,bad=[];
 try{for(const f of $('files').files)try{say(`Reading ${f.name}…`);
   const r=/\.csv$/i.test(f.name)?parseCsv(await f.text()):parseLines(/\.pdf$/i.test(f.name)?await pdfLines(f):await ocr(f));
   const have={};items.forEach(i=>have[i.src||sig(i)]=(have[i.src||sig(i)]||0)+1);
   const fresh=r.rows.filter(i=>have[sig(i)]-->0?(skipped++,false):true).map(i=>({...i,src:sig(i),key:crypto.randomUUID(),tag:'',note:'',receipt:null}));
   if(fresh.length)await put(fresh);added+=fresh.length;bad.push(...r.bad);await load()}catch(e){bad.push(`${f.name}: ${e.message||e}`)}
  say(`Added ${added}, skipped ${skipped} already saved. Check them against your statement.`+(bad.length?` Could not read: ${bad.join(' | ')}`:added+skipped?'':' No transactions recognised.'))
 }catch(e){say('Import failed: '+(e.message||e))}$('files').value=''};

// PDF report
$('pdf').onclick=()=>{const picked=chosen(),l=whole(picked).sort((a,b)=>a.date.localeCompare(b.date));if(!l.length)return say('Tick the expenses to export first.');
 const months=new Set(l.map(i=>eff(i).slice(0,7))),suggest=months.size===1?'Expenses '+new Date([...months][0]+'-15').toLocaleDateString('en-GB',{month:'long',year:'numeric'}):`Expenses ${l[0].date} to ${l.at(-1).date}`;
 let name=prompt('Name the PDF',suggest);if(name===null)return;name=name.replace(/[\\/:*?"<>|]/g,'-').trim()||suggest;const sums=claim(l);
 if(l.length>picked.length)say(`Added ${l.length-picked.length} more from the same deployment.`);
 const d=new jspdf.jsPDF();let y=15;
 const plain=t=>t.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
 const line=(t,s=10)=>{d.setFontSize(s);for(const p of d.splitTextToSize(plain(t),180)){if(y>282){d.addPage();y=15}d.text(p,15,y);y+=s*.5}};
 line('Expense report',16);line(`Transactions ${uk(l[0].date)} to ${uk(l.at(-1).date)}`);line(`${l.length} items, spent ${money(l)}, claimable ${gbp(sums.pence)}`,12);y+=2;sums.lines.forEach(t=>line(t));y+=3;line('Spent per operation',11);
 for(const t of new Set(l.map(i=>i.tag)))line(`${t||'No operation'}: ${money(l.filter(i=>i.tag===t))}`);y+=4;
 l.forEach((i,n)=>{if(y>260){d.addPage();y=15}line(`${n+1}. ${uk(i.date)}   £${i.amount.toFixed(2)}${i.receipt?'   (receipt attached)':''}`,11);
  line(i.desc);line(`ID: ${i.id||'none'}   Operation: ${i.tag||'none'}`);line(`Category: ${cat(i)}${capped(i)&&dep(i.dep)?'   Deployment: '+depName(dep(i.dep)):''}`);if(i.note)line('Note: '+i.note);y+=4});
 l.forEach((i,n)=>{if(!i.receipt)return;d.addPage();y=15;line(`Receipt ${n+1}: ${uk(i.date)}, £${i.amount.toFixed(2)}, ${i.desc}`);
  const p=d.getImageProperties(i.receipt),k=Math.min(180/p.width,250/p.height);d.addImage(i.receipt,'JPEG',15,y+3,p.width*k,p.height*k)});
 d.save(name+'.pdf')};

// backup
$('backup').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify([...items,...deps])],{type:'application/json'}));
 a.download=`expenses-backup-${new Date().toLocaleDateString('en-CA')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)};
$('restore').onchange=async()=>{try{const l=JSON.parse(await $('restore').files[0].text());
  if(!Array.isArray(l)||!l.every(i=>i&&typeof i.key==='string'&&i.key&&(i.kind==='dep'||valid(i.date)&&typeof i.desc==='string'&&Number.isFinite(i.amount))))throw 0;
  if(items.length&&!confirm('Restoring overwrites newer changes to the same expenses. Continue?'))return $('restore').value='';
  const str=v=>typeof v==='string'?v:'';
  await put(l.map(i=>i.kind==='dep'?{key:i.key,kind:'dep',date:'',mins:Number.isInteger(i.mins)&&i.mins>=0?i.mins:null,night:!!i.night}:({cat:CATS.includes(i.cat)?i.cat:'Misc',dep:str(i.dep),key:i.key,date:i.date,desc:i.desc,amount:i.amount,id:str(i.id),tag:str(i.tag),note:str(i.note),src:str(i.src),removed:!!i.removed,check:!!i.check,receipt:/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(i.receipt)?i.receipt:null})));say(`Restored ${l.filter(i=>i.kind!=='dep').length} expenses.`);load()}catch{say('That file is not an Expenses backup.')}$('restore').value=''};

(async()=>{db=await open();await load();navigator.storage?.persist?.();
 if('serviceWorker'in navigator){await navigator.serviceWorker.register('sw.js').catch(()=>{});await navigator.serviceWorker.ready;say('Ready, and saved for offline use.')}})();
