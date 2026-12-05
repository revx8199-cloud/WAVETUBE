// ============ admin.js — panel administratora, kosz, boty, konsola admina/efekty, obecność online ============

// ── PANEL ADMINISTRATORA ────────────────────────────────────────────────
let adminTab='videos';
let adminUsersCache=[];
let adminUsersBanMap={};
let adminUsersMuteMap={};

function toggleRenameUser(userId,btnEl){
  const existing=document.getElementById('admin-rename-popup');
  if(existing){existing.remove();if(existing.dataset.user===userId)return;}
  const user=adminUsersCache.find(u=>u.id===userId);
  const rect=btnEl.getBoundingClientRect();
  const popup=document.createElement('div');
  popup.id='admin-rename-popup';
  popup.dataset.user=userId;
  popup.style.cssText=`position:fixed;top:${rect.bottom+4}px;left:${Math.min(rect.left-200,window.innerWidth-260)}px;background:var(--bg-panel);border:1px solid var(--border);border-radius:10px;padding:12px;min-width:240px;z-index:2000;box-shadow:0 4px 20px rgba(0,0,0,.5)`;
  popup.innerHTML=`
    <div style="font-size:11px;color:var(--text-tertiary);margin-bottom:8px">Nowy nick dla ${user?.email||''}</div>
    <input id="rename-inp-${userId}" maxlength="30" value="${esc(user?.name||'')}" style="width:100%;background:var(--bg-sunken);border:1px solid var(--border);border-radius:6px;color:var(--text-primary);padding:8px 10px;font-size:13px;outline:none;margin-bottom:10px" onkeydown="if(event.key==='Enter')saveRenameUser('${userId}')">
    <div style="display:flex;gap:8px;justify-content:flex-end">
      <button onclick="document.getElementById('admin-rename-popup').remove()" style="background:none;border:none;color:var(--text-tertiary);padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px">Anuluj</button>
      <button onclick="saveRenameUser('${jsesc(userId)}')" style="background:#3ea6ff;border:none;color:#0f0f0f;padding:6px 14px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:700">Zapisz</button>
    </div>`;
  document.body.appendChild(popup);
  const inp=document.getElementById(`rename-inp-${userId}`);
  if(inp){inp.focus();inp.select();}
}

async function saveRenameUser(userId){
  const inp=document.getElementById(`rename-inp-${userId}`);
  const newName=inp?.value.trim();
  if(!newName){toast('Wpisz nick');return;}
  if(newName.length>30){toast('Nick może mieć max 30 znaków!');return;}
  const{error}=await sb.from('profiles').upsert([{id:userId,name:newName}],{onConflict:'id'});
  const popup=document.getElementById('admin-rename-popup');
  if(popup)popup.remove();
  if(error){toast('Błąd: '+error.message);return;}
  const user=adminUsersCache.find(u=>u.id===userId);
  logAdminAction('rename_user',`Zmieniono nick ${user?.email||userId} na "${newName}"`);
  if(user)user.name=newName;
  profileCache[userId]={...(profileCache[userId]||{id:userId,avatar:'',email:user?.email||''}),name:newName};
  const nameEl=document.getElementById(`uname-${userId}`);
  if(nameEl)nameEl.textContent=newName;
  toast('Nick zmieniony! ✏️');
}

function renderOnlineUsersList(){
  const body=document.getElementById('admin-panel-body');
  const badge=document.getElementById('online-count-badge');
  const entries=Object.entries(onlineUsersState); // {userId: [{name,email,avatar,online_at}, ...]}
  if(badge)badge.textContent=entries.length;
  if(!entries.length){
    body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Nikt teraz nie jest online 👻</p>';
    return;
  }
  const sorted=entries.map(([userId,presences])=>({userId,...(presences[0]||{})}))
    .sort((a,b)=>(a.name||'').localeCompare(b.name||'','pl'));
  body.innerHTML=sorted.map(u=>`
    <div class="admin-row">
      <div style="position:relative;flex-shrink:0">
        ${u.avatar?`<img src="${esc(u.avatar)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover">`:`<div style="width:36px;height:36px;border-radius:50%;background:${getUserColor(u.email||'')};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px">${(u.name||'?')[0].toUpperCase()}</div>`}
        <span style="position:absolute;bottom:-1px;right:-1px;width:11px;height:11px;background:#4ade80;border:2px solid var(--bg-panel);border-radius:50%"></span>
      </div>
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.name||'Użytkownik')}</div>
        <div style="font-size:11px;color:var(--text-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.email||'')}</div>
      </div>
      <div style="font-size:11px;color:#4ade80;font-weight:600;flex-shrink:0">🟢 online</div>
    </div>`).join('');
}

async function renderActivityList(){
  const body=document.getElementById('admin-panel-body');
  body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Ładowanie...</p>';
  const{data,error}=await sb.from('profiles').select('id,name,avatar,last_seen_at').order('last_seen_at',{ascending:false,nullsFirst:false}).limit(200);
  if(data){const{data:em}=await sb.rpc('admin_list_profile_emails');const emMap={};(em||[]).forEach(r=>{emMap[r.id]=r.email;});data.forEach(u=>{u.email=emMap[u.id]||'';});}
  if(error){body.innerHTML=`<p style="color:#ff6b6b;padding:30px 20px;text-align:center">Błąd: ${error.message}</p>`;return;}
  if(!data||!data.length){body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Brak danych</p>';return;}
  body.innerHTML=data.map(u=>{
    const isOnline=!!onlineUsersState[u.id];
    return`<div class="admin-row">
      <div style="position:relative;flex-shrink:0">
        ${u.avatar?`<img src="${esc(u.avatar)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover">`:`<div style="width:36px;height:36px;border-radius:50%;background:${getUserColor(u.email||'')};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px">${(u.name||'?')[0]?.toUpperCase()||'?'}</div>`}
        ${isOnline?`<span style="position:absolute;bottom:-1px;right:-1px;width:11px;height:11px;background:#4ade80;border:2px solid var(--bg-panel);border-radius:50%"></span>`:''}
      </div>
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.name||'Użytkownik')}</div>
        <div style="font-size:11px;color:var(--text-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.email||'')}</div>
      </div>
      <div style="font-size:11px;color:${isOnline?'#4ade80':'var(--text-tertiary)'};font-weight:600;flex-shrink:0">${isOnline?'🟢 online':(u.last_seen_at?'widziany(a) '+relativeDate(u.last_seen_at):'nigdy')}</div>
    </div>`;
  }).join('');
}


// ── KOSZ (soft-delete filmów i postów, 24h na przywrócenie) ─────────────
async function renderTrashList(){
  const body=document.getElementById('admin-panel-body');
  body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Ładowanie...</p>';
  const{data:trashVideos}=await sb.from('videos').select('id,title,user_id,deleted_at').not('deleted_at','is',null).order('deleted_at',{ascending:false});
  const{data:trashPosts}=await sb.from('posts').select('id,text,user_id,deleted_at').not('deleted_at','is',null).order('deleted_at',{ascending:false});
  const{data:emRowsTrash}=await sb.rpc('admin_list_profile_emails');
  const emMapTrash={};(emRowsTrash||[]).forEach(r=>{emMapTrash[r.id]=r.email;});
  const items=[
    ...(trashVideos||[]).map(v=>({...v,type:'video',label:v.title||'Bez tytułu'})),
    ...(trashPosts||[]).map(p=>({...p,type:'post',label:p.text?(p.text.slice(0,60)+(p.text.length>60?'…':'')):'(post bez tekstu)'}))
  ].sort((a,b)=>new Date(b.deleted_at)-new Date(a.deleted_at));

  const clearBtnHtml=`<div style="padding:14px 20px;border-bottom:1px solid var(--border-soft);display:flex;justify-content:space-between;align-items:center;gap:10px">
    <span style="font-size:11px;color:var(--text-tertiary)">Elementy starsze niż 24h można trwale usunąć.</span>
    <button onclick="purgeOldTrash()" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:600;white-space:nowrap">🗑 Wyczyść stare (24h+)</button>
  </div>`;

  if(!items.length){body.innerHTML=clearBtnHtml+'<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Kosz jest pusty 🎉</p>';return;}

  body.innerHTML=clearBtnHtml+items.map(it=>{
    const deletedMs=Date.now()-new Date(it.deleted_at).getTime();
    const expired=deletedMs>24*3600*1000;
    const hoursLeft=Math.max(0,Math.ceil(24-deletedMs/3600000));
    return`<div class="admin-row">
      <div style="font-size:18px;flex-shrink:0">${it.type==='video'?'🎬':'📝'}</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.label)}</div>
        <div style="font-size:11px;color:var(--text-tertiary)">${esc(emMapTrash[it.user_id]||it.user_id||'')} · usunięte ${relativeDate(it.deleted_at)} · ${expired?'<span style="color:#ff6b6b">wygasło</span>':`wygasa za ${hoursLeft}h`}</div>
      </div>
      <button onclick="restoreFromTrash('${jsesc(it.type)}','${jsesc(it.id)}')" style="background:#14301a;border:1px solid #1f5c2a;color:#7fe08a;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0">↩️ Przywróć</button>
      <button onclick="hardDeleteFromTrash('${jsesc(it.type)}','${jsesc(it.id)}')" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0">Usuń na stałe</button>
    </div>`;
  }).join('');
}


// ── BOTY (wykrywanie/banowanie automatycznego ruchu) ─────────────────────
async function renderBotsList(){
  const body=document.getElementById('admin-panel-body');
  body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Ładowanie...</p>';
  const{data:banned}=await sb.from('banned_bots').select('*').order('banned_at',{ascending:false});
  const{data:activity}=await sb.from('bot_activity_log').select('*').order('created_at',{ascending:false}).limit(200);
  const badge=document.getElementById('bots-count-badge');

  const bannedSet=new Set((banned||[]).map(b=>b.ip_address));
  const byIp={};
  (activity||[]).forEach(a=>{
    if(!byIp[a.ip_address])byIp[a.ip_address]={ip_address:a.ip_address,user_agent:a.user_agent,count:0,last:a.created_at,reason:a.flagged_reason};
    byIp[a.ip_address].count++;
    if(new Date(a.created_at)>new Date(byIp[a.ip_address].last)){byIp[a.ip_address].last=a.created_at;byIp[a.ip_address].reason=a.flagged_reason;}
  });
  if(badge)badge.textContent=(banned||[]).length+Object.keys(byIp).filter(ip=>!bannedSet.has(ip)).length;

  const banBtnHtml=`<div style="padding:14px 20px;border-bottom:1px solid var(--border-soft);display:flex;gap:8px;align-items:center">
    <input id="bot-manual-ip" aria-label="IP do zbanowania ręcznie" placeholder="IP do zbanowania ręcznie" style="flex:1;background:var(--bg-sunken);border:1px solid var(--border-soft);color:var(--text-primary);padding:8px 12px;border-radius:8px;font-size:12px">
    <button onclick="banBotManual()" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:600;white-space:nowrap">🚫 Zbanuj IP</button>
  </div>`;

  const bannedHtml=(banned||[]).map(b=>`<div class="admin-row">
      <div style="font-size:18px;flex-shrink:0">🚫</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;font-weight:600">${esc(b.ip_address)}</div>
        <div style="font-size:11px;color:var(--text-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(b.user_agent||'')} ${b.reason?'· '+esc(b.reason):''}</div>
      </div>
      <button onclick="unbanBotManual('${esc(b.ip_address)}')" style="background:#14301a;border:1px solid #1f5c2a;color:#7fe08a;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0">✅ Odbanuj</button>
    </div>`).join('');

  const watchedHtml=Object.values(byIp).filter(b=>!bannedSet.has(b.ip_address)).sort((a,b)=>b.count-a.count).map(b=>`<div class="admin-row">
      <div style="font-size:18px;flex-shrink:0">👁</div>
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;font-weight:600">${esc(b.ip_address)} <span style="color:var(--text-tertiary);font-weight:400">· ${b.count} żądań</span></div>
        <div style="font-size:11px;color:var(--text-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(b.user_agent||'')} ${b.reason?'· '+esc(b.reason):''} · ${relativeDate(b.last)}</div>
      </div>
      <button onclick="banBotManual('${esc(b.ip_address)}')" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0">🚫 Zbanuj</button>
    </div>`).join('');

  const sections=[
    banBtnHtml,
    `<div style="padding:10px 20px 4px;font-size:11px;font-weight:700;color:var(--text-tertiary);text-transform:uppercase">Zbanowane (${(banned||[]).length})</div>`,
    bannedHtml||'<p style="color:var(--text-tertiary);padding:10px 20px">Brak zbanowanych.</p>',
    `<div style="padding:16px 20px 4px;font-size:11px;font-weight:700;color:var(--text-tertiary);text-transform:uppercase">Obserwowane / podejrzane (${Object.keys(byIp).length-bannedSet.size<0?0:Object.values(byIp).filter(b=>!bannedSet.has(b.ip_address)).length})</div>`,
    watchedHtml||'<p style="color:var(--text-tertiary);padding:10px 20px">Brak podejrzanej aktywności.</p>'
  ];
  body.innerHTML=sections.join('');
}

async function banBotManual(ipArg){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  const ip=ipArg||document.getElementById('bot-manual-ip')?.value?.trim();
  if(!ip){toast('Podaj adres IP');return;}
  await sb.from('banned_bots').upsert([{ip_address:ip,reason:'Ręczny ban z Admin Studio',banned_by:currentUser.email}],{onConflict:'ip_address'});
  logAdminAction('ban_bot',`Zbanowano IP bota: ${ip}`);
  toast('Zbanowano IP ✅');
  renderBotsList();
}

async function unbanBotManual(ip){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  await sb.from('banned_bots').delete().eq('ip_address',ip);
  logAdminAction('unban_bot',`Odbanowano IP bota: ${ip}`);
  toast('Odbanowano IP ✅');
  renderBotsList();
}

async function restoreFromTrash(type,id){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  const table=type==='video'?'videos':'posts';
  await sb.from(table).update({deleted_at:null,deleted_by:null}).eq('id',id);
  logAdminAction('restore_'+type,`Przywrócono z kosza: ${type} #${id}`);
  toast('Przywrócono ✅');
  if(type==='video')await loadVideos();
  renderTrashList();
}

async function hardDeleteFromTrash(type,id){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  if(!await showConfirm('Usunąć na stałe?','Tej czynności NIE da się cofnąć.'))return;
  const table=type==='video'?'videos':'posts';
  await sb.from(table).delete().eq('id',id);
  logAdminAction('hard_delete_'+type,`Trwale usunięto: ${type} #${id}`);
  toast('Usunięto na stałe 🗑');
  renderTrashList();
}

async function purgeOldTrash(){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  if(!await showConfirm('Wyczyścić stary kosz?','Wszystkie elementy usunięte ponad 24h temu znikną na zawsze.'))return;
  const cutoff=new Date(Date.now()-24*3600*1000).toISOString();
  await sb.from('videos').delete().not('deleted_at','is',null).lt('deleted_at',cutoff);
  await sb.from('posts').delete().not('deleted_at','is',null).lt('deleted_at',cutoff);
  logAdminAction('purge_trash','Wyczyszczono elementy z kosza starsze niż 24h');
  toast('Kosz wyczyszczony 🗑');
  renderTrashList();
}


async function adminBanUserIp(userId){
  if(!isAdmin())return;
  const u=adminUsersCache.find(x=>x.id===userId);
  if(!u?.last_ip){toast('Brak zapisanego IP dla tego użytkownika');return;}
  await sb.from('banned_bots').upsert([{ip_address:u.last_ip,reason:`Zbanowano IP użytkownika ${u.email||u.name}`,banned_by:currentUser.email}],{onConflict:'ip_address'});
  logAdminAction('ban_ip','Zbanowano IP '+u.last_ip+' (użytkownik: '+(u.email||u.name)+')');
  toast(`Zbanowano IP: ${u.last_ip} 🌐🚫`);
}

function renderAdminUsersList(banMap,muteMap){
  if(banMap)adminUsersBanMap=banMap;
  if(muteMap)adminUsersMuteMap=muteMap;
  const body=document.getElementById('admin-panel-body');
  const q=(document.getElementById('admin-user-search')?.value||'').trim().toLowerCase();
  const filtered=q?adminUsersCache.filter(u=>(u.name||'').toLowerCase().includes(q)||(u.email||'').toLowerCase().includes(q)):adminUsersCache;
  const listHtml=!filtered.length
    ?`<p style="color:var(--text-tertiary);padding:20px;text-align:center">${q?'Brak wyników dla "'+q+'"':'Brak użytkowników'}</p>`
    :filtered.map(u=>{
      const ban=adminUsersBanMap[u.id];
      const mute=adminUsersMuteMap[u.id];
      return`<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--border-soft);flex-wrap:wrap">
        ${u.avatar?`<img src="${esc(u.avatar)}" style="width:34px;height:34px;border-radius:50%;object-fit:cover;flex-shrink:0;cursor:pointer" onclick="closeAdminPanel();showChannel('${jsesc(u.id)}','${jsesc(u.name)}','${jsesc(u.avatar)}','${jsesc(u.email||'')}')">`:`<div style="width:34px;height:34px;border-radius:50%;background:#cc0000;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;flex-shrink:0;cursor:pointer" onclick="closeAdminPanel();showChannel('${jsesc(u.id)}','${jsesc(u.name)}','','${jsesc(u.email||'')}')">${esc((u.name||'?')[0].toUpperCase())}</div>`}
        <div style="flex:1;min-width:0;cursor:pointer" onclick="closeAdminPanel();showChannel('${jsesc(u.id)}','${jsesc(u.name)}','${jsesc(u.avatar||'')}','${jsesc(u.email||'')}')">
          <div style="font-size:13px;font-weight:600" id="uname-${u.id}">${esc(u.name)}${ban?` <span style="color:#ff6b6b;font-size:11px;display:inline-flex;align-items:center;gap:3px;vertical-align:middle">${statIconSvg(APP_ICON_PATHS.block,12)} zablokowany</span>`:''}${mute?` <span style="color:#f5c242;font-size:11px;display:inline-flex;align-items:center;gap:3px;vertical-align:middle">${statIconSvg(APP_ICON_PATHS.muteIcon,12)} wyciszony</span>`:''}</div>
          <div style="font-size:11px;color:var(--text-tertiary)">${esc(u.email)}${u.last_ip?` · IP: ${esc(u.last_ip)}`:''}</div>
        </div>
        <button onclick="event.stopPropagation();toggleRenameUser('${jsesc(u.id)}',this)" title="Zmień nick" style="background:var(--border-soft);border:none;color:var(--text-primary);padding:6px 10px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center">${statIconSvg(APP_ICON_PATHS.pencil,14)}</button>
        ${u.last_ip?`<button onclick="event.stopPropagation();adminBanUserIp('${jsesc(u.id)}')" title="Zbanuj adres IP tego użytkownika (jak ban bota)" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:6px 10px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.globe,14)} IP</button>`:''}
        ${u.is_vip?
          `<button onclick="event.stopPropagation();adminSetVip('${jsesc(u.id)}','${jsesc(u.email||'')}',false)" style="background:#332a0a;border:1px solid #5c4a0f;color:#ffd700;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.star,14)} Odbierz VIP</button>`
          :`<button onclick="event.stopPropagation();adminSetVip('${jsesc(u.id)}','${jsesc(u.email||'')}',true)" style="background:var(--border-soft);border:1px solid #3a3a3a;color:var(--text-secondary);padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.star,14)} Nadaj VIP</button>`}
        ${mute?
          `<button onclick="event.stopPropagation();unmuteUser('${jsesc(u.id)}')" style="background:#14301a;border:1px solid #1f5c2a;color:#7fe08a;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.volumeIcon,14)} Odcisz</button>`
          :`<button onclick="event.stopPropagation();toggleMuteMenu('${jsesc(u.id)}',this)" title="Wycisz użytkownika" style="background:#3a2a0a;border:1px solid #5c4a0f;color:#f5c242;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.muteIcon,14)} Wycisz</button>`}
        ${ban?
          `<button onclick="event.stopPropagation();adminUnbanUser('${jsesc(u.id)}')" style="background:#14301a;border:1px solid #1f5c2a;color:#7fe08a;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0">Odblokuj</button>`
          :`<div style="position:relative;flex-shrink:0">
            <button onclick="event.stopPropagation();toggleAdminBanMenu('${jsesc(u.id)}',this)" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.block,14)} Zablokuj</button>
          </div>`}
      </div>`;
    }).join('');
  body.innerHTML=`
    <div style="padding:12px 14px;position:sticky;top:0;background:var(--bg-panel);z-index:5">
      <input id="admin-user-search" type="text" placeholder="Szukaj po nicku lub e-mailu..." value="${q}" oninput="renderAdminUsersList()" style="width:100%;background:var(--bg-sunken);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);padding:10px 14px;font-size:13px;outline:none">
    </div>
    <div>${listHtml}</div>`;
  const inp=document.getElementById('admin-user-search');
  if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}
}

function openAdminPanel(){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  document.getElementById('admin-panel-modal').classList.add('open');
  document.body.style.overflow='hidden';
  renderAdminPanel();
}

function closeAdminPanel(){
  document.getElementById('admin-panel-modal').classList.remove('open');
  document.body.style.overflow='';
}

function setAdminTab(tab){
  adminTab=tab;
  renderAdminPanel();
}


// ── KONSOLA ADMINA / EFEKTY GLOBALNE ────────────────────────────────────
let lastSeenBurstAt=null; // null = jeszcze nie sprawdzone w tej sesji

// ── MUZYKA DISCO ─────────────────────────────────────────────────────
// Prawdziwy utwór zamiast wygenerowanego 8bit kopa+hihat+bas.
// "Groovy Funky Disco" by Shane Ivers (silvermansound.com), CC BY 4.0 -
// wymaga creditu przy użyciu (patrz komentarz w index.html przy <audio>).
let discoAudioEl=null;

function startDiscoMusic(){
  if(!discoAudioEl)discoAudioEl=document.getElementById('disco-audio');
  if(!discoAudioEl)return;
  discoAudioEl.volume=0.8;
  discoAudioEl.currentTime=0;
  discoAudioEl.play().catch(()=>{/* autoplay zablokowany - zadziała po pierwszej interakcji usera */});
}

function stopDiscoMusic(){
  if(!discoAudioEl)return;
  discoAudioEl.pause();
  discoAudioEl.currentTime=0;
}

async function checkDiscoState(){
  const{data,error}=await sb.from('site_state').select('active_effect,music_url,music_active,broadcast_text,broadcast_by,last_burst,last_burst_at').eq('id',1).single();
  if(error||!data)return; // nie zmieniamy stanu przy przejściowym błędzie - to psuło disco po ~4s
  const overlay=document.getElementById('disco-overlay');
  if(overlay){
    const wasActive=overlay.classList.contains('active');
    const nowActive=data.active_effect==='disco';
    overlay.classList.toggle('active',nowActive);
    if(nowActive&&!wasActive)startDiscoMusic();
    if(!nowActive&&wasActive)stopDiscoMusic();
  }
  toggleSnowEffect(data.active_effect==='snow');
  toggleRainEffect(data.active_effect==='rain');
  toggleMatrixEffect(data.active_effect==='matrix');
  toggleEarthquakeEffect(data.active_effect==='earthquake');
  toggleUpsidedownEffect(data.active_effect==='upsidedown');
  toggleZoomEffect(data.active_effect==='zoom');
  toggleRainbowEffect(data.active_effect==='rainbow');
  toggleBlurEffect(data.active_effect==='blur');
  toggleSpinEffect(data.active_effect==='spin');
  if(!ny2027Playing)toggleFireworksEffect(data.active_effect==='fireworks');
  syncMusicState(data.music_url,!!data.music_active);
  syncBroadcastText(data.broadcast_text||'',data.broadcast_by||'');
  if(lastSeenBurstAt===null){
    // pierwsze sprawdzenie w tej sesji - zapamiętaj ostatni wybuch, ale go NIE odpalaj (to stary event sprzed wejścia do appki)
    lastSeenBurstAt=data.last_burst_at||'';
  } else if(data.last_burst_at&&data.last_burst_at!==lastSeenBurstAt){
    lastSeenBurstAt=data.last_burst_at;
    if(data.last_burst==='confetti')fireConfetti();
    if(data.last_burst==='shake')fireShake();
    if(data.last_burst==='hearts')fireHearts();
    if(data.last_burst==='flash')fireFlash();
    if(data.last_burst==='glass')fireGlassShatter();
    if(data.last_burst==='newyear2027')fireNewYear2027();
  }
}

async function setActiveEffect(effect){
  const{data,error:selErr}=await sb.from('site_state').select('active_effect').eq('id',1).single();
  if(selErr){consoleLog('Błąd odczytu stanu: '+selErr.message,'#ff6b6b');return null;}
  const newEffect=data?.active_effect===effect?null:effect;
  const{error:upErr}=await sb.from('site_state').upsert([{id:1,active_effect:newEffect,updated_at:new Date().toISOString()}]);
  if(upErr){consoleLog('Błąd zapisu stanu: '+upErr.message,'#ff6b6b');return null;}
  checkDiscoState();
  return newEffect;
}

async function fireGlobalBurst(effect){
  const{error}=await sb.from('site_state').upsert([{id:1,last_burst:effect,last_burst_at:new Date().toISOString()}]);
  if(error)consoleLog('Błąd: '+error.message,'#ff6b6b');
}

async function setMusic(url){
  const{data,error:selErr}=await sb.from('site_state').select('music_url,music_active').eq('id',1).single();
  if(selErr){consoleLog('Błąd odczytu stanu: '+selErr.message,'#ff6b6b');return null;}
  let newUrl=data?.music_url||'',newActive;
  if(url==='off'){
    newActive=false;
  }else if(url){
    const gdid=gdId(url);
    newUrl=gdid?`https://drive.google.com/uc?export=download&id=${gdid}`:url;
    newActive=true;
    if(gdid)consoleLog('Wykryto link Google Drive — upewnij się że plik ma udostępnianie "Każdy, kto ma link"','#ffd700');
  }else{
    // brak argumentu = przełącz obecny/ostatni utwór
    newActive=!data?.music_active;
  }
  if(newActive&&!newUrl){consoleLog('Podaj link do muzyki: music <url>','#ff6b6b');return null;}
  const{error:upErr}=await sb.from('site_state').upsert([{id:1,music_url:newUrl,music_active:newActive,updated_at:new Date().toISOString()}]);
  if(upErr){consoleLog('Błąd zapisu stanu: '+upErr.message,'#ff6b6b');return null;}
  checkDiscoState();
  return{active:newActive,url:newUrl};
}

