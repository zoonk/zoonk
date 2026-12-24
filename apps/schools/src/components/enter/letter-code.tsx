"use client";

import { CODE_LENGTH, readTypedCode } from "@zoonk/core/schools/keys/key-code";
import {
  InputOTP,
  InputOTPGroup,
  type InputOTPProps,
  InputOTPSlot,
} from "@zoonk/ui/components/input-otp";

type Props = Pick<InputOTPProps, "autoFocus" | "disabled"> & {
  code: string;
  isWrong: boolean;
  label: string;
  /** How many letters it has. A class's or a card's, unless it says. */
  length?: number;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
};

/** A code from a board, a card or a letter: `K7M-2QP`, in any case, pasted with or without its dash. */
export function LetterCode({
  code,
  isWrong,
  label,
  length = CODE_LENGTH,
  onChange,
  onComplete,
  ...props
}: Props) {
  const read = (typed: string) => readTypedCode(typed, length);
  const places = Array.from({ length }, (_, index) => index);

  return (
    <InputOTP
      aria-invalid={isWrong}
      aria-label={label}
      autoCapitalize="characters"
      autoComplete="off"
      autoCorrect="off"
      inputMode="text"
      maxLength={length}
      name="code"
      onChange={(typed) => onChange(read(typed))}
      onComplete={(typed: string) => onComplete(read(typed))}
      pasteTransformer={read}
      required
      value={code}
      {...props}
    >
      <InputOTPGroup>
        {places.slice(0, length / 2).map((index) => (
          <InputOTPSlot aria-invalid={isWrong} index={index} key={index} />
        ))}
      </InputOTPGroup>
      <span aria-hidden="true" className="bg-foreground/30 h-0.5 w-3 shrink-0 rounded-full" />
      <InputOTPGroup>
        {places.slice(length / 2).map((index) => (
          <InputOTPSlot aria-invalid={isWrong} index={index} key={index} />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
