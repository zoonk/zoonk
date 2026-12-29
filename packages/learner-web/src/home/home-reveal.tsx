"use client";

import { LazyGoalReveal } from "../frame/lazy-goal-reveal";
import { useRouter } from "../i18n/navigation";

export function TodayReveal({
  banner,
  ...props
}: Omit<React.ComponentProps<typeof LazyGoalReveal>, "header" | "titled" | "toToday"> & {
  banner: React.ReactNode;
}) {
  const router = useRouter();

  return <LazyGoalReveal {...props} header={banner} toToday={() => router.refresh()} />;
}
