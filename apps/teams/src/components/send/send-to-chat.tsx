"use client";

import { StartPaying } from "@/components/billing/start-paying";
import { useMoney } from "@/components/billing/use-money";
import { sendToChatAction } from "@/components/give/give-actions";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getSendPath } from "@/lib/send-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { LinkSent, type Made } from "./link-sent";
import { SendParts } from "./send-parts";
import { type Sending } from "./sending";

const DIGITS = /\D/gu;
/** With whoever sends it. */
const USUAL = 8;
const MOST = 5000;

/**
 * A small company's whole path on one page: what the group gets, what it costs with everybody in, and the message,
 * written. Nobody types a list of people or opens a setting on the way.
 */
export function SendToChat({
  company,
  confirming,
  offer,
  people: asked,
  sending,
}: {
  company: MyCompany;
  /** In place of the button, while a payment made a moment ago is saved. */
  confirming: React.ReactNode;
  offer: Offer;
  people: number | null;
  sending: Sending;
}) {
  const t = useExtracted();
  const id = useId();
  const money = useMoney(offer.currency);
  const { change, pending } = useChange();
  const [typed, setTyped] = useState(String(asked ?? Math.max(offer.people, USUAL)));
  const [made, setMade] = useState<Made | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const people = Math.min(Number(typed), MOST);
  const canSend = people >= 2;

  const priceLine =
    offer.isContract || !canSend
      ? null
      : t({
          description:
            "Before a small company sends a link to its group chat. {count} counts whoever reads it too, and {price} is for all of them for a month.",
          message:
            "{count, plural, one {# person} other {# people}}, with you: {price} a month, plus new lessons and practice.",
          values: { count: people, price: money(people * offer.personCents) },
        });

  if (made) {
    return <LinkSent company={company} made={made} priceLine={priceLine} sending={sending} />;
  }

  const makeLink = () =>
    change(
      () =>
        sendToChatAction({
          company: company.address,
          input: {
            // Whoever sends it doesn't come in by the link.
            maxPeople: people - 1,
            teamName: t({
              description:
                "The name a small company's one team gets when its owner sends the first link to a group chat.",
              message: "Team",
            }),
            what: sending.what,
          },
        }),
      {
        onReady: ({ endsAt, path }) =>
          setMade({ endsAt, url: new URL(path, globalThis.location.origin).href }),
        refusals: {
          notReady: t({
            description: "A course or practice isn't approved yet.",
            message: "Somebody has to say yes to it first.",
          }),
        },
      },
    );

  return (
    <StepPage
      bar={
        confirming === null && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                busy={pending}
                disabled={!canSend}
                onClick={() => (offer.isPaying ? makeLink() : setIsPaying(true))}
              >
                {offer.isPaying ? t("Make the link") : t("Bring your team in")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={getCompanyPath(company.address)}
        >
          {t({ description: "[button] Leaves a step for another day.", message: "Later" })}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={sending.title}
    >
      <SendParts company={company.address} sending={sending} />
      {confirming ?? (
        <Field>
          <FieldLabel htmlFor={id}>
            {t({
              description:
                "Label of a number: how many people a small company's group chat has, whoever types it included.",
              message: "How many are you, with you?",
            })}
          </FieldLabel>
          <Input
            className="max-w-32"
            id={id}
            inputMode="numeric"
            maxLength={4}
            onChange={(event) => setTyped(event.target.value.replaceAll(DIGITS, ""))}
            value={typed}
          />
          {priceLine && <p className="text-muted-foreground text-sm">{priceLine}</p>}
        </Field>
      )}
      <StartPaying
        company={company.address}
        offer={offer}
        onOpenChange={setIsPaying}
        open={isPaying}
        page={getSendPath(sending.what, people)}
        people={people}
      />
    </StepPage>
  );
}
