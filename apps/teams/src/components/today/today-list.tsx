import { ByDay, Day } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { useGivenTitle } from "@/components/given/given-title";
import { NowCard, NowTitle } from "@/components/given/now-card";
import { getGivenPath, getNextPath, getPracticePath, getReturnsPath } from "@/lib/learn-paths";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LanguageButton, TickButton } from "./work-button";

type OnToday = { company: string; item: TodayItem; today: Date };

/** Where something opens. A course goes straight on where they left it. Null: it's done here, with its button. */
function getHref(company: string, item: TodayItem): string | null {
  const { id, isStarted, kind, nextLessonId, situationId, waitsFor } = item;

  if (kind === "situation" && situationId) {
    return getPracticePath({ company, situationId, workId: id });
  }

  if (kind !== "training") {
    return null;
  }

  const next = getNextPath({
    company,
    givenId: id,
    isStarted,
    lessonId: nextLessonId,
    practice: waitsFor === "practice" ? situationId : null,
  });

  return next ?? getGivenPath(company, id);
}

/** What's left of it, in one line of data. */
function ItemLeft({ item: { lessons, minutes } }: Pick<OnToday, "item">) {
  const t = useExtracted();
  const left = lessons ? lessons.total - lessons.done : 0;

  if (left > 0 && minutes) {
    return (
      <span className="font-mono text-xs">
        {t({
          description: "What's left of a course.",
          message: "{count, plural, one {# lesson} other {# lessons}}, {minutes} min",
          values: { count: left, minutes: String(minutes) },
        })}
      </span>
    );
  }

  return null;
}

function ItemAction({ company, item }: Pick<OnToday, "company" | "item">) {
  const t = useExtracted();
  const href = getHref(company, item);

  if (href) {
    return (
      <LearnLink className={buttonVariants({ size: "lg" })} href={href}>
        {item.isStarted ? t("Continue") : t("Start")}
      </LearnLink>
    );
  }

  if (item.kind === "language") {
    return <LanguageButton company={company} size="lg" workId={item.id} />;
  }

  return item.waitsForPerson ? null : (
    <TickButton company={company} kind={item.kind} size="lg" workId={item.id} />
  );
}

/** Who says it's done, when it isn't them. */
function WhoChecks({ name }: { name: string }) {
  const t = useExtracted();

  return t({
    description: "Under something to do at work. {name} is who confirms it was done.",
    message: "{name} says when it’s done",
    values: { name },
  });
}

/** The one thing to do now, who gave it and by when. */
export function TodayNow({ company, item, today }: OnToday) {
  const titleOf = useGivenTitle();

  return (
    <NowCard action={<ItemAction company={company} item={item} />}>
      {item.dueOn && item.dueOn >= today && (
        <Eyebrow>
          <ByDay day={item.dueOn} today={today} />
        </Eyebrow>
      )}
      <NowTitle>{titleOf(item)}</NowTitle>
      {item.kind === "news" && item.words && <p>{item.words}</p>}
      <span className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {item.givenBy && (
          <span className="flex items-center gap-2">
            <PersonAvatar person={{ name: item.givenBy }} />
            {item.givenBy}
          </span>
        )}
        <ItemLeft item={item} />
        {item.waitsForPerson && <WhoChecks name={item.waitsForPerson} />}
      </span>
    </NowCard>
  );
}

function TodayRow({ company, item, today }: OnToday) {
  const titleOf = useGivenTitle();
  const href = getHref(company, item);

  const row = (
    <>
      <ListRowIcon>
        <GivenIcon isRequired={item.isRequired} kind={item.kind} />
      </ListRowIcon>
      <ListRowContent className={item.waitsForPerson ? "py-2.5" : undefined}>
        <ListRowTitle>{titleOf(item)}</ListRowTitle>
        {item.waitsForPerson && (
          <ListRowDescription>
            <WhoChecks name={item.waitsForPerson} />
          </ListRowDescription>
        )}
      </ListRowContent>
      {item.dueOn && item.dueOn >= today && (
        <ListRowTrailing>
          <Day day={item.dueOn} today={today} />
        </ListRowTrailing>
      )}
    </>
  );

  if (href) {
    return <ListRowLink href={href}>{row}</ListRowLink>;
  }

  return (
    <ListRow className="items-center">
      {row}
      {item.kind === "language" ? (
        <LanguageButton company={company} workId={item.id} />
      ) : (
        !item.waitsForPerson && <TickButton company={company} kind={item.kind} workId={item.id} />
      )}
    </ListRow>
  );
}

/** Questions they missed on another day. Nobody else sees that they're here. */
function ReturnsRow({ company, count }: { company: string; count: number }) {
  const t = useExtracted();

  return (
    <ListRowLink href={getReturnsPath(company)}>
      <ListRowIcon>
        <RotateCcwIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description: "Row that opens questions somebody got wrong on an earlier day.",
            message: "{count, plural, one {# question} other {# questions}} to see again",
            values: { count },
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

export function TodayNext({
  answers,
  company,
  items,
  returns,
  title,
  today,
}: {
  answers: React.ReactNode;
  company: string;
  items: readonly TodayItem[];
  returns: number;
  /** Null for none, when nothing is over these rows. */
  title?: string | null;
  today: Date;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      {title !== null && (
        <PageSectionTitle>
          {title ??
            t({ description: "Title of the rows under the first thing to do.", message: "Next" })}
        </PageSectionTitle>
      )}
      <ListGroup>
        {answers}
        {returns > 0 && <ReturnsRow company={company} count={returns} />}
        {items.map((item) => (
          <TodayRow company={company} item={item} key={item.id} today={today} />
        ))}
      </ListGroup>
    </PageSection>
  );
}
