import { giveDatabaseToAppRole } from "@zoonk/db/app-role";

export default async function giveDatabase(): Promise<void> {
  await giveDatabaseToAppRole({ test: true, url: process.env.TEST_OWNER_DATABASE_URL ?? "" });
}
