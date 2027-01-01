import { PracticeBubble, PracticeFace } from "@/components/look/practice-face";
import { type PracticePerson } from "@zoonk/core/practice/practice-person";
import { getGround } from "@zoonk/learn/_components/ground";
import { PageTitle } from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";

const FACE = 168;
/** Beside the script, which is what somebody came to read. */
const SMALL_FACE = 120;

/** Somebody to practice with: what they say first, who it is and who they are to whoever answers. */
export function PersonCard({
  children,
  isPart = false,
  isSmall = false,
  onSays,
  person,
  says,
  starts,
}: {
  /** What can be done with them, under who they are. */
  children?: React.ReactNode;
  /** On a page with a title of its own. */
  isPart?: boolean;
  isSmall?: boolean;
  /** Opens what they say first, for whoever may change it. */
  onSays?: () => void;
  person: PracticePerson;
  says: string;
  starts: "annoyed" | "listening";
}) {
  const ground = getGround("conversation");
  const name = getFirstName(person.name);

  return (
    <header
      className={cn(
        "flex flex-col items-center justify-center self-start rounded-xl px-6 text-center",
        isSmall ? "gap-4 py-6" : "gap-6 py-10",
        ground.className,
      )}
      style={{ flex: "1 1 19rem", maxWidth: "min(100%, 26rem)" }}
    >
      <PracticeBubble className="text-base" onClick={onSays}>
        {says}
      </PracticeBubble>
      <PracticeFace mood={starts} person={person} size={isSmall ? SMALL_FACE : FACE} />
      <div className="flex flex-col gap-1">
        {isPart ? (
          <h2 className="text-2xl font-semibold tracking-tight">{name}</h2>
        ) : (
          <PageTitle>{name}</PageTitle>
        )}
        <p className="text-muted-foreground text-sm first-letter:uppercase">{person.relation}</p>
      </div>
      {children}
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
