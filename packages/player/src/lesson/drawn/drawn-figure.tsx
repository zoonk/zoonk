import { cn } from "@zoonk/ui/lib/utils";
import { ActivityCanvas } from "../../activities/_components/activity-canvas";

/** The panel a drawn lesson draws on. It stays in one place from screen to screen, over the words. */
export function DrawnFigure({
  children,
  className,
  ...props
}: React.ComponentProps<typeof ActivityCanvas>) {
  return (
    <ActivityCanvas
      className={cn("w-full [@media(height<41rem)]:py-2.5 [@media(width<23.5rem)]:px-2", className)}
      {...props}
    >
      <div data-bar-anchor="">{children}</div>
    </ActivityCanvas>
  );
}
