







import{api}from'../api.js';

function qs(params={}){
const search=new URLSearchParams();
Object.entries(params).forEach(([key,value])=>{
if(value!=null&&value!==''&&value!==false)search.set(key,String(value));
});
const out=search.toString();
return out?`?${out}`:'';
}


const PUBLIC={public:true};

export const forumApi={
index(){
return api.get('storefront/community/forum',PUBLIC);
},
board(slug,params={}){
return api.get(`storefront/community/forum/boards/${encodeURIComponent(slug)}${qs(params)}`,PUBLIC);
},
thread(boardSlug,threadSlug,params={}){
return api.get(
`storefront/community/forum/threads/${encodeURIComponent(boardSlug)}/${encodeURIComponent(threadSlug)}${qs(params)}`,
);
},
search(params={}){
return api.get(`storefront/community/forum/search${qs(params)}`,PUBLIC);
},

threads(params={}){
return api.get(`storefront/community/forum/threads${qs(params)}`,PUBLIC);
},
tags(){
return api.get('storefront/community/forum/tags',PUBLIC);
},
tagThreads(tag,params={}){
return api.get(`storefront/community/forum/tags/${encodeURIComponent(tag)}${qs(params)}`,PUBLIC);
},
preview(bodyMarkdown){
return api.post('storefront/community/forum/preview',{body_markdown:bodyMarkdown});
},


me(){
return api.get('portal/community/forum/me');
},
subscriptions(params={}){
return api.get(`portal/community/forum/subscriptions${qs(params)}`);
},
markSubscriptionsRead(){
return api.post('portal/community/forum/subscriptions/read',{});
},
unsubscribe(threadId){
return api.delete(`portal/community/forum/threads/${threadId}/subscription`);
},

createThread(body){
return api.post('portal/community/forum/threads',body);
},
updateThread(threadId,body){
return api.put(`portal/community/forum/threads/${threadId}`,body);
},
deleteThread(threadId){
return api.delete(`portal/community/forum/threads/${threadId}`);
},
reply(threadId,body){
return api.post(`portal/community/forum/threads/${threadId}/posts`,body);
},
updatePost(postId,body){
return api.put(`portal/community/forum/posts/${postId}`,body);
},
deletePost(postId){
return api.delete(`portal/community/forum/posts/${postId}`);
},
vote(postId,value){
return api.post(`portal/community/forum/posts/${postId}/vote`,{value});
},
react(postId,reactionType){
return api.post(`portal/community/forum/posts/${postId}/react`,{reaction_type:reactionType});
},
markSolution(threadId,postId){
return api.post(`portal/community/forum/threads/${threadId}/solution?post_id=${postId}`,{});
},
clearSolution(threadId){
return api.delete(`portal/community/forum/threads/${threadId}/solution`);
},
bump(threadId){
return api.post(`portal/community/forum/threads/${threadId}/bump`,{});
},
toggleSubscription(threadId){
return api.post(`portal/community/forum/threads/${threadId}/subscription`,{});
},
report({threadId,postId,handle,category,reason}){
const params=qs({thread_id:threadId,post_id:postId,handle});
return api.post(`portal/community/forum/reports${params}`,{category,reason});
},

setFlags(threadId,body){
return api.post(`portal/community/forum/moderation/threads/${threadId}/flags`,body);
},
reports(params={}){
return api.get(`portal/community/forum/moderation/reports${qs(params)}`);
},

resolveReport(reportId,{action='none',note}={}){
return api.post(`portal/community/forum/moderation/reports/${reportId}/resolve`,{action,note});
},
setRole(handle,role){
return api.post(
`portal/community/forum/moderation/members/${encodeURIComponent(handle)}/role`,
{role},
);
},
suspendMember(handle,suspend,reason){
return api.post(
`portal/community/forum/moderation/members/${encodeURIComponent(handle)}/suspend`,
{suspend,reason},
);
},
};

export const membersApi={
list(params={}){
return api.get(`storefront/community/members${qs(params)}`,PUBLIC);
},
profile(handle){
return api.get(`storefront/community/members/${encodeURIComponent(handle)}`);
},
wall(handle,params={}){
return api.get(`storefront/community/members/${encodeURIComponent(handle)}/wall${qs(params)}`);
},

activity(handle,params={}){
return api.get(`storefront/community/members/${encodeURIComponent(handle)}/activity${qs(params)}`,PUBLIC);
},
postToWall(handle,bodyMarkdown){
return api.post(`portal/community/members/${encodeURIComponent(handle)}/wall`,{
body_markdown:bodyMarkdown,
});
},
commentOnWallPost(wallPostId,bodyMarkdown){
return api.post(`portal/community/wall/${wallPostId}/comments`,{
body_markdown:bodyMarkdown,
});
},
deleteWallPost(wallPostId){
return api.delete(`portal/community/wall/${wallPostId}`);
},
deleteWallComment(commentId){
return api.delete(`portal/community/wall/comments/${commentId}`);
},
me(){
return api.get('portal/community/profile');
},
updateMe(body){
return api.put('portal/community/profile',body);
},
};






const FALLBACK={
forum_base:'/community',
forum_index:'/community/forum',
members_base:'/community/members',
profile_base:'/community/users',
};

export function forumConfig(branding){
return branding?.community_forum||{};
}

export function forumEnabled(branding){
return Boolean(branding?.community_forum?.enabled);
}


