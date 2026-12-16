-- CreateTable
CREATE TABLE "tutor_question_activity" (
    "question_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "goal_id" UUID,
    "conversation_id" UUID,
    "asked_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tutor_question_activity_pkey" PRIMARY KEY ("question_id")
);

-- CreateIndex
CREATE INDEX "tutor_question_activity_user_id_asked_at_idx" ON "tutor_question_activity"("user_id", "asked_at");

-- CreateIndex
CREATE INDEX "tutor_question_activity_goal_id_asked_at_idx" ON "tutor_question_activity"("goal_id", "asked_at");

-- CreateIndex
CREATE INDEX "tutor_question_activity_conversation_id_idx" ON "tutor_question_activity"("conversation_id");

-- AddForeignKey
ALTER TABLE "tutor_question_activity" ADD CONSTRAINT "tutor_question_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tutor_question_activity" ADD CONSTRAINT "tutor_question_activity_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Record asks from the previous app release as well as new ones while the migration rolls out.
CREATE FUNCTION record_tutor_question_activity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO tutor_question_activity (question_id, user_id, goal_id, conversation_id, asked_at)
  SELECT NEW.id, t.user_id, NEW.goal_id, CASE WHEN t.kind = 'plan' THEN t.id END, NEW.created_at
  FROM lesson_question_threads t WHERE t.id = NEW.thread_id;
  RETURN NEW;
END
$$;

CREATE TRIGGER tutor_question_asked AFTER INSERT ON lesson_questions
FOR EACH ROW EXECUTE FUNCTION record_tutor_question_activity();

INSERT INTO tutor_question_activity (question_id, user_id, goal_id, conversation_id, asked_at)
SELECT q.id, t.user_id, q.goal_id, CASE WHEN t.kind = 'plan' THEN t.id END, q.created_at
FROM lesson_questions q JOIN lesson_question_threads t ON t.id = q.thread_id
ON CONFLICT (question_id) DO NOTHING;
