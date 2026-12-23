import { giveToAppRole } from "../../../packages/db/src/app-role";
import { connectToTestDatabase } from "../../../packages/db/src/test-database";

/** Its owner has to be the role the app signs in as, as in production. */
export default async function giveDatabase(): Promise<void> {
  await connectToTestDatabase({ mode: "e2e", run: giveToAppRole });
}
