import { config, demoMode, localEditor, simulated } from "./config.js";
import { demoStore } from "./demo.js";
import { safeURL } from "./ui.js";
import { localData } from "./content.js";
import { selectProductRows } from "./product-data.js";

const sdkUrl = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js";
const scripts = new Map();
const clients = new Map();

function isPublishable(key) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  try { return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "anon"; }
  catch { return false; }
}

const validConnection = Boolean(safeURL(config.supabaseUrl) && isPublishable(config.supabaseKey));
export const configured = config.liveEnabled && validConnection;
export const accountConfigured = (configured || config.accountEnabled && validConnection) &&
  !demoMode && ["http:", "https:"].includes(location.protocol);

export function loadScript(src, available, integrity) {
  if (available()) return Promise.resolve();
  if (!scripts.has(src)) {
    scripts.set(src, new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        scripts.delete(src);
        script.remove();
        reject(new Error("Não foi possível carregar um recurso. Tente novamente."));
      };
      const timeout = setTimeout(fail, 12000);
      script.src = src;
      if (integrity) {
        script.integrity = integrity;
        script.crossOrigin = "anonymous";
      }
      script.onload = () => { clearTimeout(timeout); if (available()) resolve(); else fail(); };
      script.onerror = () => { clearTimeout(timeout); fail(); };
      document.head.append(script);
    }));
  }
  return scripts.get(src);
}

async function loadClient(scope) {
  if (!clients.has(scope)) {
    await loadScript(sdkUrl, () => typeof window.supabase?.createClient === "function",
      "sha384-A97u3Qnt9GZHURO9YJZRe7VQgGUeFzcv6I1oIGnUTxQrCxnpQMwR0/G8F2zt9abZ");
    if (!clients.has(scope)) {
      const client = window.supabase.createClient(config.supabaseUrl, config.supabaseKey, {
        auth: { storageKey: "moonlight-" + scope + "-auth-v2", detectSessionInUrl: scope === "shop", flowType: "pkce" }
      });
      clients.set(scope, client);
    }
  }
  return clients.get(scope);
}

export async function getClient(scope = "shop") {
  if (!configured) throw new Error("A conexão da loja ainda não foi configurada.");
  return loadClient(scope);
}

export async function getAccountClient(scope = "shop") {
  if (!accountConfigured) throw new Error("O login não está disponível neste endereço.");
  return loadClient(scope);
}

export async function providerEnabled(provider) {
  const response = await fetch(new URL("auth/v1/settings", config.supabaseUrl + "/"), {
    headers: { apikey: config.supabaseKey },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Não foi possível consultar as opções de login.");
  return (await response.json()).external?.[provider] === true;
}

export async function catalog() {
  if (demoMode) return demoStore.catalog();
  if (localEditor) {
    const data = localData();
    const categories = data.categories.filter(row => row.active).sort((a, b) => a.sort_order - b.sort_order);
    return { categories, products: data.products.filter(row => row.active && (!row.category_id || categories.some(item => item.id === row.category_id))) };
  }
  const client = await getClient();
  const [categories, products] = await Promise.all([
    client.from("categories").select("id,slug,name,icon,description").eq("active", true).order("sort_order").order("name"),
    selectProductRows(client, "id,name,slug,description,category_id,price,compare_at_price,image_url,badge,stock,is_featured,delivery_mode,delivery_info",
      query => query.eq("active", true).order("is_featured", { ascending: false }).order("created_at", { ascending: false }))
  ]);
  if (categories.error || products.error) throw new Error("Não foi possível carregar o catálogo. Tente novamente.");
  return { categories: categories.data, products: products.data };
}

export async function storeApi(operation, payload = {}, scope = "shop") {
  if (simulated && scope === "shop") return demoStore.api(operation, payload);
  const client = await getClient(scope);
  let body = { operation, ...payload };
  if (payload.file) {
    body = new FormData();
    body.set("operation", operation);
    body.set("number", String(payload.number));
    body.set("file", payload.file);
  }
  const { data, error } = await client.functions.invoke("moonlight-store", { body });
  if (error) {
    let message = "A operação não foi concluída. Tente novamente.";
    try {
      const response = await error.context?.json();
      if (typeof response?.message === "string") message = response.message;
    } catch { /* a falha pode não ter corpo JSON */ }
    const failure = new Error(message);
    failure.status = error.context?.status;
    throw failure;
  }
  return data;
}

