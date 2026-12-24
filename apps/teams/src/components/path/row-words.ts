import { BEFORE_DAY_ONE } from "@zoonk/core/teams/path/path-parts";
import { type seePath } from "@zoonk/core/teams/path/see-paths";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type SeenPath = z.output<typeof seePath.output>;
export type PathRow = SeenPath["rows"][number];
export type PathThing = PathRow["thing"];
export type PathWho = Extract<PathThing, { kind: "meet" }>["who"];

/** Whether a row gives something yet: a course or a practice somebody picked, or words. */
export function isPicked({ picked, thing }: Pick<PathRow, "picked" | "thing">): boolean {
  return "words" in thing || picked !== null;
}

/** What a row is called. */
export function useRowTitle(): (row: Pick<PathRow, "picked" | "thing">) => string {
  const t = useExtracted();

  return ({ picked, thing }) => {
    if ("words" in thing) {
      return thing.words;
    }

    if (picked) {
      return picked;
    }

    return thing.kind === "learn"
      ? t({
          description: "A row of a new person's first month that has no course yet.",
          message: "Pick a course",
        })
      : t({
          description: "A row of a new person's first month that has no practice yet.",
          message: "Pick a practice",
        });
  };
}

/** Who a row names: somebody by name, or whoever that is for each new person. */
export function useWhoName(): (row: { who: PathWho; whoName: string | null }) => string {
  const t = useExtracted();

  return ({ who, whoName }) => {
    if (who.kind === "buddy") {
      return t({
        description: "Whoever helps a new person at work settle in, for each new person.",
        message: "Their buddy",
      });
    }

    // Somebody named who left the company: whoever leads the new person has it.
    return who.kind === "person" && whoName
      ? whoName
      : t({
          description: "Whoever leads a new person's team, for each new person.",
          message: "Their lead",
        });
  };
}

/** At the end of a row: how long a course is, who they meet or who checks. */
export function useRowEnd(): (
  row: Pick<PathRow, "lessons" | "thing" | "whoName">,
) => string | null {
  const t = useExtracted();
  const nameOf = useWhoName();

  return function toEnd({ lessons, thing, whoName }) {
    if (thing.kind === "learn") {
      return lessons
        ? t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })
        : null;
    }

    if (thing.kind === "practice" || !thing.who) {
      return null;
    }

    const name = nameOf({ who: thing.who, whoName });

    if (thing.kind === "say") {
      return t({
        description:
          "Under a question about a new person, such as “Ready for calls?”: who answers it.",
        message: "{name} says",
        values: { name },
      });
    }

    if (thing.kind === "meet") {
      return thing.day === BEFORE_DAY_ONE
        ? t({
            description:
              "Beside “Say hello”, before somebody new starts at work: who writes to them.",
            message: "{name} writes",
            values: { name },
          })
        : name;
    }

    return t({
      description: "Under something to do at work: who looks at it and says it's done.",
      message: "{name} checks",
      values: { name },
    });
  };
}

/** Why a change to a first month can't be, by the reason core gives. */
export function usePathRefusals(): Readonly<Record<string, string>> {
  const t = useExtracted();

  return {
    changedSince: t({
      description: "Two people changed the same page at once.",
      message: "Somebody changed it just now. Try again.",
    }),
    dayPassed: t({
      description: "Somebody picked a day in the past.",
      message: "That day has passed. Pick another one.",
    }),
    everyoneIsTheirs: t({
      description: "Whoever leads a team can't give something to the whole company.",
      message: "Only whoever runs the company gives to everyone.",
    }),
    givenAlready: t({
      description: "Somebody gives a first month to a team or a person who has it.",
      message: "They get it already.",
    }),
    lastRow: t({
      description: "Somebody takes out the only thing of a first month that people are in.",
      message: "People are in it, so it keeps at least one thing.",
    }),
    nameTaken: t("You have one with that name."),
    noPlan: t({
      description: "A company with no plan can't give anything to its people.",
      message: "Your company needs a plan before it gives anything to a team.",
    }),
    notReady: t({
      description: "A course nobody said yes to can't be given.",
      message: "One of its courses isn’t ready yet.",
    }),
    nothingPicked: t({
      description:
        "Somebody gives a first month whose courses nobody picked, with nothing else in it.",
      message: "Pick a course or add something first.",
    }),
    tooMany: t({
      description: "Somebody adds too many things to a first month.",
      message: "That’s a lot for one month. Take something out first.",
    }),
  };
}
