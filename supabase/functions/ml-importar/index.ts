// Recebe { url } (link de afiliado do Mercado Livre) e devolve os dados do produto.
// Só quem está na tabela admins pode chamar.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buscarProduto, ehLinkMercadoLivre } from "../_shared/ml.ts";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...cors, "content-type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resposta({ erro: "Use POST" }, 405);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: admin, error: erroAdmin } = await sb.rpc("eh_admin");
  if (erroAdmin || !admin) return resposta({ erro: "Faça login com uma conta autorizada." }, 403);

  let url = "";
  try {
    ({ url } = await req.json());
  } catch {
    return resposta({ erro: "Envie { url }." }, 400);
  }
  url = String(url ?? "").trim();
  if (!ehLinkMercadoLivre(url)) return resposta({ erro: "Esse link não é do Mercado Livre." }, 400);

  try {
    const produto = await buscarProduto(url);
    return resposta({ produto });
  } catch (e) {
    return resposta({ erro: e instanceof Error ? e.message : String(e) }, 502);
  }
});
