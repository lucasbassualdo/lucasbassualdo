// Atualiza preço e disponibilidade dos produtos ativos. Agendada pelo pg_cron (ver supabase/README.md).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buscarPrecoAtual } from "../_shared/ml.ts";

Deno.serve(async (req) => {
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (req.headers.get("Authorization") !== `Bearer ${chave}`) {
    return new Response("não autorizado", { status: 401 });
  }
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, chave);

  const { data: produtos, error } = await sb
    .from("produtos")
    .select("id, ml_item_id")
    .eq("ativo", true)
    .not("ml_item_id", "is", null)
    .or(`expira_em.is.null,expira_em.gt.${new Date().toISOString()}`);
  if (error) return new Response(error.message, { status: 500 });

  let ok = 0;
  const falhas: string[] = [];
  for (const p of produtos ?? []) {
    try {
      const atual = await buscarPrecoAtual(p.ml_item_id);
      await sb
        .from("produtos")
        .update({ ...atual, preco_atualizado_em: new Date().toISOString() })
        .eq("id", p.id);
      ok++;
    } catch (e) {
      falhas.push(`${p.ml_item_id}: ${e}`);
    }
  }
  return new Response(JSON.stringify({ atualizados: ok, falhas }), {
    headers: { "content-type": "application/json" },
  });
});
