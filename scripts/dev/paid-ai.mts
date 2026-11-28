import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";

const VARIABLE = "ZOONK_NO_AI_SPEND";

/** The same reading as `isAiSpendDisabled` in `@zoonk/ai`. */
function blocks(value: string | undefined): boolean {
  const trimmed = value?.trim();
  return Boolean(trimmed && trimmed !== "0");
}

/** Next.js lets the process environment win, then reads these files in this order. */
function appValue({
  directory,
  environment,
  mode,
}: {
  directory: string;
  environment: NodeJS.ProcessEnv;
  mode: "development" | "production";
}): string | undefined {
  if (environment[VARIABLE] !== undefined) {
    return environment[VARIABLE];
  }

  for (const name of [`.env.${mode}.local`, ".env.local", `.env.${mode}`, ".env"]) {
    const file = join(directory, name);
    const value = existsSync(file) ? parseEnv(readFileSync(file, "utf8"))[VARIABLE] : undefined;

    if (value !== undefined) {
      return value;
    }
  }

  return undefined;
}

/** One line saying whether the apps about to start can spend on paid AI calls. */
export function describePaidAi({
  apps,
  environment,
  mode,
}: {
  apps: { directory: string; name: string }[];
  environment: NodeJS.ProcessEnv;
  mode: "development" | "production";
}): string {
  const blocked = apps.filter((app) =>
    blocks(appValue({ directory: app.directory, environment, mode })),
  );

  if (blocked.length === 0) {
    return `Paid AI: on. Start with ${VARIABLE}=1 to block it.`;
  }

  const open = apps.filter((app) => !blocked.includes(app));

  if (open.length === 0) {
    return `Paid AI: blocked by ${VARIABLE}.`;
  }

  return `Paid AI: on in ${open.map((app) => app.name).join(", ")}; blocked by ${VARIABLE} in ${blocked.map((app) => app.name).join(", ")}.`;
}
