"use client";

import { useRouter } from "@/i18n/navigation";
import { LazyGoalReveal } from "../_components/lazy-goal-reveal";

export function TodayReveal({
  banner,
  ...props
}: Omit<React.ComponentProps<typeof LazyGoalReveal>, "header" | "titled" | "toToday"> & {
  banner: React.ReactNode;
}) {
  const router = useRouter();

  return <LazyGoalReveal {...props} header={banner} toToday={() => router.refresh()} />;
}
