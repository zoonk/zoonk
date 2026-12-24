import "server-only";
import { seedClinicaIpe } from "./clinica-ipe";
import { seedFinchHome } from "./finch-home";

/**
 * Two invented companies that train their people. One that's there already stays as it was left, so seeding
 * again never undoes what somebody did in it: delete its organization to have it back as new.
 */
export async function seedTeams(now: Date): Promise<void> {
  await seedFinchHome(now);
  await seedClinicaIpe(now);
}
