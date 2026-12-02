import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";
import { onTestFinished, test } from "vitest";
import { catalogFile } from "./catalogs.mts";
import { synchronizeCatalogs } from "./synchronize-catalogs.mts";
import { createTrackedAndroidXmlCodec } from "./tracked-android-xml.mts";

const SOURCE =
  '<resources><string name="title">Home</string><string name="removed">Old</string></resources>';

const TODAY =
  '<resources><string name="today_title">Today</string><string name="today_removed">Old</string></resources>';

function translate(source: string) {
  const messages = createAndroidXmlCodec().decode(source);
  const codec = createTrackedAndroidXmlCodec({ readSources: () => [source] });

  return codec.encode(messages, {
    locale: "es",
    sourceMessagesById: new Map(messages.map((message) => [message.id, message])),
  });
}

async function write({ content, path }: { content: string; path: string }) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "zoonk-android-sync-"));
  onTestFinished(() => rm(root, { force: true, recursive: true }));

  function file(catalog: string, locale: string) {
    return join(root, catalogFile({ catalog, locale }));
  }

  const files = [
    { content: SOURCE, path: file("strings", "en") },
    { content: TODAY, path: file("strings_today", "en") },
    { content: translate(SOURCE), path: file("strings", "es") },
    { content: translate(TODAY), path: file("strings_today", "es") },
  ];

  await Promise.all(files.map((entry) => write(entry)));
  return { file, root };
}

test("source deletion prunes generated keys in every catalog without retranslating remaining messages", async () => {
  const { file, root } = await fixture();

  await Promise.all([
    writeFile(file("strings", "en"), SOURCE.replace('<string name="removed">Old</string>', "")),
    writeFile(
      file("strings_today", "en"),
      TODAY.replace('<string name="today_removed">Old</string>', ""),
    ),
  ]);

  await synchronizeCatalogs({ locales: ["en", "es"], root });

  const [strings, today] = await Promise.all([
    readFile(file("strings", "es"), "utf8"),
    readFile(file("strings_today", "es"), "utf8"),
  ]);

  assert.doesNotMatch(strings, /removed/u);
  assert.doesNotMatch(today, /removed/u);
  assert.equal(createAndroidXmlCodec().decode(strings)[0]?.message, "Home");
  assert.equal(createAndroidXmlCodec().decode(today)[0]?.message, "Today");
  await synchronizeCatalogs({ locales: ["en", "es"], root });
  assert.equal(await readFile(file("strings_today", "es"), "utf8"), today);
});

test("check reports a fingerprint left after a hand deletion until the offline prune removes it", async () => {
  const { file, root } = await fixture();
  const path = file("strings", "es");
  const removed = '<string name="removed">Old</string>';
  const translated = await readFile(path, "utf8");
  const previous = translated.replace(removed, "");
  assert.notEqual(previous, translated);
  await writeFile(file("strings", "en"), SOURCE.replace(removed, ""));
  await writeFile(path, previous);

  const options = { locales: ["en", "es"], root };

  await assert.rejects(
    synchronizeCatalogs({ ...options, check: true }),
    (error) => error instanceof Error && error.message.includes(path),
  );

  assert.equal(await readFile(path, "utf8"), previous);

  await synchronizeCatalogs(options);
  assert.doesNotMatch(await readFile(path, "utf8"), /removed/u);
  await synchronizeCatalogs({ ...options, check: true });
});

test("prune removes deleted keys while a stale translation stays stale and a missing one stays missing", async () => {
  const { file, root } = await fixture();
  const options = { locales: ["en", "es"], root };
  const yourDay = TODAY.replace(">Today<", ">Your day<");
  const withAdded = SOURCE.replace('removed">Old', 'added">New');

  await writeFile(file("strings", "en"), withAdded);
  await writeFile(file("strings_today", "en"), yourDay);
  await synchronizeCatalogs(options);

  const strings = await readFile(file("strings", "es"), "utf8");
  const today = await readFile(file("strings_today", "es"), "utf8");
  const codec = createTrackedAndroidXmlCodec({ readSources: () => [yourDay] });
  const stale = codec.decode(today, { locale: "es", sourceLocale: "en" });

  assert.doesNotMatch(strings, /removed|added/u);
  assert.equal(today, translate(TODAY));
  assert.equal(stale.find((message) => message.id === "today_title")?.message, "");
  await synchronizeCatalogs({ ...options, check: true });
});

test("a new catalog with no translations yet is left for the translation step", async () => {
  const { file, root } = await fixture();

  await write({
    content: '<resources><string name="story_title">Story</string></resources>',
    path: file("strings_story", "en"),
  });

  await synchronizeCatalogs({ locales: ["en", "es"], root });
  await synchronizeCatalogs({ check: true, locales: ["en", "es"], root });
  await assert.rejects(readFile(file("strings_story", "es"), "utf8"), { code: "ENOENT" });
});
