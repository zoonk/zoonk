import { describe, expect, it } from "vitest";
import { readSession } from "./command-lines";

describe(readSession, () => {
  it("keeps a command whole over its lines, apart from what it prints", () => {
    const text = [
      "$ curl https://api.example.com/invoices \\",
      '    --header "Authorization: Bearer $KEY" \\',
      "    > invoices.json",
      "  % Total",
      "$ git commit -m 'First",
      "> and second'",
      "[main 1a2b3c] First",
    ].join("\n");

    expect(readSession(text)).toStrictEqual([
      {
        commands:
          'curl https://api.example.com/invoices \\\n    --header "Authorization: Bearer $KEY" \\\n    > invoices.json',
        output: "  % Total",
      },
      { commands: "git commit -m 'First\nand second'", output: "[main 1a2b3c] First" },
    ]);
  });

  it("is nothing for code nobody typed after a prompt", () => {
    expect(readSession("npm install\nnpm start")).toBeNull();
  });
});
