import { ShareScene } from "@/components/scene/share-scene";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { ShareCard } from "./share-card";

export function TeamShareCard() {
  const t = useExtracted("teamDemo");

  return (
    <ShareCard
      headline={t.rich({
        description:
          "The teams' site's headline: a company trains its people on any subject. <em> marks the part on its own line.",
        message: "Train your team <em>on anything.</em>",
        values: { em },
      })}
      headlineClassName="w-[540px]"
      service={t({
        description:
          "Beside Zoonk's logo, which stands for the name: together they read “Zoonk for teams”, our service for training a company's people.",
        message: "for teams",
      })}
    >
      <div className="absolute inset-0">
        <ShareScene />
      </div>
    </ShareCard>
  );
}
