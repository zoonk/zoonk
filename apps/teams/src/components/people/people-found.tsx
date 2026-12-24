"use client";

import { useAddedPrice } from "@/components/billing/use-added-price";
import { CompanyName } from "@/components/steps/company-name";
import { YesNo } from "@/components/steps/list-parts";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { addListAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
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
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ListNotes, useNames } from "./list-notes";
import { ListedPeople } from "./listed-people";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];

function toWords({ name, team }: { name: string; team: string | null }): string {
  return team ? `${name}, ${team}` : name;
}

type Doubt = { first: string; id: string; second: string };

/** Two that look alike, each answered with one press. */
function Doubts({
  answers,
  doubts,
  onAnswer,
  title,
}: {
  answers: Readonly<Record<string, boolean>>;
  doubts: readonly Doubt[];
  onAnswer: (id: string, isSame: boolean) => void;
  title: string;
}) {
  const t = useExtracted();

  if (doubts.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {doubts.map(({ first, id, second }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{first}</ListRowTitle>
              <ListRowDescription>{second}</ListRowDescription>
            </ListRowContent>
            <YesNo
              isYes={answers[id] ?? false}
              label={`${first}, ${second}`}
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

/** More than these are folded, so somebody with nothing to say of them gets past in one step. */
const FEW_MISSING = 3;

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

  if (missing.length === 0) {
    return null;
  }

  const rows = (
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
  );

  return (
    <PageSection>
      <PageSectionTitle>{t("Not on this list")}</PageSectionTitle>
      {missing.length > FEW_MISSING ? (
        <QuietDisclosure
          label={t({
            description:
              "Opens the people a company has who aren't on its new list, to say who left. Everybody stays unless somebody says so.",
            message:
              "{count, plural, one {# person. Did they leave?} other {# people. Did any leave?}}",
            values: { count: missing.length },
          })}
        >
          {rows}
        </QuietDisclosure>
      ) : (
        rows
      )}
    </PageSection>
  );
}

/** What a list would do, and only what we can't know from it. Nothing changes before the press. */
export function PeopleFound({
  company,
  list,
  offer,
}: {
  company: MyCompany;
  list: List;
  offer: Offer;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const toNames = useNames();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const { address } = company;

  const { added, changed, doubts, isFirst, newTeams, same, teamDoubts } = list;

  const isYes = ({ id }: { id: string }) => answers[id] === true;
  const joinedDoubts = doubts.filter((doubt) => isYes(doubt));
  const joined = new Set(joinedDoubts.map(({ row }) => row));
  const here = new Set(joinedDoubts.map(({ knownId }) => knownId));
  const coming = added.filter(({ row }) => !joined.has(row));
  const missing = list.missing.filter(({ id }) => !here.has(id));
  const isOnlyNew = !isFirst && coming.length > 0 && changed.length + missing.length === 0;
  const isSame = added.length + changed.length + missing.length + doubts.length === 0;
  const price = useAddedPrice(offer, coming.length);

  /** The team they go into, once somebody said two are one. */
  const toTeam = (name: string | null) =>
    teamDoubts.find((doubt) => doubt.team === name && isYes(doubt))?.sameAs ?? name;

  const toPeople = getCompanyPath(address, "/people");
  const updateWords = isFirst ? t("Add everyone") : t("Update everyone");

  const addWords = isOnlyNew
    ? t({
        description: "[button] Adds the people somebody just pasted or typed to their company.",
        message: "{count, plural, one {Add # person} other {Add # people}}",
        values: { count: coming.length },
      })
    : updateWords;

  const answer = (id: string, isOne: boolean) => setAnswers({ ...answers, [id]: isOne });

  const apply = () =>
    change(() => addListAction(address, { answers, left: [...left], listId: list.id }), {
      onReady: () => router.push(isFirst ? getCompanyPath(address) : toPeople),
      refusals: { alreadyAdded: t("Somebody added this list a moment ago.") },
    });

  return (
    <StepPage
      bar={
        <BottomBar
          note={
            price &&
            t({
              description:
                "Over the button that adds people to a company. {price} is what they add to its bill.",
              message: "{price} more a month",
              values: { price },
            })
          }
        >
          <BottomBarActions>
            {isSame ? (
              <LearnLink className={buttonVariants({ size: "xl" })} href={toPeople}>
                {t("Back to people")}
              </LearnLink>
            ) : (
              <EnterButton busy={pending} onClick={apply}>
                {addWords}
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
      <Doubts
        answers={answers}
        doubts={teamDoubts.map(({ id, people: inIt, sameAs, team }) => ({
          first: sameAs,
          id,
          second: `${team}: ${toNames(inIt)}`,
        }))}
        onAnswer={answer}
        title={t("{count, plural, one {Is this the same team?} other {Are these the same team?}}", {
          count: teamDoubts.length,
        })}
      />
      <Doubts
        answers={answers}
        doubts={doubts.map(({ first, id, second }) => ({
          first: toWords(first),
          id,
          second: toWords(second),
        }))}
        onAnswer={answer}
        title={t(
          "{count, plural, one {Is this the same person?} other {Are these the same person?}}",
          { count: doubts.length },
        )}
      />
      <ListedPeople
        people={coming.map(({ email, name, row, team }) => ({
          facts: [toTeam(team), email],
          key: row,
          name,
        }))}
        title={
          isFirst
            ? t("{count, plural, one {# person} other {# people}}", { count: coming.length })
            : t({
                description: "Over the people a new list adds to a company.",
                message: "{count, number} new",
                values: { count: coming.length },
              })
        }
      />
      <ListedPeople
        people={changed.map(({ email, id, name, number, place, team }) => ({
          facts: [toTeam(team), email, place, number],
          key: id,
          name,
        }))}
        title={t({
          description: "Over the people a new list changes, such as their team or email.",
          message: "{count, number} changed",
          values: { count: changed.length },
        })}
      />
      <ListNotes
        newTeams={newTeams.filter((team) => toTeam(team) === team)}
        same={same}
        withoutEmail={coming.flatMap(({ email, name }) => (email ? [] : [name]))}
      />
      <Missing
        left={left}
        missing={missing}
        onChange={(id, isGone) => {
          const others = [...left].filter((other) => other !== id);
          setLeft(new Set(isGone ? [...others, id] : others));
        }}
      />
    </StepPage>
  );
}
