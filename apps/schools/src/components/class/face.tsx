import { cn } from "@zoonk/ui/lib/utils";

/** A student's initials, the size its class says. Their name is always beside it. */
export function Face({ className, initials }: { className?: string; initials: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium",
        className,
      )}
      data-slot="face"
    >
      {initials}
    </span>
  );
}

const MOST_FACES = 5;

/** Several students at once, each over the last. Past a handful, the rest are a number. */
export function FaceStack({ people }: { people: readonly { initials: string; key: string }[] }) {
  const rest = people.length - MOST_FACES;

  return (
    <span aria-hidden="true" className="flex shrink-0 ps-2">
      {people.slice(0, MOST_FACES).map(({ initials, key }) => (
        <Face className="ring-background -ms-2 size-9 ring-2" initials={initials} key={key} />
      ))}
      {rest > 0 && (
        <span className="text-muted-foreground flex items-center ps-1.5 font-mono text-xs">
          {`+${rest}`}
        </span>
      )}
    </span>
  );
}

/** Which of a class's students something is about, as faces, with their names for screen readers. */
export function StudentFaces({
  personIds,
  students,
}: {
  personIds: readonly string[];
  students: readonly { name: { initials: string; short: string }; personId: string }[];
}) {
  const people = students.filter(({ personId }) => personIds.includes(personId));

  return (
    <>
      <FaceStack
        people={people.map(({ name, personId }) => ({ initials: name.initials, key: personId }))}
      />
      <span className="sr-only">{people.map(({ name }) => name.short).join(", ")}</span>
    </>
  );
}
