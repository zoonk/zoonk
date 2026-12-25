import { reportFailure } from "@zoonk/utils/logger";
import { writeSeedCompany, writeSeedLibrary } from "./seed/index";
import { closeDatabase, db } from "./index";

try {
  const now = await writeSeedLibrary(db);
  await writeSeedCompany(db, { now });
} catch (error) {
  reportFailure("Seeding the local Library failed", { error });
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
