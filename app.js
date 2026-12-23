if(top!==self){document.body.textContent='';throw Error('framed')}
const $=id=>document.getElementById(id);
const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
const ROW=/^(\d{1,2}) ?([A-Z0]{3}) (\d{1,2}) ?([A-Z0]{3}) (\d{8}) (.+?) (-?£?[\d,]*\d\.?\d{2})( ?CR)?$/i;
let items=[],db,cur,rec,selected=new Set();
const say=t=>$('status').textContent=t;
const iso=(y,m,d)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const uk=s=>s.split('-').reverse().join('/');
const pence=a=>Math.round(a*100);
const valid=s=>{const d=new Date(s+'T00:00Z');return /^\d{4}-\d\d-\d\d$/.test(s)&&!isNaN(d)&&d.toISOString().startsWith(s)};

// storage on this device
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open('expenses',1);r.onupgradeneeded=()=>r.result.createObjectStore('x',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=fn=>new Promise((ok,no)=>{const t=db.transaction('x','readwrite'),r=fn(t.objectStore('x'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>{say('Could not save. Your phone may be out of space.');no(t.error)}});
const put=list=>tx(s=>{let r;for(const i of list)r=s.put(i);return r||s.count()});
async function load(){items=await tx(s=>s.getAll());items.sort((a,b)=>b.date.localeCompare(a.date));render()}

let month=new Date().toLocaleDateString('en-CA').slice(0,7),range=null,op='*';
function shown(){return items.filter(i=>!!i.removed===(op==='-')&&(range?(!range[0]||i.date>=range[0])&&(!range[1]||i.date<=range[1]):i.date.startsWith(month))&&(op==='*'||op==='-'||i.tag===op))}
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
  const s=document.createElement('small');s.textContent=[uk(i.date),i.tag||'⚠ No operation',i.receipt&&'📎',i.check&&'check amount',twin&&'possible duplicate'].filter(Boolean).join(', ');d.append(s);d.onclick=()=>edit(i);
  const v=document.createElement('b');v.textContent='£'+i.amount.toFixed(2);r.append(c,d,v);$('list').append(r)}
 sum()}
function sum(){const l=shown(),c=chosen();$('total').textContent=`${l.length} expenses, ${money(l)}`+(c.length?`. ${c.length} selected, ${money(c)}`:'');
 $('actions').hidden=!c.length;$('setop').hidden=$('pdf').hidden=op==='-';$('remove').textContent=op==='-'?'Restore':'Not an expense';$('all').checked=!!l.length&&c.length===l.length}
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

// add and edit
async function shrink(file){const img=await createImageBitmap(file),k=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement('canvas');
 c.width=img.width*k;c.height=img.height*k;c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.8)}
function showRec(){$('preview').hidden=$('norec').hidden=!rec;if(rec)$('preview').src=rec}
let job=0;
function edit(i){cur=i;job++;rec=i.receipt||null;for(const [f,k] of [['date','date'],['tid','id'],['desc','desc'],['amount','amount'],['tag','tag'],['note','note']])$(f).value=i[k]??'';
 $('camera').value=$('receipt').value='';$('scan').textContent='';$('ok').disabled=false;$('del').hidden=!i.key;$('del').textContent=i.removed?'Restore':'Not an expense';showRec();$('dlg').showModal()}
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
 await put([{src:cur.src,removed:cur.removed,key:cur.key||crypto.randomUUID(),date,id:$('tid').value.trim(),desc,amount:pence(amount)/100,tag:$('tag').value.trim(),note:$('note').value.trim(),receipt:rec}]);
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
$('pdf').onclick=()=>{const l=chosen().sort((a,b)=>a.date.localeCompare(b.date));if(!l.length)return say('Tick the expenses to export first.');
 const d=new jspdf.jsPDF();let y=15;
 const plain=t=>t.replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
 const line=(t,s=10)=>{d.setFontSize(s);for(const p of d.splitTextToSize(plain(t),180)){if(y>282){d.addPage();y=15}d.text(p,15,y);y+=s*.5}};
 line('Expense report',16);line(`Transactions ${uk(l[0].date)} to ${uk(l.at(-1).date)}`);line(`${l.length} items, total ${money(l)}`,12);y+=2;
 for(const t of new Set(l.map(i=>i.tag)))line(`${t||'No operation'}: ${money(l.filter(i=>i.tag===t))}`);y+=4;
 l.forEach((i,n)=>{if(y>260){d.addPage();y=15}line(`${n+1}. ${uk(i.date)}   £${i.amount.toFixed(2)}${i.receipt?'   (receipt attached)':''}`,11);
  line(i.desc);line(`ID: ${i.id||'none'}   Operation: ${i.tag||'none'}`);if(i.note)line('Note: '+i.note);y+=4});
 l.forEach((i,n)=>{if(!i.receipt)return;d.addPage();y=15;line(`Receipt ${n+1}: ${uk(i.date)}, £${i.amount.toFixed(2)}, ${i.desc}`);
  const p=d.getImageProperties(i.receipt),k=Math.min(180/p.width,250/p.height);d.addImage(i.receipt,'JPEG',15,y+3,p.width*k,p.height*k)});
 d.save(`expenses-${new Date().toLocaleDateString('en-CA')}.pdf`)};

// backup
$('backup').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(items)],{type:'application/json'}));
 a.download=`expenses-backup-${new Date().toLocaleDateString('en-CA')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)};
$('restore').onchange=async()=>{try{const l=JSON.parse(await $('restore').files[0].text());
  if(!Array.isArray(l)||!l.every(i=>i&&typeof i.key==='string'&&i.key&&valid(i.date)&&typeof i.desc==='string'&&Number.isFinite(i.amount)))throw 0;
  if(items.length&&!confirm('Restoring overwrites newer changes to the same expenses. Continue?'))return $('restore').value='';
  const str=v=>typeof v==='string'?v:'';
  await put(l.map(i=>({key:i.key,date:i.date,desc:i.desc,amount:i.amount,id:str(i.id),tag:str(i.tag),note:str(i.note),src:str(i.src),removed:!!i.removed,check:!!i.check,receipt:/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(i.receipt)?i.receipt:null})));say(`Restored ${l.length} expenses.`);load()}catch{say('That file is not an Expenses backup.')}$('restore').value=''};

(async()=>{db=await open();await load();navigator.storage?.persist?.();
 if('serviceWorker'in navigator){await navigator.serviceWorker.register('sw.js').catch(()=>{});await navigator.serviceWorker.ready;say('Ready, and saved for offline use.')}})();
