















import{communityApi}from'./community-api.js';

export const TTL_MS=30_000;

export const KEYS={
overview:'overview',
servers:'servers:players:1',
guides:'guides:newest:1',
forum:'forum:index',
members:'members:posts:1',
};

const entries=new Map();
let inflight=null;
let inflightPages=null;

function now(){
return Date.now();
}

export function read(key){
const hit=entries.get(key);
if(!hit)return null;
if(now()>=hit.expiresAt){
entries.delete(key);
return null;
}
return hit.value;
}

export function write(key,value){
if(value==null){
entries.delete(key);
return;
}
entries.set(key,{value,expiresAt:now()+TTL_MS});
}

export function clear(){
entries.clear();
inflight=null;
inflightPages=null;
}






export function ingest(overview){
if(!overview||typeof overview!=='object')return overview;
write(KEYS.overview,overview);
return overview;
}


export function ingestPages(overview){
if(!overview||typeof overview!=='object')return overview;
write(KEYS.overview,overview);
if(overview.servers?.page)write(KEYS.servers,overview.servers.page);
if(overview.guides?.page)write(KEYS.guides,overview.guides.page);
if(overview.forum)write(KEYS.forum,overview.forum);
if(overview.members)write(KEYS.members,overview.members);
return overview;
}

export function warm({force=false}={}){
if(!force){
const fresh=read(KEYS.overview);
if(fresh)return Promise.resolve(fresh);
if(inflight)return inflight;
if(inflightPages)return inflightPages;
}
const pending=communityApi
.overview()
.then(ingest)
.finally(()=>{
if(inflight===pending)inflight=null;
});
inflight=pending;
return pending;
}





export function warmPages({force=false}={}){
if(!force){
const seeded=[KEYS.servers,KEYS.guides,KEYS.forum,KEYS.members].every(
(key)=>read(key)!=null,
);
if(seeded)return Promise.resolve(read(KEYS.overview));
if(inflightPages)return inflightPages;
}
const pending=communityApi
.overview({pages:true})
.then(ingestPages)
.finally(()=>{
if(inflightPages===pending)inflightPages=null;
});
inflightPages=pending;
return pending;
}





export function get(key,loader){
const cached=read(key);
const pending=Promise.resolve()
.then(loader)
.then((value)=>{
write(key,value);
return value;
});
if(cached){
pending.catch(()=>{});
return Promise.resolve(cached);
}
return pending;
}

export function isCommunityPath(path){
const clean=String(path||'').split('?')[0].split('#')[0]||'/';
return clean==='/community'||clean.startsWith('/community/');
}