let musicState={url:'',attempted:false};
function syncMusicState(url,active){
  const audioEl=document.getElementById('bg-music-player');
  if(!audioEl)return;
  if(active&&url){
    if(musicState.url!==url){
      musicState={url,attempted:false};
      audioEl.src=url;
    }
    if(musicState.attempted)return; // nie spamuj play() co 4 sekundy jeśli już próbowaliśmy
    musicState.attempted=true;
    audioEl.volume=0.35;
    audioEl.play().catch(()=>{}); // autoplay może być zablokowany do pierwszej interakcji - i tak nie pokazujemy przycisku
  }else{
    audioEl.pause();
    musicState={url:'',attempted:false};
  }
}

// Przeglądarki blokują dźwięk do pierwszej interakcji usera na stronie - łapiemy to
// po cichu przy pierwszym kliknięciu/dotknięciu, żeby muzyka ruszyła bez żadnego przycisku.
// Faza "capture" (true na końcu) - żeby złapać zdarzenie ZANIM jakiś przycisk zatrzyma je stopPropagation().
['click','touchstart','keydown'].forEach(evt=>{
  document.addEventListener(evt,()=>{
    const audioEl=document.getElementById('bg-music-player');
    if(audioEl&&audioEl.paused&&musicState.url)audioEl.play().catch(()=>{});
  },true);
});

// ── ŚNIEG ────────────────────────────────────────────────────────────────
// Samodzielny moduł: canvas na całą stronę, płatki spadają i osiadają w
// narastającą warstwę (mapa wysokości per-kolumna), użytkownik odgarnia
// śnieg ruchem myszy (kursor-miotła). W 100% lokalne - stan istnieje
// tylko w pamięci tej przeglądarki, zero synchronizacji przez Supabase.
// Globalne jest tylko WŁĄCZENIE/WYŁĄCZENIE (flaga w site_state.active_effect),
// czytane przez checkDiscoState() i przekazywane tu jako toggleSnowEffect(on).
// WebGL: płatki to kółka (quad + maska okręgu w fragmencie), warstwa śniegu
// to triangle-strip z lekkim cieniowaniem ze slope (wygląda jak zaspy),
// tak samo jak RainFX - bez obciążania CPU/2D-canvasa rysowaniem co klatkę.
const SnowFX=(()=>{
  let canvas=null,gl=null,rafId=null,active=false,fadingOut=false;
  let dpr=1,colW=10,cols=0,heightMap=null,slopeMap=null;
  let particles=[];
  const MAX_PARTICLES=1400,GROW_MINUTES=15;
  let activatedAt=0,lastFrameTs=0,lastSpawnTs=0;

  let layerProg,layerBuf,layerLoc,layerVerts;
  let flakeProg,flakePosBuf,flakeIdxBuf,flakePosArr;

  function compile(src,type){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,src);
    gl.compileShader(sh);
    return sh;
  }
  function link(vsSrc,fsSrc){
    const p=gl.createProgram();
    gl.attachShader(p,compile(vsSrc,gl.VERTEX_SHADER));
    gl.attachShader(p,compile(fsSrc,gl.FRAGMENT_SHADER));
    gl.linkProgram(p);
    return p;
  }

  function ensureCanvas(){
    if(canvas)return;
    canvas=document.getElementById('snow-canvas');
    if(!canvas)return;
    gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true})||
       canvas.getContext('experimental-webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
    if(!gl)return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);

    layerProg=link(
      `attribute vec2 aPos;attribute float aSlope;attribute float aDepth;
       uniform vec2 uRes;varying float vSlope;varying float vDepth;
       void main(){
         vec2 c=vec2(aPos.x/uRes.x*2.0-1.0,1.0-aPos.y/uRes.y*2.0);
         gl_Position=vec4(c,0.0,1.0);
         vSlope=aSlope;vDepth=aDepth;
       }`,
      `precision mediump float;varying float vSlope;varying float vDepth;uniform float uTime;
       void main(){
         float t=clamp(vDepth/120.0,0.0,1.0);
         vec3 top=vec3(0.98,0.99,1.0);
         vec3 base=vec3(0.78,0.84,0.92);
         vec3 col=mix(top,base,t);
         col+=clamp(vSlope*1.4,-0.12,0.18);
         float sparkle=sin(gl_FragCoord.x*0.15+uTime*2.0)*sin(gl_FragCoord.x*0.037-uTime*0.9);
         col+=max(sparkle,0.0)*0.05*(1.0-t*0.6);
         gl_FragColor=vec4(col,0.95);
       }`
    );
    layerLoc={
      aPos:gl.getAttribLocation(layerProg,'aPos'),
      aSlope:gl.getAttribLocation(layerProg,'aSlope'),
      aDepth:gl.getAttribLocation(layerProg,'aDepth'),
      uRes:gl.getUniformLocation(layerProg,'uRes'),
      uTime:gl.getUniformLocation(layerProg,'uTime')
    };
    layerBuf=gl.createBuffer();

    flakeProg=link(
      `attribute vec2 aPos;attribute vec2 aLocal;uniform vec2 uRes;varying vec2 vLocal;
       void main(){
         vec2 c=vec2(aPos.x/uRes.x*2.0-1.0,1.0-aPos.y/uRes.y*2.0);
         gl_Position=vec4(c,0.0,1.0);vLocal=aLocal;
       }`,
      `precision mediump float;varying vec2 vLocal;
       void main(){
         float d=length(vLocal);
         float a=1.0-smoothstep(0.55,1.0,d);
         gl_FragColor=vec4(1.0,1.0,1.0,a*0.92);
       }`
    );
    flakeProg.loc={
      aPos:gl.getAttribLocation(flakeProg,'aPos'),
      aLocal:gl.getAttribLocation(flakeProg,'aLocal'),
      uRes:gl.getUniformLocation(flakeProg,'uRes')
    };
    flakePosBuf=gl.createBuffer();
    flakePosArr=new Float32Array(MAX_PARTICLES*4*4); // 4 wierzch. * (x,y,lx,ly)
    gl.bindBuffer(gl.ARRAY_BUFFER,flakePosBuf);
    gl.bufferData(gl.ARRAY_BUFFER,flakePosArr.byteLength,gl.STREAM_DRAW);

    const idx=new Uint16Array(MAX_PARTICLES*6);
    for(let i=0;i<MAX_PARTICLES;i++){
      const o=i*4,b=i*6;
      idx[b]=o;idx[b+1]=o+1;idx[b+2]=o+2;
      idx[b+3]=o+2;idx[b+4]=o+1;idx[b+5]=o+3;
    }
    flakeIdxBuf=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,flakeIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);

    window.addEventListener('resize',resize);
    window.addEventListener('mousemove',e=>{if(active)shovelAt(e.clientX,e.clientY);});
    window.addEventListener('touchmove',e=>{if(active&&e.touches[0])shovelAt(e.touches[0].clientX,e.touches[0].clientY);},{passive:true});
  }

  function resize(){
    if(!canvas||!gl)return;
    dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=window.innerWidth*dpr;
    canvas.height=window.innerHeight*dpr;
    gl.viewport(0,0,canvas.width,canvas.height);
    cols=Math.ceil(window.innerWidth/colW)+1;
    const old=heightMap;
    heightMap=new Float32Array(cols);
    slopeMap=new Float32Array(cols);
    if(old)heightMap.set(old.subarray(0,Math.min(old.length,cols)));
    layerVerts=new Float32Array(cols*2*4);
  }

  function currentMaxLayer(){
    const elapsedMin=(Date.now()-activatedAt)/60000;
    const fullScreen=window.innerHeight;
    return Math.min(fullScreen,(elapsedMin/GROW_MINUTES)*fullScreen);
  }

  function spawnParticle(){
    particles.push({
      x:Math.random()*window.innerWidth,
      y:-10,
      r:2.5+Math.random()*4,
      vy:320+Math.random()*220,
      sway:Math.random()*Math.PI*2,
      swaySpeed:.5+Math.random()*1
    });
  }

  function shovelAt(mx,my){
    if(!cols)return;
    const radius=42;
    const c0=Math.max(0,Math.floor((mx-radius)/colW));
    const c1=Math.min(cols-1,Math.ceil((mx+radius)/colW));
    for(let c=c0;c<=c1;c++){
      const colX=c*colW;
      const dist=Math.abs(colX-mx);
      if(dist>radius)continue;
      const groundY=window.innerHeight-heightMap[c];
      if(my>=groundY-radius){
        const falloff=1-dist/radius;
        heightMap[c]=Math.max(0,heightMap[c]-falloff*9);
      }
    }
    // odgarnij też lecące płatki blisko kursora
    particles=particles.filter(p=>{
      const dx=p.x-mx,dy=p.y-my;
      return dx*dx+dy*dy>radius*radius*0.4;
    });
  }

  function depositAt(x){
    const c=Math.max(0,Math.min(cols-1,Math.round(x/colW)));
    const cap=currentMaxLayer();
    const spread=[[c,1],[c-1,.5],[c+1,.5]];
    spread.forEach(([ci,w])=>{
      if(ci<0||ci>=cols)return;
      heightMap[ci]=Math.min(cap+Math.random()*8,heightMap[ci]+1.6*w);
    });
  }

  function settleSlope(){
    if(!cols)return;
    for(let c=1;c<cols-1;c++)slopeMap[c]=heightMap[c+1]-heightMap[c-1];
  }

  function drawLayer(ts){
    if(!cols)return;
    const H=window.innerHeight;
    for(let c=0;c<cols;c++){
      const x=c*colW,y=H-heightMap[c],s=slopeMap[c]*0.1,o=c*8;
      layerVerts[o]=x;layerVerts[o+1]=y;layerVerts[o+2]=s;layerVerts[o+3]=0;
      layerVerts[o+4]=x;layerVerts[o+5]=H;layerVerts[o+6]=s;layerVerts[o+7]=heightMap[c];
    }
    gl.useProgram(layerProg);
    gl.bindBuffer(gl.ARRAY_BUFFER,layerBuf);
    gl.bufferData(gl.ARRAY_BUFFER,layerVerts,gl.STREAM_DRAW);
    gl.enableVertexAttribArray(layerLoc.aPos);
    gl.vertexAttribPointer(layerLoc.aPos,2,gl.FLOAT,false,16,0);
    gl.enableVertexAttribArray(layerLoc.aSlope);
    gl.vertexAttribPointer(layerLoc.aSlope,1,gl.FLOAT,false,16,8);
    gl.enableVertexAttribArray(layerLoc.aDepth);
    gl.vertexAttribPointer(layerLoc.aDepth,1,gl.FLOAT,false,16,12);
    gl.uniform2f(layerLoc.uRes,window.innerWidth,window.innerHeight);
    gl.uniform1f(layerLoc.uTime,ts/1000);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,cols*2);
  }

  function drawFlakes(){
    const n=particles.length;
    for(let i=0;i<n;i++){
      const p=particles[i],o=i*16,r=p.r;
      flakePosArr[o]=p.x-r;   flakePosArr[o+1]=p.y-r; flakePosArr[o+2]=-1;flakePosArr[o+3]=-1;
      flakePosArr[o+4]=p.x+r; flakePosArr[o+5]=p.y-r; flakePosArr[o+6]=1; flakePosArr[o+7]=-1;
      flakePosArr[o+8]=p.x-r; flakePosArr[o+9]=p.y+r; flakePosArr[o+10]=-1;flakePosArr[o+11]=1;
      flakePosArr[o+12]=p.x+r;flakePosArr[o+13]=p.y+r;flakePosArr[o+14]=1; flakePosArr[o+15]=1;
    }
    gl.useProgram(flakeProg);
    gl.bindBuffer(gl.ARRAY_BUFFER,flakePosBuf);
    if(n>0)gl.bufferSubData(gl.ARRAY_BUFFER,0,flakePosArr.subarray(0,n*16));
    gl.enableVertexAttribArray(flakeProg.loc.aPos);
    gl.vertexAttribPointer(flakeProg.loc.aPos,2,gl.FLOAT,false,16,0);
    gl.enableVertexAttribArray(flakeProg.loc.aLocal);
    gl.vertexAttribPointer(flakeProg.loc.aLocal,2,gl.FLOAT,false,16,8);
    gl.uniform2f(flakeProg.loc.uRes,window.innerWidth,window.innerHeight);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,flakeIdxBuf);
    if(n>0)gl.drawElements(gl.TRIANGLES,n*6,gl.UNSIGNED_SHORT,0);
  }

  function tick(ts){
    if(!lastFrameTs)lastFrameTs=ts;
    const dt=Math.min(.05,(ts-lastFrameTs)/1000);
    lastFrameTs=ts;

    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if(active&&!fadingOut&&ts-lastSpawnTs>(1000/90)&&particles.length<MAX_PARTICLES){
      lastSpawnTs=ts;
      spawnParticle();
    }

    particles=particles.filter(p=>{
      p.y+=p.vy*dt;
      p.sway+=p.swaySpeed*dt;
      p.x+=Math.sin(p.sway)*12*dt;
      const groundY=window.innerHeight-heightMap[Math.max(0,Math.min(cols-1,Math.round(p.x/colW)))];
      if(p.y>=groundY){
        depositAt(p.x);
        return false;
      }
      return true;
    });

    settleSlope();
    drawLayer(ts);
    drawFlakes();

    if(active||particles.length||heightMap?.some(h=>h>0.5)){
      rafId=requestAnimationFrame(tick);
    }else{
      rafId=null;
    }
  }

  function start(){
    ensureCanvas();
    if(!canvas||!gl)return;
    resize();
    active=true;fadingOut=false;
    activatedAt=Date.now();
    lastFrameTs=0;lastSpawnTs=0;
    canvas.style.display='block';
    document.body.classList.add('snow-active');
    requestAnimationFrame(()=>{canvas.style.opacity='1';});
    if(!rafId)rafId=requestAnimationFrame(tick);
  }

  function stop(){
    active=false;fadingOut=true;
    document.body.classList.remove('snow-active');
    if(canvas)canvas.style.opacity='0';
    setTimeout(()=>{
      fadingOut=false;
      particles=[];
      if(heightMap)heightMap.fill(0);
      if(canvas)canvas.style.display='none';
    },1800);
  }

  return{
    toggle(on){
      if(on&&!active)start();
      else if(!on&&active)stop();
    }
  };
})();

