-- SmartVaad – 05 storage for issue photos (Supabase only).
-- Objects are stored as  <building_id>/<random>.jpg  inside a private bucket.
insert into storage.buckets (id, name, public) values ('issue-images', 'issue-images', false) on conflict (id) do nothing;

create policy issue_images_read on storage.objects for select to authenticated
  using (bucket_id = 'issue-images' and app.in_building(((storage.foldername(name))[1])::uuid));

create policy issue_images_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'issue-images'
    and (app.is_tenant_in(((storage.foldername(name))[1])::uuid) or app.can_manage(((storage.foldername(name))[1])::uuid)));

create policy issue_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'issue-images' and app.can_manage(((storage.foldername(name))[1])::uuid));
