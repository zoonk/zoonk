"use client";

import { OpenAgainButton } from "@/components/data/closing";
import { type Offer } from "@/lib/billing";
import { askOwnerAction, openCheckoutAction } from "@/lib/billing-actions";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { useEstimatedPrice } from "@zoonk/company-prices/estimated-price";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { BookOpenIcon, CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { LimitRow } from "./limit-row";
import { PracticeRows } from "./practice-rows";
import { useOpenPage, useSave } from "./use-action-press";
import { useMoney } from "./use-money";

type Paying = { company: string; offer: Offer; people: number };

/** What everybody would cost, what each use of AI adds, and the switches, before anybody agrees. */
export function OfferLines({ company, offer, people }: Paying) {
  const t = useExtracted();
  const money = useMoney(offer.currency);
  const currency = BILL_CURRENCIES.find((code) => code === offer.currency) ?? DEFAULT_CURRENCY;
  const about = useEstimatedPrice(useAppLocale(), currency);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-1">
        <strong className="text-2xl font-semibold tracking-tight">
          {t("{price} a month", { price: money(people * offer.personCents) })}
        </strong>
        <span className="text-muted-foreground text-sm">
          {t({
            description: "Under a price for a whole month. {price} is for one of the people.",
            message: "{count, plural, one {# person} other {# people}}, {price} each",
            values: { count: people, price: money(offer.personCents) },
          })}
        </span>
      </div>
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">{t("What else you pay for")}</h3>
        <ListGroup>
          <ListRow className="items-center">
            <ListRowIcon>
              <CheckIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Lessons already written")}</ListRowTitle>
              <ListRowDescription>{t("Nothing, required courses included")}</ListRowDescription>
            </ListRowContent>
          </ListRow>
          <ListRow className="items-center">
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("New lessons")}</ListRowTitle>
              <ListRowDescription>
                {t({
                  description:
                    "Under “New lessons”. {price} already says it's an estimate, such as About $0.60. A lesson is paid for when it's written, and never again.",
                  message: "{price} each, once",
                  values: { price: about(TEAM_PRICES[currency].lesson) },
                })}
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
          <PracticeRows canTurnOn company={company} currency={currency} on={offer.on} />
          <LimitRow
            canRaise
            company={company}
            currency={offer.currency}
            limitCents={offer.limitCents}
          />
        </ListGroup>
      </section>
    </div>
  );
}

export function AddCardButton({
  company,
  offer,
  page,
}: Pick<Paying, "company" | "offer"> & {
  /** Where they come back to, after the company's address. Its bill when left out. */
  page?: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const money = useMoney(offer.currency);

  const words = t({
    description:
      "On the payment page, above its button. The page itself says the plan is free, so this says what's charged. {price} is for one person.",
    message:
      "{price} for each person, each month, by the day. What our AI does for your team, such as new lessons and practice, is added at the end of the month.",
    values: { price: money(offer.personCents) },
  });

  const { pending, press } = useOpenPage(() =>
    openCheckoutAction({ company, locale, page, words }),
  );

  return (
    <EnterButton busy={pending} onClick={press}>
      {t("Add a card")}
    </EnterButton>
  );
}

function AskOwner({
  company,
  offer,
  onDone,
  owner,
  people,
}: Paying & { onDone: () => void; owner: string }) {
  const t = useExtracted();
  const money = useMoney(offer.currency);
  const formId = useId();
  const { pending, save } = useSave();

  const [words, setWords] = useState(() =>
    t({
      description:
        "A message from whoever runs training to the company's owner, already written and theirs to change. {name} is the owner. {price} is for everybody for a month.",
      message:
        "Hi {name}. I’d like to bring the team in. With me that’s {count, plural, one {# person} other {# people}}: {price} a month, plus new lessons and practice.",
      values: { count: people, name: owner, price: money(people * offer.personCents) },
    }),
  );

  return (
    <>
      <DrawerContent className="pt-3">
        <form
          className="flex items-start gap-3"
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();

            save(
              () => askOwnerAction({ company, words }),
              () => {
                showSuccessToast(t("Sent to {name}", { name: owner }));
                onDone();
              },
            );
          }}
        >
          <PersonAvatar person={{ name: offer.ownerName }} />
          <Textarea
            aria-label={t("Message to {name}", { name: owner })}
            onChange={(event) => setWords(event.target.value)}
            value={words}
          />
        </form>
      </DrawerContent>
      <DrawerFooter>
        <EnterButton busy={pending} disabled={!words.trim()} form={formId} type="submit">
          {t("Send it to {name}", { name: owner })}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}

/**
 * The one moment that asks for a card: the second person comes in. An owner adds it here, and whoever runs the
 * company sends an owner a message that's already written.
 */
export function StartPaying({
  company,
  offer,
  onOpenChange,
  open,
  page,
  people,
}: Paying & { page?: string; onOpenChange: (open: boolean) => void; open: boolean }) {
  const t = useExtracted();
  const owner = offer.ownerName?.split(/\s+/u)[0] ?? t("the owner");

  const title = offer.isOwner
    ? t("Bring your team in")
    : t("{name} has to add a card", { name: owner });

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup opensOnField={false}>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{offer.isClosed ? t("This company is closed") : title}</DrawerTitle>
        </DrawerHeader>
        {offer.isClosed && offer.isOwner && (
          <DrawerFooter>
            <OpenAgainButton company={company} />
          </DrawerFooter>
        )}
        {!offer.isClosed && offer.isOwner && (
          <>
            <DrawerContent className="pt-3">
              <OfferLines company={company} offer={offer} people={people} />
            </DrawerContent>
            <DrawerFooter>
              <AddCardButton company={company} offer={offer} page={page} />
            </DrawerFooter>
          </>
        )}
        {!offer.isClosed && !offer.isOwner && (
          <AskOwner
            company={company}
            offer={offer}
            onDone={() => onOpenChange(false)}
            owner={owner}
            people={people}
          />
        )}
      </DrawerPopup>
    </Drawer>
  );
}
