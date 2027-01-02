"use client";

import { countOnPlan } from "@/components/billing/count-on-plan";
import { useAddedPrice, useTeamPrice } from "@/components/billing/use-price";
import { useStayOnEscape } from "@/components/steps/use-stay-on-escape";
import { useChange } from "@/components/use-change";
import { bringPeopleAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { LINK_PEOPLE_PATH } from "@/lib/link-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useFileDrop } from "@zoonk/ui/hooks/use-file-drop";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { LinkSheet } from "./link-sheet";
import { ListSheet, useSendList } from "./list-sheet";
import { PeopleRows, isWhole, usePeopleRows } from "./people-rows";

/** What these people add to the bill, or what the team costs before there's a plan. */
export function ComingPrice({ added, offer }: { added: number; offer: Offer }) {
  const t = useExtracted();
  const price = useAddedPrice(offer, added);
  const teamPrice = useTeamPrice(offer, countOnPlan(offer, added));

  const words = price
    ? t({
        description:
          "Over the button that adds people to a company. {price} is what they add to its bill.",
        message: "{price} more a month",
        values: { price },
      })
    : !offer.isPaying && added > 0 && teamPrice;

  return (
    words && (
      <span className="text-muted-foreground w-full text-center text-sm lg:me-3 lg:w-auto">
        {words}
      </span>
    )
  );
}

/** A name and a work email a line, a list, or a link for whoever's email nobody has. */
export function BringPeople({ company, offer }: { company: string; offer: Offer }) {
  const t = useExtracted();
  const router = useRouter();
  const formId = useId();
  const rows = usePeopleRows();
  const { change, pending } = useChange();
  const { isReading, sendFile, sendText } = useSendList(company);
  const drop = useFileDrop(([file]) => !isReading && sendFile(file));
  const [open, setOpen] = useState<"link" | "list" | null>(null);
  const { people } = rows;
  const count = people.filter((person) => isWhole(person)).length;
  useStayOnEscape(people.length > 0);

  const invite = () =>
    change(
      () =>
        bringPeopleAction({ company, people: people.map(({ email, name }) => ({ email, name })) }),
      {
        onReady: ({ asks, id }) =>
          router.push(getCompanyPath(company, asks ? `/people/add/${id}` : "/people")),
      },
    );

  return (
    <>
      <form
        className="data-dragging:bg-muted -m-3 flex max-w-200 flex-col gap-8 rounded-2xl p-3"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (count > 0) {
            invite();
          }
        }}
        {...drop}
      >
        <PeopleRows onPasteList={sendText} rows={rows} />
        <PictureCards fill>
          <PictureCard
            open={{ onClick: () => setOpen("list") }}
            picture={getSticker("contract")}
            state={isReading ? "making" : "ready"}
            title={t({
              description: "Opens where somebody pastes their list of people, or picks its file.",
              message: "Paste a list, or drop a file",
            })}
          />
          <PictureCard
            open={{ onClick: () => setOpen("link") }}
            picture={getSticker("speech bubble")}
            title={t({
              description: "Makes a link that brings people into a company, for a group chat.",
              message: "Send a link",
            })}
          />
        </PictureCards>
      </form>
      <BottomBar className={cn(count === 0 && "hidden")}>
        <BottomBarActions>
          <ComingPrice added={count} offer={offer} />
          <EnterButton busy={pending} form={formId} type="submit">
            {t({
              description:
                "[button] A button. Sends an invitation to each person somebody just typed.",
              message: "{count, plural, one {Invite # person} other {Invite # people}}",
              values: { count },
            })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
      {open === "list" && (
        <ListSheet
          isReading={isReading}
          onClose={() => setOpen(null)}
          sendFile={sendFile}
          sendText={sendText}
        />
      )}
      {open === "link" && (
        <LinkSheet
          company={company}
          offer={offer}
          onClose={(isMade) => {
            setOpen(null);

            if (isMade) {
              router.push(getCompanyPath(company, LINK_PEOPLE_PATH));
            }
          }}
        />
      )}
    </>
  );
}
