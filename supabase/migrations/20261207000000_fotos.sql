-- Espaço para as fotos e prints que a Gey anexa no painel.
-- Leitura pública (a vitrine mostra as fotos); envio e exclusão só para admins.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "admin envia fotos" on storage.objects;
create policy "admin envia fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and public.eh_admin());

drop policy if exists "admin apaga fotos" on storage.objects;
create policy "admin apaga fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and public.eh_admin());
