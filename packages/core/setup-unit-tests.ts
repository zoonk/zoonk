import { forbidDatabase } from "@zoonk/testing/no-database";
import { restoreGlobalsAfterEach } from "./src/_test-utils/restore-globals";

forbidDatabase();
restoreGlobalsAfterEach();
