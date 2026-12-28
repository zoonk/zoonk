ALTER TABLE "users" ADD COLUMN "store_reviewer" boolean DEFAULT false NOT NULL;
-- Accounts the stores made before the column. Staff also turn analytics off by hand, so that alone
-- isn't enough: Play's robots are guests, or use name.12345@gmail.com or Firebase's domain.
UPDATE "users"
SET "analytics_disabled" = true, "store_reviewer" = true
WHERE "id" IN (
    SELECT "reference_id"
    FROM "subscriptions"
    WHERE "provider" = 'zoonk' AND "provider_subscription_id" = 'store-review'
  )
  OR (
    "analytics_disabled"
    AND (
      "is_anonymous"
      OR "email" ~ '^[a-z]+\.[0-9]{5}@gmail\.com$'
      OR "email" LIKE '%@cloudtestlabaccounts.com'
      OR "email" LIKE '%+playtest@%'
    )
  );
