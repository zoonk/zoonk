import { reportFailure } from "@zoonk/utils/logger";
import { seedAccounts } from "./seed/accounts";
import { seedOrganizations } from "./seed/orgs";
import { seedProgress } from "./seed/progress";
import { seedSubscriptions } from "./seed/subscriptions";
import { seedUsers } from "./seed/users";
import { closeDatabase, db } from "./index";

try {
  const users = await seedUsers(db);
  await seedAccounts(db, users);
  await seedSubscriptions(db, users);
  await seedOrganizations(db, users);
  await seedProgress(db, users);
} catch (error) {
  reportFailure("Seeding the local database failed", { error });
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
