import { ThemeImage } from "./theme-image";
import { ThemeVideo } from "./theme-video";

/** One under the other on a phone, where two side by side would cut the second; a row from `sm`. */
export function Screens({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-label="Screenshots"
      className="not-prose bg-ground focus-visible:ring-ring/50 -mx-4 my-10 flex flex-col items-center gap-8 p-4 outline-none *:w-[min(72%,15.5rem)] focus-visible:ring-[3px] focus-visible:ring-inset sm:-mx-6 sm:snap-x sm:snap-mandatory sm:scroll-px-6 sm:flex-row sm:items-start sm:justify-center-safe sm:gap-4 sm:overflow-x-auto sm:p-6 md:rounded-xl lg:-mx-28 lg:gap-5 lg:p-8 lg:*:w-76 lg:has-[>:nth-child(3)]:*:w-62"
      role="group"
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A row that scrolls must take keyboard focus to scroll with the arrow keys.
      tabIndex={0}
    >
      {children}
    </div>
  );
}

/**
 * Takes screenshots of the 390 × 844 phone screen that `pnpm pr:capture` shoots. With
 * `videoSrc` and `darkVideoSrc`, it plays that screen's clip and shows the screenshots as posters.
 */
export function Screen({
  alt,
  children,
  darkSrc,
  darkVideoSrc,
  src,
  videoSrc,
}: {
  alt: string;
  children?: React.ReactNode;
  darkSrc: string;
  darkVideoSrc?: string;
  src: string;
  videoSrc?: string;
}) {
  return (
    <figure className="shrink-0 snap-start">
      <div className="bg-card ring-border relative aspect-390/844 overflow-hidden rounded-4xl ring-1">
        {videoSrc && darkVideoSrc ? (
          <ThemeVideo
            darkPoster={darkSrc}
            darkSrc={darkVideoSrc}
            label={alt}
            poster={src}
            src={videoSrc}
          />
        ) : (
          <ThemeImage
            alt={alt}
            className="object-cover"
            darkSrc={darkSrc}
            fill
            sizes="19rem"
            src={src}
          />
        )}
      </div>

      {children && (
        <figcaption className="text-muted-foreground mt-3 text-sm text-balance sm:text-center">
          {children}
        </figcaption>
      )}
    </figure>
  );
}
