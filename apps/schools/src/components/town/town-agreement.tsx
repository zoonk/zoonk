"use client";

import { TextField } from "@/components/app/text-field";
import { acceptTownAgreementAction } from "@/lib/town-actions";
import { useChange } from "@/lib/use-change";
import { AGREEMENT_VERSION } from "@zoonk/core/schools/schools/agreement-version";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { FieldGroup } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_LENGTH = 80;

/** Somebody in the office with the authority says yes for the town and every school in it. */
export function TownAgreement({
  children,
  name: ownName,
  schoolId,
}: {
  /** The agreement's own words. */
  children: React.ReactNode;
  name: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const id = useId();
  const { change, pending } = useChange();
  const [name, setName] = useState(ownName);
  const [job, setJob] = useState("");

  return (
    <>
      {children}
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          change(
            () =>
              acceptTownAgreementAction({
                acceptedAs: job,
                name,
                schoolId,
                version: AGREEMENT_VERSION,
              }),
            { onDone: () => router.push("/today") },
          );
        }}
      >
        <FieldGroup>
          <TextField
            autoComplete="name"
            label={t("Full name")}
            maxLength={MAX_LENGTH}
            onChange={setName}
            required
            value={name}
          />
          <TextField
            autoComplete="organization-title"
            label={t("Your job")}
            maxLength={MAX_LENGTH}
            onChange={setJob}
            required
            value={job}
          />
        </FieldGroup>
      </form>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            disabled={!name.trim() || !job.trim()}
            enter="host"
            form={id}
            type="submit"
          >
            {t("I agree")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
