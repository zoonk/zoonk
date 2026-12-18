import Foundation

/// Main's player sandbox (`packages/player/src/activities/_sandbox`), ported: each worker runs
/// learner code in a Web Worker created from a Blob, so a program can't touch the page and a
/// runaway loop is stopped by terminating the worker. Main starts its workers from data URLs so
/// they don't share the signed-in page's origin; this page has no session to share (a
/// non-persistent store) and its CSP blocks the network. Before any learner code runs, each worker
/// removes its network and storage globals. The host page keeps the worker, times each run out
/// and turns its messages into output, like main's `sandbox-host.ts` and `run-program.ts`.
///
/// Pyodide and sql.js load from jsDelivr only when a Python or SQL activity appears, at the versions
/// core checks programs with on the server (`scripts/verify/code-runtimes.test.mts` fails when they
/// differ).
enum CodeWorkerSources {
  private static let pyodideIndexURL = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/"
  private static let sqlJsBaseURL = "https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/"

  /// The page that hosts the language's worker. `warmUp()` loads the runtime; `run({ code, input })`
  /// resolves with how the run ended and what it printed, `input` being the lines it reads.
  static func page(_ interpreter: DeviceInterpreter, timeLimit: TimeInterval) -> String {
    switch interpreter {
    case .python:
      page(kind: "python", worker: python, runtime: pyodideIndexURL, timeLimit: timeLimit)
    case .javascript:
      page(kind: "javascript", worker: javascript, runtime: "", timeLimit: timeLimit)
    case .html:
      htmlTreePage
    }
  }

  /// Core's `htmlTree`: WebKit parses the fragment as a template's content, the context parse5's
  /// `parseFragment` uses, so the tree matches the one core grades by. Template content is inert:
  /// its scripts never run and nothing in it loads. Prints one opening tag (attributes in double
  /// quotes) or double-quoted trimmed text per line, two spaces per depth.
  private static let htmlTreePage = #"""
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline';">
    <script>
    "use strict";
    const MAX_CODE_BYTES = 65536;
    const MAX_OUTPUT_LENGTH = 10000;

    async function warmUp() { return true; }

    function lineFor(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const attributes = [...node.attributes]
          .map((attribute) => ` ${attribute.localName}=${JSON.stringify(attribute.value)}`)
          .join("");
        return `<${node.localName}${attributes}>`;
      }

      if (node.nodeType === Node.TEXT_NODE && node.data.trim()) {
        return JSON.stringify(node.data.trim());
      }

