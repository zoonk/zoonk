import { cn } from "@zoonk/ui/lib/utils";
import { initialsOf } from "../../lib/person-initials";

/**
 * Someone's photo, or their initials, on a page that runs no script: `PersonAvatar` waits for one to
 * swap the initials for the photo. Their name sits beside it, so a screen reader skips it.
 */
export function PersonPhoto({
  className,
  name,
  photo,
}: {
  className?: string;
  name: string;
  photo: string | null;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted text-muted-foreground after:border-border @container-size relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full font-medium after:absolute after:inset-0 after:rounded-full after:border",
        className,
      )}
      data-slot="person-photo"
    >
      {photo ? (
        // oxlint-disable-next-line next/no-img-element -- The packages have no image service; a photo is stored small.
        <img alt="" className="size-full object-cover" src={photo} />
      ) : (
        <span className="text-[36cqw] leading-none">{initialsOf(name)}</span>
      )}
    </span>
  );
}
