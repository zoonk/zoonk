import { NowCard, NowTitle } from "@/components/given/now-card";
import { PlanWaitsRow } from "@/components/people/plan-waits-row";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { type getDayOne } from "@/lib/reads";
import { getSendPath } from "@/lib/send-paths";
import { NEW_COURSE_PATH } from "@/lib/training-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import {
  BookOpenIcon,
  type LucideIcon,
  MessagesSquareIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { NeedLink } from "./need-link";

type Day = NonNullable<Awaited<ReturnType<typeof getDayOne>>>;

function Faces({ names, total }: Day["others"]) {
  return (
    <span aria-hidden="true" className="flex items-center">
      {names.map((name, index) => (
        <PersonAvatar
          className="ring-background ring-2 not-first:-ml-1"
          // oxlint-disable-next-line react/no-array-index-key -- Two people can have one name, and the list never moves.
          key={index}
          person={{ name }}
          size="default"
        />
      ))}
      {total > names.length && (
        <span className="text-muted-foreground ml-3 text-sm tabular-nums">
          {`+${total - names.length}`}
        </span>
      )}
    </span>
  );
}

type Now = { action: string; need?: string; path: string; title: string };

/** Somebody alone sends a course that's ready to their group chat, and one that isn't is theirs to read first. */
function getCoursePath({
  course: { id, isReady },
  isAlone,
}: {
  course: NonNullable<Day["course"]>;
  isAlone: boolean;
}): string {
  if (!isReady) {
    return `/courses/${id}/draft`;
  }

  return isAlone ? getSendPath({ kind: "training", trainingId: id }) : `/courses/${id}`;
}

/** The one thing that comes next: the course they started, what they came for, or their people. */
async function readNow({ course, need, others, situation }: Day): Promise<Now> {
  const t = await getExtracted();

  if (course) {
    return {
      action: course.isReady ? t("Give it to them") : t("Look it over"),
      path: getCoursePath({ course, isAlone: others.total === 0 }),
      title: course.isReady
        ? t({
            description: "On a company's first day. {course} is the course they made.",
            message: "{course} is ready",
            values: { course: course.title },
          })
        : course.title,
    };
  }

  if (situation) {
    const { id, title } = situation;

    return {
      action: t("Give it to them"),
      path:
        others.total === 0
          ? getSendPath({ kind: "situation", situationId: id })
          : `/practice/situation/${id}`,
      title: t({
        description: "On a company's first day. {course} is the course they made.",
        message: "{course} is ready",
        values: { course: title },
      }),
    };
  }

  if (need) {
    return {
      action: t("Get it ready"),
      need,
      path: NEW_COURSE_PATH,
      title: t({
        description:
          "On a company's first day. {need} is what they typed, ending the sentence “Our team needs …”, such as “calm angry customers”.",
        message: "Your team needs {need}",
        values: { need },
      }),
    };
  }

  return others.total === 0
    ? { action: t("Add people"), path: "/people/add", title: t("Bring your people") }
    : { action: t("Choose a course"), path: "/courses", title: t("What does your team need?") };
}

type Row = { end?: string; icon: LucideIcon; label: string; path: string };

/** Everything else it can teach. Each one leaves once it's done or on the card. */
async function readRows({ course, hasLaws, laws, need, others, situation }: Day) {
  const t = await getExtracted();

  const rows: (Row | false)[] = [
    others.total === 0 &&
      Boolean(course ?? need) && {
        icon: UsersIcon,
        label: t("Bring your people"),
        path: "/people/add",
      },
    !course && {
      icon: BookOpenIcon,
      label: t("Any subject, from Excel to English"),
      path: "/courses",
    },
    !hasLaws &&
      laws > 0 && {
        end: t("{count, plural, one {# course} other {# courses}}", { count: laws }),
        icon: ShieldCheckIcon,
        label: t("Mandatory training, ready to give"),
        path: "/required",
      },
    !situation && {
      icon: MessagesSquareIcon,
      label: t("Hard conversations to practice"),
      path: "/practice",
    },
    { icon: SparklesIcon, label: t("Connect your own AI"), path: "/settings/ai" },
  ];

  return rows.filter((row) => row !== false);
}

/** Today, until somebody gets their first thing. */
export async function DayOne({
  company,
  day,
  offer,
}: {
  company: MyCompany;
  day: Day;
  offer: Offer;
}) {
  const [t, now, rows] = await Promise.all([getExtracted(), readNow(day), readRows(day)]);

  return (
    <>
      <div className="flex flex-col gap-4">
        <NowCard
          action={
            now.need ? (
              <NeedLink href={getCompanyPath(company.address, now.path)} need={now.need}>
                {now.action}
              </NeedLink>
            ) : (
              <LearnLink
                className={buttonVariants({ size: "lg" })}
                href={getCompanyPath(company.address, now.path)}
              >
                {now.action}
              </LearnLink>
            )
          }
        >
          {day.others.total > 0 && <Faces {...day.others} />}
          <NowTitle>{now.title}</NowTitle>
        </NowCard>
        <PlanWaitsRow company={company.address} offer={offer} />
      </div>
      <PageSection>
        <PageSectionTitle>{t("When you’re ready")}</PageSectionTitle>
        <ListGroup>
          {rows.map(({ end, icon: Icon, label, path }) => (
            <ListRowLink href={getCompanyPath(company.address, path)} key={path}>
              <ListRowIcon>
                <Icon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{label}</ListRowTitle>
              </ListRowContent>
              {end && <ListRowTrailing>{end}</ListRowTrailing>}
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    </>
  );
}