      return null;
    }

    async function run({ code }) {
      if (new TextEncoder().encode(code).length > MAX_CODE_BYTES) {
        return { stop: "tooMuchOutput", output: "", errorOutput: "" };
      }

      const template = document.createElement("template");
      template.innerHTML = code;
      const lines = [];
      const pending = [...template.content.childNodes].reverse().map((node) => ({ depth: 0, node }));
      let length = 0;

      while (pending.length > 0) {
        const { node, depth } = pending.pop();
        const line = lineFor(node);

        if (line !== null) {
          const text = "  ".repeat(depth) + line;
          length += text.length + Number(lines.length > 0);
          lines.push(text);

          if (length > MAX_OUTPUT_LENGTH) {
            return {
              stop: "tooMuchOutput",
              output: lines.join("\n").slice(0, MAX_OUTPUT_LENGTH),
              errorOutput: "",
            };
          }
        }

        const children = node.localName === "template" ? node.content.childNodes : node.childNodes;

        for (const child of [...children].reverse()) {
          pending.push({ depth: depth + 1, node: child });
        }
      }

      return { stop: "done", output: lines.join("\n"), errorOutput: "" };
    }
    </script>
    """#

  /// The page that tests a regex in a worker: `run({ flags, samples, source })` resolves with
  /// where it matches each sample, or with how the run ended.
  static func regexPage(timeLimit: TimeInterval) -> String {
    page(kind: "regex", worker: regex, runtime: "", timeLimit: timeLimit)
  }

  /// The page that runs SQL in a worker: `run({ query, setup })` resolves with the last table the
  /// query returned, or with how the run ended.
  static func sqlPage(timeLimit: TimeInterval) -> String {
    page(kind: "sql", worker: sql, runtime: sqlJsBaseURL, timeLimit: timeLimit)
  }

  private static func page(
    kind: String, worker: String, runtime: String, timeLimit: TimeInterval
  ) -> String {
    """
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: \(runtime); worker-src blob:; connect-src \(runtime.isEmpty ? "'none'" : runtime);">
    <script>
    "use strict";
    const KIND = \(json(kind));
    const SOURCE = \(json(worker));
    const TIME_LIMIT_MS = \(Int(timeLimit * 1000));
    const MAX_OUTPUT_LENGTH = 10000;
    \(host)
    \(consoleFormat)
    </script>
    """
  }

  private static func json(_ text: String) -> String {
    String(decoding: try! JSONEncoder().encode(text), as: UTF8.self)
  }

  private static let host = #"""
    const LOAD_TIMEOUT_MS = 180_000;
    const REUSED = KIND === "python" || KIND === "sql";
    let host = null;
    let nextId = 1;

    function createHost() {
      const url = URL.createObjectURL(new Blob([SOURCE], { type: "text/javascript" }));
      const worker = new Worker(url, { type: KIND === "python" ? "module" : "classic" });
      const ready = new Promise((resolve) => {
        function finish(isReady) {
          clearTimeout(timer);
          worker.removeEventListener("message", handleMessage);
          worker.removeEventListener("error", fail);
          URL.revokeObjectURL(url);
          if (!isReady) discardHost(worker);
          resolve(isReady);
        }
        function fail() { finish(false); }
        function handleMessage(event) {
          if (event.data.type === "ready" || event.data.type === "loadError") {
            finish(event.data.type === "ready");
          }
        }
        const timer = setTimeout(fail, LOAD_TIMEOUT_MS);
        worker.addEventListener("message", handleMessage);
        worker.addEventListener("error", fail);
      });
      return { ready, worker };
    }

    function discardHost(worker) {
      worker.terminate();
      if (host?.worker === worker) host = null;
    }

    function getHost() {
      if (!REUSED) return createHost();
      host = host ?? createHost();
      return host;
    }

    async function warmUp() {
      if (!REUSED) return true;
      return getHost().ready;
    }

    function pythonError(traceback) {
      const lines = traceback.trimEnd().split("\n");
      const programLine = [...traceback.matchAll(/File "main\.py", line (\d+)/g)].at(-1)?.[1];
      return { line: programLine ? Number(programLine) : null, message: lines.at(-1)?.trim() ?? traceback };
    }

    /** One run, in Python's or SQL's warm worker or a fresh one. Output is kept when it fails or runs out of time. */
    async function run(request) {
      const current = getHost();
      if (!(await current.ready)) {
        return { stop: "unavailable" };
      }
      const id = nextId++;
      const streams = { stderr: "", stdout: "" };

      return new Promise((resolve) => {
        function finish(outcome, keepWorker) {
          clearTimeout(timer);
          current.worker.removeEventListener("message", handleMessage);
          if (!keepWorker || !REUSED) discardHost(current.worker);
          resolve({ errorOutput: streams.stderr, output: streams.stdout.slice(0, MAX_OUTPUT_LENGTH), ...outcome });
        }

        function handleMessage({ data }) {
          if (data.id !== id) return;
          if (data.type === "done") return finish({ matches: data.matches, readLines: data.readLines, stop: "done", table: data.table }, true);
          if (data.type === "error") {
            const error = KIND === "python" ? pythonError(data.message) : { line: data.line ?? null, message: data.message };
            return finish({ stop: "error", readLines: data.readLines, ...error }, true);
          }
          streams[data.stream] += data.type === "log" ? formatConsoleArgs(data.args) + "\n" : data.text;
          if (streams.stdout.length + streams.stderr.length > MAX_OUTPUT_LENGTH) finish({ stop: "tooMuchOutput" }, false);
        }

        const timer = setTimeout(() => finish({ stop: "timeout" }, false), TIME_LIMIT_MS);
        current.worker.addEventListener("message", handleMessage);
        current.worker.postMessage({ ...request, id });
      });
    }
    """#

  /// Core's `formatConsoleArgs`: a `console.log` call as Node prints it on one line.
  private static let consoleFormat = #"""
    const IDENTIFIER = /^[$A-Z_a-z][\w$]*$/u;

    function quote(text) {
      return text.includes("'") && !text.includes('"') ? `"${text}"` : `'${text.replaceAll("'", "\\'")}'`;
    }

    function list(open, items, close) {
      return items.length === 0 ? `${open}${close}` : `${open} ${items.join(", ")} ${close}`;
    }

    function formatTagged(value) {
      switch (value.$zoonk) {
        case "circular": return "[Circular]";
        case "deepArray": return "[Array]";
        case "deepObject": return "[Object]";
        case "function": return value.name ? `[Function: ${value.name}]` : "[Function (anonymous)]";
        case "map": return `Map(${value.entries.length}) ${list("{", value.entries.map(([key, item]) => `${formatNested(key)} => ${formatNested(item)}`), "}")}`;
        case "object": {
          const body = list("{", value.entries.map(([key, item]) => `${IDENTIFIER.test(key) ? key : quote(key)}: ${formatNested(item)}`), "}");
          return value.name ? `${value.name} ${body}` : body;
        }
        case "set": return `Set(${value.values.length}) ${list("{", value.values.map((item) => formatNested(item)), "}")}`;
        case "text": return value.text;
        case "undefined": return "undefined";
        default: return "";
      }
    }

    function formatNested(value) {
      return typeof value === "string" ? quote(value) : formatConsoleValue(value);
    }

    function formatConsoleValue(value) {
      if (Array.isArray(value)) return list("[", value.map((item) => formatNested(item)), "]");
      if (typeof value === "object" && value !== null && "$zoonk" in value) return formatTagged(value);
      if (Object.is(value, -0)) return "-0";
      return String(value);
    }

    function formatConsoleArgs(args) {
      return args.map((arg) => formatConsoleValue(arg)).join(" ");
    }
    """#

  private static let lockDown = #"""
    function lockDown() {
      for (const name of ["BroadcastChannel","EventSource","SharedWorker","WebSocket","WebSocketStream","WebTransport","Worker","XMLHttpRequest","caches","fetch","importScripts","indexedDB"]) {
        for (let target = self; target; target = Object.getPrototypeOf(target)) {
          if (Object.prototype.hasOwnProperty.call(target, name)) {
            try {
              Object.defineProperty(target, name, { configurable: false, value: undefined, writable: false });
            } catch {}
          }
        }
      }
    }
    """#

  /// One program per worker, so nothing a run leaves behind leaks into the next. `console`
  /// output is sent as structured-cloneable values and formatted on the page. The run ends when
  /// the program and every timer it started have finished.
  private static let javascript = #"""
    "use strict";
    \#(lockDown)
    const post = self.postMessage.bind(self);
    const nativeSetTimeout = self.setTimeout.bind(self);
    const nativeClearTimeout = self.clearTimeout.bind(self);
    const nativeSetInterval = self.setInterval.bind(self);
    const nativeClearInterval = self.clearInterval.bind(self);
    const AsyncFunction = (async () => {}).constructor;
    const state = { finished: false, id: null, mainDone: false, pending: new Set() };
    const MAX_DEPTH = 4;

    function toCloneable(value, depth, path) {
      if (typeof value === "function") return { $zoonk: "function", name: value.name };
      if (typeof value === "symbol") return { $zoonk: "text", text: value.toString() };
      if (typeof value === "bigint") return { $zoonk: "text", text: value.toString() + "n" };
      if (value === undefined) return { $zoonk: "undefined" };
      if (value === null || typeof value !== "object") return value;
      if (path.includes(value)) return { $zoonk: "circular" };
      if (depth > MAX_DEPTH) return { $zoonk: Array.isArray(value) ? "deepArray" : "deepObject" };
      const next = [...path, value];
      const inner = (item) => toCloneable(item, depth + 1, next);
      if (Array.isArray(value)) return value.map(inner);
      if (value instanceof Error) return { $zoonk: "text", text: value.name + ": " + value.message };
      if (value instanceof Date) return { $zoonk: "text", text: value.toISOString() };
      if (value instanceof Map) return { $zoonk: "map", entries: [...value].map(([key, item]) => [inner(key), inner(item)]) };
      if (value instanceof Set) return { $zoonk: "set", values: [...value].map(inner) };
      const constructor = Object.getPrototypeOf(value)?.constructor;
      const name = constructor && constructor !== Object ? constructor.name : "";
      return { $zoonk: "object", entries: Object.keys(value).map((key) => [key, inner(value[key])]), name };
    }

    function send(stream, args) {
      if (!state.finished) {
        post({ args: args.map((arg) => toCloneable(arg, 0, [])), id: state.id, stream, type: "log" });
      }
    }

    // WebKit keeps the line on the error; the function wrapper adds two lines before the program.
    function lineOf(error) {
      const line = Number(error && error.line) - 2;
      return line > 0 ? line : null;
    }

    function fail(error) {
      if (state.finished) return;
      state.finished = true;
      const message = error instanceof Error ? error.name + ": " + error.message : "Uncaught " + String(error);
      post({ id: state.id, readLines: __zoonkInput.read, line: lineOf(error), message, type: "error" });
    }

    function maybeFinish() {
      if (state.mainDone && !state.finished && state.pending.size === 0) {
        state.finished = true;
        post({ id: state.id, readLines: __zoonkInput.read, type: "done" });
      }
    }

    function guarded(callback, args) {
      try {
        if (typeof callback === "function") callback(...args);
      } catch (error) {
        fail(error);
      }
    }

    \#(javascriptInput)
    console.log = console.info = console.debug = console.table = (...args) => send("stdout", args);
    console.error = console.warn = (...args) => send("stderr", args);

    self.setTimeout = (callback, delay, ...args) => {
      const handle = nativeSetTimeout(() => {
        state.pending.delete(handle);
        guarded(callback, args);
        maybeFinish();
      }, delay);
      state.pending.add(handle);
      return handle;
    };

    self.clearTimeout = (handle) => {
      state.pending.delete(handle);
      nativeClearTimeout(handle);
      nativeSetTimeout(maybeFinish, 0);
    };

    self.setInterval = (callback, delay, ...args) => {
      const handle = nativeSetInterval(() => guarded(callback, args), delay);
      state.pending.add(handle);
      return handle;
    };

    self.clearInterval = (handle) => {
      state.pending.delete(handle);
      nativeClearInterval(handle);
      nativeSetTimeout(maybeFinish, 0);
    };

    self.addEventListener("unhandledrejection", (event) => fail(event.reason));
    lockDown();

    self.onmessage = (event) => {
      state.id = event.data.id;
      __zoonkFeed(event.data.input);
      let main;
      try {
        main = new AsyncFunction(event.data.code);
      } catch (error) {
        fail(error);
        return;
      }
      Promise.resolve()
        .then(() => main())
        .then(() => nativeSetTimeout(() => { state.mainDone = true; maybeFinish(); }, 0), fail);
    };

    post({ type: "ready" });
    """#

  /// Main's `REGEX_WORKER_SOURCE`: where the regex matches each sample.
  private static let regex = #"""
    "use strict";
    self.onmessage = (event) => {
      const { flags, id, samples, source } = event.data;
      try {
        const regex = new RegExp(source, flags);
        const matches = samples.map((sample) => {
          const found = regex.exec(sample);
          return found ? { end: found.index + found[0].length, start: found.index } : null;
        });
        self.postMessage({ id, matches, type: "done" });
      } catch (error) {
        self.postMessage({ id, message: String(error), type: "error" });
      }
    };

    self.postMessage({ type: "ready" });
    """#

  /// Main's `SQL_WORKER_SOURCE`: SQLite through sql.js with core's `SQL_JS_CONFIG` and
  /// `SQL_LAST_TABLE_SOURCE`, a fresh database per query.
  private static let sql = #"""
    "use strict";
    \#(lockDown)
    const BASE_URL = \#(json(sqlJsBaseURL));
    const SQL_JS_CONFIG = {"useOldExtensionFunctions":false};
    importScripts(BASE_URL + "sql-wasm.js");
    const post = self.postMessage.bind(self);
    function lastTable(db, query) {
      const cell = (value) => {
        if (value instanceof Uint8Array) return "[blob]";
        return typeof value === "number" && !Number.isFinite(value) ? null : value;
      };
      let table = { columns: [], rows: [] };
      for (const statement of db.iterateStatements(query)) {
        const columns = statement.getColumnNames();
        const rows = [];
        while (statement.step()) {
          if (rows.length <= 200) rows.push(statement.get().map(cell));
        }
        if (columns.length > 0) table = { columns, rows };
      }
      return table;
    }

    const ready = initSqlJs({ ...SQL_JS_CONFIG, locateFile: (file) => BASE_URL + file }).then(
      (SQL) => {
        lockDown();
        post({ type: "ready" });
        return SQL;
      },
      (error) => {
        post({ message: String(error), type: "loadError" });
        return null;
      },
    );

    self.onmessage = async (event) => {
      const SQL = await ready;
      if (!SQL) return;
      const { id, query, setup } = event.data;
      const db = new SQL.Database();
      try {
        for (const statement of setup) db.run(statement.sql, statement.params);
        post({ id, table: lastTable(db, query), type: "done" });
      } catch (error) {
        post({ id, message: String((error && error.message) || error), type: "error" });
      } finally {
        db.close();
      }
    };
    """#

  /// Core's `JAVASCRIPT_INPUT_SOURCE`: `prompt()` returns the next input line, or null past the
  /// last, and `__zoonkFeed(lines)` sets the lines for the next run.
  private static let javascriptInput = #"""
    const __zoonkInput = { lines: [], read: 0 };
    globalThis.__zoonkFeed = (lines) => {
      __zoonkInput.lines = Array.isArray(lines) ? lines.map(String) : [];
      __zoonkInput.read = 0;
    };
    globalThis.prompt = () => (__zoonkInput.read < __zoonkInput.lines.length ? __zoonkInput.lines[__zoonkInput.read++] : null);
    """#

  /// Core's `PYTHON_INPUT_SOURCE`: `sys.stdin` is a text stream holding the input lines, so it
  /// reads as a terminal does, and it echoes what it reads to stdout as a terminal shows typing;
  /// `feed(json)` sets the lines for the next run.
  private static let pythonInput = #"""
    import io as _zoonk_io
    import json as _zoonk_json
    import sys as _zoonk_sys

    class _ZoonkInput(_zoonk_io.StringIO):
        def _echo(self, text):
            _zoonk_sys.stdout.write(text)
            return text

        def read(self, size=-1):
            return self._echo(super().read(size))

        def readline(self, size=-1):
            return self._echo(super().readline(size))

        @property
        def read_count(self):
            return self.getvalue()[: self.tell()].count("\n")

    def feed(text):
        _zoonk_sys.stdin = _ZoonkInput("".join(line + "\n" for line in _zoonk_json.loads(text)))

    def read_count():
        return getattr(_zoonk_sys.stdin, "read_count", 0)
    """#

  /// Python through Pyodide, in a module worker. Booting takes a few seconds, so one worker is
  /// kept and every run gets fresh globals. The `js` module sees an empty object instead of the
  /// worker's globals.
  private static let python = #"""
    \#(lockDown)
    const INDEX_URL = \#(json(pyodideIndexURL));
    const INPUT_SOURCE = \#(json(pythonInput));
    const post = (message) => self.postMessage(message);
    const state = { decoders: {}, id: null, input: null };

    function writer(stream) {
      return {
        write(buffer) {
          const decoder = state.decoders[stream];
          post({ id: state.id, stream, text: decoder.decode(buffer, { stream: true }), type: "output" });
          return buffer.length;
        },
      };
    }

    const ready = import(INDEX_URL + "pyodide.mjs")
      .then(({ loadPyodide }) => loadPyodide({ indexURL: INDEX_URL, jsglobals: {} }))
      .then((pyodide) => {
        pyodide.setStdout(writer("stdout"));
        pyodide.setStderr(writer("stderr"));
        pyodide.setStdin({ stdin: () => null });
        state.input = pyodide.globals.get("dict")();
        pyodide.runPython(INPUT_SOURCE, { globals: state.input });
        lockDown();
        post({ type: "ready" });
        return pyodide;
      })
      .catch((error) => {
        post({ message: String(error), type: "loadError" });
        return null;
      });

    self.onmessage = async (event) => {
      const pyodide = await ready;
      if (!pyodide) return;
      const { code, id, input } = event.data;
      state.id = id;
      state.decoders = { stderr: new TextDecoder(), stdout: new TextDecoder() };
      state.input.get("feed")(JSON.stringify(input ?? []));
      const globals = pyodide.globals.get("dict")();
      globals.set("__name__", "__main__");
      try {
        await pyodide.runPythonAsync(code, { dedent: false, filename: "main.py", globals });
        pyodide.runPython("import sys\nsys.stdout.flush()\nsys.stderr.flush()");
        post({ id, readLines: state.input.get("read_count")(), type: "done" });
      } catch (error) {
        pyodide.runPython("import sys\nsys.stdout.flush()\nsys.stderr.flush()");
        post({ id, readLines: state.input.get("read_count")(), message: String((error && error.message) || error), type: "error" });
      } finally {
        globals.destroy();
      }
    };
    """#
}
