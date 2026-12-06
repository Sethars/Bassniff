-- Bassniff uses server-side Prisma + Better Auth. No browser role reads these tables.
-- Table owners / BYPASSRLS server roles retain access; anon/authenticated Data API access is denied.
DO $bassniff$
DECLARE
  table_name text;
  api_role text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['users','auth_sessions','auth_accounts','auth_verifications','workspaces','perfumer_invites','workspace_memberships','project_assignments','projects','brief_versions','materials','project_materials','formula_versions','ifra_rule_sets','ifra_screenings','formula_ingredients','sensory_evaluations','test_sessions','physical_samples','test_rounds','round_pairs','tester_invites','pair_assignments','test_responses','allocation_recommendations','google_trends_imports','market_refresh','market_observations','market_references','market_positions','instagram_accounts','instagram_oauth_states','instagram_drafts','instagram_publications','_prisma_migrations']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', table_name, api_role);
      END IF;
    END LOOP;
  END LOOP;
END
$bassniff$;