function toggleSnowEffect(on){
  SnowFX.toggle(on);
}

// ── DESZCZ / WODA (WebGL) ────────────────────────────────────────────────
// Ta sama logika co wcześniej (mapa wysokości wody per-kolumna, przepychanie
// myszą, dyfuzja/opadanie), ale rysowanie idzie przez WebGL zamiast Canvas2D:
// krople to kwadraty (2 trójkąty) w jednym buforze, woda to triangle-strip
// z shaderem (gradient głębi + połysk z nachylenia fali + lekkie migotanie).
// Dzięki temu nawet kilkaset-kilka tysięcy kropli i ciągła aktualizacja
// powierzchni wody nie obciążają głównego wątku tak jak rysowanie 2D.
const RainFX=(()=>{
  let canvas=null,gl=null,rafId=null,active=false,fadingOut=false;
  let dpr=1,colW=10,cols=0,heightMap=null,slopeMap=null;
  let drops=[];
  const MAX_DROPS=900,GROW_MINUTES=15;
  let activatedAt=0,lastFrameTs=0,lastSpawnTs=0,startTs=0,wind=0;

  let waterProg,waterBuf,waterLoc,waterVerts;
  let rainProg,rainPosBuf,rainIdxBuf,rainPosArr;
  // Zwykły <audio>.volume kończy się na 1.0 (100%), a nagranie jest ciche,
  // więc głośność idzie przez Web Audio API (GainNode), co pozwala wzmocnić
  // sygnał powyżej 100% (tu: x3.4) zamiast ograniczać się do natywnego stropu.
  let audioEl=null,audioFadeId=null;
  let audioCtx=null,audioSource=null,audioGain=null;
  const AUDIO_TARGET_GAIN=6.5;

  function ensureAudioGraph(){
    if(audioGain||!audioEl)return;
    try{
      audioCtx=new (window.AudioContext||window.webkitAudioContext)();
      audioSource=audioCtx.createMediaElementSource(audioEl);
      audioGain=audioCtx.createGain();
      audioGain.gain.value=0;
      audioSource.connect(audioGain).connect(audioCtx.destination);
    }catch(e){
      audioGain=null; // fallback niżej zadziała na zwykłym .volume
    }
  }

  function fadeAudio(targetFrac,ms){
    if(!audioEl)return;
    ensureAudioGraph();
    if(audioCtx&&audioCtx.state==='suspended')audioCtx.resume().catch(()=>{});
    if(audioFadeId)clearInterval(audioFadeId);
    const useGain=!!audioGain;
    const toVal=targetFrac*(useGain?AUDIO_TARGET_GAIN:1);
    const from=useGain?audioGain.gain.value:audioEl.volume;
    const steps=Math.max(1,Math.round(ms/50));
    let i=0;
    audioFadeId=setInterval(()=>{
      i++;
      const v=from+(toVal-from)*(i/steps);
      if(useGain)audioGain.gain.value=v;else audioEl.volume=Math.min(1,v);
      if(i>=steps){
        clearInterval(audioFadeId);audioFadeId=null;
        if(useGain)audioGain.gain.value=toVal;else audioEl.volume=Math.min(1,toVal);
        if(targetFrac===0)audioEl.pause();
      }
    },50);
  }

  function compile(src,type){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,src);
    gl.compileShader(sh);
    return sh;
  }
  function link(vsSrc,fsSrc){
    const p=gl.createProgram();
    gl.attachShader(p,compile(vsSrc,gl.VERTEX_SHADER));
    gl.attachShader(p,compile(fsSrc,gl.FRAGMENT_SHADER));
    gl.linkProgram(p);
    return p;
  }

  function ensureCanvas(){
    if(canvas)return;
    canvas=document.getElementById('rain-canvas');
    if(!canvas)return;
    gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true})||
       canvas.getContext('experimental-webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
    if(!gl)return;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);

    waterProg=link(
      `attribute vec2 aPos;attribute float aSlope;attribute float aDepth;
       uniform vec2 uRes;varying float vSlope;varying float vDepth;
       void main(){
         vec2 c=vec2(aPos.x/uRes.x*2.0-1.0,1.0-aPos.y/uRes.y*2.0);
         gl_Position=vec4(c,0.0,1.0);
         vSlope=aSlope;vDepth=aDepth;
       }`,
      `precision mediump float;varying float vSlope;varying float vDepth;uniform float uTime;
       void main(){
         float t=clamp(vDepth/140.0,0.0,1.0);
         vec3 shallow=vec3(0.45,0.80,0.86);
         vec3 mid=vec3(0.11,0.42,0.62);
         vec3 deep=vec3(0.02,0.10,0.26);
         vec3 col=mix(shallow,mid,clamp(t*2.0,0.0,1.0));
         col=mix(col,deep,clamp((t-0.5)*2.0,0.0,1.0));
         col+=clamp(vSlope*2.1,-0.3,0.5);
         float sparkle=sin(gl_FragCoord.x*0.08+uTime*2.1)*sin(gl_FragCoord.x*0.021-uTime*0.7);
         col+=max(sparkle,0.0)*0.09*(1.0-t*0.6);
         float foam=smoothstep(10.0,0.0,vDepth);
         col=mix(col,vec3(0.92,0.98,1.0),foam*0.85);
         float a=mix(0.42,0.88,t)+foam*0.1;
         gl_FragColor=vec4(col,clamp(a,0.0,1.0));
       }`
    );
    waterLoc={
      aPos:gl.getAttribLocation(waterProg,'aPos'),
      aSlope:gl.getAttribLocation(waterProg,'aSlope'),
      aDepth:gl.getAttribLocation(waterProg,'aDepth'),
      uRes:gl.getUniformLocation(waterProg,'uRes'),
      uTime:gl.getUniformLocation(waterProg,'uTime')
    };
    waterBuf=gl.createBuffer();

    rainProg=link(
      `attribute vec2 aPos;attribute float aAlpha;uniform vec2 uRes;varying float vAlpha;
       void main(){
         vec2 c=vec2(aPos.x/uRes.x*2.0-1.0,1.0-aPos.y/uRes.y*2.0);
         gl_Position=vec4(c,0.0,1.0);vAlpha=aAlpha;
       }`,
      `precision mediump float;varying float vAlpha;
       void main(){gl_FragColor=vec4(0.74,0.87,1.0,vAlpha);}`
    );
    rainProg.loc={
      aPos:gl.getAttribLocation(rainProg,'aPos'),
      aAlpha:gl.getAttribLocation(rainProg,'aAlpha'),
      uRes:gl.getUniformLocation(rainProg,'uRes')
    };
    rainPosBuf=gl.createBuffer();
    rainPosArr=new Float32Array(MAX_DROPS*4*3); // 4 wierzchołki * (x,y,alpha)
    gl.bindBuffer(gl.ARRAY_BUFFER,rainPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER,rainPosArr.byteLength,gl.STREAM_DRAW);

    const idx=new Uint16Array(MAX_DROPS*6);
    for(let i=0;i<MAX_DROPS;i++){
      const o=i*4,b=i*6;
      idx[b]=o;idx[b+1]=o+1;idx[b+2]=o+2;
      idx[b+3]=o+2;idx[b+4]=o+1;idx[b+5]=o+3;
    }
    rainIdxBuf=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,rainIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);

    window.addEventListener('resize',resize);
    window.addEventListener('mousemove',e=>{if(active)pushAt(e.clientX,e.clientY);});
    window.addEventListener('touchmove',e=>{if(active&&e.touches[0])pushAt(e.touches[0].clientX,e.touches[0].clientY);},{passive:true});
  }

  function resize(){
    if(!canvas||!gl)return;
    dpr=Math.min(window.devicePixelRatio||1,2);
    canvas.width=window.innerWidth*dpr;
    canvas.height=window.innerHeight*dpr;
    gl.viewport(0,0,canvas.width,canvas.height);
    cols=Math.ceil(window.innerWidth/colW)+1;
    const old=heightMap;
    heightMap=new Float32Array(cols);
    slopeMap=new Float32Array(cols);
    if(old)heightMap.set(old.subarray(0,Math.min(old.length,cols)));
    waterVerts=new Float32Array(cols*2*4); // 2 wierzch./kolumnę * (x,y,slope,bottom)
  }

  function currentMaxLayer(){
    const elapsedMin=(Date.now()-activatedAt)/60000;
    const fullScreen=window.innerHeight;
    return Math.min(fullScreen,(elapsedMin/GROW_MINUTES)*fullScreen);
  }

  function spawnDrop(){
    const vy=360+Math.random()*220;
    drops.push({
      x:Math.random()*window.innerWidth,
      y:-10,
      vy,
      vx:wind*(0.7+Math.random()*0.6),
      len:16+vy*0.04+Math.random()*8,
      w:1+Math.random()*0.8,
      a:0.35+Math.random()*0.35
    });
  }

  // Przepychanie: bierze wodę z kolumn pod kursorem i przenosi ją tuż za
  // promień po obu stronach - suma wysokości się nie zmienia, woda tylko
  // "ucieka" spod kursora jak fala.
  function pushAt(mx,my){
    if(!cols)return;
    const radius=60;
    const c0=Math.max(0,Math.floor((mx-radius)/colW));
    const c1=Math.min(cols-1,Math.ceil((mx+radius)/colW));
    const leftTarget=Math.max(0,Math.floor((mx-radius-6)/colW));
    const rightTarget=Math.min(cols-1,Math.ceil((mx+radius+6)/colW));
    for(let c=c0;c<=c1;c++){
      const colX=c*colW;
      const dist=Math.abs(colX-mx);
      if(dist>radius)continue;
      const groundY=window.innerHeight-heightMap[c];
      if(my<groundY-radius)continue;
      const falloff=1-dist/radius;
      const amount=heightMap[c]*falloff*.05;
      if(amount<=0)continue;
      heightMap[c]-=amount;
      const half=amount/2;
      heightMap[leftTarget]+=half;
      heightMap[rightTarget]+=half;
    }
  }

  function depositAt(x){
    const c=Math.max(0,Math.min(cols-1,Math.round(x/colW)));
    const cap=currentMaxLayer();
    if(heightMap[c]<cap)heightMap[c]=Math.min(cap,heightMap[c]+1.4);
  }

  // Prosta dyfuzja - woda dąży do wspólnego poziomu z sąsiadami, dzięki
  // czemu fale po przepchnięciu płynnie się rozchodzą i opadają.
  function settleWater(){
    if(!cols)return;
    for(let c=1;c<cols-1;c++){
      const avg=(heightMap[c-1]+heightMap[c]+heightMap[c+1])/3;
      heightMap[c]+=(avg-heightMap[c])*.06;
      slopeMap[c]=heightMap[c+1]-heightMap[c-1];
    }
  }

  function drawWater(ts){
    if(!cols)return;
    const H=window.innerHeight;
    for(let c=0;c<cols;c++){
      const x=c*colW,y=H-heightMap[c],s=slopeMap[c]*0.08,o=c*8;
      waterVerts[o]=x;waterVerts[o+1]=y;waterVerts[o+2]=s;waterVerts[o+3]=0;
      waterVerts[o+4]=x;waterVerts[o+5]=H;waterVerts[o+6]=s;waterVerts[o+7]=heightMap[c];
    }
    gl.useProgram(waterProg);
    gl.bindBuffer(gl.ARRAY_BUFFER,waterBuf);
    gl.bufferData(gl.ARRAY_BUFFER,waterVerts,gl.STREAM_DRAW);
    gl.enableVertexAttribArray(waterLoc.aPos);
    gl.vertexAttribPointer(waterLoc.aPos,2,gl.FLOAT,false,16,0);
    gl.enableVertexAttribArray(waterLoc.aSlope);
    gl.vertexAttribPointer(waterLoc.aSlope,1,gl.FLOAT,false,16,8);
    gl.enableVertexAttribArray(waterLoc.aDepth);
    gl.vertexAttribPointer(waterLoc.aDepth,1,gl.FLOAT,false,16,12);
    gl.uniform2f(waterLoc.uRes,window.innerWidth,window.innerHeight);
    gl.uniform1f(waterLoc.uTime,ts/1000);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,cols*2);
  }

  function drawRain(){
    const n=drops.length;
    for(let i=0;i<n;i++){
      const d=drops[i],o=i*12,hw=d.w/2,tx=d.x+d.vx*0.03;
      // top-left, top-right, bottom-left, bottom-right
      rainPosArr[o]=d.x-hw;   rainPosArr[o+1]=d.y;      rainPosArr[o+2]=d.a*0.15;
      rainPosArr[o+3]=d.x+hw; rainPosArr[o+4]=d.y;      rainPosArr[o+5]=d.a*0.15;
      rainPosArr[o+6]=tx-hw;  rainPosArr[o+7]=d.y+d.len;rainPosArr[o+8]=d.a;
      rainPosArr[o+9]=tx+hw;  rainPosArr[o+10]=d.y+d.len;rainPosArr[o+11]=d.a;
    }
    gl.useProgram(rainProg);
    gl.bindBuffer(gl.ARRAY_BUFFER,rainPosBuf);
    if(n>0)gl.bufferSubData(gl.ARRAY_BUFFER,0,rainPosArr.subarray(0,n*12));
    gl.enableVertexAttribArray(rainProg.loc.aPos);
    gl.vertexAttribPointer(rainProg.loc.aPos,2,gl.FLOAT,false,12,0);
    gl.enableVertexAttribArray(rainProg.loc.aAlpha);
    gl.vertexAttribPointer(rainProg.loc.aAlpha,1,gl.FLOAT,false,12,8);
    gl.uniform2f(rainProg.loc.uRes,window.innerWidth,window.innerHeight);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,rainIdxBuf);
    if(n>0)gl.drawElements(gl.TRIANGLES,n*6,gl.UNSIGNED_SHORT,0);
  }

  function tick(ts){
    if(!lastFrameTs)lastFrameTs=ts;
    const dt=Math.min(.05,(ts-lastFrameTs)/1000);
    lastFrameTs=ts;
    wind=Math.sin(ts*0.00018)*55;

    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if(active&&!fadingOut&&ts-lastSpawnTs>(1000/70)&&drops.length<MAX_DROPS){
      lastSpawnTs=ts;
      spawnDrop();
    }

    drops=drops.filter(d=>{
      d.y+=d.vy*dt;
      d.x+=d.vx*dt;
      const groundY=window.innerHeight-heightMap[Math.max(0,Math.min(cols-1,Math.round(d.x/colW)))];
      if(d.y>=groundY){
        depositAt(d.x);
        return false;
      }
      return true;
    });

    settleWater();
    drawWater(ts);
    drawRain();

    if(active||drops.length||heightMap?.some(h=>h>0.5)){
      rafId=requestAnimationFrame(tick);
    }else{
      rafId=null;
    }
  }

  function start(){
    ensureCanvas();
    if(!canvas||!gl)return;
    resize();
    active=true;fadingOut=false;
    activatedAt=Date.now();
    lastFrameTs=0;lastSpawnTs=0;startTs=0;
    canvas.style.display='block';
    requestAnimationFrame(()=>{canvas.style.opacity='1';});
    if(!rafId)rafId=requestAnimationFrame(tick);

    if(!audioEl)audioEl=document.getElementById('rain-audio');
    if(audioEl){
      audioEl.volume=1;
      audioEl.play().catch(()=>{}); // przeglądarka może wymagać gestu usera - cicho ignorujemy
      fadeAudio(1,1800);
    }
  }

  function stop(){
    active=false;fadingOut=true;
    if(canvas)canvas.style.opacity='0';
    fadeAudio(0,1800);

    setTimeout(()=>{
      fadingOut=false;
      drops=[];
      if(heightMap)heightMap.fill(0);
      if(canvas)canvas.style.display='none';
    },1800);
  }

  return{
    toggle(on){
      if(on&&!active)start();
      else if(!on&&active)stop();
    }
  };
})();

function toggleRainEffect(on){
  RainFX.toggle(on);
}

