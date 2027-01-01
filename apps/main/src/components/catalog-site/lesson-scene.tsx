import { Cast } from "@/components/marketing/poster-art";
import { Scene } from "@zoonk/ui/components/poster";
import { type ComponentProps } from "react";
import { ArtSkeleton, CourseArtPiece } from "./course-art-piece";

const ART = { at: [90, 60, 500, 6], phone: [90, 0, 280, 6] } as const;
const ZU = { at: [-10, 470, 250, -6], layer: 3 } as const;

/** A lesson that opens with words, beside its course's picture. */
export function LessonScene(
  props: Pick<ComponentProps<typeof CourseArtPiece>, "course" | "subject">,
) {
  return (
    <Scene height={780} phone={400}>
      <CourseArtPiece {...ART} {...props} />
      <Cast eager name="zu-wow" phone={[10, 210, 145, -6]} {...ZU} />
    </Scene>
  );
}

/** On a phone the words above decide where Zu stands, so he waits for them. */
export function LessonSceneSkeleton() {
  return (
    <Scene height={780} phone={400}>
      <ArtSkeleton {...ART} />
      <Cast eager name="zu-wow" phone={null} {...ZU} />
    </Scene>
  );
}
