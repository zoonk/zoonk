import { describe, expect, it, vi } from "vitest";
import { type ApiRequest } from "./http.ts";
import { type LoadSchoolsCommand, runLoadSchools } from "./load-schools.ts";

const command = {
  apply: true,
  file: "schools.csv",
  list: "pss",
  name: "loadSchools",
} as const satisfies LoadSchoolsCommand;

const startedAt = "2027-01-04T12:00:00.000Z";

async function* readMany(count: number) {
  for (const index of Array.from({ length: count }).keys()) {
    yield { number: String(index) };
  }
}

function readBody(request: ApiRequest): Record<string, unknown> {
  return request.method === "POST" ? request.body : {};
}

function countLines({ lines }: Record<string, unknown>): number {
  return Array.isArray(lines) ? lines.length : 0;
}

async function* stopHalfway() {
  yield* readMany(10);
  throw new Error("Couldn't read the file");
}

function answerAll() {
  return vi.fn(async (request: ApiRequest) => ({
    added: 0,
    changed: 0,
    known: 2001,
    removed: 3,
    same: countLines(readBody(request)),
    startedAt,
  }));
}

describe(runLoadSchools, () => {
  it("sends a file in parts and removes what left only after the last one", async () => {
    const send = answerAll();
    const result = await runLoadSchools({ command, lines: readMany(2001), log: vi.fn(), send });

    expect(
      send.mock.calls.map(([request]) => {
        const body = readBody(request);
        return [body.step, body.total ?? countLines(body)];
      }),
    ).toStrictEqual([
      ["start", 0],
      ["keep", 2000],
      ["keep", 1],
      ["finish", 2001],
    ]);

    expect(result).toMatchObject({ applied: true, removed: 3, same: 2001, total: 2001 });
  });

  it("only compares without --apply, and never asks to remove", async () => {
    const send = answerAll();

    await expect(
      runLoadSchools({
        command: { ...command, apply: false },
        lines: readMany(2000),
        log: vi.fn(),
        send,
      }),
    ).resolves.toMatchObject({ applied: false, removed: 1 });

    expect(
      send.mock.calls.map(([request]) => [readBody(request).step, readBody(request).apply]),
    ).toStrictEqual([
      ["start", undefined],
      ["keep", false],
    ]);
  });

  it("stops before removing anything when the file can't be read to its end", async () => {
    const send = answerAll();

    await expect(
      runLoadSchools({ command, lines: stopHalfway(), log: vi.fn(), send }),
    ).rejects.toThrow("Couldn't read the file");

    expect(send.mock.calls.map(([request]) => readBody(request).step)).not.toContain("finish");
  });
});
