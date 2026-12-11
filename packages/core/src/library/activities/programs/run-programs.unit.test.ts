import { describe, expect, it } from "vitest";
import { MAX_QUERY_ROWS } from "./program-limits";
import { runPrograms } from "./run-programs";
import { sqlSetupStatements } from "./sql-setup";

const countries = sqlSetupStatements([
  {
    columns: [
      { name: "name", type: "text" },
      { name: "pop", type: "integer" },
    ],
    name: "countries",
    rows: [
      ["India", 1451],
      ["Brazil", 212],
    ],
  },
]);

describe(runPrograms, () => {
  it("reads Python's input like a terminal: typed lines echoed, partial reads, then end of input", async () => {
    const [run] = await runPrograms([
      {
        code: 'name = input("Name: ")\nprint(repr(name))\nprint(repr(__import__("sys").stdin.read(1)))\nprint(repr(input()))\ninput()',
        input: ["Ana", "Bo"],
        kind: "python",
      },
    ]);

    expect(run).toMatchObject({
      output: "Name: Ana\n'Ana'\nB'B'\no\n'o'\n",
      read: 2,
      status: "error",
    });

    expect(run?.error?.message).toMatch(/^EOFError/u);
  });

  it("prints JavaScript like the player: Node-style values, one line per call, timers after the program", async () => {
    const [run] = await runPrograms([
      {
        code: [
          'setTimeout(() => console.log("later"), 10);',
          'console.log([1, 2], { a: 1, "b-c": "x" }, "plain");',
          "console.log(0.1 + 0.2, -0, new Map([[1, true]]));",
          "await null;",
          'console.log("after await");',
        ].join("\n"),
        kind: "javascript",
      },
    ]);

    expect(run).toMatchObject({ error: null, status: "done" });

    expect(run?.output).toBe(
      "[ 1, 2 ] { a: 1, 'b-c': 'x' } plain\n0.30000000000000004 -0 Map(1) { 1 => true }\nafter await\nlater\n",
    );
  });

  it("reports JavaScript errors with their line, endless loops and floods", async () => {
    const [failing, endless, flood] = await runPrograms([
      { code: "const list = [1];\nconsole.log(list.missing.length);", kind: "javascript" },
      { code: "let n = 0;\nwhile (true) { n += 1; }", kind: "javascript" },
      { code: 'while (true) console.log("x".repeat(100));', kind: "javascript" },
    ]);

    expect(failing).toMatchObject({ error: { line: 2 }, status: "error" });
    expect(failing?.error?.message).toContain("TypeError");
    expect(endless?.status).toBe("timeout");
    expect(flood?.status).toBe("tooMuchOutput");
  });

  it("gives JavaScript no way out of its sandbox", async () => {
    const [run] = await runPrograms([
      {
        code: "console.log([typeof require, typeof process, typeof fetch, typeof WebSocket].join(' '));",
        kind: "javascript",
      },
    ]);

    expect(run?.output).toBe("undefined undefined undefined undefined\n");
  });

  it("runs SQL on a fresh database and stops a query that never ends", async () => {
    const [query, failing, endless, after] = await runPrograms([
      {
        kind: "sql",
        query: "SELECT name, pop FROM countries ORDER BY pop DESC;",
        setup: countries,
      },
      { kind: "sql", query: "SELECT nope FROM countries;", setup: countries },
      {
        kind: "sql",
        query:
          "WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n) SELECT count(*) FROM n;",
        setup: countries,
      },
      { kind: "sql", query: "SELECT count(*) AS total FROM countries;", setup: countries },
    ]);

    expect(query).toMatchObject({
      status: "done",
      table: {
        columns: ["name", "pop"],
        rows: [
          ["India", 1451],
          ["Brazil", 212],
        ],
      },
    });

    expect(failing).toMatchObject({ error: { message: "no such column: nope" }, status: "error" });

    expect(endless?.status).toBe("timeout");
    expect(after).toMatchObject({ status: "done", table: { rows: [[2]] } });
  });

  it("returns the columns of a last table no row matched, after statements that return none", async () => {
    const [empty] = await runPrograms([
      {
        kind: "sql",
        query: "UPDATE countries SET pop = 0; SELECT name FROM countries WHERE pop > 100;",
        setup: countries,
      },
    ]);

    expect(empty).toMatchObject({ status: "done", table: { columns: ["name"], rows: [] } });
  });

  it("keeps one row past what an answer holds, and reads an infinite number as null", async () => {
    const [many, infinite] = await runPrograms([
      {
        kind: "sql",
        query:
          "WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 5000) SELECT x FROM n;",
        setup: [],
      },
      { kind: "sql", query: "SELECT 1e999 AS big, -1e999 AS small;", setup: [] },
    ]);

    expect(many?.table?.rows).toHaveLength(MAX_QUERY_ROWS + 1);
    expect(infinite).toMatchObject({ status: "done", table: { rows: [[null, null]] } });
  });

  it("runs SQL with SQLite's own functions, the same on every client", async () => {
    const [math, notSqlite] = await runPrograms([
      {
        kind: "sql",
        query: "SELECT log(100) AS log, ln(1) AS ln, mod(7, 3) AS mod, sqrt(16) AS root;",
        setup: [],
      },
      { kind: "sql", query: "SELECT stdev(pop) FROM countries;", setup: countries },
    ]);

    expect(math).toMatchObject({
      status: "done",
      table: { columns: ["log", "ln", "mod", "root"], rows: [[2, 0, 1, 4]] },
    });

    expect(notSqlite).toMatchObject({
      error: { message: "no such function: stdev" },
      status: "error",
    });
  });

  it("runs Python like the player, with errors on their line, no network, host files or JavaScript, and traced runs", async () => {
    const [sum, failing, sandboxed, traced] = await runPrograms([
      { code: "total = 0\nfor n in range(1, 101):\n    total += n\nprint(total)", kind: "python" },
      { code: "names = ['Ana']\nprint(names[3])", kind: "python" },
      {
        code: [
          "import socket",
          "def attempt(action):",
          "    try:",
          "        action()",
          "        return 'reached'",
          "    except Exception as error:",
          "        return type(error).__name__",
          "print(attempt(lambda: socket.create_connection(('example.com', 80), timeout=1)))",
          "print(attempt(lambda: open('/etc/hosts').read()))",
          "print(attempt(lambda: __import__('js')))",
          "print(attempt(lambda: __import__('pyodide_js')))",
        ].join("\n"),
        kind: "python",
      },
      {
        code: "total = 0\nfor n in [2, 3]:\n    total += n\nlabel = 'done'",
        kind: "python",
        watch: ["total", "n", "label"],
      },
    ]);

    expect(sum).toMatchObject({ error: null, output: "5050\n", status: "done" });

    expect(failing).toMatchObject({
      error: { line: 2, message: "IndexError: list index out of range" },
      status: "error",
    });

    expect(sandboxed?.output).toBe("OSError\nFileNotFoundError\nImportError\nImportError\n");
    expect(traced?.status).toBe("done");

    expect(traced?.steps).toStrictEqual([
      { line: 1, read: 0, values: [{ kind: "text", text: "0" }, null, null] },
      {
        line: 2,
        read: 0,
        values: [{ kind: "text", text: "0" }, { kind: "text", text: "2" }, null],
      },
      {
        line: 3,
        read: 0,
        values: [{ kind: "text", text: "2" }, { kind: "text", text: "2" }, null],
      },
      {
        line: 2,
        read: 0,
        values: [{ kind: "text", text: "2" }, { kind: "text", text: "3" }, null],
      },
      {
        line: 3,
        read: 0,
        values: [{ kind: "text", text: "5" }, { kind: "text", text: "3" }, null],
      },
      {
        line: 2,
        read: 0,
        values: [{ kind: "text", text: "5" }, { kind: "text", text: "3" }, null],
      },
      {
        line: 4,
        read: 0,
        values: [
          { kind: "text", text: "5" },
          { kind: "text", text: "3" },
          { kind: "string", value: "done" },
        ],
      },
    ]);
  });
});
