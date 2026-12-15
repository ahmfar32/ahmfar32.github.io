



import{api}from'../api.js';
import{useT}from'./i18n.js';

export const guidesApi={
list(params={}){
const qs=new URLSearchParams();
Object.entries(params).forEach(([k,v])=>{
if(v!=null&&v!=='')qs.set(k,String(v));
});
const q=qs.toString();
return api.get(q?`storefront/community/guides?${q}`:'storefront/community/guides',{public:true});
},
get(slug,view='live'){
const qs=view&&view!=='live'?`?view=${encodeURIComponent(view)}`:'';
return api.get(`storefront/community/guides/${encodeURIComponent(slug)}${qs}`);
},
preview(body_markdown){
return api.post('storefront/community/guides/preview',{body_markdown});
},
voteHelpful(slug,helpful){
return api.post(`storefront/community/guides/${encodeURIComponent(slug)}/helpful`,{helpful});
},
report(slug,reason){
return api.post(`storefront/community/guides/${encodeURIComponent(slug)}/report`,{reason});
},
listComments(slug){
return api.get(`storefront/community/guides/${encodeURIComponent(slug)}/comments`);
},
postComment(slug,body_markdown){
return api.post(`storefront/community/guides/${encodeURIComponent(slug)}/comments`,{body_markdown});
},
myArticles(){
return api.get('portal/community/guides/articles');
},
getArticle(id,view='proposed'){
return api.get(`portal/community/guides/articles/${id}?view=${encodeURIComponent(view)}`);
},
createArticle(body){
return api.post('portal/community/guides/articles',body);
},
propose(id,body){
return api.post(`portal/community/guides/articles/${id}/propose`,body);
},
updateArticle(id,body){
return api.put(`portal/community/guides/articles/${id}`,body);
},
withdraw(id){
return api.post(`portal/community/guides/articles/${id}/proposal/withdraw`);
},

deleteArticle(id){
return api.delete(`portal/community/guides/articles/${id}`);
},
diff(id){
return api.get(`portal/community/guides/articles/${id}/diff`);
},
notifications(){
return api.get('portal/community/guides/notifications');
},
markNotificationRead(id){
return api.post(`portal/community/guides/notifications/${id}/read`);
},
moderationQueue(){
return api.get('portal/community/guides/moderation');
},

approve(id,{note,revisionId}={}){
return api.post(`portal/community/guides/moderation/articles/${id}/approve`,{note:note||null,revision_id:revisionId??null});
},

reject(id,reason,{revisionId}={}){
return api.post(`portal/community/guides/moderation/articles/${id}/reject`,{reason,revision_id:revisionId??null});
},

requestChanges(id,note,{revisionId}={}){
return api.post(`portal/community/guides/moderation/articles/${id}/request-changes`,{note,revision_id:revisionId??null});
},
approveComment(id){
return api.post(`portal/community/guides/moderation/comments/${id}/approve`);
},

rejectComment(id,reason){
return api.post(`portal/community/guides/moderation/comments/${id}/reject`,{reason});
},
resolveReport(id){
return api.post(`portal/community/guides/moderation/reports/${id}/resolve`);
},
};

export function guidesEnabled(branding){
return Boolean(branding?.community_knowledgebase?.enabled);
}

const t=useT('community');

const CATEGORY_KEYS={
'getting started':'gettingStarted',
gameplay:'gameplay',
mods:'mods',
performance:'performance',
networking:'networking',
billing:'billing',
other:'other',
};

const LEVEL_KEYS=new Set(['beginner','intermediate','advanced']);







export function categoryLabel(value){
const text=String(value||'').trim();
const key=CATEGORY_KEYS[text.toLowerCase()];
return key?t(`guides.categories.${key}`):text;
}






export function difficultyLabel(value){
const text=String(value||'').trim();
if(!text)return'';
const slug=text.toLowerCase();
if(LEVEL_KEYS.has(slug))return t(`guides.levels.${slug}`);
return text.charAt(0).toUpperCase()+text.slice(1);
}

export function guidesBase(branding){
const kb=branding?.community_knowledgebase;
if(kb?.guides_base){
const b=String(kb.guides_base).replace(/\/$/,'');
return b.startsWith('/')?b:`/${b}`;
}
const prefix=(kb?.path_prefix||branding?.public_server_list?.path_prefix||'/community').replace(/\/$/,'')||'/community';
const seg=(kb?.guides_segment||'guides').replace(/^\/|\/$/g,'')||'guides';
const p=prefix.startsWith('/')?prefix:`/${prefix}`;
return`${p}/${seg}`;
}
