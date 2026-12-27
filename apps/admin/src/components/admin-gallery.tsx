import { Link } from "@/components/link";
import { PICTURE_SHAPE_CLASS, type PictureShape } from "@/components/media-preview";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type Route } from "next";

const GALLERY_CLASS =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6";

const SKELETON_CARDS = 12;

/** Pictures are compared by looking, so they are laid out as a gallery, not as rows. */
export function AdminGallery({ children }: { children: React.ReactNode }) {
  return <ul className={GALLERY_CLASS}>{children}</ul>;
}

/** `children` is the picture; the words under it say which one it is. */
export function AdminGalleryCard<Href extends string>({
  children,
  href,
  note,
  title,
}: {
  children: React.ReactNode;
  href: Route<Href>;
  note: string;
  title: string;
}) {
  return (
    <li>
      <Link
        className="group focus-visible:ring-ring flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-offset-4"
        href={href}
      >
        <span className="transition-opacity group-hover:opacity-80">{children}</span>
        <span className="flex min-w-0 flex-col">
          <span className="line-clamp-2 text-sm font-medium">{title}</span>
          <span className="text-muted-foreground truncate text-xs">{note}</span>
        </span>
      </Link>
    </li>
  );
}

export function AdminGallerySkeleton({ shape = "portrait" }: { shape?: PictureShape }) {
  return (
    <div aria-hidden="true" className={GALLERY_CLASS}>
      {Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <div className="flex flex-col gap-2" key={index}>
          <Skeleton className={cn("w-full rounded-lg", PICTURE_SHAPE_CLASS[shape])} />
          <span className="flex h-9 flex-col justify-center gap-1.5">
            <Skeleton className="h-3.5 w-28 max-w-full" />
            <Skeleton className="h-3 w-20" />
          </span>
        </div>
      ))}
    </div>
  );
}
