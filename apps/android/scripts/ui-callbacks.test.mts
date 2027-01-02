import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "vitest";

/**
 * View-model and store functions that take a function, and why none is a screen's callback called
 * later (the rule in `apps/android/AGENTS.md`: a function in a view model or store that suspends,
 * launches or listens takes no function from the UI to call later; it publishes an outcome for the
 * visit, and the screen's current frame acts on it). A call in the same frame, before anything
 * suspends, is a reason; a call after a suspension or from a listener is not: publish a
 * `VisitOutcome` instead. A new function fails until it's listed here with its reason, and a listed
 * one that's gone fails too.
 *
 * It guards against a mistake, not a determined workaround. It reads a member function's parameters
 * typed as a function (`() -> Unit`, `suspend (T) -> R`), as a function-type alias (an alias of an
 * alias too) or as a `fun interface`, in a class extending `ViewModel` or named `…Store`, member
 * extensions included. It doesn't read a private member, which no screen can call, a function-valued
 * property a frame sets, a lambda inside a data class or another parameter type, a constructor's
 * parameters, or a class that is neither.
 */
const REASONS: Record<string, string> = {
  "core/data MindMapStore.watchReads(arrived)":
    "MindMapViewModel's own listener on its maps' state, held by the view model, never a frame.",
  "core/data OwnPageStore.change(edit)":
    "What the page looks like with the change, worked out from the page alone: a transformation, never a screen's callback.",
  "core/data PasskeyStore.askToSignIn(host)":
    "The view model's own window holder, asked for when the passkey prompt opens; no frame passes it.",
  "core/data PasskeyStore.carryOn(host)":
    "The view model's own window holder, asked for when the passkey prompt opens; no frame passes it.",
  "core/data SessionStore.signIn(obtain)":
    "AccountStore's or PasskeyStore's own token call, awaited by its caller.",
  "core/data SubscriptionStore.buy(host)":
    "The Checkout view model's own window holder, asked for when Play's sheet opens; no frame passes it.",
  "core/data SubscriptionStore.change(host)":
    "The PlusChanges view model's own window holder, asked for when Play's dialog opens; no frame passes it.",
  "core/runtime DraftStore.follow(transition)":
    "SessionStore's own transition, run under the drafts' lock and awaited by it; no screen passes one.",
  "core/runtime DraftStore.launch(block)": "The store's own work on its scope, from other stores.",
  "feature/onboarding GoalSwitcherViewModel.pause(pause)":
    "PlanStore's own pause, awaited on the view model's scope; it sets only the view model's state, never a frame.",
  "feature/onboarding PlanLinkViewModel.makeRoom(pause)":
    "PlanStore's own pause, awaited on the view model's scope; it sets only the view model's state, never a frame.",
  "feature/onboarding StartGoalViewModel.settle(explanation)":
    "Called in the same frame, before anything suspends: it builds the goal's input.",
  "feature/people OwnPageViewModel.change(edit)":
    "What the page looks like with the change, handed to the store as it is.",
  "schools/core OwnWorkStore.save(block)":
    "HandInViewModel's own save, which goes on after its page is gone; it touches no frame.",
  "schools/core RoomStore.change(change)":
    "What a tap or a card does to the class being asked, applied at once and never kept.",
};

const ROOT = path.join(import.meta.dirname, "..");

async function kotlinFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });

  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        return entry.name === "build" || entry.name.startsWith(".")
          ? Promise.resolve([])
          : kotlinFiles(full);
      }

      return Promise.resolve(
        full.includes(`${path.sep}src${path.sep}main${path.sep}`) && entry.name.endsWith(".kt")
          ? [full]
          : [],
      );
    }),
  );

  return nested.flat();
}

/** The text from [from] to the bracket that closes the one open there. */
function closing(text: string, from: number, open: string, close: string): number {
  let depth = 1;

  for (let index = from; index < text.length; index += 1) {
    if (text[index] === open) {
      depth += 1;
    } else if (text[index] === close) {
      depth -= 1;
    }

    if (depth === 0) {
      return index;
    }
  }

  return text.length;
}

/** A parameter list split at its top-level commas. */
function parameters(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (let index = 0; index < list.length; index += 1) {
    const character = list[index] ?? "";
    // The `>` of a function type's `->` closes nothing.
    const arrow = character === ">" && list[index - 1] === "-";

    if ("(<".includes(character)) {
      depth += 1;
    } else if (")>".includes(character) && !arrow) {
      depth -= 1;
    }

    if (character === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += character;
    }
  }

  return [...parts, current];
}

/**
 * The names that stand for a function type: a `typealias` of one (`typealias LeaveTest = suspend () -> …`), an alias
 * of such an alias, and a `fun interface`.
 */
export function functionAliases(sources: string[]): Set<string> {
  const aliases = sources.flatMap((source) =>
    [...source.matchAll(/typealias (?<name>\w+)(?:<[^=]*>)?\s*=\s*(?<type>[^\n]+)/gu)].map(
      (match) => ({ name: match.groups?.name ?? "", type: (match.groups?.type ?? "").trim() }),
    ),
  );

  const names = new Set(
    sources.flatMap((source) =>
      [...source.matchAll(/fun interface (?<name>\w+)/gu)].map((match) => match.groups?.name ?? ""),
    ),
  );

  let grew = true;

  while (grew) {
    const before = names.size;

    for (const { name, type } of aliases) {
      if (type.includes("->") || names.has(type.replaceAll(/[?\s]|<.*>/gu, ""))) {
        names.add(name);
      }
    }

    grew = names.size > before;
  }

  return names;
}

