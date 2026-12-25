import { APP_STORE_ID } from "@zoonk/utils/url";
import { AppBannerBar } from "./app-banner-bar";

/**
 * The way to the app over a page on a phone: Safari draws its own banner from the tag, and other
 * browsers get ours. Chrome on Android decides by itself whether to ever show the one it has for
 * a site's manifest. Never on a task screen, like the usage question.
 */
export function AppBanner({ className }: { className: string }) {
  return (
    <>
      <meta content={`app-id=${APP_STORE_ID}`} name="apple-itunes-app" />
      <AppBannerBar className={className} />
    </>
  );
}
