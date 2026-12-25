/** `on-ios:` and `on-android:` styles read whose phone or tablet this is, `app-banner:` whether to show ours. */
export const APP_BANNER_ATTRIBUTE = "data-app-banner";
export const APP_BANNER_ANSWERED_KEY = "zoonk:app-banner-answered";
const DEVICE_ATTRIBUTE = "data-device";

/**
 * Marks `<html>` before the first paint, so the banner never moves a page already drawn. Safari on
 * an iPhone shows its own: it names its `Version/`, as a few other browsers that show none also do,
 * while Chrome, Firefox and the browser inside another app don't.
 */
export const APP_BANNER_SCRIPT = `(function(){var h=document.documentElement,u=navigator.userAgent,d=/Android/.test(u)?"android":/iPhone|iPad/.test(u)?"ios":null;if(!d){return}h.setAttribute(${JSON.stringify(DEVICE_ATTRIBUTE)},d);if(d==="ios"&&/Version\\//.test(u)&&!/EdgiOS|OPT\\/|DuckDuckGo/.test(u)){return}try{if(localStorage.getItem(${JSON.stringify(APP_BANNER_ANSWERED_KEY)})){return}}catch(e){return}h.setAttribute(${JSON.stringify(APP_BANNER_ATTRIBUTE)},"")})()`;
