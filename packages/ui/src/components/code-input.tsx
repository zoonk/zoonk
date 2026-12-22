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

/** The six digits of a code we emailed. */
export function CodeInput({
  invalid = false,
  ...props
}: Partial<Omit<InputOTPProps, "render">> & { invalid?: boolean }) {
  return (
    <InputOTP
      aria-invalid={invalid}
      maxLength={CODE_LENGTH}
      name="otp"
      pasteTransformer={keepDigits}
      pattern="[0-9]*"
      required
      {...props}
    >
      <InputOTPGroup>
        <InputOTPSlot aria-invalid={invalid} index={0} />
        <InputOTPSlot aria-invalid={invalid} index={1} />
        <InputOTPSlot aria-invalid={invalid} index={2} />
      </InputOTPGroup>
      <InputOTPGroup>
        <InputOTPSlot aria-invalid={invalid} index={3} />
        <InputOTPSlot aria-invalid={invalid} index={4} />
        <InputOTPSlot aria-invalid={invalid} index={5} />
      </InputOTPGroup>
    </InputOTP>
  );
}
