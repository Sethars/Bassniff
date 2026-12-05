-- Permit a local process that was started before this migration to finish writes
-- during the transition. Current application writes supply their own snapshots.
CREATE FUNCTION bassniff_fill_version_context() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'brief_versions' THEN
    IF NEW."source" IS NULL THEN
      SELECT jsonb_build_object('concept', p."concept", 'segment', p."segment", 'priorities', p."priorities")
      INTO NEW."source" FROM "projects" p WHERE p.id = NEW."projectId";
    END IF;
  ELSIF NEW."batchGrams" IS NULL OR NEW."bottleGrams" IS NULL THEN
    SELECT COALESCE(NEW."batchGrams", p."batchGrams"), COALESCE(NEW."bottleGrams", p."bottleGrams")
    INTO NEW."batchGrams", NEW."bottleGrams" FROM "projects" p WHERE p.id = NEW."projectId";
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "brief_version_fill_context" BEFORE INSERT ON "brief_versions"
FOR EACH ROW EXECUTE FUNCTION bassniff_fill_version_context();
CREATE TRIGGER "formula_version_fill_context" BEFORE INSERT ON "formula_versions"
FOR EACH ROW EXECUTE FUNCTION bassniff_fill_version_context();
