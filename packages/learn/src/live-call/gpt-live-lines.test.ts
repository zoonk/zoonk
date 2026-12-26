import { describe, expect, it } from "vitest";
import { type LiveCallLines, createGptLiveLines } from "./gpt-live-lines";

const TICK_MS = 100;

type Step = { at: number; run: (wire: LiveCallLines) => ReturnType<LiveCallLines["tick"]> };

function hears(side: "input" | "output", { at, delta, startMs = at }: Heard): Step {
  const type = `session.${side}_transcript.delta`;
  const message = JSON.stringify({ delta, end_ms: startMs + 200, start_ms: startMs, type });
  return { at, run: (wire) => wire.read(message, at) };
}

type Heard = { at: number; delta: string; startMs?: number };

const person = (at: number, delta: string, startMs?: number) =>
  hears("input", { at, delta, startMs });

const character = (at: number, delta: string, startMs?: number) =>
  hears("output", { at, delta, startMs });

const sends = (at: number, send: (wire: LiveCallLines) => string | null): Step => ({
  at,
  run: (wire) => {
    const message = send(wire);
    return { events: [], replies: message === null ? ["too late"] : [message] };
  },
});

const goesOn = (at: number, text: string, isLast = false) =>
  sends(at, (wire) => wire.goOn(text, { isLast }));

const tells = (at: number, text: string): Step => ({
  at,
  run: (wire) => {
    const message = wire.tell(text);
    return { events: [], replies: message === null ? [] : [message] };
  },
});

function toText(reply: string) {
  if (reply === "too late") {
    return reply;
  }

  const { content, type } = JSON.parse(reply) as { content: string; type: string };
  return `${type.split(".")[1]}: ${content}`;
}

/** Plays a call on the clock, ticking as the session does, without the words themselves. */
function play(steps: Step[], until: number): string[] {
  const wire = createGptLiveLines();
  const log: string[] = [];

  const keep = (at: number, { events, replies }: ReturnType<LiveCallLines["tick"]>) => {
    log.push(...replies.map((reply) => `${at} sent ${toText(reply)}`));

    for (const event of events) {
      if (event.type === "lineOver") {
        const answered = event.answered ? `, behind "${event.answered}"` : "";
        log.push(`${at} line${event.goesOn ? " goes on" : ""}: ${event.text}${answered}`);
      } else if (event.type !== "words") {
        log.push(`${at} ${event.type}`);
      }
    }
  };

  for (let at = 0; at <= until; at += TICK_MS) {
    for (const step of steps.filter((candidate) => candidate.at === at)) {
      keep(at, step.run(wire));
    }

    keep(at, wire.tick(at));
  }

  return log;
}

const readLines = (log: string[]) => log.filter((entry) => entry.includes("line"));

describe("a GPT-Live call whose lines our server hears", () => {
  it("gives the person's line whole once it's being answered, and with the next what was said to it", () => {
    const steps = [
      person(1000, " What day do"),
      person(1500, " you need it by"),
      character(1600, " Well,"),
      character(2500, " it's..."),
      person(5000, " Take your time"),
      character(6000, " Okay..."),
    ];

    expect(play(steps, 6000)).toStrictEqual([
      "1600 turnStarted",
      "1800 line: What day do you need it by",
      "4500 turnEnded",
      "6000 turnStarted",
      '6000 line: Take your time, behind "Well, it\'s..."',
    ]);
  });

  it("has a line heard though the character said nothing to it", () => {
    expect(play([person(1000, " Let me pull up your delivery")], 4000)).toStrictEqual([
      "3500 line: Let me pull up your delivery",
    ]);
  });

  it("keeps the turn until our words were said, and only then says how the next line is taken", () => {
    const steps = [
      person(1000, " When do you need it"),
      character(1700, " Well, it's..."),
      goesOn(3000, "By Saturday."),
      tells(3000, "You're annoyed."),
      character(4600, " By Saturday.", 4400),
    ];

    expect(play(steps, 7000)).toStrictEqual([
      "1700 turnStarted",
      "1700 line: When do you need it",
      "3000 sent instructions: By Saturday.",
      "4600 turnStarted",
      "6600 sent thinking: You're annoyed.",
      "6600 turnEnded",
    ]);
  });

  it("ends the turn by itself when our words never come", () => {
    const steps = [person(1000, " Friday?"), character(1700, " Friday..."), goesOn(3000, "Fine.")];

    expect(play(steps, 9500).slice(-2)).toStrictEqual([
      "3000 sent instructions: Fine.",
      "8900 turnEnded",
    ]);
  });

  it("drops our words once the person has gone on, unless they're the last", () => {
    const said = [
      person(1000, " Friday?"),
      character(1700, " Friday..."),
      person(3000, " Or Monday"),
    ];

    expect(play([...said, goesOn(3100, "Fine.")], 3100).at(-1)).toBe("3100 sent too late");

    expect(play([...said, goesOn(3100, "Bye.", true)], 3100).at(-1)).toBe(
      "3100 sent instructions: Bye.",
    );
  });

  it("joins a sentence the character barely started to answer, and words that come late", () => {
    const paused = [
      person(1000, " On Friday he can"),
      character(2600, " Friday"),
      person(3300, " bring it at seven", 3000),
      character(4500, " At seven..."),
    ];

    const late = [
      person(1000, " It's free"),
      character(1700, " Free..."),
      person(2000, " for you", 1200),
    ];

    expect(readLines(play(paused, 6000))).toStrictEqual([
      "2600 line: On Friday he can",
      "4500 line goes on: On Friday he can bring it at seven",
    ]);

    expect(readLines(play(late, 6000))).toStrictEqual([
      "1700 line: It's free",
      "2300 line goes on: It's free for you",
    ]);
  });

  it("hears a typed line as they typed it, not as the character is told of it", () => {
    const types: Step = {
      at: 3000,
      run: (wire) => wire.replyTo("Friday?", 'They typed: "Friday?"'),
    };

    const steps = [person(1000, " It's free"), character(1700, " Free..."), types];

    expect(play(steps, 3000).slice(-2)).toStrictEqual([
      '3000 sent commentary: They typed: "Friday?"',
      '3000 line: Friday?, behind "Free..."',
    ]);
  });

  it("counts somebody who answers what the character said as a line of its own", () => {
    const steps = [
      person(1000, " Friday?"),
      character(1700, " Friday, to my door?"),
      person(3600, " Yes, before eight"),
      character(4400, " Before eight..."),
    ];

    expect(readLines(play(steps, 5500))).toStrictEqual([
      "1700 line: Friday?",
      '4400 line: Yes, before eight, behind "Friday, to my door?"',
    ]);
  });

  it("leaves what our rules decide open when the character hands it over", () => {
    const asks = JSON.stringify({ delegation: { id: "d1" }, type: "session.delegation.created" });
    const [answer = "{}"] = createGptLiveLines().read(asks, 0).replies;

    expect(JSON.parse(answer)).toMatchObject({
      content: "Nothing is decided yet. Go on thinking out loud, then wait.",
      delegation_id: "d1",
      type: "session.thinking.append",
    });
  });
});
