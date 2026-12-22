import { ThemeImage } from "./theme-image";
import { ThemeVideo } from "./theme-video";

/** One to three screens: under each other on a phone, sharing one row from `sm`. */
export function Screens({ children }: { children: React.ReactNode }) {
  return (
    <div
      aria-label="Screenshots"
      className="blog-wide blog-screens not-prose"
      data-tone="sky"
      role="group"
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
    <figure>
      <div className="blog-phone">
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

      {children && <figcaption>{children}</figcaption>}
    </figure>
  );
}
