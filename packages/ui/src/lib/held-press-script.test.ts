import { afterEach, describe, expect, it, vi } from "vitest";
import { HELD_PRESS_SCRIPT } from "./held-press-script";

type Page = Window & typeof globalThis;

// oxlint-disable-next-line no-script-url -- React's own placeholder action, compared, never run.
const REACT_ACTION = "javascript:throw new Error('React form unexpectedly submitted.')";

/** React marks every node it hydrates with its props. */
function own(...nodes: Element[]) {
  for (const node of nodes) {
    Object.assign(node, { __reactProps$test: {} });
  }
}

/** React's inline form-replay listener, as react-dom-server writes it into the page. */
function listenLikeReactsReplayScript(page: Page) {
  page.addEventListener("submit", (event) => {
    const form = event.target as HTMLFormElement;
    const { submitter } = event as SubmitEvent;
    const action = submitter?.getAttribute("formAction") ?? form.action;

    if (event.defaultPrevented || action !== REACT_ACTION) {
      return;
    }

    event.preventDefault();
    const replay = page.document as Document & { $$reactFormReplay?: unknown[] };
    replay.$$reactFormReplay ??= [];
    replay.$$reactFormReplay.push(form, submitter, new page.FormData(form));
  });
}

/** A page of its own for each test, since the script listens on its window for good. */
function openPage(body: string) {
  const frame = document.createElement("iframe");
  document.body.append(frame);
  const page = frame.contentWindow as Page;
  const frames: FrameRequestCallback[] = [];
  const clock = { now: 0, timers: [] as { at: number; callback: () => void }[] };
  const reached: MouseEvent[] = [];
  const submits: SubmitEvent[] = [];
  const submitted: SubmitEvent[] = [];

  page.requestAnimationFrame = (callback) => frames.push(callback);

  Object.assign(page, {
    setTimeout: (callback: () => void, delay = 0) =>
      clock.timers.push({ at: clock.now + delay, callback }),
  });

  // Before the script, so it sees every submit the browser would send.
  page.addEventListener("submit", (event) => submits.push(event as SubmitEvent), { capture: true });
  listenLikeReactsReplayScript(page);

  const script = page.document.createElement("script");
  script.textContent = HELD_PRESS_SCRIPT;
  page.document.head.append(script);
  page.document.body.innerHTML = body;

  // React listens at the root, after the script's listener on the window.
  page.document.addEventListener("click", (event) => reached.push(event));

  page.document.addEventListener("submit", (event) => {
    if (event.target instanceof page.HTMLFormElement && "__reactProps$test" in event.target) {
      event.preventDefault();
      submitted.push(event as SubmitEvent);
    }
  });

  const runFrame = () => {
    for (const callback of frames.splice(0)) {
      callback(0);
    }
  };

  const wait = (ms = 0) => {
    clock.now += ms;
    const due = clock.timers.filter((timer) => timer.at <= clock.now);
    clock.timers = clock.timers.filter((timer) => timer.at > clock.now);

    for (const timer of due) {
      timer.callback();
    }
  };

  return {
    commit: () => {
      own(page.document.body);
      page.zoonkHeldPresses?.commit();
    },
    find: <Found extends Element = HTMLElement>(selector: string) =>
      page.document.querySelector<Found>(selector)!,
    frame: (count = 1) => {
      Array.from({ length: count }).forEach(() => runFrame());
    },
    leave: () => page.dispatchEvent(new page.Event("pagehide")),
    page,
    press: (target: Element, init: PointerEventInit = {}) =>
      target.dispatchEvent(
        new page.PointerEvent("click", {
          bubbles: true,
          cancelable: true,
          detail: 1,
          pointerType: "touch",
          ...init,
        }),
      ),
    reached,
    replayQueue: () =>
      (page.document as Document & { $$reactFormReplay?: unknown[] }).$$reactFormReplay,
    submits,
    submitted,
    wait,
  };
}

function fakeMicrophone(page: Page) {
  const track = { stop: vi.fn() };
  const grants: ((stream: { getTracks: () => (typeof track)[] }) => void)[] = [];
  const contexts: { close: ReturnType<typeof vi.fn> }[] = [];

  const getUserMedia = vi.fn(
    () =>
      new Promise((resolve) => {
        grants.push(resolve);
      }),
  );

  class FakeAudioContext {
    state = "suspended";
    close = vi.fn(() => Promise.resolve());
    resume = vi.fn(() => Promise.resolve());

    constructor() {
      contexts.push(this);
    }
  }

  Object.assign(page, { AudioContext: FakeAudioContext });
  Object.defineProperty(page.navigator, "mediaDevices", { value: { getUserMedia } });

  return {
    contexts,
    getUserMedia,
    grant: () => grants.at(-1)?.({ getTracks: () => [track] }),
    track,
  };
}

