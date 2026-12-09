








import{getToken}from'../auth.js';
import{ApiError,ORG_SLUG,formatApiError,refreshAccessToken}from'../api.js';
import{useT}from'./i18n.js';

const t=useT('community');

const BASE=`/api/v1/orgs/${ORG_SLUG}/portal/community/media`;
const MB=1024*1024;

export const MEDIA_ACCEPT='image/png,image/jpeg,image/webp,image/gif';


export function mediaConfig(branding){
const raw=branding?.community_media||{};
const mb=Number(raw.max_upload_mb);
return{
uploadsEnabled:raw.uploads_enabled!==false,
maxUploadMb:Number.isFinite(mb)&&mb>0?mb:10,
accept:typeof raw.accept==='string'&&raw.accept.trim()?raw.accept:MEDIA_ACCEPT,
};
}

async function send(path,init={}){
const url=`${BASE}${path}`;
const headers={'Cache-Control':'no-cache',...(init.headers||{})};
const token=getToken();
if(token)headers.Authorization=`Bearer ${token}`;
const call=()=>fetch(url,{...init,headers,cache:'no-store'});
let res;
try{
res=await call();



if(res.status===401&&token&&(await refreshAccessToken())){
headers.Authorization=`Bearer ${getToken()}`;
res=await call();
}
}catch(err){
if(init.signal?.aborted||err?.name==='AbortError')throw new DOMException('Aborted','AbortError');
const wrapped=new ApiError(0,err?.message||'Network error');
wrapped.code='network';
throw wrapped;
}
const body=await res.json().catch(()=>null);
if(!res.ok){
const err=new ApiError(res.status,body?.detail||`Request failed (${res.status})`);
err.code=typeof body?.code==='string'?body.code:'';
throw err;
}
return body;
}

export const mediaApi={

upload(file,purpose,{signal}={}){
const form=new FormData();
form.append('purpose',purpose);
form.append('file',file,file.name||'image');
return send('',{method:'POST',body:form,signal});
},

link(url,purpose,{signal}={}){
return send('/link',{
method:'POST',
headers:{'Content-Type':'application/json'},
body:JSON.stringify({url,purpose}),
signal,
});
},

list({signal}={}){
return send('',{method:'GET',signal});
},

remove(token,{signal}={}){
return send(`/${encodeURIComponent(token)}`,{method:'DELETE',signal});
},
};


export function checkImageFile(file,config){
if(!file)return t('images.chooseAFileFirst');
const types=String(config.accept||MEDIA_ACCEPT).split(',').map((type)=>type.trim()).filter(Boolean);
const known=file.type?types.includes(file.type):/\.(png|jpe?g|webp|gif)$/i.test(file.name||'');
if(!known||file.size===0)return t('images.errorNotAnImage');
if(file.size>config.maxUploadMb*MB)return t('images.errorTooLarge',{mb:config.maxUploadMb});
return'';
}

const MESSAGES={
too_large:(config)=>t('images.errorTooLarge',{mb:config.maxUploadMb}),
not_an_image:()=>t('images.errorNotAnImage'),
too_many_pixels:()=>t('images.errorTooManyPixels'),
rate_limited:()=>t('images.errorRateLimited'),
quota:()=>t('images.errorQuota'),
link_failed:()=>t('images.errorLinkFailed'),
uploads_off:()=>t('images.errorUploadsOff'),
suspended:()=>t('images.errorSuspended'),
storage_unavailable:()=>t('images.errorStorage'),
blocked:()=>t('images.errorBlocked'),
in_use:()=>t('images.errorInUse'),
network:()=>t('images.errorNetwork'),
signed_out:()=>t('images.errorSignedOut'),
};


export const STOPS_THE_QUEUE=new Set(['rate_limited','quota','uploads_off','suspended','storage_unavailable','network','signed_out']);


export function mediaErrorCode(err){
if(err?.code)return err.code;
if(err?.status===413)return'too_large';
if(err?.status===401)return'signed_out';
if(err?.status===503)return'storage_unavailable';
return'';
}


export function mediaErrorMessage(err,config){
const message=MESSAGES[mediaErrorCode(err)];
return message?message(config||mediaConfig(null)):formatApiError(err);
}
