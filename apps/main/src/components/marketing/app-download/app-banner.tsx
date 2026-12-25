import { APP_STORE_ID } from "@zoonk/utils/url";
import { AppBannerBar } from "./app-banner-bar";

/**
 * Safari draws its own banner from this, and reads it only in the first HTML's `<head>`. React puts
 * it there only from outside a `Suspense`, so a page that is all inside one renders it beside that.
 */
export function SafariBannerTag() {
  return <meta content={`app-id=${APP_STORE_ID}`} name="apple-itunes-app" />;
}

/**
 * The way to the app over a page on a phone: Safari's own banner, and ours in other browsers, since
 * Chrome on Android decides by itself whether to ever show the one it has for a site's manifest.
 * Never on a task screen, like the usage question.
 */
export function AppBanner({ className }: { className: string }) {
  return (
    <>
      <SafariBannerTag />
      <AppBannerBar className={className} />
    </>
  );
}
