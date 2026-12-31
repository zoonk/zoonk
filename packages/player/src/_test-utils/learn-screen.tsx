import { LearnProvider } from "@zoonk/learn/learn-provider";
import { vi } from "vitest";
import { render } from "./render";

export const LEARN_ADAPTERS: React.ComponentProps<typeof LearnProvider>["adapters"] = {
  analytics: { track: vi.fn() },
  linkComponent: ({
    children,
    href,
    lessonWritten: _lessonWritten,
    onNavigate: _onNavigate,
    prefetch: _prefetch,
    scroll: _scroll,
    ...props
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  loadCountries: async () => [],
  routes: {
    buddy: "/buddy",
    learn: "/learn",
    practice: "/practice",
    signUp: "/login",
    stages: "/plan",
    upgrade: "/plus",
  },
};

/** A screen of `@zoonk/learn` with the adapters an app gives it. */
export function renderLearnScreen(screen: React.ReactNode) {
  return render(<LearnProvider adapters={LEARN_ADAPTERS}>{screen}</LearnProvider>);
}