/** Each function of a view model (a class extending `ViewModel`) or a store (a class named `…Store`) that takes a function. */
export function sitesIn(source: string, module: string, aliases: Set<string>): string[] {
  const classes = [...source.matchAll(/^(?:[a-z]+ )*class (?<name>\w+)\b/gmu)];

  return classes.flatMap((match, position) => {
    const start = match.index ?? 0;
    const end = classes[position + 1]?.index ?? source.length;
    const name = match.groups?.name ?? "";
    let headerEnd = start;
    let depth = 0;

    while (headerEnd < end) {
      const character = source[headerEnd];

      if (character === "(") {
        depth += 1;
      } else if (character === ")") {
        depth -= 1;
      } else if (character === "{" && depth === 0) {
        break;
      }

      headerEnd += 1;
    }

    const header = source.slice(start, headerEnd);

    if (!/:\s*[\w.]*ViewModel\(/u.test(header) && !name.endsWith("Store")) {
      return [];
    }

    const body = source.slice(headerEnd, end);

    return [
      ...body.matchAll(
        /\n {4}(?:(?:internal|public|suspend|override|inline|operator)\s+)*fun (?:<[^>]*>\s*)?(?:[\w.?]+(?:<[^>]*>)?\??\.)?(?<fun>\w+)\s*\(/gu,
      ),
    ].flatMap((found) => {
      const open = (found.index ?? 0) + found[0].length;
      const list = body.slice(open, closing(body, open, "(", ")"));

      const functions = parameters(list)
        .filter((parameter) => parameter.includes(":"))
        .filter((parameter) => {
          const type = parameter.slice(parameter.indexOf(":") + 1);
          const declared = type.split("=")[0]?.replaceAll(/[?\s]/gu, "") ?? "";
          return type.includes("->") || aliases.has(declared);
        })
        .map((parameter) => parameter.split(":")[0]?.trim().split(/\s+/u).at(-1) ?? "");

      return functions.length === 0
        ? []
        : [`${module} ${name}.${found.groups?.fun}(${functions.join(", ")})`];
    });
  });
}

async function sites(): Promise<string[]> {
  const folders = await Promise.all(
    ["core", "feature", "schools"].map((folder) => kotlinFiles(path.join(ROOT, folder))),
  );

  const sources = await Promise.all(
    folders.flat().map(async (file) => ({ file, source: await readFile(file, "utf8") })),
  );

  const aliases = functionAliases(sources.map(({ source }) => source));

  return [
    ...new Set(
      sources.flatMap(({ file, source }) => {
        const owner = path.relative(ROOT, file).split(`${path.sep}src${path.sep}`)[0] ?? "";
        return sitesIn(source, owner.split(path.sep).join("/"), aliases);
      }),
    ),
  ].toSorted();
}

describe("view-model and store functions that take a function", () => {
  it("say why none is a screen's callback called later", async () => {
    const found = await sites();

    assert.deepEqual(
      found.filter((site) => !(site in REASONS)),
      [],
      "A view model or store takes a function: list it in REASONS with why it isn't a screen's callback called after a suspension, or publish a VisitOutcome the screen acts on instead",
    );

    assert.deepEqual(
      Object.keys(REASONS).filter((site) => !found.includes(site)),
      [],
      "A listed function is gone: remove it from REASONS",
    );
  });
});

describe(sitesIn, () => {
  const kinds = [
    "typealias Callback = () -> Unit",
    "typealias Chained = Callback",
    "fun interface Done { fun run() }",
  ].join("\n");

  function found(member: string): string[] {
    const source = `${kinds}\nclass ProbeViewModel : ViewModel() {\n${member}\n}`;
    return sitesIn(source, "feature/probe", functionAliases([source]));
  }

  it.each([
    [
      "a lambda with a default",
      "    suspend fun save(done: () -> Unit = {}) { done() }",
      "save(done)",
    ],
    ["an alias of an alias", "    suspend fun save(done: Chained) { done() }", "save(done)"],
    ["a fun interface", "    suspend fun save(done: Done) { done.run() }", "save(done)"],
    [
      "a member extension",
      "    suspend fun String.save(done: () -> Unit) { done() }",
      "save(done)",
    ],
    [
      "two lambdas",
      "    suspend fun save(first: () -> Unit, second: () -> Unit) { second() }",
      "save(first, second)",
    ],
  ])("reads %s", (_, member, key) => {
    assert.deepEqual(found(member), [`feature/probe ProbeViewModel.${key}`]);
  });

  it("reads a store by its name and leaves private members and other classes out", () => {
    const source = [
      "class PlanStore(private val api: Api) {",
      "    suspend fun <T> write(write: suspend (Session) -> T): T = TODO()",
      "    private suspend fun <T> read(fetch: suspend (Session) -> T): T = TODO()",
      "}",
      "",
      "class Formatter {",
      "    fun format(map: (String) -> String) = Unit",
      "}",
    ].join("\n");

    assert.deepEqual(sitesIn(source, "core/data", new Set()), ["core/data PlanStore.write(write)"]);
  });
});
