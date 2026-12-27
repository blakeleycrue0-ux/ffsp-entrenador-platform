-- ════════════════════════════════════════════════════════════════════════════
-- LOS DOCUMENTOS SE SUBÍAN Y NO SE PODÍAN ABRIR
-- ════════════════════════════════════════════════════════════════════════════
--
-- La 0027 creó el cubo `inscripciones` sin ninguna política. Como
-- `storage.objects` tiene RLS, eso no significa «sólo escribe el servidor»:
-- significa que nadie lee, y firmar la dirección de un archivo es leerlo. El
-- club veía el documento en la lista y al pulsar «Ver» no podía abrirlo.
--
-- Sólo lectura, sólo quien administra el club de la ruta (`club/inscripción/
-- archivo`). Subir sigue pasando por la función con la clave de servicio.
-- Se compara como texto: convertir la carpeta a uuid haría reventar la
-- política con cualquier objeto de ruta rara.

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
