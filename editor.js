const $=s=>document.querySelector(s);let key=sessionStorage.getItem('exceptionAdminKey')||'',content={title:'بيت شبهك. | وتفاصيل على ذوقك.',subtitle:'اختار اللي بتحبه في كل ركن، وسيب لنا الصورة الكاملة. هنراجع اختياراتك ونتواصل معاك عشان نبدأ صح.',heroImage:''};const auth=()=>({Authorization:`Bearer ${key}`});async function api(url,options={}){const r=await fetch(url,{...options,headers:{...auth(),...(options.headers||{})}});const d=await r.json();if(!r.ok)throw Error(d.error||'حصلت مشكلة');return d}function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}function imageField(k,v){return `<div class="edit-row" data-key="${k}"><input class="name" value="${esc(v.name||'')}" placeholder="اسم الاختيار"><input class="description" value="${esc(v.description||'')}" placeholder="وصف قصير"><div><img class="preview" ${v.image?'src="'+esc(v.image)+'"':''} alt=""><label class="pick">اختيار صورة<input type="file" accept="image/jpeg,image/png,image/webp"></label></div><input class="image-url" value="${esc(v.image||'')}" placeholder="رابط الصورة"><button type="button" class="remove-option" title="حذف الاختيار">حذف</button></div>`}async function upload(file){if(!file)throw Error('اختار صورة الأول');if(file.size>3*1024*1024)throw Error('حجم الصورة أكبر من ٣ ميجابايت');const data=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(file)});return (await api('/api/admin/content-image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data})})).url}async function enter(){const saved=await api('/api/admin/content');content={...content,...saved,options:saved.options||{}};$('#title').value=content.title;$('#subtitle').value=content.subtitle;$('#heroImage').value=content.heroImage||'';$('#heroPreview').src=content.heroImage||'';drawEditor();$('#login').hidden=true;$('#workspace').hidden=false}$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();key=$('#adminKey').value;try{await enter();sessionStorage.setItem('exceptionAdminKey',key)}catch(err){$('#loginError').textContent=err.message}});if(key)queueMicrotask(()=>enter().catch(()=>{sessionStorage.removeItem('exceptionAdminKey');key=''}));document.addEventListener('change',async e=>{if(e.target.matches('.edit-row input[type=file]')){const row=e.target.closest('.edit-row');try{const url=await upload(e.target.files[0]);row.querySelector('.image-url').value=url;row.querySelector('.preview').src=url}catch(err){$('#status').textContent=err.message}}if(e.target.id==='heroFile')try{const url=await upload(e.target.files[0]);$('#heroImage').value=url;$('#heroPreview').src=url}catch(err){$('#status').textContent=err.message}});$('#heroImage').addEventListener('input',e=>$('#heroPreview').src=e.target.value);$('#optionGroups').addEventListener('input',e=>{if(e.target.matches('.image-url'))e.target.closest('.edit-row').querySelector('.preview').src=e.target.value});$('#optionGroups').addEventListener('click',e=>{const add=e.target.closest('.add-option');if(add){const group=add.closest('.edit-card'),id=group.dataset.group,indices=[...group.querySelectorAll('.edit-row')].map(r=>Number(r.dataset.key.split('-').at(-1)));const next=Math.max(-1,...indices)+1;group.querySelector('.rows').insertAdjacentHTML('beforeend',imageField(`${id}-${next}`,{name:'اختيار جديد'}));return}const del=e.target.closest('.remove-option');if(del){del.closest('.edit-row').remove()}});
const photo=(id)=>id?.startsWith('/')||id?.startsWith('https://')?id:`https://images.unsplash.com/${id}?auto=format&fit=crop&w=700&q=78`;
const headingDefaults={builder:'اختياراتك هي بداية الحكاية',builderIntro:'احكيلنا عن مشروعك',choicesIntro:'إيه شكل بيتك في خيالك؟',roomsIntro:'اختار اللي قريب لذوقك',processTitle:'من أول اختيار، لأوّل خطوة في بيتك',howTitle:'الطريق واضح من البداية','cat-floors':'الأرضيات','cat-walls':'الحيطان والدهانات','cat-ceilings':'الأسقف والجبس بورد','cat-lighting':'الإضاءة','cat-doors':'الأبواب','cat-kitchen':'المطبخ','cat-bathroom':'الحمامات','cat-sanitary':'الأدوات الصحية'};
const headingLabels={builder:'عنوان قسم الاختيارات',builderIntro:'عنوان خطوة بيانات المشروع',choicesIntro:'عنوان خطوة اختيار التشطيب',roomsIntro:'عنوان الإلهام',processTitle:'عنوان خطوات العمل',howTitle:'عنوان قسم خطوات العمل','cat-floors':'اسم فئة الأرضيات','cat-walls':'اسم فئة الحيطان والدهانات','cat-ceilings':'اسم فئة الأسقف والجبس بورد','cat-lighting':'اسم فئة الإضاءة','cat-doors':'اسم فئة الأبواب','cat-kitchen':'اسم فئة المطبخ','cat-bathroom':'اسم فئة الحمامات','cat-sanitary':'اسم فئة الأدوات الصحية'};
const list=$('#optionGroups');
function drawEditor(){
  $('#headingFields').innerHTML=Object.keys(headingDefaults).filter(k=>!k.startsWith('cat-')).map(k=>
    `<label>${headingLabels[k]}<input maxlength="120" data-heading="${k}" value="${esc(content.headings?.[k]||headingDefaults[k])}"></label>`).join('');
  list.replaceChildren();
  catalog(content).forEach(addSection);
}
function addSection({id,name,sub,items}){
  const card=document.createElement('section');
  card.className='edit-card';
  card.dataset.group=id;
  card.innerHTML=`<div class="edit-grid"><label>اسم القسم<input class="section-name" maxlength="120" value="${esc(name)}"></label>
  <label>وصف القسم<input class="section-sub" maxlength="180" value="${esc(sub)}"></label></div>
  <div class="group-tools"><button type="button" data-action="up">↑ لفوق</button><button type="button" data-action="down">↓ لتحت</button><button type="button" data-action="delete">حذف القسم</button></div>
  <div class="rows">${items.map(([name,description,image],i)=>imageField(id+'-'+i,{name,description,image})).join('')}</div>
  <button type="button" class="button button-light add-option">＋ إضافة اختيار</button>`;
  list.append(card);
  return card;
}
$('#newGroup').onclick=()=>{
  const card=addSection({id:'g'+crypto.randomUUID().replaceAll('-',''),name:'',sub:'',items:[['','','']]});
  list.prepend(card);
  card.querySelector('input').focus();
};
list.addEventListener('click',e=>{
  const action=e.target.dataset.action;
  if(!action)return;
  const card=e.target.closest('section');
  if(action==='up'&&card.previousElementSibling)list.insertBefore(card,card.previousElementSibling);
  if(action==='down'&&card.nextElementSibling)list.insertBefore(card.nextElementSibling,card);
  if(action==='delete'&&confirm('حذف القسم بكل اختياراته؟ التغيير هيتم بعد الحفظ.'))card.remove();
});
$('#save').onclick=async()=>{
  const status=$('#status');
  const sections=[...list.children].map(card=>({
    id:card.dataset.group,name:card.querySelector('.section-name').value,sub:card.querySelector('.section-sub').value,
    items:[...card.querySelectorAll('.edit-row')].map(r=>['.name','.description','.image-url'].map(s=>r.querySelector(s).value.trim()))
  }));
  const headings=Object.fromEntries([...document.querySelectorAll('[data-heading]')].map(x=>[x.dataset.heading,x.value]));
  const body={title:$('#title').value,subtitle:$('#subtitle').value,heroImage:$('#heroImage').value,headings,sections};
  $('#save').disabled=true;
  status.textContent='جاري الحفظ…';
  try{
    const result=await api('/api/admin/content',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    status.textContent='اتحفظت التعديلات. افتح معاينة الموقع.';
  }catch(error){status.textContent=error.message}
  finally{$('#save').disabled=false}
};
