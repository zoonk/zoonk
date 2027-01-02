import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { TOPICS_A_CALL, type TopicToName, nameTopics } from "@zoonk/ai/tasks/schools/name-topics";
import { chunk } from "@zoonk/utils/chunk";
import { type CurriculumItem } from "../src/schools/curricula/curriculum";
import { readLearningCommons } from "../src/schools/curricula/sources/learning-commons";
import { toTopicKey, topicNamesSchema } from "../src/schools/curricula/sources/topic-names";

const FILE = join(import.meta.dirname, "../src/schools/curricula/sources/us-topic-names.json");
const CALLS_AT_ONCE = 32;

const [folder, flag] = process.argv.slice(2);

if (!folder) {
  throw new Error(
    "Pass the folder with nodes.jsonl and relationships.jsonl of a Learning Commons release. Add --ask to name what has no name, which spends.",
  );
}

type Unnamed = { key: string; topic: TopicToName };

const toTopic = (item: CurriculumItem, headings: ReadonlyMap<string, string>): TopicToName => ({
  grades: item.grades.join(", "),
  heading: (item.parent && headings.get(item.parent)) || null,
  subject: item.subjects.join(", "),
  text: item.text,
});

const names = new Map(
  Object.entries(topicNamesSchema.parse(JSON.parse(readFileSync(FILE, "utf8")))),
);

/** Each text once, in its first curriculum's order, so what one call names are neighbors. */
async function listUnnamed(): Promise<Unnamed[]> {
  const found = new Map<string, TopicToName>();

  const curricula = readLearningCommons({
    openLines: (file) =>
      createInterface({
        crlfDelay: Number.POSITIVE_INFINITY,
        input: createReadStream(join(folder ?? "", `${file}.jsonl`)),
      }),
  });

  for await (const { items } of curricula) {
    const headings = new Map(items.map(({ id, text }) => [id, text]));

    for (const item of items) {
      const key = toTopicKey(item);

      if (item.teachable && !names.get(key)?.[0] && !found.has(key)) {
        found.set(key, toTopic(item, headings));
      }
    }
  }

  return Array.from(found, ([key, topic]) => ({ key, topic }));
}

/** After every few calls, so a run that stops is picked up by running it again. */
function save(): void {
  const rows = [...names]
    .toSorted(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, [name, picture]]) => `  "${key}": [${JSON.stringify(name)}, "${picture}"]`);

  writeFileSync(FILE, `{\n${rows.join(",\n")}\n}\n`);
}

async function nameSome(some: readonly Unnamed[]): Promise<void> {
  const { data } = await nameTopics({
    analytics: { contentScope: "shared" },
    language: "en",
    topics: some.map(({ topic }) => topic),
  });

  for (const [index, { key }] of some.entries()) {
    const answer = data[index];
    const picture = answer?.picture ?? names.get(key)?.[1];

    if (answer && picture) {
      names.set(key, [answer.name, picture]);
    }
  }
}

const unnamed = await listUnnamed();
const calls = chunk(unnamed, TOPICS_A_CALL);

process.stdout.write(`${unnamed.length} texts have no name, which is ${calls.length} calls.\n`);

if (flag === "--ask") {
  for (const some of chunk(calls, CALLS_AT_ONCE)) {
    // oxlint-disable-next-line no-await-in-loop -- A few at once, saved before the next.
    await Promise.all(some.map((call) => nameSome(call)));
    save();
  }
}
