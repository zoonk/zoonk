"use client";

import { CLAIM_CODE_LENGTH } from "@zoonk/core/brands/pages/claim-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { CodeInput } from "@zoonk/ui/components/code-input";
import { useExtracted } from "next-intl";
import { useState } from "react";

export function breakAnywhere(address: React.ReactNode) {
  return <span className="wrap-anywhere">{address}</span>;
}

export function CodeForm({
  back,
  busy,
  error,
  onCode,
  owner,
}: {
  /** A way back of its own, where the screen has none. */
  back?: React.ReactNode;
  busy: boolean;
  error: React.ReactNode;
  onCode: (code: string) => void;
  owner: React.ReactNode;
}) {
  const t = useExtracted();
  const [code, setCode] = useState("");

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onCode(code);
      }}
    >
      <CodeInput
        aria-label={t("Code from the email")}
        autoFocus
        length={CLAIM_CODE_LENGTH}
        onChange={setCode}
        onComplete={onCode}
        readOnly={busy}
        value={code}
      />
      {owner}
      <EnterButton
        busy={busy}
        className="w-full"
        disabled={code.length !== CLAIM_CODE_LENGTH}
        enter="host"
        size="lg"
        type="submit"
      >
        {t("Continue")}
      </EnterButton>
      {error}
      {back}
    </form>
  );
}
