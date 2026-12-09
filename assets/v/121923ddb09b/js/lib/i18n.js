














export const SUPPORTED_LANGUAGES=[
'en','nl','ru','es','fr','de','pl','pt','cs','hi','tr','it','bg','vi','id','uk','ro','ar',
];

export const NATIVE_NAMES={
en:'English',
nl:'Nederlands',
ru:'Русский',
es:'Español',
fr:'Français',
de:'Deutsch',
pl:'Polski',
pt:'Português',
cs:'Čeština',
hi:'हिन्दी',
tr:'Türkçe',
it:'Italiano',
bg:'Български',
vi:'Tiếng Việt',
id:'Bahasa Indonesia',
uk:'Українська',
ro:'Română',
ar:'العربية',
};


export const DEFAULT_LANGUAGE='en';










export const LOCALIZED_PAGES=[
'/','/products','/create-free-server','/status','/community',
'/community/servers','/community/guides','/downloads','/careers',
'/email','/object-storage',
];

export const LANG_CODES={
en:'EN',nl:'NL',ru:'RU',es:'ES',fr:'FR',de:'DE',
pl:'PL',pt:'PT',cs:'CS',hi:'HI',tr:'TR',it:'IT',bg:'BG',
vi:'VI',id:'ID',uk:'UK',ro:'RO',ar:'AR',
};





export const RTL_LANGUAGES=['ar'];

export function isRtlLanguage(code){
return RTL_LANGUAGES.includes(code);
}






export function pageDirection(lang,pathname){
const raw=pathname===undefined?(typeof location==='undefined'?'/':location.pathname):pathname;
if(/^\/staff(\/|$)/.test(splitLocale(raw).path))return'ltr';
return isRtlLanguage(lang)?'rtl':'ltr';
}


export function applyDirection(lang=current,pathname){
if(typeof document==='undefined')return'ltr';
const dir=pageDirection(lang,pathname);
if(document.documentElement.dir!==dir)document.documentElement.dir=dir;
return dir;
}






export function intlTag(lang){
const tag=String(lang||'en');
return tag.split('-')[0]==='ar'&&!tag.includes('-u-')?`${tag}-u-nu-latn`:tag;
}

const NAMESPACES=[
'common','navigation','auth','errors','home','server',
'account','community','products','payment','permissions',
'support','migrate',
];


export const CHROME_NAMESPACES=['common','navigation'];

const STORAGE_KEY='i18nextLng';
const TAB_KEY='mcshTabLanguage';
const DEFAULT_NS='common';


const bundles={};
let current='en';
const listeners=new Set();

function readStore(area,key){
try{
return(area==='tab'?sessionStorage:localStorage).getItem(key)||'';
}catch{
return'';
}
}

function writeStore(area,key,value){
try{
(area==='tab'?sessionStorage:localStorage).setItem(key,value);
}catch{

}
}


function supportedCode(tag){
const base=String(tag||'').toLowerCase().split(/[-_]/)[0];
return SUPPORTED_LANGUAGES.includes(base)?base:'';
}


export function storedLanguage(){
return supportedCode(readStore('local',STORAGE_KEY));
}


export function tabLanguage(){
return supportedCode(readStore('tab',TAB_KEY));
}






export function preferredLanguage(){
const chosen=storedLanguage();
if(chosen)return chosen;
const list=typeof navigator==='undefined'
?[]
:(Array.isArray(navigator.languages)?navigator.languages:[]);
for(const tag of list){
const code=supportedCode(tag);
if(code)return code;
}
return'';
}







export function splitLocale(pathname){
const raw=String(pathname||'/');
const match=raw.match(/^\/([a-z]{2})(\/.*)?$/);
if(match&&match[1]!==DEFAULT_LANGUAGE&&SUPPORTED_LANGUAGES.includes(match[1])){
return{locale:match[1],path:match[2]&&match[2]!=='/'?match[2]:'/'};
}
return{locale:null,path:raw};
}


export function urlLocale(){
return typeof location==='undefined'?null:splitLocale(location.pathname).locale;
}






