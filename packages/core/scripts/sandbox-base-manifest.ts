import { SANDBOX_LANGUAGE_IDS } from "../src/library/activities/programs/program-languages";
import { sandboxBaseName } from "../src/library/activities/programs/sandbox-bases";

process.stdout.write(
  `${JSON.stringify(
    SANDBOX_LANGUAGE_IDS.map((language) => sandboxBaseName(language)),
    null,
    2,
  )}\n`,
);
