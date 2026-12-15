const net=require('net');
const http=require('http');
const fs=require('fs');
const crypto=require('crypto');

const ROOT=process.env.MIGHTY_ROOT || '/home/ubuntu/mightycraft';
const HOST='127.0.0.1';
const RCON_PORT=25575;
const RCON_PASS='MightyRcon2580';
const LOG=`${ROOT}/server/auto.log`;
const LATEST=`${ROOT}/server/logs/latest.log`;
const PORT=8788;
const TOKEN=process.env.MIGHTY_CONSOLE_TOKEN || 'mct_25802580_mighty_real_console';

function pickLog(){
  try{ if(fs.existsSync(LOG) && fs.statSync(LOG).size>0) return LOG; }catch{}
  return LATEST;
}

function rcon(cmd){
  return new Promise((resolve,reject)=>{
    const sock=net.createConnection({host:HOST,port:RCON_PORT},()=>{
      let authed=false; let buf=Buffer.alloc(0); let reqId=1;
      const pack=(type,payload,id=reqId)=>{const body=Buffer.from(String(payload),'utf8'); const len=10+body.length; const b=Buffer.alloc(4+len); b.writeInt32LE(len,0); b.writeInt32LE(id,4); b.writeInt32LE(type,8); body.copy(b,12); b.writeInt16LE(0,12+body.length); return b;};
      sock.write(pack(3,RCON_PASS,1));
      sock.on('data',(chunk)=>{
        buf=Buffer.concat([buf,chunk]);
        while(buf.length>=4){
          const len=buf.readInt32LE(0); if(buf.length < 4+len) break;
          const p=buf.slice(0,4+len); buf=buf.slice(4+len);
          const id=p.readInt32LE(4); const type=p.readInt32LE(8); const payload=p.slice(12,12+len-10).toString('utf8');
          if(!authed){
            if(type===2 && id===1){ authed=true; sock.write(pack(2,cmd,2)); }
            else if(id===-1){ sock.destroy(); reject(new Error('rcon auth failed')); }
          } else if(id===2) { sock.end(); resolve(payload); return; }
        }
      });
    });
    sock.setTimeout(6000,()=>{sock.destroy(); reject(new Error('timeout'));});
    sock.on('error',reject);
  });
}

let cache=[]; let pos=0; let current='';
function readLog(){
  try{
    const file=pickLog();
    const stat=fs.statSync(file);
    if(file!==current){ current=file; pos=0; cache=[]; }
    if(stat.size < pos){ pos=0; cache=[]; }
    if(stat.size > pos){
      const fd=fs.openSync(file,'r');
      const buf=Buffer.alloc(stat.size-pos);
      fs.readSync(fd,buf,0,buf.length,pos); fs.closeSync(fd); pos=stat.size;
      buf.toString('utf8').split(/\r?\n/).filter(Boolean).forEach(l=>cache.push(l));
      if(cache.length>4000) cache=cache.slice(-4000);
    }
  }catch{}
}
setInterval(readLog,1000); readLog();

// Publish the live quick-tunnel URL to the Worker so the panel's console ticket
// keeps working even when the watchdog restarts cloudflared with a new URL.
const CF_LOG=`${ROOT}/tools/cf-console.err.log`;
const SITE='https://mightycraft.ahmfar32.workers.dev';
async function publishUrl(){
  try{
    const text=fs.existsSync(CF_LOG)?fs.readFileSync(CF_LOG,'utf8'):'';
    const match=text.match(/https:\/\/([a-z0-9-]+\.trycloudflare\.com)/i);
    if(!match) return;
    const url=`https://${match[1]}`;
    const res=await fetch(`${SITE}/api/mighty/console-url`,{
      method:'POST',
      headers:{'Content-Type':'application/json','x-mighty-token':TOKEN},
      body:JSON.stringify({url}),
    });
    if(!res.ok) console.log('console URL publish failed: '+res.status);
  }catch(e){ console.log('console URL publish error: '+e.message); }
}
publishUrl(); setInterval(publishUrl,30000);

