"use client";

import { CODE_LENGTH, readTypedCode } from "@zoonk/core/schools/keys/key-code";
import {
  InputOTP,
  InputOTPGroup,
  type InputOTPProps,
  InputOTPSlot,
} from "@zoonk/ui/components/input-otp";

const PLACES = Array.from({ length: CODE_LENGTH }, (_, index) => index);
const HALF = CODE_LENGTH / 2;

type Props = Pick<InputOTPProps, "autoFocus" | "disabled"> & {
  code: string;
  isWrong: boolean;
  label: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
};

/** A code from a board, a card or a letter: `K7M-2QP`, in any case, pasted with or without its dash. */
export function LetterCode({ code, isWrong, label, onChange, onComplete, ...props }: Props) {
  return (
    <InputOTP
      aria-invalid={isWrong}
      aria-label={label}
      autoCapitalize="characters"
      autoComplete="off"
      autoCorrect="off"
      inputMode="text"
      maxLength={CODE_LENGTH}
      name="code"
      onChange={(typed) => onChange(readTypedCode(typed))}
      onComplete={(typed: string) => onComplete(readTypedCode(typed))}
      pasteTransformer={readTypedCode}
      required
      value={code}
      {...props}
    >
      <InputOTPGroup>
        {PLACES.slice(0, HALF).map((index) => (
          <InputOTPSlot aria-invalid={isWrong} index={index} key={index} />
        ))}
      </InputOTPGroup>
      <span aria-hidden="true" className="bg-foreground/30 h-0.5 w-3 shrink-0 rounded-full" />
      <InputOTPGroup>
        {PLACES.slice(HALF).map((index) => (
          <InputOTPSlot aria-invalid={isWrong} index={index} key={index} />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
