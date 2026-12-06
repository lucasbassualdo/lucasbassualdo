// Atualiza preço e disponibilidade dos produtos ativos. Agendada pelo pg_cron (ver supabase/README.md).
// Pode ser chamada com a chave anon (pública): ela só atualiza produtos cujo preço tem mais de 1 hora,
// então chamadas repetidas não fazem nada além disso. A chave secreta fica só dentro da função.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { buscarPrecoAtual } from "../_shared/ml.ts";

const UMA_HORA = 60 * 60 * 1000;

Deno.serve(async () => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const agora = new Date();

  const { data: produtos, error } = await sb
    .from("produtos")
    .select("id, ml_item_id")
    .eq("ativo", true)
    .not("ml_item_id", "is", null)
    .lt("preco_atualizado_em", new Date(agora.getTime() - UMA_HORA).toISOString())
    .or(`expira_em.is.null,expira_em.gt.${agora.toISOString()}`)
    .limit(200);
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
