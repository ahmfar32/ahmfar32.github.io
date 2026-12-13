(function(){
"use strict";
if(window.__ctTrack)return;
window.__ctTrack=1;
// The static demo (GitHub Pages, or a local copy) has no /t backend. Reporting
// would only fill the console with 404s, so the beacon stays off there.
var DEMO_HOST=/(^|\.)github\.io$/i.test(location.hostname)||location.hostname==="localhost"||location.hostname==="127.0.0.1"||location.hostname==="";
if(DEMO_HOST)return;
var T=(function(){
  try{
    var n=document.querySelector('script[src*="/t/script.js"]');
    if(n&&n.src)return new URL("/t",n.src).href.replace(/\/$/,"");
  }catch(e){}
  return "/t";
})();
var ORG=2;
var SID=null;
var CN="_ct_sid";
var VN="_ct_vid";
var HB=30000;
var SEC=location.protocol==="https:"?";Secure":"";
var pageStart=Date.now();
var maxScroll=0;
var lastTouch="";

var CLICKS=["gclid","gbraid","wbraid","dclid","fbclid","ttclid","msclkid","rdt_cid","twclid","li_fat_id","epik","sccid"];
var CLICK_ALIASES={"msclickid":"msclkid"};
function clickIds(search){
  var seen=Object.create(null),out={},keys=[];
  try{
    new URLSearchParams(search).forEach(function(v,k){
      k=String(k).trim().toLowerCase();
      v=String(v).replace(/[\x00-\x1f\x7f]/g,"").trim();
      if(!k||!v||k in seen)return;
      seen[k]=v;keys.push(k);
    });
  }catch(e){return out;}
  keys.forEach(function(k){
    var n=k.indexOf("_uet")===0?k.slice(4):k;
    if(Object.prototype.hasOwnProperty.call(CLICK_ALIASES,n))n=CLICK_ALIASES[n];
    var v=seen[k].slice(0,128);
    if(CLICKS.indexOf(n)<0||Object.prototype.hasOwnProperty.call(out,n))return;
    if(/^[A-Za-z0-9_\-.~+\/=:%*]+$/.test(v))out[n]=v;
  });
  return out;
}

function getCookie(n){var m=document.cookie.match(new RegExp("(?:^|; )"+n+"=([^;]*)"));return m?m[1]:null;}

function post(path,data){
  if(ORG!=null&&data.org_id==null)data.org_id=ORG;
  var body=JSON.stringify(data);
  // text/plain is a simple request, so a page on another domain (a storefront on its own hosting
  // or on App Deployment) delivers the beacon without a CORS preflight. The server reads the JSON whatever the type.
  try{navigator.sendBeacon(T+path,new Blob([body],{type:"text/plain;charset=UTF-8"}));}
  catch(e){
    var x=new XMLHttpRequest();
    x.open("POST",T+path,true);
    x.setRequestHeader("Content-Type","text/plain;charset=UTF-8");
    x.send(body);
  }
}

function sessionBody(){
  var b={
    screen_width:screen.width,
    screen_height:screen.height,
    timezone_offset:new Date().getTimezoneOffset(),
    language:navigator.language||"",
    referrer:document.referrer||null,
    landing_page:location.pathname+location.search,
    hostname:location.hostname||null,
    utm_source:getParam("utm_source"),
    utm_medium:getParam("utm_medium"),
    utm_campaign:getParam("utm_campaign"),
    utm_term:getParam("utm_term"),
    utm_content:getParam("utm_content"),
    utm_id:getParam("utm_id"),
    click_ids:clickIds(location.search),
    visitor_uuid:getCookie(VN)
  };
  if(ORG!=null)b.org_id=ORG;
  if(SID)b.session_id=SID;
  return b;
}

// A page that arrives with campaign data, or navigates to an address that has
// some, says so again, so a visit that began on another page is not lost.
function touchKey(){
  var c=clickIds(location.search),p=new URLSearchParams(location.search),k=[];
  ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","utm_id"].forEach(function(n){if(p.get(n))k.push(n+"="+p.get(n));});
  Object.keys(c).forEach(function(n){k.push(n+"="+c[n]);});
  return k.join("&");
}

function initSession(){
  SID=getCookie(CN);
  lastTouch=touchKey();
  // Always POST /session so org_id / hostname can attach even when middleware
  // already set _ct_sid on the HTML document request.
  return fetch(T+"/session",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(sessionBody()),
    credentials:"same-origin"
  }).then(function(r){return r.json();}).then(function(d){
    SID=d.session_id;
    document.cookie=CN+"="+SID+";path=/;max-age=1800;SameSite=Lax"+SEC;
    if(d.visitor_uuid&&!getCookie(VN))document.cookie=VN+"="+d.visitor_uuid+";path=/;max-age=31536000;SameSite=Lax"+SEC;
  }).catch(function(){});
}

// Another tab, or the server's answer to a beacon, may have renewed the visit's cookie.
function syncSid(){
  var c=getCookie(CN);
  if(c)SID=c;
}

function getParam(n){
  var u=new URLSearchParams(location.search);
  return u.get(n)||null;
}

// The address without its fragment: a sign-in hands its token over there.
function pageUrl(){return location.href.split("#")[0];}

function trackPageView(){
  if(!SID)return;
  post("/event",{
    session_id:SID,
    event_type:"page_view",
    page_url:pageUrl(),
    page_path:location.pathname+location.search,
    page_title:document.title,
    hostname:location.hostname||null,
    referrer_page:document.referrer||null
  });
  pageStart=Date.now();
  maxScroll=0;
}

// A visible page reports every HB as activity. A hidden page keeps reporting
// with hidden:true, which says only that the tab is still open, so the visitor
// stays counted as on the site for as long as any tab is open. The platform
// counts a visitor for 5 minutes after the last report. A browser slows a hidden
// tab's timer to about once a minute, well inside that.
function sendHeartbeat(){
  if(!SID)return;
  syncSid();
  post("/heartbeat",{
    session_id:SID,
    current_page:location.pathname+location.search,
    page_title:document.title,
    hostname:location.hostname||null,
    hidden:document.hidden===true
  });
}

function trackLeave(){
  if(!SID)return;
  post("/leave",{
    session_id:SID,
    page_url:pageUrl(),
    page_path:location.pathname+location.search,
    hostname:location.hostname||null,
    time_on_page_seconds:Math.round((Date.now()-pageStart)/1000),
    scroll_depth_percent:maxScroll
  });
}

function onScroll(){
  var h=document.documentElement;
  var scrollTop=window.pageYOffset||h.scrollTop;
  var scrollHeight=h.scrollHeight-h.clientHeight;
  if(scrollHeight>0){
    var pct=Math.round((scrollTop/scrollHeight)*100);
    if(pct>maxScroll)maxScroll=pct;
  }
}

function afterNavigation(){
  var key=touchKey();
  if(!key||key===lastTouch){trackPageView();return;}
  initSession().then(trackPageView);
}

function setupSPA(){
  var pushState=history.pushState;
  history.pushState=function(){
    trackLeave();
    pushState.apply(history,arguments);
    setTimeout(afterNavigation,50);
  };
  window.addEventListener("popstate",function(){
    trackLeave();
    setTimeout(afterNavigation,50);
  });
}

initSession().then(function(){
  trackPageView();
  setInterval(sendHeartbeat,HB);
  window.addEventListener("scroll",onScroll,{passive:true});
  window.addEventListener("beforeunload",trackLeave);
  window.addEventListener("pagehide",sendHeartbeat);
  window.addEventListener("focus",function(){syncSid();sendHeartbeat();});
  document.addEventListener("visibilitychange",function(){
    if(document.hidden)trackLeave();
    else sendHeartbeat();
  });
  setupSPA();
});
})();