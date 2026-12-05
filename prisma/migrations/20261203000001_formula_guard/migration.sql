CREATE OR REPLACE FUNCTION bassniff_check_formula_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  formula_ids text[];
  formula_id text;
  total integer;
BEGIN
  IF TG_TABLE_NAME = 'formula_versions' THEN
    formula_ids := ARRAY[NEW.id];
  ELSIF TG_OP = 'DELETE' THEN
    formula_ids := ARRAY[OLD."formulaId"];
  ELSIF TG_OP = 'UPDATE' THEN
    formula_ids := ARRAY[OLD."formulaId", NEW."formulaId"];
  ELSE
    formula_ids := ARRAY[NEW."formulaId"];
  END IF;
  FOREACH formula_id IN ARRAY formula_ids LOOP
    IF EXISTS (SELECT 1 FROM "formula_versions" WHERE id = formula_id) THEN
      SELECT COALESCE(SUM(bps), 0) INTO total FROM "formula_ingredients" WHERE "formulaId" = formula_id;
      IF total <> 10000 THEN
        RAISE EXCEPTION 'Formula composition must total 10000 basis points';
      END IF;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;
