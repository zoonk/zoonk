"use client";

import { type BrandRole } from "@zoonk/core/brands/team/roles";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useBrandAction } from "../use-brand-action";
import { ROLES, useRoleWords } from "./role-words";

const EXAMPLE = "leo@example.com";

/** Whoever is invited joins the list above. Inviting an owner opens zoonk.com for a passkey. */
export function InviteForm() {
  const t = useExtracted();
  const roles = useRoleWords();
  const canId = useId();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<BrandRole>("member");
  const { pending, run } = useBrandAction();

  return (
    <PageSection>
      <PageSectionTitle>{t("Invite someone")}</PageSectionTitle>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();

          run(
            role === "owner"
              ? { input: { email }, kind: "inviteOwner" }
              : { input: { email, role }, kind: "inviteMember" },
            { onDone: () => setEmail("") },
          );
        }}
      >
        <Input
          aria-label={t("Email")}
          autoComplete="off"
          onChange={(event) => setEmail(event.target.value)}
          placeholder={EXAMPLE}
          required
          type="email"
          value={email}
        />
        <div className="flex items-center gap-3">
          <NativeSelect
            aria-describedby={canId}
            aria-label={t({
              description:
                "Names the choice of what someone may do on a company's team: member, admin or owner. Not a job.",
              message: "Role",
            })}
            onChange={(event) =>
              setRole(ROLES.find((name) => name === event.target.value) ?? "member")
            }
            value={role}
          >
            {ROLES.map((name) => (
              <NativeSelectOption key={name} value={name}>
                {roles[name].name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <p className="text-muted-foreground min-w-0 flex-1 text-sm" id={canId}>
            {roles[role].can}
          </p>
          <Button busy={pending} disabled={!email} type="submit" variant="outline">
            {t("Invite")}
          </Button>
        </div>
      </form>
    </PageSection>
  );
}
