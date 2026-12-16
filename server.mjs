import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const uploadsDir = path.join(dataDir, 'uploads');
const submissionsFile = path.join(dataDir, 'submissions.json');
const contentFile = path.join(dataDir, 'site-content.json');
const port = Number(process.env.PORT || 3000);
const adminKey = process.env.ADMIN_KEY || '';
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml' };

await fs.mkdir(uploadsDir, { recursive: true });
try { await fs.access(submissionsFile); } catch { await fs.writeFile(submissionsFile, '[]'); }
try { await fs.access(contentFile); } catch { await fs.writeFile(contentFile, '{}'); }
const send = (res, status, body, type='application/json; charset=utf-8') => { res.writeHead(status, { 'Content-Type':type, 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-store' }); res.end(body); };
const readBody = async (req, limit=20_000_000) => { const chunks=[]; let n=0; for await (const c of req) { n+=c.length; if(n>limit) throw new Error('حجم الطلب أكبر من المسموح'); chunks.push(c); } return Buffer.concat(chunks).toString('utf8'); };
const load = async () => JSON.parse(await fs.readFile(submissionsFile,'utf8'));
const authorized = req => !!adminKey && req.headers.authorization === `Bearer ${adminKey}`;
const esc = v => { const s=String(v ?? ''); return '"'+(/^[=+\-@\t\r]/.test(s)?"'"+s:s).replaceAll('"','""')+'"'; };

http.createServer(async (req,res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (req.method==='GET' && url.pathname==='/api/health') return send(res,200,JSON.stringify({ok:true}));
    if (req.method==='GET' && url.pathname==='/api/content') return send(res,200,await fs.readFile(contentFile,'utf8'));
    const publicImage=url.pathname.match(/^\/content-images\/([\w.-]+)$/);
    if(req.method==='GET' && publicImage){const file=path.join(uploadsDir,path.basename(publicImage[1]));try{const b=await fs.readFile(file);return send(res,200,b,`image/${path.extname(file).slice(1).replace('jpg','jpeg')}`)}catch{return send(res,404,'غير موجود','text/plain; charset=utf-8')}}
    if (req.method==='POST' && url.pathname==='/api/submissions') {
      const body=JSON.parse(await readBody(req));
      if (!body.client?.name || !body.client?.phone || !body.project?.governorate) return send(res,400,JSON.stringify({error:'من فضلك أكمل الاسم ورقم الموبايل والمحافظة.'}));
      const uploads=[];
      for (const item of (Array.isArray(body.images)?body.images:[]).slice(0,5)) {
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(item.data||'')) continue;
        const ext=item.data.match(/^data:image\/(jpeg|png|webp);/)[1].replace('jpeg','jpg');
        const name=`${crypto.randomUUID()}.${ext}`;
        const raw=Buffer.from(item.data.split(',')[1],'base64');
        if(raw.length>3_000_000) continue;
        await fs.writeFile(path.join(uploadsDir,name),raw); uploads.push({name:item.name||'صورة مرجعية',file:name});
      }
      const rows=await load();
      const record={id:crypto.randomUUID(),createdAt:new Date().toISOString(),client:body.client,project:body.project,budget:body.budget,preferences:body.preferences||{},notes:body.notes||'',images:uploads};
      rows.unshift(record); await fs.writeFile(submissionsFile,JSON.stringify(rows,null,2));
      return send(res,201,JSON.stringify({ok:true,id:record.id}));
    }
    if (url.pathname.startsWith('/api/admin/')) {
      if(!authorized(req)) return send(res,401,JSON.stringify({error:'مفتاح الإدارة غير صحيح.'}));
      if(req.method==='GET' && url.pathname==='/api/admin/submissions') return send(res,200,JSON.stringify(await load()));
      if(req.method==='GET' && url.pathname==='/api/admin/content') return send(res,200,await fs.readFile(contentFile,'utf8'));
      if(req.method==='PUT' && url.pathname==='/api/admin/content') {
        const body=JSON.parse(await readBody(req));
        if(typeof body!=='object'||Array.isArray(body)) return send(res,400,JSON.stringify({error:'محتوى غير صالح'}));
        const safe={title:String(body.title||'').slice(0,100),subtitle:String(body.subtitle||'').slice(0,180),heroImage:String(body.heroImage||'').slice(0,500),headings:{},options:{}};
        for(const [key,value] of Object.entries(body.headings||{})) if(/^(builder|builderIntro|choicesIntro|roomsIntro|processTitle|howTitle|cat-(floors|walls|ceilings|lighting|doors|kitchen|bathroom|sanitary))$/.test(key)) safe.headings[key]=String(value||'').slice(0,120);
        for(const [key,value] of Object.entries(body.options||{})) if(/^[a-z]+-\d+$/.test(key)&&value&&typeof value==='object') safe.options[key]={name:String(value.name||'').slice(0,80),description:String(value.description||'').slice(0,120),image:String(value.image||'').slice(0,500)};

        if(!Array.isArray(body.sections)||!body.sections.length) throw Error('لازم تضيف قسم واحد على الأقل');
        const names=new Set(),ids=new Set();
        safe.sections=body.sections.map(({id,name,sub,items})=>{
          if(typeof id!=='string'||!/^[a-z][a-z0-9]{0,50}$/.test(id)||id in Object.prototype||ids.has(id)) throw Error('معرف القسم غير صالح');
          if(typeof name!=='string'||!name.trim()||name.length>120||names.has(name.trim())) throw Error('اكتب اسم مختلف لكل قسم');
          ids.add(id); names.add(name.trim());
          if(!Array.isArray(items)||!items.length) throw Error('أضف اختيار في قسم '+name);
          return {id,name:name.trim(),sub:String(sub||'').slice(0,180),items:items.map(([title,desc,img])=>{
            if(typeof title!=='string'||!title.trim()||title.length>80) throw Error('راجع أسماء الاختيارات في '+name);
            return [title.trim(),String(desc||'').slice(0,120),String(img||'').slice(0,500)];
          })};
        });
        await fs.writeFile(contentFile,JSON.stringify(safe,null,2));
        return send(res,200,JSON.stringify({ok:true}));
      }
      if(req.method==='POST' && url.pathname==='/api/admin/content-image'){
        const body=JSON.parse(await readBody(req,5_000_000));
        const types={'data:image/jpeg;base64,':'jpg','data:image/png;base64,':'png','data:image/webp;base64,':'webp'};const prefix=Object.keys(types).find(x=>(body.data||'').startsWith(x));
        if(!prefix) return send(res,400,JSON.stringify({error:'ارفع صورة JPG أو PNG أو WEBP'}));
        const ext=types[prefix];const name=`${crypto.randomUUID()}.${ext}`;const raw=Buffer.from(body.data.slice(prefix.length),'base64');
        if(raw.length>3_000_000)return send(res,400,JSON.stringify({error:'حجم الصورة لازم يكون أقل من ٣ ميجابايت'}));
        await fs.writeFile(path.join(uploadsDir,name),raw);return send(res,201,JSON.stringify({url:`/content-images/${name}`}));
      }
      if(req.method==='GET' && url.pathname==='/api/admin/export.csv') {
        const rows=await load(); const headers=['رقم الطلب','تاريخ الإرسال','الاسم','الهاتف','البريد','المحافظة','المنطقة','نوع الوحدة','المساحة م²','حالة الوحدة','موعد البدء','مستوى الجودة','الميزانية','الاختيارات','ملاحظات','الصور'];
        const lines=rows.map(r=>[r.id,r.createdAt,r.client.name,r.client.phone,r.client.email,r.project.governorate,r.project.area,r.project.unitType,r.project.areaSize,r.project.status,r.project.startTime,r.budget.level,r.budget.amount,JSON.stringify(r.preferences),r.notes,r.images.map(i=>i.file).join(' | ')].map(esc).join(','));
        return send(res,200,'\ufeff'+[headers.map(esc).join(','),...lines].join('\r\n'),'text/csv; charset=utf-8');
      }
      const m=url.pathname.match(/^\/api\/admin\/images\/([\w.-]+)$/);
      if(req.method==='GET' && m){const file=path.join(uploadsDir,path.basename(m[1]));try{const b=await fs.readFile(file);return send(res,200,b,`image/${path.extname(file).slice(1).replace('jpg','jpeg')}`)}catch{return send(res,404,'غير موجود','text/plain; charset=utf-8')}}
      return send(res,404,JSON.stringify({error:'غير موجود'}));
    }
    if (req.method==='GET') {
      const relative=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
      const target=path.resolve(root,relative);
      if(!target.startsWith(root+path.sep)) return send(res,403,'ممنوع','text/plain; charset=utf-8');
      try { const b=await fs.readFile(target); return send(res,200,b,mime[path.extname(target)]||'application/octet-stream'); } catch { return send(res,404,'غير موجود','text/plain; charset=utf-8'); }
    }
    send(res,404,JSON.stringify({error:'غير موجود'}));
  } catch(e) { send(res,400,JSON.stringify({error:e.message||'تعذر إتمام الطلب'})); }
}).listen(port,'0.0.0.0',()=>console.log(`EXCEPTION intake ready on ${port}`));
