"use client";

import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { addListAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];

/** A number nobody has to think about, such as no teams, isn't there. */
function Count({ children, count }: { children: string; count: number }) {
  const format = useFormatter();

  if (count === 0) {
    return null;
  }

  return (
    <span className="flex flex-col gap-1">
      <BigQuantity>{format.number(count)}</BigQuantity>
      <span className="text-muted-foreground text-sm">{children}</span>
    </span>
  );
}

function toWords({ name, team }: { name: string; team: string | null }): string {
  return team ? `${name}, ${team}` : name;
}

/** Two buttons of which one is picked: No until somebody says otherwise. */
function YesNo({
  isYes,
  label,
  no,
  onChange,
  yes,
}: {
  isYes: boolean;
  label: string;
  no: string;
  onChange: (isYes: boolean) => void;
  yes: string;
}) {
  return (
    <span aria-label={label} className="flex shrink-0 gap-2 self-center" role="group">
      <Toggle onPressedChange={() => onChange(false)} pressed={!isYes} variant="outline">
        {no}
      </Toggle>
      <Toggle onPressedChange={() => onChange(true)} pressed={isYes} variant="outline">
        {yes}
      </Toggle>
    </span>
  );
}

function Doubts({
  answers,
  doubts,
  onAnswer,
}: {
  answers: Readonly<Record<string, boolean>>;
  doubts: List["doubts"];
  onAnswer: (id: string, isSame: boolean) => void;
}) {
  const t = useExtracted();

  const title = t(
    "{count, plural, one {Is this the same person?} other {Are these the same person?}}",
    { count: doubts.length },
  );

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {doubts.map(({ first, id, second }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{toWords(first)}</ListRowTitle>
              <ListRowDescription>{toWords(second)}</ListRowDescription>
            </ListRowContent>
            <YesNo
              isYes={answers[id] ?? false}
              label={`${toWords(first)}, ${toWords(second)}`}
              no={t("No")}
              onChange={(isSame) => onAnswer(id, isSame)}
              yes={t("Yes")}
            />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

function Missing({
  left,
  missing,
  onChange,
}: {
  left: ReadonlySet<string>;
  missing: List["missing"];
  onChange: (id: string, isGone: boolean) => void;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Not on this list")}</PageSectionTitle>
      <ListGroup>
        {missing.map(({ id, name }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <YesNo
              isYes={left.has(id)}
              label={name}
              no={t({
                description: "Somebody missing on a new list still works there.",
                message: "Still here",
              })}
              onChange={(isGone) => onChange(id, isGone)}
              yes={t({
                description: "Somebody missing on a new list stopped working there.",
                message: "Left",
              })}
            />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** What a list would do, and only what we can't know from it. Nothing changes before the press. */
export function PeopleFound({ company, list }: { company: MyCompany; list: List }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const { address } = company;
  const { added, changed, doubts, missing, people, same, teams, withoutEmail } = list;
  const isFirst = changed.length + same + missing.length === 0;
  const isSame = added === 0 && changed.length === 0 && missing.length === 0 && doubts.length === 0;

  const toPeople = getCompanyPath(address, "/people");

  const apply = () =>
    change(() => addListAction(address, { answers, left: [...left], listId: list.id }), {
      onReady: () => router.push(isFirst ? getCompanyPath(address) : toPeople),
      refusals: { alreadyAdded: t("Somebody added this list a moment ago.") },
    });

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            {isSame ? (
              <LearnLink className={buttonVariants({ size: "xl" })} href={toPeople}>
                {t("Back to people")}
              </LearnLink>
            ) : (
              <EnterButton busy={pending} onClick={apply}>
                {isFirst ? t("Add everyone") : t("Update everyone")}
              </EnterButton>
            )}
          </BottomBarActions>
        </BottomBar>
      }
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={getCompanyPath(address, "/people/add")}
        >
          {t("Another list")}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={isSame ? t("Nothing changed") : t("We read your list")}
    >
      <div className="grid grid-cols-3 gap-6">
        {isFirst ? (
          <>
            <Count count={people}>
              {t("{count, plural, one {person} other {people}}", { count: people })}
            </Count>
            <Count count={teams}>
              {t("{count, plural, one {team} other {teams}}", { count: teams })}
            </Count>
            <Count count={withoutEmail}>{t("without an email")}</Count>
          </>
        ) : (
          <>
            <Count count={added}>
              {t({ description: "Under a number of people a new list adds.", message: "new" })}
            </Count>
            <Count count={changed.length}>
              {t({
                description: "Under a number of people a new list changes.",
                message: "changed",
              })}
            </Count>
            <Count count={same}>
              {t({
                description: "Under a number of people a new list leaves as they are.",
                message: "the same",
              })}
            </Count>
          </>
        )}
      </div>
      {withoutEmail > 0 && isFirst && (
        <p className="text-muted-foreground text-sm">
          {t(
            "{count, plural, one {They get in with a link you send to your group chat.} other {Those # get in with a link you send to your group chat.}}",
            { count: withoutEmail },
          )}
        </p>
      )}
      {doubts.length > 0 && (
        <Doubts
          answers={answers}
          doubts={doubts}
          onAnswer={(id, isOne) => setAnswers({ ...answers, [id]: isOne })}
        />
      )}
      {missing.length > 0 && (
        <Missing
          left={left}
          missing={missing}
          onChange={(id, isGone) => {
            const others = [...left].filter((other) => other !== id);
            setLeft(new Set(isGone ? [...others, id] : others));
          }}
        />
      )}
    </StepPage>
  );
}
