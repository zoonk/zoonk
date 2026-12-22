import { ThemeImage } from "./theme-image";

/** A wide picture in an article, at 16:9. */
export function Picture({ alt, darkSrc, src }: { alt: string; darkSrc: string; src: string }) {
  return (
    <span className="blog-wide not-prose relative block aspect-video overflow-hidden rounded-3xl">
      <ThemeImage
        alt={alt}
        className="object-cover"
        darkSrc={darkSrc}
        fill
        sizes="(max-width: 1040px) 100vw, 960px"
        src={src}
      />
    </span>
  );
}
