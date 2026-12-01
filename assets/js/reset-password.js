import { simulated } from "./config.js";
import { accountConfigured, getAccountClient } from "./supabase-client.js";
import { $, setNotice, busy } from "./ui.js";

export async function initResetPassword() {
  const notice = $("#reset-notice");
  const form = $("#reset-form");
  const submit = $("#reset-submit");

  form.addEventListener("submit", event => event.preventDefault());

  if (!accountConfigured) {
    setNotice(notice, location.protocol === "file:" ? "Para redefinir a senha, abra a loja pelo endereço hospedado ou pela prévia HTTP."
      : simulated ? "Modo demonstração. A redefinição de senha não está disponível."
      : "A redefinição de senha está indisponível no momento.", true);
    return;
  }

  try {
    const client = await getAccountClient("recovery");
    const redirectTo = new URL("atualizar-senha.html", location.href).href;

    form.addEventListener("submit", () => {
      if (submit.disabled) return;
      const email = $("input[name=email]", form).value.trim();
      if (!email) {
        setNotice(notice, "Informe seu e-mail.", true);
        return;
      }
      busy(submit, "Enviando…", async () => {
        setNotice(notice, "");
        try {
          const result = await client.auth.resetPasswordForEmail(email, { redirectTo });
          if (result.error) throw result.error;
          form.reset();
          setNotice(notice, "Se o e-mail estiver cadastrado, você receberá o link de redefinição em breve. Verifique também a pasta de spam.", false);
        } catch {
          setNotice(notice, "Não foi possível enviar. Confira o e-mail ou tente novamente.", true);
        }
      });
    });
  } catch {
    setNotice(notice, "Não foi possível carregar a página. Tente novamente mais tarde.", true);
  }
}

document.addEventListener("DOMContentLoaded", initResetPassword);
