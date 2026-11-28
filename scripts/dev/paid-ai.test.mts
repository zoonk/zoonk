import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { describePaidAi } from "./paid-ai.mts";

function apps(files: Record<string, Record<string, string>>) {
  const root = mkdtempSync(join(tmpdir(), "paid-ai-"));

  return Object.entries(files).map(([name, envFiles]) => {
    const directory = join(root, name);
    mkdirSync(directory);

    for (const [file, content] of Object.entries(envFiles)) {
      writeFileSync(join(directory, file), content);
    }

    return { directory, name };
  });
}

test("the command's environment blocks paid AI in every app", () => {
  expect(
    describePaidAi({
      apps: apps({ api: {}, main: {} }),
      environment: { ZOONK_NO_AI_SPEND: "1" },
      mode: "development",
    }),
  ).toBe("Paid AI: blocked by ZOONK_NO_AI_SPEND.");
});

test("paid AI is on, with how to block it, when nothing sets the variable or it is 0", () => {
  const started = apps({ api: { ".env": "ZOONK_NO_AI_SPEND=0\n" }, main: {} });

  expect(describePaidAi({ apps: started, environment: {}, mode: "production" })).toBe(
    "Paid AI: on. Start with ZOONK_NO_AI_SPEND=1 to block it.",
  );
});

test("an app's own env file blocks it, and the command's 0 wins over the file", () => {
  const started = apps({ api: { ".env.local": "ZOONK_NO_AI_SPEND=1\n" }, main: {} });

  expect(describePaidAi({ apps: started, environment: {}, mode: "development" })).toBe(
    "Paid AI: on in main; blocked by ZOONK_NO_AI_SPEND in api.",
  );

  expect(
    describePaidAi({ apps: started, environment: { ZOONK_NO_AI_SPEND: "0" }, mode: "development" }),
  ).toBe("Paid AI: on. Start with ZOONK_NO_AI_SPEND=1 to block it.");
});
