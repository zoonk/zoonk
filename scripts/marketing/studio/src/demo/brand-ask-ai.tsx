"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { FingerprintIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useBookingScreens } from "./booking-screens";
import { BrandScreen } from "./brand-frame";
import { type ProductPictureFile } from "./product-drawing";

function Step({
  from = 0,
  line,
  picture,
}: {
  /** How far down the picture its part starts, of its own height. */
  from?: number;
  line: string;
  picture: ProductPictureFile;
}) {
  return (
    <li className="flex items-center gap-3">
      <span className="bg-muted/40 relative h-17 w-24 shrink-0 overflow-hidden rounded-lg border">
        {/* oxlint-disable-next-line next/no-img-element -- A drawing made on this page. */}
        <img
          alt=""
          className="w-full"
          src={picture.url}
          style={{ translate: `0 ${-from * 100}%` }}
        />
      </span>
      <span className="text-base leading-snug font-medium">{line}</span>
    </li>
  );
}

/** A company's own AI after doing a task in its product: a picture and a line for each step. */
export function AskYourAI() {
  const t = useExtracted("brandDemo");
  const { depositOff, depositOn, hours, settings } = useBookingScreens();

  return (
    <BrandScreen>
      <main className="flex flex-col gap-6 px-4 py-6 text-base leading-snug">
        <p className="bg-muted ml-8 rounded-[22px] rounded-br-md px-4 py-3">
          {t({
            description:
              "In a drawn chat, what somebody at a made-up booking app types to their own AI, such as Claude.",
            message:
              "Show people how to ask for a deposit. Do it in our app and take a picture at each step.",
          })}
        </p>
        <p>
          {t({
            description:
              "In the drawn chat, the AI's answer. Under it is each picture it took, with the line it wrote.",
            message: "Done. Here’s your lesson:",
          })}
        </p>
        <ol className="flex flex-col gap-3">
          <Step line={t("What you’ll have: something paid before the day.")} picture={depositOn} />
          <Step line={t("Open Settings, then Deposits.")} picture={settings} from={0.4} />
          <Step line={t("Turn on Ask for a deposit.")} picture={depositOff} />
          <Step line={t("Book an hour yourself to see it.")} picture={hours} />
        </ol>
        <span className={cn(buttonVariants({ size: "xl" }), "w-full")}>
          <FingerprintIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "On the drawn chat's button, which publishes what the AI made.",
            message: "Approve",
          })}
        </span>
      </main>
    </BrandScreen>
  );
}
