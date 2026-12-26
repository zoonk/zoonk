import { type ReactNode } from "react";

const FRAME_CLASS = "absolute h-[780px] w-[360px] overflow-hidden rounded-[32px] shadow-2xl";

/** For a screen of the app's own frame, which draws a phone's bars only in a phone's window. */
export function SharePhoneScreen({
  className,
  locale,
  screen,
}: {
  className: string;
  locale: string;
  screen: string;
}) {
  return (
    <iframe
      className={`${FRAME_CLASS} ${className}`}
      sandbox="allow-same-origin"
      src={`/${locale}/demo/${screen}`}
      title={screen}
    />
  );
}

export function SharePhone({ children, className }: { children: ReactNode; className: string }) {
  return <div className={`${FRAME_CLASS} ${className}`}>{children}</div>;
}
