import { simulated } from "./config.js";
import { accountConfigured, getAccountClient } from "./supabase-client.js";
import { $, setNotice, busy } from "./ui.js";

export async function initUpdatePassword() {
  const notice = $("#update-notice");
  const form = $("#update-form");
  const submit = $("#update-submit");
  const password = $("input[name=password]", form);
  const confirmation = $("input[name=password_confirmation]", form);

  form.addEventListener("submit", event => event.preventDefault());
  submit.disabled = true;

  if (!accountConfigured) {
    setNotice(notice, location.protocol === "file:" ? "Para atualizar a senha, abra a loja pelo endereço hospedado ou pela prévia HTTP."
      : simulated ? "Modo demonstração. A atualização de senha não está disponível."
      : "A atualização de senha está indisponível no momento.", true);
    return;
  }

  try {
    const url = new URL(location.href);
    const code = url.searchParams.get("code");
    const fragment = new URLSearchParams(url.hash.slice(1));
    const callbackError = url.searchParams.has("error") || fragment.has("error");
    if (url.search || url.hash) history.replaceState(history.state, "", url.pathname);
    const invalidLink = "Link de redefinição inválido ou expirado. Solicite outro e abra-o no navegador em que fez a solicitação.";
    if (!code || callbackError) {
      setNotice(notice, invalidLink, true);
      return;
    }
    const client = await getAccountClient("recovery");
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (error || !data.session || data.redirectType !== "recovery") {
      if (data?.session) await client.auth.signOut({ scope: "local" });
      setNotice(notice, invalidLink, true);
      return;
    }

    let updated = false;
    submit.disabled = false;
    form.addEventListener("submit", () => {
      if (submit.disabled || updated) return;
      if (password.value !== confirmation.value) {
        setNotice(notice, "As senhas precisam ser iguais.", true);
        confirmation.focus();
        return;
      }
      if (password.value.length < 8) {
        setNotice(notice, "Use pelo menos 8 caracteres na senha.", true);
        password.focus();
        return;
      }
      busy(submit, "Atualizando…", async () => {
        setNotice(notice, "");
        try {
          const result = await client.auth.updateUser({ password: password.value });
          if (result.error) throw result.error;
          updated = true;
          form.reset();
          await client.auth.signOut({ scope: "local" }).catch(() => {});
          setNotice(notice, "Senha atualizada com sucesso! Você pode entrar com a nova senha.", false);
          setTimeout(() => {
            location.href = "pedidos.html#conta";
          }, 2000);
        } catch (error) {
          const message = error?.code === "same_password" ? "A nova senha deve ser diferente da atual."
            : error?.code === "weak_password" ? "A senha é muito fraca. Use mais caracteres e variações."
            : "Não foi possível atualizar. Tente novamente.";
          setNotice(notice, message, true);
        }
      }).finally(() => { submit.disabled = updated; });
    });
  } catch {
    setNotice(notice, "Não foi possível carregar a página. Tente novamente mais tarde.", true);
  }
}

document.addEventListener("DOMContentLoaded", initUpdatePassword);
