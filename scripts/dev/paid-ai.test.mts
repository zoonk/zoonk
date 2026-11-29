import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { describePaidAi } from "./paid-ai.mts";

const NEXT = dirname(
  createRequire(new URL("../../apps/main/package.json", import.meta.url)).resolve(
    "next/package.json",
  ),
);

function apps(files: Record<string, Record<string, string>>, { vite = [] as string[] } = {}) {
  const root = mkdtempSync(join(tmpdir(), "paid-ai-"));

  return Object.entries(files).map(([name, envFiles]) => {
    const directory = join(root, name);
    mkdirSync(join(directory, "node_modules"), { recursive: true });

    if (vite.includes(name)) {
      writeFileSync(
        join(directory, "package.json"),
        JSON.stringify({ dependencies: { vite: "8" } }),
      );
    } else {
      writeFileSync(
        join(directory, "package.json"),
        JSON.stringify({ dependencies: { next: "16" } }),
      );

      symlinkSync(NEXT, join(directory, "node_modules", "next"));
    }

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

test("a variable the env file expands reads as the app reads it", () => {
  const started = apps({
    api: { ".env.local": "ZOONK_NO_AI_SPEND=$OTHER\nOTHER=0\n" },
    main: { ".env.local": "OTHER=1\nZOONK_NO_AI_SPEND=$OTHER\n" },
  });

  expect(describePaidAi({ apps: started, environment: {}, mode: "development" })).toBe(
    "Paid AI: on in api; blocked by ZOONK_NO_AI_SPEND in main.",
  );
});

test("an app without Next.js, such as the mailbox, isn't probed and doesn't stop the start", () => {
  const started = apps({ mailbox: {}, main: {} }, { vite: ["mailbox"] });

  expect(
    describePaidAi({ apps: started, environment: { ZOONK_NO_AI_SPEND: "1" }, mode: "development" }),
  ).toBe("Paid AI: blocked by ZOONK_NO_AI_SPEND.");
});