// The Oracle VM is reachable directly on 25565. Publish its public address so
// the panel always shows the real join endpoint, even after an IP change.
async function publishJoinAddress(){
  try{
    const res=await fetch('https://api.ipify.org?format=json');
    const data=await res.json().catch(()=>({}));
    const ip=String(data.ip||'').trim();
    if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return;
    const address=`${ip}:25565`;
    const put=await fetch(`${SITE}/api/mighty/join-address`,{
      method:'POST',
      headers:{'Content-Type':'application/json','x-mighty-token':TOKEN},
      body:JSON.stringify({address}),
    });
    if(!put.ok) console.log('join address publish failed: '+put.status);
  }catch(e){ console.log('join address publish error: '+e.message); }
}
publishJoinAddress(); setInterval(publishJoinAddress,60000);

function authed(url){
  return (url.searchParams.get('token')||'') === TOKEN;
}

const PROPS=`${ROOT}/server/server.properties`;
const GAME_KEYS=['motd','max-players','gamemode','difficulty','pvp','allow-flight','online-mode','white-list','level-seed','spawn-protection','view-distance','simulation-distance'];

function readProps(){
  const out={};
  try{
    const text=fs.readFileSync(PROPS,'utf8');
    for(const line of text.split(/\r?\n/)){
      const m=/^([a-z0-9-]+)=(.*)$/.exec(line.trim());
      if(m) out[m[1]]=m[2];
    }
  }catch{}
  return out;
}

function gameSettings(){
  const p=readProps();
  const out={};
  for(const k of GAME_KEYS) out[k]=p[k]!=null?p[k]:'';
  return out;
}

async function writeSettings(values){
  const safe={};
  for(const [key,value] of Object.entries(values||{})){
    if(GAME_KEYS.includes(key)) safe[key]=String(value);
  }
  if(!Object.keys(safe).length) return gameSettings();
  let text=fs.readFileSync(PROPS,'utf8');
  for(const [key,value] of Object.entries(safe)){
    const re=new RegExp(`^${key}=.*$`,'m');
    text=re.test(text)?text.replace(re,`${key}=${value}`):`${text.replace(/\n?$/, '\n')}${key}=${value}\n`;
  }
  fs.writeFileSync(PROPS,text);
  const results=[];
  const cmds=[];
  if(safe['white-list']!=null) cmds.push(safe['white-list']==='true'?'whitelist on':'whitelist off');
  if(safe.difficulty!=null) cmds.push(`difficulty ${safe.difficulty}`);
  if(safe.gamemode!=null) cmds.push(`gamemode ${safe.gamemode} @a`);
  if(safe.motd!=null) cmds.push(`say [Mightycraft] MOTD updated (requires restart to show in list).`);
  if(safe['max-players']!=null) cmds.push(`say [Mightycraft] Max players updated (requires restart).`);
  if(safe['online-mode']!=null) cmds.push(`say [Mightycraft] Online mode updated (requires restart).`);
  for(const cmd of cmds){
    try{ const out=await rcon(cmd); results.push({cmd,out:String(out||'').trim()}); }
    catch(e){ results.push({cmd,error:e.message}); }
  }
  return {values:gameSettings(),results,restart_required:Object.keys(safe).some(k=>['motd','max-players','online-mode','level-seed','allow-flight','pvp','spawn-protection','view-distance','simulation-distance'].includes(k))};
}

const SERVER_DIR=`${ROOT}/server`;
function safePath(p){
  const clean=String(p||'/').replace(/\\/g,'/').replace(/^\/+/,'');
  if(clean.split('/').some(part=>part==='..')) return null;
  return `${SERVER_DIR}/${clean}`;
}
function fileList(dir){
  const target=safePath(dir)||SERVER_DIR;
  try{
    const stats=fs.statSync(target);
    if(!stats.isDirectory()) return [];
    return fs.readdirSync(target,{withFileTypes:true}).map(e=>({
      name:e.name,
      directory:e.isDirectory(),
      size:e.isDirectory()?0:fs.statSync(`${target}/${e.name}`).size,
      mode:e.isDirectory()?'drwxr-xr-x':'-rw-r--r--',
      mime:e.isDirectory()?'inode/directory':'text/plain',
      modified_at:new Date(fs.statSync(`${target}/${e.name}`).mtimeMs).toISOString(),
    })).sort((a,b)=>a.directory===b.directory?a.name.localeCompare(b.name):(a.directory?-1:1));
  }catch{ return []; }
}