export function localizedPath(path,code){
const raw=String(path||'/');
const cut=raw.search(/[?#]/);
const head=cut<0?raw:raw.slice(0,cut);
const tail=cut<0?'':raw.slice(cut);
const clean=head.replace(/\/+$/,'')||'/';
if(!code||code===DEFAULT_LANGUAGE||!head.startsWith('/')||head.startsWith('//'))return raw;
if(!LOCALIZED_PAGES.includes(clean))return raw;
return`/${code}${clean==='/'?'':clean}${tail}`;
}







export function detectLanguage(pathname){
const raw=pathname===undefined?(typeof location==='undefined'?'/':location.pathname):pathname;
const{locale,path}=splitLocale(raw);
if(locale)return locale;
const clean=String(path||'/').replace(/\/+$/,'')||'/';
if(LOCALIZED_PAGES.includes(clean))return DEFAULT_LANGUAGE;
const tab=tabLanguage();
if(tab)return tab;
const saved=storedLanguage();
if(saved)return saved;
const nav=typeof navigator==='undefined'?'':supportedCode(navigator.language);
return nav||DEFAULT_LANGUAGE;
}





export function assetPrefix(){
const fromHtml=document.documentElement.getAttribute('data-asset-prefix');
if(fromHtml)return fromHtml.replace(/\/$/,'');
const script=document.querySelector('script[type="module"][src*="/js/app.js"]');
const src=script?.getAttribute('src')||script?.src||'';
const match=src.match(/^(.*)\/js\/app\.js(?:\?.*)?$/);
if(match)return match[1].replace(/\/$/,'');
return'/assets';
}

async function fetchNamespace(lang,ns){


const res=await fetch(`${assetPrefix()}/i18n/${lang}/${ns}.json`);
if(!res.ok)throw new Error(`${lang}/${ns} ${res.status}`);
return res.json();
}

const loadedListeners=new Set();
let notifyTimer=null;


function scheduleNotify(){
if(notifyTimer!==null)return;
notifyTimer=setTimeout(()=>{
notifyTimer=null;
for(const fn of loadedListeners){
try{
fn();
}catch{

}
}
},0);
}






export function onTranslationsLoaded(fn){
loadedListeners.add(fn);
return()=>loadedListeners.delete(fn);
}


const inflight=new Map();

function hasNamespace(lang,ns){
return Boolean(bundles[lang]&&ns in bundles[lang]);
}

function loadNamespace(lang,ns){
const key=`${lang}/${ns}`;
if(!inflight.has(key)){
inflight.set(
key,
fetchNamespace(lang,ns).then(
(data)=>{
bundles[lang]={...(bundles[lang]||{}),[ns]:data};
},
async()=>{


bundles[lang]={...(bundles[lang]||{}),[ns]:{}};
if(lang!==DEFAULT_LANGUAGE)await loadNamespace(DEFAULT_LANGUAGE,ns);
},
),
);
}
return inflight.get(key);
}

async function loadNamespaces(lang,namespaces){
if(!SUPPORTED_LANGUAGES.includes(lang)||!namespaces.length)return;
await Promise.all(namespaces.map((ns)=>loadNamespace(lang,ns)));
}

export async function loadLanguage(lang){
if(!SUPPORTED_LANGUAGES.includes(lang))return;
const have=bundles[lang]||{};
const missing=NAMESPACES.filter((ns)=>!(ns in have));
if(!missing.length)return;
await loadNamespaces(lang,missing);
}

async function loadChromeThen(lang){
await loadNamespaces(lang,CHROME_NAMESPACES);
}

async function loadRestThen(lang){
const rest=NAMESPACES.filter((ns)=>!CHROME_NAMESPACES.includes(ns));
await loadNamespaces(lang,rest);
}


export async function initI18nChrome(){
current=detectLanguage();


if(urlLocale())writeStore('tab',TAB_KEY,current);
await loadChromeThen(current);
document.documentElement.lang=current;
applyDirection(current);
return current;
}








const REST_TIMEOUT_MS=4000;


function waitFor(loaded){
let timedOut=false;
let timer;
const limit=new Promise((resolve)=>{
timer=setTimeout(()=>{
timedOut=true;
resolve();
},REST_TIMEOUT_MS);
});
loaded.then(()=>{
clearTimeout(timer);
if(timedOut)scheduleNotify();
});
return Promise.race([loaded,limit]);
}

let markRestLoaded;
const restLoaded=new Promise((resolve)=>{markRestLoaded=resolve;});
let restSettled=false;









export function whenTranslationsReady(){
if(restSettled)return Promise.resolve();


initI18nRest().catch(()=>{});
return waitFor(restLoaded);
}


export function translationsReady(){
return restSettled;
}









export function whenNamespacesReady(namespaces){
if(restSettled)return Promise.resolve();
const wanted=[...new Set([...CHROME_NAMESPACES,...namespaces])];
return waitFor(loadNamespaces(current,wanted));
}

let restStarted=null;


export function initI18nRest(){
if(!restStarted){
restStarted=(async()=>{
try{
await loadRestThen(current);
}finally{


restSettled=true;
markRestLoaded();
}
})();
}
return restStarted;
}


export async function initI18n(){
await initI18nChrome();
await initI18nRest();
return current;
}

export function currentLanguage(){
return current;
}









export function rememberLanguage(lang){
if(!SUPPORTED_LANGUAGES.includes(lang))return false;
writeStore('local',STORAGE_KEY,lang);
writeStore('tab',TAB_KEY,lang);
return true;
}


export async function changeLanguage(lang){
if(!SUPPORTED_LANGUAGES.includes(lang)||lang===current)return;
await loadLanguage(lang);
current=lang;
rememberLanguage(lang);
document.documentElement.lang=lang;
applyDirection(lang);
for(const fn of listeners){
try{
fn(lang);
}catch{

}
}
}

export function onLanguageChange(fn){
listeners.add(fn);
return()=>listeners.delete(fn);
}

function lookup(lang,ns,path){
let node=bundles[lang]?.[ns];
for(const part of path){
if(node==null||typeof node!=='object')return undefined;
node=node[part];
}
return node;
}

const numberFormats=new Map();


function formatCount(value){
let format=numberFormats.get(current);
if(!format){
try{
format=new Intl.NumberFormat(intlTag(current));
}catch{
format=new Intl.NumberFormat('en');
}
numberFormats.set(current,format);
}
return format.format(value);
}


const LRI='\u2066';
const FSI='\u2068';
const PDI='\u2069';

const LATIN_TOKEN='[A-Za-z0-9\\u2068\\u2069](?:[A-Za-z0-9\\u2068\\u2069.,%/+:_#-]*[A-Za-z0-9%\\u2068\\u2069])?';
const LATIN_RUN=new RegExp(`${LATIN_TOKEN}(?:[ \\u00a0]${LATIN_TOKEN})+`,'g');







export function isolateLatin(text){
return String(text).replace(LATIN_RUN,(run)=>(/\d/.test(run)&&/[A-Za-z]/.test(run)?`${LRI}${run}${PDI}`:run));
}


function isRtlPage(){
return typeof document==='undefined'?isRtlLanguage(current):document.documentElement.dir==='rtl';
}


export function isolateLtr(text){
return isRtlPage()?`${LRI}${String(text).replace(/\u200f/g,'')}${PDI}`:String(text);
}







function interpolate(text,vars){
const rtl=isRtlPage();
const filled=vars
?text.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g,(whole,key)=>{
if(!Object.prototype.hasOwnProperty.call(vars,key))return whole;
const value=vars[key];
const shown=key==='count'&&typeof value==='number'&&Number.isFinite(value)?formatCount(value):String(value);
return rtl?`${FSI}${shown}${PDI}`:shown;
})
:text;
return rtl?isolateLatin(filled):filled;
}

const pluralRules=new Map();


export function pluralCategory(lang,count){
let rules=pluralRules.get(lang);
if(!rules){
try{
rules=new Intl.PluralRules(lang);
}catch{
rules=new Intl.PluralRules('en');
}
pluralRules.set(lang,rules);
}
return rules.select(count);
}







function pluralPaths(path,count,lang){
const leaf=path[path.length-1];
const base=path.slice(0,-1);
const withSuffix=(suffix)=>[...base,`${leaf}_${suffix}`];
const category=pluralCategory(lang,count);
const out=[];
if(category==='one'){
out.push(withSuffix('one'));
}else{
if(category!=='other')out.push(withSuffix(category));
out.push(withSuffix('other'),withSuffix('plural'));
if(count===1)out.push(withSuffix('one'));
}
return out;
}






function noteMiss(lang,ns,options){
if(lang===DEFAULT_LANGUAGE||!SUPPORTED_LANGUAGES.includes(lang))return;
if(!hasNamespace(lang,ns)){
loadNamespace(lang,ns).then(scheduleNotify);
return;
}

if(typeof options.defaultValue==='string')return;
if(hasNamespace(DEFAULT_LANGUAGE,ns)||inflight.has(`${DEFAULT_LANGUAGE}/${ns}`))return;
loadNamespace(DEFAULT_LANGUAGE,ns).then(scheduleNotify);
}










export function translate(key,options={}){
const raw=String(key||'');
let ns=options.ns||DEFAULT_NS;
let rest=raw;
if(raw.includes(':')){
const[head,...tail]=raw.split(':');
ns=head;
rest=tail.join(':');
}
const path=rest.split('.');

const candidates=[];
if(typeof options.count==='number')candidates.push(...pluralPaths(path,options.count,current));


if(path.length>1)candidates.push([rest]);
candidates.push(path);


for(const lang of current===DEFAULT_LANGUAGE?[current]:[current,DEFAULT_LANGUAGE]){
for(const candidate of candidates){
const found=lookup(lang,ns,candidate);
if(typeof found==='string')return interpolate(found,options);

if(found!=null&&typeof found==='object'&&options.returnObjects)return found;
}
if(lang===current)noteMiss(current,ns,options);
}


if(typeof options.defaultValue==='string'){
return interpolate(options.defaultValue,options);
}

return raw;
}







export async function loadCopy(lang,ns){
if(!SUPPORTED_LANGUAGES.includes(lang))return false;
if(bundles[lang]?.[ns]&&Object.keys(bundles[lang][ns]).length)return true;
try{
const data=await fetchNamespace(lang,ns);
bundles[lang]={...(bundles[lang]||{}),[ns]:data};
return true;
}catch{
return false;
}
}


export function translateIn(lang,key,vars){
const[ns,...tail]=String(key||'').split(':');
const found=lookup(lang,ns,tail.join(':').split('.'));
return typeof found==='string'?interpolate(found,vars):'';
}


const bound=new Map();













export function useT(ns=DEFAULT_NS){
let t=bound.get(ns);
if(!t){
t=(key,options)=>translate(key,{ns,...(options||{})});
bound.set(ns,t);
}
return t;
}

export{NAMESPACES};