// ── FAJERWERKI (globalny przełącznik, trwa dopóki admin nie wyłączy) ──────
// Canvas na całą stronę: rakiety z ogonem lecą w górę, w losowym momencie
// wybuchają w kulę iskier z grawitacją/oporem powietrza i zanikaniem alpha,
// część wybuchów dostaje dodatkowy "crackle" (doleciałe iskry z opóźnieniem).
// Nowe rakiety odpalane w losowych odstępach, czasem podwójnie - ciągły pokaz.
const FireworksFX=(()=>{
  let canvas=null,gl=null,active=false,boostMode=false,rafId=null;
  let dpr=1,W=0,H=0;
  let rockets=[],particles=[];
  let nextLaunchAt=0,lastTs=0;
  let audioCtx=null;
  const GRAVITY=140;
  const PALETTES=[
    ['#ff4757','#ffa502','#ffd166'],
    ['#1e90ff','#70a1ff','#a4e8ff'],
    ['#2ed573','#7bed9f','#c3ffce'],
    ['#a55eea','#d3a5ff','#ffe0ff'],
    ['#ff6b81','#ff9ff3','#ffe6f0'],
    ['#00ffff','#7afcff','#ffffff'],
    ['#ffdd59','#ffe58f','#fff6d5'],
    ['#ff0066','#ff5fa2','#ffd1e6'],
    ['#00ff9d','#5effc4','#d4ffe9'],
    ['#ff3d00','#ff8a00','#ffe066'],
    ['#7b2ff7','#f107a3','#ffea00'],
    ['#ffffff','#e0f7ff','#9ad7ff'],
    ['#ff0040','#ffffff','#1e90ff']
  ];
  const SHAPE_TYPES=['peony','ring','willow','chrysanthemum','crackle','heart','palm','doublering'];

  // ── GPU (WebGL) renderer zamiast canvas 2D ──────────────────────────────
  // Zamiast rysować każdą iskrę osobnym ctx.arc()+fill() (setki osobnych wywołań CPU na klatkę,
  // to właśnie lagowało), wszystkie punkty lądują w JEDNYM buforze i są rysowane JEDNYM
  // gl.drawArrays(POINTS) - tak jak gry renderują cząstki, kosztem bliskim zera niezależnie
  // od tego czy jest 50 iskier czy 2000.
  const MAX_POINTS=4000;
  let posArr,colArr,sizeArr,posBuf,colBuf,sizeBuf,prog,uResolution,webglFailed=false;

  const VERT_SRC=`
    attribute vec2 aPos;
    attribute vec4 aColor;
    attribute float aSize;
    uniform vec2 uResolution;
    varying vec4 vColor;
    void main(){
      vec2 clip=(aPos/uResolution)*2.0-1.0;
      clip.y=-clip.y;
      gl_Position=vec4(clip,0.0,1.0);
      gl_PointSize=aSize;
      vColor=aColor;
    }`;
  const FRAG_SRC=`
    precision mediump float;
    varying vec4 vColor;
    void main(){
      vec2 d=gl_PointCoord-vec2(0.5);
      float dist=length(d)*2.0;
      if(dist>1.0)discard;
      float edge=smoothstep(1.0,0.0,dist);
      float core=smoothstep(0.55,0.0,dist)*0.9;
      float a=edge*vColor.a;
      gl_FragColor=vec4((vColor.rgb*1.3+core)*a,a);
    }`;

  function compileShader(type,src){
    const s=gl.createShader(type);
    gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){webglFailed=true;return null;}
    return s;
  }

  function initGL(){
    try{
      // premultipliedAlpha MUSI być true - shader wypycha już kolor*alpha (premultiplied);
      // przy false przeglądarka mnożyła przez alpha jeszcze RAZ przy kompozytowaniu canvasu na stronę,
      // co w praktyce przyciemniało wszystko do kwadratu alpha - stąd "ledwo widać"
      gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true})||canvas.getContext('experimental-webgl',{alpha:true,premultipliedAlpha:true});
      if(!gl){webglFailed=true;return;}
      const vs=compileShader(gl.VERTEX_SHADER,VERT_SRC);
      const fs=compileShader(gl.FRAGMENT_SHADER,FRAG_SRC);
      if(!vs||!fs)return;
      prog=gl.createProgram();
      gl.attachShader(prog,vs);gl.attachShader(prog,fs);gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){webglFailed=true;return;}
      gl.useProgram(prog);
      posArr=new Float32Array(MAX_POINTS*2);
      colArr=new Float32Array(MAX_POINTS*4);
      sizeArr=new Float32Array(MAX_POINTS);
      posBuf=gl.createBuffer();colBuf=gl.createBuffer();sizeBuf=gl.createBuffer();
      uResolution=gl.getUniformLocation(prog,'uResolution');
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE); // addytywne mieszanie - nakładające się iskry realnie się rozjaśniają/świecą, jak prawdziwe światło
    }catch(e){webglFailed=true;}
  }

  function ensureCanvas(){
    if(canvas)return;
    canvas=document.getElementById('fireworks-canvas');
    if(!canvas)return;
    initGL();
    window.addEventListener('resize',resize);
  }

  function resize(){
    if(!canvas)return;
    dpr=Math.min(window.devicePixelRatio||1,1.5);
    W=window.innerWidth;H=window.innerHeight;
    canvas.width=W*dpr;canvas.height=H*dpr;
    if(gl){gl.viewport(0,0,canvas.width,canvas.height);}
  }

  // parsuje hex RAZ na kolor i cachuje jako floaty 0..1 (GPU chce floatów, nie stringów rgba())
  const rgbCache={};
  function hexToRgbF(hex){
    if(rgbCache[hex])return rgbCache[hex];
    const h=hex.replace('#','');
    const r=parseInt(h.length===3?h[0]+h[0]:h.substring(0,2),16)/255;
    const g=parseInt(h.length===3?h[1]+h[1]:h.substring(2,4),16)/255;
    const b=parseInt(h.length===3?h[2]+h[2]:h.substring(4,6),16)/255;
    return rgbCache[hex]=[r,g,b];
  }

  function ensureAudio(){
    try{
      audioCtx=audioCtx||new(window.AudioContext||window.webkitAudioContext)();
      if(audioCtx.state==='suspended')audioCtx.resume();
    }catch(e){audioCtx=null;}
  }

  function noiseBuffer(dur){
    const size=Math.floor(audioCtx.sampleRate*dur);
    const buf=audioCtx.createBuffer(1,size,audioCtx.sampleRate);
    const d=buf.getChannelData(0);
    for(let i=0;i<size;i++)d[i]=Math.random()*2-1;
    return buf;
  }

  function playLaunchSound(){
    if(!audioCtx)return;
    try{
      const t=audioCtx.currentTime;
      const noise=audioCtx.createBufferSource();
      noise.buffer=noiseBuffer(.5);
      const bp=audioCtx.createBiquadFilter();
      bp.type='bandpass';
      bp.Q.value=.8;
      bp.frequency.setValueAtTime(700,t);
      bp.frequency.exponentialRampToValueAtTime(2600,t+.5);
      const g=audioCtx.createGain();
      g.gain.setValueAtTime(.001,t);
      g.gain.exponentialRampToValueAtTime(.12,t+.08);
      g.gain.exponentialRampToValueAtTime(.001,t+.5);
      noise.connect(bp);bp.connect(g);g.connect(audioCtx.destination);
      noise.start(t);noise.stop(t+.5);
    }catch(e){}
  }

  function playExplosionSound(big){
    if(!audioCtx)return;
    try{
      const t=audioCtx.currentTime;
      const osc=audioCtx.createOscillator();
      const og=audioCtx.createGain();
      osc.type='sine';
      osc.frequency.setValueAtTime(big?90:130,t);
      osc.frequency.exponentialRampToValueAtTime(30,t+.25);
      og.gain.setValueAtTime(big?.4:.25,t);
      og.gain.exponentialRampToValueAtTime(.01,t+.35);
      osc.connect(og);og.connect(audioCtx.destination);
      osc.start(t);osc.stop(t+.36);
      const crackles=big?7:4;
      for(let i=0;i<crackles;i++){
        const dt=Math.random()*.4;
        const cNoise=audioCtx.createBufferSource();
        cNoise.buffer=noiseBuffer(.12);
        const hp=audioCtx.createBiquadFilter();
        hp.type='highpass';hp.frequency.value=3500+Math.random()*2500;
        const cg=audioCtx.createGain();
        cg.gain.setValueAtTime(.001,t+dt);
        cg.gain.exponentialRampToValueAtTime(.06+Math.random()*.05,t+dt+.01);
        cg.gain.exponentialRampToValueAtTime(.001,t+dt+.12);
        cNoise.connect(hp);hp.connect(cg);cg.connect(audioCtx.destination);
        cNoise.start(t+dt);cNoise.stop(t+dt+.13);
      }
    }catch(e){}
  }

  function launchRocket(){
    playLaunchSound();
    const x=W*0.1+Math.random()*W*0.8;
    const targetY=H*0.1+Math.random()*H*0.35;
    let palette=PALETTES[Math.floor(Math.random()*PALETTES.length)];
    if(Math.random()<0.35)palette=[...palette,...PALETTES[Math.floor(Math.random()*PALETTES.length)]];
    const big=Math.random()<(boostMode?0.45:0.22);
    const shape=SHAPE_TYPES[Math.floor(Math.random()*SHAPE_TYPES.length)];
    rockets.push({x,y:H+10,targetY,vy:-(560+Math.random()*180),trail:[],palette,spinShell:Math.random()<(boostMode?0.4:0.28),big,shape});
  }

  function explode(r){
    const shape=r.shape||'peony';
    playExplosionSound(r.spinShell||r.big||shape==='crackle');
    const sizeMul=(r.big?2.6:(boostMode?1.9:1.6)); // GPU udźwignie większe/liczniejsze iskry bez lagów
    const mul=r.big?2.2:(boostMode?1.5:1.1);
    const speedBase=(100+Math.random()*100)*(r.big?1.5:(boostMode?1.2:1));
    const pal=r.palette;
    // Prawdziwy rozbłysk wybuchu - TRZY warstwy światła zamiast jednej kropki:
    // 1) bardzo mały i bardzo jasny "pop" rdzenia (jak flesz) - gaśnie błyskawicznie
    // 2) średnia, kolorowa kula światła (w barwie fajerwerku) - rośnie i gaśnie trochę wolniej
    // 3) duża, słaba, biała poświata otoczenia - symuluje światło rozpraszające się w niebie/dymie, znika najwolniej
    const flashColor=hexToRgbF(pal[0]);
    const intensity=0.8+Math.random()*0.5; // losowa moc wybuchu (0.8-1.3x) - każdy wybuch inny, nie kopia tego samego
    particles.push({x:r.x,y:r.y,vx:0,vy:0,rgbF:[1,1,.98],life:0,maxLife:(r.big?0.16:0.12),size:(r.big?18:12)*sizeMul*intensity,sizeStart:0.5,fadePow:3,flashAlpha:Math.min(1,1*intensity),glitter:false,twinkle:0,gravityMul:0,drag:0.9,flash:true});
    particles.push({x:r.x,y:r.y,vx:0,vy:0,rgbF:flashColor,life:0,maxLife:(r.big?0.42:0.32),size:(r.big?62:40)*sizeMul*intensity,sizeStart:0.25,fadePow:1.6,flashAlpha:Math.min(1,0.95*intensity),glitter:false,twinkle:0,gravityMul:0,drag:0.9,flash:true});
    particles.push({x:r.x,y:r.y,vx:0,vy:0,rgbF:[1,1,1],life:0,maxLife:(r.big?0.75:0.55),size:(r.big?125:85)*sizeMul*intensity,sizeStart:0.15,fadePow:1.1,flashAlpha:Math.min(1,0.22*intensity),glitter:false,twinkle:0,gravityMul:0,drag:0.9,flash:true});
    const add=(angle,s,opts)=>{
      const color=pal[Math.floor(Math.random()*pal.length)];
      particles.push(Object.assign({
        x:r.x,y:r.y,vx:Math.cos(angle)*s,vy:Math.sin(angle)*s,
        rgbF:hexToRgbF(color),
        life:0,maxLife:(r.big?1.5:1)+Math.random()*0.8,
        size:(2.6+Math.random()*2.6)*sizeMul,glitter:Math.random()<0.3,
        twinkle:Math.random()*Math.PI*2,
        gravityMul:1,drag:0.9,crackle:false
      },opts||{}));
    };

    if(shape==='ring'){
      const count=Math.floor((70+Math.random()*30)*mul);
      for(let i=0;i<count;i++)add((Math.PI*2*i)/count,speedBase*(0.92+Math.random()*0.12));
    }else if(shape==='doublering'){
      const pal2=PALETTES[Math.floor(Math.random()*PALETTES.length)];
      const count=Math.floor((42+Math.random()*18)*mul);
      for(let i=0;i<count;i++){
        const a=(Math.PI*2*i)/count;
        add(a,speedBase*0.55);
        particles.push({x:r.x,y:r.y,vx:Math.cos(a)*speedBase*1.15,vy:Math.sin(a)*speedBase*1.15,rgbF:hexToRgbF(pal2[Math.floor(Math.random()*pal2.length)]),life:0,maxLife:(r.big?1.4:1)+Math.random()*0.7,size:(2.4+Math.random()*2.4)*sizeMul,glitter:Math.random()<0.3,gravityMul:1,drag:0.9});
      }
    }else if(shape==='willow'){
      const count=Math.floor((90+Math.random()*50)*mul);
      for(let i=0;i<count;i++){
        const a=(Math.PI*2*i)/count+Math.random()*0.2;
        add(a,speedBase*(0.45+Math.random()*0.35),{gravityMul:2.3,drag:0.55,maxLife:(r.big?2.3:1.7)+Math.random()*0.7,size:(1.8+Math.random()*1.8)*sizeMul});
      }
    }else if(shape==='chrysanthemum'){
      const count=Math.floor((110+Math.random()*60)*mul);
      for(let i=0;i<count;i++){
        const a=(Math.PI*2*i)/count+Math.random()*0.1;
        add(a,speedBase*(0.7+Math.random()*0.55),{maxLife:(r.big?1.9:1.4)+Math.random()*0.7});
      }
    }else if(shape==='crackle'){
      const count=Math.floor((70+Math.random()*35)*mul);
      for(let i=0;i<count;i++){
        const a=(Math.PI*2*i)/count+Math.random()*0.3;
        add(a,speedBase*(0.5+Math.random()*0.7),{crackle:true,maxLife:0.65+Math.random()*0.55});
      }
    }else if(shape==='heart'){
      const count=Math.floor((75+Math.random()*30)*mul);
      for(let i=0;i<count;i++){
        const t=(i/count)*Math.PI*2;
        const hx=16*Math.pow(Math.sin(t),3);
        const hy=-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
        const a=Math.atan2(hy,hx),mag=Math.min(Math.hypot(hx,hy)/17,1.3);
        add(a,speedBase*(0.45+mag*0.55));
      }
    }else if(shape==='palm'){
      const count=Math.floor((28+Math.random()*14)*mul);
      for(let i=0;i<count;i++){
        const a=-Math.PI/2+(Math.random()-.5)*Math.PI*1.35;
        add(a,speedBase*(1.15+Math.random()*0.6),{gravityMul:1.6,drag:0.78,maxLife:(r.big?1.9:1.4)+Math.random()*0.6,size:(3.4+Math.random()*2.8)*sizeMul});
      }
    }else{ // peony
      const count=Math.floor((80+Math.random()*60)*mul);
      for(let i=0;i<count;i++)add((Math.PI*2*i)/count+Math.random()*0.15,speedBase*(0.6+Math.random()*0.5));
    }

    if(r.spinShell){
      setTimeout(()=>{
        for(let i=0;i<32;i++){
          const angle=Math.random()*Math.PI*2;
          const s=45+Math.random()*45;
          particles.push({x:r.x,y:r.y,vx:Math.cos(angle)*s,vy:Math.sin(angle)*s-30,rgbF:[1,1,1],life:0,maxLife:0.5+Math.random()*0.4,size:1.8*sizeMul,glitter:true,gravityMul:1,drag:0.9});
        }
      },250);
    }
  }

  function tick(ts){
    if(!lastTs)lastTs=ts;
    const dt=Math.min(.05,(ts-lastTs)/1000);
    lastTs=ts;

    if(active&&ts>=nextLaunchAt&&particles.length<1200){
      launchRocket();
      if(Math.random()<(boostMode?0.7:0.58))setTimeout(launchRocket,110+Math.random()*180);
      if(Math.random()<(boostMode?0.35:0.24))setTimeout(launchRocket,230+Math.random()*280);
      nextLaunchAt=ts+(boostMode?140+Math.random()*250:300+Math.random()*420);
    }

    for(let i=rockets.length-1;i>=0;i--){
      const r=rockets[i];
      r.trail.push(r.x,r.y);
      if(r.trail.length>10)r.trail.splice(0,2); // max 5 punktów smugi (x,y pary)
      r.vy+=GRAVITY*0.35*dt;
      r.y+=r.vy*dt;
      r.x+=Math.sin(r.y*0.02)*6*dt;
      if(r.y<=r.targetY||r.vy>=0){
        explode(r);
        rockets.splice(i,1);
      }
    }

    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];
      p.life+=dt;
      const lt=p.life/p.maxLife;
      if(lt>=1){particles.splice(i,1);continue;}
      if(p.crackle&&!p.popped&&lt>0.35+Math.random()*0.3){
        p.popped=true;
        for(let k=0;k<5;k++){
          const a=Math.random()*Math.PI*2,s=25+Math.random()*35;
          particles.push({x:p.x,y:p.y,vx:p.vx*0.3+Math.cos(a)*s,vy:p.vy*0.3+Math.sin(a)*s,rgbF:p.rgbF,life:0,maxLife:0.35+Math.random()*0.3,size:p.size*0.7,glitter:true,gravityMul:1,drag:0.9});
        }
      }
      p.vy+=GRAVITY*(p.gravityMul||1)*dt;
      p.vx*=(1-(p.drag!=null?p.drag:0.9)*dt);
      p.x+=p.vx*dt;
      p.y+=p.vy*dt;
    }

    renderGL();

    if(active||rockets.length||particles.length){
      rafId=requestAnimationFrame(tick);
    }else{
      rafId=null;
    }
  }

  function renderGL(){
    if(!gl||webglFailed)return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    let idx=0;
    const push=(x,y,r,g,b,a,size)=>{
      if(idx>=MAX_POINTS)return;
      posArr[idx*2]=x;posArr[idx*2+1]=y;
      colArr[idx*4]=r;colArr[idx*4+1]=g;colArr[idx*4+2]=b;colArr[idx*4+3]=a;
      sizeArr[idx]=size*dpr;
      idx++;
    };
    for(const r of rockets){
      // smuga za rakietą (kilka punktów po śladzie lotu, gasnące do tyłu)
      const tn=r.trail.length/2;
      for(let t=0;t<tn;t++){
        const fade=(t+1)/tn;
        push(r.trail[t*2],r.trail[t*2+1],1,.8,.55,fade*0.4,7*fade);
      }
      push(r.x,r.y,1,.93,.8,.55,11); // ciepła poświata rakiety - halo
      push(r.x,r.y,1,.97,.88,1,4.5); // jasny rdzeń
    }
    for(const p of particles){
      const lt=p.life/p.maxLife;
      if(p.flash){ // rozbłysk wybuchu - rośnie i gaśnie własnym tempem (patrz 3 warstwy w explode())
        const a=Math.pow(1-lt,p.fadePow||2)*(p.flashAlpha||0.9);
        const sz=p.size*((p.sizeStart||0.5)+(1-(p.sizeStart||0.5))*lt);
        if(a>0.015)push(p.x,p.y,p.rgbF[0],p.rgbF[1],p.rgbF[2],a,sz);
        continue;
      }
      const alpha=1-lt*lt; // wolniej gaśnie na początku (lt^2) - dłużej jasne, nie przygasza od razu liniowo
      const flicker=p.glitter&&Math.random()<0.5?0.45:1; // migotanie przygasza, nie gasi do zera co klatkę
      const twinkle=0.85+0.15*Math.sin(p.life*16+p.twinkle); // delikatne, płynne migotanie rozmiaru zamiast on/off
      const a=Math.min(1,alpha*flicker*1.3);
      if(a<=0.02)continue;
      // prawdziwy bloom: większe, przyćmione "halo" POD małym jasnym rdzeniem - to daje realne światło zamiast płaskiej kropki
      push(p.x,p.y,p.rgbF[0],p.rgbF[1],p.rgbF[2],a*0.35,p.size*2.6*twinkle);
      push(p.x,p.y,p.rgbF[0],p.rgbF[1],p.rgbF[2],a,p.size*twinkle);
    }
    if(idx===0)return;
    gl.uniform2f(uResolution,W,H);

    gl.bindBuffer(gl.ARRAY_BUFFER,posBuf);
    gl.bufferData(gl.ARRAY_BUFFER,posArr.subarray(0,idx*2),gl.DYNAMIC_DRAW);
    const aPos=gl.getAttribLocation(prog,'aPos');
    gl.enableVertexAttribArray(aPos);gl.vertexAttribPointer(aPos,2,gl.FLOAT,false,0,0);

    gl.bindBuffer(gl.ARRAY_BUFFER,colBuf);
    gl.bufferData(gl.ARRAY_BUFFER,colArr.subarray(0,idx*4),gl.DYNAMIC_DRAW);
    const aColor=gl.getAttribLocation(prog,'aColor');
    gl.enableVertexAttribArray(aColor);gl.vertexAttribPointer(aColor,4,gl.FLOAT,false,0,0);

    gl.bindBuffer(gl.ARRAY_BUFFER,sizeBuf);
    gl.bufferData(gl.ARRAY_BUFFER,sizeArr.subarray(0,idx),gl.DYNAMIC_DRAW);
    const aSize=gl.getAttribLocation(prog,'aSize');
    gl.enableVertexAttribArray(aSize);gl.vertexAttribPointer(aSize,1,gl.FLOAT,false,0,0);

    gl.drawArrays(gl.POINTS,0,idx); // CAŁY efekt (rakiety+iskry) w JEDNYM wywołaniu rysowania
  }

  function start(){
    ensureCanvas();
    if(!canvas||webglFailed)return;
    resize();
    ensureAudio();
    active=true;
    lastTs=0;nextLaunchAt=0;
    canvas.style.display='block';
    requestAnimationFrame(()=>{canvas.style.opacity='1';});
    if(!rafId)rafId=requestAnimationFrame(tick);
  }

  function stop(){
    active=false;
    if(canvas)canvas.style.opacity='0';
    setTimeout(()=>{if(canvas)canvas.style.display='none';},700);
  }

  return{
    toggle(on,opts){
      boostMode=!!(opts&&opts.boost);
      if(on&&!active)start();
      else if(!on&&active)stop();
    }
  };
})();

