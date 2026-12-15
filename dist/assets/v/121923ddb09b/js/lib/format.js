







import{intlTag,isolateLtr}from'./i18n.js';





const ZERO_DECIMAL=new Set([
'JPY','KRW','VND','CLP','ISK','PYG','RWF','UGX','VUV',
'XAF','XOF','XPF','BIF','DJF','GNF','KMF','MGA',
]);

const upper=(code)=>String(code||'USD').toUpperCase();


const publishedPlaces=new Map();


export function setCurrencyPlaces(rows){
publishedPlaces.clear();
for(const row of Array.isArray(rows)?rows:[]){
const places=Number(row?.decimal_places);
const code=String(row?.quote_currency||row?.code||'').toUpperCase();
if(code&&Number.isInteger(places)&&places>=0&&places<=4)publishedPlaces.set(code,places);
}
}


export function currencyPlaces(code){
const c=upper(code);
if(publishedPlaces.has(c))return publishedPlaces.get(c);
return ZERO_DECIMAL.has(c)?0:2;
}

const localeTags=new Map();





export function pageLocale(){
const tag=(typeof document!=='undefined'&&document.documentElement?.lang)||'en-US';
if(!localeTags.has(tag)){
let usable='en-US';
try{
usable=intlTag(Intl.getCanonicalLocales(tag)[0]||'en-US');
}catch{

}
localeTags.set(tag,usable);
}
return localeTags.get(tag);
}

const numberFormatters=new Map();






export function formatNumber(value,options){
const n=Number(value);
if(!Number.isFinite(n))return'—';
const locale=pageLocale();
const key=`${locale}|${options?JSON.stringify(options):''}`;
if(!numberFormatters.has(key)){
let made;
try{
made=new Intl.NumberFormat(locale,options);
}catch{
made=new Intl.NumberFormat('en-US',options);
}
numberFormatters.set(key,made);
}
return numberFormatters.get(key).format(n);
}

const formatters=new Map();

function currencyFormatter(locale,currency,digits){
const key=`${locale}|${currency}|${digits}`;
if(!formatters.has(key)){
let made=null;
for(const tag of locale==='en-US'?['en-US']:[locale,'en-US']){
try{
made=new Intl.NumberFormat(tag,{
style:'currency',
currency,
minimumFractionDigits:digits,
maximumFractionDigits:digits,
});
break;
}catch{

}
}
formatters.set(key,made);
}
return formatters.get(key);
}


export function currencySymbol(code){
const c=upper(code);
const fmt=currencyFormatter(pageLocale(),c,currencyPlaces(c));
const part=fmt?.formatToParts(0).find((p)=>p.type==='currency');
return part&&part.value!==c?part.value:'';
}

const nameLists=new Map();


export function currencyName(code){
const c=upper(code);
const locale=pageLocale();
if(!nameLists.has(locale)){
let names=null;
try{
names=new Intl.DisplayNames([locale,'en'],{type:'currency',fallback:'code'});
}catch{

}
nameLists.set(locale,names);
}
try{
return nameLists.get(locale)?.of(c)||c;
}catch{
return c;
}
}








export function money(amount,currency='USD',{compact=false}={}){
const value=Number(amount);
if(!Number.isFinite(value))return'—';
const code=upper(currency);
const places=currencyPlaces(code);
const digits=compact&&Number.isInteger(value)?0:places;
const fmt=currencyFormatter(pageLocale(),code,digits);
if(fmt)return isolateLtr(fmt.format(value));
return isolateLtr(`${value.toFixed(digits)} ${code}`);
}

const CYCLE_SUFFIX={
hourly:'/hr',
daily:'/day',
weekly:'/wk',
monthly:'/mo',
quarterly:'/qtr',
semi_annually:'/6mo',
annually:'/yr',
biennially:'/2yr',
};

export function cycleSuffix(cycle){
return CYCLE_SUFFIX[String(cycle||'').toLowerCase()]||'';
}

export function cycleLabel(cycle){
const key=String(cycle||'').toLowerCase();
if(key==='semi_annually')return'Semi-annually';
if(!key)return'';
return key.charAt(0).toUpperCase()+key.slice(1);
}


