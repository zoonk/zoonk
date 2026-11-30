import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { readCommand } from "./simulators.mts";

const BUNDLE_ID = "com.zoonk.dev";
const WAIT_MS = 15_000;
const POLL_MS = 200;

export function relaunchCommand(udid: string) {
  return `agent-device open ${BUNDLE_ID} --udid ${udid} --relaunch --launch-args=-ZOONK_LAYOUT_CAPTURE --launch-args=1`;
}

export async function enableLayoutCapture(udid: string): Promise<string> {
  const container = readCommand({
    arguments: ["simctl", "get_app_container", udid, BUNDLE_ID, "data"],
    command: "xcrun",
  }).trim();

  const folder = path.join(container, "Documents", "layout-capture");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "on"), "");
  return folder;
}

/** The app checks for a request a few times a second and writes its answer whole. */
async function answerOf({
  answer,
  deadline,
  request,
  udid,
}: {
  answer: string;
  deadline: number;
  request: string;
  udid: string;
}): Promise<unknown> {
  const written = existsSync(answer) ? await stat(answer) : null;

  if (written && written.size > 0) {
    return JSON.parse(await readFile(answer, "utf8"));
  }

  if (Date.now() > deadline) {
    if (!existsSync(request)) {
      throw new Error(
        "The app read the request but didn't finish the capture. Wait for the screen to settle and capture it again.",
      );
    }

    throw new Error(
      `No capture listener read the request. The Debug app reads its capture setting at launch. Run \`${relaunchCommand(udid)}\`, reopen the screen, and rerun the capture. If it still times out, install this checkout's Debug build and bring it to the foreground.`,
    );
  }

  await new Promise((resolve) => {
    setTimeout(resolve, POLL_MS);
  });

  return answerOf({ answer, deadline, request, udid });
}

export async function requestCapture({
  folder,
  scenario,
  screen,
  udid,
}: {
  folder: string;
  scenario: string;
  screen: string;
  udid: string;
}): Promise<unknown> {
  const answer = path.join(folder, `${scenario}.json`);
  const request = path.join(folder, "request.json");
  await rm(answer, { force: true });
  await rm(path.join(folder, `${scenario}.png`), { force: true });
  await writeFile(request, JSON.stringify({ scenario, screen }));

  return answerOf({ answer, deadline: Date.now() + WAIT_MS, request, udid });
}
