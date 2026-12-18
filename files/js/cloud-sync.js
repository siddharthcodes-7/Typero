(() => {
  "use strict";
  const store = window.TyperoProgress;
  const config = window.TYPERO_SUPABASE || {};
  const profileKey = "typero.profile.v1";
  const courseKey = "typero.course.v1";
  const modKey = "typero.moderation.v1";
  const blockKey = "typero.blocklist.v1";
  const savedKeys = [profileKey,"typero.progress.v1",courseKey,"typero.telemetry.v1",modKey,blockKey];
  const tokenKey = "typero.cloud.session";
  const pendingKey = "typero.cloud.outbox";
  let session, syncTimer, refreshPromise, syncPromise;
  let status = "";
  let root = "";
  let anonKey = "";
  try {
    const url = new URL(config.url);
    const key = String(config.anonKey || "").trim();
    const payload = key.split(".")[1];
    let role;
    if (payload) role = JSON.parse(atob(payload.replace(/-/g,"+").replace(/_/g,"/"))).role;
    if ((url.protocol === "https:" || (url.protocol === "http:" && ["localhost","127.0.0.1"].includes(url.hostname))) &&
        !url.username && !url.password && key && !key.startsWith("sb_secret_") && role !== "service_role") {
      root = url.origin;
      anonKey = key;
    }
  } catch {}
  const configured = Boolean(root);
  let device = store.read("typero.cloud.device","");
  function setStatus(text) {
    status = text;
    const notice = document.getElementById("typero-cloud-status");
    if (notice) notice.textContent = text;
  }
  function identifier() {
    return Array.from(crypto.getRandomValues(new Uint8Array(24)), b=>b.toString(16).padStart(2,"0")).join("");
  }
  async function api(path, {body,method="GET",token,headers={},ignoreDuplicate=false}={}) {
    const response = await fetch(root+path,{
      method, headers:{apikey:anonKey,...(token?{Authorization:"Bearer "+token}:{}),
        ...(body?{"Content-Type":"application/json"}:{}),...headers},
      ...(body?{body:JSON.stringify(body)}:{}), signal:AbortSignal.timeout(10000)
    });
    const text = await response.text();
    if (!response.ok) {
      if(ignoreDuplicate&&response.status===409&&JSON.parse(text).code==="23505")return null;
      throw new Error("Cloud request returned " + response.status);
    }
    return text ? JSON.parse(text) : null;
  }
  function saveSession(data) {
    if (!data?.access_token || !data?.refresh_token || !data?.user?.id) throw new Error("Sign-in did not return a session.");
    session = {...data, expires:Date.now() + (data.expires_in || 3600) * 1000};
    sessionStorage.setItem(tokenKey, JSON.stringify(session));
  }
  async function token() {
    if (!session) return null;
    if (session.expires > Date.now() + 60000) return session.access_token;
    if (!refreshPromise) {
      const refresh = session.refresh_token;
      refreshPromise = api("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:{refresh_token:refresh}})
        .then(data=>{ if (session?.refresh_token===refresh) saveSession(data); return session?.access_token ?? null; })
        .finally(()=>{refreshPromise=null;});
    }
    return refreshPromise;
  }
  async function signIn(provider) {
    const verifier = identifier() + identifier();
    const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
    const challenge = btoa(String.fromCharCode(...new Uint8Array(hash))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
    const redirect = new URL(location.href);
    redirect.searchParams.delete("code");redirect.hash="";
    sessionStorage.setItem("typero.cloud.verifier",verifier);
    const url=new URL(root+"/auth/v1/authorize");
    for(const [key,value] of Object.entries({provider,redirect_to:redirect.href,code_challenge:challenge,code_challenge_method:"s256"})) {
      url.searchParams.set(key,value);
    }
    location.assign(url.href);
  }
  function sortUnion(a,b,limit) {
    return [...new Map([...a,...b].filter(row=>row?.id).map(row=>[row.id,row])).values()]
      .sort((x,y)=>(y.date||y.time||0)-(x.date||x.time||0)).slice(0,limit);
  }
  function merge(key, local, incoming) {
    if (!incoming || typeof incoming!=="object") return local;
    if (key === modKey) {
      const banned = Boolean(local?.banned || incoming?.banned);
      const logs = [...(local?.anticheatStrikes?.logs || []), ...(incoming?.anticheatStrikes?.logs || [])]
        .filter((e, idx, arr) => e && arr.findIndex(x => x?.timestamp === e.timestamp && x?.reason === e.reason) === idx)
        .slice(-50);
      return {
        banned,
        banReason: banned ? (local?.banReason || incoming?.banReason) : undefined,
        bannedAt: banned ? (local?.bannedAt || incoming?.bannedAt) : undefined,
        lbOptOut: Boolean(local?.lbOptOut || incoming?.lbOptOut),
        anticheatStrikes: {
          count: Math.max(Number(local?.anticheatStrikes?.count) || 0, Number(incoming?.anticheatStrikes?.count) || 0),
          lastStrikeAt: Math.max(Number(local?.anticheatStrikes?.lastStrikeAt) || 0, Number(incoming?.anticheatStrikes?.lastStrikeAt) || 0),
          logs,
        },
      };
    }
    if (key === blockKey) {
      const map = new Map();
      for (const row of [...(Array.isArray(local) ? local : []), ...(Array.isArray(incoming) ? incoming : [])]) {
        if (row?.hash && !map.has(row.hash)) map.set(row.hash, row);
      }
      return Array.from(map.values());
    }
    if (key === profileKey) {
      if (store.read(modKey, {}).banned) return local;
      return /^[A-Za-z0-9._-]{2,24}$/.test(incoming.name || "") &&
        Number.isFinite(incoming.updatedAt) && incoming.updatedAt >= (local.updatedAt || 0) ? incoming : local;
    }
    if (key === "typero.telemetry.v1") {
      const check = window.TyperoAntiCheat?.isPlausibleScore;
      const cleanLocal = (local.runs||[]).filter(r => !check || check(r?.wpm, r?.rawWpm, r?.accuracy));
      const cleanIncoming = (incoming.runs||[]).filter(r => !check || check(r?.wpm, r?.rawWpm, r?.accuracy));
      return {runs:sortUnion(cleanLocal,cleanIncoming,240)};
    }
    if (key === "typero.progress.v1") {
      const cap = window.TyperoAntiCheat?.MAX_NET_WPM ?? 450;
      const wins={...local.wins};
      for(const [id,value] of Object.entries(incoming.wins||{})) {
        if(Math.abs(value)>Math.abs(wins[id]||0))wins[id]=value;
      }
      const peakIn = Math.min(cap, Math.max(0, Number(incoming.peak)||0));
      const peakLocal = Math.min(cap, Math.max(0, Number(local.peak)||0));
      return { days:[...new Set([...(local.days||[]),...(incoming.days||[])])].sort(),
        peak:Math.max(peakLocal,peakIn),bestStreak:Math.max(local.bestStreak||0,incoming.bestStreak||0),
        wins };
    }
    const combined={...local};
    for(const [id,unit] of Object.entries(incoming)) {
      if(!/^a[1-3]u(?:[1-9]|1[0-3])$/.test(id) || !unit || typeof unit!=="object") continue;
      const current=combined[id]||{};
      const legacyCount = value => value.legacyCompleted ?? (value.attempts?.length ? 0 : value.completed || 0);
      const legacyCompleted = Math.min(15, Math.max(0, Math.floor(Math.max(legacyCount(current), legacyCount(unit)) || 0)));
      const attempts = sortUnion(current.attempts||[],unit.attempts||[],Infinity);
      const completedTasks = new Set(attempts.map(attempt => attempt.task).filter(task =>
        Number.isInteger(task) && task >= legacyCompleted && task < 15));
      combined[id] = { completed: legacyCompleted + completedTasks.size, best: Math.max(current.best || 0, unit.best || 0),
        legacyCompleted, attempts };
    }
    return combined;
  }
  async function flushScores(access,owner) {
    const mod = window.TyperoAntiCheat?.readModeration?.();
    if (mod?.banned || mod?.lbOptOut) return;
    while (session?.user?.id === owner) {
      const pending=store.read(pendingKey,[]).find(score=>score.user_id===owner);
      if(!pending)return;
      await api("/rest/v1/typero_scores",{method:"POST",token:access,
        body:pending,ignoreDuplicate:true,headers:{Prefer:"return=minimal"}});
      store.write(pendingKey,store.read(pendingKey,[]).filter(score=>score.run_id!==pending.run_id||score.user_id!==owner));
    }
  }
  function sync() {
    if (!configured || !session) return Promise.resolve(false);
    if (!syncPromise) syncPromise=(async()=>{
      setStatus("Syncing…");
      const owner=session.user.id, access=await token();
      if (!access || session?.user?.id!==owner) return false;
      const rows=await api("/rest/v1/typero_saves?select=state,display_name&user_id=eq."+encodeURIComponent(owner),{token:access});
      if (session?.user?.id!==owner) return false;
      const state={};
      const localName=(localStorage.getItem("typero.username")||"driver").trim().slice(0,24);
      for (const key of savedKeys) {
        const mergeLocal = () => {
          const local=store.read(key,key===profileKey?{name:localName,updatedAt:0}:{});
          const next=(rows||[]).reduce((value,row)=>merge(key,value,row.state?.[key]),local);
          state[key]=next;
          if(key===profileKey&&next.name!==localName&&!store.read(modKey,{}).banned&&!window.TyperoAntiCheat?.isIdentifierBlocklisted?.(next.name)){
            localStorage.setItem("typero.username",next.name);
          }
          if (JSON.stringify(state[key])!==JSON.stringify(local)) store.write(key,state[key]);
        };
        if (key === courseKey && navigator.locks) await navigator.locks.request(courseKey, mergeLocal).catch(mergeLocal);
        else mergeLocal();
      }
      if(!device){device=identifier();store.write("typero.cloud.device",device);}
      await api("/rest/v1/typero_saves?on_conflict=user_id,device",{method:"POST",token:access,
        body:{user_id:owner,device,state,display_name:state[profileKey].name},headers:{Prefer:"resolution=merge-duplicates,return=minimal"}});
      await flushScores(access,owner);
      setStatus("Synced to your account.");
      window.dispatchEvent(new Event("typero:cloud-synced"));
      return true;
    })().catch(()=>{setStatus("Sync unavailable. Your progress is saved on this browser.");return false;})
      .finally(()=>{syncPromise=null;});
    return syncPromise;
  }
  function queueSync() {
    if (!session) return;
    clearTimeout(syncTimer);
    syncTimer=setTimeout(async()=>{
      if(syncPromise)await syncPromise;
      await sync();
    },500);
  }
  function submitScore(result) {
    if(!configured||!session||!result?.id||!Number.isFinite(result.wpm)||result.invalidated)return;
    const mod = window.TyperoAntiCheat?.readModeration?.();
    if (mod?.banned || mod?.lbOptOut || (window.TyperoAntiCheat && !window.TyperoAntiCheat.isLeaderboardEligible?.())) return;
    if(window.TyperoAntiCheat && !window.TyperoAntiCheat.isPlausibleScore(result.wpm, result.rawWpm, result.accuracy))return;
    const cap=window.TyperoAntiCheat?.MAX_NET_WPM ?? 450;
    const name=(localStorage.getItem("typero.username")||"driver").trim().slice(0,24);
    const row={user_id:session.user.id,run_id:String(result.id),display_name:name,
      wpm:Math.min(cap,Math.max(0,Math.round(result.wpm))),
      accuracy:Math.min(100,Math.max(0,Math.round(result.accuracy))),mode:String(result.mode).slice(0,60)};
    store.write(pendingKey,[...store.read(pendingKey,[]).filter(score=>score.run_id!==row.run_id||score.user_id!==row.user_id),row].slice(-120));
    queueSync();
  }
  async function leaderboard(daily) {
    if (!configured) return null;
    const day=new Date();
    day.setUTCHours(0,0,0,0);
    const query=new URLSearchParams({select:"display_name,wpm,accuracy,mode",order:"wpm.desc,accuracy.desc,created_at.asc",limit:"12"});
    if(daily)query.set("created_at","gte."+day.toISOString());
    return api("/rest/v1/typero_scores?"+query.toString()).catch(()=>null);
  }
  function room(code, received, connected) {
    if (!configured || !/^[A-Z]{4}$/.test(code)) return null;
    let socket, heartbeat, ready=false, ref=0;
    const topic="realtime:typero-room-"+code, joinRef="1";
    const url=new URL(root+"/realtime/v1/websocket");
    url.protocol=url.protocol==="https:"?"wss:":"ws:";
    url.searchParams.set("apikey",anonKey);
    url.searchParams.set("vsn","1.0.0");
    try { socket=new WebSocket(url); } catch { return null; }
    const send=(event,payload,destination=topic)=>{
      if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({
        event,payload,topic:destination,ref:String(++ref),join_ref:destination===topic?joinRef:null
      }));
    };
    socket.addEventListener("open",()=>{
      send("phx_join",{config:{broadcast:{ack:false,self:false},private:false},...(session?.access_token?{access_token:session.access_token}:{})});
      heartbeat=setInterval(()=>send("heartbeat",{},"phoenix"),20000);
    });
    socket.addEventListener("message",event=>{
      if(typeof event.data!=="string"||event.data.length>16000)return;
      try {
        const message=JSON.parse(event.data);
        if(message.topic!==topic)return;
        if(message.event==="phx_reply"&&message.ref===joinRef) {
          ready=message.payload?.status==="ok";
          if(ready)connected?.();
        }
        if(message.event==="broadcast"&&message.payload?.event==="race")received(message.payload.payload);
      } catch {}
    });
    socket.addEventListener("close",()=>{ready=false;clearInterval(heartbeat);});
    return {send(payload){if(ready)send("broadcast",{type:"broadcast",event:"race",payload});},
      close(){clearInterval(heartbeat);socket.close();}};
  }
  function mountAccount(dialog, edit) {
    const editButton = document.createElement("a");
    const mod = window.TyperoAntiCheat?.readModeration?.();
    editButton.className = "platform-button";
    if (mod?.banned) {
      editButton.setAttribute("aria-disabled", "true");
      editButton.tabIndex = -1;
      editButton.href = "#banned";
      editButton.addEventListener("click", event => {
        event.preventDefault();
        setStatus(window.TyperoAntiCheat?.BANNED_RESET_MESSAGE || "Banned users cannot reset their account");
      });
    } else {
      editButton.href = edit;
    }
    editButton.textContent = "Change username";
    const notice=document.createElement("p");
    notice.id="typero-cloud-status";notice.setAttribute("role","status");
    notice.textContent=status||(!configured?"Local profile. Cloud Sync is available when Supabase is configured.":"Sign in to sync your progress.");
    dialog.append(notice,editButton);
    if(!configured)return;
    const buttons=document.createElement("div");buttons.className="practice-toolbar";
    function action(label, handler) {
      const button=document.createElement("button");button.className="platform-button";button.type="button";button.textContent=label;
      button.addEventListener("click",()=>Promise.resolve().then(handler).catch(()=>setStatus("Cloud action unavailable. Try again later.")));
      buttons.append(button);
    }
    function render() {
      buttons.replaceChildren();
      if(session) {
        action("Sync now",sync);
        action("Sign out",()=>{
          session=null;sessionStorage.removeItem(tokenKey);render();setStatus("Signed out. Local progress is available.");
        });
      } else {
        action("Sign in with GitHub",()=>signIn("github"));
        action("Sign in with Google",()=>signIn("google"));
      }
    }
    dialog.append(buttons);
    render();
    window.addEventListener("typero:cloud-auth",render);
    return () => window.removeEventListener("typero:cloud-auth",render);
  }
  async function boot() {
    if(!configured)return;
    try {
      session=JSON.parse(sessionStorage.getItem(tokenKey)||"null");
      const url=new URL(location.href), code=url.searchParams.get("code"), verifier=sessionStorage.getItem("typero.cloud.verifier");
      if(code&&verifier) {
        sessionStorage.removeItem("typero.cloud.verifier");
        url.searchParams.delete("code");
        url.searchParams.delete("sb_flow_id");
        history.replaceState(history.state,"",url.href);
        saveSession(await api("/auth/v1/token?grant_type=pkce",{method:"POST",body:{auth_code:code,code_verifier:verifier}}));
      }
      window.dispatchEvent(new Event("typero:cloud-auth"));
      if(session) await sync();
    } catch { setStatus("Cloud sign-in could not finish. Local progress is available."); }
  }
  window.TyperoCloud={configured,room,submitScore,leaderboard,mountAccount,sync};
  window.addEventListener("typero:save",event=>{if(savedKeys.includes(event.detail))queueSync();});
  window.addEventListener("online",queueSync);
  boot();
})();
