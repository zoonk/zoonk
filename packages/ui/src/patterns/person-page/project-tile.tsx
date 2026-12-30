import { cn } from "@zoonk/ui/lib/utils";
import { ProjectPicture } from "./project-picture";

/** The link or the button around a tile's content, which each app draws with its own. */
export const PROJECT_TILE_CLASS =
  "group press focus-visible:ring-ring/50 flex w-full min-w-0 flex-col gap-3 rounded-xl text-left outline-none [--press-scale:0.99] focus-visible:ring-[3px]";

/** What somebody made: its title and one line, under its picture when it has one. */
export function ProjectTileContent({
  isMain,
  isMuted = false,
  project: { imageUrl, line, title },
  sizes,
}: {
  isMain?: boolean;
  /** One that others don't see, on one's own page. */
  isMuted?: boolean;
  project: { imageUrl: string | null; line: string | null; title: string };
  sizes: string;
}) {
  return (
    <>
      <ProjectPicture
        className={cn(isMuted && "opacity-50")}
        imageUrl={imageUrl}
        isMain={isMain}
        sizes={sizes}
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span
          className={cn(
            "text-[0.9375rem] leading-snug font-semibold tracking-tight wrap-anywhere decoration-1 underline-offset-4 group-hover:underline",
            isMuted && "text-muted-foreground",
          )}
        >
          {title}
        </span>
        {line && <span className="text-muted-foreground text-compact text-pretty">{line}</span>}
      </span>
    </>
  );
}