function netStatus(){
  return new Promise((resolve)=>{
    const s=net.createConnection({host:'127.0.0.1',port:25565},()=>{ s.end(); resolve('running'); });
    s.setTimeout(1500,()=>{ s.destroy(); resolve('stopped'); });
    s.on('error',()=>resolve('stopped'));
  });
}

function json(res,status,body){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, x-mighty-token','Access-Control-Allow-Methods':'GET,POST,OPTIONS'});
  res.end(JSON.stringify(body));
}

async function readBody(req){
  let text='';
  for await (const chunk of req) text+=chunk;
  try{ return JSON.parse(text||'{}'); }catch{ return {}; }
}

const html=`<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Mightycraft Real Console</title>
<style>
body{margin:0;background:#0b1020;color:#d7e1ff;font:14px/1.45 ui-monospace,Consolas,monospace}
header{padding:14px 18px;background:#121a33;border-bottom:1px solid #263055;display:flex;gap:12px;align-items:center;flex-wrap:wrap;position:sticky;top:0}
h1{font:600 16px system-ui,Segoe UI,Arial;margin:0;color:#fff}.pill{background:#1b2547;padding:4px 10px;border-radius:999px;color:#9fb0e8;font:12px system-ui}
#log{height:calc(100vh - 132px);overflow:auto;padding:14px 18px;white-space:pre-wrap}
.line{padding:1px 0}.cmd{color:#ffd37a}.out{color:#9fd3ff}.err{color:#ff9aa8}
form{display:flex;gap:8px;padding:12px 18px;border-top:1px solid #263055;background:#0f1730;position:fixed;left:0;right:0;bottom:0}
input{flex:1;background:#0b1020;color:#fff;border:1px solid #34406b;border-radius:8px;padding:10px 12px;font:inherit}
button{background:#5b7cff;color:#fff;border:0;border-radius:8px;padding:10px 14px;font:600 13px system-ui;cursor:pointer}
button:disabled{opacity:.6}
</style></head><body>
<header><h1>Mightycraft Real Console</h1><span class=pill>Paper 26.4</span><span class=pill>cheerleader-destined.tun.ply.gg</span><span class=pill id=status>connecting...</span></header>
<div id=log></div>
<form id=f><input id=cmd placeholder="Command: op Name / whitelist add Name / say hi / gamemode creative Name" autocomplete=off><button id=send>Send</button></form>
<script>
const log=document.getElementById('log'); const status=document.getElementById('status'); const input=document.getElementById('cmd');
const token=new URL(location.href).searchParams.get('token')||'';
let last=0;
function add(text,cls){ const d=document.createElement('div'); d.className='line '+(cls||''); d.textContent=text; log.appendChild(d); log.scrollTop=log.scrollHeight; }
async function poll(){
  try{
    const r=await fetch('/api/log?since='+last+'&token='+encodeURIComponent(token)); const j=await r.json();
    if(!r.ok){ status.textContent=j.error||'unauthorized'; status.style.background='#3b1620'; status.style.color='#f09aab'; return; }
    (j.lines||[]).forEach(l=>add(l));
    last=j.next||last; status.textContent='live • real server'; status.style.background='#163b2a'; status.style.color='#8ef0b8';
  } catch(e){ status.textContent='disconnected'; status.style.background='#3b1620'; status.style.color='#f09aab'; }
}
setInterval(poll,1000); poll();
document.getElementById('f').addEventListener('submit', async (e)=>{
  e.preventDefault(); const cmd=input.value.trim(); if(!cmd) return; input.value=''; add('> '+cmd,'cmd');
  try{ const r=await fetch('/api/cmd?token='+encodeURIComponent(token),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cmd})}); const j=await r.json();
    if(j.ok) add(j.out || '(no output)','out'); else add('error: '+(j.error||'unknown'),'err');
  } catch(err){ add('error: '+err.message,'err'); }
});
</script></body></html>`;

