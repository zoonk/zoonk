import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getSetupPath } from "@/lib/setup-paths";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

/** Why no student can log in yet and, only for whoever can change that, the way to it. */
export function KeysMissing({
  canChange,
  missing,
  schoolId,
}: {
  canChange: boolean;
  missing: "age" | "ask" | "helpers" | "records" | "school" | "year";
  schoolId: string;
}) {
  const t = useExtracted();

  const steps = {
    helpers: {
      action: t("Pick them"),
      href: "/settings/talk",
      kind: "helpers",
      line: t({
        description:
          "Why students can't log in yet: the school has to say which adults they can ask for.",
        message: "Students log in once you pick two adults",
      }),
      title: t({
        description: "To a school's leader: students need two adults they can ask to talk to.",
        message: "Who can students ask for?",
      }),
      wait: t("Your school’s leaders still have to pick two people students can ask for."),
    },
    records: {
      action: t({
        description: "[start-button] Opens the first step of setting a school up.",
        message: "Start",
      }),
      href: getSetupPath(schoolId, "agreement"),
      kind: "school",
      line: t({
        description: "Why students can't log in yet: nobody confirmed the school.",
        message: "Students log in after that",
      }),
      title: t({
        description: "To a school's leader: somebody has to confirm the school.",
        message: "Confirm your school",
      }),
      wait: t("Your school’s leaders still have to confirm the school."),
    },
  } as const;

  if (missing === "year") {
    return (
      <CoverShelf>
        <SchoolCover
          ground="calm"
          picture={getKindPicture("records")}
          title={t("That school year is closed.")}
        />
      </CoverShelf>
    );
  }

  if (missing === "age") {
    return (
      <CoverShelf>
        <SchoolCover
          ground="calm"
          line={t("Your school has to sign up for students this young.")}
          picture={getKindPicture("school")}
          title={t("This class can’t log in")}
        />
      </CoverShelf>
    );
  }

  if (missing === "school") {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href={NEW_SCHOOL_PATH} size="lg">
              {t("Add my school")}
            </EnterLink>
          }
          ground="calm"
          line={t("Where you teach, students log in once the school says yes.")}
          picture={getKindPicture("school")}
          title={t("Your school signs up first")}
        />
      </CoverShelf>
    );
  }

  if (missing === "ask") {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href={getSetupPath(schoolId, "students")} size="lg">
              {t("Let them log in")}
            </EnterLink>
          }
          ground="needed"
          picture={getKindPicture("loginCode")}
          title={t("Your students can’t log in yet")}
        />
      </CoverShelf>
    );
  }

  const { action, href, kind, line, title, wait } = steps[missing];

  return (
    <CoverShelf>
      {canChange ? (
        <SchoolCover
          actions={
            <EnterLink href={href} size="lg">
              {action}
            </EnterLink>
          }
          ground="needed"
          line={line}
          picture={getKindPicture(kind)}
          title={title}
        />
      ) : (
        <SchoolCover
          ground="calm"
          line={wait}
          picture={getKindPicture(kind)}
          title={t("Your students can’t log in yet")}
        />
      )}
    </CoverShelf>
  );
}
