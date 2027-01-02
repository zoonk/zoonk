import { oncePerRun } from "@zoonk/testing/once-per-run";
import { createTestDatabase } from "../../packages/db/src/test-database";

export default oncePerRun("api-database", () => createTestDatabase());