function toggleFireworksEffect(on){
  FireworksFX.toggle(on);
}

// ── MATRIX ───────────────────────────────────────────────────────────────
let matrixCanvasEl=null,matrixAnimFrame=null;
function toggleMatrixEffect(on){
  if(on&&!matrixCanvasEl){
    matrixCanvasEl=document.createElement('canvas');
    matrixCanvasEl.style.cssText='position:fixed;inset:0;z-index:8400;pointer-events:none;opacity:.55';
    document.body.appendChild(matrixCanvasEl);
    const ctx=matrixCanvasEl.getContext('2d');
    const resize=()=>{matrixCanvasEl.width=window.innerWidth;matrixCanvasEl.height=window.innerHeight;};
    resize();
    const chars='アイウエオカキクケコ0123456789';
    const fontSize=16;
    let columns=Math.floor(matrixCanvasEl.width/fontSize);
    let drops=Array(columns).fill(1);
    const draw=()=>{
      ctx.fillStyle='rgba(0,0,0,.08)';
      ctx.fillRect(0,0,matrixCanvasEl.width,matrixCanvasEl.height);
      ctx.fillStyle='#0f0';
      ctx.font=fontSize+'px monospace';
      drops.forEach((y,i)=>{
        const text=chars[Math.floor(Math.random()*chars.length)];
        ctx.fillText(text,i*fontSize,y*fontSize);
        if(y*fontSize>matrixCanvasEl.height&&Math.random()>.975)drops[i]=0;
        drops[i]++;
      });
      matrixAnimFrame=requestAnimationFrame(draw);
    };
    draw();
  } else if(!on&&matrixCanvasEl){
    cancelAnimationFrame(matrixAnimFrame);
    matrixCanvasEl.remove();
    matrixCanvasEl=null;
  }
}

// ── KONFETTI (jednorazowy wybuch) ──────────────────────────────────────
function fireConfetti(){
  const colors=['#ff4757','#ffa502','#2ed573','#1e90ff','#eccc68','#a55eea','#ff6b81'];
  for(let i=0;i<120;i++){
    const c=document.createElement('div');
    const size=6+Math.random()*8;
    c.style.cssText=`position:fixed;top:-20px;left:${Math.random()*100}vw;width:${size}px;height:${size}px;background:${colors[Math.floor(Math.random()*colors.length)]};z-index:8600;pointer-events:none;opacity:${.7+Math.random()*.3};border-radius:${Math.random()>.5?'50%':'0'};animation:confettiFall ${2.5+Math.random()*2}s ease-in forwards;transform:rotate(${Math.random()*360}deg)`;
    document.body.appendChild(c);
    setTimeout(()=>c.remove(),5000);
  }
}

// ── TRZĘSIENIE EKRANU (jednorazowe) ────────────────────────────────────
function fireShake(){
  document.body.classList.add('shake-effect');
  setTimeout(()=>document.body.classList.remove('shake-effect'),600);
}

// ── EFEKTY CIĄGŁE (bezpieczne - nie dotykają <body> transformem/filtrem) ──
function toggleEarthquakeEffect(on){document.body.classList.toggle('earthquake-mode',on);}
function toggleUpsidedownEffect(on){document.body.classList.toggle('upsidedown-mode',on);}
function toggleZoomEffect(on){document.body.classList.toggle('zoom-mode',on);}
function toggleSpinEffect(on){document.body.classList.toggle('spin-mode',on);}
function toggleRainbowEffect(on){document.body.classList.toggle('rainbow-mode',on);}
function toggleBlurEffect(on){document.body.classList.toggle('blur-mode',on);}

// ── DESZCZ (jednorazowy wybuch) ────────────────────────────────────────
function fireRain(){
  for(let i=0;i<80;i++){
    setTimeout(()=>{
      const drop=document.createElement('div');
      drop.style.cssText=`position:fixed;top:-40px;left:${Math.random()*100}vw;width:2px;height:${16+Math.random()*14}px;background:linear-gradient(rgba(120,180,255,0),rgba(120,180,255,.8));z-index:8500;pointer-events:none;animation:rainDrop ${.6+Math.random()*.4}s linear forwards`;
      document.body.appendChild(drop);
      setTimeout(()=>drop.remove(),1200);
    },i*30);
  }
}

// ── FLASH (jednorazowy błysk ekranu) ───────────────────────────────────
function fireFlash(){
  const flash=document.createElement('div');
  flash.style.cssText='position:fixed;inset:0;background:#fff;z-index:9998;pointer-events:none;animation:flashPulse .4s ease-out forwards';
  document.body.appendChild(flash);
  setTimeout(()=>flash.remove(),450);
}

// ── SERDUSZKA (jednorazowy wybuch) ─────────────────────────────────────
function fireHearts(){
  for(let i=0;i<40;i++){
    setTimeout(()=>{
      const heart=document.createElement('div');
      heart.textContent=['❤️','💕','💖','💗','💓'][Math.floor(Math.random()*5)];
      heart.style.cssText=`position:fixed;bottom:-30px;left:${Math.random()*100}vw;font-size:${16+Math.random()*20}px;z-index:8600;pointer-events:none;animation:heartFloat ${3+Math.random()*2}s ease-in forwards`;
      document.body.appendChild(heart);
      setTimeout(()=>heart.remove(),5500);
    },i*80);
  }
}

