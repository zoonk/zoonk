import { BigQuantity } from "@zoonk/ui/components/big-quantity";

/** A share over its meter: the number alone, with what it measures (`said`) for screen readers. */
export function ShareReadout({ said, share }: { said: string; share: string }) {
  return (
    <>
      <span aria-hidden="true">
        <BigQuantity>{share}</BigQuantity>
      </span>
      <span className="sr-only">{said}</span>
    </>
  );
}
