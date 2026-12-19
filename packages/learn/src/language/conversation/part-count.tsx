"use client";

import { useCountOf } from "../../_utils/count-of";

export function PartCount({ done, total }: { done: number; total: number }) {
  const count = useCountOf();

  return (
    <>
      <span className="sr-only">{count(done, total)}</span>
      <span aria-hidden="true" className="font-sans tabular-nums">{`${done}/${total}`}</span>
    </>
  );
}
