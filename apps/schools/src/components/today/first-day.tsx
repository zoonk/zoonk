import { hasCurriculumToPick } from "@/components/grading/read-grading";
import { canUseLibrary } from "@/lib/can-open";
import { getClassKeysPath, getTimetablePath } from "@/lib/class-paths";
import { getCurrentSchool } from "@/lib/current-school";
import { getClassPath } from "@/lib/school-paths";
import { getSetupPath } from "@/lib/setup-paths";
import { type FirstDay as FirstDayFacts } from "@zoonk/core/schools/schools/first-day";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ClockIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Door, Doors } from "../look/doors";
import { type PictureKind, getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";

type Job = { action: string; href: string; kind: PictureKind; label: string };

function NextJob({ action, href, kind, label }: Job) {
  return (
    <CoverShelf>
      <SchoolCover
        picture={getKindPicture(kind)}
        title={label}
        actions={
          <EnterLink size="lg" href={href}>
            {action}
          </EnterLink>
        }
      />
    </CoverShelf>
  );
}

export function hasFirstDay(facts: FirstDayFacts): boolean {
  return (
    facts.needsPlan !== null ||
    !facts.hasYear ||
    facts.isYearOver ||
    facts.needsCurriculum ||
    facts.students === 0 ||
    facts.needsRest ||
    facts.needsAgreement ||
    facts.needsHelpers ||
    facts.needsHours ||
    facts.needsTeam ||
    facts.studentLogins !== null ||
    facts.isChecking
  );
}

/**
 * What lets a school with its students in it work every day, in the order that lets people in: its team, when each
 * class is, and somebody to answer a student, which no student logs in before.
 */
async function listTeamJobs({
  facts: { isSolo, needsCurriculum, needsHelpers, needsHours, needsTeam, onlyClassId, students },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}): Promise<Job[]> {
  const t = await getExtracted();

  if (students === 0) {
    return [];
  }

  const start = t({
    description: "[start-button] Opens the first step of setting a school up.",
    message: "Start",
  });

  const canPick = needsCurriculum && (await hasCurriculumToPick(schoolId));
  // Somebody else's class also needs to know who teaches it, which its own page asks.
  const getHoursPath = isSolo ? getTimetablePath : getClassPath;

  return [
    needsTeam && {
      action: t({
        description: "Opens the page that lets staff and families in.",
        message: "Invite",
      }),
      href: "/people/add?who=staff",
      kind: "helpers" as const,
      label: t("Invite your teachers"),
    },
    needsHours && {
      action: start,
      href: onlyClassId ? getHoursPath(onlyClassId) : "/classes",
      kind: "hours" as const,
      label: isSolo ? t("Set class times") : t("Set teachers and class times"),
    },
    needsHelpers && {
      action: t("Pick them"),
      href: "/settings/talk",
      kind: "askAdult" as const,
      label: t("Choose two people students can ask for help"),
    },
    needsCurriculum && {
      action: start,
      href: canPick ? "/settings/grading/curriculum" : "/settings/grading/bring",
      kind: "lesson" as const,
      label: canPick ? t("Choose a curriculum") : t("Bring your own curriculum"),
    },
  ].filter((job) => job !== false);
}

/** What a teacher alone does so their students log in: ask for it, and then print their cards. */
async function getLoginJob({
  facts: { loginClassId, studentLogins, students },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}): Promise<Job | false> {
  const t = await getExtracted();

  if (students === 0) {
    return false;
  }

  return studentLogins === "cards"
    ? {
        action: t({
          description: "Opens the cards a class's students log in with, to print them.",
          message: "See the cards",
        }),
        href: loginClassId ? getClassKeysPath(loginClassId) : "/classes",
        kind: "loginCard",
        label: t("Print their login cards"),
      }
    : {
        action: t({
          description: "[start-button] Opens the first step of setting a school up.",
          message: "Start",
        }),
        href: getSetupPath(schoolId, "students"),
        kind: "loginCode",
        label: t("Let your students log in"),
      };
}

/** While a colleague or our team still has to say yes. */
async function LoginsWaiting({
  facts: { studentLogins },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}) {
  const t = await getExtracted();

  return (
    (studentLogins === "colleague" || studentLogins === "checking") && (
      <LearnLink
        className="text-muted-foreground flex items-center gap-3 text-sm"
        href={getSetupPath(schoolId, "students")}
      >
        <ClockIcon aria-hidden="true" className="size-4 shrink-0" />
        {studentLogins === "colleague"
          ? t("Your students can log in once your colleague answers and we check.")
          : t("We’re checking. Your students can log in once it’s done.")}
      </LearnLink>
    )
  );
}

/** A year of its own before the first class, and the next one once it's over. */
async function listYearJobs({
  facts: { hasYear, isSolo, isYearOver },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}): Promise<Job[]> {
  const t = await getExtracted();

  const action = t({
    description: "[start-button] Opens the first step of setting a school up.",
    message: "Start",
  });

  return [
    // A teacher alone gets their place's usual year with their first class.
    !hasYear &&
      !isSolo && {
        action,
        href: getSetupPath(schoolId),
        kind: "school" as const,
        label: t("Check the school year"),
      },
    isYearOver && {
      action,
      href: "/settings/year",
      kind: "plan" as const,
      label: t("Get the next school year ready"),
    },
  ].filter((job) => job !== false);
}

/** One thing to do now and the rest for later, until nothing's left and the page is the ordinary Today. */
export async function FirstDay({
  facts,
  isBusy,
  schoolId,
}: {
  facts: FirstDayFacts;
  /** Their day, or somebody who waits, already has the page's one button. */
  isBusy: boolean;
  schoolId: string;
}) {
  const t = await getExtracted();

  if (facts.needsPlan) {
    return (
      <NextJob
        action={t({
          description: "Opens the page where a school picks its plan.",
          message: "Pick a plan",
        })}
        href="/settings/contract"
        kind="bill"
        label={
          {
            plan: t("Your plan ended. Everything is still here."),
            trial: t("Your trial ended. Everything is still here."),
            tried: t("You already tried Zoonk. Pick a plan to start."),
          }[facts.needsPlan]
        }
      />
    );
  }

  const logins = await getLoginJob({ facts, schoolId });

  const jobs: Job[] = [
    facts.studentLogins === "cards" && logins,
    ...(await listYearJobs({ facts, schoolId })),
    facts.students === 0 &&
      !facts.isYearOver && {
        action: t({
          description: "Opens the page where a school's list of people is brought in.",
          message: "Bring a list",
        }),
        href: getSetupPath(schoolId, "people"),
        kind: "wall" as const,
        label: t("Bring your students"),
      },
    facts.needsRest && {
      action: t({
        description: "Opens the page where a school's list of people is brought in.",
        message: "Bring a list",
      }),
      href: getSetupPath(schoolId, "people"),
      kind: "wall" as const,
      label: t("Bring your full list"),
    },
    // Nothing a teacher alone gives gets to their students before that.
    facts.studentLogins === "ask" && logins,
    ...(await listTeamJobs({ facts, schoolId })),
    facts.needsAgreement && {
      action: t({
        description: "[start-button] Opens the first step of setting a school up.",
        message: "Start",
      }),
      href: getSetupPath(schoolId, "agreement"),
      kind: "records" as const,
      label: t("Confirm your school"),
    },
  ].filter((job) => job !== false);

  // Without a year or a student there's no day yet, and nothing comes before those.
  const canWait = facts.hasYear && facts.students > 0 && (isBusy || facts.isYearOver);

  const first = canWait ? undefined : jobs[0];
  const later = canWait ? jobs : jobs.slice(1);

  const library = await canExplore(facts, isBusy);

  return (
    <div className="flex flex-col gap-6">
      {first && <NextJob {...first} />}
      {(later.length > 0 || library) && (
        <Doors>
          {later.map((job) => (
            <Door key={job.href} title={job.label} kind={job.kind} open={{ href: job.href }} />
          ))}
          {library && (
            <Door kind="library" title={t("Explore lessons")} open={{ href: "/library" }} />
          )}
        </Doors>
      )}
      <LoginsWaiting facts={facts} schoolId={schoolId} />
      {facts.isChecking && (
        <p className="text-muted-foreground flex items-center gap-3 text-sm">
          <ClockIcon aria-hidden="true" className="size-4 shrink-0" />
          {t(
            "We’re checking with your school. Until then it keeps first names only, and students can’t log in.",
          )}
        </p>
      )}
    </div>
  );
}

async function canExplore(facts: FirstDayFacts, isBusy: boolean) {
  if (facts.students === 0 || isBusy || facts.isYearOver) {
    return false;
  }

  const current = await getCurrentSchool();
  return current && canUseLibrary(current.areas, current.school);
}
