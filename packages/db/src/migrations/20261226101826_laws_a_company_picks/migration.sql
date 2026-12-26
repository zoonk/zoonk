ALTER TABLE "teams_assignments" ADD COLUMN "due_in_months" smallint;
ALTER TABLE "teams_trainings" ADD COLUMN "law_place" varchar(6);
ALTER TABLE "teams_trainings" ADD COLUMN "law_schedule" text;
ALTER TABLE "teams_assignments" DROP CONSTRAINT "teams_assignments_dates_check", ADD CONSTRAINT "teams_assignments_dates_check" CHECK ((num_nonnulls(due_on, due_in_days, due_in_months) <= 1));