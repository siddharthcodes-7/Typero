(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const input = $("race-input");
  const passage = $("race-passage");
  const caret = $("race-caret");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const lights = document.querySelector(".start-lights");
  const modeButtons = [...document.querySelectorAll("[data-race-mode]")];
  const language = $("race-language");
  const lethalToggle = $("raceLethalToggle");
  const scoreButtons = [...document.querySelectorAll("[data-race-scores]")];
  const themes = ["abyss", "paper"];
  const languages = ["Python", "JavaScript", "C++", "Java"];
  const typingHelp = "Use Enter for a new line.";
  const typoHelp = "Type the highlighted character or press Backspace.";
  const words = [
    "A good tool makes the next step clear.",
    "Put important details where people can see them cleanly.",
    "Steady rhythm beats a burst of speed followed by a pause.",
    "Slow down just enough to catch the wrong letter and recover.",
    "Clear code makes every promise visible to the next reader.",
    "A small function shows exactly what value can change next.",
    "Thoughtful tests explain why a result matters before refactoring.",
    "Rain tapped against the workshop window as the train pulled away.",
    "Inside, a warm lamp lit the desk beside a stack of notebooks.",
    "There was time for one calm lap before the evening lights dimmed.",
    "Start with a small experiment and write down what you expect.",
    "Change one variable at a time and watch how the numbers shift.",
    "Strong habits compound when every keystroke feels unhurried.",
    "Keep your eyes one word ahead so the fingers stay relaxed.",
    "Accuracy builds velocity naturally across long stretches of text.",
    "Finish cleanly through the final period without rushing the turn."
  ];
  const nitroFallback = {
    getNitroMatchmakingWpm(list, isGuest, def = 40) {
      const valid = (list || []).filter(n => Number.isFinite(n) && n > 0);
      if (!valid.length) return def;
      if (isGuest) return Math.max(10, Math.round(valid[valid.length - 1]));
      const slice = valid.slice(-10);
      return Math.max(10, Math.round(slice.reduce((s, n) => s + n, 0) / slice.length));
    },
    getNitroWpmZone: w => ({ min: 36, max: 40, label: Math.max(10, Math.round(w || 40)) + " WPM" }),
    getNitroTargetPassageChars: w => Math.min(480, Math.max(90, Math.round(((w || 40) * 5 / 60) * 30))),
    createNitroBots: (w, opts) => {
      const count = opts?.count ?? 4;
      const names = ["Apex Bot", "Turbo Bot", "Clutch Bot", "Rookie Bot"];
      const accs = [0.98, 0.96, 0.95, 0.93];
      return Array.from({ length: count }, (_, i) => ({
        id: "nt-" + (i + 1), name: names[i] || ("Bot " + (i + 1)), targetWpm: Math.max(10, w || 40),
        accuracyTarget: accs[i] ?? 0.95, charIndex: 0, charAccumulator: 0, stallRemainingSec: 0,
        progress: 0, liveWpm: 0, finishTimeMs: null, seed: (i + 1) * 17.13
      }));
    },
    stepNitroBots: bots => bots,
    rankNitroRacers: racers => [...racers].sort((a, b) =>
      (a.finishTimeMs ?? Infinity) - (b.finishTimeMs ?? Infinity) ||
      Number(Boolean(a.left)) - Number(Boolean(b.left)) ||
      (b.progress ?? 0) - (a.progress ?? 0) ||
      String(a.id || "").localeCompare(String(b.id || "")))
  };
  const nitro = () => window.TyperoNitroEngine || nitroFallback;
  const opponents = [
    ["kenji_dev", "🇯🇵"], ["lena.cpp", "🇩🇪"], ["mateus_js", "🇧🇷"], ["ada_lines", "🇬🇧"],
    ["mei_codes", "🇸🇬"], ["varun.dev", "🇮🇳"], ["sofie_keys", "🇸🇪"], ["noah.dev", "🇨🇦"]
  ];
  const carColors = ["#facc15", "#30d158", "#e63946", "#38bdf8", "#a855f7"];
  const historyKey = "typero.race.history";
  const protocol = "typero-race-v1";
  const maxRaceMs = 180_000;
  const handlePattern = /^[A-Za-z0-9._-]{2,24}$/;
  const idPattern = /^[a-f0-9]{24}$/;
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("");
  const id = uid();
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const unit = n => Number.isInteger(n) && n >= 0;
  const within = (n, max) => unit(n) && n <= max;
  const read = key => {
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, value); } catch {}
  };
  const username = () => {
    const name = (read("typero.username") || "").trim().replace(/^@+/, "");
    return handlePattern.test(name) ? name : "driver";
  };
  const boundedHandle = name => typeof name === "string" && handlePattern.test(name);
  const isId = value => typeof value === "string" && idPattern.test(value);
  const supportedMode = mode => mode === "words" || languages.includes(mode);
  const time = ms => {
    const seconds = Math.floor(Math.max(0, ms) / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };
  const ordinal = number => ["1st", "2nd", "3rd", "4th", "5th"][number - 1];
  const medal = ["🥇", "🥈", "🥉", "", ""];
  const wpm = (count, ms) => clamp(Math.round(count * 12_000 / Math.max(1000, ms)), 0, window.TyperoAntiCheat?.MAX_NET_WPM ?? 320);

  function buildLaneNode() {
    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text) node.textContent = text;
      return node;
    };
    const li = el("li", "race-lane");
    const head = el("header", "lane-head");
    const driver = el("div", "lane-driver");
    const laneNo = el("span", "lane-no");
    laneNo.setAttribute("aria-hidden", "true");
    driver.append(laneNo, el("span", "lane-name"), el("span", "lane-kind"));
    const score = el("div", "lane-score");
    score.append(el("span", "lane-place"), el("span", "lane-speed", "0 WPM"));
    head.append(driver, score);
    const run = el("div", "lane-run");
    run.setAttribute("aria-hidden", "true");
    const motion = el("div", "lane-motion");
    motion.append(el("div", "lane-car"));
    run.append(motion);
    li.append(head, run);
    return li;
  }

  function createCarSvg() {
    const svgNS = "http://www.w3.org/2000/svg";
    if (window.TyperoSupercar) {
      const markup = window.TyperoSupercar.includes("xmlns=")
        ? window.TyperoSupercar
        : window.TyperoSupercar.replace("<svg", `<svg xmlns="${svgNS}"`);
      const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
      const root = doc.documentElement;
      if (root && root.tagName.toLowerCase() === "svg" && root.namespaceURI === svgNS && !doc.querySelector("parsererror")) {
        return document.importNode(root, true);
      }
    }
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 112 40");
    svg.setAttribute("width", "112");
    svg.setAttribute("height", "40");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("aria-hidden", "true");
    const body = document.createElementNS(svgNS, "path");
    body.setAttribute("d", "M4 28 7 20 24 18 41 10Q46 8 58 8Q69 8 78 14L86 18 102 21Q108 22 109 27L107 32H6Z");
    body.setAttribute("fill", "currentColor");
    body.setAttribute("stroke", "var(--car-shade)");
    body.setAttribute("stroke-width", "1.25");
    svg.append(body);
    for (const x of [26, 86]) {
      const wheel = document.createElementNS(svgNS, "circle");
      wheel.setAttribute("cx", String(x));
      wheel.setAttribute("cy", "29");
      wheel.setAttribute("r", "7");
      wheel.setAttribute("fill", "#11131a");
      wheel.setAttribute("stroke", "var(--car-rim)");
      wheel.setAttribute("stroke-width", "1.5");
      wheel.setAttribute("class", "car-wheel");
      svg.append(wheel);
    }
    return svg;
  }

  const lanes = carColors.map((color, index) => {
    const lane = buildLaneNode();
    lane.style.setProperty("--car", color);
    lane.querySelector(".lane-no").textContent = String(index + 1).padStart(2, "0");
    const car = lane.querySelector(".lane-car");
    car.append(createCarSvg());
    $("race-track").append(lane);
    const wheels = [...car.querySelectorAll(".car-wheel")].map(wheel => {
      const animation = wheel.animate([{ transform: "rotate(0turn)" }, { transform: "rotate(1turn)" }],
        { duration: 1000, iterations: Infinity });
      animation.pause();
      return animation;
    });
    return {
      lane,
      name: lane.querySelector(".lane-name"),
      kind: lane.querySelector(".lane-kind"),
      speed: lane.querySelector(".lane-speed"),
      place: lane.querySelector(".lane-place"),
      car,
      wheels,
      velocity: 0,
      motion: lane.querySelector(".lane-motion")
    };
  });

  let mode = "words";
  let lethalMode = false;
  let scoreView = "latest";
  let search;
  let race;
  let generation = 0;
  let phase = "idle";
  let previousWord = -1;
  let lastTitle;
  let shownStatus;
  let spans = [];
  let renderedCount = 0;
  let renderedError = false;
  let caretFrame = 0;
  let renderedWordStart = -1;
  let renderedWordEnd = -1;
  let previousInput = "";
  let attempts = 0;
  let mistakes = 0;
  let lastProgress = -Infinity;
  let lastPaint = 0;
  let lastFrame = 0;
  let rafId = 0;
  let historyMemory = [];
  let channel;
  let socket;
  let cloudRoom;
  const incomingRoom = new URLSearchParams(location.search).get("room")?.toUpperCase();
  let roomCode = /^[A-Z]{4}$/.test(incomingRoom || "") ? incomingRoom : "";
  try {
    if (typeof window.TYPERO_RACE_WS_URL === "string" && window.TYPERO_RACE_WS_URL) {
      const url = new URL(window.TYPERO_RACE_WS_URL);
      if (["wss:", "ws:"].includes(url.protocol) && !url.username && !url.password) socket = new WebSocket(url);
    }
  } catch {}

  function broadcast(payload) {
    const packet = { ...payload, protocol, from: id, room: roomCode };
    channel?.postMessage(packet);
    cloudRoom?.send(packet);
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(packet));
  }

  function moderationState() {
    return window.TyperoAntiCheat?.readModeration?.() ?? { banned: false, lbOptOut: false };
  }

  function connectRoom() {
    channel?.close();
    cloudRoom?.close();
    channel = null;
    cloudRoom = null;
    const mod = moderationState();
    const restricted = mod.banned || mod.lbOptOut;
    if (restricted) {
      $("race-invite").hidden = $("race-leave-room").hidden = $("invite-url").hidden = true;
      $("private-status").textContent = mod.banned
        ? "Sandbox · banned account (local bots only)"
        : "Sandbox · leaderboard opt-out active";
      return;
    }
    const topic = roomCode ? "typero-room-" + roomCode : "typero-race-vs";
    try { channel = new BroadcastChannel(topic); } catch { channel = null; }
    channel?.addEventListener("message", event => receive(event.data));
    cloudRoom = roomCode ? TyperoCloud.room(roomCode, receive, () => broadcast({type:"room-hello"})) : null;
    $("race-invite").hidden = $("race-leave-room").hidden = !roomCode;
    $("invite-url").hidden = true;
    $("race-room").value = roomCode;
    $("private-status").textContent = roomCode ? "Private track · " + roomCode : "Open lobby";
    if (roomCode) broadcast({type:"room-hello"});
  }

  function changeRoom(code) {
    readyLobby();
    roomCode = code;
    const url = new URL(location.href);
    if (code) url.searchParams.set("room",code);
    else url.searchParams.delete("room");
    history.replaceState(history.state,"",url);
    connectRoom();
  }

  function syncGarage() {
    const car = TyperoProgress.selected("car");
    const trail = TyperoProgress.selected("trail");
    const carColor = (car && typeof car.color === "string" && car.color) ? car.color : carColors[0];
    lanes[0].lane.style.setProperty("--car", carColor);
    lanes[0].lane.style.setProperty("--trail", trail?.color || carColor);
  }

  function setStatus(text, count = "") {
    if (shownStatus !== text) {
      $("race-status").textContent = text;
      shownStatus = text;
    }
    lights.dataset.count = count;
  }

  function setPhase(next) {
    phase = next;
    document.body.dataset.racePhase = next;
    const locked = next !== "idle" && next !== "finished";
    for (const control of [...modeButtons, language, lethalToggle, $("race-new"), $("race-private"),
      $("race-leave-room"), $("race-join-open"), ...$("race-join").querySelectorAll("button,input")]) {
      if (control) control.disabled = locked;
    }
    if (locked) $("race-join-dialog").close();
    input.disabled = next !== "racing";
    input.readOnly = input.disabled;
    if (input.disabled) caret.classList.remove("is-active");
    else scheduleCaret();
    $("race-start-label").textContent = next === "finished" ? "Start New Race" : "Start Race";
  }

  function overlayOpen() {
    return document.querySelector("dialog[open], [data-typero-overlay]:not([hidden])");
  }

  function focusRaceInput() {
    if (phase !== "racing" || overlayOpen()) return;
    input.focus({ preventScroll: true });
    if (renderedError) input.setSelectionRange(renderedCount, input.value.length);
  }

  function setLethal(enabled) {
    lethalMode = enabled;
    document.body.dataset.lethal = String(enabled);
    lethalToggle.setAttribute("aria-pressed", String(enabled));
    $("race-lethal-label").textContent = "Lethal Mode: " + (enabled ? "On" : "Off");
    $("race-lethal-badge").hidden = !enabled;
  }

  function applyRaceMode(key) {
    mode = key === "words" ? key : "code";
    if (mode === "code") language.value = key;
    language.hidden = mode !== "code";
    for (const choice of modeButtons) choice.setAttribute("aria-pressed",String(choice.dataset.raceMode===mode));
  }

  function shareSettings() {
    if (roomCode) broadcast({type:"room-settings", mode:raceMode(), lethal:lethalMode});
  }

  function applyTheme(value) {
    if (["dark","light"].includes(document.documentElement.dataset.theme)) return;
    const theme = themes.includes(value) ? value : "abyss";
    document.documentElement.dataset.theme = theme;
    const radio = document.querySelector('input[name="theme"][value="' + theme + '"]');
    if (radio) radio.checked = true;
  }

  function loadHistory() {
    try {
      const saved = JSON.parse(read(historyKey));
      if (!Array.isArray(saved)) return historyMemory;
      return saved.slice(0, 80).filter(score =>
        score && isId(score.race) && isId(score.player) && boundedHandle(score.name) &&
        within(score.wpm, window.TyperoAntiCheat?.MAX_NET_WPM ?? 450) && within(score.accuracy, 100) &&
        (score.dnf === true || (within(score.place, 5) && score.place > 0)) && unit(score.date)
      );
    } catch { return historyMemory; }
  }

  async function saveResult(result, score) {
    const mod = moderationState();
    if (mod.banned || mod.lbOptOut) return;
    const entry = {
      race: result.key, player: id, name: score.name, wpm: score.wpm,
      accuracy: score.accuracy, place: score.place, date: score.date, dnf: Boolean(score.crashed)
    };
    const commit = () => {
      historyMemory = [entry, ...loadHistory().filter(record =>
        record.race !== entry.race || record.player !== entry.player
      )].sort((a, b) => b.date - a.date).slice(0, 80);
      write(historyKey, JSON.stringify(historyMemory));
      showScores();
    };
    if (navigator.locks) {
      try { await navigator.locks.request(historyKey, commit); } catch { commit(); }
    } else commit();
  }

  const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  function ago(date) {
    const seconds = Math.floor(Math.max(0, Date.now() - date) / 1000);
    if (seconds < 60) return "Just now";
    if (seconds < 3600) return relativeTime.format(-Math.floor(seconds / 60), "minute");
    if (seconds < 86400) return relativeTime.format(-Math.floor(seconds / 3600), "hour");
    return relativeTime.format(-Math.floor(seconds / 86400), "day");
  }

  function showScores() {
    const history = loadHistory();
    const myScores = history.filter(score => score.name === username());
    $("race-best").textContent = Math.max(0, ...myScores.filter(score => !score.dnf).map(score => score.wpm));
    const scores = scoreView === "mine" ? myScores : scoreView === "best" ? history.filter(score => !score.dnf) : history;
    if (scoreView === "best") scores.sort((a, b) => b.wpm - a.wpm || b.accuracy - a.accuracy || b.date - a.date);
    const rows = scores.slice(0, 12).map((score, index) => {
      const row = document.createElement("tr");
      const fields = [scoreView === "best" ? index + 1 : score.dnf ? "—" : ordinal(score.place),
        "@" + score.name + (score.dnf ? " · DNF (Lethal)" : ""), score.wpm, score.accuracy + "%", ago(score.date)];
      for (const field of fields) row.insertCell().textContent = field;
      return row;
    });
    if (!rows.length) {
      const row = document.createElement("tr");
      const cell = row.insertCell();
      cell.colSpan = 5;
      cell.textContent = "Finish a race to set your first score.";
      rows.push(row);
    }
    $("race-scores").replaceChildren(...rows);
    updateZoneBadge(historyPace());
  }

  function updateZoneBadge(wpmValue) {
    const zone = nitro().getNitroWpmZone(wpmValue);
    const trackBadge = $("race-zone-badge");
    if (trackBadge) trackBadge.textContent = "Zone: " + zone.label;
    const lobbyLabel = $("race-lobby-zone-label");
    if (lobbyLabel) lobbyLabel.textContent = zone.label;
  }

  function buildScaledWordsPassage(targetChars) {
    const step = 1 + Math.floor(Math.random() * (words.length - 1));
    previousWord = (previousWord + step) % words.length;
    const picked = [];
    let total = 0;
    for (let offset = 0; offset < words.length; offset++) {
      const sentence = words[(previousWord + offset) % words.length];
      if (picked.length > 0 && total + 1 + sentence.length > 480) break;
      picked.push(sentence);
      total = picked.join(" ").length;
      if (total >= targetChars) break;
    }
    return picked.join(" ");
  }

  async function choosePassage(key, targetChars) {
    if (key === "words") {
      return { text: buildScaledWordsPassage(targetChars), title: "Words" };
    }
    const pool = await Promise.race([
      loadPool(key, "Easy"),
      new Promise(resolve => setTimeout(() => resolve(getFallbackPool(key)), 1300))
    ]);
    if (key !== raceMode()) return null;
    const item = nextSnippetFromPool(pool, lastTitle);
    lastTitle = item.title;
    const code = item.code.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").trimEnd();
    const lines = code.split("\n").slice(0, 12);
    const limit = clamp(Math.max(180, targetChars), 180, 480);
    const kept = [];
    for (const line of lines) {
      const candidate = [...kept, line].join("\n");
      if (kept.length >= 2 && candidate.length > limit) break;
      kept.push(line);
    }
    const excerpt = (kept.join("\n") || lines.join("\n")).slice(0, 480).trimEnd();
    return { text: excerpt, title: key + " · " + item.title.slice(0, 70) };
  }

  function raceMode() { return mode === "words" ? mode : language.value; }

  function setPassage(content, title) {
    const fragment = document.createDocumentFragment();
    spans = Array.from({ length: content.length }, (_, index) => {
      const span = document.createElement("span");
      if (content[index] === "\n") span.className = "race-newline";
      span.textContent = content[index];
      fragment.append(span);
      return span;
    });
    passage.replaceChildren(fragment);
    passage.scrollTop = 0;
    renderedCount = 0;
    renderedError = false;
    renderedWordStart = -1;
    renderedWordEnd = -1;
    updateWordHighlight(0);
    spans[0]?.classList.add("is-cur");
    $("race-passage-title").textContent = title;
    input.maxLength = content.length;
    scheduleCaret();
  }

  function lobbyCandidates() {
    // Background tabs can batch their heartbeat timers.
    const fresh = performance.now() - 2200;
    return [...search.candidates.values()].filter(entry => entry.id === id || entry.seen > fresh)
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  }

  function paintLobby() {
    const peers = lobbyCandidates().filter(entry => entry.id !== id).slice(0, lanes.length - 1);
    const elapsed = performance.now() - search.since;
    const previewBots = nitro().createNitroBots(historyPace(), { count: lanes.length - 1 });
    paintLane(0, { name: search.offer.name, own: true });
    for (let i = 1; i < lanes.length; i++) {
      const peer = peers[i - 1];
      const preview = previewBots[i - 1];
      paintLane(i, peer || (elapsed >= 360 + 280 * (i - 1) ? { name: preview?.name || ("Bot " + i), bot: true } : null));
    }
  }

  function paintLaneMotion(index, racer) {
    const lane = lanes[index];
    if (!lane) return;
    const total = Math.max(1, race?.text?.length || 1);
    const pct = racer && race ? clamp(racer.progress ?? (racer.count * 100 / total), 0, 100) : 0;
    lane.motion.style.setProperty("--position", pct.toFixed(3) + "%");
  }

  function paintLane(index, racer) {
    const lane = lanes[index];
    if (!lane) return;
    lane.lane.dataset.status = racer?.crashed ? "crashed" : !racer ? "waiting" : !race ? "pit" : "racing";
    const velocity = race && !race.ended && phase !== "countdown" && racer?.wpm > 0 &&
      racer.done == null && !racer.left && !racer.crashed ? racer.wpm : 0;
    lane.lane.dataset.fast = String(velocity > 50);
    const wheelSpeed = reducedMotion.matches ? 0 : velocity;
    if (lane.velocity !== wheelSpeed) {
      lane.velocity = wheelSpeed;
      for (const wheel of lane.wheels) {
        if (wheelSpeed) {
          wheel.updatePlaybackRate(wheelSpeed / 40);
          if (wheel.playState !== "running") wheel.play();
        } else {
          wheel.pause();
        }
      }
    }
    lane.car.classList.toggle("is-crashed", Boolean(racer?.crashed));
    lane.name.textContent = !racer ? "Open lane" : racer.bot ? racer.name : (racer.flag ? racer.flag + " " : "") + "@" + racer.name;
    lane.kind.textContent = !racer ? "" : racer.own ? "YOU" : racer.bot ? "BOT" : racer.crashed ? "DNF" : racer.left ? "LEFT" : "LIVE";
    lane.kind.hidden = !racer;
    lane.speed.textContent = racer?.crashed ? "CRASHED" : (racer?.wpm || 0) + " WPM";
    lane.place.textContent = racer?.done != null && racer.place ? (medal[racer.place - 1] + " " + ordinal(racer.place)).trim() : "";
    paintLaneMotion(index, racer);
  }

  function botRacers(packet) {
    const botCount = Math.max(0, lanes.length - packet.members.length);
    return nitro().createNitroBots(packet.pace, { count: botCount }).map(bot => ({
      ...bot,
      bot: true,
      accuracy: Math.round(bot.accuracyTarget * 100)
    }));
  }

  function makeRacer(entry) {
    return {
      count: 0,
      progress: 0,
      accuracy: 100,
      wpm: 0,
      liveWpm: 0,
      done: null,
      finishTimeMs: null,
      seq: 0,
      place: null,
      charIndex: 0,
      charAccumulator: 0,
      stallRemainingSec: 0,
      ...entry
    };
  }

  function acceptStart(packet, startAt = performance.now() + packet.delay) {
    race?.antiCheat?.dispose?.();
    const members = packet.members.map(member => makeRacer({ ...member, own: member.id === id }));
    const local = members.find(member => member.own);
    local.name = search?.offer.name ?? race.local.name;
    const grid = [local, ...members.filter(member => member !== local), ...botRacers(packet).map(makeRacer)];
    race = {
      key: packet.key, text: packet.text, lethal: packet.lethal, local, grid,
      packet, startAt, ended: false, telemetry: TyperoAnalytics.session(),
      antiCheat: window.TyperoAntiCheat?.createSession?.() || null
    };
    search = null;
    updateZoneBadge(packet.pace);
    setPhase("countdown");
    setPassage(packet.text, packet.title);
    $("race-help").textContent = race.lethal ? "One mistake ends the race." : typingHelp;
    const left = clamp(Math.ceil((startAt - performance.now()) / 1000), 1, 3);
    setStatus("Race starts in " + left, left);
    grid.forEach((racer, i) => paintLane(i, racer));
  }

  function launch(candidates) {
    const packet = {
      type: "start", key: search.offer.ticket, mode: search.offer.mode, lethal: search.offer.lethal,
      revision: 0, delay: 3150,
      members: candidates.slice(0, lanes.length).map(({ id: player, ticket, name }) => ({ id: player, ticket, name })),
      text: search.passage.text, title: search.passage.title,
      pace: search.pace
    };
    broadcast(packet);
    acceptStart(packet);
  }

  function historyPace() {
    const cloudWpms = Array.isArray(window.TyperoCloudRaceWpms) ? window.TyperoCloudRaceWpms : null;
    if (cloudWpms !== null) {
      return nitro().getNitroMatchmakingWpm(cloudWpms, false, 40);
    }
    const scores = loadHistory().filter(score => !score.dnf && score.name === username())
      .sort((a, b) => a.date - b.date).map(score => score.wpm);
    return nitro().getNitroMatchmakingWpm(scores, true, 40);
  }

  function leaveRace() {
    if (search) broadcast({ type: "withdraw", ticket: search.offer.ticket });
    if (race && !race.ended && race.local.done == null && !race.local.left) broadcast({ type: "leave", key: race.key });
  }

  function readyLobby() {
    leaveRace();
    race?.antiCheat?.dispose?.();
    generation++;
    setPhase("idle");
    search = null;
    race = null;
    input.value = "";
    input.removeAttribute("aria-invalid");
    $("race-podium").hidden = true;
    const inv = $("race-invalidated");
    if (inv) { inv.textContent = ""; inv.hidden = true; }
    $("race-disable-lethal").hidden = true;
    $("race-share").replaceChildren();
    $("race-again-label").textContent = "Race Again";
    $("race-clock").textContent = "0:00";
    $("race-wpm").textContent = "0";
    $("race-accuracy").textContent = "100%";
    $("race-position").textContent = "—";
    $("race-progress").textContent = "0%";
    $("race-help").textContent = lethalMode ? "One mistake ends the race." : "Choose a mode, then start the race.";
    previousInput = "";
    attempts = 0;
    mistakes = 0;
    lastProgress = -Infinity;
    lastPaint = 0;
    setStatus("Ready to race");
    setPassage("", mode === "words" ? "Passage" : raceMode());
    for (let i = 0; i < lanes.length; i++) paintLane(i, i === 0 ? { name: username(), own: true } : null);
    updateZoneBadge(historyPace());
  }

  async function startMatch() {
    if (phase !== "idle" && phase !== "finished") return;
    readyLobby();
    const version = generation;
    const key = raceMode();
    const pace = historyPace();
    const targetChars = nitro().getNitroTargetPassageChars(pace);
    updateZoneBadge(pace);
    setPhase("loading");
    setStatus("Finding racers…");
    const selected = await choosePassage(key, targetChars);
    if (version !== generation || !selected) return;
    TyperoProgress.start?.("race");
    const since = performance.now();
    const offer = { id, ticket: uid(), name: username(), mode: key, lethal: lethalMode, at: Date.now() };
    search = { offer, pace, since, sent: since, passage: selected, seed: parseInt(offer.ticket.slice(0, 8), 16),
      candidates: new Map([[id, { ...offer, seen: since }]]) };
    const mod = moderationState();
    if (mod.banned || mod.lbOptOut) {
      launch([offer]);
      return;
    }
    setPhase("search");
    broadcast({ type: "offer", offer });
  }

  function validOffer(offer, from) {
    return offer && offer.id === from && isId(offer.ticket) && boundedHandle(offer.name) &&
      supportedMode(offer.mode) && typeof offer.lethal === "boolean" &&
      unit(offer.at) && Math.abs(Date.now() - offer.at) < 60_000;
  }

  function validStart(packet) {
    const current = search?.offer ?? race?.packet;
    const ticket = search?.offer.ticket ?? race?.local.ticket;
    if (!current || packet.mode !== current.mode || packet.lethal !== current.lethal || !isId(packet.key) ||
        !unit(packet.revision) || !within(packet.delay, 3150) || packet.delay < 650 ||
        typeof packet.text !== "string" || !packet.text.trim() || packet.text.length > 560 ||
        typeof packet.title !== "string" || packet.title.length > 90 ||
        !within(packet.pace, 320) || packet.pace < 10 ||
        !Array.isArray(packet.members) || packet.members.length < 2 || packet.members.length > lanes.length) return false;
    const members = packet.members;
    return members.every(member => member && isId(member.id) && isId(member.ticket) && boundedHandle(member.name)) &&
      new Set(members.map(member => member.id)).size === members.length &&
      members[0].id === packet.from && members[0].ticket === packet.key &&
      members.some(member => member.id === id && member.ticket === ticket);
  }

  function addCountdownRacer(offer) {
    const { packet, startAt, grid } = race;
    if (packet.members[0].id !== id || offer.mode !== packet.mode || offer.lethal !== packet.lethal) return;
    const delay = Math.ceil(startAt - performance.now());
    if (delay < 650) return;
    const existing = packet.members.find(member => member.id === offer.id);
    if (existing?.ticket === offer.ticket) return;
    const members = packet.members.filter(member =>
      member.id !== offer.id && !grid.find(player => player.id === member.id)?.left);
    if (members.length >= lanes.length) return;
    members.push({ id: offer.id, ticket: offer.ticket, name: offer.name });
    const updated = { ...packet, members, delay, revision: packet.revision + 1 };
    broadcast(updated);
    acceptStart(updated, startAt);
  }

  function receive(packet) {
    if (!packet || packet.protocol !== protocol || !isId(packet.from) || packet.from === id ||
        (packet.room ?? "") !== roomCode) return;
    if (roomCode && packet.type === "room-hello" && (phase === "idle" || phase === "search")) {
      shareSettings();
      return;
    }
    if (roomCode && packet.type === "room-settings" && phase === "idle" &&
        supportedMode(packet.mode) && typeof packet.lethal === "boolean") {
      applyRaceMode(packet.mode);
      setLethal(packet.lethal);
      readyLobby();
      return;
    }
    if (packet.type === "withdraw" && isId(packet.ticket) &&
        search?.candidates.get(packet.from)?.ticket === packet.ticket) {
      search.candidates.delete(packet.from);
      return;
    }
    if (packet.type === "offer" && validOffer(packet.offer, packet.from)) {
      if (phase === "countdown") {
        addCountdownRacer(packet.offer);
        return;
      }
      if (phase !== "search" || packet.offer.mode !== search.offer.mode || packet.offer.lethal !== search.offer.lethal) return;
      const prior = search.candidates.get(packet.from);
      if (prior && prior.at > packet.offer.at) return;
      if (search.candidates.size >= 24 && !prior) return;
      search.candidates.set(packet.from, { ...packet.offer, seen: performance.now() });
      if (!prior) broadcast({ type: "offer", offer: search.offer });
      return;
    }
    if (packet.type === "start" && (phase === "search" || phase === "countdown") && validStart(packet)) {
      if (phase === "search") acceptStart(packet);
      else if (packet.key === race.key && packet.revision > race.packet.revision) acceptStart(packet, race.startAt);
      return;
    }
    if (!race || packet.key !== race.key || race.ended) return;
    const peer = race.grid.find(player => player.id === packet.from);
    if (!peer || peer.bot || peer.done != null || peer.crashed) return;
    if (packet.type === "leave") {
      peer.left = true;
      return;
    }
    const crash = packet.type === "crash" && race.lethal;
    if ((phase === "countdown" && !crash) || (!crash && packet.type !== "progress") ||
        !within(packet.count, race.text.length) ||
        !within(packet.accuracy, 100) || !within(packet.elapsed, maxRaceMs) ||
        !unit(packet.seq) || packet.seq <= peer.seq) return;
    if (packet.count === race.text.length && packet.elapsed < 100) return;
    peer.seq = packet.seq;
    peer.left = false;
    peer.count = packet.count;
    peer.progress = race.text.length > 0 ? clamp(packet.count * 100 / race.text.length, 0, 100) : 0;
    peer.accuracy = packet.accuracy;
    peer.wpm = wpm(packet.count, packet.elapsed);
    if (crash) {
      peer.crashed = true;
      peer.left = true;
    } else if (packet.count === race.text.length) {
      peer.done = packet.elapsed;
      peer.finishTimeMs = packet.elapsed;
      peer.progress = 100;
    }
  }

  socket?.addEventListener("message", event => {
    if (typeof event.data !== "string" || event.data.length > 8000) return;
    try { receive(JSON.parse(event.data)); } catch {}
  });
  socket?.addEventListener("open", () => {
    if (search) broadcast({ type: "offer", offer: search.offer });
  });

  function rankGrid() {
    const ordered = nitro().rankNitroRacers(race.grid);
    ordered.forEach((racer, i) => { racer.place = i + 1; });
  }

  function advanceBots(elapsed, dtSec) {
    const activeBots = race.grid.filter(racer => racer.bot);
    if (!activeBots.length) return;
    const stepped = nitro().stepNitroBots(activeBots, race.text.length, elapsed, dtSec);
    for (let i = 0; i < activeBots.length; i++) {
      const bot = activeBots[i];
      const next = stepped[i];
      bot.charIndex = next.charIndex;
      bot.charAccumulator = next.charAccumulator;
      bot.stallRemainingSec = next.stallRemainingSec;
      bot.progress = next.progress;
      bot.liveWpm = next.liveWpm;
      bot.finishTimeMs = next.finishTimeMs;
      bot.count = next.charIndex;
      bot.wpm = next.liveWpm;
      bot.done = next.finishTimeMs;
    }
  }

  function announceProgress(elapsed, force = false) {
    if (performance.now() - lastProgress < 100 && !force) return;
    lastProgress = performance.now();
    const local = race.local;
    broadcast({ type: local.crashed ? "crash" : "progress", key: race.key, count: local.count, elapsed,
      accuracy: local.accuracy, seq: ++local.seq });
  }

  function paintRace(elapsed, dtSec = 0) {
    const local = race.local;
    if (local.done == null && !local.crashed) {
      local.wpm = wpm(local.count, elapsed);
      local.progress = race.text.length > 0 ? clamp(local.count * 100 / race.text.length, 0, 100) : 0;
    }
    if (!local.result && !local.crashed && phase === "racing") {
      TyperoAnalytics.sample(race.telemetry, elapsed / 1000, local.wpm, wpm(attempts, elapsed));
    }
    advanceBots(elapsed, dtSec);
    rankGrid();
    race.grid.forEach((racer, i) => paintLane(i, racer));
    $("race-clock").textContent = time(local.stoppedAt ?? local.done ?? elapsed);
    $("race-wpm").textContent = local.wpm;
    $("race-accuracy").textContent = local.accuracy + "%";
    $("race-progress").textContent = Math.floor(local.progress) + "%";
    $("race-position").textContent = local.crashed ? "DNF" : race.grid.some(racer => racer.count) ? ordinal(local.place) + " / " + race.grid.length : "—";
    if (local.done != null && !local.invalidated && local.savedPlace !== local.place) {
      local.savedPlace = local.place;
      $("race-result").textContent = ordinal(local.place) + " place";
      const mod = moderationState();
      if (!mod.banned && !mod.lbOptOut) {
        saveResult(race, local);
        if (race.lethal) TyperoProgress.lethalWin(race.key, local.place === 1);
      }
    }
  }

  function tick(now = performance.now()) {
    const dtSec = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;
    if (phase === "search") {
      const elapsed = now - search.since;
      const candidates = lobbyCandidates();
      if (elapsed >= 1500 && candidates[0].id === id) launch(candidates);
      else if (elapsed >= 2250) launch([search.offer]);
      else {
        if (now - search.sent >= 240) {
          search.sent = now;
          broadcast({ type: "offer", offer: search.offer });
        }
        if (now - lastPaint >= 90) {
          lastPaint = now;
          paintLobby();
        }
      }
      return;
    }
    if (!race || race.ended) return;
    if (phase === "countdown") {
      if (now < race.startAt) {
        const left = Math.min(3, Math.ceil((race.startAt - now) / 1000));
        setStatus("Race starts in " + left, left);
        return;
      }
      setPhase("racing");
      setStatus("Go!", "go");
      lastPaint = 0;
      const typing = input.closest(".race-typing");
      const bounds = typing.getBoundingClientRect();
      const telemetryEl = document.querySelector(".race-telemetry");
      const bottomLimit = telemetryEl ? telemetryEl.getBoundingClientRect().top : window.innerHeight;
      if (bounds.top < 0 || bounds.bottom > bottomLimit) {
        typing.scrollIntoView({ block: "center" });
      }
      focusRaceInput();
      if (document.activeElement !== input) requestAnimationFrame(focusRaceInput);
    }
    const elapsed = clamp(now - race.startAt, 0, maxRaceMs);
    if (phase === "racing" && elapsed > 1500) setStatus("Race in progress", "faded");
    if (phase === "racing" || phase === "finished") {
      advanceBots(elapsed, dtSec);
      rankGrid();
      race.grid.forEach((racer, i) => paintLaneMotion(i, racer));
    }
    if (now - lastPaint >= 95) {
      lastPaint = now;
      if (race.local.done == null && !race.local.crashed) {
        race.local.wpm = wpm(race.local.count, elapsed);
        race.local.progress = race.text.length > 0 ? clamp(race.local.count * 100 / race.text.length, 0, 100) : 0;
      }
      if (!race.local.result && !race.local.crashed && phase === "racing") {
        TyperoAnalytics.sample(race.telemetry, elapsed / 1000, race.local.wpm, wpm(attempts, elapsed));
      }
      race.grid.forEach((racer, i) => paintLane(i, racer));
      $("race-clock").textContent = time(race.local.stoppedAt ?? race.local.done ?? elapsed);
      $("race-wpm").textContent = race.local.wpm;
      $("race-accuracy").textContent = race.local.accuracy + "%";
      $("race-progress").textContent = Math.floor(race.local.progress) + "%";
      $("race-position").textContent = race.local.crashed ? "DNF" : race.grid.some(racer => racer.count) ? ordinal(race.local.place) + " / " + race.grid.length : "—";
      if (race.local.done != null && !race.local.invalidated && race.local.savedPlace !== race.local.place) {
        race.local.savedPlace = race.local.place;
        $("race-result").textContent = ordinal(race.local.place) + " place";
      }
      if (phase === "racing" && race.local.seq > 0) announceProgress(elapsed);
    }
    if (elapsed >= maxRaceMs || race.grid.every(racer => racer.done != null || racer.left)) {
      race.ended = true;
      rankGrid();
      race.grid.forEach((racer, i) => paintLane(i, racer));
      if (phase === "racing") {
        setPhase("finished");
        setStatus("Time is up");
        $("race-result").textContent = "Time is up";
        $("race-summary").textContent = "Start another race to try again.";
        showPodium();
      }
    }
  }

  function sharedPrefix(a, b) {
    let size = 0;
    while (size < a.length && size < b.length && a[size] === b[size]) size++;
    return size;
  }

  function updateWordHighlight(count) {
    let wStart = -1;
    let wEnd = -1;
    const txt = race?.text || "";
    if (count < txt.length && !/\s/.test(txt[count])) {
      wStart = count;
      while (wStart > 0 && !/\s/.test(txt[wStart - 1])) wStart--;
      wEnd = count + 1;
      while (wEnd < txt.length && !/\s/.test(txt[wEnd])) wEnd++;
    }
    if (wStart === renderedWordStart && wEnd === renderedWordEnd) return;
    for (let i = renderedWordStart; i >= 0 && i < renderedWordEnd; i++) spans[i]?.classList.remove("is-word");
    for (let i = wStart; i >= 0 && i < wEnd; i++) spans[i]?.classList.add("is-word");
    renderedWordStart = wStart;
    renderedWordEnd = wEnd;
  }

  function scheduleCaret() {
    if (caretFrame) return;
    caretFrame = requestAnimationFrame(() => {
      caretFrame = 0;
      const active = spans[renderedCount];
      if (phase !== "racing" || !active) {
        caret.classList.remove("is-active");
        return;
      }
      const glyph = active.getBoundingClientRect();
      const viewport = passage.getBoundingClientRect();
      const frame = caret.parentElement.getBoundingClientRect();
      const visible = glyph.top >= viewport.top && glyph.bottom <= viewport.bottom;
      caret.style.transform = `translate3d(${glyph.left - frame.left}px, ${glyph.top - frame.top}px, 0)`;
      caret.style.height = glyph.height + "px";
      caret.classList.toggle("is-active", visible);
    });
  }

  function paintText(count, invalid, extraLetter) {
    for (let i = Math.min(count, renderedCount); i < Math.max(count, renderedCount); i++) {
      spans[i].classList.toggle("is-ok", i < count);
    }
    if (count !== renderedCount || invalid !== renderedError) {
      const previous = spans[renderedCount];
      previous?.classList.remove("is-cur", "is-bad");
      previous?.removeAttribute("data-extra-letter");
      spans[count]?.classList.add(invalid ? "is-bad" : "is-cur");
      renderedCount = count;
      renderedError = invalid;
      updateWordHighlight(count);
    }
    const active = spans[count];
    if (extraLetter) active.dataset.extraLetter = extraLetter;
    else active?.removeAttribute("data-extra-letter");
    if (active && (active.offsetTop < passage.scrollTop ||
        active.offsetTop + active.offsetHeight > passage.scrollTop + passage.clientHeight)) {
      passage.scrollTop = Math.max(0, active.offsetTop - passage.clientHeight / 3);
    }
    scheduleCaret();
  }

  function showPodium() {
    $("race-podium").hidden = false;
    $("race-result").focus();
  }

  function triggerLethalCrash(expected, typed, elapsed) {
    const local = race.local;
    local.crashed = true;
    local.left = true;
    local.stoppedAt = elapsed;
    local.date = Date.now();
    setPhase("finished");
    setStatus("Eliminated");
    $("race-result").textContent = "Car crashed — eliminated";
    const describe = ch => ch === " " ? "Space" : ch === "\n" ? "Enter" : '"' + ch + '"';
    $("race-summary").textContent = "Missed " + describe(expected) + " (typed " + describe(typed) + ") at " +
      Math.floor(local.count * 100 / race.text.length) + "% · " + local.wpm + " WPM";
    $("race-again-label").textContent = "Retry Lethal Race";
    $("race-disable-lethal").hidden = false;
    announceProgress(elapsed, true);
    paintRace(elapsed);
    saveResult(race, local);
    TyperoAnalytics.sample(race.telemetry,elapsed/1000,local.wpm,wpm(attempts,elapsed));
    const result=TyperoAnalytics.finish(race.telemetry,{id:race.key+"-"+id,wpm:local.wpm,rawWpm:wpm(attempts,elapsed),accuracy:local.accuracy,
      ms:elapsed,streak:TyperoProgress.getStats().streak,mode:"Lethal Race · DNF"});
    $("race-share").replaceChildren(TyperoShare.button(result));
    showPodium();
  }

  function type(event) {
    if (phase !== "racing" || event.isComposing || overlayOpen()) return;
    if (window.TyperoAntiCheat && event.inputType !== "insertCompositionText" && window.TyperoAntiCheat.isBulkInjection(event)) return;
    let value = input.value;
    if (!event.isComposing && value.length - previousInput.length > 2) {
      input.value = previousInput;
      return;
    }
    if (renderedError && value.length > previousInput.length && value.startsWith(previousInput)) {
      value = value.slice(0, renderedCount) + value.slice(previousInput.length);
    }
    const count = sharedPrefix(value, race.text);
    const invalid = count < value.length;
    const repeatedTypo = renderedError && value === previousInput && event.inputType === "insertText";
    const earliest = repeatedTypo ? count : sharedPrefix(value, previousInput);
    let tail = 0;
    while (!repeatedTypo && tail < value.length - earliest && tail < previousInput.length - earliest &&
        value[value.length - 1 - tail] === previousInput[previousInput.length - 1 - tail]) tail++;
    const end = race.lethal && invalid ? count + 1 : value.length - tail;
    const elapsed = clamp(Math.round(performance.now() - race.startAt), 0, maxRaceMs);
    for (let i = earliest; i < end; i++) {
      const expected = race.text[i];
      if (expected) TyperoAnalytics.press(race.telemetry,expected,value[i]===expected,elapsed,
        race.text.slice(Math.max(0,i-1),Math.max(2,i+1)));
      attempts++;
      if (value[i] !== race.text[i]) mistakes++;
    }
    // Keep one selected typo so native typing replaces it and Backspace removes it.
    previousInput = invalid ? value.slice(0, count + 1) : value;
    if (input.value !== previousInput) input.value = previousInput;
    if (invalid && !race.lethal) input.setSelectionRange(count, previousInput.length);
    const local = race.local;
    local.count = count;
    local.progress = race.text.length > 0 ? clamp(count * 100 / race.text.length, 0, 100) : 0;
    local.accuracy = attempts ? Math.round((attempts - mistakes) * 100 / attempts) : 100;
    local.wpm = wpm(count, elapsed);
    const extraLetter = invalid && !race.lethal && race.packet.mode === "words" &&
      race.text[count] === " " && /\S/.test(value[count]) ? value[count] : "";
    input.setAttribute("aria-invalid", String(invalid));
    $("race-help").textContent = race.lethal ? "One mistake ends the race." :
      extraLetter ? "Press Space or Backspace to continue." : invalid ? typoHelp : typingHelp;
    paintText(count, invalid, extraLetter);
    if (race.lethal && invalid) {
      race.antiCheat?.dispose?.();
      triggerLethalCrash(race.text[count], value[count], elapsed);
    } else if (value === race.text) {
      local.done = Math.max(100, elapsed);
      local.finishTimeMs = local.done;
      local.progress = 100;
      local.date = Date.now();
      const rawSpeed = wpm(attempts, elapsed);
      const verdict = race.antiCheat ? race.antiCheat.evaluate({
        mode: race.packet.mode + " · " + (race.lethal ? "Lethal Race" : "Race VS"),
        netWpm: local.wpm, rawWpm: rawSpeed, accuracy: local.accuracy, elapsedMs: local.done,
        charCount: race.text.length, correctChars: Math.max(0, attempts - mistakes),
        incorrectChars: mistakes, expectedKeystrokes: attempts
      }) : { valid: true };
      const preBanned = verdict.reason === "account_banned";
      setPhase("finished");
      if (!verdict.valid && !preBanned) {
        local.invalidated = true;
        const msg = verdict.message || window.TyperoAntiCheat?.BOT_SAVE_FAILED_MESSAGE || "Failed to save result: possible bot detected";
        window.TyperoFeedback?.(msg);
        if (verdict.telemetry) {
          window.TyperoCloudSubmit?.({
            mode: "race",
            submode: race.packet.mode + (race.lethal ? " · Lethal" : " · VS"),
            durationMs: Math.max(100, Math.round(local.done)),
            correctChars: Math.max(0, attempts - mistakes),
            incorrectChars: mistakes,
            typedChars: attempts,
            expectedKeystrokes: attempts,
            wpm: local.wpm,
            rawWpm: rawSpeed,
            accuracy: local.accuracy,
            telemetry: verdict.telemetry,
          });
        }
        setStatus("Invalidated");
        $("race-result").textContent = "Run invalidated";
        $("race-summary").textContent = msg;
        const inv = $("race-invalidated");
        if (inv) { inv.textContent = msg; inv.hidden = false; }
        $("race-share").replaceChildren();
        paintRace(elapsed);
        showPodium();
        return;
      }
      if (preBanned) {
        local.invalidated = true;
        const notice = "Sandbox mode: account is banned — result not saved to wins, PBs, XP, or leaderboards.";
        const inv = $("race-invalidated");
        if (inv) { inv.textContent = notice; inv.hidden = false; }
        $("race-share").replaceChildren();
        setStatus("Sandbox");
        $("race-summary").textContent = local.wpm + " WPM · " + local.accuracy + "% · " + time(local.done) + " (unsaved)";
        paintRace(elapsed);
        showPodium();
        return;
      }
      TyperoAnalytics.sample(race.telemetry,elapsed/1000,local.wpm,rawSpeed);
      local.result = TyperoAnalytics.finish(race.telemetry,TyperoProgress.record({id:race.key+"-"+id,wpm:local.wpm,rawWpm:rawSpeed,accuracy:local.accuracy,
        ms:local.done,mode:race.packet.mode+" · "+(race.lethal?"Lethal Race":"Race VS")}));
      TyperoCloud.submitScore(local.result);
      if (verdict.telemetry) {
        window.TyperoCloudSubmit?.({
          runId: local.result?.id,
          mode: "race",
          submode: race.packet.mode + (race.lethal ? " · Lethal" : " · VS"),
          durationMs: Math.max(100, Math.round(local.done)),
          correctChars: Math.max(0, attempts - mistakes),
          incorrectChars: mistakes,
          typedChars: attempts,
          consistency: local.result?.consistency,
          expectedKeystrokes: attempts,
          wpm: local.wpm,
          rawWpm: rawSpeed,
          accuracy: local.accuracy,
          telemetry: verdict.telemetry,
        });
      }
      $("race-share").replaceChildren(TyperoShare.button(local.result));
      setStatus("Finished");
      announceProgress(local.done, true);
      $("race-summary").textContent = local.wpm + " WPM · " + local.accuracy + "% accuracy · " + time(local.done);
      paintRace(elapsed);
      showPodium();
    } else {
      announceProgress(elapsed);
      paintRace(elapsed);
    }
  }

  // Score typed input only. Native editing, selection, mobile keyboards, and IME still work.
  input.addEventListener("keydown", e => {
    if (window.TyperoAntiCheat && !window.TyperoAntiCheat.isTrusted(e)) { e.preventDefault(); return; }
    if (phase === "racing" && (e.key.length === 1 || e.key === "Backspace" || e.key === "Enter") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      race?.antiCheat?.recordKeyDown(e);
    }
  });
  input.addEventListener("input", e => {
    if (window.TyperoAntiCheat && !window.TyperoAntiCheat.isTrusted(e)) return;
    type(e);
  });
  input.addEventListener("compositionend", e => {
    if (!window.TyperoAntiCheat || window.TyperoAntiCheat.isTrusted(e)) type(e);
  });
  input.addEventListener("beforeinput", event => {
    if (overlayOpen() || (window.TyperoAntiCheat && window.TyperoAntiCheat.isBulkInjection(event))) event.preventDefault();
  });
  caret.parentElement.addEventListener("click", focusRaceInput);
  passage.addEventListener("scroll", scheduleCaret, { passive: true });
  new ResizeObserver(scheduleCaret).observe(passage);
  document.fonts?.ready.then(scheduleCaret);
  for (const event of ["paste", "drop"]) input.addEventListener(event, action => {
    action.preventDefault();
    if (phase === "racing") $("race-help").textContent = "Type the passage to record a race score.";
  });
  $("race-new").addEventListener("click", startMatch);
  $("race-again").addEventListener("click", startMatch);
  for (const exitId of ["race-cancel", "race-back-setup"]) {
    $(exitId)?.addEventListener("click", () => {
      readyLobby();
      $("race-new")?.focus();
    });
  }
  lethalToggle.addEventListener("click", () => {
    setLethal(!lethalMode);
    readyLobby();
    shareSettings();
  });
  $("race-disable-lethal").addEventListener("click", () => {
    setLethal(false);
    readyLobby();
    shareSettings();
    $("race-new").focus();
  });
  for (const button of modeButtons) button.addEventListener("click", () => {
    if (mode === button.dataset.raceMode) return;
    applyRaceMode(button.dataset.raceMode === "words" ? "words" : language.value);
    readyLobby();
    shareSettings();
  });
  language.addEventListener("change", () => { readyLobby(); shareSettings(); });
  $("race-private").addEventListener("click",()=>{
    const code=Array.from(crypto.getRandomValues(new Uint8Array(4)),n=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ"[n%26]).join("");
    changeRoom(code);
  });
  const joinDialog = $("race-join-dialog");
  if (!document.getElementById("root")) $("race-join-open").addEventListener("click", () => joinDialog.showModal());
  $("race-join-close").addEventListener("click", () => joinDialog.close());
  $("race-join").addEventListener("submit",event=>{
    event.preventDefault();
    const code=$("race-room").value.trim().toUpperCase();
    if (/^[A-Z]{4}$/.test(code)) {
      changeRoom(code);
      joinDialog.close();
    }
  });
  $("race-leave-room").addEventListener("click",()=>changeRoom(""));
  $("race-invite").addEventListener("click",async()=>{
    try {
      await navigator.clipboard.writeText(location.href);
      $("private-status").textContent="Invite copied · "+roomCode;
      window.TyperoFeedback?.("Invite link copied");
    }
    catch {
      const field=$("invite-url");
      field.hidden=false;field.value=location.href;field.select();
      $("private-status").textContent="Copy the selected invite link.";
    }
  });
  let boardVersion=0;
  async function showGlobal(daily) {
    const version=++boardVersion, notice=$("cloud-board-status"), scores=$("cloud-board-scores");
    $("cloud-rank-day").setAttribute("aria-pressed",String(daily));
    $("cloud-rank-all").setAttribute("aria-pressed",String(!daily));
    scores.replaceChildren();
    notice.textContent=TyperoCloud.configured?"Loading scores…":"Global scores are available when Supabase is configured.";
    if(!TyperoCloud.configured)return;
    const entries=await TyperoCloud.leaderboard(daily);
    if(version!==boardVersion)return;
    notice.textContent=entries ? (entries.length ? "" : "No scores in this period.") : "Global scores are unavailable.";
    for(const entry of entries||[]){
      const row=document.createElement("li");
      row.textContent="@"+entry.display_name+" · "+entry.wpm+" WPM · "+entry.accuracy+"% · "+entry.mode;
      scores.append(row);
    }
  }
  $("cloud-rank-day").addEventListener("click",()=>showGlobal(true));
  $("cloud-rank-all").addEventListener("click",()=>showGlobal(false));
  for (const button of scoreButtons) button.addEventListener("click", () => {
    scoreView = button.dataset.raceScores;
    for (const choice of scoreButtons) choice.setAttribute("aria-pressed", String(choice === button));
    showScores();
  });
  document.addEventListener("keydown", event => {
    if (window.TyperoAntiCheat && !window.TyperoAntiCheat.isTrusted(event)) return;
    const { key, target } = event;
    const active = document.activeElement;
    if (event.defaultPrevented || overlayOpen() || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    if (active?.matches?.("input, textarea, select") || active?.isContentEditable ||
        target?.closest?.("input, textarea, select, [contenteditable]")) return;
    const control = target?.closest?.("button, a, [role='button'], [role='radio'], [role='switch']");
    if (phase === "racing" && (key.length === 1 || key === "Enter" || key === "Backspace") &&
        !(control && (key === " " || key === "Enter"))) {
      event.preventDefault();
      focusRaceInput();
      if (document.activeElement !== input) return;
      race?.antiCheat?.recordKeyDown(event);
      const { selectionStart, selectionEnd } = input;
      const deleting = key === "Backspace";
      const start = deleting && selectionStart === selectionEnd ? Math.max(0, selectionStart - 1) : selectionStart;
      input.setRangeText(deleting ? "" : key === "Enter" ? "\n" : key, start, selectionEnd, "end");
      type({ inputType: deleting ? "deleteContentBackward" : "insertText", isTrusted: true });
    } else if (event.repeat) {
      return;
    } else if (key === "Escape" && phase !== "idle") {
      event.preventDefault();
      readyLobby();
      $("race-new").focus();
    } else if (key === "Enter" && (phase === "idle" || phase === "finished") && !control) {
      event.preventDefault();
      startMatch();
    }
  });
  document.addEventListener("keyup", event => {
    if (phase === "racing" && (!window.TyperoAntiCheat || window.TyperoAntiCheat.isTrusted(event))) {
      race?.antiCheat?.recordKeyUp(event);
    }
  });
  document.querySelector(".theme-switch")?.addEventListener("change", event => {
    applyTheme(event.target.value);
    write("typero.theme", event.target.value);
  });
  window.addEventListener("storage", event => {
    if (event.key === "typero.theme") applyTheme(event.newValue);
    if (event.key === historyKey || event.key === "typero.username") showScores();
    if (event.key === "typero.username") {
      const badge = $("typeroUserBadge");
      if (badge) badge.textContent = "@" + username();
    }
    if (event.key === "typero.garage.v1") syncGarage();
  });
  window.addEventListener("pagehide", () => {
    cancelAnimationFrame(rafId);
    rafId = 0;
    leaveRace();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) readyLobby();
    if (!rafId) startRafLoop();
  });
  const badgeEl = $("typeroUserBadge");
  if (badgeEl) badgeEl.textContent = "@" + username();
  applyTheme(document.documentElement.dataset.theme);
  showScores();
  setLethal(false);
  readyLobby();
  connectRoom();
  syncGarage();
  showGlobal(true);
  window.addEventListener("typero:save",event=>{
    if(event.detail==="typero.garage.v1")syncGarage();
  });
  window.addEventListener("typero:race-history", () => updateZoneBadge(historyPace()));
  function startRafLoop() {
    cancelAnimationFrame(rafId);
    lastFrame = performance.now();
    const step = now => {
      tick(now);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }
  startRafLoop();
})();
