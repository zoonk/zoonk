"use client";

import {
  InputOTP,
  InputOTPGroup,
  type InputOTPProps,
  InputOTPSlot,
} from "@zoonk/ui/components/input-otp";

export const CODE_LENGTH = 6;

function keepDigits(text: string) {
  return text.replaceAll(/\D/gu, "");
}

/** The digits of a code we emailed, in two halves: a sign-in's six unless `length` says otherwise. */
export function CodeInput({
  invalid = false,
  length = CODE_LENGTH,
  ...props
}: Partial<Omit<InputOTPProps, "maxLength" | "render">> & { invalid?: boolean; length?: number }) {
  const places = Array.from({ length }, (_, index) => index);
  const half = length / 2;

  return (
    <InputOTP
      aria-invalid={invalid}
      maxLength={length}
      name="otp"
      pasteTransformer={keepDigits}
      pattern="[0-9]*"
      required
      {...props}
    >
      <InputOTPGroup>
        {places.slice(0, half).map((index) => (
          <InputOTPSlot aria-invalid={invalid} index={index} key={index} />
        ))}
      </InputOTPGroup>
      <InputOTPGroup>
        {places.slice(half).map((index) => (
          <InputOTPSlot aria-invalid={invalid} index={index} key={index} />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
