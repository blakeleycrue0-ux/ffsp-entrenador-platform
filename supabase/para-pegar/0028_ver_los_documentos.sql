drop policy if exists "inscripciones: las ve quien administra el club" on storage.objects;
create policy "inscripciones: las ve quien administra el club"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'inscripciones'
    and exists (
      select 1 from club_members cm
      where cm.profile_id = auth.uid()
        and cm.role = 'admin'
        and cm.club_id::text = (storage.foldername(name))[1]
    )
  );
