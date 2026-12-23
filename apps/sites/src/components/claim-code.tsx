"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@zoonk/ui/components/input-otp";
import { useExtracted } from "next-intl";
import { useState } from "react";

const CODE_LENGTH = 8;
const CODE_PLACES = Array.from({ length: CODE_LENGTH }, (_, index) => index);

export function breakAnywhere(address: React.ReactNode) {
  return <span className="wrap-anywhere">{address}</span>;
}

export function CodeForm({
  back,
  busy,
  error,
  onCode,
}: {
  back: React.ReactNode;
  busy: boolean;
  error: React.ReactNode;
  onCode: (code: string) => void;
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
      <InputOTP
        aria-label={t("Code from the email")}
        autoFocus
        inputMode="numeric"
        maxLength={CODE_LENGTH}
        onChange={setCode}
        onComplete={onCode}
        readOnly={busy}
        value={code}
      >
        <InputOTPGroup>
          {CODE_PLACES.map((index) => (
            <InputOTPSlot index={index} key={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <EnterButton
        busy={busy}
        className="w-full"
        disabled={code.length !== CODE_LENGTH}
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
