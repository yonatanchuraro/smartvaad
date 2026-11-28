-- SmartVaad – 07 migration: let managers delete issues (run once on a project where 01-06 already ran).
-- Manager deletes an issue. The recorded repair cost stays in the ledger (detached from the issue).
-- Returns the photo path so the client can remove the file from Storage.
create or replace function public.delete_issue(p_issue uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v issues;
begin
  select * into v from issues where id = p_issue for update;
  if not found or not app.can_manage(v.building_id) then raise exception 'אין הרשאה'; end if;
  update transactions set issue_id = null where issue_id = p_issue;
  delete from issues where id = p_issue;
  return v.image_path;
end $$;

revoke all on function public.delete_issue(uuid) from public, anon;
grant execute on function public.delete_issue(uuid) to authenticated;

-- delete events must reach other devices through Realtime (filters need the full old row)
alter table issues replica identity full;

drop policy if exists issue_images_delete on storage.objects;
create policy issue_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'issue-images' and app.can_manage(((storage.foldername(name))[1])::uuid));

-- make the API pick up the new function immediately
notify pgrst, 'reload schema';
