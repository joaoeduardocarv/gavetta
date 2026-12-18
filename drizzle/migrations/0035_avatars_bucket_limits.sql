-- Auditoria S8: o bucket público `avatars` aceitava qualquer tipo e tamanho
-- de arquivo (o limite existia só no navegador). O app envia apenas o recorte
-- em JPEG (AvatarPickerDialog), bem abaixo de 2 MB. Arquivos já enviados não
-- são afetados; o limite vale para novos uploads.
--
-- Idempotente. Reversão (manual):
--   UPDATE storage.buckets SET file_size_limit = NULL, allowed_mime_types = NULL WHERE id = 'avatars';

UPDATE storage.buckets
SET file_size_limit = 2097152,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'avatars';