describe("the keeper of presses made before React owns a control", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("holds a press, shows it at once and presses the control once React has owned it a frame", () => {
    const { commit, find, frame, page, press, reached } = openPage(
      '<button type="button"><span>Create</span></button>',
    );

    const button = find("button");

    expect(press(find("span"))).toBe(false);
    expect(button.dataset.held).toBe("");
    expect(button.getAttribute("aria-busy")).toBe("true");

    commit();
    frame();
    own(button);
    frame();

    expect(reached).toHaveLength(0);

    frame();

    expect(reached).toHaveLength(1);
    expect(reached[0]).toBeInstanceOf(page.PointerEvent);
    expect(reached[0]).toMatchObject({ detail: 1, isTrusted: false, pointerType: "touch" });
    expect("held" in button.dataset).toBe(true);

    frame(2);

    expect("held" in button.dataset).toBe(false);
    expect(button.hasAttribute("aria-busy")).toBe(false);
  });

  it("lets a press through once React owns the control", () => {
    const { commit, find, press, reached } = openPage("<button>Create</button>");

    commit();
    own(find("button"));

    expect(press(find("button"))).toBe(true);
    expect(reached).toHaveLength(1);
    expect("held" in find("button").dataset).toBe(false);
  });

  it("swallows a second press while the first one waits", () => {
    const { commit, find, frame, press, reached } = openPage("<button>Create</button>");

    press(find("button"));
    commit();
    own(find("button"));
    frame();

    expect(press(find("button"))).toBe(false);

    frame(4);

    expect(reached).toHaveLength(1);
  });

  it("leaves links, modified clicks and what isn't a control to the browser", () => {
    const { find, press } = openPage(
      '<a href="#pricing"><span>Pricing</span></a><a href="#log-in" role="button">Log in</a><button>Create</button><p>Text</p>',
    );

    expect(press(find("a span"))).toBe(true);
    expect(press(find("[role=button]"))).toBe(true);
    expect(press(find("button"), { metaKey: true })).toBe(true);
    expect(press(find("p"))).toBe(true);
    expect("held" in find("button").dataset).toBe(false);
  });

  it("drops a press whose control is gone, turned off or hidden by then, and clears its mark", () => {
    const { commit, find, frame, page, press, reached } = openPage(
      '<button id="gone">Create</button><button id="off">Retry</button><button id="hidden">Save</button>',
    );

    const gone = find("#gone");
    const off = find("#off");
    const hidden = find("#hidden");

    for (const button of [gone, off, hidden]) {
      press(button);
    }

    gone.remove();
    off.setAttribute("aria-disabled", "true");
    Object.assign(hidden, { checkVisibility: () => false });
    commit();
    own(off, hidden);
    frame(6);

    expect(reached).toHaveLength(0);
    expect("held" in gone.dataset).toBe(false);
    expect(page.document.querySelectorAll("[data-held], [aria-busy]")).toHaveLength(0);
  });

  it("moves a press to the control that takes its place when the page swaps in the part it's in", async () => {
    const { commit, find, frame, page, press, reached } = openPage(
      '<div id="bar"><div><button>More</button><button>Goal</button><button><i aria-hidden="true">AB</i>More</button></div></div>',
    );

    press(find("button:last-child"), { pointerType: "mouse" });
    commit();
    frame();

    const live = page.document.createElement("div");
    live.innerHTML = "<button>Goal</button><button>More</button><button>More</button>";
    const [goal, first, second] = live.querySelectorAll("button");
    own(goal!, first!, second!);
    find("#bar").replaceChildren(live);
    await Promise.resolve();

    expect(second!.dataset.held).toBe("");
    expect(second!.getAttribute("aria-busy")).toBe("true");
    expect("held" in first!.dataset).toBe(false);

    press(second!);

    expect(reached).toHaveLength(0);

    frame(2);

    expect(reached).toHaveLength(1);
    expect(reached[0]?.target).toBe(second);
    expect(reached[0]).toMatchObject({ pointerType: "mouse" });

    frame(2);

    expect("held" in second!.dataset).toBe(false);
    expect(second!.hasAttribute("aria-busy")).toBe(false);
  });

  it("moves a press to the same button in the part that streams in over a stand-in", async () => {
    const { commit, find, frame, page, press, reached } = openPage(
      "<nav><button>Search</button><button>Search</button><button>Menu</button></nav>",
    );

    const standIn = find("button:nth-child(2)");
    press(standIn);

    page.document.body.innerHTML =
      "<nav><button>Search</button><button>Search</button><button>Menu</button><p>Loaded</p></nav>";

    const real = find("button:nth-child(2)");
    await vi.waitFor(() => expect(real.dataset.held).toBe(""));

    commit();
    own(...page.document.querySelectorAll("button"));
    frame(4);

    expect(reached.map(({ target }) => target)).toStrictEqual([real]);
    expect("held" in real.dataset).toBe(false);
  });

  it("drops a press when nothing that streams in says the same", async () => {
    const { commit, find, frame, page, press, reached } = openPage("<button>Add a card</button>");

    press(find("button"));
    page.document.body.innerHTML = "<button>Close the company</button>";
    await Promise.resolve();

    commit();
    own(find("button"));
    frame(4);

    expect(reached).toHaveLength(0);
    expect("held" in find("button").dataset).toBe(false);
  });

  it("swallows a press on a control that's off, as React would, without showing it busy", () => {
    const { commit, find, frame, press, reached } = openPage(
      '<button aria-disabled="true">Continue</button>',
    );

    expect(press(find("button"))).toBe(false);
    expect("held" in find("button").dataset).toBe(false);

    commit();
    own(find("button"));
    frame(4);

    expect(reached).toHaveLength(0);
  });

  it("presses one held control per frame, so one the last press turned off is dropped", () => {
    const { commit, find, frame, press, reached } = openPage(
      '<button id="start">Start</button><button id="skip">Skip</button>',
    );

    press(find("#start"));
    press(find("#skip"));
    commit();
    own(find("#start"), find("#skip"));
    frame(2);

    expect(reached.map((event) => (event.target as Element).id)).toStrictEqual(["start"]);

    find("#skip").setAttribute("aria-disabled", "true");
    frame(4);

    expect(reached).toHaveLength(1);
  });

  it("holds a label's tap that reaches the hidden input Base UI keeps beside a checkbox", () => {
    const { find, press } = openPage(
      '<label><span role="checkbox" aria-checked="false"></span><input aria-hidden="true" type="checkbox">Saturday</label>',
    );

    const input = find<HTMLInputElement>("input");

    expect(press(input)).toBe(false);
    expect(input.checked).toBe(false);
    expect(find("[role=checkbox]").dataset.held).toBe("checked");
  });

  it("lets React's own script replay a client-action form once, with what it held at the press", () => {
    const { commit, find, frame, page, press, replayQueue } = openPage(
      `<form action="${REACT_ACTION}"><textarea name="message">A</textarea><button>Send</button></form>`,
    );

    const send = find("button");

    press(send);
    find<HTMLTextAreaElement>("textarea").value = "B";
    press(send);
    find<HTMLFormElement>("form").requestSubmit();

    expect(send.getAttribute("aria-busy")).toBe("true");

    const sent = replayQueue()?.at(2);

    expect(replayQueue()).toHaveLength(3);
    expect(sent instanceof page.FormData && sent.get("message")).toBe("A");

    commit();
    own(find("form"), send);
    frame();

    expect("held" in send.dataset).toBe(true);

    replayQueue()?.splice(0);
    frame(3);

    expect("held" in send.dataset).toBe(false);
  });

  it("holds an onSubmit form instead of letting the browser load its URL, then presses its button once", () => {
    const { commit, find, frame, press, submits, submitted } = openPage(
      '<form action="/start/goal"><input name="buddy" value="Zu"><button>Continue</button></form>',
    );

    const form = find<HTMLFormElement>("form");
    const continueButton = find("button");

    press(continueButton);
    press(continueButton);

    expect(submits).toHaveLength(1);
    expect(submits[0]?.defaultPrevented).toBe(true);
    expect(continueButton.getAttribute("aria-busy")).toBe("true");

    commit();
    own(continueButton);
    frame(3);

    expect(submitted).toHaveLength(0);

    own(form);
    frame(2);

    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.submitter).toBe(continueButton);
  });

  it("sends a form React owns only after a pick held inside it lands", () => {
    const { commit, find, frame, press, reached, submits, submitted } = openPage(
      '<form id="buddy"><div role="radiogroup"><span role="radio" aria-checked="true" id="zu">Zu</span><span role="radio" aria-checked="false" id="noodle">Noodle</span></div></form><button form="buddy">Continue</button>',
    );

    const continueButton = find("button");

    press(find("#noodle"));
    commit();
    own(find("form"), find("#zu"), find("#noodle"), continueButton);
    press(continueButton);

    expect(submits).toHaveLength(1);
    expect(submitted).toHaveLength(0);
    expect(continueButton.getAttribute("aria-busy")).toBe("true");

    frame(2);

    expect(reached.map((event) => (event.target as Element).id)).toStrictEqual(["", "noodle"]);
    expect(submitted).toHaveLength(0);

    frame();

    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.submitter).toBe(continueButton);

    press(continueButton);

    expect(submitted).toHaveLength(2);
  });

  it("sends a form pressed before a later pick in it once, after that pick lands", () => {
    const { commit, find, frame, press, reached, submitted } = openPage(
      '<form id="buddy"><div role="radiogroup"><span role="radio" aria-checked="true" id="zu">Zu</span><span role="radio" aria-checked="false" id="noodle">Noodle</span><span role="radio" aria-checked="false" id="otto">Otto</span></div></form><button form="buddy">Continue</button>',
    );

    const continueButton = find("button");

    press(find("#noodle"));
    press(continueButton);
    press(find("#otto"));
    commit();
    own(find("form"), find("#zu"), find("#noodle"), find("#otto"), continueButton);
    frame(6);

    expect(reached.map((event) => (event.target as Element).id)).toStrictEqual(["", "", "otto"]);
    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.submitter).toBe(continueButton);

    press(continueButton);

    expect(submitted).toHaveLength(2);
  });

  it("lets the browser send a form that opens a page, once, its button held until a restore shows the page again", () => {
    const { find, leave, page, press } = openPage(
      '<form action="/learn/lesson" data-opens-page method="get"><button name="answer" value="cloud">A cloud</button><button name="answer" value="planet">A planet</button></form>',
    );

    const opened: string[] = [];

    // Last to hear a submit, as the browser is: it loads the form's URL unless something prevented it.
    page.addEventListener("submit", (event) => {
      if (!event.defaultPrevented) {
        opened.push(((event as SubmitEvent).submitter as HTMLButtonElement).value);
      }

      event.preventDefault();
    });

    const cloud = find("[value=cloud]");
    const planet = find("[value=planet]");

    press(cloud);
    press(planet);
    page.dispatchEvent(new page.PageTransitionEvent("pageshow"));

    expect(opened).toStrictEqual(["cloud"]);
    expect(cloud.dataset.held).toBe("");
    expect(cloud.getAttribute("aria-busy")).toBe("true");
    expect("held" in planet.dataset).toBe(false);

    leave();
    page.dispatchEvent(new page.PageTransitionEvent("pageshow", { persisted: true }));

    expect(page.document.querySelectorAll("[data-held], [aria-busy]")).toHaveLength(0);

    press(planet);

    expect(opened).toStrictEqual(["cloud", "planet"]);
  });

  it("replays a submit with no tap as a key press, and one with no button through the form", () => {
    const { commit, find, frame, reached, submitted } = openPage(
      '<form id="named" action="/x"><input name="buddy"><button>Continue</button></form><form id="bare" action="/y"><input name="goal"></form>',
    );

    const named = find<HTMLFormElement>("#named");
    const bare = find<HTMLFormElement>("#bare");

    named.requestSubmit(find<HTMLButtonElement>("#named button"));
    bare.requestSubmit();
    commit();
    own(named, find("#named button"), bare);
    frame(4);

    expect(reached).toHaveLength(1);
    expect(reached[0]).toMatchObject({ detail: 0, pointerType: "" });
    expect(submitted.map((event) => (event.target as Element).id)).toStrictEqual(["named", "bare"]);
  });

  it("sends nothing it held once the learner leaves, so a back/forward restore sends nothing", () => {
    const { commit, find, frame, leave, page, press, reached, replayQueue } = openPage(
      `<button id="create">Create</button><form action="${REACT_ACTION}"><button id="send">Send</button></form>`,
    );

    press(find("#create"));
    press(find("#send"));
    leave();

    expect(replayQueue()).toHaveLength(0);
    expect(page.document.querySelectorAll("[data-held], [aria-busy]")).toHaveLength(0);

    commit();
    own(find("#create"), find("form"), find("#send"));
    frame(4);

    expect(reached.some((event) => (event.target as Element).id === "create")).toBe(false);
  });

  it("stops holding and presses what it held when React's props key is nowhere to be found", () => {
    const { find, frame, page, press, reached } = openPage("<button>Create</button>");

    press(find("button"));
    page.zoonkHeldPresses?.commit();
    frame();

    expect(reached).toHaveLength(1);

    expect(press(find("button"))).toBe(true);
    expect(reached).toHaveLength(2);
  });

  it("asks for the microphone in the tap and hands it to what takes it during the replayed press", () => {
    const { commit, find, frame, page, press } = openPage(
      '<button data-held-ask="microphone">Call Linda</button>',
    );

    const { contexts, getUserMedia, track } = fakeMicrophone(page);
    const taken: unknown[] = [];

    page.document.addEventListener("click", () => {
      const state = page.zoonkHeldPresses!;
      taken.push(state.microphone);
      state.microphone = null;
    });

    press(find("button"));
    press(find("button"));

    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ audio: true });

    commit();
    own(find("button"));
    frame(2);

    expect(taken).toHaveLength(1);
    expect(taken[0]).toHaveProperty("context", contexts[0]);
    expect(taken[0]).toHaveProperty("stream");
    expect(contexts[0]?.close).not.toHaveBeenCalled();
    expect(track.stop).not.toHaveBeenCalled();
  });

  it("lets the microphone go when nothing takes it during the replayed press", () => {
    const { commit, find, frame, page, press } = openPage(
      '<button data-held-ask="microphone">Call Linda</button>',
    );

    const { contexts } = fakeMicrophone(page);

    press(find("button"));
    commit();
    own(find("button"));
    frame(2);

    expect(contexts[0]?.close).toHaveBeenCalledOnce();
    expect(page.zoonkHeldPresses?.microphone).toBeNull();
  });

  it("lets the microphone go when its press is dropped, or the learner leaves before allowing it", async () => {
    const { commit, find, frame, leave, page, press } = openPage(
      '<button id="gone" data-held-ask="microphone">Call Linda</button><button id="left" data-held-ask="microphone">Start call</button>',
    );

    const { contexts, grant, track } = fakeMicrophone(page);

    press(find("#gone"));
    find("#gone").remove();
    commit();
    frame();

    expect(contexts[0]?.close).toHaveBeenCalledOnce();

    press(find("#left"));
    leave();

    expect(contexts[1]?.close).toHaveBeenCalledOnce();

    grant();
    await vi.waitFor(() => expect(track.stop).toHaveBeenCalledOnce());
  });

  it("stops a held press before any of the page's own listeners hear it", () => {
    const { find, page, press } = openPage("<button>Create</button>");
    const heard = vi.fn();

    page.addEventListener("click", heard, { capture: true });
    press(find("button"));

    expect(heard).not.toHaveBeenCalled();
  });

  it("lets the microphone and its press go when the page hasn't taken them 90 seconds after the tap", async () => {
    const { commit, find, frame, page, press, reached, wait } = openPage(
      '<button data-held-ask="microphone">Start call</button>',
    );

    const { contexts, getUserMedia, grant, track } = fakeMicrophone(page);
    const start = find("button");

    press(start);
    wait(89_000);

    expect(contexts[0]?.close).not.toHaveBeenCalled();
    expect(start.dataset.held).toBe("");

    wait(1000);

    expect(contexts[0]?.close).toHaveBeenCalledOnce();
    expect(page.zoonkHeldPresses?.microphone).toBeNull();
    expect(page.document.querySelectorAll("[data-held], [aria-busy]")).toHaveLength(0);

    grant();
    await vi.waitFor(() => expect(track.stop).toHaveBeenCalledOnce());

    press(start);

    expect(getUserMedia).toHaveBeenCalledTimes(2);
    expect(start.dataset.held).toBe("");

    commit();
    own(start);
    frame(2);

    expect(reached).toHaveLength(1);
  });

  it("keeps only the latest pick in a radio group, by its group or its name", () => {
    const { commit, find, frame, leave, page, press, reached } = openPage(
      '<div role="radiogroup"><span role="radio" aria-checked="false" id="a">A</span><span role="radio" aria-checked="false" id="b">B</span><span role="radio" aria-checked="true" id="c">C</span></div>' +
        '<span role="radio" aria-checked="false" id="daily"></span><input aria-hidden="true" name="often" type="radio">' +
        '<span role="radio" aria-checked="false" id="weekly"></span><input aria-hidden="true" name="often" type="radio">',
    );

    const radios = ["#a", "#b", "#c", "#daily", "#weekly"].map((id) => find(id));

    const checked = () =>
      radios.filter((radio) => radio.ariaChecked === "true").map((radio) => radio.id);

    press(find("#a"));

    expect(checked()).toStrictEqual(["a"]);
    expect(find("#c").dataset.held).toBe("unchecked");

    leave();

    expect(checked()).toStrictEqual(["c"]);
    expect(page.document.querySelector("[data-held]")).toBeNull();

    for (const id of ["#a", "#b", "#a", "#weekly", "#daily"]) {
      press(find(id));
    }

    expect(checked()).toStrictEqual(["a", "daily"]);
    expect(find("#b").dataset.held).toBeUndefined();

    commit();
    own(...radios);
    frame(3);

    expect(checked()).toStrictEqual(["a", "daily"]);

    Object.assign(find("#a"), { __reactProps$test: { "aria-checked": true } });
    Object.assign(find("#c"), { __reactProps$test: { "aria-checked": false } });
    frame(5);

    expect(checked()).toStrictEqual(["a"]);

    expect(reached.map((event) => (event.target as Element).id)).toStrictEqual(["a", "daily"]);
  });

  it("swallows a repeat on a form that opens a page only right after its press, then lets a retry go", () => {
    const { find, page, press, wait } = openPage(
      '<form action="/learn/lesson" data-opens-page method="get"><button name="answer" value="cloud">A cloud</button><button name="answer" value="planet">A planet</button></form>',
    );

    const opened: string[] = [];

    page.addEventListener("submit", (event) => {
      if (!event.defaultPrevented) {
        opened.push(((event as SubmitEvent).submitter as HTMLButtonElement).value);
      }

      event.preventDefault();
    });

    const cloud = find("[value=cloud]");
    const planet = find("[value=planet]");

    press(cloud);
    wait(1500);
    press(planet);

    expect(opened).toStrictEqual(["cloud"]);

    wait(1000);
    press(planet);
    press(planet);

    expect(opened).toStrictEqual(["cloud", "planet"]);
    expect("held" in cloud.dataset).toBe(false);
    expect(cloud.hasAttribute("aria-busy")).toBe(false);
    expect(planet.dataset.held).toBe("");
  });

  it("holds Enter pressed before React answers it as a press on the screen's ⏎ button", () => {
    const { commit, find, frame, page, reached } = openPage(
      '<button data-enter="bound">Start</button><button data-enter="bound" hidden>Start</button>',
    );

    const enter = (init: KeyboardEventInit = {}) =>
      page.document.body.dispatchEvent(
        new page.KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Enter",
          ...init,
        }),
      );

    const start = find("button");
    Object.assign(start, { getClientRects: () => [new page.DOMRect()] });

    expect(enter()).toBe(false);

    enter({ repeat: true });

    expect(start.dataset.held).toBe("");

    commit();
    own(start);
    frame(2);

    expect(reached).toHaveLength(1);
    expect(reached[0]?.target).toBe(start);
    expect(reached[0]).toMatchObject({ pointerType: "" });

    frame(2);
    page.zoonkHeldPresses?.bindEnter(start);

    expect(enter()).toBe(true);

    expect(reached).toHaveLength(1);
    expect("held" in start.dataset).toBe(false);
  });

  it("leaves Enter to the control or field in focus and to a modified press", () => {
    const { find, page } = openPage('<input name="goal"><button data-enter="bound">Start</button>');

    Object.assign(find("button"), { getClientRects: () => [new page.DOMRect()] });

    find("input").dispatchEvent(new page.KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));

    page.document.body.dispatchEvent(
      new page.KeyboardEvent("keydown", { bubbles: true, key: "Enter", shiftKey: true }),
    );

    expect("held" in find("button").dataset).toBe(false);
  });
});
