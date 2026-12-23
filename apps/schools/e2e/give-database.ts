import { giveDatabaseToAppRole } from "../../../packages/db/src/app-role";

/** Its owner has to be the role the app signs in as, as in production. Only a superuser can say so. */
export default async function giveDatabase(): Promise<void> {
  await giveDatabaseToAppRole(process.env.SUPERUSER_DATABASE_URL ?? "");
}
