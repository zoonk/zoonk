-- CreateEnum
CREATE TYPE "SayingSource" AS ENUM ('onboarding', 'settings', 'buddy', 'call');

-- CreateEnum
CREATE TYPE "LessonOrder" AS ENUM ('try_first', 'explain_first');

-- CreateEnum
CREATE TYPE "PreferenceSetBy" AS ENUM ('app', 'learner');

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'compile_goal_lens';

-- CreateTable
CREATE TABLE "learner_sayings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "goal_id" UUID,
    "text" TEXT NOT NULL,
    "source" "SayingSource" NOT NULL,
    "source_ref" TEXT,
    "removed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learner_sayings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_lenses" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "goal_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "entries" JSONB NOT NULL DEFAULT '[]',
    "catalog_version" SMALLINT,
    "compiled_at" TIMESTAMP(3),
    "order" "LessonOrder",
    "order_set_by" "PreferenceSetBy",
    "order_saying_id" UUID,
    "order_set_at" TIMESTAMP(3),
    "order_evidence" JSONB NOT NULL DEFAULT '[]',
    "order_notice_owed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_lenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "learner_sayings_user_id_removed_at_idx" ON "learner_sayings"("user_id", "removed_at");

-- CreateIndex
CREATE INDEX "learner_sayings_goal_id_idx" ON "learner_sayings"("goal_id");

-- CreateIndex
CREATE UNIQUE INDEX "goal_lenses_goal_id_key" ON "goal_lenses"("goal_id");

-- CreateIndex
CREATE INDEX "goal_lenses_user_id_idx" ON "goal_lenses"("user_id");

-- AddForeignKey
ALTER TABLE "learner_sayings" ADD CONSTRAINT "learner_sayings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learner_sayings" ADD CONSTRAINT "learner_sayings_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_lenses" ADD CONSTRAINT "goal_lenses_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_lenses" ADD CONSTRAINT "goal_lenses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The learning-supports checklist ends: its picks that change how the buddy answers become sayings,
-- worded as sentences in the language of the learner's newest goal. Plain words is now how every
-- lesson and answer is written, and sound effects already live in `sounds_enabled`.
WITH sentences (need, language, text) AS (
  VALUES
    ('step_by_step', 'en', 'Explain things step by step.'),
    ('step_by_step', 'es', 'Explícame las cosas paso a paso.'),
    ('step_by_step', 'pt', 'Explique as coisas passo a passo.'),
    ('step_by_step', 'fr', 'Explique-moi les choses étape par étape.'),
    ('step_by_step', 'de', 'Erkläre mir die Dinge Schritt für Schritt.'),
    ('step_by_step', 'it', 'Spiegami le cose passo dopo passo.'),
    ('step_by_step', 'ja', '一歩ずつ説明してほしい。'),
    ('step_by_step', 'ko', '단계별로 설명해 주세요.'),
    ('step_by_step', 'tr', 'Konuları adım adım anlat.'),
    ('step_by_step', 'pl', 'Wyjaśniaj mi wszystko krok po kroku.'),
    ('short_answers', 'en', 'Keep answers short.'),
    ('short_answers', 'es', 'Dame respuestas cortas.'),
    ('short_answers', 'pt', 'Quero respostas curtas.'),
    ('short_answers', 'fr', 'Fais des réponses courtes.'),
    ('short_answers', 'de', 'Halte die Antworten kurz.'),
    ('short_answers', 'it', 'Dammi risposte brevi.'),
    ('short_answers', 'ja', '回答は短くしてほしい。'),
    ('short_answers', 'ko', '답변은 짧게 해 주세요.'),
    ('short_answers', 'tr', 'Cevapları kısa tut.'),
    ('short_answers', 'pl', 'Odpowiadaj krótko.'),
    ('examples_first', 'en', 'Show me an example before the rule.'),
    ('examples_first', 'es', 'Muéstrame un ejemplo antes de la regla.'),
    ('examples_first', 'pt', 'Mostre um exemplo antes da regra.'),
    ('examples_first', 'fr', 'Montre-moi un exemple avant la règle.'),
    ('examples_first', 'de', 'Zeig mir ein Beispiel vor der Regel.'),
    ('examples_first', 'it', 'Mostrami un esempio prima della regola.'),
    ('examples_first', 'ja', 'ルールの前に例を見せてほしい。'),
    ('examples_first', 'ko', '규칙보다 예시를 먼저 보여 주세요.'),
    ('examples_first', 'tr', 'Kuraldan önce bir örnek göster.'),
    ('examples_first', 'pl', 'Pokaż mi przykład przed regułą.')
),
picks AS (
  SELECT
    profile.user_id,
    need::text AS need,
    array_position(profile.learning_needs, need) AS rank,
    COALESCE(answer.answered_at, profile.updated_at) AS said_at,
    COALESCE(
      (
        SELECT CASE
          WHEN split_part(goal.language, '-', 1) IN ('en', 'es', 'pt', 'fr', 'de', 'it', 'ja', 'ko', 'tr', 'pl')
            THEN split_part(goal.language, '-', 1)
        END
        FROM goals goal
        WHERE goal.user_id = profile.user_id
        ORDER BY goal.created_at DESC
        LIMIT 1
      ),
      'en'
    ) AS language
  FROM user_learning_profiles profile
  CROSS JOIN LATERAL unnest(profile.learning_needs) AS need
  LEFT JOIN profile_answers answer
    ON answer.user_id = profile.user_id AND answer.question = 'learning_support'
)
INSERT INTO learner_sayings (user_id, text, source, created_at, updated_at)
SELECT picks.user_id, sentences.text, 'onboarding', picks.said_at, picks.said_at
FROM picks
JOIN sentences ON sentences.need = picks.need AND sentences.language = picks.language
ORDER BY picks.user_id, picks.rank;

-- The supports question's own words were kept as a memory fact; they are a saying now, and leave
-- memory so they have one home.
INSERT INTO learner_sayings (user_id, text, source, created_at, updated_at)
SELECT fact.user_id, fact.statement, 'onboarding', fact.created_at, fact.updated_at
FROM memory_facts fact
WHERE fact.status = 'active'
  AND (fact.expires_at IS NULL OR fact.expires_at > now())
  AND fact.source_ref ->> 'kind' = 'profile'
  AND fact.source_ref ->> 'id' = 'learningSupport'
ORDER BY fact.created_at;

UPDATE memory_facts
SET status = 'deleted', deleted_at = now(), updated_at = now()
WHERE status = 'active'
  AND source_ref ->> 'kind' = 'profile'
  AND source_ref ->> 'id' = 'learningSupport';
