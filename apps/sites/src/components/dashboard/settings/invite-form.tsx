"use client";

import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { type BrandRole } from "@zoonk/core/brands/team/roles";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useProtectedAction } from "../use-protected-action";
import { ROLES, useRoleWords } from "./role-words";

const EXAMPLE = "leo@example.com";

/** An invitation goes out once the owner approves it with a passkey. */
export function InviteForm() {
  const t = useExtracted();
  const roles = useRoleWords();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<BrandRole>("member");
  const { ask, pending } = useProtectedAction();

  return (
    <PageSection>
      <PageSectionTitle>{t("Invite someone")}</PageSectionTitle>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          ask(() => requestProtectedAction({ input: { email, role }, kind: "inviteMember" }));
        }}
      >
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label={t("Email")}
            autoComplete="off"
            className="min-w-48 flex-1"
            onChange={(event) => setEmail(event.target.value)}
            placeholder={EXAMPLE}
            required
            type="email"
            value={email}
          />
          <NativeSelect
            aria-label={t("Role")}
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
          <Button busy={pending} disabled={!email} type="submit" variant="outline">
            {t("Invite")}
          </Button>
        </div>
        <p className="text-muted-foreground text-sm">{roles[role].can}</p>
      </form>
    </PageSection>
  );
}
