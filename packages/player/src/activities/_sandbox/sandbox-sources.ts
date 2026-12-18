import { CONSOLE_VALUE_SOURCE } from "@zoonk/core/library/activities/programs/console-values";
import {
  JAVASCRIPT_INPUT_SOURCE,
  PYTHON_INPUT_SOURCE,
} from "@zoonk/core/library/activities/programs/program-input";
import {
  SQL_JS_CONFIG,
  SQL_LAST_TABLE_SOURCE,
} from "@zoonk/core/library/activities/programs/sql-setup";

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
const SQL_JS_BASE_URL = "https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/";

const LOCKED_GLOBALS = [
  "BroadcastChannel",
  "EventSource",
  "SharedWorker",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "Worker",
  "XMLHttpRequest",
  "caches",
  "fetch",
  "importScripts",
  "indexedDB",
];

// Removing network globals does not prevent learner code from reaching servers through dynamic import().
const LOCK_DOWN = `
function lockDown() {
  for (const name of ${JSON.stringify(LOCKED_GLOBALS)}) {
    for (let target = self; target; target = Object.getPrototypeOf(target)) {
      if (Object.prototype.hasOwnProperty.call(target, name)) {
        try {
          Object.defineProperty(target, name, { configurable: false, value: undefined, writable: false });
        } catch {}
      }
    }
  }
}
`;

export const JAVASCRIPT_WORKER_SOURCE = `"use strict";
${LOCK_DOWN}
const post = self.postMessage.bind(self);
const nativeSetTimeout = self.setTimeout.bind(self);
const nativeClearTimeout = self.clearTimeout.bind(self);
const nativeSetInterval = self.setInterval.bind(self);
const nativeClearInterval = self.clearInterval.bind(self);
const AsyncFunction = (async () => {}).constructor;
const state = { failed: false, finished: false, id: null, mainDone: false, pending: new Set() };
${CONSOLE_VALUE_SOURCE}
${JAVASCRIPT_INPUT_SOURCE}
function send(stream, args) {
  if (!state.finished) {
    post({ args: args.map((arg) => toCloneable(arg, 0, [])), id: state.id, stream, type: "log" });
  }
}

function lineOf(error) {
  const match = /(?:<anonymous>|Function):(\\d+):\\d+/.exec(String(error && error.stack));
  const line = match ? Number(match[1]) - 2 : 0;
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
`;

export const PYTHON_WORKER_SOURCE = `
${LOCK_DOWN}
const INDEX_URL = ${JSON.stringify(PYODIDE_INDEX_URL)};
const INPUT_SOURCE = ${JSON.stringify(PYTHON_INPUT_SOURCE)};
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
    pyodide.runPython("import sys\\nsys.stdout.flush()\\nsys.stderr.flush()");
    post({ id, readLines: state.input.get("read_count")(), type: "done" });
  } catch (error) {
    pyodide.runPython("import sys\\nsys.stdout.flush()\\nsys.stderr.flush()");
    post({ id, readLines: state.input.get("read_count")(), message: String((error && error.message) || error), type: "error" });
  } finally {
    globals.destroy();
  }
};
`;

export const REGEX_WORKER_SOURCE = `"use strict";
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
`;

export const SQL_WORKER_SOURCE = `"use strict";
${LOCK_DOWN}
const BASE_URL = ${JSON.stringify(SQL_JS_BASE_URL)};
const SQL_JS_CONFIG = ${JSON.stringify(SQL_JS_CONFIG)};
importScripts(BASE_URL + "sql-wasm.js");
const post = self.postMessage.bind(self);
${SQL_LAST_TABLE_SOURCE}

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
`;
