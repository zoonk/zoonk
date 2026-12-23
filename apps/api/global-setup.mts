import { oncePerRun } from "@zoonk/testing/once-per-run";
import { setupAppTestDatabase } from "../../packages/db/src/test-database";

export default oncePerRun("api-database", () => setupAppTestDatabase());
