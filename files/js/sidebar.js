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
  const openDrawer = () => { if (!document.querySelector("dialog[open], .intro-splash:not([hidden]):not(.is-leaving)")) drawer.showModal(); };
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
  brand.innerHTML = '<img src="./assets/logo/glass-128.webp" alt="" class="brand__logo" width="28" height="28"><span>typero</span>';
  const profile = node("a", "", "user-badge");
  profile.id = "typeroUserBadge";
  profile.href = "./welcome.html?edit=1&next=" + route + ".html";
  profile.title = "Change username";
  const streak = node("span", "", "platform-streak");
  streak.id = "typero-streak";
  header.append(menu, brand, profile, streak);

  function refresh() {
    let name = "driver";
    try { name = (localStorage.getItem("typero.username") || name).trim().replace(/^@+/, ""); } catch {}
    profile.textContent = "@" + name;
    const count = progress.getStats().streak;
    streak.textContent = "🔥 " + count + "d";
    streak.setAttribute("aria-label", "Daily streak, " + count + " days");
  }
  refresh();
  window.addEventListener("typero:save", refresh);
  window.addEventListener("storage", refresh);
  const navigation = node("nav", "", "platform-links");
  navigation.setAttribute("aria-label", "Practice modes");
  const links = [
    ["Typing Test", "./index.html", route === "index"],
    ["Hand Gesture Course", "./hand-gesture.html", route === "hand-gesture"],
    ["Race VS", "./race-vs.html", route === "race-vs"],
    ["Weak Keys Trainer", "./index.html?mode=weak-keys", false]
  ];
  for (const [label, href, active] of links) {
    const link = node("a", label);
    link.href = href;
    if (active) link.setAttribute("aria-current", "page");
    navigation.append(link);
  }
  drawer.append(navigation);
  if (route === "index") {
    window.addEventListener("typero:typing-mode", event => {
      const weak = event.detail === "weak-keys";
      const [active, inactive] = weak
        ? [navigation.lastElementChild, navigation.firstElementChild]
        : [navigation.firstElementChild, navigation.lastElementChild];
      active.setAttribute("aria-current", "page");
      inactive.removeAttribute("aria-current");
    });
  }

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
        const itemButton = button("", () => { progress.equip(group, item.id); renderGarage(item.id); });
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
  function openAnalytics() {
    drawer.close();
    if (route === "index") {
      const el = document.getElementById("typero-analytics");
      el?.scrollIntoView({block:"start"});
      el?.focus({preventScroll:true});
    } else location.href = "./index.html#typero-analytics";
  }

  const progressionNav = node("div", "", "platform-links");
  progressionNav.append(node("h3","Progression"), button("Garage & Skins", openGarage), button("Analytics & Heatmap", openAnalytics));
  const leaderboard = node("a","Global Leaderboard");
  leaderboard.href = "./race-vs.html#global-leaderboard";
  progressionNav.append(leaderboard);
  drawer.append(progressionNav);
  const appearance = node("fieldset", "", "theme-switch platform-theme");
  appearance.innerHTML = '<legend>Appearance</legend><label><input type="radio" name="theme" value="abyss" aria-label="Abyss"><span>Abyss</span></label><label><input type="radio" name="theme" value="paper" aria-label="Paper"><span>Paper</span></label>';
  drawer.append(appearance, button("Account / Cloud Sync", () => {
    drawer.close();
    account.showModal();
  }));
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
