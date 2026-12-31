import { NowCard, NowTitle } from "@/components/given/now-card";
import { PlanWaitsRow } from "@/components/people/plan-waits-row";
import { OWN_AI_PATH } from "@/components/settings/settings-places";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getLawsTitle } from "@/lib/required-words";
import { getSendPath, getThingPath } from "@/lib/send-paths";
import { type getDayOne, isForChat } from "@/lib/today-reads";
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
import { getExtracted, getFormatter } from "next-intl/server";
import { NeedLink } from "./need-link";

type Day = NonNullable<Awaited<ReturnType<typeof getDayOne>>>;

async function Faces({ names, total }: Day["others"]) {
  const format = await getFormatter();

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
          {`+${format.number(total - names.length)}`}
        </span>
      )}
    </span>
  );
}

type Now = { action: string; need?: string; path: string; title: string };

async function readNow({
  company,
  day: { course, law, need, others, situation },
}: {
  company: string;
  day: Day;
}): Promise<Now> {
  const [t, isChat] = await Promise.all([getExtracted(), isForChat(company)]);
  const getGivePath = isChat ? getSendPath : getThingPath;

  if (course) {
    return {
      action: course.isReady ? t("Give it to them") : t("Look it over"),
      path: course.isReady
        ? getGivePath({ kind: "training", trainingId: course.id })
        : `/courses/${course.id}/draft`,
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
      path: getGivePath({ kind: "situation", situationId: id }),
      title: t({
        description: "On a company's first day. {course} is the course they made.",
        message: "{course} is ready",
        values: { course: title },
      }),
    };
  }

  if (law) {
    return {
      action: others.total === 0 ? t("See the course") : t("Give it to them"),
      path: law.trainingId ? `/required/${law.trainingId}` : `/required/law/${law.cardId}`,
      title: t({
        description: "On a company's first day. {course} is the course they made.",
        message: "{course} is ready",
        values: { course: law.title },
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

async function readRows({ course, hasLaws, laws, need, others, situation }: Day) {
  const [t, lawsTitle] = await Promise.all([getExtracted(), getLawsTitle()]);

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
    !hasLaws && {
      end:
        laws > 0
          ? t("{count, plural, one {# course} other {# courses}}", { count: laws })
          : undefined,
      icon: ShieldCheckIcon,
      label: lawsTitle,
      path: "/required/laws",
    },
    !situation && {
      icon: MessagesSquareIcon,
      label: t("Hard conversations to practice"),
      path: "/practice",
    },
    { icon: SparklesIcon, label: t("Connect your own AI"), path: OWN_AI_PATH },
  ];

  return rows.filter((row) => row !== false);
}

export async function DayOne({
  company,
  day,
  offer,
}: {
  company: MyCompany;
  day: Day;
  offer: Offer;
}) {
  const [t, now, rows] = await Promise.all([
    getExtracted(),
    readNow({ company: company.address, day }),
    readRows(day),
  ]);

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
