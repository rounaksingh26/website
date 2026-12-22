// Ashish Rent A Car – tiny zero-dependency server with a protected admin API.
// Run:  ADMIN_PASSWORD="your-strong-password" node server.js
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=__dirname,PORT=process.env.PORT||3000,DATA=path.join(ROOT,'data.json'),IMG=path.join(ROOT,'images');
let PASS=process.env.ADMIN_PASSWORD;
if(!PASS){PASS=crypto.randomBytes(9).toString('base64url');console.log('\nNo ADMIN_PASSWORD set. Temporary password for this run:',PASS,'\n')}
const h=s=>crypto.createHash('sha256').update(s).digest();
const sessions=new Map(),fails=new Map(),DAY=864e5;
const TYPES={'.html':'text/html; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const send=(res,code,obj,extra={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});res.end(JSON.stringify(obj))};
const cookie=req=>Object.fromEntries((req.headers.cookie||'').split(';').map(c=>c.trim().split('=')).filter(x=>x[0]));
const authed=req=>{const t=cookie(req).sid,e=t&&sessions.get(t);if(e&&e>Date.now())return true;sessions.delete(t);return false};
const body=(req,max)=>new Promise((ok,no)=>{let n=0,c=[];req.on('data',d=>{n+=d.length;if(n>max){no(new Error('too big'));req.destroy()}else c.push(d)});req.on('end',()=>{try{ok(JSON.parse(Buffer.concat(c).toString()||'{}'))}catch(e){no(e)}});req.on('error',no)});
const str=(v,n)=>String(v??'').trim().slice(0,n);
function clean(d){
  const c=d.config||{};
  return{config:{companyName:str(c.companyName,60),tagline:str(c.tagline,160),whatsapp:str(c.whatsapp,20).replace(/\D/g,''),
    phones:(Array.isArray(c.phones)?c.phones:[]).map(p=>str(p,25)).filter(Boolean).slice(0,5),email:str(c.email,80),address:str(c.address,120)},
   vehicles:(Array.isArray(d.vehicles)?d.vehicles:[]).slice(0,100).map((v,i)=>({id:str(v.id||'v'+Date.now()+i,30).replace(/\W/g,''),name:str(v.name,60),
    category:['Sedan','SUV','Van'].includes(v.category)?v.category:'Sedan',seats:Math.min(60,Math.max(1,parseInt(v.seats)||4)),luggage:str(v.luggage,30),
    features:(Array.isArray(v.features)?v.features:[]).map(f=>str(f,30)).filter(Boolean).slice(0,6),img:/^images\/[\w.-]+$/.test(v.img||'')?v.img:''})),
   destinations:(Array.isArray(d.destinations)?d.destinations:[]).slice(0,30).map(x=>({name:str(x.name,40),note:str(x.note,120)}))};
}
http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://x'),p=decodeURIComponent(u.pathname);
  if(p==='/api/data'&&req.method==='GET')return send(res,200,fs.existsSync(DATA)?JSON.parse(fs.readFileSync(DATA)):{});
  if(p==='/api/login'&&req.method==='POST'){
    const ip=req.socket.remoteAddress,f=fails.get(ip)||{n:0,t:0};
    if(f.n>=5&&Date.now()-f.t<15*60e3)return send(res,429,{error:'Too many attempts. Try again in 15 minutes.'});
    const b=await body(req,2e3);
    if(crypto.timingSafeEqual(h(String(b.password||'')),h(PASS))){fails.delete(ip);const t=crypto.randomBytes(32).toString('hex');sessions.set(t,Date.now()+DAY);
      return send(res,200,{ok:true},{'Set-Cookie':`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${req.headers['x-forwarded-proto']==='https'?'; Secure':''}`})}
    fails.set(ip,{n:f.n+1,t:Date.now()});return send(res,401,{error:'Wrong password.'});
  }
  if(p==='/api/logout'&&req.method==='POST'){sessions.delete(cookie(req).sid);return send(res,200,{ok:true},{'Set-Cookie':'sid=; Max-Age=0; Path=/'})}
  if(p==='/api/me')return send(res,authed(req)?200:401,{ok:authed(req)});
  if(p==='/api/data'&&req.method==='PUT'){
    if(!authed(req))return send(res,401,{error:'Please log in.'});
    const d=clean(await body(req,2e5));fs.writeFileSync(DATA+'.tmp',JSON.stringify(d,null,1));fs.renameSync(DATA+'.tmp',DATA);return send(res,200,d);
  }
  if(p==='/api/upload'&&req.method==='POST'){
    if(!authed(req))return send(res,401,{error:'Please log in.'});
    const b=await body(req,6e6),m=/^data:image\/(jpeg|png|webp);base64,([\s\S]+)$/.exec(b.data||'');
    if(!m)return send(res,400,{error:'Use a JPG, PNG or WebP image.'});
    const buf=Buffer.from(m[2],'base64');if(buf.length>4e6)return send(res,400,{error:'Image must be under 4 MB.'});
    fs.mkdirSync(IMG,{recursive:true});const name=crypto.randomBytes(8).toString('hex')+'.'+(m[1]==='jpeg'?'jpg':m[1]);
    fs.writeFileSync(path.join(IMG,name),buf);return send(res,200,{url:'images/'+name});
  }
  // static files: only index.html, admin.html and /images/*
  let f=p==='/'?'/index.html':p==='/admin'?'/admin.html':p;
  if(f==='/index.html'||f==='/admin.html'||f.startsWith('/images/')){
    const fp=path.normalize(path.join(ROOT,f));
    if(!fp.startsWith(ROOT+path.sep)||!fs.existsSync(fp)||!fs.statSync(fp).isFile()){res.writeHead(404);return res.end('Not found')}
    const hd={'Content-Type':TYPES[path.extname(fp).toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff'};
    if(f==='/admin.html'){hd['Cache-Control']='no-store';hd['X-Frame-Options']='DENY'}
    res.writeHead(200,hd);return fs.createReadStream(fp).pipe(res);
  }
  res.writeHead(404);res.end('Not found');
 }catch(e){send(res,400,{error:'Bad request.'})}
}).listen(PORT,()=>console.log(`Site: http://localhost:${PORT}   Admin: http://localhost:${PORT}/admin`));
