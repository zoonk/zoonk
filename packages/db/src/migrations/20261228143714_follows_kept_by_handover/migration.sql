ALTER TABLE "follows" ADD COLUMN "handover_id" uuid;
ALTER TABLE "follows" DROP CONSTRAINT "follows_user_id_target_key";
ALTER TABLE "follows" ADD CONSTRAINT "follows_user_id_target_key" UNIQUE NULLS NOT DISTINCT("user_id","organization_id","product_id","person_id","handover_id");
CREATE INDEX "follows_handover_id_idx" ON "follows" ("handover_id");
ALTER TABLE "follows" ADD CONSTRAINT "follows_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE follows follow SET handover_id = handover.id, organization_id = handover.organization_id
FROM brand_handovers handover
WHERE handover.hidden_id = follow.organization_id;
