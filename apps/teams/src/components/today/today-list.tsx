import { ByDay, DAY_UNDER_CLASS, ExcusedMark } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { useGivenTitle } from "@/components/given/given-title";
import { NowCard, NowTitle } from "@/components/given/now-card";
import { useWhatsLeft } from "@/components/given/use-whats-left";
import { getReturnsPath } from "@/lib/learn-paths";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import {
  ListGroup,
  ListRow,
  ListRowBody,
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
import { getHref } from "./get-href";
import { LanguageButton, TickButton } from "./work-button";

type OnToday = { company: string; item: TodayItem; today: Date };

function ItemLeft({ item: { chapter, lessons, minutes, waitsFor } }: Pick<OnToday, "item">) {
  const toWords = useWhatsLeft();
  const left = lessons ? lessons.total - lessons.done : 0;
  const words = lessons && toWords({ lessons: left, minutes: minutes ?? 0, waitsFor });

  return (
    words && (
      <>
        {chapter && left > 0 && <span>{chapter}</span>}
        <span>{words}</span>
      </>
    )
  );
}

export function ItemAction({
  company,
  item,
  size = "lg",
}: Pick<OnToday, "company" | "item"> & { size?: "lg" | "sm" }) {
  const t = useExtracted();
  const href = getHref(company, item);

  if (href) {
    return (
      <LearnLink
        className={buttonVariants({ size, variant: size === "lg" ? "default" : "outline" })}
        href={href}
      >
        {item.isStarted
          ? t("Continue")
          : t({
              description:
                "[start-button] Begins an activity, lesson, goal, or other learning flow.",
              message: "Start",
            })}
      </LearnLink>
    );
  }

  if (item.kind === "language" && item.language) {
    return (
      <LanguageButton company={company} language={item.language} size={size} workId={item.id} />
    );
  }

  return item.waitsForPerson ? null : (
    <TickButton company={company} kind={item.kind} size={size} workId={item.id} />
  );
}

function WhoChecks({ name }: { name: string }) {
  const t = useExtracted();

  return t({
    description: "Under something to do at work. {name} is who confirms it was done.",
    message: "{name} says when it’s done",
    values: { name },
  });
}

export function TodayNow({ company, item, today }: OnToday) {
  const titleOf = useGivenTitle();

  return (
    <NowCard action={<ItemAction company={company} item={item} />}>
      {item.dueOn && !item.isExcused && (
        <Eyebrow>
          <ByDay day={item.dueOn} today={today} />
        </Eyebrow>
      )}
      {item.isExcused && (
        <Eyebrow>
          <ExcusedMark />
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
      <ListRowBody className={DAY_UNDER_CLASS}>
        <ListRowContent>
          <ListRowTitle>{titleOf(item)}</ListRowTitle>
          {item.waitsForPerson && (
            <ListRowDescription>
              <WhoChecks name={item.waitsForPerson} />
            </ListRowDescription>
          )}
        </ListRowContent>
        {item.dueOn && !item.isExcused && (
          <ListRowTrailing>
            <ByDay day={item.dueOn} today={today} />
          </ListRowTrailing>
        )}
        {item.isExcused && (
          <ListRowTrailing>
            <ExcusedMark />
          </ListRowTrailing>
        )}
      </ListRowBody>
    </>
  );

  if (href) {
    return <ListRowLink href={href}>{row}</ListRowLink>;
  }

  return (
    <ListRow className="items-center">
      {row}
      {item.kind === "language" && item.language ? (
        <LanguageButton company={company} language={item.language} workId={item.id} />
      ) : (
        !item.waitsForPerson && <TickButton company={company} kind={item.kind} workId={item.id} />
      )}
    </ListRow>
  );
}

/** Nobody else sees that they're here. */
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
            t({
              description: "[next-steps-heading] Title of the rows under the first thing to do.",
              id: "preparationNextSteps",
              message: "Next",
            })}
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
