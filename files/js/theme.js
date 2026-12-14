(() => {
  let value = "abyss";
  try {
    if (localStorage.getItem("typero.theme") === "paper") value = "paper";
    if (localStorage.getItem("typero.theme") !== value) localStorage.setItem("typero.theme", value);
  } catch {}
  document.documentElement.dataset.theme = value;
})();
