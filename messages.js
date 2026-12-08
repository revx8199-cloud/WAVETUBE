// ============ messages.js — czat/wiadomości prywatne ============

// ── ZEZWALAJ NA WIADOMOŚCI ───────────────────────────────────────────────
async function loadAllowMsgIntoSettings(){
  const el=document.getElementById('allowmsg-toggle');
  if(!el||!currentUser)return;
  const{data}=await sb.from('profiles').select('allow_messages').eq('id',currentUser.id).single();
  el.classList.toggle('on',data?.allow_messages!==false);
}
async function toggleAllowMessages(){
  if(!currentUser)return;
  const el=document.getElementById('allowmsg-toggle');
  const{data}=await sb.from('profiles').select('allow_messages').eq('id',currentUser.id).single();
  const newVal=!(data?.allow_messages!==false);
  await sb.from('profiles').upsert([{id:currentUser.id,allow_messages:newVal}],{onConflict:'id'});
  if(el)el.classList.toggle('on',newVal);
}

// ── ZEZWALAJ NA DZWONIENIE ───────────────────────────────────────────────
async function loadAllowCallsIntoSettings(){
  const el=document.getElementById('allowcalls-toggle');
  if(!el||!currentUser)return;
  const{data}=await sb.from('profiles').select('allow_calls').eq('id',currentUser.id).single();
  el.classList.toggle('on',data?.allow_calls!==false);
}
async function toggleAllowCalls(){
  if(!currentUser)return;
  const el=document.getElementById('allowcalls-toggle');
  const{data}=await sb.from('profiles').select('allow_calls').eq('id',currentUser.id).single();
  const newVal=!(data?.allow_calls!==false);
  await sb.from('profiles').upsert([{id:currentUser.id,allow_calls:newVal}],{onConflict:'id'});
  if(el)el.classList.toggle('on',newVal);
}

function getNextVideoId(currentId){
  const pool=videos.filter(v=>v.is_short!==true&&isDiscoverable(v)&&(!v.premiere||new Date(v.premiere)<=new Date()));
  if(pool.length<2)return null;
  const sorted=[...pool].sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
  const idx=sorted.findIndex(v=>String(v.id)===String(currentId));
  if(idx===-1)return sorted[0].id;
  return sorted[(idx+1)%sorted.length].id;
}

let autoplayTimer=null,autoplayTicksLeft=0;
function cancelAutoplayCountdown(){
  if(autoplayTimer){clearInterval(autoplayTimer);autoplayTimer=null;}
  const ov=document.getElementById('autoplay-overlay');
  if(ov)ov.remove();
}

function triggerAutoplayNext(){
  if(!getAutoplayNext()||!cur)return;
  const nextId=getNextVideoId(cur.id);
  if(!nextId)return;
  const nextV=videos.find(v=>v.id===nextId);
  if(!nextV)return;
  showAutoplayOverlay(nextV);
}

function showAutoplayOverlay(nextV){
  cancelAutoplayCountdown();
  const pw=document.getElementById('pw');
  if(!pw)return;
  autoplayTicksLeft=5;
  const CIRC=150.8;
  const ov=document.createElement('div');
  ov.id='autoplay-overlay';
  ov.className='autoplay-overlay';
  ov.innerHTML=`
    <div style="font-size:13px;color:#aaa">${t('autoplay_next_video')}</div>
    <img src="${esc(thumbFor(nextV)||'')}" alt="">
    <div style="font-weight:600;max-width:80%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(nextV.title||'')}</div>
    <div class="autoplay-ring">
      <svg width="56" height="56"><circle class="bg" cx="28" cy="28" r="24"/><circle class="fg" id="autoplay-ring-fg" cx="28" cy="28" r="24" stroke-dashoffset="0"/></svg>
      <span id="autoplay-ring-num">5</span>
    </div>
    <div style="display:flex;gap:10px">
      <button onclick="cancelAutoplayCountdown()" style="background:rgba(255,255,255,.15);border:none;color:#fff;padding:8px 18px;border-radius:20px;cursor:pointer;font-size:13px">${t('btn_cancel')}</button>
      <button onclick="cancelAutoplayCountdown();openP(${JSON.stringify(nextV.id)})" style="background:#cc0000;border:none;color:#fff;padding:8px 18px;border-radius:20px;cursor:pointer;font-size:13px;font-weight:600">${t('autoplay_play_now')}</button>
    </div>`;
  pw.appendChild(ov);
  autoplayTimer=setInterval(()=>{
    autoplayTicksLeft--;
    const numEl=document.getElementById('autoplay-ring-num');
    const ringEl=document.getElementById('autoplay-ring-fg');
    if(numEl)numEl.textContent=autoplayTicksLeft;
    if(ringEl)ringEl.style.strokeDashoffset=(CIRC*(5-autoplayTicksLeft)/5);
    if(autoplayTicksLeft<=0){
      cancelAutoplayCountdown();
      openP(nextV.id);
    }
  },1000);
}

// Natywny <video> (mp4) - wykrywamy koniec wprost
// (podłączane w setupNativePlayer poniżej)

// YouTube - oficjalne IFrame API, żeby wykryć koniec filmu
let ytApiLoading=false;
function ensureYtApi(cb){
  if(window.YT&&window.YT.Player){cb();return;}
  window._ytApiCallbacks=window._ytApiCallbacks||[];
  window._ytApiCallbacks.push(cb);
  if(ytApiLoading)return;
  ytApiLoading=true;
  window.onYouTubeIframeAPIReady=function(){
    (window._ytApiCallbacks||[]).forEach(f=>f());
    window._ytApiCallbacks=[];
  };
  const tag=document.createElement('script');
  tag.src='https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
}
let ytPlayerInstance=null;
function setupYtAutoplayWatcher(v){
  if(!getAutoplayNext())return;
  ensureYtApi(()=>{
    const iframeEl=document.getElementById('yt-player-iframe');
    if(!iframeEl)return;
    try{
      ytPlayerInstance=new YT.Player('yt-player-iframe',{
        events:{onStateChange:e=>{if(e.data===YT.PlayerState.ENDED)triggerAutoplayNext();}}
      });
    }catch(err){}
  });
}

let lastBroadcastText='';
function syncBroadcastText(text,byName){
  const key=text+'|'+(byName||'');
  if(key===lastBroadcastText)return;
  lastBroadcastText=key;
  let bar=document.getElementById('broadcast-bar');
  if(!text){
    if(bar)bar.remove();
    return;
  }
  if(bar)bar.remove(); // usuń stary, zbuduj nowy - żeby animacja wejścia zagrała przy każdej zmianie tekstu
  bar=document.createElement('div');
  bar.id='broadcast-bar';
  bar.style.cssText='position:fixed;top:66px;left:50%;transform:translateX(-50%);z-index:9000;background:var(--bg-card);color:var(--text-primary);border:1px solid var(--border);border-left:4px solid #cc0000;border-radius:12px;padding:12px 16px;font-size:13px;display:flex;align-items:center;gap:12px;max-width:min(560px,90vw);box-shadow:0 4px 20px rgba(0,0,0,.35);animation:broadcastSlideIn .3s ease-out';
  bar.innerHTML=`<span style="font-size:20px;flex-shrink:0">📢</span>
    <span style="line-height:1.4"><b style="color:#cc0000">${esc(byName||'Admin')}</b>${verifiedBadge('',ADMIN_USER_ID)}<span style="color:var(--text-tertiary)">:</span> ${esc(text)}</span>
    <button onclick="dismissBroadcastText()" style="background:var(--border-soft);border:none;color:var(--text-secondary);width:22px;height:22px;border-radius:50%;cursor:pointer;font-size:12px;line-height:1;flex-shrink:0;margin-left:4px">✕</button>`;
  document.body.appendChild(bar);
}

function dismissBroadcastText(){
  const bar=document.getElementById('broadcast-bar');
  if(bar)bar.remove();
}


// ── CHAT SYSTEM (Supabase) ────────────────────────────────────────────────────
let currentConvId=null;
let currentOtherUser=null;
let lastMsgsData=[];
const QUICK_REACTIONS=['👍','❤️','😂','😮','😢','🙏'];
let msgRealtimeChannel=null;
let notifRealtimeChannel=null;

// Realtime zamiast pollingu — jeden kanał na wiadomości, jeden na powiadomienia,
// nasłuchują tylko zdarzeń dotyczących zalogowanego użytkownika.
function subscribeRealtime(){
  unsubscribeRealtime();
  if(!currentUser)return;
  const uid=currentUser.id;
  msgRealtimeChannel=sb.channel('messages-'+uid)
    .on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:`receiver_id=eq.${uid}`},handleMessageRealtimeEvent)
    .on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:`sender_id=eq.${uid}`},handleMessageRealtimeEvent)
    .subscribe();
  notifRealtimeChannel=sb.channel('notifications-'+uid)
    .on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:`user_id=eq.${uid}`},handleNotificationRealtimeEvent)
    .subscribe();
}

