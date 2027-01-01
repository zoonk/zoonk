import { PracticeBubble, PracticeFace } from "@/components/look/practice-face";
import { type PracticePerson } from "@zoonk/core/practice/practice-person";
import { getGround } from "@zoonk/learn/_components/ground";
import { PageTitle } from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";

const FACE = 168;

/** The head of a practice's page: who it is, what they say first and who they are to whoever answers. */
export function PersonCard({
  person,
  says,
  starts,
}: {
  person: PracticePerson;
  says: string;
  starts: "annoyed" | "listening";
}) {
  const ground = getGround("conversation");

  return (
    <header
      className={cn(
        "flex flex-col items-center justify-center gap-6 self-start rounded-xl px-6 py-10 text-center",
        ground.className,
      )}
      style={{ flex: "1 1 19rem", maxWidth: "min(100%, 26rem)" }}
    >
      <PracticeBubble className="text-base">{says}</PracticeBubble>
      <PracticeFace mood={starts} person={person} size={FACE} />
      <div className="flex flex-col gap-1">
        <PageTitle>{getFirstName(person.name)}</PageTitle>
        <p className="text-muted-foreground text-sm first-letter:uppercase">{person.relation}</p>
      </div>
    </header>
  );
}

/** The person beside everything about them, or over it where there's no room for both. */
export function PersonColumns({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap justify-center gap-x-12 gap-y-8">{children}</div>;
}

export function PersonFacts({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-8" style={{ flex: "2 1 22rem" }}>
      {children}
    </div>
  );
}
