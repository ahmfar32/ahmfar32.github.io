








export const MEDIA_WIDTHS=[64,128,320,480,640,800,960,1280];

const MEDIA_PATH=/^\/media\/([a-z2-7]{26})-([1-9]\d{0,4})x([1-9]\d{0,4})\.(webp|gif|png|jpg)$/;


export function parseMediaPath(src){
const match=MEDIA_PATH.exec(String(src||'').trim());
if(!match)return null;
return{token:match[1],width:Number(match[2]),height:Number(match[3]),ext:match[4]};
}

export function isMediaPath(src){
return parseMediaPath(src)!==null;
}





export function mediaSrcset(src,{min=0}={}){
const media=parseMediaPath(src);
if(!media)return'';
const base=`/media/${media.token}-${media.width}x${media.height}`;
const copies=MEDIA_WIDTHS
.filter((w)=>w>=min&&w<media.width)
.map((w)=>`${base}~${w}.webp ${w}w`);
return[...copies,`${base}.${media.ext} ${media.width}w`].join(', ');
}






export function mediaImg(src,{sizes='100vw',min=0,width,height}={}){
const media=parseMediaPath(src);
const out={};
if(media){
out.srcset=mediaSrcset(src,{min});
out.sizes=sizes;
}
out.src=src;
const w=width??media?.width;
const h=height??media?.height;
if(w!=null)out.width=w;
if(h!=null)out.height=h;
return out;
}

const DISCORD_FACE=/^(https:\/\/cdn\.discordapp\.com\/avatars\/\d+\/[A-Za-z0-9_]+\.(?:png|webp|jpg|jpeg|gif))(?:\?size=\d+)?$/;









export function sizedLinkedFace(src,size){
const face=DISCORD_FACE.exec(String(src||''));
return face?`${face[1]}?size=${size}`:src;
}