function unsubscribeRealtime(){
  if(msgRealtimeChannel){sb.removeChannel(msgRealtimeChannel);msgRealtimeChannel=null;}
  if(notifRealtimeChannel){sb.removeChannel(notifRealtimeChannel);notifRealtimeChannel=null;}
}


function showMessages(){
  if(!currentUser){toast('Zaloguj się żeby korzystać z wiadomości!');return;}
  document.getElementById('messages-page').classList.add('open');
  document.body.style.overflow='hidden';
  loadBlockedUsers().then(loadConvList);
  updateRetentionNote();
}

async function updateRetentionNote(otherId){
  const el=document.getElementById('msg-retention-note');
  if(!el)return;
  // Pytamy bazę wprost (nie przez getProfile/cache) - cache mojego profilu bywa
  // nadpisany okrojonym obiektem bez is_vip przez saveProfile() przy logowaniu.
  const ids=[currentUser.id,otherId].filter(Boolean);
  const{data}=await sb.from('profiles').select('id,is_vip').in('id',ids);
  const anyVip=(data||[]).some(p=>p.is_vip);
  el.textContent=anyVip?t('msg_retention_note_vip'):t('msg_retention_note');
}

let blockedUsers={};

async function loadBlockedUsers(){
  if(!currentUser)return;
  const{data}=await sb.from('blocked_users').select('*').eq('blocker_id',currentUser.id);
  blockedUsers={};
  if(data)data.forEach(b=>{
    if(!b.expires_at||new Date(b.expires_at)>new Date())blockedUsers[b.blocked_id]=b.expires_at;
  });
}

function blockTimeLeft(expiresAt){
  if(!expiresAt)return t('msg_block_forever');
  const ms=new Date(expiresAt)-new Date();
  if(ms<=0)return'';
  const h=Math.ceil(ms/3600000);
  if(h<24)return t('msg_block_hours_left').replace('{h}',h);
  const d=Math.ceil(h/24);
  return t('msg_block_days_left').replace('{d}',d);
}

function closeMessages(){
  document.getElementById('messages-page').classList.remove('open');
  document.body.style.overflow='';
  currentConvId=null;
  currentOtherUser=null;
  showHome();
}

function convListTimeLabel(dateStr){
  const d=new Date(dateStr);
  const now=new Date();
  const lang=getLang();
  const locale=lang==='en'?'en-GB':lang==='ru'?'ru-RU':'pl-PL';
  const sameDay=d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()&&d.getDate()===now.getDate();
  if(sameDay)return d.toLocaleString(locale,{hour:'2-digit',minute:'2-digit'});
  const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
  const wasYesterday=d.getFullYear()===yesterday.getFullYear()&&d.getMonth()===yesterday.getMonth()&&d.getDate()===yesterday.getDate();
  if(wasYesterday)return t('time_yesterday');
  const sameYear=d.getFullYear()===now.getFullYear();
  return d.toLocaleString(locale,sameYear?{day:'numeric',month:'short'}:{day:'numeric',month:'short',year:'numeric'});
}

