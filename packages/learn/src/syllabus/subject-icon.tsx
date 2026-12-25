import { LibraryBigIcon } from "lucide-react";

const IMAGE_SIZE = 44;

export function SubjectIcon({ imageUrl }: { imageUrl: string | null }) {
  if (!imageUrl) {
    return (
      <span
        aria-hidden="true"
        className="bg-muted text-muted-foreground flex size-11 shrink-0 items-center justify-center rounded-xl [&>svg]:size-1/2"
        data-slot="subject-icon"
      >
        <LibraryBigIcon />
      </span>
    );
  }

  return (
    // oxlint-disable-next-line next/no-img-element -- @zoonk/learn doesn't depend on next/image; course icons are small stored webp files.
    <img
      alt=""
      aria-hidden="true"
      className="size-11 shrink-0 rounded-xl bg-white object-cover outline-1 -outline-offset-1 outline-black/5 dark:outline-white/10"
      data-slot="subject-icon"
      decoding="async"
      height={IMAGE_SIZE}
      src={imageUrl}
      width={IMAGE_SIZE}
    />
  );
}
