-- Anúncio pode começar por qualquer loja (Mercado Livre, Amazon, Shopee ou TikTok Shop):
-- o link do Mercado Livre deixa de ser obrigatório, mas todo anúncio precisa de pelo menos um link de compra.
alter table public.produtos alter column link_ml drop not null;

alter table public.produtos drop constraint if exists produtos_um_link;
alter table public.produtos add constraint produtos_um_link
  check (coalesce(link_ml, link_amazon, link_shopee, link_tiktok) is not null);