async function loadConvList(){
  const list=document.getElementById('conv-list');
  list.innerHTML=`<div style="padding:20px;text-align:center;color:#555;font-size:13px">⏳ ${t('loading_generic')}</div>`;
  const{data}=await sb.from('messages').select('*')
    .or(`sender_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`)
    .order('created_at',{ascending:false});
  // Preload profiles for all conversation partners
  if(data){
    const otherIds=[...new Set(data.map(m=>m.sender_id===currentUser.id?m.receiver_id:m.sender_id))];
    await Promise.all(otherIds.map(id=>getProfile(id)));
  }
  if(!data||!data.length){
    list.innerHTML=`<div style="padding:20px;text-align:center;color:#555;font-size:13px">${t('msg_no_convs')}<br>${t('msg_no_convs_sub').replace('{ic}',msgIcon())}</div>`;
    return;
  }
  // Group by conv_id
  const convMap={};
  data.forEach(m=>{
    if(!convMap[m.conv_id])convMap[m.conv_id]={lastMsg:m,unread:0};
    if(m.receiver_id===currentUser.id&&!m.read)convMap[m.conv_id].unread++;
  });
  list.innerHTML=Object.values(convMap).map(c=>{
    const m=c.lastMsg;
    const otherId=m.sender_id===currentUser.id?m.receiver_id:m.sender_id;
    const theirVideo=videos.find(v=>v.user_id===otherId);
    const theirProfile=profileCache[otherId];
    // Get name/avatar from message data (sender_name/sender_avatar saved when sending)
    const otherIsReceiver=m.sender_id===currentUser.id;
    const nameFromMsg=otherIsReceiver?(m.receiver_name||''):(m.sender_name||'');
    const avatarFromMsg=otherIsReceiver?(m.receiver_avatar||''):(m.sender_avatar||'');
    const name=theirProfile?.name||theirVideo?.user_name||theirVideo?.user_email?.split('@')[0]||nameFromMsg||'Użytkownik';
    const avatar=theirProfile?.avatar||theirVideo?.user_avatar||avatarFromMsg||'';
    const email=theirProfile?.email||theirVideo?.user_email||'';
    const time=convListTimeLabel(m.created_at);
    const isBlocked=!!blockedUsers[otherId];
    return`<div class="msg-conv-item${currentConvId===m.conv_id?' active':''}" onclick="openConv('${jsesc(m.conv_id)}','${jsesc(otherId)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')" style="${isBlocked?'opacity:.5':''}">
      ${avatar?`<img class="msg-conv-av" src="${esc(avatar)}" style="cursor:pointer" onclick="event.stopPropagation();closeMessages();showChannel('${jsesc(otherId)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`:''}
      <div class="msg-conv-av-ph" style="background:#cc0000;cursor:pointer;${avatar?'display:none':''}" onclick="event.stopPropagation();closeMessages();showChannel('${jsesc(otherId)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')">${(name||'?')[0].toUpperCase()}</div>
      <div class="msg-conv-info">
        <div class="msg-conv-name" style="cursor:pointer" onclick="event.stopPropagation();closeMessages();showChannel('${jsesc(otherId)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')">${esc(name)}${verifiedBadge(email,otherId)}${isBlocked?` <span style="color:#cc0000;font-size:11px;display:inline-flex;align-items:center;gap:3px"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8z"/></svg>${t('msg_blocked_badge')}</span>`:''}</div>
        <div class="msg-conv-last">${m.image_url?'📷 '+t('photo_label'):m.audio_url?'🎤 '+t('voice_msg_preview'):esc(m.text.substring(0,40))}</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <div class="msg-conv-time">${time}</div>
        ${c.unread>0&&!isBlocked?`<div class="msg-unread"></div>`:''}
      </div>
    </div>`;
  }).join('');
}

async function openConv(convId,otherId,otherName,otherAvatar,otherEmail){
  currentConvId=convId;
  currentOtherUser={id:otherId,name:otherName,avatar:otherAvatar,email:otherEmail};
  updateRetentionNote(otherId);
  // Mark as read
  await sb.from('messages').update({read:true}).eq('conv_id',convId).eq('receiver_id',currentUser.id);
  renderChatHeader();
  if(!blockedUsers[otherId]){
    await loadMessages();
  }
  loadConvList();
}

function renderChatHeader(){
  closeEmojiPicker();
  const area=document.getElementById('msg-chat-area');
  const o=currentOtherUser;
  const vid=videos.find(v=>v.user_id===o.id);
  const prof=profileCache[o.id];
  const name=prof?.name||vid?.user_name||vid?.user_email?.split('@')[0]||o.name||'Użytkownik';
  const avatar=prof?.avatar||vid?.user_avatar||o.avatar||'';
  const email=prof?.email||vid?.user_email||o.email||'';
  const isBlocked=!!blockedUsers[o.id];
  const expiresAt=blockedUsers[o.id];
  area.innerHTML=`
    <div class="msg-chat-header" style="position:relative">
      ${avatar?`<img class="msg-conv-av" src="${esc(avatar)}" style="width:36px;height:36px;cursor:pointer" onclick="closeMessages();showChannel('${jsesc(o.id)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`:''}
      <div class="msg-conv-av-ph" style="background:#cc0000;width:36px;height:36px;font-size:14px;cursor:pointer;${avatar?'display:none':''}" onclick="closeMessages();showChannel('${jsesc(o.id)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')">${(name||'?')[0].toUpperCase()}</div>
      <div class="msg-chat-name" style="flex:1;cursor:pointer" onclick="closeMessages();showChannel('${jsesc(o.id)}','${jsesc(name)}','${jsesc(avatar)}','${jsesc(email)}')">${esc(name)}${verifiedBadge(email,o.id)}</div>
      <button onclick="startCall('${jsesc(o.id)}','${jsesc(name)}','${jsesc(avatar)}')" title="${t('call_btn_tooltip')}" style="background:none;border:none;color:#ccc;cursor:pointer;padding:6px 10px;border-radius:50%;display:inline-flex" onmouseover="this.style.background='rgba(255,255,255,.1)'" onmouseout="this.style.background='none'">${phoneIconSvg()}</button>
      <button onclick="toggleChatMenu()" style="background:none;border:none;color:#fff;cursor:pointer;font-size:20px;padding:4px 10px;border-radius:50%" onmouseover="this.style.background='rgba(255,255,255,.1)'" onmouseout="this.style.background='none'">⋮</button>
      <div id="chat-menu" style="display:none;position:absolute;top:44px;right:0;background:var(--bg-panel);border:1px solid var(--border);border-radius:10px;min-width:210px;z-index:80;overflow:hidden;color:var(--text-primary)">
        <div onclick="deleteConversation()" style="padding:12px 16px;cursor:pointer;font-size:13px;display:flex;align-items:center;gap:10px;color:#ff6b6b" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">🗑 ${t('msg_delete_chat')}</div>
        <div class="dropdown-divider"></div>
        ${isBlocked?
          `<div onclick="unblockUser()" style="padding:12px 16px;cursor:pointer;font-size:13px;display:flex;align-items:center;gap:10px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>${t('msg_unblock_user')}</div>`
          :`<div style="padding:10px 16px 4px;font-size:11px;color:var(--text-tertiary);text-transform:uppercase">${t('msg_block_for')}</div>
          <div onclick="blockUser(24)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">${t('msg_block_24h')}</div>
          <div onclick="blockUser(168)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">${t('msg_block_7d')}</div>
          <div onclick="blockUser(720)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">${t('msg_block_30d')}</div>
          <div onclick="blockUser(null)" style="padding:11px 16px;cursor:pointer;font-size:13px;color:#ff6b6b" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">${t('msg_block_forever')}</div>`
        }
      </div>
    </div>
    ${isBlocked?`<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;flex:1;padding:30px;text-align:center;color:var(--text-tertiary);gap:10px">
        <svg viewBox="0 0 24 24" width="32" height="32" fill="#cc0000"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8z"/></svg>
        <div>${t('msg_you_blocked')}<br><span style="font-size:12px;color:var(--text-tertiary)">${blockTimeLeft(expiresAt)}</span></div>
        <button onclick="unblockUser()" style="margin-top:6px;background:var(--border-soft);border:none;color:var(--text-primary);padding:8px 18px;border-radius:20px;cursor:pointer;font-size:13px">${t('msg_unblock_btn')}</button>
      </div>`
      :`<div class="msg-chat-messages" id="msg-msgs-list"></div>
    <div class="msg-input-area" style="position:relative">
      <button onclick="toggleEmojiPicker('msg-inp',this)" style="background:none;border:none;color:var(--text-secondary);cursor:pointer;font-size:20px;padding:6px;flex-shrink:0" title="${t('emoji_tooltip')}">😊</button>
      <button onclick="document.getElementById('chat-img-inp').click()" style="background:none;border:none;color:var(--text-secondary);cursor:pointer;padding:6px;flex-shrink:0;display:inline-flex" title="${t('send_photo_tooltip')}">${cameraIconSvg()}</button>
      <input type="file" id="chat-img-inp" accept="image/*" style="display:none" onchange="sendChatImage(this.files[0]);this.value=''">
      <button id="chat-mic-btn" onclick="toggleVoiceRecording()" style="background:none;border:none;color:var(--text-secondary);cursor:pointer;padding:6px;flex-shrink:0;display:inline-flex" title="${t('voice_msg_btn')}">${micIconSvg()}</button>
      <span id="chat-rec-timer" style="display:none;color:#cc0000;font-size:12px;font-weight:600;align-self:center;flex-shrink:0">0:00</span>
      <textarea class="msg-input" id="msg-inp" placeholder="${t('msg_placeholder')}" rows="1" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendChatMsg();}"></textarea>
      <button class="msg-send-btn" onclick="sendChatMsg()">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="white"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
      </button>
    </div>`}`;
}

function toggleChatMenu(){
  const el=document.getElementById('chat-menu');
  if(!el)return;
  el.style.display=el.style.display==='none'||!el.style.display?'block':'none';
}

async function deleteConversation(){
  if(!currentConvId)return;
  if(!await showConfirm(t('confirm_delete_conv'),t('confirm_delete_conv_sub')))return;
  await sb.from('messages').delete().eq('conv_id',currentConvId);
  currentConvId=null;
  currentOtherUser=null;
  document.getElementById('msg-chat-area').innerHTML=`<div class="msg-no-conv">
    <svg viewBox="0 0 24 24" width="64" height="64" fill="#555"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg>
    <p>${t('msg_pick_conv')}</p>
  </div>`;
  loadConvList();
  toast(t('toast_chat_deleted'));
}

async function blockUser(hours){
  if(!currentOtherUser||!currentUser)return;
  const expires_at=hours?new Date(Date.now()+hours*3600*1000).toISOString():null;
  await sb.from('blocked_users').delete().eq('blocker_id',currentUser.id).eq('blocked_id',currentOtherUser.id);
  await sb.from('blocked_users').insert([{blocker_id:currentUser.id,blocked_id:currentOtherUser.id,expires_at}]);
  await loadBlockedUsers();
  renderChatHeader();
  loadConvList();
  toast(t('msg_user_blocked_toast')+'<svg viewBox="0 0 24 24" width="16" height="16" style="vertical-align:-3px;margin-left:4px" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9C4.63 15.55 4 13.85 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1C19.37 8.45 20 10.15 20 12c0 4.42-3.58 8-8 8z"/></svg>',true);
}

async function unblockUser(){
  if(!currentOtherUser||!currentUser)return;
  await sb.from('blocked_users').delete().eq('blocker_id',currentUser.id).eq('blocked_id',currentOtherUser.id);
  await loadBlockedUsers();
  renderChatHeader();
  await loadMessages();
  loadConvList();
  toast(t('msg_user_unblocked_toast')+'<svg viewBox="0 0 24 24" width="16" height="16" style="vertical-align:-3px;margin-left:4px" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',true);
}

function msgDayLabel(d){
  const now=new Date();
  const lang=getLang();
  const locale=lang==='en'?'en-GB':lang==='ru'?'ru-RU':'pl-PL';
  const sameDay=d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth()&&d.getDate()===now.getDate();
  if(sameDay)return t('time_today');
  const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
  const wasYesterday=d.getFullYear()===yesterday.getFullYear()&&d.getMonth()===yesterday.getMonth()&&d.getDate()===yesterday.getDate();
  if(wasYesterday)return t('time_yesterday');
  const sameYear=d.getFullYear()===now.getFullYear();
  return d.toLocaleString(locale,sameYear?{day:'numeric',month:'long'}:{day:'numeric',month:'long',year:'numeric'});
}

function msgIcon(){return'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;display:inline-block"><path d="M4 4h16v14H7l-3 3V4z"/></svg>';}
function micIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><path d="M12 19v4"/><path d="M8 23h8"/></svg>`;}
function stopIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;}
function cameraIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>`;}
function phoneIconSvg(size){size=size||19;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z"/></svg>`;}
function phoneOffIconSvg(size){size=size||19;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 003.41 2.6l1.27-1.27a2 2 0 012.11-.45c.86.3 1.76.52 2.69.65A2 2 0 0122 17.72v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.79 19.79 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91"/><path d="M23 1L1 23"/></svg>`;}
function micOffIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1l22 22"/><path d="M9 9v3a3 3 0 005.12 2.12M15 9.34V4a3 3 0 00-5.94-.6"/><path d="M17 16.95A7 7 0 015 12v-2"/><path d="M19 10v2a7 7 0 01-.11 1.23"/><path d="M12 19v4"/><path d="M8 23h8"/></svg>`;}
function cameraOffIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1l22 22"/><path d="M21 21H3a2 2 0 01-2-2V8a2 2 0 012-2h3m3-3h6l2 3h4a2 2 0 012 2v9.34"/><path d="M14.12 14.12A4 4 0 018 13"/></svg>`;}
function screenShareIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>`;}
function speakerIconSvg(size){size=size||20;return`<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07"/></svg>`;}
async function loadMessages(){
  if(!currentConvId)return;
  const{data}=await sb.from('messages').select('*').eq('conv_id',currentConvId).order('created_at',{ascending:true});
  const list=document.getElementById('msg-msgs-list');
  if(!list)return;
  if(!data||!data.length){
    list.innerHTML=`<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#555;font-size:13px">${t('msg_list_empty')}</div>`;
    return;
  }
  const wasAtBottom=list.scrollHeight-list.scrollTop-list.clientHeight<60;
  const otherAvatar=profileCache[currentOtherUser?.id]?.avatar||currentOtherUser?.avatar||'';
  const otherInitial=((profileCache[currentOtherUser?.id]?.name||currentOtherUser?.name||'?')[0]||'?').toUpperCase();
  lastMsgsData=data;
  const reactStyleUids=new Set();
  list.innerHTML=data.map((m,idx)=>{
    const isSent=m.sender_id===currentUser.id;
    const time=new Date(m.created_at).toLocaleString('pl-PL',{hour:'2-digit',minute:'2-digit'});
    const prevDate=idx>0?new Date(data[idx-1].created_at):null;
    const curDate=new Date(m.created_at);
    const isNewDay=!prevDate||prevDate.getFullYear()!==curDate.getFullYear()||prevDate.getMonth()!==curDate.getMonth()||prevDate.getDate()!==curDate.getDate();
    const dayLabel=isNewDay?`<div style="text-align:center;color:var(--text-tertiary);font-size:11px;font-weight:600;margin:14px 0 8px">${msgDayLabel(curDate)}</div>`:'';
    const imgHtml=m.image_url?`<img class="msg-bubble-img" src="${esc(m.image_url)}" onclick="openImgLightbox('${jsesc(m.image_url)}')">`:'';
    const audioHtml=m.audio_url?`
      <div class="voice-msg" id="voice-${jsesc(m.id)}">
        <audio preload="metadata" src="${esc(m.audio_url)}" style="display:none" ontimeupdate="updateVoiceProgress('${jsesc(m.id)}')" onended="resetVoicePlay('${jsesc(m.id)}')" onloadedmetadata="updateVoiceDuration('${jsesc(m.id)}')"></audio>
        <button class="voice-play-btn" onclick="toggleVoicePlay('${jsesc(m.id)}')" aria-label="${t('voice_play')}">
          <svg class="voice-play-icon" viewBox="0 0 24 24" width="14" height="14"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
          <svg class="voice-pause-icon" viewBox="0 0 24 24" width="14" height="14" style="display:none"><path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/></svg>
        </button>
        <div class="voice-progress-wrap" onclick="seekVoice(event,'${jsesc(m.id)}')"><div class="voice-progress-fill"></div></div>
        <span class="voice-time">0:00</span>
      </div>`:'';
    const txtHtml=m.text?`<div class="msg-bubble ${isSent?'sent':'received'}">${esc(m.text)}</div>`:'';
    const rGroups={};
    Object.entries(m.reactions||{}).forEach(([uid,em])=>{(rGroups[em]=rGroups[em]||[]).push(uid);});
    const reactsHtml=Object.keys(rGroups).length?`<div class="msg-reactions">${Object.entries(rGroups).map(([em,uids])=>{
      reactStyleUids.add(uids[0]);
      return`<span class="msg-reaction-pill${uids.includes(currentUser.id)?' mine':''}" data-style-uid="${esc(uids[0])}" onclick="event.stopPropagation();toggleOwnReaction('${jsesc(m.id)}','${jsesc(em)}')">${em}${uids.length>1?` ${uids.length}`:''}</span>`;
    }).join('')}</div>`:'';
    // Avatar nadawcy pokazujemy tylko przy ostatniej wiadomości w serii od tej osoby (jak w Messengerze)
    const nextIsSameSender=data[idx+1]&&data[idx+1].sender_id===m.sender_id;
    const avHtml=!isSent?(nextIsSameSender?'<div class="msg-bubble-av-spacer"></div>':
      (otherAvatar?`<img class="msg-bubble-av" src="${esc(otherAvatar)}">`:`<div class="msg-bubble-av-ph">${esc(otherInitial)}</div>`)):'';
    return`${dayLabel}<div class="msg-bubble-wrap ${isSent?'sent':'received'}">
      ${avHtml}
      <div class="msg-bubble-col" style="position:relative" oncontextmenu="openReactionPicker(event,'${jsesc(m.id)}')">
        ${imgHtml}${audioHtml}${txtHtml}
        ${reactsHtml}
        <div class="msg-bubble-time">${time}</div>
        ${isSent?`<button onclick="deleteChatMsg('${jsesc(m.id)}')" aria-label="${t('msg_delete_one')}" style="position:absolute;top:50%;left:-38px;transform:translateY(-50%);width:28px;height:28px;border-radius:50%;background:var(--bg-sunken);border:1px solid var(--border);color:var(--text-primary);cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center">🗑</button>`:''}
      </div>
    </div>`;
  }).join('');
  if(wasAtBottom||data[data.length-1]?.sender_id===currentUser.id){
    setTimeout(()=>{list.scrollTop=list.scrollHeight;},50);
  }
  if(reactStyleUids.size){
    emojiStyleCache[currentUser.id]=myEmojiStyle;
    await loadEmojiStylesFor([...reactStyleUids]);
    list.querySelectorAll('.msg-reaction-pill').forEach(el=>{
      const st=emojiStyleCache[el.dataset.styleUid];
      if(st==='flat')applyEmojiStyleToEl(el);
      else if(st==='app')applyAppEmojiStyleToEl(el);
    });
  }
}

function closeReactionPicker(){
  document.getElementById('msg-reaction-picker-el')?.remove();
  document.removeEventListener('click',closeReactionPicker);
  document.removeEventListener('keydown',reactionPickerEsc);
}
function reactionPickerEsc(e){if(e.key==='Escape')closeReactionPicker();}
function placeReactionPicker(el,x,y){
  const vw=window.innerWidth,vh=window.innerHeight;
  const w=el.offsetWidth||260,h=el.offsetHeight||44;
  el.style.left=Math.max(8,Math.min(x,vw-w-8))+'px';
  el.style.top=Math.max(8,Math.min(y,vh-h-8))+'px';
}
function reactionPickerQuickHtml(msgId){
  return QUICK_REACTIONS.map(em=>`<button onclick="event.stopPropagation();closeReactionPicker();toggleOwnReaction('${jsesc(msgId)}','${em}')">${em}</button>`).join('')
    +`<button class="msg-reaction-expand" onclick="event.stopPropagation();expandReactionPicker('${jsesc(msgId)}')" title="${t('msg_reaction_more')||''}"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`;
}
function expandReactionPicker(msgId){
  const el=document.getElementById('msg-reaction-picker-el');
  if(!el)return;
  const x=parseFloat(el.style.left),y=parseFloat(el.style.top);
  el.classList.add('expanded');
  el.innerHTML=EMOJI_LIST.map(e=>`<span onclick="event.stopPropagation();closeReactionPicker();toggleOwnReaction('${jsesc(msgId)}','${jsesc(e)}')">${e}</span>`).join('');
  if(myEmojiStyle==='flat')applyEmojiStyleToEl(el);
  else if(myEmojiStyle==='app')applyAppEmojiStyleToEl(el);
  placeReactionPicker(el,x,y);
}
function openReactionPicker(e,msgId){
  e.preventDefault();
  closeReactionPicker();
  const el=document.createElement('div');
  el.id='msg-reaction-picker-el';
  el.className='msg-reaction-picker';
  el.innerHTML=reactionPickerQuickHtml(msgId);
  if(myEmojiStyle==='flat')applyEmojiStyleToEl(el);
  else if(myEmojiStyle==='app')applyAppEmojiStyleToEl(el);
  document.body.appendChild(el);
  placeReactionPicker(el,e.clientX,e.clientY);
  setTimeout(()=>{
    document.addEventListener('click',closeReactionPicker);
    document.addEventListener('keydown',reactionPickerEsc);
  },0);
}
async function toggleOwnReaction(msgId,emoji){
  const m=lastMsgsData.find(x=>String(x.id)===String(msgId));
  const cur={...(m?.reactions||{})};
  if(cur[currentUser.id]===emoji)delete cur[currentUser.id];
  else cur[currentUser.id]=emoji;
  await sb.from('messages').update({reactions:cur}).eq('id',msgId);
  loadMessages();
}

function fmtVoiceTime(s){
  if(!isFinite(s)||s<0)return'0:00';
  const m=Math.floor(s/60),sec=Math.floor(s%60);
  return`${m}:${String(sec).padStart(2,'0')}`;
}
function toggleVoicePlay(id){
  const wrap=document.getElementById('voice-'+id);
  if(!wrap)return;
  const audio=wrap.querySelector('audio');
  if(audio.paused){
    document.querySelectorAll('.voice-msg audio').forEach(a=>{if(a!==audio&&!a.paused)a.pause();});
    audio.play();
    wrap.querySelector('.voice-play-icon').style.display='none';
    wrap.querySelector('.voice-pause-icon').style.display='block';
  } else {
    audio.pause();
    wrap.querySelector('.voice-play-icon').style.display='block';
    wrap.querySelector('.voice-pause-icon').style.display='none';
  }
}
function updateVoiceProgress(id){
  const wrap=document.getElementById('voice-'+id);
  if(!wrap)return;
  const audio=wrap.querySelector('audio');
  if(audio.duration)wrap.querySelector('.voice-progress-fill').style.width=(audio.currentTime/audio.duration*100)+'%';
  wrap.querySelector('.voice-time').textContent=fmtVoiceTime(audio.duration-audio.currentTime);
}
function updateVoiceDuration(id){
  const wrap=document.getElementById('voice-'+id);
  if(!wrap)return;
  const audio=wrap.querySelector('audio');
  wrap.querySelector('.voice-time').textContent=fmtVoiceTime(audio.duration);
}
function resetVoicePlay(id){
  const wrap=document.getElementById('voice-'+id);
  if(!wrap)return;
  const audio=wrap.querySelector('audio');
  wrap.querySelector('.voice-play-icon').style.display='block';
  wrap.querySelector('.voice-pause-icon').style.display='none';
  wrap.querySelector('.voice-progress-fill').style.width='0%';
  audio.currentTime=0;
  updateVoiceDuration(id);
}
function seekVoice(e,id){
  const wrap=document.getElementById('voice-'+id);
  if(!wrap)return;
  const audio=wrap.querySelector('audio');
  const rect=e.currentTarget.getBoundingClientRect();
  const ratio=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
  if(audio.duration)audio.currentTime=ratio*audio.duration;
}

async function deleteChatMsg(msgId){
  if(!currentUser)return;
  if(!await showConfirm(t('confirm_delete_msg'),t('confirm_delete_msg_sub'),t('confirm_delete_default')))return;
  await sb.from('messages').delete().eq('id',msgId).eq('sender_id',currentUser.id);
  loadMessages();
}

async function sendChatMsg(){
  if(!currentUser||!currentConvId||!currentOtherUser)return;
  if(isMutedNow()){toast(muteToastMsg());return;}
  if(blockedUsers[currentOtherUser.id]){toast(t('msg_unblock_to_send'));return;}
  const inp=document.getElementById('msg-inp');
  const txt=inp?.value.trim();
  if(!txt)return;
  inp.value='';
  const meta=currentUser.user_metadata;
  const{error}=await sb.from('messages').insert([{
    conv_id:currentConvId,
    sender_id:currentUser.id,
    sender_name:getMyDisplayName(),
    sender_avatar:meta?.avatar_url||'',
    receiver_id:currentOtherUser.id,
    receiver_name:currentOtherUser.name||'',
    receiver_avatar:currentOtherUser.avatar||'',
    text:txt,
    read:false
  }]);
  if(error){
    inp.value=txt;
    toast(error.message.includes('RATE_LIMIT')?'Zwolnij trochę — wysyłasz za szybko 🐢':'Błąd: '+error.message);
    return;
  }
  await loadMessages();
  loadConvList();
}

function compressChatImage(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=e=>{
      const img=new Image();
      img.onload=()=>{
        const maxW=1280;
        const scale=Math.min(1,maxW/img.width);
        const canvas=document.createElement('canvas');
        canvas.width=img.width*scale;
        canvas.height=img.height*scale;
        canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
        resolve(canvas.toDataURL('image/jpeg',0.7));
      };
      img.onerror=reject;
      img.src=e.target.result;
    };
    reader.onerror=reject;
    reader.readAsDataURL(file);
  });
}

