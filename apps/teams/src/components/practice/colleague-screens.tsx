"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getFirstName } from "@/lib/first-name";
import { type seeColleaguePart } from "@zoonk/core/practice/play-colleague";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { Checklist } from "@zoonk/learn/_components/checklist";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { endColleagueAction } from "./practice-actions";
import { usePracticeAction } from "./use-practice-action";

function DoneButton({ company, label, runId }: { company: string; label: string; runId: string }) {
  const end = usePracticeAction();

  return (
    <TaskMainButton
      busy={end.isBusy}
      onClick={() => end.run(() => endColleagueAction({ company, runId }))}
    >
      {label}
    </TaskMainButton>
  );
}

type Part = Pick<
  z.output<typeof seeColleaguePart.output>,
  "cues" | "hides" | "limit" | "name" | "title" | "wants"
>;

type Place = {
  exitHref: string;
  footer: React.ReactNode;
  /** The colleague's name, once their phone is in. */
  partner?: string | null;
};

/** For whoever is the other person: what they want, what they hide and what to say when. */
export function OtherPersonPart({
  exitHref,
  footer,
  partner,
  part: { cues, hides, limit, name, title, wants },
}: Place & { part: Part }) {
  const t = useExtracted();
  const first = getFirstName(name);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={footer}
      headerTitle={t("You’re {name}", { name: first })}
    >
      <header className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">
          {partner
            ? t("Don’t show {name}", { name: getFirstName(partner) })
            : t("Don’t show this to your colleague")}
        </p>
        <h1 className="text-title text-balance">{title}</h1>
      </header>
      <dl className="flex flex-col gap-4">
        <div>
          <dt className="text-muted-foreground text-sm">{t("You want")}</dt>
          <dd>{wants}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-sm">{t("You say it only if they ask")}</dt>
          <dd>{hides}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-sm">{t("You never say your limit")}</dt>
          <dd>{limit}</dd>
        </div>
      </dl>
      <ListGroup as="ul">
        {cues.map(({ moment, reply }) => (
          <li key={moment}>
            <ListRow>
              <ListRowContent>
                <ListRowTitle>{moment}</ListRowTitle>
                <ListRowDescription>{reply}</ListRowDescription>
              </ListRowContent>
            </ListRow>
          </li>
        ))}
      </ListGroup>
    </TaskFrame>
  );
}

/** For whoever answers. What they tick together is kept nowhere. */
export function AnswererPart({
  exitHref,
  footer,
  partner,
  practice: { goals, offer, person, story, title },
}: Place & {
  practice: Pick<SeenPractice, "goals" | "offer" | "story" | "title"> & {
    person: { name: string };
  };
}) {
  const t = useExtracted();
  const name = getFirstName(person.name);
  const colleague = partner && getFirstName(partner);

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={footer}
      headerTitle={
        colleague ? t("With {name}", { name: colleague }) : t("Your colleague is {name}", { name })
      }
    >
      <header className="flex flex-col gap-3">
        {colleague && (
          <p className="text-muted-foreground text-sm">
            {t("{colleague} is {name}", { colleague, name })}
          </p>
        )}
        <h1 className="text-title text-balance">{title}</h1>
      </header>
      <p className="text-reading leading-relaxed">
        {story} {offer}
      </p>
      <Checklist items={goals} label={(goal) => goal} title={t("Tick these together")} />
    </TaskFrame>
  );
}

type InCompany = { company: string; runId: string };

export function ColleaguePlays({
  company,
  part,
  partner,
  runId,
}: InCompany & { part: Part; partner: string | null }) {
  const t = useExtracted();

  return (
    <OtherPersonPart
      exitHref={getCompanyPath(company, "/practice")}
      footer={<DoneButton company={company} label={t("Hang up")} runId={runId} />}
      part={part}
      partner={partner}
    />
  );
}

export function ColleagueAnswers({
  company,
  practice,
  runId,
}: InCompany & { practice: SeenPractice }) {
  const t = useExtracted();

  return (
    <AnswererPart
      exitHref={getCompanyPath(company, "/practice")}
      footer={<DoneButton company={company} label={t("We’re done")} runId={runId} />}
      partner={practice.partner}
      practice={practice}
    />
  );
}
