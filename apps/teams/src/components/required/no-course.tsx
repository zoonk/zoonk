import { type seeLaw } from "@zoonk/core/teams/required/see-law";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type WayTaught = z.output<typeof seeLaw.output>["taught"];

export function useNoCourseLabel(): (taught: Exclude<WayTaught, "here">) => string {
  const t = useExtracted();

  return (taught) => {
    if (taught === "soon") {
      return t({
        description: "Beside a course on a law that we're still writing.",
        message: "Soon",
      });
    }

    if (taught === "noCourse") {
      return t({
        description: "Beside a training a law asks for that Zoonk has no course on.",
        message: "No course yet",
      });
    }

    return taught === "inPerson"
      ? t({
          description: "Beside a training that a person has to teach, never a screen.",
          message: "Taught in person",
        })
      : t({
          description:
            "Beside a training a law asks for with more hours than our course has, so the company gives it another way.",
          message: "Given another way",
        });
  };
}

export function NoCourseNote({ taught }: { taught: WayTaught }) {
  const t = useExtracted();

  if (taught === "noCourse") {
    return (
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description: "On the page of a training a law asks for that Zoonk has no course on.",
          message:
            "We don’t have this course yet. When your people take it somewhere else, record who and when, and we’ll keep the dates.",
        })}
      </p>
    );
  }

  if (taught === "soon") {
    return (
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description: "On the page of a course on a law that we haven't finished writing.",
          message:
            "We’re still writing this course. If your people take it another way, record who and when, and we’ll keep the dates.",
        })}
      </p>
    );
  }

  return taught === "elsewhere" ? (
    <p className="text-muted-foreground max-w-prose text-sm">
      {t({
        description: "On the page of a training whose law sets more hours than our course has.",
        message:
          "We don’t have a course that long. Give it another way, record who took it and when, and we’ll keep the dates.",
      })}
    </p>
  ) : null;
}
