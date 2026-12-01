(() => {
  const loader = document.currentScript;
  const entry = loader.dataset.entry;
  const fromFile = location.protocol === "file:";
  const script = document.createElement("script");

  if (fromFile) {
    for (const link of document.querySelectorAll('a[href="./"], a[href="./#catalogo"]')) {
      link.setAttribute("href", link.getAttribute("href").replace("./", "./index.html"));
    }
  } else {
    script.type = "module";
  }

  script.src = new URL((fromFile ? "file-preview/" : "") + entry + ".js", loader.src).href;
  const start = () => document.body.append(script);
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
