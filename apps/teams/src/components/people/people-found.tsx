"use client";

import { countOnPlan } from "@/components/billing/count-on-plan";
import { useAddedPrice, useTeamPrice } from "@/components/billing/use-price";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { addListAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { ComingPeople } from "./coming-people";
import { ListDoubts } from "./list-doubts";
import { ListNotes } from "./list-notes";
import { ListedPeople } from "./listed-people";
import { NewTeams } from "./new-teams";
import { NotOnList } from "./not-on-list";
import { useListChoices } from "./use-list-choices";
import { useStartWords } from "./use-start-words";
import { WithoutEmail } from "./without-email";

type List = Extract<Awaited<ReturnType<typeof getPeopleList>>, { status: "ready" }>["data"];

/** Nothing changes before the press. */
export function PeopleFound({
  back,
  company,
  list,
  offer,
}: {
  /** Where whoever adds them came from, such as the old records of these people. */
  back?: string;
  company: MyCompany;
  list: List;
  offer: Offer;
}) {
  const t = useExtracted();
  const router = useRouter();
  const toStart = useStartWords();
  const { change, pending } = useChange();
  const choices = useListChoices(list);
  const { address } = company;
  const { doubts, isFirst, same, teamDoubts } = list;
  const { changing, coming, input, isNobody, missing, out, takeOut, toTeams } = choices;
  const isNewAlone = changing.length + missing.length === 0;
  const isCounted = coming.length > 0 && (isFirst ? out.size > 0 : isNewAlone);

  const isSame = [list.added, list.changed, list.leads, list.missing, doubts].every(
    ({ length }) => length === 0,
  );

  const price = useAddedPrice(offer, coming.length);
  const teamPrice = useTeamPrice(offer, countOnPlan(offer, coming.length));

  const toPeople = getCompanyPath(address, "/people");
  const updateWords = isFirst ? t("Add everyone") : t("Update everyone");

  const addWords = isCounted
    ? t({
        description: "A button. Adds the people somebody just pasted or typed to their company.",
        message: "{count, plural, one {Add # person} other {Add # people}}",
        values: { count: coming.length },
      })
    : updateWords;

  const apply = () =>
    change(() => addListAction(address, input), {
      onReady: () => router.push(back ?? (isFirst ? getCompanyPath(address) : toPeople)),
      refusals: { alreadyAdded: t("Somebody added this list a moment ago.") },
    });

  return (
    <StepPage
      bar={
        <BottomBar
          note={
            (price &&
              t({
                description:
                  "Over the button that adds people to a company. {price} is what they add to its bill.",
                message: "{price} more a month",
                values: { price },
              })) ||
            (!offer.isPaying && coming.length > 0 && teamPrice)
          }
        >
          <BottomBarActions>
            {isSame ? (
              <EnterLink href={toPeople}>{t("Back to people")}</EnterLink>
            ) : (
              <EnterButton busy={pending} disabled={isNobody} onClick={apply}>
                {addWords}
              </EnterButton>
            )}
          </BottomBarActions>
        </BottomBar>
      }
      end={{ href: getCompanyPath(address, "/people/add"), label: t("Another list") }}
      mark={<CompanyName {...company} />}
      title={isSame ? t("Nothing changed") : t("We read your list")}
    >
      <ListDoubts
        answers={input.answers}
        doubts={doubts}
        onAnswer={choices.answer}
        teamDoubts={teamDoubts}
      />
      <WithoutEmail mistyped={list.mistyped} people={coming} />
      <ComingPeople
        isFirst={isFirst}
        onChange={takeOut}
        out={out}
        people={choices.listed.map(({ teams, ...person }) => ({
          ...person,
          teams: toTeams(teams),
        }))}
      />
      <NewTeams onChange={(id, isOut) => takeOut([id], isOut)} out={out} teams={choices.newTeams} />
      <ListedPeople
        onChange={takeOut}
        out={out}
        people={list.changed.map(({ email, firstDay, id, name, number, place, teams }) => ({
          facts: [...toTeams(teams), email, place, number, toStart(firstDay)],
          key: id,
          name,
        }))}
        title={t({
          description:
            "[list-will-do] Over the people a new list changes, such as their team or email.",
          message: "{count, number} changed",
          values: { count: changing.length },
        })}
      />
      <ListNotes
        mistyped={list.mistyped.filter((slip) => coming.some(({ name }) => name === slip.name))}
        inTeams={coming.flatMap(({ name, teams }) => (toTeams(teams).length > 1 ? [name] : []))}
        leads={choices.leads}
        same={same}
        unread={list.unread}
      />
      <NotOnList left={choices.left} missing={missing} onChange={choices.sayLeft} />
    </StepPage>
  );
}