async function sendChatImage(file){
  if(!file)return;
  if(!currentUser||!currentConvId||!currentOtherUser)return;
  if(isMutedNow()){toast(muteToastMsg());return;}
  if(blockedUsers[currentOtherUser.id]){toast(t('msg_unblock_to_send'));return;}
  if(file.size>20*1024*1024){toast('Zdjęcie za duże (max 20MB)');return;}
  const dataUrl=await readFileAsDataUrl(file);
  const meta=currentUser.user_metadata;
  const{error}=await sb.from('messages').insert([{
    conv_id:currentConvId,
    sender_id:currentUser.id,
    sender_name:getMyDisplayName(),
    sender_avatar:meta?.avatar_url||'',
    receiver_id:currentOtherUser.id,
    receiver_name:currentOtherUser.name||'',
    receiver_avatar:currentOtherUser.avatar||'',
    text:'',
    image_url:dataUrl,
    read:false
  }]);
  if(error){
    toast(error.message.includes('RATE_LIMIT')?'Zwolnij trochę — wysyłasz za szybko 🐢':'Błąd: '+error.message);
    return;
  }
  await loadMessages();
  loadConvList();
}

let voiceRecorder=null,voiceChunks=[],voiceStream=null,voiceTimerInt=null,voiceStartTs=0;
const VOICE_MAX_SECONDS=120;

