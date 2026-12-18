(() => {
  "use strict";

  const progressKey = "typero.progress.v1";
  const garageKey = "typero.garage.v1";
  const statsKey = "typero.stats.v1";
  const signedKeys = new Set([progressKey, garageKey, statsKey, "typero.telemetry.v1", "typero.course.v1", "typero.moderation.v1", "typero.blocklist.v1"]);
  const memory = new Map();
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return memory.get(key) ?? fallback;
      if (signedKeys.has(key) && window.TyperoAntiCheat && !window.TyperoAntiCheat.verifyStorageRaw(key, raw)) {
        return memory.get(key) ?? fallback;
      }
      const parsed = JSON.parse(raw);
      if (key === progressKey && parsed && typeof parsed === "object") {
        const cap = window.TyperoAntiCheat?.MAX_NET_WPM ?? 450;
        const peak = Number(parsed.peak) || 0;
        return { ...parsed, peak: peak > cap || peak < 0 ? 0 : peak };
      }
      return parsed ?? memory.get(key) ?? fallback;
    }
    catch { return memory.get(key) ?? fallback; }
  }
  function write(key, value) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (signedKeys.has(key)) window.TyperoAntiCheat?.signStorage(key, value);
    } catch {}
    window.dispatchEvent(new CustomEvent("typero:save", { detail: key }));
  }
  const dateKey = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
  const registry = [
    { id:"classic", group:"car", label:"Classic Yellow", color:"#facc15", rule:"Always unlocked", meets:()=>true },
    { id:"cyber", group:"car", label:"Cyber Emerald", color:"#22c55e", rule:"Reach 60 WPM", meets:s=>s.peak>=60 },
    { id:"crimson", group:"car", label:"Crimson Carbon", color:"#ef4444", rule:"Win a Lethal race", meets:s=>s.wins>=1 },
    { id:"plasma", group:"car", label:"Plasma Violet", color:"#a78bfa", rule:"Reach 80 WPM", meets:s=>s.peak>=80 },
    { id:"gold", group:"car", label:"Liquid Gold", color:"#ffdb6a", rule:"Reach 100 WPM or a 7-day streak", meets:s=>s.peak>=100||s.bestStreak>=7 },
    { id:"ion", group:"trail", label:"Ion Trail", color:"#5eead4", rule:"Reach 60 WPM", meets:s=>s.peak>=60 },
    { id:"neon", group:"trail", label:"Neon Violet Trail", color:"#c084fc", rule:"Reach 80 WPM", meets:s=>s.peak>=80 },
    { id:"holo", group:"hand", label:"Holo Cyan", color:"#48dff7", rule:"Reach 60 WPM", meets:s=>s.peak>=60 },
    { id:"obsidian", group:"hand", label:"Obsidian Glass", color:"#8993ae", rule:"Reach 80 WPM", meets:s=>s.peak>=80 }
  ];
  function streakEnding(days, date) {
    const cursor = new Date(date);
    cursor.setHours(12, 0, 0, 0);
    let streak = 0;
    while (days.has(dateKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }
  function getStats() {
    const saved = read(progressKey, {});
    const days = new Set(Array.isArray(saved.days) ? saved.days : []);
    const now = new Date();
    now.setHours(12, 0, 0, 0);
    if (!days.has(dateKey(now))) now.setDate(now.getDate() - 1);
    const streak = streakEnding(days, now);
    return { streak, bestStreak: Math.max(streak, saved.bestStreak || 0), peak: saved.peak || 0,
      wins: Object.values(saved.wins || {}).filter(value=>value>0).length };
  }
  function record(result) {
    const mod = window.TyperoAntiCheat?.readModeration?.();
    if (!result || result.invalidated || mod?.banned || (window.TyperoAntiCheat && !window.TyperoAntiCheat.isPlausibleScore(result.wpm, result.rawWpm, result.accuracy))) {
      return {...result, pb: false, streak: getStats().streak};
    }
    const saved = read(progressKey, {});
    const today = new Date();
    const days = new Set(Array.isArray(saved.days) ? saved.days : []);
    days.add(dateKey(today));
    const pb = result.wpm > (saved.peak || 0);
    const peak = Math.max(saved.peak || 0, Number(result.wpm) || 0);
    write(progressKey, {...saved, peak, days:[...days], wins:saved.wins || {},
      bestStreak:Math.max(saved.bestStreak || 0, streakEnding(days, today))});
    return {...result, pb, streak:getStats().streak};
  }
  function lethalWin(id, winner) {
    if (window.TyperoAntiCheat?.readModeration?.().banned) return;
    const saved = read(progressKey, {});
    const wins = {...saved.wins};
    if ((wins[id]>0)===winner) return;
    wins[id] = winner ? Date.now() : -Date.now();
    write(progressKey, {...saved, wins});
  }
  function selected(group) {
    const value = read(garageKey, {})[group];
    const stats = getStats();
    return registry.find(item => item.id === value && item.group === group && item.meets(stats)) ??
      (group === "car" ? registry[0] : null);
  }
  function equip(group, id) {
    if (id && !registry.some(item => item.group === group && item.id === id && item.meets(getStats()))) return;
    if (group === "hand" && id) {
      try { localStorage.setItem("typero.handStyle", "glass"); } catch {}
    }
    write(garageKey, {...read(garageKey, {}), [group]:id});
  }
  function start(mode) {
    const saved = read(statsKey, {});
    const counts = { ...(saved.byMode || {}) };
    if (mode) counts[mode] = (counts[mode] || 0) + 1;
    write(statsKey, {
      ...saved,
      joinedAt: saved.joinedAt || Date.now(),
      started: (saved.started || 0) + 1,
      byMode: counts,
    });
  }
  window.TyperoProgress = { read, write, start, record, lethalWin, getStats, selected, equip, registry, dateKey };
})();
