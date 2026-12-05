import { SOUND_RULES } from "@/design-system/sounds";
import { type Metadata } from "next";
import { DocHeader, DocRules, DocSection } from "../_components/doc";
import { SoundBoard } from "./_components/sound-board";

export const metadata: Metadata = { title: "Sounds" };

export default function SoundsPage() {
  return (
    <>
      <DocHeader title="Sounds">
        Every sound the apps play, from one score, each with the haptic it comes with. Web, iOS and
        Android ship the same files.
      </DocHeader>

      <DocSection
        intro="Press one to hear it as a learner does. A phone that can vibrate feels its haptic too."
        title="The set"
      >
        <SoundBoard />
      </DocSection>

      <DocSection title="How sounds play">
        <DocRules rules={SOUND_RULES} />
      </DocSection>
    </>
  );
}