async function toggleVoiceRecording(){
  if(!currentUser||!currentConvId||!currentOtherUser)return;
  if(voiceRecorder&&voiceRecorder.state==='recording'){stopVoiceRecording();return;}
  if(isMutedNow()){toast(muteToastMsg());return;}
  if(blockedUsers[currentOtherUser.id]){toast(t('msg_unblock_to_send'));return;}
  try{
    voiceStream=await navigator.mediaDevices.getUserMedia({audio:true});
  }catch(e){toast('Brak dostępu do mikrofonu');return;}
  const mime=MediaRecorder.isTypeSupported('audio/webm')?'audio/webm':(MediaRecorder.isTypeSupported('audio/mp4')?'audio/mp4':'');
  voiceRecorder=mime?new MediaRecorder(voiceStream,{mimeType:mime}):new MediaRecorder(voiceStream);
  voiceChunks=[];
  voiceRecorder.ondataavailable=e=>{if(e.data.size>0)voiceChunks.push(e.data);};
  voiceRecorder.onstop=onVoiceRecordingStop;
  voiceRecorder.start();
  voiceStartTs=Date.now();
  const btn=document.getElementById('chat-mic-btn');
  if(btn){btn.innerHTML=stopIconSvg();btn.style.color='#cc0000';}
  const timerEl=document.getElementById('chat-rec-timer');
  if(timerEl)timerEl.style.display='inline';
  voiceTimerInt=setInterval(()=>{
    const secs=Math.floor((Date.now()-voiceStartTs)/1000);
    if(timerEl)timerEl.textContent=`${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`;
    if(secs>=VOICE_MAX_SECONDS)stopVoiceRecording();
  },250);
}

function stopVoiceRecording(){
  if(voiceRecorder&&voiceRecorder.state==='recording')voiceRecorder.stop();
  if(voiceStream){voiceStream.getTracks().forEach(tr=>tr.stop());voiceStream=null;}
  clearInterval(voiceTimerInt);
  const btn=document.getElementById('chat-mic-btn');
  if(btn){btn.innerHTML=micIconSvg();btn.style.color='var(--text-secondary)';}
  const timerEl=document.getElementById('chat-rec-timer');
  if(timerEl){timerEl.style.display='none';timerEl.textContent='0:00';}
}

async function onVoiceRecordingStop(){
  if(!voiceChunks.length)return;
  const blob=new Blob(voiceChunks,{type:voiceRecorder.mimeType||'audio/webm'});
  voiceChunks=[];
  if(blob.size<500){toast('Nagranie za krótkie');return;}
  if(blob.size>20*1024*1024){toast('Nagranie za duże (max 20MB)');return;}
  const dataUrl=await new Promise((res,rej)=>{
    const reader=new FileReader();
    reader.onload=()=>res(reader.result);
    reader.onerror=rej;
    reader.readAsDataURL(blob);
  });
  const meta=currentUser.user_metadata;
  const{error}=await sb.from('messages').insert([{
    conv_id:currentConvId,
    sender_id:currentUser.id,
    sender_name:getMyDisplayName(),
    sender_avatar:meta?.avatar_url||'',
    receiver_id:currentOtherUser.id,
    receiver_name:currentOtherUser.name||'',
    receiver_avatar:currentOtherUser.avatar||'',
    text:'',
    audio_url:dataUrl,
    read:false
  }]);
  if(error){
    toast(error.message.includes('RATE_LIMIT')?'Zwolnij trochę — wysyłasz za szybko 🐢':'Błąd: '+error.message);
    return;
  }
  await loadMessages();
  loadConvList();
}

