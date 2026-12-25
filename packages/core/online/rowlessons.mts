// Puts our written law lessons in the test version's database, as an approved fix would. No AI. They come locked with a key only this job has.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type World, fact, note, pause, pub, step } from "./base.mts";
import { database } from "./sign-in.mts";

const REPO = "https://github.com/zoonk/zoonk", BRANCH = process.env.GITHUB_REF_NAME!;

export async function rowlessons(_world: World) {
  const { db, matching, tables } = await database();
  const dir = join(process.env.RUNNER_TEMP!, "lessons"); mkdirSync(dir, { recursive: true });
  const at = (name: string) => join(dir, name);
  const { DefaultArtifactClient } = await import(join(process.env.RUNNER_TEMP!, "art/node_modules/@actions/artifact/lib/artifact.js")) as any;
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:3072", "-nodes", "-days", "1", "-subj", "/CN=lessons", "-keyout", at("key.pem"), "-out", at("lessons.crt")], { stdio: "ignore" });
  await new DefaultArtifactClient().uploadArtifact("lessons-key", [at("lessons.crt")], dir, { retentionDays: 1 });
  pub("lessons", "waiting");
  let locked: Buffer | null = null;
  for (let n = 0; n < 200 && !locked; n += 1) {
    try { execFileSync("git", ["fetch", "-q", "--depth", "1", REPO, BRANCH], { stdio: "ignore" }); locked = execFileSync("git", ["show", "FETCH_HEAD:lessons.cms"], { maxBuffer: 50_000_000, stdio: ["ignore", "pipe", "ignore"] }); } catch { await pause(2000); }
  }
  if (!locked) throw new Error("No lessons came");
  writeFileSync(at("lessons.cms"), locked);
  execFileSync("openssl", ["cms", "-decrypt", "-binary", "-inform", "DER", "-in", at("lessons.cms"), "-inkey", at("key.pem"), "-recip", at("lessons.crt"), "-out", at("lessons.json")], { stdio: "ignore" });
  const courses = JSON.parse(readFileSync(at("lessons.json"), "utf8")) as { card: string; language: string; lessons: unknown[] }[];
  const spent = async () => db.$count(tables.aiCalls);
  const before = await spent();
  await step("lessons", "Our written law lessons, put in the test version's own database", async () => {
    const { tryLessons } = await import("../src/teams/required/lesson-files/try-lessons");
    const failed: string[] = []; let written = 0;
    for (const course of courses) {
      const from = Date.now();
      try { written += await tryLessons([course] as never); note("COURSE", course.card, course.language, course.lessons.length, `${Date.now() - from} ms`); }
      catch (error) { failed.push(`${course.card}/${course.language}`); note("FAILED", course.card, course.language, String(error).slice(0, 600)); }
    }
    const ready = await db.$count(tables.teamsEditions, matching.teamsEditions({ readyAt: { isNotNull: true } }));
    if (failed.length) throw new Error(`${written} written, ${ready} courses ready, refused: ${failed.join(" ")}`);
    return `${written} lessons of ${courses.length} courses, ${ready} ready to give`;
  });
  fact("lessons", `COST\t${(await spent()) - before} AI calls while they were written`);
}
