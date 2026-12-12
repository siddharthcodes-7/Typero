(() => {
  "use strict";
  const keyboard = document.getElementById("keyboard");
  const overlay = document.getElementById("hands");
  const coach = document.getElementById("coach");
  const lesson = document.getElementById("lesson");
  const toggleHands = document.getElementById("toggleHands");
  const toggleZones = document.getElementById("toggleZones");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // Each group lists the unshifted printable keys assigned to one finger.
  const assignments = {
    "l-pinky": "\x601qaz", "l-ring": "2wsx", "l-middle": "3edc", "l-index": "45rtfgvb",
    "r-index": "67yuhjnm", "r-middle": "8ik,", "r-ring": "9ol.", "r-pinky": "0-=p[];'/"
  };
  const symbols = "\x601234567890-=[]\\;',./";
  const shifted = '~!@#$%^&*()_+{}|:"<>?';
  const symbolCodes = [
    "Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6",
    "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal", "BracketLeft",
    "BracketRight", "Backslash", "Semicolon", "Quote", "Comma", "Period", "Slash"
  ];
  // Widths are quarter-key units. Each row spans 60 units.
  const special = {
    Backspace: ["⌫", 8, "r-pinky"], Tab: ["Tab", 6, "l-pinky", "\t"],
    Backslash: ["\\", 6, "r-pinky", "\\"], CapsLock: ["Caps", 7, "l-pinky"],
    Enter: ["⏎", 9, "r-pinky", "\n"], ShiftLeft: ["Shift", 9, "l-pinky"],
    ShiftRight: ["Shift", 11, "r-pinky"], Space: ["Space", 25, "r-thumb", " "]
  };
  const rows = [
    [..."\x601234567890-=", "Backspace"],
    ["Tab", ..."qwertyuiop[]", "Backslash"],
    ["CapsLock", ..."asdfghjkl;'", "Enter"],
    ["ShiftLeft", ..."zxcvbnm,./", "ShiftRight"],
    ["Space"]
  ];
  const keys = new Map();
  const legends = new Map();
  const targets = new Map();
  const flashes = new Map();

  function buildKeyboard() {
    // Keep the legends above the moving hands in one shared layer.
    const labels = document.createElement("div");
    labels.className = "legends";
    overlay.after(labels);
    for (const row of rows) {
      const line = document.createElement("div");
      line.className = "kb__row";
      const labelLine = document.createElement("div");
      labelLine.className = "legend-row";
      for (const id of row) {
        const [label, width, assigned, char] = special[id] || [id.toUpperCase(), 4, null, id];
        const index = char ? symbols.indexOf(char) : -1;
        const physical = symbolCodes[index] || (special[id] ? id : "Key" + label);
        const finger = assigned || Object.keys(assignments).find(name => assignments[name].includes(char));
        const key = document.createElement("span");
        key.className = "kb__key";
        key.style.gridColumnEnd = "span " + width;
        key.dataset.code = physical;
        key.dataset.finger = finger;
        const legend = document.createElement("span");
        if (index >= 0) {
          const upper = document.createElement("small");
          upper.textContent = shifted[index];
          legend.append(upper);
        }
        legend.append(label);
        const cell = document.createElement("span");
        cell.className = "legend";
        cell.style.gridColumnEnd = key.style.gridColumnEnd;
        if (physical === "Space") cell.style.gridColumnStart = "16";
        if (physical === "KeyF" || physical === "KeyJ") cell.classList.add("home-key");
        cell.append(legend);
        labelLine.append(cell);
        legends.set(key, cell);
        line.append(key);
        keys.set(physical, key);
        if (!char) continue;
        targets.set(char, { key, finger });
        const upper = index >= 0 ? shifted[index] : char.toUpperCase();
        if (upper !== char) {
          targets.set(upper, { key, finger, shift: finger.startsWith("l-") ? "ShiftRight" : "ShiftLeft" });
        }
      }
      keyboard.append(line);
      labels.append(labelLine);
    }
  }

  const homes = {
    pinky:  { keys: ["KeyA", "Semicolon"], x: -143, y: 29, width: .83 },
    ring:   { keys: ["KeyS", "KeyL"], x: -54, y: 0, width: .94 },
    middle: { keys: ["KeyD", "KeyK"], x: 39, y: -9, width: 1 },
    index:  { keys: ["KeyF", "KeyJ"], x: 128, y: 6, width: .98 },
    thumb:  { keys: ["Space", "Space"], x: 157, y: 162, width: 1.15 }
  };
  const hands = [];
  const centers = new Map();
  const fingers = new Map();
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const limitLength = value => clamp(value, .92, 1.08);
  const wristY = 275;
  const contactY = 185;
  let target;
  let tapTimer;
  let tappedKey;

  function svg(parent, tag, attributes) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    parent.append(node);
    return node;
  }

  const rig = document.createElement("div");
  rig.className = "rig";

  function buildHands() {
    overlay.append(rig);
    for (const side of ["l", "r"]) {
      const sign = side === "l" ? 1 : -1;
      const element = document.createElement("div");
      element.className = "hand";
      element.id = side === "l" ? "hand-left" : "hand-right";
      const palm = document.createElement("div");
      palm.className = "palm";
      palm.style.transform = "scaleX(" + sign + ")";
      element.append(palm);
      rig.append(element);

      // Each reusable surface has tight bounds. Only its transform changes
      // during a reach, so the browser can composite the existing pixels.
      const body = svg(palm, "svg", { class: "wrist", viewBox: "-200 -55 430 490" });
      svg(body, "path", {
        class: "palm-fill",
        d: "M-112 430 Q-99 321 -124 266 Q-177 178 -182 33 Q-178 9 -146 5 " +
          "Q-45 -35 42 -28 Q139 -26 161 9 Q165 87 195 154 Q203 202 154 266 Q125 313 132 430"
      });
      svg(body, "path", {
        class: "palm-edge",
        d: "M-112 430 Q-99 321 -124 266 Q-177 178 -182 33 M195 154 Q203 202 154 266 Q125 313 132 430"
      });
      for (const name of Object.keys(homes)) {
        const id = side + "-" + name;
        const finger = document.createElement("div");
        finger.className = "finger";
        finger.dataset.finger = id;
        palm.append(finger);
        const pad = document.createElement("div");
        pad.className = "pad";
        finger.append(pad);
        const art = svg(pad, "svg", { class: "tip-art", viewBox: "-55 -235 110 265" });
        const gradient = svg(svg(art, "defs", {}), "linearGradient", {
          id: id + "-light", x1: 0, x2: 0, y1: 0, y2: 1
        });
        svg(gradient, "stop", { offset: ".55", "stop-color": "var(--signal)" });
        svg(gradient, "stop", { offset: "1", "stop-color": "var(--signal)", "stop-opacity": 0 });
        finger.style.setProperty("--light", "url(#" + id + "-light)");
        svg(art, "use", { href: "#digit", class: "silhouette" });
        svg(art, "circle", { class: "halo", cx: 0, cy: -contactY, r: 32 });
        svg(art, "circle", { class: "contact", cx: 0, cy: -contactY, r: 32 });
        fingers.set(id, finger);
      }
      hands.push({ side, sign, element, poses: new Map() });
    }
  }

  function measure() {
    if (toggleHands.getAttribute("aria-pressed") === "false") return;
    const bounds = overlay.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const scaleX = bounds.width / 1500;
    const scaleY = bounds.height / 825;
    for (const [code, key] of keys) {
      const box = key.getBoundingClientRect();
      centers.set(code, new DOMPoint(
        (box.left + box.width / 2 - bounds.left) / scaleX,
        (box.top + box.height / 2 - bounds.top) / scaleY
      ));
    }
    rig.style.transform = "scale(" + scaleX + "," + scaleY + ")";
    rig.style.setProperty("--unit", 1 / scaleX);
    for (const hand of hands) hand.poses.clear();
    pose(false);
  }

  function restPose(side, sign) {
    const tips = {};
    for (const [name, joint] of Object.entries(homes)) {
      const key = centers.get(joint.keys[side === "l" ? 0 : 1]);
      tips[name] = new DOMPoint(key.x - (name === "thumb" ? sign * 39 : 0), key.y);
    }
    return { tips, x: (tips.pinky.x + tips.index.x) / 2, y: tips.middle.y + 174 };
  }

  function solvePose({ side, sign }, key) {
    const joints = [];
    const rest = restPose(side, sign);
    const active = key?.dataset.finger.slice(2);
    const goal = key && centers.get(key.dataset.code);
    const dx = goal ? goal.x - rest.tips[active].x : 0;
    const dy = goal ? goal.y - rest.tips[active].y : 0;
    const angle = clamp(dx * .06, -8, 8);
    // Rotate around the wrist, then solve the fingertip in the mirrored palm frame.
    const frame = new DOMMatrix()
      .translate(rest.x + dx * .58, rest.y + dy * .58)
      .translate(0, wristY).rotate(angle).translate(0, -wristY);
    const localGoal = goal && goal.matrixTransform(frame.inverse());
    let extraX = 0;
    let extraY = 0;
    for (const [name, joint] of Object.entries(homes)) {
      const finger = fingers.get(side + "-" + name);
      const selected = name === active;
      const tipX = selected ? localGoal.x : rest.tips[name].x - rest.x;
      const tipY = selected ? localGoal.y : rest.tips[name].y - rest.y;
      const vx = sign * tipX - joint.x;
      const vy = tipY - joint.y;
      const distance = Math.hypot(vx, vy);
      const length = limitLength(distance / contactY);
      const remainder = distance ? 1 - length * contactY / distance : 0;
      let x = joint.x;
      let y = joint.y;
      if (selected) {
        // Transfer excess reach to the wrist instead of detaching the knuckle.
        extraX = sign * vx * remainder;
        extraY = vy * remainder;
      } else {
        x += vx * remainder;
        y += vy * remainder;
      }
      const rotation = Math.atan2(vx, -vy) * 180 / Math.PI;
      const transform = "translate(" + x + "px," + y + "px) rotate(" + rotation +
        "deg) scale(" + joint.width + "," + length + ")";
      joints.push({ finger, selected, transform });
    }
    const origin = new DOMPoint(extraX, extraY).matrixTransform(frame);
    return {
      transform: "translate(" + origin.x + "px," + origin.y + "px) rotate(" + angle + "deg)",
      joints
    };
  }

  function reachHand(hand, key, animate) {
    if (!hand.poses.has(key)) hand.poses.set(key, solvePose(hand, key));
    const nextPose = hand.poses.get(key);
    if (hand.current === nextPose) return;
    hand.current = nextPose;
    hand.element.classList.toggle("moving", animate && !reduced.matches);
    hand.element.style.transform = nextPose.transform;
    for (const { finger, selected, transform } of nextPose.joints) {
      finger.classList.toggle("active", selected);
      finger.style.transform = transform;
    }
  }

  function pose(animate = true) {
    if (!centers.size || toggleHands.getAttribute("aria-pressed") === "false") return;
    const shift = target?.shift && keys.get(target.shift);
    for (const hand of hands) {
      const key = [tappedKey, target?.key, shift].find(key => key?.dataset.finger.startsWith(hand.side));
      reachHand(hand, key, animate);
    }
  }

  let language = "Python";
  let pool;
  let title;
  let text = "";
  let position = 0;
  let glyphs = [];
  let scrollPositions = [];
  let currentGlyph;
  let currentLine;
  let scrollLeft = 0;

  // Glyph dimensions only change when the snippet, font or viewport changes.
  // Read them together so typing never forces a synchronous layout.
  function measureLesson() {
    const lead = lesson.clientWidth * .65;
    scrollPositions = [];
    for (const line of lesson.children) {
      const top = Math.max(0, line.offsetTop - line.offsetHeight);
      for (const glyph of line.children) {
        scrollPositions.push({ left: Math.max(0, glyph.offsetLeft - lead), top });
      }
    }
    if (pool && glyphs[position]) scrollToCharacter(true);
  }

  function scrollToCharacter(resized = false) {
    const line = glyphs[position].parentElement;
    const { left, top } = scrollPositions[position];
    const behavior = resized || reduced.matches ? "instant" : "smooth";
    if (currentLine !== line || resized) lesson.scrollTo({ top, behavior });
    if (currentLine !== line) {
      if (currentLine && scrollLeft) currentLine.scrollLeft = 0;
      currentLine = line;
      scrollLeft = 0;
    }
    if (left !== scrollLeft || resized) line.scrollTo({ left, behavior });
    scrollLeft = left;
  }
  let loadId = 0;
  let errorTimer;
  const next = document.getElementById("next");
  const names = { " ": "Space", "\n": "Enter", "\t": "Tab" };
  const instruction = document.createTextNode("");
  const label = document.createElement("strong");

  function showCharacter() {
    currentGlyph?.classList.remove("current", "wrong");
    currentGlyph = glyphs[position];
    const char = text[position];
    const previous = target;
    target = targets.get(char);
    if (previous?.key !== target?.key) {
      previous?.key.classList.remove("active");
      target?.key.classList.add("active");
    }
    if (previous?.shift !== target?.shift) {
      keys.get(previous?.shift)?.classList.remove("active");
      keys.get(target?.shift)?.classList.add("active");
    }
    if (previous?.finger !== target?.finger) coach.dataset.finger = target?.finger || "";
    const action = char ? "Next line →" : "Next snippet →";
    if (next.textContent !== action) next.textContent = action;
    if (!char) {
      coach.textContent = "Complete · Enter for the next snippet";
    } else {
      currentGlyph.classList.add("current");
      scrollToCharacter();
      label.textContent = names[char] || char;
      let hint = "Type";
      if (target) {
        const [side, name] = target.finger.split("-");
        const finger = (side === "l" ? "Left " : "Right ") + name[0].toUpperCase() + name.slice(1);
        hint = char === " " ? "Use Right Thumb" : "Use " + finger;
        if (target.shift) {
          hint = "Use " + (side === "l" ? "Right" : "Left") + " Pinky (Shift) + " + finger;
        }
      }
      if (instruction.data !== hint + " → ") instruction.data = hint + " → ";
      if (instruction.parentNode !== coach) coach.replaceChildren(instruction, label);
    }
    pose();
  }

  function moveTo(index, typed = false) {
    const start = Math.min(index, position);
    const end = Math.max(index, position);
    for (let i = start; i < end; i++) glyphs[i].classList.toggle("typed", typed);
    position = index;
    showCharacter();
  }

  function renderSnippet() {
    if (!pool) return;
    const snippet = nextSnippetFromPool(pool, title);
    title = snippet.title;
    text = snippet.code.replace(/\r\n?/g, "\n").trimEnd();
    const tokens = tokenizeCode(text, language);
    const fragment = document.createDocumentFragment();
    let line;
    glyphs = [];
    for (let i = 0; i < text.length; i++) {
      if (!i || text[i - 1] === "\n") {
        line = document.createElement("div");
        line.className = "practice-line";
        fragment.append(line);
      }
      const glyph = document.createElement("span");
      glyph.className = "glyph " + tokens[i];
      glyph.textContent = text[i] === "\n" ? "↵" : text[i] === "\t" ? "⇥   " : text[i];
      line.append(glyph);
      glyphs.push(glyph);
    }
    lesson.replaceChildren(fragment);
    position = 0;
    currentLine = null;
    measureLesson();
    showCharacter();
  }

  async function selectLanguage(name) {
    const id = ++loadId;
    language = name;
    pool = null;
    title = null;
    lesson.replaceChildren();
    coach.textContent = "Loading code…";
    for (const button of document.querySelectorAll(".languages button")) {
      button.setAttribute("aria-pressed", String(button.textContent === language));
    }
    const loaded = await loadPool(language, "Easy");
    if (id !== loadId) return;
    pool = loaded;
    renderSnippet();
  }

  // Sample the tap easing once. The compositor can play the entire tap even
  // when the main thread is busy handling the next key.
  const taps = new WeakMap();
  let tapFrames;
  function tapFinger(finger) {
    // A repeated key restarts its own tap, even before the previous one ends.
    const tap = taps.get(finger);
    if (tap) {
      tap.currentTime = 0;
      tap.play();
      return;
    }
    if (!tapFrames) {
      const ease = window.gsap?.parseEase("back.out(1.2)") || (t => 1 - (1 - t) ** 3);
      tapFrames = Array.from({ length: 11 }, (_, i) => ({
        transform: "scaleX(" + (1 + .06 * (1 - ease(i / 10))) + ")"
      }));
    }
    taps.set(finger, finger.firstElementChild.animate(tapFrames, { duration: 145 }));
  }

  function flash(key, wrong) {
    if (!key) return;
    clearTimeout(flashes.get(key));
    const legend = legends.get(key);
    legend.classList.add("pressed");
    legend.classList.toggle("missed", wrong);
    key.classList.add("pressed");
    key.classList.toggle("missed", wrong);
    flashes.set(key, setTimeout(() => {
      key.classList.remove("pressed", "missed");
      legend.classList.remove("pressed", "missed");
      flashes.delete(key);
    }, wrong ? 220 : 120));
    if (wrong || reduced.matches || toggleHands.getAttribute("aria-pressed") === "false") return;
    tapFinger(fingers.get(key.dataset.finger));
  }

  function tap(key) {
    clearTimeout(tapTimer);
    tappedKey = key;
    tapTimer = setTimeout(() => {
      tappedKey = null;
      pose();
    }, 245);
  }

  function practice(event) {
    if (!pool || event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
    const key = event.key;
    if (key === "Escape") {
      event.preventDefault();
      moveTo(0);
      return;
    }
    if (event.target.closest?.("button, input, a") && ["Enter", " ", "Tab"].includes(key)) return;
    const physical = keys.get(event.code);
    if (key === "Shift" || key === "CapsLock") {
      flash(physical, false);
      return;
    }
    if (key === "Backspace") {
      event.preventDefault();
      flash(physical, false);
      tap(physical);
      moveTo(Math.max(0, position - 1));
      return;
    }
    if (position === text.length) {
      if (key === "Enter") {
        event.preventDefault();
        renderSnippet();
      }
      return;
    }
    const indent = key === "Tab" && !event.shiftKey && text[position] === " " &&
      !text.slice(text.lastIndexOf("\n", position - 1) + 1, position).trim();
    if (key === "Tab" && (event.shiftKey || (!indent && text[position] !== "\t"))) return;
    const typed = key === "Enter" ? "\n" : key === "Tab" ? "\t" : key;
    if (typed.length !== 1) return;
    event.preventDefault();
    clearTimeout(tapTimer);
    tappedKey = null;
    const correct = indent || typed === text[position];
    flash(physical || (correct && target?.key), !correct);
    if (!correct) {
      coach.classList.add("shake");
      for (const animation of coach.getAnimations()) animation.currentTime = 0;
      const glyph = glyphs[position];
      glyph.classList.add("wrong");
      clearTimeout(errorTimer);
      errorTimer = setTimeout(() => glyph.classList.remove("wrong"), 220);
      pose();
      return;
    }
    if (indent) {
      tap(physical);
      moveTo(position + text.slice(position).match(/^ +/)[0].length, true);
    } else {
      moveTo(position + 1, true);
    }
  }

  document.addEventListener("keydown", practice);
  coach.addEventListener("animationend", event => {
    if (event.animationName === "shake") coach.classList.remove("shake");
  });
  toggleHands.addEventListener("click", () => {
    const visible = toggleHands.getAttribute("aria-pressed") !== "true";
    toggleHands.setAttribute("aria-pressed", String(visible));
    toggleHands.querySelector("span").textContent = visible ? "On" : "Off";
    keyboard.parentElement.classList.toggle("without-hands", !visible);
    if (visible) measure();
  });
  toggleZones.addEventListener("click", () => {
    const enabled = toggleZones.getAttribute("aria-pressed") !== "true";
    toggleZones.setAttribute("aria-pressed", String(enabled));
    toggleZones.querySelector("span").textContent = enabled ? "On" : "Off";
    document.querySelector(".practice").classList.toggle("without-zones", !enabled);
  });
  document.querySelectorAll(".languages button").forEach(button => {
    button.addEventListener("click", () => selectLanguage(button.textContent));
  });
  document.getElementById("restart").addEventListener("click", () => { if (pool) moveTo(0); });
  next.addEventListener("click", () => {
    if (!pool) return;
    const end = text.indexOf("\n", position);
    if (end < 0) renderSnippet();
    else moveTo(end + 1);
  });
  document.addEventListener("click", event => {
    if (event.target.closest("button, .theme-switch")) lesson.focus({ preventScroll: true });
  });

  function theme(name) {
    if (!["noir", "abyss", "paper"].includes(name)) return;
    document.documentElement.dataset.theme = name;
    document.querySelector('input[value="' + name + '"]').checked = true;
  }
  theme(document.documentElement.dataset.theme);
  document.querySelector(".theme-switch").addEventListener("change", event => {
    theme(event.target.value);
    try { localStorage.setItem("typero.theme", event.target.value); } catch {}
  });
  window.addEventListener("storage", event => {
    if (event.key === "typero.theme") theme(event.newValue);
  });

  buildKeyboard();
  buildHands();
  new ResizeObserver(measure).observe(keyboard);
  new ResizeObserver(measureLesson).observe(lesson);
  document.fonts?.ready.then(measureLesson);
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      for (const animation of overlay.getAnimations({ subtree: true })) animation.cancel();
    }
    pose(false);
  });
  selectLanguage(language);
})();

