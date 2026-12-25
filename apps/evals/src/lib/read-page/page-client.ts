export type ClientData = {
  cases: { audit: boolean; packet: string; pair: string }[];
  criteria: { id: string; label: string }[];
};

type Side = "A" | "B";
type Problem = { claim: string; criterion: string; serious: boolean; side: Side; where: string };
type Vote = { choice: Side | "tie" | null; done: boolean; problems: Problem[]; reason: string };
type State = { data: ClientData; index: number; votes: Vote[] };

/*
 * The blind read's behavior, run in the reader's browser. These functions are shipped as source
 * (`clientScript`), so each uses only its arguments, the DOM and the other functions shipped with it.
 */

function all<T extends Element>(selector: string, root: ParentNode = document): T[] {
  return [...root.querySelectorAll<T>(selector)];
}

function one<T extends Element>(selector: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(selector);
}

function element(tag: string, content: string, className = ""): HTMLElement {
  const node = document.createElement(tag);
  node.textContent = content;
  node.className = className;
  return node;
}

function formText(fields: FormData, name: string): string {
  const value = fields.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function isAnswered(state: State, index: number): boolean {
  const vote = state.votes[index];
  return Boolean(vote && (state.data.cases[index]?.audit ? vote.done : vote.choice !== null));
}

function choiceLabel(state: State, index: number): string {
  const vote = state.votes[index];

  const labels = new Map([
    ["A", "A is better"],
    ["B", "B is better"],
    ["tie", "About the same"],
  ]);

  if (state.data.cases[index]?.audit) {
    return vote?.done ? "Reviewed" : "Not reviewed yet";
  }

  return vote?.choice ? (labels.get(vote.choice) ?? "") : "No choice yet";
}

function resultJson(state: State): string {
  const verdicts = state.data.cases.flatMap((entry, index) => {
    const vote = state.votes[index];

    return vote && isAnswered(state, index)
      ? [
          {
            choice: vote.choice,
            packet: entry.packet,
            pair: entry.pair,
            problems: vote.problems,
            reason: vote.reason,
          },
        ]
      : [];
  });

  return JSON.stringify({ read: 1, verdicts });
}

function summaryLine(state: State, index: number): HTMLElement {
  const title =
    all<HTMLElement>("section.case")[index]?.querySelector("h2")?.textContent ??
    `Case ${index + 1}`;

  const count = state.votes[index]?.problems.length ?? 0;
  const problems = count > 0 ? ` · ${count} problem${count === 1 ? "" : "s"}` : "";

  return element(
    "li",
    `${title}: ${choiceLabel(state, index)}${problems}`,
    isAnswered(state, index) ? "" : "missing",
  );
}

function renderResult(state: State) {
  one("section.result ol.summary")?.replaceChildren(
    ...state.votes.map((_, index) => summaryLine(state, index)),
  );

  const box = one<HTMLTextAreaElement>("section.result textarea.answer");

  if (box) {
    box.value = resultJson(state);
  }
}

function saveReason(state: State) {
  const field = one<HTMLTextAreaElement>(`section.case[data-case="${state.index}"] textarea.why`);
  const vote = state.votes[state.index];

  if (field && vote) {
    vote.reason = field.value.trim();
  }
}

function show(state: State, index: number) {
  saveReason(state);
  state.index = index;

  for (const section of all<HTMLElement>("section.case")) {
    section.hidden = section.dataset.case !== String(index);
  }

  const result = one<HTMLElement>("section.result");

  if (result) {
    result.hidden = index !== -1;
  }

  if (index === -1) {
    renderResult(state);
  }

  for (const dot of all<HTMLButtonElement>("nav.dots button")) {
    const target = dot.dataset.go === "result" ? -1 : Number(dot.dataset.go);
    dot.setAttribute("aria-current", String(target === index));
    dot.classList.toggle("done", target !== -1 && isAnswered(state, target));
  }

  one(index === -1 ? "section.result" : `section.case[data-case="${index}"]`)?.scrollIntoView({
    block: "start",
  });
}

function renderFlags(state: State, section: HTMLElement) {
  const vote = state.votes[state.index];
  const audit = state.data.cases[state.index]?.audit;

  one("ul.flags", section)?.replaceChildren(
    ...(vote?.problems ?? []).map((problem, position) => {
      const kind =
        state.data.criteria.find((criterion) => criterion.id === problem.criterion)?.label ??
        problem.criterion;

      const remove = element("button", "Remove", "link");
      remove.setAttribute("type", "button");
      remove.dataset.remove = String(position);
      const item = element("li", "");

      item.append(
        element(
          "span",
          `${audit ? "" : `${problem.side} · `}${problem.where} · ${problem.serious ? "Serious" : "Small"} · ${kind}: ${problem.claim} `,
        ),
        remove,
      );

      return item;
    }),
  );
}

function selectedQuote(card: Element): string {
  const selection = globalThis.getSelection();
  const quote = selection?.toString().trim() ?? "";
  return quote && selection?.anchorNode && card.contains(selection.anchorNode) ? quote : "";
}

function openFlag(state: State, button: HTMLElement) {
  const card = button.closest<HTMLElement>("article.side");

  if (!card) {
    return;
  }

  one(".flag-form", card)?.remove();
  const side: Side = button.dataset.side === "B" ? "B" : "A";
  const where = selectedQuote(card) || (button.dataset.place ?? "");
  const form = document.createElement("form");
  form.className = "flag-form";
  form.dataset.side = side;
  form.dataset.where = where;
  form.innerHTML = `<p class="meta"></p><label>What's wrong?<textarea name="claim" rows="2" required></textarea></label><label>About<select name="criterion" required><option value="" disabled selected>Choose one</option></select></label><div class="choices"><label><input type="radio" name="serious" value="yes" required> Serious: would mislead or lose the learner</label><label><input type="radio" name="serious" value="no"> Small</label></div><div class="actions"><button type="submit" class="primary">Add problem</button><button type="button" class="link cancel">Cancel</button></div>`;

  one("p.meta", form)?.replaceChildren(
    state.data.cases[state.index]?.audit ? where : `${side} · ${where}`,
  );

  one("select", form)?.append(
    ...state.data.criteria.map((criterion) => {
      const option = element("option", criterion.label);
      option.setAttribute("value", criterion.id);
      return option;
    }),
  );

  one(".card-top", card)?.after(form);
  one<HTMLTextAreaElement>("textarea", form)?.focus();
}

function addProblem(state: State, form: HTMLFormElement) {
  const fields = new FormData(form);
  const section = form.closest<HTMLElement>("section.case");

  state.votes[state.index]?.problems.push({
    claim: formText(fields, "claim"),
    criterion: formText(fields, "criterion"),
    serious: formText(fields, "serious") === "yes",
    side: form.dataset.side === "B" ? "B" : "A",
    where: form.dataset.where ?? "",
  });

  form.remove();

  if (section) {
    renderFlags(state, section);
  }
}

function choose(state: State, button: HTMLElement) {
  const vote = state.votes[state.index];
  const { choice } = button.dataset;

  if (!vote || (choice !== "A" && choice !== "B" && choice !== "tie")) {
    return;
  }

  vote.choice = choice;

  for (const other of all<HTMLButtonElement>(
    "[data-choice]",
    button.closest("section.case") ?? document,
  )) {
    other.setAttribute("aria-pressed", String(other === button));
  }
}

function copyAnswer(button: HTMLElement) {
  const box = one<HTMLTextAreaElement>("section.result textarea.answer");

  if (!box) {
    return;
  }

  box.select();

  void navigator.clipboard.writeText(box.value).then(
    () => {
      button.textContent = "Copied";
    },
    () => {
      button.textContent = "Select the text above and copy it";
    },
  );
}

function switchSide(button: HTMLElement, side: string) {
  const section = button.closest<HTMLElement>("section.case");

  if (section) {
    section.dataset.show = side;
    section.scrollIntoView({ block: "start" });
  }
}

function finishCase(state: State) {
  const vote = state.votes[state.index];

  if (vote) {
    vote.done = true;
  }

  show(state, state.index === state.data.cases.length - 1 ? -1 : state.index + 1);
}

function onAction(state: State, button: HTMLElement) {
  const section = button.closest<HTMLElement>("section.case");
  const { remove } = button.dataset;

  if (remove && section) {
    state.votes[state.index]?.problems.splice(Number(remove), 1);
    renderFlags(state, section);
  } else if (button.classList.contains("now-b")) {
    switchSide(button, "B");
  } else if (button.classList.contains("flag")) {
    openFlag(state, button);
  } else if (button.classList.contains("cancel")) {
    button.closest("form")?.remove();
  } else if (button.classList.contains("next")) {
    finishCase(state);
  } else if (button.classList.contains("copy")) {
    copyAnswer(button);
  }
}

function onButton(state: State, button: HTMLElement) {
  const { choice, go, show: side } = button.dataset;

  if (go) {
    show(state, go === "result" ? -1 : Number(go));
  } else if (choice) {
    choose(state, button);
  } else if (side) {
    switchSide(button, side);
  } else {
    onAction(state, button);
  }
}

function onClick(state: State, event: MouseEvent) {
  const target = event.target instanceof Element ? event.target : null;

  if (target instanceof HTMLImageElement && target.classList.contains("picture")) {
    const section = target.closest<HTMLElement>("section.case");
    const side = target.closest<HTMLElement>("article.side")?.dataset.side;

    if (section && side && !section.classList.contains("zoom")) {
      section.dataset.show = side;
    }

    section?.classList.toggle("zoom");
    return;
  }

  const button = target?.closest<HTMLButtonElement>("button");

  if (button && button.type !== "submit") {
    onButton(state, button);
  }
}

function readPageClient(data: ClientData) {
  const state: State = {
    data,
    index: 0,
    votes: data.cases.map(() => ({ choice: null, done: false, problems: [], reason: "" })),
  };

  document.addEventListener("click", (event) => onClick(state, event));

  document.addEventListener("submit", (event) => {
    event.preventDefault();

    if (event.target instanceof HTMLFormElement) {
      addProblem(state, event.target);
    }
  });

  show(state, 0);
}

const CLIENT_FUNCTIONS = [
  all,
  one,
  element,
  formText,
  isAnswered,
  choiceLabel,
  resultJson,
  summaryLine,
  renderResult,
  saveReason,
  show,
  renderFlags,
  selectedQuote,
  openFlag,
  addProblem,
  choose,
  copyAnswer,
  switchSide,
  finishCase,
  onAction,
  onButton,
  onClick,
  readPageClient,
];

/** Every function above as source, then the call that starts the page with its data. */
export function clientScript(data: ClientData): string {
  return `${CLIENT_FUNCTIONS.map(String).join("\n")}\nreadPageClient(${JSON.stringify(data)});`;
}
