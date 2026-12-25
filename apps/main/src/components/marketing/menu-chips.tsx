import { Link } from "@zoonk/learner-web/i18n/navigation";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";

type MenuChip = { current: boolean; href: ComponentProps<typeof Link>["href"]; name: string };

/** The pages a menu lists by name alone, under the ones it pictures. */
export function MenuChips({
  className,
  label,
  links,
}: {
  className?: string;
  label?: string;
  links: readonly MenuChip[];
}) {
  return (
    <div
      aria-label={label}
      className={cn("st-chips", className)}
      role={label ? "group" : undefined}
    >
      {links.map((link) => (
        <Link
          aria-current={link.current ? "page" : undefined}
          className="st-chip"
          href={link.href}
          key={link.name}
        >
          {link.name}
        </Link>
      ))}
    </div>
  );
}