// ── SZKŁO PĘKA I ROZLATUJE SIĘ (jednorazowy efekt) ──────────────────────
function rayToEdge(cx,cy,ang,w,h){
  const dx=Math.cos(ang),dy=Math.sin(ang);
  let t=Infinity;
  if(dx>0)t=Math.min(t,(w-cx)/dx); else if(dx<0)t=Math.min(t,(0-cx)/dx);
  if(dy>0)t=Math.min(t,(h-cy)/dy); else if(dy<0)t=Math.min(t,(0-cy)/dy);
  return[cx+dx*t,cy+dy*t];
}
// Doładowuje html2canvas tylko gdy ktoś faktycznie odpali "glass" - nie obciąża normalnego ładowania strony
function loadHtml2Canvas(){
  return new Promise((res,rej)=>{
    if(window.html2canvas){res();return;}
    const s=document.createElement('script');
    s.src='https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
    s.onload=()=>res();s.onerror=rej;
    document.head.appendChild(s);
  });
}
// Kawałki to NAPRAWDĘ wycięte fragmenty aktualnego wyglądu strony (zrzut ekranu), nie przezroczysta nakładka
function shatterIntoShards(cx,cy,w,h,imgUrl){
  const N=34+Math.floor(Math.random()*10);
  let angles=[];
  for(let i=0;i<N;i++)angles.push((i/N)*Math.PI*2+(Math.random()-.5)*(Math.PI*2/N)*0.7);
  angles.sort((a,b)=>a-b);
  angles.push(angles[0]+Math.PI*2);
  const layer=document.createElement('div');
  layer.style.cssText='position:fixed;inset:0;z-index:9995;pointer-events:none;perspective:1200px';
  document.body.appendChild(layer);
  const maxDist=Math.hypot(w,h)/2;
  let maxEnd=0;
  for(let i=0;i<N;i++){
    const a1=angles[i],a2=angles[i+1];
    const p1=rayToEdge(cx,cy,a1,w,h),p2=rayToEdge(cx,cy,a2,w,h);
    const jcx=cx+(Math.random()-.5)*14,jcy=cy+(Math.random()-.5)*14;
    const centX=(jcx+p1[0]+p2[0])/3,centY=(jcy+p1[1]+p2[1])/3; // środek kawałka - obraca się wokół SIEBIE, nie środka ekranu
    const shard=document.createElement('div');
    const texture=imgUrl
      ?`background-image:url(${imgUrl});background-repeat:no-repeat;background-size:${w}px ${h}px;background-position:0 0;filter:brightness(1.03) saturate(1.05)`
      :`background:linear-gradient(${135+Math.random()*60}deg,rgba(255,255,255,.22),rgba(170,210,255,.08) 45%,rgba(255,255,255,.26))`;
    shard.style.cssText=`position:fixed;inset:0;clip-path:polygon(${jcx}px ${jcy}px,${p1[0]}px ${p1[1]}px,${p2[0]}px ${p2[1]}px);${texture};box-shadow:inset 0 0 0 1.3px rgba(255,255,255,.65),2px 4px 10px rgba(0,0,0,.35);transform-origin:${centX}px ${centY}px;transform-style:preserve-3d;will-change:transform,opacity`;
    layer.appendChild(shard);

    // kawałki blisko uderzenia = małe i drobne (lecą szybko, kręcą się mocno),
    // daleko od uderzenia = większe (spadają ciężej, wolniej się kręcą) - jak w realnym pęknięciu
    const dist=Math.hypot(centX-cx,centY-cy);
    const sizeNorm=Math.min(dist/maxDist,1); // 0=mały odłamek przy uderzeniu, 1=duży kawał przy krawędzi
    const velocityMul=1.5-sizeNorm*0.8;
    const spinMul=1.6-sizeNorm*1.1;
    const amid=(a1+a2)/2,dxBase=Math.cos(amid),dyBase=Math.sin(amid);
    const dxTotal=(dxBase*(110+Math.random()*150)+(Math.random()-.5)*130)*velocityMul;
    const dyTotal=(h*(0.9+Math.random()*0.7)+dyBase*40)*(1.25-sizeNorm*0.35); // większe kawałki = trochę wolniejszy, cięższy spadek
    const popKick=(30+Math.random()*50)*velocityMul; // krótki odrzut przy wybuchu, zanim przejmie grawitacja
    const rotZtotal=(Math.random()-.5)*360*spinMul;
    const rotXtotal=(Math.random()-.5)*640*spinMul; // obrót w 3D - kawałek faktycznie fruwa, nie tylko płasko wiruje
    const rotYtotal=(Math.random()-.5)*640*spinMul;
    const dur=(2900+Math.random()*1500)*(1+sizeNorm*0.15);
    const delay=dist*0.4+Math.random()*240;

    const steps=8,frames=[];
    for(let s=0;s<=steps;s++){
      const t=s/steps;
      const outEase=1-Math.pow(1-t,2.3); // szybki wystrzał, potem opór powietrza go wygasza
      const fallEase=Math.pow(t,1.75); // przyspieszający spadek pod grawitacją
      const pop=t<0.22?Math.sin(Math.min(t/0.22,1)*Math.PI)*popKick:0;
      const x=dxTotal*outEase;
      const y=dyTotal*fallEase-pop;
      const rz=rotZtotal*t,rx=rotXtotal*t,ry=rotYtotal*t;
      const scale=1-0.22*t;
      const opacity=t<0.72?1:1-((t-0.72)/0.28);
      frames.push({transform:`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotateZ(${rz.toFixed(1)}deg) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg) scale(${scale.toFixed(3)})`,opacity:Math.max(0,opacity).toFixed(2),offset:t});
    }
    shard.animate(frames,{duration:dur,delay,easing:'linear',fill:'forwards'});
    maxEnd=Math.max(maxEnd,dur+delay);
  }
  setTimeout(()=>layer.remove(),maxEnd+150);
  return maxEnd;
}
let glassAudioCtx=null;
function glassBreakSound(){
  try{
    glassAudioCtx=glassAudioCtx||new(window.AudioContext||window.webkitAudioContext)();
    const ctx=glassAudioCtx;
    if(ctx.state==='suspended')ctx.resume();
    const t0=ctx.currentTime;
    // szum uderzenia - dłuższy, gładki ogon bez "dziury" przed brzdękiem (to ta dziura brzmiała jak drugi dźwięk)
    const bufSize=ctx.sampleRate*.45;
    const buf=ctx.createBuffer(1,bufSize,ctx.sampleRate);
    const data=buf.getChannelData(0);
    for(let i=0;i<bufSize;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/bufSize,1.3);
    const noise=ctx.createBufferSource();noise.buffer=buf;
    const bp=ctx.createBiquadFilter();bp.type='highpass';bp.frequency.value=1500;
    const ng=ctx.createGain();ng.gain.setValueAtTime(.55,t0);ng.gain.exponentialRampToValueAtTime(.001,t0+.45);
    noise.connect(bp);bp.connect(ng);ng.connect(ctx.destination);
    noise.start(t0);
    // "brzdęk" kawałków szkła - skupiony w pierwszych ~100ms, pod szumem, żeby zlewał się w JEDEN trzask zamiast brzmieć jak osobny, drugi dźwięk
    for(let i=0;i<9;i++){
      const dt=t0+Math.random()*0.09;
      const osc=ctx.createOscillator();osc.type='sine';
      osc.frequency.value=1800+Math.random()*2600;
      const g=ctx.createGain();g.gain.setValueAtTime(0,dt);
      g.gain.linearRampToValueAtTime(.09+Math.random()*.06,dt+.008);
      g.gain.exponentialRampToValueAtTime(.001,dt+.3+Math.random()*.15);
      osc.connect(g);g.connect(ctx.destination);
      osc.start(dt);osc.stop(dt+.5);
    }
  }catch(e){}
}
let glassShatterPlaying=false;
async function fireGlassShatter(){
  if(glassShatterPlaying)return; // efekt trwa ~7s - nie nakładamy drugiego na pierwszy w TEJ karcie
  // blokada MIĘDZY kartami tej samej przeglądarki (localStorage, bo zwykła zmienna JS nie jest współdzielona między kartami) -
  // bez tego 2 otwarte karty tej samej strony odbierają ten sam globalny efekt i grają dźwięk osobno, z przesunięciem = "drugi dźwięk zaraz po pierwszym"
  const LOCK_KEY='wt_glass_lock',now=Date.now();
  const lockVal=parseInt(localStorage.getItem(LOCK_KEY)||'0',10);
  if(now-lockVal<8000)return; // inna karta na tym urządzeniu już to odpala
  localStorage.setItem(LOCK_KEY,String(now));
  glassShatterPlaying=true;
  const w=window.innerWidth,h=window.innerHeight;
  const cx=w*(0.4+Math.random()*0.2),cy=h*(0.35+Math.random()*0.3);

  // Najpierw zrzut ekranu aktualnej strony - TO ona stanie się szkłem, które pęka
  let imgUrl=null;
  try{
    await loadHtml2Canvas();
    const canvas=await window.html2canvas(document.body,{
      backgroundColor:null,useCORS:true,allowTaint:false,logging:false,scale:1,
      x:window.scrollX,y:window.scrollY,width:w,height:h,
      windowWidth:w,windowHeight:h
    });
    imgUrl=canvas.toDataURL('image/png');
  }catch(e){ imgUrl=null; } // bez zrzutu - spada do zwykłych szklanych kawałków, efekt wciąż działa

  // Cała (kosztowna) budowa SVG pęknięcia dzieje się TERAZ, zanim cokolwiek pokażemy -
  // inaczej dźwięk (odpalany od razu) wyprzedzał obraz, bo przeglądarka dukała przy budowaniu DOM-u po dźwięku
  const flash=document.createElement('div');
  flash.style.cssText='position:fixed;inset:0;background:#fff;z-index:9997;pointer-events:none;opacity:0;animation:flashPulse .35s ease-out forwards';

  const NS='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(NS,'svg');
  svg.setAttribute('width',w);svg.setAttribute('height',h);
  svg.style.cssText='position:fixed;inset:0;z-index:9996;pointer-events:none;animation:glassCrackIn .12s ease-out forwards;filter:drop-shadow(0 0 6px rgba(255,255,255,.25))';

  // łamana, "chropowata" linia pęknięcia zamiast prostej - tak pęka prawdziwe szkło
  const jaggedPts=(x0,y0,ang,len,segs)=>{
    const pts=[[x0,y0]];let curAng=ang;
    for(let i=1;i<=segs;i++){
      curAng+=(Math.random()-.5)*0.5;
      const segLen=(len/segs)*(0.65+Math.random()*0.7);
      const last=pts[pts.length-1];
      pts.push([last[0]+Math.cos(curAng)*segLen,last[1]+Math.sin(curAng)*segLen]);
    }
    return pts;
  };
  const pathD=pts=>pts.map((p,i)=>(i===0?'M':'L')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  // każde pęknięcie to PARA linii (ciemny cień + jasna krawędź) - dopiero to daje wrażenie grubości i połysku szkła, nie płaski rysunek
  const drawCrack=(d,wMain,wShadow,opBright,opShadow)=>{
    const sh=document.createElementNS(NS,'path');
    sh.setAttribute('d',d);sh.setAttribute('fill','none');sh.setAttribute('stroke-linecap','round');sh.setAttribute('stroke-linejoin','round');
    sh.setAttribute('stroke',`rgba(0,0,0,${opShadow})`);sh.setAttribute('stroke-width',wShadow);
    sh.setAttribute('transform','translate(1.3,1.8)');
    svg.appendChild(sh);
    const br=document.createElementNS(NS,'path');
    br.setAttribute('d',d);br.setAttribute('fill','none');br.setAttribute('stroke-linecap','round');br.setAttribute('stroke-linejoin','round');
    br.setAttribute('stroke',`rgba(255,255,255,${opBright})`);br.setAttribute('stroke-width',wMain);
    svg.appendChild(br);
  };

  // "mróz" uderzenia - rozmyta poświata w punkcie kontaktu, jak zmiażdżone szkło
  const defs=document.createElementNS(NS,'defs');
  const grad=document.createElementNS(NS,'radialGradient');
  grad.setAttribute('id','glassFrost');
  grad.innerHTML='<stop offset="0%" stop-color="#fff" stop-opacity=".85"/><stop offset="40%" stop-color="#fff" stop-opacity=".35"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/>';
  defs.appendChild(grad);svg.appendChild(defs);
  const frost=document.createElementNS(NS,'circle');
  frost.setAttribute('cx',cx);frost.setAttribute('cy',cy);frost.setAttribute('r',60+Math.random()*25);
  frost.setAttribute('fill','url(#glassFrost)');
  svg.appendChild(frost);

  // drobne mikropęknięcia tuż przy punkcie uderzenia (zmiażdżone szkło)
  const microCount=22+Math.floor(Math.random()*10);
  for(let i=0;i<microCount;i++){
    const ang=Math.random()*Math.PI*2,len=10+Math.random()*28;
    const pts=jaggedPts(cx,cy,ang,len,2);
    drawCrack(pathD(pts),.6,1.2,.8,.3);
  }

  // główne pęknięcia promieniste, z losowymi bocznymi odnogami (realne szkło się rozgałęzia)
  const mainCracks=11+Math.floor(Math.random()*5);
  for(let i=0;i<mainCracks;i++){
    const ang=(i/mainCracks)*Math.PI*2+(Math.random()-.5)*.35;
    const len=Math.max(w,h)*(0.75+Math.random()*0.55);
    const segs=5+Math.floor(Math.random()*3);
    const pts=jaggedPts(cx,cy,ang,len,segs);
    drawCrack(pathD(pts),1.1+Math.random()*.5,2.4+Math.random()*.6,.95,.45);
    if(Math.random()<0.6&&pts.length>2){
      const from=pts[1+Math.floor(Math.random()*(pts.length-2))];
      const bAng=ang+(Math.random()<.5?1:-1)*(0.5+Math.random()*0.6);
      const bPts=jaggedPts(from[0],from[1],bAng,len*(0.15+Math.random()*0.25),2+Math.floor(Math.random()*2));
      drawCrack(pathD(bPts),.7,1.6,.75,.35);
    }
  }

  // koncentryczne spękania wokół uderzenia
  for(let r=30;r<120;r+=32){
    const pts=10+Math.floor(Math.random()*4);
    let ringPts=[];
    for(let i=0;i<=pts;i++){
      const a=(i/pts)*Math.PI*2,rr=r+(Math.random()-.5)*12;
      ringPts.push([cx+Math.cos(a)*rr,cy+Math.sin(a)*rr]);
    }
    drawCrack(pathD(ringPts)+' Z',.6,1.3,.55,.3);
  }

  // SVG gotowe w pamięci - dopiero teraz, w jednej klatce, pokazujemy flash+trzęsienie+dźwięk+pęknięcie razem
  await new Promise(res=>requestAnimationFrame(res));
  document.body.appendChild(flash);
  setTimeout(()=>flash.remove(),400);
  document.body.classList.add('shake-effect');
  setTimeout(()=>document.body.classList.remove('shake-effect'),600);
  glassBreakSound();
  document.body.appendChild(svg);

  setTimeout(()=>{
    svg.style.animation='glassCrackOut .2s ease-in forwards';
    setTimeout(()=>svg.remove(),210);
    // czarny ekran pod kawałkami - jak odlecą, widać pustkę zamiast strony, aż strona "wraca"
    const blackCover=document.createElement('div');
    blackCover.style.cssText='position:fixed;inset:0;background:#000;z-index:9994;pointer-events:none;opacity:1';
    document.body.appendChild(blackCover);
    const maxEnd=shatterIntoShards(cx,cy,w,h,imgUrl);
    setTimeout(()=>{
      blackCover.style.transition='opacity 1s ease';
      blackCover.style.opacity='0';
      setTimeout(()=>{blackCover.remove();glassShatterPlaying=false;},1050);
    },maxEnd+700);
  },1000);
}

// ── 2027 (jednorazowy "wow" efekt: fajerwerki + napis 2027 + Happy New Year) ──
let ny2027Playing=false;
function fireNewYear2027(){
  ny2027Playing=true;
  FireworksFX.toggle(true,{boost:true});
  for(let i=0;i<12;i++)setTimeout(fireConfetti,i*2200);
  const ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;z-index:9700;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;opacity:0;transition:opacity 1s ease;text-align:center;padding:0 16px;background:radial-gradient(ellipse at center,rgba(0,0,0,.35),rgba(0,0,0,0) 70%)';
  ov.innerHTML='<div style="font-size:min(22vw,190px);line-height:1;font-weight:900;background:linear-gradient(135deg,#ffd700,#ff6b6b,#a55eea,#3ea6ff,#ffd700);background-size:300% 300%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 50px rgba(255,215,0,.65));animation:ny2027Pulse 1.6s ease-in-out infinite,ny2027Shine 4s linear infinite;letter-spacing:4px">2027</div><div style="font-size:min(6vw,46px);font-weight:800;color:#fff;text-shadow:0 0 24px rgba(0,0,0,.9);margin-top:12px;letter-spacing:2px;animation:ny2027Pulse 1.6s ease-in-out infinite .3s">🎉 HAPPY NEW YEAR 🎉</div>';
  document.body.appendChild(ov);
  requestAnimationFrame(()=>{ov.style.opacity='1';});
  setTimeout(()=>{ov.style.opacity='0';},29000);
  setTimeout(()=>{ov.remove();FireworksFX.toggle(false);ny2027Playing=false;},30000);
}
// odpala się automatycznie u KAŻDEGO otwartego klienta dokładnie o 00:00 1 stycznia 2027 (czas polski, UTC+1)
function scheduleNewYear2027Auto(){
  const target=Date.UTC(2026,11,31,23,0,0);
  const check=()=>{
    const diff=target-Date.now();
    if(diff<=0){
      if(diff>-60000)fireNewYear2027(); // nie odpalaj jeśli strona wróciła do życia dużo później
      return;
    }
    if(diff<=2147000000)setTimeout(fireNewYear2027,diff); // limit setTimeout ~24.8 dnia
    else setTimeout(check,24*60*60*1000);
  };
  check();
}

let adminConsoleOpen=false;

function toggleAdminConsole(){
  if(!isAdmin()){toast('Brak uprawnień');return;}
  adminConsoleOpen=!adminConsoleOpen;
  const el=document.getElementById('admin-console');
  el.style.display=adminConsoleOpen?'flex':'none';
  if(adminConsoleOpen){
    const out=document.getElementById('console-output');
    if(!out.dataset.restored){
      out.dataset.restored='1';
      const saved=JSON.parse(localStorage.getItem('wt_console_log')||'[]');
      if(saved.length){
        saved.forEach(l=>consoleLog(l.msg,l.color,false));
      }else{
        consoleLog('WaveTube Admin Console v1.0');
        consoleLog('Wpisz "help" żeby zobaczyć dostępne komendy.');
      }
    }
    document.getElementById('console-input').focus();
  }else{
    document.getElementById('console-suggest').style.display='none';
  }
}

let consoleLogBuffer=JSON.parse(localStorage.getItem('wt_console_log')||'[]');
function consoleLog(msg,color,persist){
  const out=document.getElementById('console-output');
  const line=document.createElement('div');
  line.textContent=msg;
  if(color)line.style.color=color;
  out.appendChild(line);
  out.scrollTop=out.scrollHeight;
  if(persist!==false){
    consoleLogBuffer.push({msg,color});
    if(consoleLogBuffer.length>200)consoleLogBuffer.shift();
    localStorage.setItem('wt_console_log',JSON.stringify(consoleLogBuffer));
  }
}

async function runConsoleCommand(raw){
  const cmd=raw.trim();
  if(!cmd)return;
  consoleLog('wavetube> '+cmd,'#3ea6ff');
  const parts=cmd.split(' ');
  const base=parts[0].toLowerCase();
  const RELAKS_SONG_URL='https://raw.githubusercontent.com/revx8199-cloud/WAVETUBE/main/music.mp3';
  const NY_SONG_URL='https://raw.githubusercontent.com/revx8199-cloud/WAVETUBE/main/musiccc.mp3';

  if(base==='disco'){
    const on=await setActiveEffect('disco');
    consoleLog(on?'🕺 DISCO MODE: ON dla WSZYSTKICH — impreza się zaczyna':'Disco mode: OFF dla wszystkich');
  }
  else if(base==='snow'){
    const on=await setActiveEffect('snow');
    consoleLog(on?'❄️ ŚNIEG: ON dla wszystkich':'Śnieg: OFF dla wszystkich');
  }
  else if(base==='matrix'){
    const on=await setActiveEffect('matrix');
    consoleLog(on?'💻 MATRIX: ON dla wszystkich':'Matrix: OFF dla wszystkich');
  }
  else if(base==='earthquake'){
    const on=await setActiveEffect('earthquake');
    consoleLog(on?'🌍 EARTHQUAKE: ON dla wszystkich':'Earthquake: OFF dla wszystkich');
  }
  else if(base==='upsidedown'){
    const on=await setActiveEffect('upsidedown');
    consoleLog(on?'🙃 UPSIDEDOWN: ON dla wszystkich':'Upsidedown: OFF dla wszystkich');
  }
  else if(base==='zoom'){
    const on=await setActiveEffect('zoom');
    consoleLog(on?'🔍 ZOOM PULSE: ON dla wszystkich':'Zoom: OFF dla wszystkich');
  }
  else if(base==='rainbow'){
    const on=await setActiveEffect('rainbow');
    consoleLog(on?'🌈 RAINBOW: ON dla wszystkich':'Rainbow: OFF dla wszystkich');
  }
  else if(base==='blur'){
    const on=await setActiveEffect('blur');
    consoleLog(on?'🌫️ BLUR: ON dla wszystkich':'Blur: OFF dla wszystkich');
  }
  else if(base==='spin'){
    const on=await setActiveEffect('spin');
    consoleLog(on?'🌀 SPIN: ON dla wszystkich — trzymajcie się czegoś':'Spin: OFF dla wszystkich');
  }
  else if(base==='rain'){
    const on=await setActiveEffect('rain');
    consoleLog(on?'🌧️ DESZCZ: ON dla wszystkich':'Deszcz: OFF dla wszystkich');
  }
  else if(base==='fireworks'){
    const on=await setActiveEffect('fireworks');
    consoleLog(on?'🎆 FAJERWERKI: ON dla wszystkich':'Fajerwerki: OFF dla wszystkich');
  }
  else if(base==='flash'){
    await fireGlobalBurst('flash');
    consoleLog('⚡ Błysk u wszystkich!');
  }
  else if(base==='confetti'){
    await fireGlobalBurst('confetti');
    consoleLog('🎉 Konfetti wystrzelone u wszystkich!');
  }
  else if(base==='shake'){
    await fireGlobalBurst('shake');
    consoleLog('💥 Ekran zatrząsł się u wszystkich!');
  }
  else if(base==='glass'){
    await fireGlobalBurst('glass');
    consoleLog('🪟 Szkło pęka u WSZYSTKICH...');
  }
  else if(base==='hearts'){
    await fireGlobalBurst('hearts');
    consoleLog('💕 Serduszka wysłane do wszystkich!');
  }
  else if(base==='2027'){
    await fireGlobalBurst('newyear2027');
    consoleLog('🎊 2027 WOW efekt odpalony dla wszystkich!');
  }
  else if(base==='music'&&(parts[1]||'').toLowerCase()==='link'){
    consoleLog('relaks:');
    consoleLog(RELAKS_SONG_URL,'#3ea6ff');
    consoleLog('ny:');
    consoleLog(NY_SONG_URL,'#3ea6ff');
  }
  else if(base==='music'){
    const al=(parts[1]||'').toLowerCase();
    const arg=al==='ny'?NY_SONG_URL:al==='relaks'?RELAKS_SONG_URL:al==='off'?'off':'';
    if(!arg){consoleLog('Użyj: music relaks / music ny / music off','#ff6b6b');return;}
    const res=await setMusic(arg);
    if(res!==null){
      consoleLog(res.active?'🎵 MUZYKA: ON dla wszystkich — relaks się zaczyna':'Muzyka: OFF dla wszystkich');
      if(res.url){
        consoleLog('Link (skopiuj żeby użyć ponownie):');
        consoleLog(res.url,'#3ea6ff');
      }
    }
  }
  else if(base==='help'){
    consoleLog('Dostępne komendy:');
    consoleLog('  disco              - włącz/wyłącz tryb disco 🕺');
    consoleLog('  snow               - włącz/wyłącz padający śnieg ❄️');
    consoleLog('  matrix             - włącz/wyłącz deszcz znaków (Matrix) 💻');
    consoleLog('  earthquake         - włącz/wyłącz trzęsienie ekranu 🌍');
    consoleLog('  upsidedown         - włącz/wyłącz odwrócenie strony 🙃');
    consoleLog('  zoom               - włącz/wyłącz pulsowanie zoomu 🔍');
    consoleLog('  rainbow            - włącz/wyłącz cykl kolorów tęczy 🌈');
    consoleLog('  blur               - włącz/wyłącz rozmycie ekranu 🌫️');
    consoleLog('  spin               - włącz/wyłącz obracanie ekranu 🌀');
    consoleLog('  fireworks          - włącz/wyłącz ciągłe fajerwerki, wł/wył dla wszystkich 🎆');
    consoleLog('  music relaks       - włącz relaksującą muzykę dla wszystkich 🎵');
    consoleLog('  music ny           - włącz noworoczną piosenkę 🎆');
    consoleLog('  music off          - wyłącz muzykę u wszystkich');
    consoleLog('  music link         - pokaż aktualny link do muzyki (do skopiowania)');
    consoleLog('  confetti           - jednorazowy wybuch konfetti 🎉');
    consoleLog('  shake              - jednorazowe zatrzęsienie ekranem 💥');
    consoleLog('  hearts             - jednorazowe serduszka 💕');
    consoleLog('  glass              - ekran pęka jak szyba i rozsypuje się 🪟💥');
    consoleLog('  2027               - WOW: fajerwerki + napis 2027 + Happy New Year (odpala się też SAM o 00:00 1.01.2027)');
    consoleLog('  rain               - deszcz z wodą, wł/wył dla wszystkich (nie da się jej usunąć, tylko przesunąć) 🌧️');
    consoleLog('  flash              - jednorazowy błysk ekranu ⚡');
    consoleLog('  say <tekst>        - pokaż baner z tekstem u wszystkich 📢');
    consoleLog('  say off            - ukryj baner u wszystkich');
    consoleLog('  ban <email> <godz>  - zbanuj użytkownika (0 = na zawsze)');
    consoleLog('  unban <email>       - odbanuj użytkownika');
    consoleLog('  mute <email> <godz>  - wycisz użytkownika (0 = na zawsze)');
    consoleLog('  unmute <email>      - cofnij wyciszenie');
    consoleLog('  vip <email>         - nadaj status VIP');
    consoleLog('  unvip <email>       - odbierz status VIP');
    consoleLog('  banbot <ip>         - zbanuj IP bota');
    consoleLog('  unbanbot <ip>       - odbanuj IP bota');
    consoleLog('  stats              - statystyki appki');
    consoleLog('  announce <tekst>    - wyślij ogłoszenie do wszystkich');
    consoleLog('  clear              - wyczyść konsolę');
  }
  else if(base==='clear'){
    document.getElementById('console-output').innerHTML='';
    consoleLogBuffer=[];
    localStorage.setItem('wt_console_log','[]');
  }
  else if(base==='stats'){
    consoleLog('Ładowanie statystyk...');
    const{count:userCount}=await sb.from('profiles').select('id',{count:'exact',head:true});
    const{count:reportCount}=await sb.from('reports').select('*',{count:'exact',head:true});
    consoleLog(`👥 Użytkownicy: ${userCount||0}`);
    consoleLog(`🎬 Filmy: ${videos.length}`);
    consoleLog(`🚩 Zgłoszenia: ${reportCount||0}`);
  }
  else if(base==='ban'||base==='unban'||base==='mute'||base==='unmute'||base==='vip'||base==='unvip'){
    const email=parts[1];
    if(!email){consoleLog('Podaj e-mail, np: ban jan@gmail.com 24','#ff6b6b');return;}
    const prof=await profileIdByEmail(email);
    if(!prof){consoleLog('Nie znaleziono użytkownika o tym e-mailu','#ff6b6b');return;}
    if(base==='ban'){
      const hours=parseInt(parts[2])||0;
      await adminBanUser(prof.id,hours||null);
      consoleLog(`🚫 Zbanowano ${email}`,'#4ade80');
    } else if(base==='unban'){
      await adminUnbanUser(prof.id);
      consoleLog(`✅ Odbanowano ${email}`,'#4ade80');
    } else if(base==='mute'){
      const hours=parseInt(parts[2])||0;
      await muteUser(prof.id,hours||null);
      consoleLog(`🔇 Wyciszono ${email}`,'#4ade80');
    } else if(base==='unmute'){
      await unmuteUser(prof.id);
      consoleLog(`🔊 Cofnięto wyciszenie ${email}`,'#4ade80');
    } else if(base==='vip'){
      await adminSetVip(prof.id,email,true);
      consoleLog(`⭐ Nadano VIP: ${email}`,'#4ade80');
    } else if(base==='unvip'){
      await adminSetVip(prof.id,email,false);
      consoleLog(`Odebrano VIP: ${email}`,'#4ade80');
    }
  }
  else if(base==='say'){
    const text=parts.slice(1).join(' ');
    if(text.toLowerCase()==='off'||text.toLowerCase()==='clear'||!text){
      await sb.from('site_state').upsert([{id:1,broadcast_text:'',updated_at:new Date().toISOString()}]);
      consoleLog('Komunikat usunięty u wszystkich.','#4ade80');
    }else{
      await sb.from('site_state').upsert([{id:1,broadcast_text:text,broadcast_by:getMyDisplayName(),updated_at:new Date().toISOString()}]);
      consoleLog('📢 Wysłano do wszystkich: "'+text+'"','#4ade80');
    }
    checkDiscoState();
  }
  else if(base==='banbot'){
    const ip=parts[1];
    if(!ip){consoleLog('Podaj IP, np: banbot 1.2.3.4','#ff6b6b');return;}
    await sb.from('banned_bots').upsert([{ip_address:ip,reason:'Ban z konsoli admina',banned_by:currentUser.email}],{onConflict:'ip_address'});
    logAdminAction('ban_bot',`Zbanowano IP bota (konsola): ${ip}`);
    consoleLog(`🚫 Zbanowano IP: ${ip}`,'#4ade80');
  }
  else if(base==='unbanbot'){
    const ip=parts[1];
    if(!ip){consoleLog('Podaj IP, np: unbanbot 1.2.3.4','#ff6b6b');return;}
    await sb.from('banned_bots').delete().eq('ip_address',ip);
    logAdminAction('unban_bot',`Odbanowano IP bota (konsola): ${ip}`);
    consoleLog(`✅ Odbanowano IP: ${ip}`,'#4ade80');
  }
  else if(base==='announce'){
    const text=parts.slice(1).join(' ');
    if(!text){consoleLog('Podaj treść ogłoszenia','#ff6b6b');return;}
    await sb.from('announcements').insert([{message:text,created_by:currentUser.id}]);
    consoleLog('📢 Ogłoszenie wysłane','#4ade80');
  }
  else{
    consoleLog(`Nieznana komenda: "${base}". Wpisz "help".`,'#ff6b6b');
  }
}

document.addEventListener('keydown',e=>{
  if((e.key==='`'||e.key==='~')&&isAdmin()){
    const activeTag=document.activeElement.tagName;
    const activeId=document.activeElement.id;
    if((activeTag==='INPUT'||activeTag==='TEXTAREA')&&activeId!=='console-input')return;
    e.preventDefault();
    toggleAdminConsole();
  }
});

let consoleHistory=JSON.parse(localStorage.getItem('wt_console_history')||'[]');
let consoleHistoryIdx=consoleHistory.length;

const CONSOLE_COMMANDS=[
  {usage:'disco',desc:'włącz/wyłącz tryb disco 🕺'},
  {usage:'snow',desc:'padający śnieg ❄️'},
  {usage:'matrix',desc:'deszcz znaków (Matrix) 💻'},
  {usage:'earthquake',desc:'trzęsienie ekranu 🌍'},
  {usage:'upsidedown',desc:'odwrócenie strony 🙃'},
  {usage:'zoom',desc:'pulsowanie zoomu 🔍'},
  {usage:'rainbow',desc:'cykl kolorów tęczy 🌈'},
  {usage:'blur',desc:'rozmycie ekranu 🌫️'},
  {usage:'spin',desc:'obracanie ekranu 🌀'},
  {usage:'fireworks',desc:'ciągłe fajerwerki 🎆'},
  {usage:'music relaks',desc:'włącz relaksującą muzykę 🎵'},
  {usage:'music ny',desc:'włącz noworoczną piosenkę 🎆'},
  {usage:'music off',desc:'wyłącz muzykę u wszystkich'},
  {usage:'music link',desc:'pokaż link do muzyki'},
  {usage:'confetti',desc:'jednorazowy wybuch konfetti 🎉'},
  {usage:'shake',desc:'jednorazowe zatrzęsienie ekranem 💥'},
  {usage:'hearts',desc:'jednorazowe serduszka 💕'},
  {usage:'glass',desc:'ekran pęka jak szyba i rozsypuje się 🪟💥'},
  {usage:'2027',desc:'fajerwerki + napis 2027 + Happy New Year'},
  {usage:'rain',desc:'deszcz z wodą 🌧️'},
  {usage:'flash',desc:'jednorazowy błysk ekranu ⚡'},
  {usage:'say <tekst>',desc:'baner z tekstem u wszystkich 📢'},
  {usage:'say off',desc:'ukryj baner u wszystkich'},
  {usage:'ban <email> <godz>',desc:'zbanuj użytkownika (0=na zawsze)'},
  {usage:'unban <email>',desc:'odbanuj użytkownika'},
  {usage:'mute <email> <godz>',desc:'wycisz użytkownika (0=na zawsze)'},
  {usage:'unmute <email>',desc:'cofnij wyciszenie'},
  {usage:'vip <email>',desc:'nadaj status VIP'},
  {usage:'unvip <email>',desc:'odbierz status VIP'},
  {usage:'banbot <ip>',desc:'zbanuj IP bota'},
  {usage:'unbanbot <ip>',desc:'odbanuj IP bota'},
  {usage:'stats',desc:'statystyki appki'},
  {usage:'announce <tekst>',desc:'wyślij ogłoszenie do wszystkich'},
  {usage:'clear',desc:'wyczyść konsolę'},
  {usage:'help',desc:'lista komend'}
];

function consoleFillValue(usage){
  return usage.includes('<')?usage.split('<')[0].trim()+' ':usage+' ';
}
function updateConsoleSuggest(){
  const inp=document.getElementById('console-input');
  const box=document.getElementById('console-suggest');
  const val=inp.value.toLowerCase();
  if(!val.trim()){box.style.display='none';box.innerHTML='';return;}
  const matches=CONSOLE_COMMANDS.filter(c=>c.usage.toLowerCase().startsWith(val));
  if(!matches.length){box.style.display='none';box.innerHTML='';return;}
  box.innerHTML=matches.map((c,i)=>`<div class="console-suggest-item" style="padding:7px 10px;cursor:pointer;font-size:12.5px;display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #1c1c1c" onmousedown="event.preventDefault();selectConsoleSuggest('${jsesc(c.usage)}')" onmouseover="this.style.background='#1a1a1a'" onmouseout="this.style.background='none'"><span style="color:#3ea6ff;white-space:nowrap">${esc(c.usage)}</span><span style="color:#777;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.desc)}</span></div>`).join('');
  box.style.display='block';
}
function selectConsoleSuggest(usage){
  const inp=document.getElementById('console-input');
  inp.value=consoleFillValue(usage);
  document.getElementById('console-suggest').style.display='none';
  inp.focus();
}

document.addEventListener('DOMContentLoaded',()=>{
  scheduleNewYear2027Auto();
  initSidebarState();
  window.addEventListener('resize',()=>{if(!isMobileLayout())closeSidebarMobile();});
  const inp=document.getElementById('console-input');
  if(inp)inp.addEventListener('input',updateConsoleSuggest);
  if(inp)inp.addEventListener('blur',()=>{document.getElementById('console-suggest').style.display='none';});
  if(inp)inp.addEventListener('keydown',e=>{
    if(e.key==='Tab'){
      const box=document.getElementById('console-suggest');
      if(box.style.display==='block'){
        e.preventDefault();
        const val=inp.value.toLowerCase();
        const match=CONSOLE_COMMANDS.find(c=>c.usage.toLowerCase().startsWith(val));
        if(match)selectConsoleSuggest(match.usage);
      }
      return;
    }
    if(e.key==='Escape'){
      document.getElementById('console-suggest').style.display='none';
      return;
    }
    if(e.key==='Enter'){
      document.getElementById('console-suggest').style.display='none';
      const val=inp.value;
      inp.value='';
      if(val.trim()){
        consoleHistory=consoleHistory.filter(c=>c!==val); // bez duplikatów w historii
        consoleHistory.push(val);
        if(consoleHistory.length>50)consoleHistory.shift();
        localStorage.setItem('wt_console_history',JSON.stringify(consoleHistory));
      }
      consoleHistoryIdx=consoleHistory.length;
      runConsoleCommand(val);
    }else if(e.key==='ArrowUp'){
      if(consoleHistoryIdx>0){
        e.preventDefault();
        consoleHistoryIdx--;
        inp.value=consoleHistory[consoleHistoryIdx]||'';
      }
    }else if(e.key==='ArrowDown'){
      e.preventDefault();
      if(consoleHistoryIdx<consoleHistory.length-1){
        consoleHistoryIdx++;
        inp.value=consoleHistory[consoleHistoryIdx]||'';
      }else{
        consoleHistoryIdx=consoleHistory.length;
        inp.value='';
      }
    }
  });
});

async function logAdminAction(action,details){
  if(!isAdmin())return;
  await sb.from('admin_logs').insert([{action,details,admin_email:currentUser.email}]);
}

async function renderAdminPanel(){
  const body=document.getElementById('admin-panel-body');
  ['videos','users','vip','online','activity','trash','bots','moderation','reports','color','announce','logs'].forEach(tab=>{
    const el=document.getElementById('admin-tab-'+tab);
    if(el)el.classList.toggle('active',adminTab===tab);
  });

  if(adminTab==='videos'){
    renderAdminVideosList();
  }

  if(adminTab==='online'){
    renderOnlineUsersList();
  }

  if(adminTab==='activity'){
    renderActivityList();
  }

  if(adminTab==='trash'){
    renderTrashList();
  }

  if(adminTab==='bots'){
    renderBotsList();
  }

  if(adminTab==='moderation'){
    renderModerationList();
  }

if(adminTab==='users'){
  body.innerHTML='<p style="color:var(--text-tertiary);padding:20px;text-align:center">Ładowanie użytkowników...</p>';
    const usersMap={};
    videos.forEach(v=>{if(v.user_id)usersMap[v.user_id]={id:v.user_id,name:getUserName(v),email:v.user_email||'',avatar:v.user_avatar||'',is_vip:false};});
    const{data:profs}=await sb.from('profiles').select('id,name,avatar,created_at,name_color,name_font,vip_badge_color,is_vip,description,country,last_seen_at,banner_url,allow_messages,avatar_frame,vip_since,avatar_particles,allow_calls,avatar_particle_type,banner_frame');
    const{data:ips}=await sb.rpc('admin_get_user_ips');
    const{data:emRows}=await sb.rpc('admin_list_profile_emails');
    const emMap2={};(emRows||[]).forEach(r=>{emMap2[r.id]=r.email;});
    const ipMap={};if(ips)ips.forEach(r=>{ipMap[r.id]=r.last_ip;});
    if(profs)profs.forEach(p=>{if(p.id)usersMap[p.id]={id:p.id,name:p.name||'Użytkownik',email:emMap2[p.id]||'',avatar:p.avatar||'',is_vip:!!p.is_vip,last_ip:ipMap[p.id]||''};});
    const{data:bans}=await sb.from('banned_users').select('*');
    const banMap={};
    if(bans)bans.forEach(b=>{if(!b.expires_at||new Date(b.expires_at)>new Date())banMap[b.user_id]=b;});
    const{data:mutes}=await sb.from('muted_users').select('*');
    const muteMap={};
    if(mutes)mutes.forEach(m=>{if(!m.expires_at||new Date(m.expires_at)>new Date())muteMap[m.user_id]=m;});
    adminUsersCache=Object.values(usersMap).filter(u=>u.id!==ADMIN_USER_ID);
    renderAdminUsersList(banMap,muteMap);
  }

  if(adminTab==='vip'){
    body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Ładowanie listy VIP...</p>';
    const{data:profs}=await sb.from('profiles').select('id,name,avatar,is_vip,vip_since,vip_badge_color').eq('is_vip',true).order('vip_since',{ascending:false});
    const{data:emRows}=await sb.rpc('admin_list_profile_emails');
    const emMap3={};(emRows||[]).forEach(r=>{emMap3[r.id]=r.email;});
    if(!profs||!profs.length){body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Brak użytkowników VIP</p>';return;}
    body.innerHTML=`<div style="padding:14px 18px 4px;font-size:12px;color:var(--text-tertiary)">Łącznie: ${profs.length}</div>`+profs.map(p=>{
      const email=emMap3[p.id]||'(brak e-maila)';
      const since=p.vip_since?new Date(p.vip_since).toLocaleString('pl-PL',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}):'nieznana data';
      const color=p.vip_badge_color||'#ffd700';
      return`
      <div class="admin-row" style="align-items:center">
        <img src="${esc(p.avatar||'')}" onerror="this.style.display='none'" style="width:36px;height:36px;border-radius:50%;object-fit:cover;flex-shrink:0;background:var(--bg-sunken)">
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;font-weight:600;display:flex;align-items:center;gap:6px">${esc(p.name||'Użytkownik')} <span style="font-size:10px;font-weight:800;color:${esc(color)}">⭐ VIP</span></div>
          <div style="font-size:12px;color:var(--text-secondary);word-break:break-all">${esc(email)}</div>
          <div style="font-size:11px;color:var(--text-tertiary)">VIP od: ${since}</div>
        </div>
        <button onclick="adminSetVip('${jsesc(p.id)}','${jsesc(email)}',false)" class="admin-btn admin-btn-red" style="flex-shrink:0">⭐ Odbierz VIP</button>
      </div>`;
    }).join('');
  }

  if(adminTab==='reports'){
    body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Ładowanie zgłoszeń...</p>';
    const{data:reports}=await sb.from('reports').select('*').order('created_at',{ascending:false});
    if(!reports||!reports.length){body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Brak zgłoszeń</p>';return;}
    body.innerHTML=reports.map(r=>`
      <div class="admin-row" style="align-items:flex-start">
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;font-weight:600;display:flex;align-items:center;gap:5px">${r.post_id!=null?statIconSvg(APP_ICON_PATHS.rules,13)+' Post: '+esc(r.post_text||'(usunięty post)'):esc(r.video_title)||'(usunięty film)'}</div>
          <div style="font-size:12px;color:#ff8a8a;margin:3px 0">${esc(r.reason)}</div>
          ${r.details?`<div style="font-size:12px;color:var(--text-secondary);margin-bottom:4px">${esc(r.details)}</div>`:''}
          <div style="font-size:11px;color:var(--text-tertiary)">Zgłosił: ${esc(r.reporter_email)} · ${new Date(r.created_at).toLocaleString(localeCode())}</div>
        </div>
        <button onclick="deleteReport(${r.id})" title="Usuń zgłoszenie" class="admin-btn admin-btn-red" style="display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.trash,14)} Usuń</button>
      </div>`).join('');
  }

  if(adminTab==='color'){
    const current=myNameColor||'#3ea6ff';
    const meta=currentUser.user_metadata;
    const myDisplayName=getMyDisplayName()||'Ty';
    body.innerHTML=`
      <div style="padding:24px">

        <div style="margin-bottom:28px;padding-bottom:24px;border-bottom:1px solid var(--border)">
          <div style="font-size:13px;font-weight:700;color:var(--text-primary);margin-bottom:4px">✏️ Twój nick</div>
          <p style="color:var(--text-secondary);font-size:12px;margin-bottom:12px">Zmienia nazwę wyświetlaną wszędzie w aplikacji (natychmiastowo, także dla starszych wpisów).</p>
          <div style="display:flex;gap:10px">
            <input id="admin-nick-inp" maxlength="30" value="${myDisplayName}" placeholder="Twój nick" style="flex:1;background:var(--bg-sunken);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);padding:10px 14px;font-size:13px;outline:none">
            <button onclick="saveMyNickname()" style="background:#3ea6ff;border:none;color:#0f0f0f;padding:10px 18px;border-radius:8px;cursor:pointer;font-size:13px;font-weight:700;white-space:nowrap">Zapisz nick</button>
          </div>
        </div>

        <div style="margin-bottom:28px;padding-bottom:24px;border-bottom:1px solid var(--border)">
          <div style="font-size:13px;font-weight:700;color:var(--text-primary);margin-bottom:4px">🏅 Kolor plakietki</div>
          <p style="color:var(--text-secondary);font-size:12px;margin-bottom:12px">Kolor Twojej plakietki "ADMIN" widocznej obok nicku.</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px">
            ${VIP_BADGE_COLORS_ADMIN.map(c=>`<div onclick="saveAdminBadgeColor('${jsesc(c)}')" style="width:34px;height:34px;border-radius:50%;background:${c};cursor:pointer;border:3px solid ${adminBadgeColor===c?'#fff':'transparent'};display:flex;align-items:center;justify-content:center">${adminBadgeColor===c?'<svg viewBox="0 0 24 24" width="14" height="14" fill="#fff"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>':''}</div>`).join('')}
          </div>
          <div style="display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700">
            <span>${myDisplayName}</span>
            ${verifiedBadge('',ADMIN_USER_ID)}
          </div>
        </div>

        <div style="margin-bottom:28px;padding-bottom:24px;border-bottom:1px solid var(--border)">
          <div style="font-size:13px;font-weight:700;color:var(--text-primary);margin-bottom:4px">🎨 Kolor nicku</div>
          <p style="color:var(--text-secondary);font-size:12px;margin-bottom:14px">Ustaw specjalny kolor swojego nicku widoczny w komentarzach, na filmach i postach.</p>
          <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px">
            <input type="color" id="admin-color-inp" value="${current}" style="width:56px;height:56px;border:none;border-radius:10px;cursor:pointer;background:none;padding:0">
            <div>
              <div style="font-size:11px;color:var(--text-tertiary);margin-bottom:4px">Podgląd:</div>
              <div id="admin-color-preview" style="font-size:16px;font-weight:700;color:${esc(myNameColor||'#fff')};font-family:${fontCssFor(myNameFont)}">${myDisplayName}</div>
            </div>
          </div>
          <div style="display:flex;gap:10px">
            <button onclick="saveMyNameColor()" style="background:#3ea6ff;border:none;color:#0f0f0f;padding:10px 20px;border-radius:20px;cursor:pointer;font-size:13px;font-weight:700">Zapisz kolor</button>
            <button onclick="resetMyNameColor()" style="background:var(--border-soft);border:none;color:var(--text-primary);padding:10px 20px;border-radius:20px;cursor:pointer;font-size:13px">Resetuj</button>
          </div>
        </div>

        <div>
          <div style="font-size:13px;font-weight:700;color:var(--text-primary);margin-bottom:4px">🔤 Czcionka nicku</div>
          <p style="color:var(--text-secondary);font-size:12px;margin-bottom:14px">Wybierz styl czcionki dla swojego nicku.</p>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${FONT_OPTIONS.map(f=>`
              <div onclick="saveMyFont('${jsesc(f.id)}')" style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-radius:10px;cursor:pointer;background:${myNameFont===f.id?'rgba(62,166,255,.15)':'var(--bg-sunken)'};border:1px solid ${myNameFont===f.id?'#3ea6ff':'var(--border)'}">
                <span style="font-family:${f.css};font-size:16px;color:${esc(myNameColor||'#fff')}">${myDisplayName||f.label}</span>
                <span style="font-size:11px;color:var(--text-tertiary)">${f.label}${myNameFont===f.id?' ✓':''}</span>
              </div>`).join('')}
          </div>
        </div>

        <p style="color:var(--text-tertiary);font-size:11px;margin-top:20px">Kolor i czcionka obejmą nowe komentarze, filmy i posty — starsze wpisy zachowają dotychczasowy wygląd.</p>
      </div>`;
    setTimeout(()=>{
      const inp=document.getElementById('admin-color-inp');
      if(inp)inp.addEventListener('input',()=>{document.getElementById('admin-color-preview').style.color=inp.value;});
    },0);
  }

  if(adminTab==='announce'){
    body.innerHTML=`
      <div style="padding:24px">
        <p style="color:var(--text-secondary);font-size:13px;margin-bottom:16px">Wyślij powiadomienie do <b>wszystkich zarejestrowanych użytkowników</b>. Pojawi się w ich powiadomieniach.</p>
        <div class="field" style="margin-bottom:14px;position:relative">
          <label style="text-transform:none;font-size:12px;color:var(--text-tertiary);display:block;margin-bottom:6px">Wiadomość</label>
          <textarea id="admin-announce-text" placeholder="Np. Dodaliśmy nowe funkcje! Sprawdź co nowego" style="width:100%;background:var(--bg-sunken);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);padding:10px 14px;font-size:13px;outline:none;resize:none;height:220px"></textarea>
          <button onclick="toggleEmojiPicker('admin-announce-text',this)" style="position:absolute;right:8px;bottom:8px;background:none;border:none;color:var(--text-secondary);cursor:pointer;font-size:18px" title="${t('emoji_tooltip')}">😊</button>
        </div>
        <div class="field" style="margin-bottom:14px">
          <label style="text-transform:none;font-size:12px;color:var(--text-tertiary);display:block;margin-bottom:6px">Zdjęcie (opcjonalnie)</label>
          <input type="file" id="ann-img-inp" accept="image/*" style="color:var(--text-secondary)" onchange="previewAnnImg(this)">
          <div id="ann-img-preview" style="display:none;margin-top:10px;position:relative;max-width:260px">
            <img id="ann-img-preview-img" style="width:100%;border-radius:8px;display:block">
            <button onclick="removeAnnImg()" style="position:absolute;top:4px;right:4px;background:rgba(0,0,0,.7);border:none;color:var(--text-primary);border-radius:50%;width:22px;height:22px;cursor:pointer;font-size:13px;display:flex;align-items:center;justify-content:center">✕</button>
          </div>
        </div>
        <div class="field" style="margin-bottom:14px">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;text-transform:none;font-size:13px;color:var(--text-secondary)">
            <input type="checkbox" id="ann-poll-toggle" onchange="toggleAnnPollFields()" style="width:auto"> <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style="vertical-align:-2px"><path d="M4 21h16v-2H4v2zM4 9h4v10H4V9zm6-6h4v16h-4V3zm6 10h4v6h-4v-6z"/></svg> Dodaj ankietę
          </label>
          <div id="ann-poll-fields" style="display:none;margin-top:12px">
            <input id="ann-poll-question" placeholder="Zadaj pytanie..." style="width:100%;background:var(--bg-sunken);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);padding:10px 14px;font-size:13px;outline:none;margin-bottom:10px">
            <div id="ann-poll-options-list"></div>
            <button type="button" onclick="addAnnPollOption()" id="ann-poll-add-btn" style="background:none;border:1px dashed #444;color:var(--text-secondary);padding:7px 14px;border-radius:8px;cursor:pointer;font-size:12px;margin-top:4px">+ Dodaj opcję</button>
          </div>
        </div>
        <button onclick="sendAnnouncement()" id="admin-announce-btn" style="background:#3ea6ff;border:none;color:#0f0f0f;padding:10px 22px;border-radius:20px;cursor:pointer;font-size:13px;font-weight:700;display:inline-flex;align-items:center;gap:8px"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18 11v2h4v-2h-4zm-2 6.61c.96.71 2.21 1.65 3.2 2.39.4-.53.8-1.07 1.2-1.6-.99-.74-2.24-1.68-3.2-2.4-.4.54-.8 1.08-1.2 1.61zM20.4 5.6c-.4-.53-.8-1.07-1.2-1.6-.99.74-2.24 1.68-3.2 2.4.4.53.8 1.07 1.2 1.6.96-.72 2.21-1.65 3.2-2.4zM4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm9.54.12c.98.78 1.46 2.02 1.46 3.38s-.48 2.6-1.46 3.38l1.23 1.28c1.44-1.14 2.23-2.84 2.23-4.66s-.79-3.52-2.23-4.66l-1.23 1.28z"/></svg><span id="admin-announce-btn-label">Wyślij do wszystkich</span></button>
        <div id="admin-announce-status" style="margin-top:12px;font-size:12px;color:var(--text-tertiary)"></div>
      </div>`;
  }

  if(adminTab==='logs'){
    body.innerHTML='<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Ładowanie logów...</p>';
    const{data:logs}=await sb.from('admin_logs').select('*').order('created_at',{ascending:false}).limit(200);
    const clearBtnHtml=`<div style="padding:14px 20px;border-bottom:1px solid var(--border-soft);display:flex;justify-content:flex-end">
      <button onclick="clearAdminLogs()" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px">${statIconSvg(APP_ICON_PATHS.trash,14)} Wyczyść logi</button>
    </div>`;
    if(!logs||!logs.length){body.innerHTML=clearBtnHtml+'<p style="color:var(--text-tertiary);padding:30px 20px;text-align:center">Brak zapisanych akcji</p>';return;}
    const ACTION_ICONS={ban:APP_ICON_PATHS.block,unban:APP_ICON_PATHS.check,mute:APP_ICON_PATHS.muteIcon,unmute:APP_ICON_PATHS.volumeIcon,delete_video:APP_ICON_PATHS.trash,edit_video:APP_ICON_PATHS.pencil,delete_report:APP_ICON_PATHS.flag,rename_user:APP_ICON_PATHS.pencil,delete_announcement:APP_ICON_PATHS.megaphone};
    body.innerHTML=clearBtnHtml+logs.map(l=>`
      <div class="admin-row" style="align-items:flex-start">
        <div style="flex-shrink:0;color:var(--text-secondary)">${statIconSvg(ACTION_ICONS[l.action]||APP_ICON_PATHS.rules,18)}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;color:var(--text-primary)">${esc(l.details)}</div>
          <div style="font-size:11px;color:var(--text-tertiary);margin-top:2px">${new Date(l.created_at).toLocaleString(localeCode())}</div>
        </div>
      </div>`).join('');
  }
}

async function clearAdminLogs(){
  if(!await showConfirm('Wyczyścić logi?','Wszystkie zapisane akcje admina zostaną trwale usunięte. Tej operacji nie można cofnąć.'))return;
  const{error}=await sb.from('admin_logs').delete().not('id','is',null);
  if(error){toast('Błąd: '+error.message);return;}
  toast('Logi wyczyszczone 🗑');
  renderAdminPanel();
}

function renderAdminVideosList(){
  const body=document.getElementById('admin-panel-body');
  const q=(document.getElementById('admin-video-search')?.value||'').trim().toLowerCase();
  const emailOf=uid=>adminUsersCache.find(u=>u.id===uid)?.email||'';
  const filtered=q?videos.filter(v=>(v.title||'').toLowerCase().includes(q)||(getUserName(v)||'').toLowerCase().includes(q)||emailOf(v.user_id).toLowerCase().includes(q)):videos;
  const listHtml=!filtered.length
    ?`<p style="color:var(--text-tertiary);padding:20px;text-align:center">${q?'Brak wyników dla "'+esc(q)+'"':'Brak filmów'}</p>`
    :filtered.map(v=>`
      <div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--border-soft)">
        <div style="width:64px;height:38px;background:var(--bg-card);border-radius:6px;overflow:hidden;flex-shrink:0">${thumbFor(v)?`<img src="${esc(thumbFor(v))}" style="width:100%;height:100%;object-fit:cover">`:''}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.title)}</div>
          <div style="font-size:11px;color:var(--text-tertiary)">${esc(getUserName(v))} · ${esc(emailOf(v.user_id))}</div>
        </div>
        <button onclick="closeAdminPanel();openEditModal(${v.id})" style="background:#142a3a;border:1px solid #1f4a5c;color:#7fd3ff;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.pencil,14)} Edytuj</button>
        <button onclick="adminDeleteVideo(${v.id})" style="background:#3a1414;border:1px solid #5c1f1f;color:#ff6b6b;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0;display:inline-flex;align-items:center;gap:5px">${statIconSvg(APP_ICON_PATHS.trash,14)} Usuń</button>
      </div>`).join('');
  body.innerHTML=`
    <div style="padding:12px 14px;position:sticky;top:0;background:var(--bg-panel);z-index:5">
      <input id="admin-video-search" type="text" placeholder="Szukaj po tytule, autorze lub e-mailu..." value="${esc(q)}" oninput="renderAdminVideosList()" style="width:100%;background:var(--bg-sunken);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);padding:10px 14px;font-size:13px;outline:none">
    </div>
    <div>${listHtml}</div>`;
  const inp=document.getElementById('admin-video-search');
  if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}
}

function toggleAnnPollFields(){
  const on=document.getElementById('ann-poll-toggle').checked;
  document.getElementById('ann-poll-fields').style.display=on?'block':'none';
  const list=document.getElementById('ann-poll-options-list');
  if(on&&!list.children.length){addAnnPollOption();addAnnPollOption();}
}

function addAnnPollOption(){
  const list=document.getElementById('ann-poll-options-list');
  if(list.children.length>=4){toast('Maksymalnie 4 opcje');return;}
  const idx=list.children.length;
  const row=document.createElement('div');
  row.style.cssText='display:flex;gap:6px;margin-bottom:8px;align-items:center';
  row.innerHTML=`<input class="ann-poll-opt-inp" placeholder="Opcja ${idx+1}" style="flex:1;background:var(--bg-sunken);border:1px solid var(--border);border-radius:8px;color:var(--text-primary);padding:8px 12px;font-size:13px;outline:none">
    <button type="button" onclick="this.parentElement.remove()" style="background:none;border:none;color:var(--text-tertiary);cursor:pointer;font-size:16px">✕</button>`;
  list.appendChild(row);
  if(list.children.length>=4)document.getElementById('ann-poll-add-btn').style.display='none';
}

function resetAnnPollForm(){
  document.getElementById('ann-poll-toggle').checked=false;
  document.getElementById('ann-poll-fields').style.display='none';
  document.getElementById('ann-poll-question').value='';
  document.getElementById('ann-poll-options-list').innerHTML='';
  document.getElementById('ann-poll-add-btn').style.display='block';
}

let annImgFile=null;
function previewAnnImg(input){
  annImgFile=input.files[0]||null;
  const wrap=document.getElementById('ann-img-preview');
  if(!annImgFile){wrap.style.display='none';return;}
  document.getElementById('ann-img-preview-img').src=URL.createObjectURL(annImgFile);
  wrap.style.display='block';
}
function removeAnnImg(){
  annImgFile=null;
  document.getElementById('ann-img-inp').value='';
  document.getElementById('ann-img-preview').style.display='none';
}

async function sendAnnouncement(){
  if(!isAdmin())return;
  const text=document.getElementById('admin-announce-text').value.trim();
  const pollOn=document.getElementById('ann-poll-toggle').checked;
  let poll=null;
  if(pollOn){
    const question=document.getElementById('ann-poll-question').value.trim();
    const opts=[...document.querySelectorAll('.ann-poll-opt-inp')].map(i=>i.value.trim()).filter(Boolean);
    if(!question){toast('Wpisz pytanie ankiety!');return;}
    if(opts.length<2){toast('Dodaj przynajmniej 2 opcje!');return;}
    poll={question,options:opts.map(t=>({text:t,votes:0})),voters:{}};
  }
  if(!text&&!poll&&!annImgFile){toast('Napisz treść ogłoszenia lub dodaj ankietę/zdjęcie');return;}
  if(!await showConfirm('Wysłać ogłoszenie?','Wiadomość trafi do WSZYSTKICH zarejestrowanych użytkowników.','Wyślij'))return;
  const btn=document.getElementById('admin-announce-btn');
  const status=document.getElementById('admin-announce-status');
  btn.disabled=true;btn.style.opacity='.6';document.getElementById('admin-announce-btn-label').textContent='Wysyłanie...';
  status.textContent='Zbieranie listy użytkowników...';

  let image='';
  if(annImgFile)image=await readFileAsDataUrl(annImgFile);

  status.textContent='Publikowanie ogłoszenia...';
  await sb.from('announcements').insert([{message:text,created_by:currentUser.id,poll,image}]);
  removeAnnImg();

  const userIds=new Set();
  const{data:profs}=await sb.from('profiles').select('id');
  if(profs)profs.forEach(p=>{if(p.id)userIds.add(p.id);});
  videos.forEach(v=>{if(v.user_id)userIds.add(v.user_id);});
  userIds.delete(currentUser.id);

  if(!userIds.size){
    status.textContent='Brak użytkowników do wysłania.';
    btn.disabled=false;btn.style.opacity='1';document.getElementById('admin-announce-btn-label').textContent='Wyślij do wszystkich';
    return;
  }

  const notifs=[...userIds].map(uid=>({
    user_id:uid,
    message:`<b>Ogłoszenie:</b> ${esc(text||poll.question)}`,
    avatar:'',
    sender_id:currentUser.id
  }));
  status.textContent=`Wysyłanie do ${notifs.length} użytkowników...`;
  const{error}=await sb.from('notifications').insert(notifs);
  if(error){
    status.textContent='Błąd: '+error.message;
  } else {
    status.textContent=`✅ Wysłano do ${notifs.length} użytkowników!`;
    document.getElementById('admin-announce-text').value='';
    resetAnnPollForm();
    toast('Ogłoszenie wysłane!');
  }
  btn.disabled=false;btn.style.opacity='1';document.getElementById('admin-announce-btn-label').textContent='Wyślij do wszystkich';
}

async function deleteReport(id){
  if(!isAdmin())return;
  if(!await showConfirm('Usunąć to zgłoszenie?','Zniknie z listy zgłoszeń.'))return;
  const{error}=await sb.from('reports').delete().eq('id',id);
  if(error){toast('Błąd: '+error.message);return;}
  logAdminAction('delete_report',`Usunięto zgłoszenie #${id}`);
  renderAdminPanel();
  toast('Zgłoszenie usunięte 🗑');
}

async function adminDeleteVideo(id){
  if(!isAdmin())return;
  if(!await showConfirm('Usunąć ten film?','Usuwasz go jako administrator. Tej czynności nie można cofnąć.'))return;
  const v=videos.find(x=>x.id===id);
  logAdminAction('delete_video',`Usunięto film "${v?.title||id}" (autor: ${getUserName(v)||'?'})`);
  await deleteVideo(id);
  renderAdminPanel();
  toast('Film usunięty przez administratora 🛡');
}

function toggleAdminBanMenu(userId,btnEl){
  const existing=document.getElementById('admin-ban-menu');
  if(existing){existing.remove();if(existing.dataset.user===userId)return;}
  const rect=btnEl.getBoundingClientRect();
  const menu=document.createElement('div');
  menu.id='admin-ban-menu';
  menu.dataset.user=userId;
  menu.style.cssText=`position:fixed;top:${rect.bottom+4}px;left:${Math.min(rect.left,window.innerWidth-190)}px;background:var(--bg-panel);border:1px solid var(--border);border-radius:10px;min-width:170px;z-index:2000;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.5)`;
  menu.innerHTML=`
    <div onclick="adminBanUser('${jsesc(userId)}',1/60)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">1 minuta</div>
    <div onclick="adminBanUser('${jsesc(userId)}',24)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">24 godziny</div>
    <div onclick="adminBanUser('${jsesc(userId)}',168)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">7 dni</div>
    <div onclick="adminBanUser('${jsesc(userId)}',240)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">10 dni</div>
    <div onclick="adminBanUser('${jsesc(userId)}',720)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">30 dni</div>
    <div onclick="adminBanUser('${jsesc(userId)}',43800)" style="padding:11px 16px;cursor:pointer;font-size:13px" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">5 lat</div>
    <div onclick="adminBanUser('${jsesc(userId)}',null)" style="padding:11px 16px;cursor:pointer;font-size:13px;color:#ff6b6b" onmouseover="this.style.background='var(--border)'" onmouseout="this.style.background='none'">Na zawsze</div>
  `;
  document.body.appendChild(menu);
  setTimeout(()=>{
    document.addEventListener('click',function closeIt(e){
      if(!menu.contains(e.target)&&e.target!==btnEl){menu.remove();document.removeEventListener('click',closeIt);}
    });
  },0);
}

async function adminBanUser(userId,hours){
  if(!isAdmin())return;
  if(userId===currentUser.id){toast('Nie możesz zbanować samego siebie! 😅');return;}
  const expires_at=hours?new Date(Date.now()+hours*3600*1000).toISOString():null;
  await sb.from('banned_users').delete().eq('user_id',userId);
  await sb.from('banned_users').insert([{user_id:userId,expires_at,banned_by:currentUser.id}]);
  const targetEmail=adminUsersCache.find(u=>u.id===userId)?.email||userId;
  await purgeUserTraces(userId,targetEmail);
  logAdminAction('ban',`Zbanowano ${targetEmail} na ${formatBanDuration(hours)} (dane wyczyszczone)`);
  const menu=document.getElementById('admin-ban-menu');
  if(menu)menu.remove();
  renderAdminPanel();
  toast('Użytkownik zablokowany 🚫');
}

function formatBanDuration(hours){
  if(!hours)return'zawsze';
  if(hours<1)return Math.round(hours*60)+' min';
  if(hours<24)return hours+'h';
  if(hours<24*365)return Math.round(hours/24)+' dni';
  return Math.round(hours/(24*365))+' lat';
}

// Usuwa ślady zbanowanego użytkownika: jego komentarze (filmy/posty/ogłoszenia) i powiadomienia
async function purgeUserTraces(userId,email){
  const isHim=c=>c&&((c.user_id&&c.user_id===userId)||(c.user_email&&email&&c.user_email===email)||(c.email&&email&&c.email===email));
  // 1) komentarze pod filmami (+ odpowiedzi)
  for(const v of videos){
    if(!Array.isArray(v.comments)||!v.comments.length)continue;
    let changed=false;
    const cleaned=v.comments.filter(c=>{
      if(isHim(c)){changed=true;return false;}
      return true;
    }).map(c=>{
      if(Array.isArray(c.replies)&&c.replies.some(isHim)){
        changed=true;
        return{...c,replies:c.replies.filter(r=>!isHim(r))};
      }
      return c;
    });
    if(changed){
      await updateVideo(v.id,{comments:cleaned});
      v.comments=cleaned;
    }
  }
  // 2) komentarze pod postami
  const{data:allPosts}=await sb.from('posts').select('id,comments');
  if(allPosts){
    for(const p of allPosts){
      if(!Array.isArray(p.comments)||!p.comments.length)continue;
      if(p.comments.some(isHim)){
        const cleaned=p.comments.filter(c=>!isHim(c));
        await sb.from('posts').update({comments:cleaned}).eq('id',p.id);
      }
    }
  }
  // 3) komentarze pod ogłoszeniami
  const{data:allAnn}=await sb.from('announcements').select('id,comments');
  if(allAnn){
    for(const a of allAnn){
      if(!Array.isArray(a.comments)||!a.comments.length)continue;
      if(a.comments.some(isHim)){
        const cleaned=a.comments.filter(c=>!isHim(c));
        await sb.from('announcements').update({comments:cleaned}).eq('id',a.id);
      }
    }
  }
  // 4) powiadomienia (otrzymane i wysłane przez niego)
  await sb.from('notifications').delete().eq('user_id',userId);
  await sb.from('notifications').delete().eq('sender_id',userId);
}

async function adminUnbanUser(userId){
  if(!isAdmin())return;
  await sb.from('banned_users').delete().eq('user_id',userId);
  const targetEmail=adminUsersCache.find(u=>u.id===userId)?.email||userId;
  logAdminAction('unban',`Odbanowano ${targetEmail}`);
  renderAdminPanel();
  toast('Użytkownik odblokowany ✅');
}

// ── MODERACJA: lista zbanowanych i wyciszonych ───────────────────────────
async function renderModerationList(){
  const body=document.getElementById('admin-panel-body');
  body.innerHTML='<p style="color:var(--text-tertiary);padding:20px;text-align:center">Ładowanie...</p>';
  const[{data:bans},{data:mutes},{data:profs},{data:emRows}]=await Promise.all([
    sb.from('banned_users').select('*').order('created_at',{ascending:false}),
    sb.from('muted_users').select('*').order('created_at',{ascending:false}),
    sb.from('profiles').select('id,name,avatar'),
    sb.rpc('admin_list_profile_emails')
  ]);
  const profMap={};(profs||[]).forEach(p=>{profMap[p.id]=p;});
  const emMap={};(emRows||[]).forEach(r=>{emMap[r.id]=r.email;});
  const activeBans=(bans||[]).filter(b=>!b.expires_at||new Date(b.expires_at)>new Date());
  const activeMutes=(mutes||[]).filter(m=>!m.expires_at||new Date(m.expires_at)>new Date());
  const fmtExp=exp=>exp?`do ${new Date(exp).toLocaleString('pl-PL',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}`:'na zawsze';
  const rowHtml=(entry,type)=>{
    const p=profMap[entry.user_id]||{};
    const name=p.name||'Użytkownik';
    const email=emMap[entry.user_id]||'';
    const avatarHtml=p.avatar?`<img src="${esc(p.avatar)}" style="width:30px;height:30px;border-radius:50%;object-fit:cover;flex-shrink:0">`:`<div style="width:30px;height:30px;border-radius:50%;background:#cc0000;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;flex-shrink:0">${esc((name||'?')[0].toUpperCase())}</div>`;
    const action=type==='ban'?`adminUnbanUser('${jsesc(entry.user_id)}')`:`unmuteUser('${jsesc(entry.user_id)}')`;
    const btnLabel=type==='ban'?'Odblokuj':'🔊 Odcisz';
    return`<div class="admin-row" style="display:flex;align-items:center;gap:10px;padding:10px 20px">
      ${avatarHtml}
      <div style="flex:1;min-width:0">
        <div style="font-size:13px;font-weight:600">${esc(name)}</div>
        <div style="font-size:11px;color:var(--text-tertiary)">${esc(email)} · ${fmtExp(entry.expires_at)}</div>
      </div>
      <button onclick="${action}" style="background:#14301a;border:1px solid #1f5c2a;color:#7fe08a;padding:6px 12px;border-radius:8px;cursor:pointer;font-size:12px;flex-shrink:0">${btnLabel}</button>
    </div>`;
  };
  body.innerHTML=`
    <div style="padding:10px 20px 4px;font-size:11px;font-weight:700;color:var(--text-tertiary);text-transform:uppercase">Zbanowani (${activeBans.length})</div>
    ${activeBans.length?activeBans.map(b=>rowHtml(b,'ban')).join(''):'<p style="color:var(--text-tertiary);padding:10px 20px">Brak zbanowanych.</p>'}
    <div style="padding:16px 20px 4px;font-size:11px;font-weight:700;color:var(--text-tertiary);text-transform:uppercase">Wyciszeni (${activeMutes.length})</div>
    ${activeMutes.length?activeMutes.map(m=>rowHtml(m,'mute')).join(''):'<p style="color:var(--text-tertiary);padding:10px 20px">Brak wyciszonych.</p>'}
  `;
}


// ── OBECNOŚĆ (kto jest online) - Supabase Realtime Presence ─────────────
let presenceChannel=null;
let onlineUsersState={};

function subscribePresence(){
  unsubscribePresence();
  if(!currentUser)return;
  presenceChannel=sb.channel('online-users',{config:{presence:{key:currentUser.id}}});
  presenceChannel
    .on('presence',{event:'sync'},()=>{
      onlineUsersState=presenceChannel.presenceState();
      const modalOpen=document.getElementById('admin-panel-modal')?.classList.contains('open');
      if(modalOpen&&adminTab==='online')renderAdminPanel();
    })
    .subscribe(async status=>{
      if(status==='SUBSCRIBED'){
        await presenceChannel.track({
          name:getMyDisplayName(),
          email:currentUser.email||'',
          avatar:currentUser.user_metadata?.avatar_url||'',
          online_at:new Date().toISOString()
        });
      }
    });
}

function unsubscribePresence(){
  if(presenceChannel){sb.removeChannel(presenceChannel);presenceChannel=null;}
  onlineUsersState={};
}

function handleMessageRealtimeEvent(payload){
  const row=payload.new||payload.old;
  if(row&&currentConvId&&row.conv_id===currentConvId)loadMessages();
  if(document.getElementById('messages-page')?.classList.contains('open'))loadConvList();
}

function handleNotificationRealtimeEvent(){
  loadNotifications().then(()=>{
    if(document.getElementById('notif-dropdown')?.classList.contains('open'))renderNotifications();
  });
}

function getConvId(uid1,uid2){return [uid1,uid2].sort().join('_');}

