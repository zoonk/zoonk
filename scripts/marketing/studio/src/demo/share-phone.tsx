import { type ReactNode } from "react";

const FRAME_CLASS = "absolute h-[780px] w-[360px] overflow-hidden rounded-[32px] shadow-2xl";

export function SharePhone({ children, className }: { children: ReactNode; className: string }) {
  return <div className={`${FRAME_CLASS} ${className}`}>{children}</div>;
}
