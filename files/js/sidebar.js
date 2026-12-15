(() => {
  "use strict";
  const header = document.querySelector(".platform-header");
  if (!header) return;
  const progress = window.TyperoProgress;
  const route = header.dataset.page;
  const node = (tag, text, cls) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const button = (text, click) => {
    const el = node("button", text, "platform-button");
    el.type = "button";
    el.addEventListener("click", click);
    return el;
  };
  function dialog(id, title, type = "") {
    const el = node("dialog", "", ("platform-dialog " + type).trim());
    el.id = id;
    const heading = node("div", "", "platform-dialog-head");
    const h = node("h2", title);
    h.id = id + "-title";
    heading.append(h, button("Close", () => el.close()));
    el.setAttribute("aria-labelledby", h.id);
    el.append(heading);
    el.addEventListener("click", event => {
      if (event.target !== el) return;
      const box = el.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) el.close();
    });
    document.body.append(el);
    return el;
  }
  const drawer = dialog("typero-sidebar", "Typero", "platform-drawer");
  const garage = dialog("typero-garage", "Garage");
  const account = dialog("typero-account", "Cloud Sync");
  const toast = node("div", "", "workspace-toast");
  toast.setAttribute("role", "status");
  document.body.append(toast);
  let toastTimer;
  window.TyperoFeedback = (message, host = document.body) => {
    clearTimeout(toastTimer);
    if (toast.parentElement !== host) host.append(toast);
    toast.textContent = message;
    toastTimer = setTimeout(() => { toast.textContent = ""; }, 3200);
  };
  const openDrawer = () => { if (!document.querySelector("dialog[open]")) drawer.showModal(); };
  const menu = button("☰", openDrawer);
  menu.setAttribute("aria-label", "Open navigation");
  menu.setAttribute("aria-controls", drawer.id);
  menu.setAttribute("aria-keyshortcuts", "Control+B");
  menu.setAttribute("aria-expanded", "false");
  drawer.addEventListener("close", () => menu.setAttribute("aria-expanded", "false"));
  drawer.addEventListener("toggle", () => menu.setAttribute("aria-expanded", String(drawer.open)));
  const brand = node("a", "", "brand platform-brand");
  brand.href = "./index.html";
  brand.setAttribute("aria-label", "Typero home");
  brand.innerHTML = '<span>typero</span>';
  const profile = node("a", "", "user-badge");
  profile.id = "typeroUserBadge";
  profile.href = "./welcome.html?edit=1&next=" + route + ".html";
  profile.title = "Change username";
  const streak = node("span", "", "platform-streak");
  streak.id = "typero-streak";
  header.append(menu, brand, streak, profile);

  function refresh() {
    let name = "driver";
    try { name = (localStorage.getItem("typero.username") || name).trim().replace(/^@+/, ""); } catch {}
    profile.textContent = "@" + name;
    const count = progress.getStats().streak;
    streak.textContent = count + "-day streak";
    streak.setAttribute("aria-label", count + (count === 1 ? " day" : " days") + " in your current streak");
  }
  refresh();
  window.addEventListener("typero:save", refresh);
  window.addEventListener("storage", refresh);
  const navigation = node("nav", "", "platform-links");
  navigation.setAttribute("aria-label", "Practice modes");
  const links = [
    ["Typing Test", "Type", "./index.html", "index", "M3 7h18v10H3z M6 10h2m3 0h2m3 0h2M6 14h2m3 0h7"],
    ["Hand Gesture Course", "Learn", "./hand-gesture.html", "hand-gesture", "M12 6v14M3 5c4-1 6 0 9 2 3-2 5-3 9-2v13c-4-1-6 0-9 2-3-2-5-3-9-2z"],
    ["Race VS", "Race", "./race-vs.html", "race-vs", "M5 21V4m0 1c5-5 9 5 14 0v10c-5 5-9-5-14 0"],
    ["Analytics & Heatmap", "Progress", "./index.html#typero-analytics", "progress", "M4 4v16h16M8 15l4-5 4 2 4-6"],
    ["Weak Keys Trainer", "", "./index.html?mode=weak-keys", "weak"]
  ];
  const rail = node("aside", "", "workspace-rail");
  const primary = node("nav", "", "workspace-nav");
  primary.setAttribute("aria-label", "Workspace");
  rail.append(brand.cloneNode(true), primary);
  header.before(rail);
  function icon(path) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const line = document.createElementNS(svg.namespaceURI, "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    line.setAttribute("d", path);
    svg.append(line);
    return svg;
  }
  for (const [label, shortLabel, href, page, path] of links) {
    const link = node("a", label);
    link.href = href;
    link.dataset.destination = page;
    navigation.append(link);
    if (shortLabel) {
      const item = link.cloneNode(false);
      item.append(icon(path), node("span", shortLabel));
      primary.append(item);
    }
  }
  drawer.append(navigation);
  let typingMode = new URLSearchParams(location.search).get("mode");
  function updateNavigation() {
    const isProgress = route === "index" && location.hash === "#typero-analytics";
    const active = isProgress ? "progress" : route;
    if (route === "index") {
      document.querySelector(".typing-page").hidden = isProgress;
      document.getElementById("typero-analytics").hidden = !isProgress;
      document.body.classList.toggle("workspace-progress", isProgress);
      const next = new URLSearchParams({edit:"1", next:"index.html"});
      if (isProgress) next.set("view", "progress");
      else if (typingMode === "weak-keys") next.set("mode", "weak-keys");
      profile.href = "./welcome.html?" + next;
    }
    for (const link of [...primary.children, ...navigation.children]) {
      const current = link.parentElement === navigation && active === "index" && typingMode === "weak-keys" ? "weak" : active;
      if (link.dataset.destination === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }
  updateNavigation();
  window.addEventListener("typero:typing-mode", event => { typingMode = event.detail; updateNavigation(); });
  if (route === "index") window.addEventListener("hashchange", () => {
    updateNavigation();
    const panel = document.getElementById("typero-analytics");
    if (!panel.hidden) { panel.focus({preventScroll:true}); window.scrollTo(0, 0); }
  });
  navigation.addEventListener("click", event => {
    if (event.target.closest("a")) drawer.close();
  });

  function openGarage() {
    renderGarage();
    if (drawer.open) drawer.close();
    if (!garage.open) garage.showModal();
  }
  const garageBody = node("div", "", "garage-grid");
  const garageStats = node("p", "", "platform-muted");
  garage.append(garageStats, garageBody);
  function renderGarage(focus) {
    const stats = progress.getStats();
    garageStats.textContent = stats.peak + " peak WPM · " + stats.streak + " day streak · " + stats.wins + " Lethal wins";
    garageBody.replaceChildren();
    for (const [group, title] of [["car","Car skins"],["trail","Neon trails"],["hand","Hand materials"]]) {
      const panel = node("section", "", "garage-group");
      panel.append(node("h3", title));
      if (group !== "car") {
        const reset = button("Use default", () => { progress.equip(group, ""); renderGarage(group); });
        reset.dataset.reward = group;
        panel.append(reset);
      }
      for (const item of progress.registry.filter(item => item.group === group)) {
        const unlocked = item.meets(stats);
        const equipped = progress.selected(group)?.id === item.id;
        const itemButton = button("", () => {
          progress.equip(group, item.id);
          renderGarage(item.id);
          window.TyperoFeedback(item.label + " equipped", garage);
        });
        itemButton.dataset.reward = item.id;
        const icon = node("span", "", "garage-swatch");
        icon.style.setProperty("--reward", item.color);
        itemButton.append(icon, node("span", item.label), node("span", equipped ? "Equipped" : unlocked ? "Equip" : item.rule, "platform-muted"));
        itemButton.disabled = !unlocked;
        itemButton.setAttribute("aria-pressed", String(equipped));
        panel.append(itemButton);
      }
      garageBody.append(panel);
    }
    if (focus) garageBody.querySelector('[data-reward="' + focus + '"]')?.focus({preventScroll:true});
  }
  const progressionNav = node("div", "", "platform-links");
  progressionNav.append(button("Garage & Skins", openGarage));
  const leaderboard = node("a","Global Leaderboard");
  leaderboard.href = "./race-vs.html#global-leaderboard";
  progressionNav.append(leaderboard);
  drawer.append(progressionNav);
  const appearance = node("fieldset", "", "theme-switch platform-theme lens-control");
  appearance.innerHTML = '<legend>Appearance</legend><label><input type="radio" name="theme" value="abyss" aria-label="Abyss"><span>Abyss</span></label><label><input type="radio" name="theme" value="paper" aria-label="Paper"><span>Paper</span></label>';
  function openAccount() {
    drawer.close();
    account.showModal();
  }
  drawer.append(appearance, button("Account / Cloud Sync", openAccount));
  const utility = node("div", "", "workspace-utility");
  utility.append(button("Garage", openGarage), button("Appearance", () => {
    openDrawer();
    appearance.querySelector("input:checked")?.focus();
  }), button("Account", openAccount));
  rail.append(utility);
  window.TyperoCloud?.mountAccount(account, profile.href);
  header.addEventListener("click", event => {
    if (event.target === menu) menu.setAttribute("aria-expanded", String(drawer.open));
  });
  window.addEventListener("keydown", event => {
    if (event.ctrlKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "b") {
      event.preventDefault();
      if (drawer.open) drawer.close();
      else { openDrawer(); menu.setAttribute("aria-expanded", String(drawer.open)); }
    }
  }, {capture:true});
  if (route === "race-vs") document.getElementById("race-garage")?.addEventListener("click", openGarage);
})();
