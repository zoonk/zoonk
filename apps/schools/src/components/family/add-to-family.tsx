"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { NameFields } from "@/components/people/name-fields";
import { useRelationName } from "@/components/people/role-name";
import { askForAdultAction, askNewContactAction, passNewContactAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { CodeBoxes, useCodeProblems } from "./family-code";

const RELATIONS = [
  "mother",
  "father",
  "grandmother",
  "grandfather",
  "aunt",
  "uncle",
  "guardian",
] as const;

/** A new phone or address: typed, then proved with the code that arrives there. */
export function AddContact({ onClose, personId }: { onClose: () => void; personId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const field = useId();
  const [address, setAddress] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<"failed" | "gone" | "wrong" | null>(null);
  const [isAsking, startAsking] = useTransition();
  // Its own, so the boxes open ready for typing while the ask that opened them ends.
  const [isPassing, startPassing] = useTransition();
  const problems = useCodeProblems();
  const to = { address, personId };
  // Six digits go by themselves, so nothing there asks to be pressed.
  const isTypingCode = sentTo !== null && problem !== "gone";
  const askWords = sentTo ? t("Send a new code") : t("Send me a code");

  const ask = () =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askNewContactAction(to));

      if (data?.status === "sent") {
        setSentTo(data.sentTo);
        setProblem(null);
        return;
      }

      const words: Partial<Record<string, string>> = {
        cantReach: t("We can’t send a code there yet. Ask the school’s office to add it."),
        tooMany: t("Too many tries today. Try again tomorrow."),
        unreadable: t("Write an email address, or a phone with its area code."),
      };

      showErrorToast(words[data?.status ?? ""] ?? t("That didn’t work. Try again."));
    });

  const pass = (code: string) =>
    startPassing(async () => {
      const { data } = await safeAsync(() => passNewContactAction({ ...to, code }));

      if (data?.status === "ready") {
        onClose();
        router.refresh();
      } else {
        setProblem(data?.status === "gone" || data?.status === "wrong" ? data.status : "failed");
      }
    });

  return (
    <FormSheet
      action={isTypingCode ? null : askWords}
      busy={isAsking || isPassing}
      canSave={address.trim() !== ""}
      onClose={onClose}
      onSubmit={ask}
      title={
        sentTo
          ? t("Type the code we sent to {address}", { address: sentTo })
          : t("Add a way to reach you")
      }
    >
      {isTypingCode && (
        <>
          <CodeBoxes busy={isPassing} onTyped={pass} problem={problem} />
          <Button
            busy={isAsking}
            className="self-start"
            edge="start"
            onClick={ask}
            type="button"
            variant="ghost"
          >
            {t("Send a new code")}
          </Button>
        </>
      )}
      {sentTo && problem === "gone" && (
        <p className="text-destructive-text text-base" role="status">
          {problems.gone}
        </p>
      )}
      {!sentTo && (
        <Field>
          <FieldLabel htmlFor={field}>{t("Email or phone")}</FieldLabel>
          <Input
            autoComplete="email"
            autoFocus
            id={field}
            onChange={(event) => setAddress(event.target.value)}
            value={address}
          />
        </Field>
      )}
    </FormSheet>
  );
}

/** Someone the office says yes to first. */
export function AddAdult({ onClose, personId }: { onClose: () => void; personId: string }) {
  const t = useExtracted();
  const nameRelation = useRelationName();
  const is = useId();
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [relation, setRelation] = useState<string>("grandmother");

  const { change, pending } = useChange({
    tooMany: t("The office still has to answer what you asked before."),
  });

  return (
    <FormSheet
      action={t("Ask the office")}
      busy={pending}
      canSave={givenName.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => askForAdultAction({ ask: { familyName, givenName, relation }, personId }), {
          onDone: onClose,
        })
      }
      title={t("Someone else who can pick them up")}
    >
      <div className="grid grid-cols-2 gap-3">
        <NameFields
          autoFocus
          family={{ onChange: setFamilyName, value: familyName }}
          given={{ onChange: setGivenName, value: givenName }}
        />
      </div>
      <Field>
        <FieldLabel htmlFor={is}>{t("Who they are to the child")}</FieldLabel>
        <NativeSelect
          id={is}
          onChange={(event) => setRelation(event.target.value)}
          value={relation}
        >
          {RELATIONS.map((one) => (
            <NativeSelectOption key={one} value={one}>
              {nameRelation(one)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </FormSheet>
  );
}