function showNewMsgForm(){
  toast(t('msg_new_hint').replace('{ic}',msgIcon()),true);
}

async function openMsg(name,email,userId){
  if(!currentUser){toast('Zaloguj się żeby wysyłać wiadomości!');return;}
  if(!userId){toast('Nie można znaleźć tego użytkownika');return;}
  if(userId!==currentUser.id){
    const{data:targetProf}=await sb.from('profiles').select('allow_messages').eq('id',userId).single();
    if(targetProf?.allow_messages===false){toast(t('toast_msg_disabled'));return;}
  }
  const convId=getConvId(currentUser.id,userId);
  const theirVideo=videos.find(v=>v.user_id===userId);
  const avatar=theirVideo?.user_avatar||'';
  const realName=theirVideo?.user_name||theirVideo?.user_email?.split('@')[0]||name||'Użytkownik';
  showMessages();
  openConv(convId,userId,realName,avatar,email);
}

async function sendMsg(){
  sendChatMsg();
}


// ── POŁĄCZENIA GŁOSOWE (WebRTC + Supabase Realtime jako sygnalizacja) ──────
const CALL_ICE_SERVERS=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}];
let callPC=null;
let callLocalStream=null;
let callSignalChannel=null;   // mój własny "numer" - nasłuch przychodzących połączeń
let callPeerChannel=null;     // kanał do wysyłania do drugiej strony podczas aktywnego połączenia
let callState='idle';         // idle | calling | ringing | active
let callLastOfferSDP=null;    // trzymane, żeby móc wysłać ofertę ponownie na prośbę (np. gdy druga strona odpala appkę z powiadomienia push)
let callOtherUser=null;       // {id,name,avatar}
let callIncomingOffer=null;
let callPendingCandidates=[];
let callStartTs=0;
let callTimerInt=null;
let callMuted=false;
let callAudioCtx=null,callGainNode=null,callBoostOn=false;
const CALL_BOOST_GAIN=2.5;
let callQualityInt=null;
let callStatsPrev={lost:0,received:0};
let callRemoteStream=null;
let ringtoneInt=null,ringCtx=null;
let callVideoOn=false;
let callHasCamera=true;
let callScreenSharing=false;
let callScreenStream=null;
let callVideoFrameCheck=null;
let callRemoteVideoOn=false;
function sendVideoState(){if(callPeerChannel&&callOtherUser)callPeerChannel.send({type:'broadcast',event:'signal',payload:{type:'video-state',on:!!(callVideoOn||callScreenSharing)}});}

function subscribeCallChannel(){
  if(!currentUser||callSignalChannel)return;
  callSignalChannel=sb.channel('call-'+currentUser.id,{config:{broadcast:{self:false}}});
  callSignalChannel.on('broadcast',{event:'signal'},({payload})=>handleCallSignal(payload));
  callSignalChannel.subscribe();
  setupPushNotifications();
}
function unsubscribeCallChannel(){
  if(callSignalChannel){sb.removeChannel(callSignalChannel);callSignalChannel=null;}
  endCallCleanup();
}

function createCallPC(){
  const pc=new RTCPeerConnection({iceServers:CALL_ICE_SERVERS});
  pc.onicecandidate=e=>{
    if(e.candidate&&callPeerChannel){
      callPeerChannel.send({type:'broadcast',event:'signal',payload:{type:'ice',candidate:e.candidate}});
    }
  };
  pc.ontrack=e=>{
    callRemoteStream=e.streams[0];
    const el=document.getElementById('call-remote-audio');
    if(el)el.srcObject=e.streams[0];
    const vEl=document.getElementById('call-remote-video');
    if(vEl&&e.track.kind==='video'){
      vEl.srcObject=e.streams[0];
      const av=document.getElementById('call-avatar-wrap');
      vEl.style.display='none';
      if(av)av.style.display='flex';
      clearInterval(callVideoFrameCheck);
      callVideoFrameCheck=setInterval(()=>{
        if((callVideoOn||callScreenSharing)&&(Date.now()%3000<400))sendVideoState();
        const hasFrame=callRemoteVideoOn&&vEl.videoWidth>0&&vEl.videoHeight>0&&!e.track.muted&&e.track.readyState==='live';
        vEl.style.display=hasFrame?'block':'none';
        if(av)av.style.display=hasFrame?'none':'flex';
      },400);
    }
  };
  pc.onconnectionstatechange=()=>{
    if(pc.connectionState==='connected'&&callState==='calling'){
      callState='active';callStartTs=Date.now();updateCallUI();{const el=document.getElementById('call-status');if(el)el.textContent='0:00';}startCallTimer();startCallQualityMonitor();
    }
    if(['failed','disconnected','closed'].includes(pc.connectionState)&&callState!=='idle'){
      endCallCleanup();
    }
  };
  return pc;
}

async function startCall(otherId,otherName,otherAvatar){
  if(!currentUser)return;
  if(callState!=='idle'){toast(t('call_busy_self_toast'));return;}
  const{data:targetProf}=await sb.from('profiles').select('allow_calls').eq('id',otherId).single();
  if(targetProf?.allow_calls===false){toast(t('call_disabled_toast'));return;}
  try{
    callLocalStream=await navigator.mediaDevices.getUserMedia({audio:true,video:true});
    callHasCamera=true;
  }catch(e){
    try{callLocalStream=await navigator.mediaDevices.getUserMedia({audio:true});callHasCamera=false;}
    catch(e2){toast(t('call_mic_denied_toast'));return;}
  }
  callLocalStream.getVideoTracks().forEach(tr=>tr.enabled=false);
  callVideoOn=false;
  callOtherUser={id:otherId,name:otherName,avatar:otherAvatar};
  callState='calling';
  showCallUI();
  callPC=createCallPC();
  callLocalStream.getTracks().forEach(tr=>callPC.addTrack(tr,callLocalStream));
  callPeerChannel=sb.channel('call-'+otherId,{config:{broadcast:{self:false}}});
  await callPeerChannel.subscribe();
  const offer=await callPC.createOffer();
  await callPC.setLocalDescription(offer);
  callLastOfferSDP=offer;
  callPeerChannel.send({type:'broadcast',event:'signal',payload:{type:'offer',sdp:offer,from:currentUser.id,fromName:getMyDisplayName(),fromAvatar:currentUser.user_metadata?.avatar_url||''}});
  triggerCallPush(otherId,getMyDisplayName());
}

async function handleCallSignal(payload){
  if(payload.type==='offer'){
    if(callState!=='idle'){
      sendQuickSignal(payload.from,{type:'busy'});
      return;
    }
    callOtherUser={id:payload.from,name:payload.fromName,avatar:payload.fromAvatar};
    callIncomingOffer=payload.sdp;
    callState='ringing';
    showCallUI();
    playRingtone();
    notifyIncomingCall(payload.fromName);
    startTitleFlash(`📞 ${payload.fromName} ${t('call_status_incoming')}`);
  } else if(payload.type==='answer'){
    if(callPC){
      await callPC.setRemoteDescription(new RTCSessionDescription(payload.sdp));
      await flushPendingCandidates();
    }
  } else if(payload.type==='ice'){
    if(callPC&&callPC.remoteDescription&&callPC.remoteDescription.type){
      try{await callPC.addIceCandidate(payload.candidate);}catch(e){}
    }else{
      callPendingCandidates.push(payload.candidate);
    }
  } else if(payload.type==='reject'){
    toast(t('call_rejected_toast'));
    endCallCleanup();
  } else if(payload.type==='busy'){
    toast(t('call_busy_toast'));
    endCallCleanup();
  } else if(payload.type==='end'){
    toast(t('call_ended_toast'));
    endCallCleanup();
  } else if(payload.type==='video-state'){
    callRemoteVideoOn=!!payload.on;
  } else if(payload.type==='request-offer'){
    if(callState==='calling'&&callLastOfferSDP&&callPeerChannel){
      callPeerChannel.send({type:'broadcast',event:'signal',payload:{type:'offer',sdp:callLastOfferSDP,from:currentUser.id,fromName:getMyDisplayName(),fromAvatar:currentUser.user_metadata?.avatar_url||''}});
    }
  }
}