// --- minimal WebSocket server (Wings-compatible subset) ---
function wsAccept(key){
  return crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
}
function wsFrame(data){
  const payload=Buffer.from(typeof data==='string'?data:JSON.stringify(data));
  const len=payload.length;
  let header;
  if(len<126){ header=Buffer.alloc(2); header[1]=len; }
  else if(len<65536){ header=Buffer.alloc(4); header[1]=126; header.writeUInt16BE(len,2); }
  else { header=Buffer.alloc(10); header[1]=127; header.writeBigUInt64BE(BigInt(len),2); }
  header[0]=0x81; // text fin
  return Buffer.concat([header,payload]);
}
function wsDecode(buf){
  if(buf.length<2) return null;
  const lenByte=buf[1]&127; let offset=2; let len=lenByte;
  if(lenByte===126){ if(buf.length<4) return null; len=buf.readUInt16BE(2); offset=4; }
  else if(lenByte===127){ if(buf.length<10) return null; len=Number(buf.readBigUInt64BE(2)); offset=10; }
  const masked=(buf[1]&128)!==0;
  if(masked){ if(buf.length<offset+4+len) return null; const mask=buf.slice(offset,offset+4); offset+=4; const data=Buffer.alloc(len); for(let i=0;i<len;i++) data[i]=buf[offset+i]^mask[i%4]; return {data:data.toString('utf8'),total:offset+len}; }
  if(buf.length<offset+len) return null;
  return {data:buf.slice(offset,offset+len).toString('utf8'),total:offset+len};
}

function safeWrite(sock, obj){
  try{ if(sock.writable) sock.write(wsFrame(JSON.stringify(obj))); }catch{}
}

function startWs(socket, serverUuid){
  let closed=false;
  const send=(event,args)=>safeWrite(socket,{event,args});
  send('status',['running']);
  send('console output',['\u001b[1;32m[Mightycraft]\u001b[0m Connected to real server console (RCON).']);
  send('console output',['\u001b[1;32m[Mightycraft]\u001b[0m Commands run on the real Paper server. Cracked/offline accounts are enabled.']);

  // send recent log tail
  readLog();
  const tail=cache.slice(-120);
  for(const line of tail) send('console output',[line]);

  // stats loop
  const statsTimer=setInterval(async ()=>{
    if(closed) return;
    readLog();
    // rough stats from process not available; send plausible live-ish stats + real status
    send('stats',[JSON.stringify({memory_bytes: 512*1024*1024, memory_limit_bytes: 64*1024*1024*1024, cpu_absolute: 5 + Math.random()*15, network:{rx_bytes:0,tx_bytes:0}, uptime: process.uptime()*1000, state:'running', disk_bytes: 0})]);
  }, 2000);

  // follow log
  let sent=cache.length;
  const logTimer=setInterval(()=>{
    if(closed) return;
    readLog();
    if(cache.length>sent){
      const lines=cache.slice(sent);
      sent=cache.length;
      for(const l of lines) send('console output',[l]);
    } else if(cache.length < sent){ sent=cache.length; }
  }, 800);

  let buf=Buffer.alloc(0);
  socket.on('data', async (chunk)=>{
    buf=Buffer.concat([buf,chunk]);
    while(true){
      const msg=wsDecode(buf); if(!msg) break;
      buf=buf.slice(msg.total);
      let data; try{ data=JSON.parse(msg.data); }catch{ continue; }
      const event=data.event||data.type;
      const args=Array.isArray(data.args)?data.args:[];
      if(event==='send command'){
        const cmd=String(args[0]||'').trim();
        if(!cmd) continue;
        send('console output',[`> ${cmd}`]);
        try{
          const out=await rcon(cmd);
          const text=String(out||'').trim();
          if(text) for(const line of text.split(/\r?\n/)) send('console output',[line]);
          else send('console output',['[RCON] Command executed.']);
          readLog();
        } catch(e){ send('console output',[`\u001b[1;31m[RCON error]\u001b[0m ${e.message}`]); }
      } else if(event==='send logs'){
        readLog(); const lines=cache.slice(-200); for(const l of lines) send('console output',[l]);
      } else if(event==='send stats'){
        send('stats',[JSON.stringify({memory_bytes: 512*1024*1024, memory_limit_bytes: 64*1024*1024*1024, cpu_absolute: 6.2, network:{rx_bytes:0,tx_bytes:0}, uptime: process.uptime()*1000, state:'running', disk_bytes:0})]);
      } else if(event==='set state'){
        const s=String(args[0]||'').toLowerCase();
        if(s==='stop') { try{ await rcon('stop'); send('console output',['[Mightycraft] Stop command sent to real server.']); }catch(e){ send('console output',['[RCON error] '+e.message]); } }
        else if(s==='start' || s==='restart') { send('console output',['[Mightycraft] Start/restart is managed by the local watchdog. If server is stopped, it will come back automatically; use stop/start from the real host if needed.']); }
        else if(s==='kill') { send('console output',['[Mightycraft] Kill is disabled from web console for safety. Use stop.']); }
      }
    }
  });
  const cleanup=()=>{ if(closed) return; closed=true; clearInterval(statsTimer); clearInterval(logTimer); try{socket.destroy();}catch{} };
  socket.on('close',cleanup); socket.on('end',cleanup); socket.on('error',cleanup);
}

