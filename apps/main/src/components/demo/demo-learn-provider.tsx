"use client";

import { Link } from "@/i18n/navigation";
import { type LearnAdapters, LearnProvider } from "@zoonk/learn/learn-provider";
import { PreviewLink } from "@zoonk/player/preview/preview-link";
import { type ComponentProps, type ReactNode, createContext, use } from "react";

const DemoBackContext = createContext<string | null>(null);

/** A demo's links stay put, except the way back to the page that shows it. */
function DemoLink({ busy, lessonWritten, ...props }: ComponentProps<typeof PreviewLink>) {
  const back = use(DemoBackContext);

  return back && props.href === back ? (
    <Link {...props} href={back} />
  ) : (
    <PreviewLink {...props} busy={busy} lessonWritten={lessonWritten} />
  );
}

/** Nothing on a demo goes anywhere or tracks anything, except its ✕ and its way on, which lead back. */
const DEMO_ADAPTERS: LearnAdapters = {
  analytics: { track: () => null },
  linkComponent: DemoLink,
  loadCountries: () => Promise.resolve(null),
  routes: { buddy: "#", journey: "#", signUp: "/start", today: "#", upgrade: "/pricing" },
};

/** The product's screens as examples, which change nothing when pressed. `back` is the page that shows them. */
export function DemoLearnProvider({ back, children }: { back?: string; children: ReactNode }) {
  return (
    <DemoBackContext value={back ?? null}>
      <LearnProvider adapters={DEMO_ADAPTERS}>{children}</LearnProvider>
    </DemoBackContext>
  );
}
