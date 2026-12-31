ALTER TABLE "teams_trainings" ADD COLUMN "icon_id" uuid;--> statement-breakpoint
CREATE INDEX "teams_trainings_icon_id_idx" ON "teams_trainings" ("icon_id");--> statement-breakpoint
ALTER TABLE "teams_trainings" ADD CONSTRAINT "teams_trainings_icon_id_fkey" FOREIGN KEY ("icon_id") REFERENCES "lesson_icons"("id") ON DELETE SET NULL ON UPDATE CASCADE;