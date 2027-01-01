import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";

const toStage = (paper: string) => `color-mix(in srgb, var(--kind-conversation) 15%, ${paper})`;

/** The conversation's ground with nothing seen through it, for what stays over words that scroll. */
export const STAGE_COLOR = toStage("var(--background)");

/** The same as the page itself, so a frame's header, body and bar are all one. */
const STAGE: CSSPropertiesWithVariables = { "--background": toStage("var(--stage-paper)") };

const PAPER: CSSPropertiesWithVariables = { "--stage-paper": "var(--background)" };

/** What's white on it again, such as a bubble or a button beside the main one. */
export const ON_STAGE: CSSPropertiesWithVariables = { "--background": "var(--stage-paper)" };

/** Under the buttons of a stage, which has no bar of its own: a phone's edge, or the page's. */
export const STAGE_END: React.CSSProperties = {
  paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))",
};

/** A whole screen about one person. `TaskFrame` goes in it. */
export function PracticeStage({ children }: { children: React.ReactNode }) {
  return (
    <div className="contents" style={PAPER}>
      <div className="contents" style={STAGE}>
        {children}
      </div>
    </div>
  );
}

/** In the middle of what's left of the screen, whatever its height. */
export function StageMiddle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn("my-auto flex flex-col items-center text-center", className)} {...props} />
  );
}
