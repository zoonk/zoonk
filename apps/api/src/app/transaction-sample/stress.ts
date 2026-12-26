import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import {
  db,
  sql,
  isTransactionTimeoutError,
  matching,
  tables,
  type TransactionClient,
} from "@zoonk/db";

function classify(e: unknown): string {
  if (isTransactionTimeoutError(e)) return "timeout";
  if (e instanceof Error && "code" in e) return String(e.code);
  if (e instanceof Error && e.cause) return classify(e.cause);
  if (e instanceof Error && e.message.includes("has ended")) return "late";
  if (e instanceof Error && /connection|socket|client/i.test(e.message)) return "disconnect";
  return "other";
}
async function run(kind: string) {
  const id = randomUUID();
  const email = (n: number) => id + "-" + n + "@example.test";
  const add = (tx: TransactionClient, n: number) =>
    tx
      .insert(tables.newsletterSubscribers)
      .values({ email: email(n), locale: "en", source: "blog" })
      .returning({ email: tables.newsletterSubscribers.email })
      .then((r) => (r[0]?.email === email(n) ? "ok" : "order"));
  const all: string[] = [];
  let settled: Promise<unknown> = Promise.resolve();
  const late = Promise.withResolvers<string>();
  const go = Promise.withResolvers<void>();
  const at = performance.now();
  const result = await db
    .transaction(
      async (tx) => {
        await add(tx, 0);

        const middle = () => {
          switch (kind) {
            case "fail":
              return add(tx, 0);
            case "socket":
              return tx
                .execute(sql`select pg_sleep(0.2) /* close sample socket */`)
                .then(() => "miss");
            case "limit":
              return tx.execute(sql`select pg_sleep(0.25)`).then(() => "miss");
            default:
              return add(tx, 2);
          }
        };
        go.promise.then(() => add(tx, 9)).then(late.resolve, (e) => late.resolve(classify(e)));
        if (kind === "idle") await delay(180);
        const jobs = [
          add(tx, 1),
          middle(),
          add(tx, 3),
          ...Array.from({ length: 5 }, (_, i) => add(tx, i + 4)),
        ];
        const done = Promise.all(jobs.map((j) => j.catch(classify)));
        settled = done.then((rows) => all.push(...rows));
        await Promise.all(jobs);
        await done;
        return "ok";
      },
      { timeoutMs: kind === "limit" || kind === "idle" ? 100 : 5000 },
    )
    .catch(classify);
  go.resolve();
  const after = await Promise.race([late.promise, delay(1000, "no callback", { ref: false })]);
  await settled;
  const saved = await db.$count(
    tables.newsletterSubscribers,
    matching.newsletterSubscribers({
      email: { in: Array.from({ length: 10 }, (_, i) => email(i)) },
    }),
  );
  return { kind, result, after, saved, all, ms: performance.now() - at };
}
export async function burst() {
  const kinds = ["ok", "fail", "socket", "limit", "idle", "ok", "fail", "fail", "ok", "ok"];
  const rows = [];
  for (let i = 0; i < 5; i++) {
    const group = await Promise.all(
      kinds.map((kind) => Promise.race([run(kind), delay(12000, "hung", { ref: false })])),
    );
    rows.push(...group);
    if (group.includes("hung")) break;
  }
  return rows;
}
