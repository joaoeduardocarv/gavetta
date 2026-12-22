-- Dia 6: o agendamento "refresh-productions-weekly" rodava a cada 6 h (0 */6 * * *)
-- e reconsultava no TMDB todos os títulos das gavetas (1.229 em 22/12/2026),
-- milhares de chamadas por dia. Streaming e episódios já são atualizados pela
-- rotina de avisos (content-update-check-6h). Passa a rodar uma vez por semana,
-- domingo às 04:17 de Brasília (07:17 UTC), como o nome indica.
-- Só muda o horário: o comando (com a chave que já está no agendamento) fica igual.
-- Reverter: SELECT cron.alter_job(jobid, schedule => '0 */6 * * *') FROM cron.job WHERE jobname = 'refresh-productions-weekly';
SELECT cron.alter_job(jobid, schedule => '17 7 * * 0')
FROM cron.job
WHERE jobname = 'refresh-productions-weekly';
