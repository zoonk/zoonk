import { BusyContent, FORWARD_ICON, buttonVariants } from "@zoonk/ui/components/button";
import { LearnLink } from "../learn-link";

export function PageSectionLink({ children, href }: { children: React.ReactNode; href: string }) {
  return (
    <LearnLink
      className={buttonVariants({ edge: "end", size: "sm", variant: "ghost" })}
      href={href}
    >
      <BusyContent {...FORWARD_ICON}>{children}</BusyContent>
    </LearnLink>
  );
}