export function forumBase(branding){
return forumConfig(branding).forum_base||FALLBACK.forum_base;
}





export function forumAtRoot(branding){
const cfg=forumConfig(branding);
if(typeof cfg.forum_at_root==='boolean')return cfg.forum_at_root;
const prefix=String(cfg.path_prefix||'/community').replace(/\/$/,'')||'/community';
return forumBase(branding)===prefix;
}







export function forumIndexHref(branding){
const cfg=forumConfig(branding);
if(cfg.forum_index)return cfg.forum_index;
if(!cfg.forum_base)return FALLBACK.forum_index;
if(!forumAtRoot(branding))return forumBase(branding);
const prefix=String(cfg.path_prefix||'/community').replace(/\/$/,'')||'/community';
return`${prefix}/forum`;
}

export function membersBase(branding){
return forumConfig(branding).members_base||FALLBACK.members_base;
}

export function profileBase(branding){
return forumConfig(branding).profile_base||FALLBACK.profile_base;
}

export function memberDirectoryEnabled(branding){
return Boolean(forumConfig(branding).member_directory_enabled);
}

export function profileHref(branding,handle){
return`${profileBase(branding)}/${encodeURIComponent(handle||'')}`;
}

export function threadHref(branding,boardSlug,threadSlug){
return`${forumBase(branding)}/${boardSlug}/${threadSlug}`;
}

export function tagHref(branding,tag){
return`${forumBase(branding)}/tags/${encodeURIComponent(String(tag||''))}`;
}






export const THREAD_KINDS=[
{value:'discussion',labelKey:'forum.kindDiscussion',blurbKey:'forum.kindDiscussionBlurb',icon:'message-circle'},
{value:'question',labelKey:'forum.kindQuestion',blurbKey:'forum.kindQuestionBlurb',icon:'help-circle'},
{value:'showcase',labelKey:'forum.kindShowcase',blurbKey:'forum.kindShowcaseBlurb',icon:'image'},
];


export const KIND_LABEL_KEYS={
discussion:'forum.kindDiscussion',
question:'forum.kindQuestion',
showcase:'forum.kindShowcase',
announcement:'forum.kindAnnouncement',
};


export const RESOLVE_ACTIONS=[
{value:'none',labelKey:'forumApi.resolveDismiss',blurbKey:'forumApi.resolveDismissBlurb'},
{value:'remove',labelKey:'forumApi.resolveRemove',blurbKey:'forumApi.resolveRemoveBlurb',danger:true},
{value:'suspend',labelKey:'forumApi.resolveSuspend',blurbKey:'forumApi.resolveSuspendBlurb',danger:true},
];






export const ROLE_LADDER=[
'member',
'premium',
'supreme',
'ultimate',
'support',
'supervisor',
'architect',
'administrator',
];

export const STAFF_ROLES=['support','supervisor','architect','administrator'];

export function isStaffRole(role){
return STAFF_ROLES.includes(String(role||'').toLowerCase());
}






export const REACTION_LABELS={
like:'👍',
love:'❤️',
fire:'🔥',
hype:'🎉',
yay:'🙌',
grin:'😄',
shock:'😮',
sad:'😢',
plead:'🥺',
wave:'👋',
wtf:'🤯',
drool:'🤤',
knife:'🔪',
};


export const REACTION_NAMES={
like:'Like',
love:'Love',
fire:'Fire',
hype:'Hype',
yay:'Yay',
grin:'Grin',
shock:'Shock',
sad:'Sad',
plead:'Plead',
wave:'Wave',
wtf:'WTF',
drool:'Drool',
knife:'Knife',
};

function capitalize(value){
const text=String(value||'');
return text?text.charAt(0).toUpperCase()+text.slice(1):'';
}

export function reactionName(kind){
return REACTION_NAMES[kind]||capitalize(kind);
}







export function reactionIconUrl(branding,kind){
const template=String(forumConfig(branding).reaction_icon_path||'');
if(!template||!kind)return'';
return template.split('{kind}').join(encodeURIComponent(String(kind)));
}






export function roleLabel(branding,role){
const slug=String(role||'member').toLowerCase();
const labels=forumConfig(branding).role_labels||{};
return labels[slug]||capitalize(slug);
}



export const THREAD_SORTS=[
{value:'hot',labelKey:'forumApi.sortHot'},
{value:'new',labelKey:'forumApi.sortNew'},
{value:'top',labelKey:'forumApi.sortTop'},
{value:'active',labelKey:'forumApi.sortActive'},
{value:'unanswered',labelKey:'forumApi.sortUnanswered'},
];

export const POST_SORTS=[
{value:'best',labelKey:'forumApi.postSortBest'},
{value:'new',labelKey:'forumApi.postSortNewest'},
{value:'old',labelKey:'forumApi.postSortOldest'},
{value:'top',labelKey:'forumApi.postSortTop'},
];

export const REPORT_CATEGORIES=[
{value:'spam',labelKey:'forumApi.reportSpam'},
{value:'abuse',labelKey:'forumApi.reportAbuse'},
{value:'off_topic',labelKey:'forumApi.reportOffTopic'},
{value:'illegal',labelKey:'forumApi.reportIllegal'},
{value:'personal_info',labelKey:'forumApi.reportPersonalInfo'},
{value:'other',labelKey:'forumApi.reportOther'},
];
