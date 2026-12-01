import { simulated, config } from "./config.js";
import { accountConfigured, configured, getAccountClient, loadScript, providerEnabled, storeApi } from "./supabase-client.js";
import { $, $$, action, el, formatMoney, orderDate, setNotice, statusBadge } from "./ui.js";

export async function initAccount(selectOrder) {
  const portal = $("#conta");
  const notice = $("#account-notice");
  const controls = $("#account-providers");
  const form = $("#account-form");
  const submit = $("button[type=submit]", form);
  const toggle = $("#account-toggle");
  const { email, password, full_name: fullName, contact_phone: phone, password_confirmation: confirmation } = form.elements;
  const signupFields = $$("[data-signup-field]", form);
  const title = $("#account-title");
  const intro = $(".account-intro", portal);
  const loginIntro = intro.textContent;
  const profile = $("#account-profile");
  const brandMark = $(".account-mark", portal);
  const passwordToggle = $("#account-password-toggle");
  const history = $("#order-history");
  const logout = $("#account-logout");
  const providers = $$("[data-provider]", controls);
  const buttons = [submit, toggle, passwordToggle, logout, ...providers];
  let creating = false;
  let user;
  let historyRevision = 0;
  let turnstileWidgetId;
  let turnstileToken = "";

  const motion = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  const orbits = $(".account-orbits", portal);
  let portalBounds;
  portal.addEventListener("pointermove", event => {
    if (!motion.matches || event.pointerType === "touch") return;
    const bounds = portalBounds ??= portal.getBoundingClientRect();
    const x = (0.5 - (event.clientX - bounds.left) / bounds.width) * 24;
    const y = (0.5 - (event.clientY - bounds.top) / bounds.height) * 16;
    orbits.style.transform = "translate3d(" + x + "px, " + y + "px, 0)";
  });
  function resetOrbits() {
    portalBounds = undefined;
    orbits.style.removeProperty("transform");
  }
  portal.addEventListener("pointerleave", resetOrbits);
  window.addEventListener("scroll", () => { portalBounds = undefined; }, { passive: true });
  if (typeof ResizeObserver === "function") new ResizeObserver(resetOrbits).observe(portal);
  if (typeof IntersectionObserver === "function") new IntersectionObserver(([entry]) => {
    portal.toggleAttribute("data-offscreen", !entry.isIntersecting);
  }).observe(portal);

  async function loadHistory() {
    const revision = ++historyRevision;
    history.hidden = false;
    try {
      const rows = await storeApi("history");
      if (revision !== historyRevision) return;
      history.replaceChildren(el("h3", {}, simulated ? "Histórico de pedidos simulados" : "Histórico de pedidos"),
        !rows.length && el("p", { class: "muted" }, "Você ainda não tem pedidos neste histórico."),
        ...rows.map(order => el("div", { class: "summary-row account-order" },
          el("span", {}, "#" + order.number + " · " + orderDate(order.created_at)),
          statusBadge(order.status), el("strong", {}, formatMoney(order.total_cents)),
          action("Ver detalhes", () => selectOrder(order.number), "link-button"))));
    } catch {
      if (revision === historyRevision) {
        history.replaceChildren(el("p", { class: "muted" }, "Não foi possível carregar o histórico. Consulte sua compra pelo código privado."));
      }
    }
  }

  async function showSession(session) {
    historyRevision++;
    user = session?.user;
    const signedIn = Boolean(user && !user.is_anonymous);
    controls.hidden = signedIn;
    logout.hidden = !signedIn;
    profile.hidden = !signedIn;
    brandMark.hidden = signedIn;
    title.textContent = signedIn ? "Meu perfil" : "Minha conta";
    intro.textContent = signedIn ? "Sua conta na Moonlight Store." : loginIntro;
    if (signedIn) {
      const metadata = user.user_metadata || {};
      const name = [metadata.full_name, metadata.name, metadata.display_name]
        .find(value => typeof value === "string" && value.trim())?.trim() || "Cliente Moonlight";
      const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("");
      $("#profile-initials").textContent = initials.toLocaleUpperCase("pt-BR");
      $("#profile-name").textContent = name;
      $("#profile-email").textContent = user.email || "";
      setNotice(notice, "");
    }
    history.hidden = true;
    history.replaceChildren();
    if (simulated || (configured && user)) await loadHistory();
  }

  function setMode(signUp) {
    creating = signUp;
    password.value = "";
    confirmation.value = "";
    showPassword(false);
    password.autocomplete = signUp ? "new-password" : "current-password";
    email.autocomplete = signUp ? "email" : "username";
    if (signUp) password.minLength = 8;
    else password.removeAttribute("minlength");
    for (const field of signupFields) {
      field.hidden = !signUp;
      $("input", field).disabled = !signUp;
    }
    title.textContent = signUp ? "Crie sua conta" : "Minha conta";
    intro.textContent = signUp ? "Cadastre-se para acompanhar seus pedidos na Moonlight Store. Use pelo menos 8 caracteres na senha." : loginIntro;
    submit.textContent = signUp ? "Criar minha conta" : "Entrar";
    toggle.textContent = signUp ? "Já tenho conta" : "Criar conta";
    
    // Turnstile: renderizar apenas no modo cadastro
    if (signUp && config.captchaSiteKey) {
      renderTurnstile().catch(() => {
        if (creating) setNotice(notice, "Não foi possível carregar a verificação. Tente novamente.", true);
      });
    } else {
      removeTurnstile();
    }
  }
  
  async function renderTurnstile() {
    if ($("#account-turnstile")) return;
    const container = el("div", { id: "account-turnstile", class: "account-turnstile" });
    submit.before(container);
    try {
      await loadScript("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
        () => typeof window.turnstile?.render === "function");
      if (!container.isConnected || !creating) return;
      turnstileWidgetId = window.turnstile.render(container, {
        sitekey: config.captchaSiteKey,
        theme: "dark",
        size: "flexible",
        callback: token => { turnstileToken = token; },
        "expired-callback": () => { turnstileToken = ""; },
        "error-callback": () => { turnstileToken = ""; }
      });
    } catch (error) {
      container.remove();
      throw error;
    }
  }
  
  function removeTurnstile() {
    if (turnstileWidgetId !== undefined) {
      window.turnstile?.remove(turnstileWidgetId);
      turnstileWidgetId = undefined;
    }
    turnstileToken = "";
    const container = $("#account-turnstile");
    if (container) container.remove();
  }

  function showPassword(visible) {
    password.type = visible ? "text" : "password";
    passwordToggle.textContent = visible ? "Ocultar" : "Mostrar";
    passwordToggle.setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
    passwordToggle.setAttribute("aria-pressed", String(visible));
  }

  async function run(button, work) {
    if (button.disabled) return;
    for (const control of buttons) control.disabled = true;
    button.setAttribute("aria-busy", "true");
    setNotice(notice, "Aguarde…");
    try { await work(); }
    catch (error) {
      const message = error?.code === "email_not_confirmed" ? "Confirme seu e-mail antes de entrar."
        : error?.code === "invalid_credentials" ? "Confira seu e-mail e a senha e tente novamente."
        : "Não foi possível concluir. Confira os dados ou tente novamente.";
      setNotice(notice, message, true);
    } finally {
      button.removeAttribute("aria-busy");
      for (const control of buttons) control.disabled = false;
    }
  }

  form.addEventListener("submit", event => event.preventDefault());
  if (!accountConfigured) {
    setNotice(notice, location.protocol === "file:" ? "Para entrar, abra a loja pelo endereço hospedado ou pela prévia HTTP."
      : simulated ? "Modo demonstração. Você pode consultar compras simuladas."
      : "O login está indisponível no momento.");
    if (simulated) await loadHistory();
    return;
  }

  try {
    const initial = new URL(location.href);
    const callbackError = initial.searchParams.has("error") || new URLSearchParams(initial.hash.slice(1)).has("error");
    const callback = callbackError || initial.searchParams.has("code");
    const client = await getAccountClient();
    const redirectTo = new URL("pedidos.html", initial).href;
    const restored = await client.auth.getSession();
    if (restored.error && !callback) throw restored.error;
    await showSession(restored.data?.session);
    if (callback) {
      portal.scrollIntoView({ block: "start" });
      if (callbackError || !user || user.is_anonymous) {
        setNotice(notice, "O login não foi concluído. Tente novamente ou use o código privado do pedido.", true);
      }
    }

    toggle.addEventListener("click", () => {
      setMode(!creating);
      setNotice(notice, "");
      (creating ? fullName : email).focus();
    });
    passwordToggle.addEventListener("click", () => showPassword(password.type === "password"));
    form.addEventListener("submit", () => {
      if (controls.hidden || submit.disabled) return;
      const profile = { full_name: fullName.value.trim().replace(/\s+/g, " ") };
      if (creating) {
        const typedPhone = phone.value.trim();
        const normalizedPhone = typedPhone.replace(/[\s().-]/g, "");
        // Validar Turnstile no cadastro
        if (config.captchaSiteKey && !turnstileToken) {
          setNotice(notice, "Conclua a verificação antes de continuar.", true);
          return;
        }
        const invalid = !profile.full_name ? [fullName, "Informe seu nome completo."]
          : typedPhone && !/^\+?\d{8,15}$/.test(normalizedPhone) ? [phone, "Confira o telefone e inclua o DDD."]
          : password.value !== confirmation.value ? [confirmation, "As senhas precisam ser iguais."] : null;
        if (invalid) {
          const [input, message] = invalid;
          setNotice(notice, message, true);
          input.focus();
          return;
        }
        if (normalizedPhone) profile.contact_phone = normalizedPhone;
      }
      run(submit, async () => {
        const credentials = { email: email.value.trim(), password: password.value };
        const options = { data: profile, emailRedirectTo: redirectTo };
        // Passar captchaToken no signUp se habilitado
        if (creating && config.captchaSiteKey && turnstileToken) {
          options.captchaToken = turnstileToken;
        }
        const result = creating
          ? await (user?.is_anonymous
            ? client.auth.updateUser({ ...credentials, data: profile }, { emailRedirectTo: redirectTo })
            : client.auth.signUp({ ...credentials, options }))
          : await client.auth.signInWithPassword(credentials);
        if (result.error) {
          if (creating && turnstileWidgetId !== undefined) {
            turnstileToken = "";
            window.turnstile.reset(turnstileWidgetId);
          }
          throw result.error;
        }
        if (result.data.session) {
          form.reset();
          setMode(false);
          await showSession(result.data.session);
        } else {
          fullName.value = "";
          phone.value = "";
          setMode(false);
          setNotice(notice, "Se o cadastro puder ser concluído, você receberá um link de confirmação no e-mail.");
        }
      });
    });
    for (const button of providers) button.addEventListener("click", () => run(button, async () => {
      const { provider } = button.dataset;
      if (!await providerEnabled(provider)) {
        const name = provider === "google" ? "Google" : "Discord";
        setNotice(notice, "O login com " + name + " ainda está desativado. Você pode entrar por e-mail.", true);
        return;
      }
      const options = { redirectTo };
      const result = user?.is_anonymous ? await client.auth.linkIdentity({ provider, options })
        : await client.auth.signInWithOAuth({ provider, options });
      if (result.error) throw result.error;
    }));
    logout.addEventListener("click", () => run(logout, async () => {
      const result = await client.auth.signOut({ scope: "local" });
      if (result.error) throw result.error;
      setNotice(notice, "");
      await showSession(null);
      email.focus();
    }));
    for (const button of buttons) button.disabled = false;
  } catch {
    setNotice(notice, "Não foi possível carregar a conta. Ainda é possível consultar pedidos pelo código privado.", true);
    if (simulated) await loadHistory();
  }
}
