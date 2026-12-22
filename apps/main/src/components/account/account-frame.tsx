import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { cn } from "@zoonk/ui/lib/utils";

/** A page about one decision a signed-in person makes: Zoonk's mark, whose account it is, the question. */
export function AccountFrame({
  children,
  className,
  person,
}: {
  children: React.ReactNode;
  className?: string;
  person: { image?: string | null; name: string } | null;
}) {
  return (
    <div className="flex min-h-dvh flex-col p-5">
      <header className="flex min-h-8 items-center justify-between">
        <ZoonkLogo className="size-7" />
        {person && <PersonAvatar person={person} size="default" />}
      </header>
      <main className={cn("mx-auto my-auto flex w-full max-w-sm flex-col gap-7 py-10", className)}>
        {children}
      </main>
    </div>
  );
}
