import { type LucideIcon } from "lucide-react";

export function CardLinks({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <nav aria-label={label} className="not-prose my-10">
      <ul className="grid grid-cols-2 gap-3">{children}</ul>
    </nav>
  );
}

export function CardLink({
  children,
  href,
  icon: Icon,
}: {
  children: React.ReactNode;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <li className="flex">
      <a
        className="press flex w-full items-center gap-3 rounded-2xl bg-(--st-fill) p-5 font-semibold tracking-tight transition-colors outline-none hover:bg-(--st-fill2) focus-visible:ring-2 focus-visible:ring-(--st-accent)"
        href={href}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0 text-(--st-accent)" />
        {children}
      </a>
    </li>
  );
}
