ALTER TABLE "brand_finishes" ADD COLUMN "billed" boolean DEFAULT false NOT NULL;

-- People who brought a problem count beside whoever asks it now, the company's own team left out.
UPDATE brand_problems problem SET ask_count = asked.people
FROM (
  SELECT brand_problem_id, count(DISTINCT user_id)::int AS people
  FROM (
    SELECT brand_problem_id, organization_id, user_id FROM goals WHERE brand_problem_id IS NOT NULL
    UNION
    SELECT brand_problem_id, organization_id, user_id FROM onboarding_drafts WHERE brand_problem_id IS NOT NULL
  ) brought
  WHERE NOT EXISTS (
    SELECT 1 FROM members teammate
    WHERE teammate.organization_id = brought.organization_id AND teammate.user_id = brought.user_id
  )
  GROUP BY brand_problem_id
) asked
WHERE asked.brand_problem_id = problem.id;