function sendQuickSignal(toUserId,payload){
  const tmp=sb.channel('call-'+toUserId,{config:{broadcast:{self:false}}});
  tmp.subscribe(status=>{
    if(status==='SUBSCRIBED'){
      tmp.send({type:'broadcast',event:'signal',payload:{...payload,from:currentUser.id}});
      setTimeout(()=>sb.removeChannel(tmp),1200);
    }
  });
}

async function flushPendingCandidates(){
  for(const c of callPendingCandidates){
    try{await callPC.addIceCandidate(c);}catch(e){}
  }
  callPendingCandidates=[];
}

async function acceptCall(){
  if(callState!=='ringing'||!callOtherUser)return;
  stopRingtone();
  stopTitleFlash();
  try{
    callLocalStream=await navigator.mediaDevices.getUserMedia({audio:true,video:true});
    callHasCamera=true;
  }catch(e){
    try{callLocalStream=await navigator.mediaDevices.getUserMedia({audio:true});callHasCamera=false;}
    catch(e2){toast(t('call_mic_denied_toast'));rejectCall();return;}
  }
  callLocalStream.getVideoTracks().forEach(tr=>tr.enabled=false);
  callVideoOn=false;
  callPC=createCallPC();
  callLocalStream.getTracks().forEach(tr=>callPC.addTrack(tr,callLocalStream));
  await callPC.setRemoteDescription(new RTCSessionDescription(callIncomingOffer));
  await flushPendingCandidates();
  const answer=await callPC.createAnswer();
  await callPC.setLocalDescription(answer);
  callPeerChannel=sb.channel('call-'+callOtherUser.id,{config:{broadcast:{self:false}}});
  await callPeerChannel.subscribe();
  callPeerChannel.send({type:'broadcast',event:'signal',payload:{type:'answer',sdp:answer}});
  callState='active';
  callStartTs=Date.now();
  updateCallUI();
  {const el=document.getElementById('call-status');if(el)el.textContent='0:00';}
  startCallTimer();
  startCallQualityMonitor();
}

function rejectCall(){
  if(callOtherUser)sendQuickSignal(callOtherUser.id,{type:'reject'});
  endCallCleanup();
}

function hangupCall(){
  if(callPeerChannel&&callOtherUser){
    callPeerChannel.send({type:'broadcast',event:'signal',payload:{type:'end'}});
  }
  endCallCleanup();
}

function ensureCallBoostGraph(){
  if(callAudioCtx||!callRemoteStream)return;
  try{
    callAudioCtx=new(window.AudioContext||window.webkitAudioContext)();
    const src=callAudioCtx.createMediaStreamSource(callRemoteStream);
    callGainNode=callAudioCtx.createGain();
    callGainNode.gain.value=CALL_BOOST_GAIN;
    src.connect(callGainNode);
    callGainNode.connect(callAudioCtx.destination);
    if(callAudioCtx.state==='suspended')callAudioCtx.resume().catch(()=>{});
  }catch(e){
    callAudioCtx=null;callGainNode=null;
  }
}

function toggleCallBoost(){
  callBoostOn=!callBoostOn;
  const el=document.getElementById('call-remote-audio');
  if(callBoostOn){
    ensureCallBoostGraph();
    if(callGainNode)callGainNode.gain.value=CALL_BOOST_GAIN;
    if(el)el.muted=true;
  }else{
    if(callGainNode)callGainNode.gain.value=0;
    if(el)el.muted=false;
  }
  updateCallUI();
}

function startCallQualityMonitor(){
  stopCallQualityMonitor();
  callStatsPrev={lost:0,received:0};
  const el=document.getElementById('call-quality');
  if(el)el.style.display='block';
  pollCallQuality();
  callQualityInt=setInterval(pollCallQuality,3000);
}

function stopCallQualityMonitor(){
  clearInterval(callQualityInt);
  callQualityInt=null;
  const el=document.getElementById('call-quality');
  if(el){el.style.display='none';el.textContent='';}
}

async function pollCallQuality(){
  if(!callPC)return;
  try{
    const stats=await callPC.getStats();
    let rtt=null,lost=0,received=0;
    stats.forEach(r=>{
      if(r.type==='inbound-rtp'&&r.kind==='audio'){
        lost=r.packetsLost||0;
        received=r.packetsReceived||0;
      }
      if(r.type==='candidate-pair'&&r.state==='succeeded'&&r.nominated&&typeof r.currentRoundTripTime==='number'){
        rtt=r.currentRoundTripTime*1000;
      }
    });
    const dLost=Math.max(0,lost-callStatsPrev.lost);
    const dReceived=Math.max(0,received-callStatsPrev.received);
    const total=dLost+dReceived;
    const lossPct=total>0?(dLost/total*100):0;
    callStatsPrev={lost,received};
    renderCallQuality(rtt,lossPct);
  }catch(e){}
}

function renderCallQuality(rtt,lossPct){
  const el=document.getElementById('call-quality');
  if(!el)return;
  let label,color;
  if(rtt===null){label=t('call_quality_checking');color='#888';}
  else if(rtt<150&&lossPct<2){label='🟢 '+t('call_quality_good');color='#2ecc71';}
  else if(rtt<350&&lossPct<8){label='🟡 '+t('call_quality_medium');color='#f5a623';}
  else{label='🔴 '+t('call_quality_bad');color='#e74c3c';}
  el.textContent=label;
  el.style.color=color;
}

function toggleCallMute(){
  if(!callLocalStream)return;
  callMuted=!callMuted;
  callLocalStream.getAudioTracks().forEach(tr=>tr.enabled=!callMuted);
  updateCallUI();
}

function toggleCallVideo(){
  if(!callLocalStream||!callHasCamera)return;
  callVideoOn=!callVideoOn;
  callLocalStream.getVideoTracks().forEach(tr=>tr.enabled=callVideoOn);
  const localEl=document.getElementById('call-local-video');
  if(localEl){
    localEl.srcObject=callVideoOn?callLocalStream:null;
    localEl.style.display=callVideoOn?'block':'none';
  }
  sendVideoState();
  updateCallUI();
}

async function toggleScreenShare(){
  if(!callPC||!callLocalStream)return;
  const sender=callPC.getSenders().find(s=>s.track&&s.track.kind==='video');
  if(!sender)return;
  if(callScreenSharing){
    stopScreenShare();
    return;
  }
  let stream;
  try{stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});}
  catch(e){return;}
  const screenTrack=stream.getVideoTracks()[0];
  callScreenStream=stream;
  await sender.replaceTrack(screenTrack);
  screenTrack.onended=()=>stopScreenShare();
  callScreenSharing=true;
  sendVideoState();
  const localEl=document.getElementById('call-local-video');
  if(localEl){localEl.srcObject=stream;localEl.style.display='block';}
  updateCallUI();
}

async function stopScreenShare(){
  if(!callScreenSharing)return;
  if(callScreenStream){callScreenStream.getTracks().forEach(tr=>tr.stop());callScreenStream=null;}
  callScreenSharing=false;
  sendVideoState();
  const sender=callPC?callPC.getSenders().find(s=>s.track===null||s.track&&s.track.kind==='video'):null;
  const camTrack=callLocalStream?callLocalStream.getVideoTracks()[0]:null;
  if(sender&&camTrack)await sender.replaceTrack(camTrack);
  const localEl=document.getElementById('call-local-video');
  if(localEl){
    localEl.srcObject=callVideoOn&&callLocalStream?callLocalStream:null;
    localEl.style.display=callVideoOn?'block':'none';
  }
  updateCallUI();
}

function endCallCleanup(){
  stopRingtone();
  stopTitleFlash();
  clearInterval(callVideoFrameCheck);callVideoFrameCheck=null;callRemoteVideoOn=false;
  if(callScreenStream){callScreenStream.getTracks().forEach(tr=>tr.stop());callScreenStream=null;}
  callScreenSharing=false;
  clearInterval(callTimerInt);callTimerInt=null;
  if(callPC){callPC.close();callPC=null;}
  if(callLocalStream){callLocalStream.getTracks().forEach(tr=>tr.stop());callLocalStream=null;}
  if(callPeerChannel){sb.removeChannel(callPeerChannel);callPeerChannel=null;}
  if(callAudioCtx){callAudioCtx.close();callAudioCtx=null;callGainNode=null;}
  callBoostOn=false;
  callVideoOn=false;
  callHasCamera=true;
  callRemoteStream=null;
  {const el=document.getElementById('call-remote-audio');if(el)el.muted=false;}
  {const el=document.getElementById('call-remote-video');if(el){el.style.display='none';el.srcObject=null;}}
  {const el=document.getElementById('call-local-video');if(el){el.style.display='none';el.srcObject=null;}}
  {const el=document.getElementById('call-avatar-wrap');if(el)el.style.display='flex';}
  stopCallQualityMonitor();
  callPendingCandidates=[];
  callIncomingOffer=null;
  callLastOfferSDP=null;
  callState='idle';
  callOtherUser=null;
  callMuted=false;
  hideCallUI();
}

