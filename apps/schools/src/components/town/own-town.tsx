"use client";

import { answerTownAction, leaveTownAction } from "@/lib/town-actions";
import { useChange } from "@/lib/use-change";
import { type SeenTown } from "@zoonk/core/schools/town/see-town";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SureButton } from "../app/sure-button";

/** What a town's office reads of a school, and what it never does: the same as its role has in core. */
function WhatTownSees() {
  const t = useExtracted();

  const seen = [
    t("How many students come each day, in each class"),
    t("Results, and the tests the town gives"),
    t("The names of your team and your students"),
  ];

  const unseen = [t("Messages, health, or who may pick up a child")];

  return (
    <ul className="flex flex-col gap-2.5 text-sm">
      {seen.map((one) => (
        <li className="flex items-start gap-3" key={one}>
          <CheckIcon aria-hidden="true" className="text-success size-5 shrink-0" />
          {one}
        </li>
      ))}
      {unseen.map((one) => (
        <li className="flex items-start gap-3" key={one}>
          <XIcon
            aria-label={t({
              description: "Before what a town's office can't see.",
              message: "Never:",
            })}
            className="text-muted-foreground size-5 shrink-0"
            role="img"
          />
          {one}
        </li>
      ))}
    </ul>
  );
}

/** A town that asked: a yes waits for its office to let the school in, and no is the last it hears. */
function TownAsk({
  ask: { askedByName, saidNo, saidYes, townId, townName },
  paysByCard,
  schoolId,
}: {
  ask: SeenTown["asks"][number];
  paysByCard: boolean;
  schoolId: string;
}) {
  const t = useExtracted();

  const { change, pending } = useChange({
    answered: t("{town} isn’t asking anymore.", { town: townName }),
    inAnotherTown: t("Your school is with another town already. Leave it first."),
    notYours: t("Only someone who runs the school for good can answer."),
  });

  const answer = (isYes: boolean) =>
    change(() => answerTownAction({ isYes, schoolId, townId }), {
      onDone: () => {
        if (isYes) {
          showSuccessToast(t("We told {town}", { town: townName }));
        }
      },
    });

  if (saidYes) {
    return (
      <section className="flex flex-col items-start gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">
          {t("Waiting for {town} to let you in", { town: townName })}
        </h2>
        <Button disabled={pending} onClick={() => answer(false)} type="button" variant="outline">
          {t({
            description:
              "[button] A school that said yes to a town changes its answer to no before the town let it in.",
            message: "We’re not one of theirs",
          })}
        </Button>
      </section>
    );
  }

  if (saidNo) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          {t("{town} doesn’t see your school and can’t ask again.", { town: townName })}
        </p>
        <Button disabled={pending} onClick={() => answer(true)} type="button" variant="outline">
          {t({
            description: "[button] A school that said no to its town says yes after all.",
            message: "Say yes",
          })}
        </Button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">
          {t("Is your school part of {town}?", { town: townName })}
        </h2>
        <p className="text-muted-foreground text-sm">
          {t({
            description: "Under a town's question to a school: who in its office sent it.",
            message: "{name} asked",
            values: { name: askedByName },
          })}
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">
          {t({
            description: "Before what a town's office sees of a school.",
            message: "They’ll see",
          })}
        </h3>
        <WhatTownSees />
      </div>
      {paysByCard && (
        <p className="text-sm">{t("You keep paying by card until you stop it in your plan.")}</p>
      )}
      <div className="flex gap-2">
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One of two answers to a question, a section of the page. */}
        <Button busy={pending} onClick={() => answer(true)} size="xl" type="button">
          {t({
            description: "[pass-option] Yes, this school is one of the town's.",
            message: "Yes",
          })}
        </Button>
        <Button
          disabled={pending}
          onClick={() => answer(false)}
          size="xl"
          type="button"
          variant="outline"
        >
          {t({
            description: "[pass-option] No, this school isn't one of the town's.",
            message: "No",
          })}
        </Button>
      </div>
    </section>
  );
}

/** The town it's in, what it sees and the way out. */
function InTown({ schoolId, town }: { schoolId: string; town: NonNullable<SeenTown["town"]> }) {
  const t = useExtracted();

  const { change, pending } = useChange({
    notYours: t("Only someone who runs the school for good can answer."),
  });

  const { afterwards, confirms, id: townId, name } = town;

  const loses = [
    t("{town} stops seeing your school.", { town: name }),
    afterwards === "days" && t("You have 30 days to pick your own plan."),
    afterwards === "none" && t("Your classes stop until you pick your own plan."),
    confirms && t("Your students can’t log in until you sign for their records and we check."),
  ].filter(Boolean);

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-2xl font-semibold tracking-tight text-balance">{name}</h2>
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">
          {t({ description: "Before what a town's office sees of a school.", message: "They see" })}
        </h3>
        <WhatTownSees />
      </div>
      <SureButton
        busy={pending}
        className="self-start"
        edge="start"
        description={loses.join(" ")}
        onSure={(close) => change(() => leaveTownAction({ schoolId, townId }), { onDone: close })}
        title={t("Leave {town}?", { town: name })}
        variant="ghost"
      >
        {t({ description: "A school leaves its town.", message: "Leave this town" })}
      </SureButton>
    </section>
  );
}

/** Whether a school is with a town, for whoever leads it to say. */
export function OwnTown({ schoolId, seen }: { schoolId: string; seen: SeenTown }) {
  const { asks, paysByCard, town } = seen;

  return (
    <div className="flex flex-col gap-10">
      {town && <InTown schoolId={schoolId} town={town} />}
      {!town &&
        asks.map((ask) => (
          <TownAsk ask={ask} key={ask.townId} paysByCard={paysByCard} schoolId={schoolId} />
        ))}
    </div>
  );
}