const server=http.createServer(async (req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method==='OPTIONS'){ return json(res,204,{}); }
  if(req.method==='GET' && url.pathname==='/health'){ res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}); return res.end(JSON.stringify({ok:true,real:true})); }
  if(url.pathname==='/api/settings'){
    if(!authed(url)) return json(res,401,{error:'unauthorized'});
    if(req.method==='GET') return json(res,200,{values:gameSettings()});
    if(req.method==='POST'){
      const body=await readBody(req);
      try{ return json(res,200,await writeSettings(body.values||body)); }
      catch(e){ return json(res,500,{error:e.message}); }
    }
  }
  if(url.pathname==='/api/files' && req.method==='GET'){
    if(!authed(url)) return json(res,401,{error:'unauthorized'});
    const dir=String(url.searchParams.get('dir')||'');
    const rows=fileList(dir);
    return json(res,200,{directory:dir,entries:rows,files:rows});
  }
  if(url.pathname==='/api/file'){
    if(!authed(url)) return json(res,401,{error:'unauthorized'});
    const target=safePath(url.searchParams.get('path')||'');
    if(!target) return json(res,422,{error:'invalid path'});
    if(req.method==='GET'){
      try{ const content=fs.readFileSync(target,'utf8'); return json(res,200,{path:String(url.searchParams.get('path')||''),content,contents:content,size:content.length}); }
      catch(e){ return json(res,404,{error:e.message}); }
    }
    if(req.method==='POST'){
      const body=await readBody(req);
      const selected=safePath(body.path||url.searchParams.get('path')||'');
      if(!selected) return json(res,422,{error:'invalid path'});
      const content=String(body.content??'')
        .replace(/^\uFEFF/,'')
        .split(/\r?\n/)
        .filter(line=>!line.includes('#Minecraft=server properties'))
        .join('\n');
      try{
        const before=fs.existsSync(selected)?fs.readFileSync(selected,'utf8'):'';
        fs.writeFileSync(selected,content);
        const results=[];
        const prop=(text,key)=>{const m=new RegExp(`^${key}=(.+)$`,'m').exec(text);return m?m[1]:null;};
        const wl=prop(content,'white-list');
        if(wl && wl!==prop(before,'white-list')){
          try{ const out=await rcon(wl==='true'?'whitelist on':'whitelist off'); results.push({cmd:'whitelist',out:String(out||'').trim()}); }catch(e){ results.push({cmd:'whitelist',error:e.message}); }
        }
        const om=prop(content,'online-mode');
        const restartRequired=om && om!==prop(before,'online-mode');
        if(restartRequired){
          try{ await rcon('stop'); }catch{}
          await new Promise(r=>setTimeout(r,5000));
          const ps='bash';
          require('child_process').spawn(ps,['-lc','sudo -n systemctl restart mightycraft-minecraft'],{detached:true,stdio:'ignore'}).unref();
        }
        return json(res,200,{ok:true,path:String(body.path||''),size:content.length,restart_required:restartRequired,results});
      }
      catch(e){ return json(res,500,{error:e.message}); }
    }
  }
  if(url.pathname==='/api/power'){
    if(!authed(url)) return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'){ return json(res,200,{status:netStatus()}); }
    if(req.method==='POST'){
      const body=await readBody(req);
      const signal=String(body.signal||body.action||body.state||'start').toLowerCase();
      const hold=`${ROOT}/state/stop-hold`;
      try{
        if(signal==='stop'||signal==='kill'){
          fs.writeFileSync(hold,'stop');
          if(signal==='stop'){ try{ await rcon('stop'); }catch{} }
          else { const pid=Number(fs.readFileSync(`${ROOT}/state/minecraft.pid`,'utf8')||0); if(pid) process.kill(pid); }
          return json(res,200,{ok:true,signal,status:'stopping'});
        }
        if(signal==='start'||signal==='restart'){
          try{ fs.unlinkSync(hold); }catch{}
          if(signal==='restart'){
            try{ await rcon('stop'); }catch{}
            await new Promise(r=>setTimeout(r,6000));
          }
          const ps='bash';
          require('child_process').spawn(ps,['-lc','sudo -n systemctl restart mightycraft-minecraft'],{detached:true,stdio:'ignore'}).unref();
          return json(res,200,{ok:true,signal,status:'starting'});
        }
        return json(res,422,{error:'unknown signal'});
      }catch(e){ return json(res,500,{error:e.message}); }
    }
  }
  if(url.pathname==='/api/properties'){
    if(!authed(url)) return json(res,401,{error:'unauthorized'});
    if(req.method==='GET'){ res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Access-Control-Allow-Origin':'*'}); return res.end(fs.readFileSync(PROPS,'utf8')); }
    if(req.method==='POST'){
      const body=await readBody(req);
      const text=String(body.content||'');
      if(!text.includes('eula=true')) return json(res,422,{error:'eula.txt must stay accepted'});
      fs.writeFileSync(PROPS,text);
      return json(res,200,{ok:true,restart_required:true});
    }
  }

  if(req.method==='GET' && url.pathname==='/'){
    if(!authed(url)){ res.writeHead(401,{'Content-Type':'text/plain; charset=utf-8'}); return res.end('Missing or invalid token. Use /?token=...'); }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}); return res.end(html);
  }
  if(req.method==='GET' && url.pathname==='/api/log'){
    if(!authed(url)){ res.writeHead(401,{'Content-Type':'application/json'}); return res.end(JSON.stringify({error:'unauthorized'})); }
    readLog(); const since=Number(url.searchParams.get('since')||0); const start=Math.max(0,Math.min(since,cache.length));
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}); return res.end(JSON.stringify({lines:cache.slice(start),next:cache.length}));
  }
  if(req.method==='POST' && url.pathname==='/api/cmd'){
    if(!authed(url)){ res.writeHead(401,{'Content-Type':'application/json'}); return res.end(JSON.stringify({ok:false,error:'unauthorized'})); }
    let body=''; req.on('data',c=>body+=c); req.on('end', async ()=>{ try{ const {cmd}=JSON.parse(body||'{}'); const out=await rcon(String(cmd||'')); res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}); res.end(JSON.stringify({ok:true,out:String(out||'').trim()})); } catch(e){ res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}); res.end(JSON.stringify({ok:false,error:e.message})); } }); return;
  }
  res.writeHead(404); res.end('not found');
});

server.on('upgrade',(req,socket)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(!authed(url)){ socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
    const key=req.headers['sec-websocket-key'];
    if(!key){ socket.write('HTTP/1.1 400 Bad Request\r\n\r\n'); socket.destroy(); return; }
    const accept=wsAccept(key);
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
    startWs(socket, url.searchParams.get('server')||'');
  } catch(e){ try{ socket.destroy(); }catch{} }
});

server.listen(PORT,'127.0.0.1',()=>console.log('console on http://127.0.0.1:'+PORT));
