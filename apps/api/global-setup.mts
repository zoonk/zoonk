import { oncePerRun } from "@zoonk/testing/once-per-run";
import setupTestDatabase from "../../packages/db/src/test-database";

export default oncePerRun("api-database", setupTestDatabase);