function startCallTimer(){
  clearInterval(callTimerInt);
  callTimerInt=setInterval(()=>{
    const el=document.getElementById('call-status');
    if(!el)return;
    const s=Math.floor((Date.now()-callStartTs)/1000);
    el.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
  },1000);
}

function playRingtone(){
  stopRingtone();
  try{
    ringCtx=new(window.AudioContext||window.webkitAudioContext)();
    const beep=()=>{
      if(!ringCtx)return;
      const o=ringCtx.createOscillator(),g=ringCtx.createGain();
      o.frequency.value=880;o.connect(g);g.connect(ringCtx.destination);
      g.gain.setValueAtTime(.15,ringCtx.currentTime);
      o.start();o.stop(ringCtx.currentTime+.3);
    };
    beep();
    ringtoneInt=setInterval(beep,1500);
  }catch(e){}
}
let callNotifObj=null;
function closeCallNotifications(){
  try{if(callNotifObj){callNotifObj.close();callNotifObj=null;}}catch(e){}
  try{
    if(navigator.serviceWorker&&navigator.serviceWorker.getRegistration){
      navigator.serviceWorker.getRegistration().then(reg=>{
        if(!reg)return;
        reg.getNotifications({tag:'wavetube-call'}).then(list=>list.forEach(n=>n.close()));
      }).catch(()=>{});
    }
  }catch(e){}
}
function stopRingtone(){
  clearInterval(ringtoneInt);ringtoneInt=null;
  if(ringCtx){try{ringCtx.close();}catch(e){}ringCtx=null;}
  closeCallNotifications();
}

function callAvatarHtml(){
  const u=callOtherUser;
  if(!u)return'';
  return u.avatar?`<img src="${esc(u.avatar)}" style="width:100%;height:100%;object-fit:cover">`:esc((u.name||'?')[0].toUpperCase());
}

function callBtnHtml(bg,onclick,icon,label,big){
  const s=big?60:48;
  return`<button class="call-ctrl-btn" onclick="${onclick}" title="${label}" style="width:${s}px;height:${s}px;border-radius:50%;background:${bg};border:none;color:#fff;font-size:${big?24:20}px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .15s,background .15s,filter .15s">${icon}</button>`;
}

function updateCallUI(){
  const wrap=document.getElementById('call-avatar-wrap');
  const nameEl=document.getElementById('call-name');
  const statusEl=document.getElementById('call-status');
  const ctrlEl=document.getElementById('call-controls');
  if(!wrap||!callOtherUser)return;
  wrap.innerHTML=callAvatarHtml();
  nameEl.textContent=callOtherUser.name||'';
  if(callState==='calling'){
    statusEl.textContent=t('call_status_calling');
    ctrlEl.innerHTML=callBtnHtml('#cc0000','hangupCall()',phoneOffIconSvg(22),t('call_hangup'));
  }else if(callState==='ringing'){
    statusEl.textContent=t('call_status_incoming');
    ctrlEl.innerHTML=callBtnHtml('#cc0000','rejectCall()',phoneOffIconSvg(22),t('call_reject'))+callBtnHtml('#2ecc71','acceptCall()',phoneIconSvg(22),t('call_accept'));
  }else if(callState==='active'){
    ctrlEl.innerHTML=
      callBtnHtml(callMuted?'#ea4335':'rgba(255,255,255,.16)','toggleCallMute()',callMuted?micOffIconSvg(20):micIconSvg(20),t('call_mute'))+
      (callHasCamera?callBtnHtml(callVideoOn?'rgba(255,255,255,.16)':'#3c4043','toggleCallVideo()',callVideoOn?cameraIconSvg(20):cameraOffIconSvg(20),t('call_camera_tooltip')):'')+
      (callHasCamera?callBtnHtml(callScreenSharing?'#1a73e8':'rgba(255,255,255,.16)','toggleScreenShare()',screenShareIconSvg(20),callScreenSharing?t('call_screenshare_stop'):t('call_screenshare')):'')+
      callBtnHtml(callBoostOn?'#f5a623':'rgba(255,255,255,.16)','toggleCallBoost()',speakerIconSvg(20),t('call_boost'))+
      callBtnHtml('#ea4335','hangupCall()',phoneOffIconSvg(26),t('call_hangup'),true);
  }
}

function showCallUI(){
  updateCallUI();
  const el=document.getElementById('call-overlay');
  if(el)el.style.display='flex';
}
function hideCallUI(){
  const el=document.getElementById('call-overlay');
  if(el)el.style.display='none';
}

// ── POWIADOMIENIE O POŁĄCZENIU (widoczne nawet na innej karcie) ────────────
let titleFlashInt=null,originalTitle=null;

function notifyIncomingCall(fromName){
  if(!window.Notification||Notification.permission!=='granted')return;
  try{
    const n=callNotifObj=new Notification(`📞 ${fromName}`,{
      body:t('call_status_incoming'),
      tag:'wavetube-call',
      requireInteraction:true
    });
    n.onclick=()=>{
      window.focus();
      n.close();
    };
  }catch(e){}
}

function startTitleFlash(text){
  if(titleFlashInt)return;
  originalTitle=document.title;
  let toggle=false;
  titleFlashInt=setInterval(()=>{
    document.title=toggle?text:originalTitle;
    toggle=!toggle;
  },1000);
}
function stopTitleFlash(){
  if(titleFlashInt){
    clearInterval(titleFlashInt);
    titleFlashInt=null;
    if(originalTitle)document.title=originalTitle;
    originalTitle=null;
  }
}

// ── PUSH NOTIFICATIONS (dzwonienie widoczne nawet gdy przeglądarka jest zamknięta) ──
const VAPID_PUBLIC_KEY='BNZILvd_keJwELaDUnMLJkYutHPPfw7tbEHFJhBmv_U2s4w3N3OkuWovThCrrysFChPxL5Nc4FqES16bAc-_Hpw';

function urlBase64ToUint8Array(base64String){
  const padding='='.repeat((4-base64String.length%4)%4);
  const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');
  const rawData=atob(base64);
  const outputArray=new Uint8Array(rawData.length);
  for(let i=0;i<rawData.length;++i)outputArray[i]=rawData.charCodeAt(i);
  return outputArray;
}

async function setupPushNotifications(){
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!currentUser)return;
  try{
    const reg=await navigator.serviceWorker.register('sw.js');
    let sub=await reg.pushManager.getSubscription();
    if(!sub){
      const perm=await Notification.requestPermission();
      if(perm!=='granted')return;
      sub=await reg.pushManager.subscribe({
        userVisibleOnly:true,
        applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }
    const subJson=sub.toJSON();
    await sb.from('push_subscriptions').upsert([{
      user_id:currentUser.id,
      endpoint:subJson.endpoint,
      subscription:subJson
    }],{onConflict:'user_id,endpoint'});
  }catch(e){console.warn('Push setup failed:',e);}
}

function triggerCallPush(toUserId,fromName){
  fetch(`${SUPABASE_URL}/functions/v1/send-caal-push`,{
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'Authorization':'Bearer '+SUPABASE_KEY,
      'apikey':SUPABASE_KEY
    },
    body:JSON.stringify({toUserId,fromName,fromId:currentUser.id})
  }).catch(()=>{});
}

// ── OTWARCIE APPKI Z POWIADOMIENIA PUSH O POŁĄCZENIU ────────────────────────
// Push tylko informuje "ktoś dzwoni" - nie niesie samej oferty WebRTC (ta
// poleciała przez Realtime broadcast, gdy karta była zamknięta, więc nikt
// jej nie odebrał). Jeśli appka odpaliła się z linku w powiadomieniu, prosimy
// dzwoniącego o ponowne wysłanie oferty (o ile dalej czeka w stanie "calling").
function checkIncomingCallFromUrl(){
  const params=new URLSearchParams(window.location.search);
  const callFrom=params.get('call_from');
  if(!callFrom||!currentUser)return;
  sendQuickSignal(callFrom,{type:'request-offer'});
  const url=new URL(window.location.href);
  url.searchParams.delete('call_from');
  url.searchParams.delete('call_name');
  window.history.replaceState({},'',url.toString());
}
