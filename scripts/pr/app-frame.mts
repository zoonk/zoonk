import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import { isJsonObject, parseJsonOrNull } from "../../packages/utils/src/json.ts";

const RETAKE = `Retake it as the screen a learner gets, on its route with the app's frame:
  Apple: the running Debug app's layout capture (apps/apple/scripts/layout-capture.mts),
         never a test that hosts the screen in a window of its own
  Android: a JVM render with the screen inside AppShell on its route, as tabletWithAPageOpen in
           apps/android/app/src/testDebug/.../settings/SettingsScreenshots.kt does, never the
           screen's content alone
  Only a booted simulator or emulator shows it, such as a sheet over its page:
           agent-device screenshot, then pass --device-screenshot`;

/** The capture records beside a picture: its folder's `alignment.json` and its own `<name>.json`. */
async function recordsBeside(picture: string): Promise<unknown[]> {
  const folder = dirname(picture);

  const files = [
    join(folder, "alignment.json"),
    join(folder, `${basename(picture, extname(picture))}.json`),
  ];

  const read = await Promise.all(
    files
      .filter((file) => existsSync(file))
      .map(async (file) => parseJsonOrNull(await readFile(file, "utf8"))),
  );

  return read.flatMap((value) =>
    isJsonObject(value) && Array.isArray(value.captures) ? value.captures : [value],
  );
}

function captureOf(records: unknown[], file: string) {
  return records
    .filter((record) => isJsonObject(record))
    .find((record) => isJsonObject(record.picture) && record.picture.file === file);
}

/**
 * Refuses a picture that isn't the app's own screen: each needs a layout capture beside it that
 * drew the app's frame (`frame: "app"`) and whose hash is this picture's. A device screenshot has no
 * capture, so it passes only when the caller says it is one and no capture claims the file.
 */
export async function checkAppFrame(
  picture: string,
  { deviceScreenshot = false }: { deviceScreenshot?: boolean } = {},
): Promise<void> {
  const file = basename(picture);
  const capture = captureOf(await recordsBeside(picture), file);

  if (deviceScreenshot) {
    if (capture) {
      throw new Error(
        `${picture} has a layout capture beside it, so it isn't a device screenshot: drop --device-screenshot.`,
      );
    }

    return;
  }

  if (!capture) {
    throw new Error(
      `${picture} has no layout capture beside it (alignment.json or ${basename(file, extname(file))}.json), so nothing shows it is the app's screen.\n\n${RETAKE}`,
    );
  }

  const sha256 = createHash("sha256")
    .update(await readFile(picture))
    .digest("hex");

  if (!isJsonObject(capture.picture) || capture.picture.sha256 !== sha256) {
    throw new Error(
      `${picture} isn't the picture its layout capture measured (edited or replaced since).\n\n${RETAKE}`,
    );
  }

  if (capture.frame === undefined) {
    throw new Error(
      `${picture}'s layout capture comes from a build older than the frame check, so it doesn't say whether it drew the app's frame. Retake it on a build that has it; when the base predates it, take both sides with agent-device screenshot and pass --device-screenshot.`,
    );
  }

  if (capture.frame !== "app") {
    throw new Error(
      `${picture} is a screen rendered on its own, without the app's frame (its capture says frame: ${JSON.stringify(capture.frame)}). A reviewer reads the whole frame as what ships, so this misleads even when what it measures is right; keep it as local evidence.\n\n${RETAKE}`,
    );
  }
}
