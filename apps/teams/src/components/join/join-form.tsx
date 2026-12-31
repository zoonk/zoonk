"use client";

import { KnownName } from "@/components/steps/known-name";
import { joinWithLinkAction } from "@/lib/actions/start-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DoorPage } from "./door-page";
import { useEmailSeen } from "./use-email-seen";
import { useJoin } from "./use-join";

export function JoinForm({
  company,
  email,
  isKnown,
  personName,
  title,
  token,
}: {
  company: { color: string | null; logo: string | null; name: string };
  email: string;
  /** The company has them already, so nobody is asked. */
  isKnown: boolean;
  personName: string;
  title: string;
  token: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [name, setName] = useState(personName);
  const { join, pending } = useJoin();
  const emailSeen = useEmailSeen();

  return (
    <DoorPage
      company={company}
      field={!isKnown && <KnownName accountName={personName} onChange={setName} value={name} />}
      line={!isKnown && emailSeen({ company: company.name, email })}
      title={title}
    >
      <EnterButton
        busy={pending}
        disabled={!isKnown && name.trim() === ""}
        onClick={() => join(() => joinWithLinkAction(token, { locale, name }))}
        size="lg"
      >
        {isKnown ? t("Continue") : t("Ask to join")}
      </EnterButton>
    </DoorPage>
  );
}
