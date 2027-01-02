"use client";

import { HomeShell } from "@zoonk/learn/home/home-shell";
import { type ComponentProps, createContext, use, useEffect, useEffectEvent } from "react";
import { useRouter } from "../i18n/navigation";
import { LazyHomeClient } from "./lazy-home-client";

type HomeProps = ComponentProps<typeof LazyHomeClient>;
type HomeRead = Omit<HomeProps, "banner" | "picked">;

const HomeReadContext = createContext<HomeRead | null>(null);

/** What Learn shows at any of its addresses; each page brings only what its own one adds. */
export function HomeReadProvider({ children, ...read }: HomeRead & { children: React.ReactNode }) {
  return <HomeReadContext value={read}>{children}</HomeReadContext>;
}

/** The browser can keep a read from before the plan was built, or of another goal, beside a newer page. */
function HomeReadAgain() {
  const router = useRouter();
  const refresh = useEffectEvent(() => router.refresh());

  useEffect(() => {
    refresh();
  }, []);

  return <HomeShell />;
}

export function HomeFromRead({
  goalId,
  ...props
}: Pick<HomeProps, "banner" | "picked"> & { goalId: string }) {
  const read = use(HomeReadContext);

  return read?.data.learn.goal.id === goalId ? (
    <LazyHomeClient {...read} {...props} key={goalId} />
  ) : (
    <HomeReadAgain />
  );
}
