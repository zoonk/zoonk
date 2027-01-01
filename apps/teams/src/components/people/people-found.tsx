"use client";

import { useChange } from "@/components/use-change";
import { addListAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { ComingPrice } from "./bring-people";
import { ComingPeople } from "./coming-people";
import { ListNotes } from "./list-notes";
import { useListQuestion } from "./list-question";
import { type PeopleList } from "./list-questions";
import { ListedPeople } from "./listed-people";
import { NewTeams } from "./new-teams";
import { useListChoices } from "./use-list-choices";
import { useStartWords } from "./use-start-words";

function useAddWords({
  list,
  ...choices
}: { list: PeopleList } & Pick<
  ReturnType<typeof useListChoices>,
  "changing" | "coming" | "left" | "out" | "same"
>): string {
  const t = useExtracted();
  const { changing, coming, left, out, same } = choices;
  const { isFirst, needEmail } = list;
  const isNewAlone = changing.length + left.size === 0;
  const isCounted = coming.length > 0 && (isFirst ? out.size + needEmail.length > 0 : isNewAlone);

  if (isCounted) {
    return t({
      description: "A button. Adds the people somebody just pasted or typed to their company.",
      message: "{count, plural, one {Add # person} other {Add # people}}",
      values: { count: coming.length },
    });
  }

  if (same.length > 0 && coming.length + changing.length + left.size === 0) {
    return t({ description: "[button] Leaves a finished screen.", message: "Done" });
  }

  return isFirst ? t("Add everyone") : t("Update everyone");
}

/** What a list says, and one thing at a time only a person can. Nothing changes before the press. */
export function PeopleFound({
  back,
  company,
  list,
  offer,
}: {
  /** Where whoever adds them came from, such as the old records of these people. */
  back?: string;
  company: string;
  list: PeopleList;
  offer: Offer;
}) {
  const t = useExtracted();
  const router = useRouter();
  const toStart = useStartWords();
  const { change, pending } = useChange();
  const choices = useListChoices(list);
  const question = useListQuestion({ choices, company, list });
  const addWords = useAddWords({ list, ...choices });
  const { isFirst, same } = list;
  const { changing, coming, input, isNobody, out, takeOut, toTeams } = choices;
  const toPeople = getCompanyPath(company, "/people");

  const isSame = [list.added, list.changed, list.leads, list.missing].every(
    ({ length }) => length === 0,
  );

  const apply = () =>
    change(() => addListAction(company, input), {
      onReady: () => router.push(back ?? (isFirst ? getCompanyPath(company) : toPeople)),
      refusals: { alreadyAdded: t("Somebody added this list a moment ago.") },
    });

  return (
    <>
      <div className="flex max-w-200 flex-col gap-10">
        {question}
        <ComingPeople
          isFirst={isFirst}
          onChange={takeOut}
          out={out}
          people={list.added.map(({ teams, ...person }) => ({ ...person, teams: toTeams(teams) }))}
        />
        <NewTeams
          onChange={(id, isOut) => takeOut([id], isOut)}
          out={out}
          teams={choices.newTeams}
        />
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
          inTeams={coming.flatMap(({ name, teams }) => (toTeams(teams).length > 1 ? [name] : []))}
          leads={choices.leads}
          same={same}
          unread={list.unread}
        />
      </div>
      {!question && (
        <BottomBar>
          <BottomBarActions>
            <ComingPrice added={coming.length} offer={offer} />
            {isSame ? (
              <EnterLink href={toPeople}>{t("Back to people")}</EnterLink>
            ) : (
              <EnterButton busy={pending} disabled={isNobody} onClick={apply}>
                {addWords}
              </EnterButton>
            )}
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
