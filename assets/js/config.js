// As chaves privadas ficam no Supabase. Ative a loja após instalar o SQL e a função.
// ⚠️ PREENCHA ANTES DO DEPLOY:
// 1. Crie NOVO projeto Supabase (não use o antigo com dados reais)
// 2. Cole URL + anon key abaixo
// 3. No painel Supabase: Authentication → Settings → Email Templates → Configure SMTP (SendGrid/Resend free tier)
// 4. No painel Supabase: SQL Editor → Execute supabase_schema.sql + migrations/*.sql
// 5. No painel Supabase: Edge Functions → Deploy moonlight-store com secrets (aba Settings → Secrets)
// 6. Turnstile: https://dash.cloudflare.com → Turnstile → Create site → cole Site Key abaixo + Secret no Edge Function
// 7. Pix: Gere chave Pix (CNPJ/CPF/e-mail/aleatória) no banco → cole abaixo
// 8. Discord: Crie webhook no canal privado #📦-pedidos → URL no Edge Function secret DISCORD_WEBHOOK_URL
//    Crie Application em https://discord.com/developers/applications → Bot token + Public Key + Staff Role IDs → Secrets

export const config = Object.freeze({
  liveEnabled: true,         // 🚀 ATIVADO PARA PRODUÇÃO
  accountEnabled: true,
  supabaseUrl: "https://mpnvsladoojuyuaflgkj.supabase.co",
  supabaseKey: "sb_publishable_NXt_qjZ0EG5W4zKopotwKg_Zx5CKIAl",
  captchaSiteKey: "",          // Opcional
  pix: { key: "c0e28373-0aaa-4076-a241-0bfe9e293cf9", merchantName: "Gabriel Santos Medeiros", merchantCity: "SAO PAULO" },
  discordInvite: "https://discord.gg/8BqZvkKVbZ",
  ticketUrl: "https://discord.com/channels/1576361138399219933/1576372510859985139",
  supportEmail: "suporte.moonlightstore1@gmail.com",
  supportHours: "Seg–Sex 12h30 às 21h · Sáb–Dom 12h30 à meia-noite",
  // Verificação (página oculta /verificar.html)
  verify: {
    discordClientId: "1577150342108291184",   // Client ID do app Discord
    edgeFunction: "discord-verify",           // Nome da Edge Function no Supabase
  }
});

const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
export const localEditor = local && !config.liveEnabled;
export const demoMode = local && new URLSearchParams(location.search).get("demo") === "1";
export const simulated = localEditor || demoMode;
