import { getAppLocale } from "@/i18n/locale";
import {
  type ExampleMindMapId,
  getExampleMindMap,
} from "@/lib/public/examples/mind-maps/example-mind-maps";
import { getExtracted } from "next-intl/server";
import Image from "next/image";

/**
 * A real mind map, drawn as learners get theirs, in the visitor's language. Its outline is the
 * text alternative, and stands in as text where the picture failed its word check.
 */
export async function ExampleMindMap({
  id,
  priority = false,
}: {
  id: ExampleMindMapId;
  priority?: boolean;
}) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const { outline, picture } = getExampleMindMap({ id, locale });

  if (!picture) {
    return (
      <div className="bg-background w-full rounded-t-xl p-6">
        <p className="text-lg font-semibold">{outline.title}</p>
        <ol className="text-muted-foreground mt-3 flex list-decimal flex-col gap-1 ps-5">
          {outline.branches.map((branch) => (
            <li key={branch.title}>{branch.title}</li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <Image
      alt={t({
        description:
          "Describes a mind map picture for screen readers: {title} is its title, {ideas} its numbered parts.",
        message: "A hand-drawn mind map of {title}: {ideas}.",
        values: {
          ideas: outline.branches.map((branch) => branch.title).join(", "),
          title: outline.title,
        },
      })}
      className="h-auto w-full rounded-t-xl"
      height={picture.height}
      fetchPriority={priority ? "high" : undefined}
      loading={priority ? "eager" : undefined}
      sizes="(min-width: 64rem) 40rem, 100vw"
      src={picture.url}
      width={picture.width}
    />
  );
}
