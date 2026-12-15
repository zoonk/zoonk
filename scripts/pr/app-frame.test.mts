import { createHash } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { checkAppFrame } from "./app-frame.mts";

const PICTURE = Buffer.from("a picture");
const sha256 = createHash("sha256").update(PICTURE).digest("hex");

async function folderWith(files: Record<string, unknown>): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "app-frame-"));
  await writeFile(join(folder, "plan.after.png"), PICTURE);

  await Promise.all(
    Object.entries(files).map(async ([name, value]) =>
      writeFile(join(folder, name), JSON.stringify(value)),
    ),
  );

  return join(folder, "plan.after.png");
}

const capture = (frame?: string, hash = sha256) => ({
  frame,
  picture: { file: "plan.after.png", sha256: hash },
});

test("passes a running-app capture in alignment.json and an AppShell render's own json", async () => {
  await expect(
    checkAppFrame(await folderWith({ "alignment.json": { captures: [capture("app")] } })),
  ).resolves.toBeUndefined();

  await expect(
    checkAppFrame(await folderWith({ "plan.after.json": capture("app") })),
  ).resolves.toBeUndefined();
});

test("refuses a screen a test rendered on its own, and a capture from before the frame was recorded", async () => {
  await expect(
    checkAppFrame(await folderWith({ "alignment.json": { captures: [capture("content")] } })),
  ).rejects.toThrow(/rendered on its own.*\n\nRetake it/su);

  await expect(checkAppFrame(await folderWith({ "plan.after.json": capture() }))).rejects.toThrow(
    /older than the frame check.*both sides with agent-device screenshot/su,
  );
});

test("refuses a picture with no capture, or one its capture didn't measure", async () => {
  await expect(checkAppFrame(await folderWith({}))).rejects.toThrow(/no layout capture beside it/u);

  await expect(
    checkAppFrame(await folderWith({ "plan.after.json": capture("app", "another") })),
  ).rejects.toThrow(/isn't the picture its layout capture measured/u);
});

test("a device screenshot passes only with the flag and without a capture", async () => {
  await expect(
    checkAppFrame(await folderWith({}), { deviceScreenshot: true }),
  ).resolves.toBeUndefined();

  await expect(
    checkAppFrame(await folderWith({ "plan.after.json": capture("content") }), {
      deviceScreenshot: true,
    }),
  ).rejects.toThrow(/drop --device-screenshot/u);
});
