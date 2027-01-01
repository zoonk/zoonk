"use client";

import { getFaceAddress } from "@/components/look/to-face-person";
import { KnownName } from "@/components/steps/known-name";
import { joinWithLinkAction } from "@/lib/actions/start-actions";
import { type DrawnFace } from "@zoonk/core/teams/people/person-look-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { UseAnotherAccount } from "@zoonk/learner-web/components/use-another-account";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DoorPage } from "./door-page";
import { PickYourFace } from "./pick-your-face";
import { useEmailSeen } from "./use-email-seen";
import { useJoin } from "./use-join";

export function JoinForm({
  company,
  email,
  image,
  isKnown,
  otherHref,
  personName,
  title,
  token,
}: {
  company: { color: string | null; logo: string | null; name: string };
  email: string;
  /** Their account's photo. */
  image: string | null;
  /** The company has them already, so nobody is asked. */
  isKnown: boolean;
  /** This link again, for whoever logs in with their work email instead. */
  otherHref: string;
  personName: string;
  title: string;
  token: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [name, setName] = useState(personName);
  const [face, setFace] = useState<DrawnFace | null>(null);
  const { join, pending } = useJoin();
  const emailSeen = useEmailSeen();

  return (
    <DoorPage
      below={
        !isKnown && (
          <PickYourFace
            onPick={setFace}
            person={{ id: name || personName, image, name: name || personName }}
            picked={face}
          />
        )
      }
      company={company}
      field={
        !isKnown && (
          <KnownName
            accountName={personName}
            image={face ? getFaceAddress(face) : image}
            onChange={setName}
            value={name}
          />
        )
      }
      line={!isKnown && emailSeen({ company: company.name, email })}
      title={title}
    >
      {!isKnown && <UseAnotherAccount isQuiet loginHref={otherHref} />}
      <EnterButton
        busy={pending}
        disabled={!isKnown && name.trim() === ""}
        onClick={() => join(() => joinWithLinkAction(token, { face, locale, name }))}
        size="lg"
      >
        {isKnown ? t("Continue") : t("Ask to join")}
      </EnterButton>
    </DoorPage>
  );
}
