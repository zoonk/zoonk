"use client";

import { CLAIM_CODE_LENGTH } from "@zoonk/core/brands/pages/claim-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { CodeInput } from "@zoonk/ui/components/code-input";
import { useExtracted } from "next-intl";
import { useState } from "react";

export function breakAnywhere(address: React.ReactNode) {
  return <span className="wrap-anywhere">{address}</span>;
}

/** The code typed for the email sent last: one typed for an earlier email is spent. */
export function useTypedCode(sentId: string | null) {
  const [typed, setTyped] = useState({ code: "", sentId });

  return {
    code: typed.sentId === sentId ? typed.code : "",
    onChange: (code: string) => setTyped({ code, sentId }),
  };
}

/** Sends the code typed in the form with this `id`, whose last digit also sends it by itself. */
export function SendCode({
  className,
  code,
  ...props
}: Pick<React.ComponentProps<typeof EnterButton>, "busy" | "className" | "form"> & {
  code: string;
}) {
  const t = useExtracted();

  return (
    <EnterButton
      className={className}
      disabled={code.length !== CLAIM_CODE_LENGTH}
      enter="host"
      size="lg"
      type="submit"
      {...props}
    >
      {t("Continue")}
    </EnterButton>
  );
}

export function CodeForm({
  busy,
  children,
  code,
  id,
  onChange,
  onCode,
}: {
  busy: boolean;
  /** Under the code. */
  children?: React.ReactNode;
  code: string;
  id: string;
  onChange: (code: string) => void;
  onCode: (code: string) => void;
}) {
  const t = useExtracted();

  return (
    <form
      className="flex flex-col gap-4"
      id={id}
      onSubmit={(event) => {
        event.preventDefault();
        onCode(code);
      }}
    >
      <CodeInput
        aria-label={t("Code from the email")}
        autoFocus
        length={CLAIM_CODE_LENGTH}
        onChange={onChange}
        onComplete={onCode}
        readOnly={busy}
        value={code}
      />
      {children}
    </form>
  );
}