export function memory(mb){
const value=Number(mb);
if(!Number.isFinite(value)||value<=0)return'—';
if(value>=1024){
const gb=value/1024;
return isolateLtr(`${Number.isInteger(gb)?gb:gb.toFixed(1)} GB`);
}
return isolateLtr(`${Math.round(value)} MB`);
}

export function disk(mb){
return memory(mb);
}

export function bytes(value){
const n=Number(value);
if(!Number.isFinite(n)||n<0)return'—';
const units=['B','KB','MB','GB','TB'];
let i=0;
let out=n;
while(out>=1024&&i<units.length-1){
out/=1024;
i+=1;
}
return isolateLtr(`${out<10&&i>0?out.toFixed(1):Math.round(out)} ${units[i]}`);
}

export function percent(value,max){
const v=Number(value);
const m=Number(max);
if(!Number.isFinite(v)||!Number.isFinite(m)||m<=0)return 0;
return Math.max(0,Math.min(100,(v/m)*100));
}


export function parseDate(value){
if(!value)return null;
if(value instanceof Date)return value;
const text=String(value);
const iso=/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)?text:`${text.replace(' ','T')}Z`;
const date=new Date(iso);
return Number.isNaN(date.getTime())?null:date;
}

export function shortDate(value){
const date=parseDate(value);
if(!date)return'—';
return date.toLocaleDateString(pageLocale(),{day:'numeric',month:'short',year:'numeric'});
}

export function dateTime(value){
const date=parseDate(value);
if(!date)return'—';
return date.toLocaleString(pageLocale(),{
day:'numeric',
month:'short',
year:'numeric',
hour:'2-digit',
minute:'2-digit',
});
}

export function relative(value){
const date=parseDate(value);
if(!date)return'—';
const seconds=Math.round((date.getTime()-Date.now())/1000);
const abs=Math.abs(seconds);
const steps=[
[60,'second',1],
[3600,'minute',60],
[86400,'hour',3600],
[604800,'day',86400],
[2629800,'week',604800],
[31557600,'month',2629800],
[Infinity,'year',31557600],
];
for(const[limit,unit,divisor]of steps){
if(abs<limit){
const rtf=new Intl.RelativeTimeFormat(pageLocale(),{numeric:'auto'});
return rtf.format(Math.round(seconds/divisor),unit);
}
}
return shortDate(value);
}








export function regionName(code,locale){
const iso=String(code||'').trim().toUpperCase();

if(!/^[A-Z]{2}$/.test(iso)||iso==='ZZ')return'';
try{
const names=new Intl.DisplayNames([locale||pageLocale(),'en'],{type:'region',fallback:'code'});
return names.of(iso)||iso;
}catch{
return iso;
}
}


export function duration(seconds){
const total=Math.floor(Number(seconds)||0);
if(total<=0)return'—';
const days=Math.floor(total/86400);
const hours=Math.floor((total%86400)/3600);
const minutes=Math.floor((total%3600)/60);
if(days)return`${days}d ${hours}h`;
if(hours)return`${hours}h ${minutes}m`;
return`${minutes}m`;
}


export function toDate(value){
return parseDate(value);
}

export function fmtWhen(value){
return dateTime(value);
}

export function fmtAge(value){
return relative(value);
}

export function plural(count,singular,pluralForm){
const n=Number(count)||0;
return`${n} ${n===1?singular:pluralForm||`${singular}s`}`;
}


export function hostPort(host,port){
const h=String(host??'');
return`${h.includes(':')&&!h.startsWith('[')?`[${h}]`:h}:${port}`;
}

const GATEWAY_LABELS={
stripe:'Stripe',
square:'Square',
paypal:'PayPal',
paynow:'PayNow',
oceanpayment:'OceanPayment',
onchain:'Crypto',
};







export function gatewayLabel(name){
const text=String(name??'').trim();
if(!text)return'';
const adapter=text.toLowerCase().split(/[-_:]/)[0];
return GATEWAY_LABELS[adapter]||text;
}
