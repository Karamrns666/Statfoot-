-- Performance des lectures (à exécuter une fois dans Supabase › SQL Editor ; sans effet sur les données).
-- 1. Lecture complète des données publiques (serveur /api/data et /api/home) : lignes non supprimées dans l'ordre
--    updated_at, entity, id → l'index couvre le tri et le filtre, sans tri en mémoire.
create index if not exists entity_rows_live_order on public.entity_rows (updated_at, entity, id) where deleted = false;
-- 2. Recherches par entité (admin : une entité, une saison, un match)
create index if not exists entity_rows_entity_live on public.entity_rows (entity) where deleted = false;
create index if not exists entity_rows_season on public.entity_rows (entity, (data->>'season_id')) where deleted = false;
create index if not exists entity_rows_match on public.entity_rows (entity, (data->>'match_id')) where deleted = false;
analyze public.entity_rows;

-- 3. Contrôle : durée de la lecture complète par pages de 1 000 (doit rester sous 200 ms par page)
explain (analyze, buffers)
select entity, id, data, updated_at from public.entity_rows where deleted = false order by updated_at, entity, id limit 1000 offset 7000;
