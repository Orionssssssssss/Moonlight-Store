import { config, demoMode, localEditor } from "./config.js";
import { defaults } from "./store-defaults.js";
import { $, $$, el, safeURL } from "./ui.js";

const storageKey = "moonlight-premium-editor-v1";
export const contentTables = {
  ml_store_settings: "settings", ml_store_cards: "cards", ml_store_events: "events",
  ml_store_legal: "legal", ml_affiliates: "affiliates", ml_vip_members: "vip"
};

export function localData() {
  const base = { ...structuredClone(defaults), vip: [] };
  if (localEditor) {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved) {
        const settings = { ...base.settings, ...saved.settings };
        const previousPalette = { accent: "#edb779", secondary: "#dfb890", background: "#12110f" };
        for (const [field, previous] of Object.entries(previousPalette)) {
          if (settings[field] === previous) settings[field] = base.settings[field];
        }
        return { ...base, ...saved, settings };
      }
    } catch { /* use defaults */ }
  }
  return base;
}

export function storeLocal(data) {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

export function currentEvent(events, now = Date.now()) {
  return events.filter(event => event.active && Date.parse(event.starts_at) <= now && Date.parse(event.ends_at) > now)
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at) || a.id.localeCompare(b.id))[0];
}

export function publicLink(value) {
  if (value === "ticket") return config.ticketUrl;
  if (/^#[\w-]+$/.test(value || "")) return value;
  return safeURL(value);
}

export function catalogImage(value) {
  if (/^assets\/images\/[a-z0-9-]+\.(?:webp|png|jpe?g)$/i.test(value || "")) return value;
  return localEditor && /^data:image\/(?:png|jpeg|webp);base64,/.test(value || "") ? value : safeURL(value);
}

export async function getContent() {
  if (!config.liveEnabled || demoMode) return localData();
  const { getClient } = await import("./supabase-client.js");
  const client = await getClient();
  const fetches = await Promise.all([
    client.from("ml_store_settings").select("*").eq("id", 1).single(),
    client.from("ml_store_cards").select("*").eq("active", true).order("sort_order").order("id"),
    client.from("ml_store_events").select("*").eq("active", true).order("starts_at", { ascending: false }),
    client.from("ml_store_legal").select("*")
  ]);
  if (fetches.some(result => result.error)) throw new Error("Não foi possível carregar as configurações da loja.");
  const [settings, cards, events, legal] = fetches.map(result => result.data);
  return { settings, cards, events, legal };
}

export function applyTheme(settings, event) {
  const theme = event?.layout === "base" ? settings : { ...settings, ...event };
  for (const [name, value] of [["--accent", theme.accent], ["--blue", theme.secondary], ["--backdrop", theme.background]]) {
    if (!/^#[0-9a-f]{6}$/i.test(value || "")) continue;
    const shell = document.body;
    shell.style.setProperty(name, value);
    const premiumName = { "--accent": "--brand-gold", "--backdrop": "--ink" }[name];
    if (premiumName) shell.style.setProperty(premiumName, value);
  }
  document.body.dataset.eventTheme = event?.layout || "base";
}

export function renderSupplier(settings) {
  for (const node of $$("[data-supplier]")) {
    const fields = [settings.supplier_name, settings.supplier_document, settings.supplier_address].filter(Boolean);
    node.hidden = !fields.length;
    node.textContent = fields.join(" · ");
  }
  for (const node of $$("[data-hours]")) if (settings.support_hours) node.textContent = settings.support_hours;
}

export function renderLegal(target, entry) {
  const blocks = (entry.body || "").split(/\n\s*\n/);
  target.replaceChildren(...blocks.map(block => {
    const [head, ...lines] = block.split("\n");
    return lines.length ? el("section", {}, el("h2", {}, head), el("p", {}, lines.join("\n"))) : el("p", {}, head);
  }));
}

export function renderEvents(content, changed = () => {}) {
  const eventBox = $("#event-feature");
  if (!eventBox) return;
  let previous;
  function refresh() {
    const event = currentEvent(content.events);
    if (previous !== (event?.id || "")) {
      previous = event?.id || "";
      applyTheme(content.settings, event);
      eventBox.hidden = !event;
      for (const link of $$("[data-event-link]")) link.hidden = !event;
      if (event) {
        $("#event-name").textContent = event.name;
        $("#event-offer").textContent = event.description;
        $("#event-discount").textContent = event.discount_percent ? Number(event.discount_percent) + "% OFF" : "Moonlight";
        $("#event-coupon").hidden = !event.featured_coupon;
        $("#event-coupon").textContent = event.featured_coupon ? "Usar " + event.featured_coupon : "";
        $("#event-coupon").dataset.code = event.featured_coupon || "";
      }
      changed(event);
    }
    if (!event) return;
    let left = Math.max(0, Math.ceil((Date.parse(event.ends_at) - Date.now()) / 1000));
    const days = Math.floor(left / 86400);
    left %= 86400;
    const parts = [days, Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60];
    $$("[data-time]", eventBox).forEach((box, index) => {
      const value = String(parts[index]).padStart(2, "0");
      if (box.textContent !== value) box.textContent = value;
    });
  }
  refresh();
  setInterval(refresh, 1000);
}

