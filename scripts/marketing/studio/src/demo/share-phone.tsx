import { type ReactNode } from "react";

/** A demo screen lying on a share card. */
export function SharePhone({ children, className }: { children: ReactNode; className: string }) {
  return (
    <div
      className={`absolute h-[780px] w-[360px] overflow-hidden rounded-[32px] shadow-2xl ${className}`}
    >
      {children}
    </div>
  );
}
