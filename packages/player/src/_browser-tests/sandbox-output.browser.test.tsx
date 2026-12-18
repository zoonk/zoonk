import { MAX_PROGRAM_OUTPUT_LENGTH } from "@zoonk/core/library/activities/programs/program-limits";
import { describe, expect, it } from "vitest";
import { runProgram } from "../activities/_sandbox/run-program";

describe("sandbox output", () => {
  it("gives a program the input lines in order, then null once they run out", async () => {
    const run = await runProgram({
      code: 'console.log(prompt("Name?"), prompt(), prompt());',
      input: ["Ana", ""],
      language: "javascript",
    });

    expect(run).toMatchObject({ output: "Ana  null\n", readLines: 2, stop: "done" });
  });

  it("counts only whole lines when Python reads part of the next one", async () => {
    const run = await runProgram({
      code: "import sys\nsys.stdin.read(5)",
      input: ["Ana", "Bo"],
      language: "python",
    });

    expect(run).toMatchObject({ readLines: 1, stop: "done" });
  });

  it("caps what a program writes to stderr and the error it throws, as it caps stdout", async () => {
    const [flooded, thrown] = await Promise.all([
      runProgram({ code: 'console.error("x".repeat(2_000_000));', language: "javascript" }),
      runProgram({ code: 'throw new Error("x".repeat(2_000_000));', language: "javascript" }),
    ]);

    expect(flooded.errorOutput).toHaveLength(MAX_PROGRAM_OUTPUT_LENGTH);
    expect(thrown.stop).toBe("error");
    expect(thrown.error?.message.length).toBeLessThanOrEqual(MAX_PROGRAM_OUTPUT_LENGTH);
  });
});
