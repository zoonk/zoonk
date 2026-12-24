"use client";

import { StartPaying } from "@/components/billing/start-paying";
import { useMoney } from "@/components/billing/use-money";
import { sendToChatAction } from "@/components/give/give-actions";
import { type Thing } from "@/components/give/giving";
import { useShare } from "@/components/people/use-share";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { type Offer } from "@/lib/billing";
import { getCompanyPath } from "@/lib/company-paths";
import { getSendPath } from "@/lib/send-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { BookOpenIcon, CopyIcon, MessagesSquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const DIGITS = /\D/gu;
/** With whoever sends it. */
const USUAL = 8;
const MOST = 5000;

export type Sending = {
  lessons: { count: number; minutes: number; path: string } | null;
  practice: { id: string; title: string } | null;
  title: string;
  what: Extract<Thing, { kind: "situation" | "training" }>;
};

type Made = { endsAt: Date; url: string };

/** What the group gets, each part one press from being read. */
function Parts({ company, sending: { lessons, practice } }: { company: string; sending: Sending }) {
  const t = useExtracted();

  return (
    <ListGroup>
      {practice && (
        <ListRowLink href={getCompanyPath(company, `/practice/${practice.id}`)}>
          <ListRowIcon>
            <MessagesSquareIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{practice.title}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
      {lessons && (
        <ListRowLink
          end={
            lessons.minutes > 0 && (
              <ListRowTrailing>
                {t("{minutes} min", { minutes: String(lessons.minutes) })}
              </ListRowTrailing>
            )
          }
          href={getCompanyPath(company, lessons.path)}
        >
          <ListRowIcon>
            <BookOpenIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {lessons.count > 0
                ? t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons.count })
                : t({
                    description: "A row that opens the lessons of a course a law asks for.",
                    message: "The lessons",
                  })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      )}
    </ListGroup>
  );
}

/** The message for the group, as whoever sends it would write it. */
function useMessage({ lessons, title }: Sending, url: string): string {
  const t = useExtracted();

  if (lessons && lessons.minutes > 0) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message:
        "Hi everyone! This one’s for us: {title}. It’s about {minutes} minutes, and you can stop and come back. {url}",
      values: { minutes: String(lessons.minutes), title, url },
    });
  }

  if (lessons) {
    return t({
      description:
        "A message from whoever runs a small company to their team's group chat, already written. {title} is a course and {url} a link.",
      message: "Hi everyone! This one’s for us: {title}. You can stop and come back. {url}",
      values: { title, url },
    });
  }

  return t({
    description:
      "A message from whoever runs a small company to their team's group chat, already written. {title} is a conversation to practice, such as “The sofa arrived torn”, and {url} a link.",
    message:
      "Hi everyone! Try this one: {title}. It’s a short chat, and only you see how yours went. {url}",
    values: { title, url },
  });
}

function LinkSent({
  company,
  made,
  priceLine,
  sending,
}: {
  company: MyCompany;
  made: Made;
  priceLine: string | null;
  sending: Sending;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const words = useMessage(sending, made.url);
  const { copy, send } = useShare(words);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button
                icon={<CopyIcon aria-hidden="true" />}
                onClick={copy}
                size="xl"
                variant="outline"
              >
                {t("Copy")}
              </Button>
            }
          >
            <EnterButton onClick={send}>
              {t({
                description:
                  "[button] Opens a phone's own list of chats, to send a message that's already written.",
                message: "Send it to the group",
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={getCompanyPath(company.address)}
        >
          {t("Done")}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={sending.title}
    >
      <p className="bg-muted rounded-2xl p-5 leading-7 wrap-anywhere select-all">{words}</p>
      <div className="text-muted-foreground flex flex-col gap-2 text-sm">
        <p>
          {t("It works until {day}. Nobody gets in before you say yes.", {
            day: formatDate(made.endsAt, "sentence"),
          })}
        </p>
        {priceLine && <p>{priceLine}</p>}
      </div>
    </StepPage>
  );
}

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
            "{count, plural, one {# person} other {# people}}, with you: {price} a month, plus the AI you use.",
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
          // Whoever sends it doesn't come in by the link.
          people: people - 1,
          teamName: t({
            description:
              "The name a small company's one team gets when its owner sends the first link to a group chat.",
            message: "Team",
          }),
          title: sending.title,
          what: sending.what,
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
      <Parts company={company.address} sending={sending} />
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
