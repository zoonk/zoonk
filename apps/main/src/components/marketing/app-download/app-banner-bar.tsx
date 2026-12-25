"use client";

import { APP_BANNER_ANSWERED_KEY, APP_BANNER_ATTRIBUTE } from "@/lib/app-banner-script";
import { deviceStorage } from "@zoonk/learn/_utils/device-storage";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { APP_STORE_URL, GOOGLE_PLAY_URL } from "@zoonk/utils/url";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const APP_STORE_NAME = "App Store";
const GOOGLE_PLAY_NAME = "Google Play";
const ICON_SIZE = 40;

function answer() {
  deviceStorage.set(APP_BANNER_ANSWERED_KEY, "1");
  document.documentElement.removeAttribute(APP_BANNER_ATTRIBUTE);
}

function InstallLink({ className, href }: { className: string; href: string }) {
  const t = useExtracted("publicFrame");

  return (
    // oxlint-disable-next-line zoonk/held-press-control -- Before the page hydrates the link itself opens the store.
    <a className={cn(buttonVariants({ size: "lg" }), className)} href={href} onClick={answer}>
      {t({
        description: "The button of a phone's banner that opens Zoonk's page in the phone's store.",
        message: "Install",
      })}
    </a>
  );
}

export function AppBannerBar({ className }: { className: string }) {
  const t = useExtracted("publicFrame");

  return (
    <aside
      aria-label={t("Get the app")}
      className="app-banner:block bg-background text-foreground hidden border-b"
      data-markdown="skip"
    >
      <div className={cn(className, "flex items-center gap-3 py-2")}>
        <Button
          aria-label={t("Close")}
          className="text-muted-foreground"
          edge="start"
          onClick={answer}
          size="icon-bar"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>

        {/* oxlint-disable-next-line next/no-img-element -- A small file of ours; `next/image` would add its script to every public page. */}
        <img
          alt=""
          className="size-10 rounded-lg"
          height={ICON_SIZE}
          loading="lazy"
          src="/apple-icon.png"
          width={ICON_SIZE}
        />

        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{BRAND_NAME}</p>
          <p className="text-muted-foreground on-ios:block hidden text-xs">{APP_STORE_NAME}</p>
          <p className="text-muted-foreground on-android:block hidden text-xs">
            {GOOGLE_PLAY_NAME}
          </p>
        </div>

        <InstallLink className="on-ios:flex hidden" href={APP_STORE_URL} />
        <InstallLink className="on-android:flex hidden" href={GOOGLE_PLAY_URL} />
      </div>
    </aside>
  );
}
