














import{h}from'../vendor/preact.mjs';
import htm from'../vendor/htm.mjs';

const html=htm.bind(h);

export const MOTD_PALETTE={
0:'#2A2A2A',
1:'#5555FF',
2:'#55FF55',
3:'#55FFFF',
4:'#FF5555',
5:'#FF55FF',
6:'#FFAA00',
7:'#D4D4D4',
8:'#8B8B8B',
9:'#7B7BFF',
a:'#7BFF7B',
b:'#7BFFFF',
c:'#FF7B7B',
d:'#FF7BFF',
e:'#FFFF7B',
f:'#FFFFFF',
};


export const MOTD_DEFAULT_COLOR='#D4D4D4';


export const MOTD_MAX_LINES=2;

const SECTION='\u00a7';

const HEX_RUN=/^(?:\u00a7[0-9a-fA-F]){6}/;

const ESCAPED_SECTION_RE=/\\u00[aA]7/g;


export function normalizeMotd(text){
return String(text??'').replace(ESCAPED_SECTION_RE,SECTION);
}

function freshStyle(){
return{
color:MOTD_DEFAULT_COLOR,
bold:false,
italic:false,
underline:false,
strike:false,
obfuscated:false,
};
}

function applyCode(style,code){
switch(code){
case'r':
return freshStyle();
case'l':
return{...style,bold:true};
case'o':
return{...style,italic:true};
case'n':
return{...style,underline:true};
case'm':
return{...style,strike:true};
case'k':
return{...style,obfuscated:true};
default:


if(MOTD_PALETTE[code])return{...freshStyle(),color:MOTD_PALETTE[code]};

return style;
}
}









export function parseMotd(text,{maxLines=MOTD_MAX_LINES}={}){
const lines=normalizeMotd(text).split(/\r?\n/);
const kept=maxLines>0?lines.slice(0,maxLines):lines;
return kept.map((line)=>{
const segments=[];
let style=freshStyle();
let buffer='';
const flush=()=>{
if(buffer)segments.push({text:buffer,...style});
buffer='';
};
for(let i=0;i<line.length;i+=1){
const ch=line[i];
if(ch===SECTION&&i+1<line.length){
flush();
const code=line[i+1].toLowerCase();
const hex=code==='x'?HEX_RUN.exec(line.slice(i+2,i+14)):null;
if(hex){
const digits=hex[0].replace(/\u00a7/g,'').toUpperCase();
style={...freshStyle(),color:`#${digits}`};
i+=13;
}else{
style=applyCode(style,code);
i+=1;
}
}else if(ch!==SECTION){
buffer+=ch;
}
}
flush();
return segments;
});
}


export function stripMotd(text,{maxLines=0}={}){
return parseMotd(text,{maxLines})
.map((line)=>line.map((seg)=>seg.text).join(''))
.join('\n');
}


export function hasMotdText(text,options){
return parseMotd(text,options).some((line)=>line.some((seg)=>seg.text.trim()));
}

function segmentClass(seg){
return[
'mcsh-mc-seg',
seg.bold&&'is-bold',
seg.italic&&'is-italic',
seg.underline&&'is-underline',
seg.strike&&'is-strike',
seg.obfuscated&&'is-obfuscated',
]
.filter(Boolean)
.join(' ');
}








export function Motd({text,maxLines=MOTD_MAX_LINES,class:className=''}){
const lines=parseMotd(text,{maxLines});
return html`
    <span class=${`mcsh-mc-text ${className}`.trim()} title=${stripMotd(text)}>
      ${lines.map((segments,i)=>html`
        <span class="mcsh-mc-line" key=${i}>
          ${segments.map((seg,j)=>html`
            <span
              key=${j}
              class=${segmentClass(seg)}
              style=${{color:seg.color}}
            >${seg.text}</span>
          `)}
        </span>
      `)}
    </span>
  `;
}
