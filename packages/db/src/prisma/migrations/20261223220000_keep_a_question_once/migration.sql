SET ROLE zoonk_schools_owner;

ALTER TABLE "work_answers" ALTER COLUMN "question" DROP NOT NULL;

-- Two skills that turn out to be one are merged by the ordinary connection, which can't open a school's
-- table. This runs as their owner and moves only the skill's id, in every school at once.
CREATE FUNCTION move_school_skill(duplicate UUID, survivor UUID) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  DELETE FROM curriculum_item_skills link USING curriculum_item_skills kept
  WHERE link.skill_id = duplicate AND kept.skill_id = survivor AND kept.item_id = link.item_id;
  UPDATE curriculum_item_skills SET skill_id = survivor, updated_at = now() WHERE skill_id = duplicate;

  -- The row with more practice behind it is the one that's kept.
  DELETE FROM masteries known USING masteries other
  WHERE known.person_id = other.person_id AND known.skill_id IN (duplicate, survivor)
    AND other.skill_id IN (duplicate, survivor) AND other.skill_id <> known.skill_id
    AND (other.reps > known.reps OR (other.reps = known.reps AND other.skill_id = survivor));
  UPDATE masteries SET skill_id = survivor, updated_at = now() WHERE skill_id = duplicate;

  UPDATE work_answers SET skill_id = survivor, updated_at = now() WHERE skill_id = duplicate;
END $$;

REVOKE EXECUTE ON FUNCTION move_school_skill(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION move_school_skill(UUID, UUID) TO SESSION_USER;

-- A merge looks for one skill in every school.
CREATE INDEX "masteries_skill_id_idx" ON "masteries"("skill_id");
CREATE INDEX "work_answers_skill_id_idx" ON "work_answers"("skill_id");

RESET ROLE;
