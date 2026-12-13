import { LearnProvider } from "@zoonk/learn/learn-provider";
import { vi } from "vitest";
import { render } from "./render";

/** A screen of `@zoonk/learn` with the adapters an app gives it. */
export function renderLearnScreen(screen: React.ReactNode) {
  return render(
    <LearnProvider
      adapters={{
        analytics: { track: vi.fn() },
        linkComponent: ({ children, href, ...props }) => (
          <a href={href} {...props}>
            {children}
          </a>
        ),
        loadCountries: async () => [],
        routes: {
          buddy: "/buddy",
          journey: "/plan",
          signUp: "/login",
          speaking: "/speaking",
          today: "/today",
          upgrade: "/plus",
        },
      }}
    >
      {screen}
    </LearnProvider>,
  );
}
