import { USAGE_NOTICE_ATTRIBUTE } from "@zoonk/learner-web/lib/usage-data/usage-notice-script";

/** `on-ios:` and `on-android:` styles read whose phone or tablet this is, `app-banner:` whether to show ours. */
export const APP_BANNER_ATTRIBUTE = "data-app-banner";
export const APP_BANNER_ANSWERED_KEY = "zoonk:app-banner-answered";
const DEVICE_ATTRIBUTE = "data-device";

/**
 * Marks `<html>` before the first paint, so the banner never moves a page already drawn. On an
 * iPhone only the browsers that don't show Safari's own banner get ours, and the usage question
 * goes first.
 */
export const APP_BANNER_SCRIPT = `(function(){var h=document.documentElement,u=navigator.userAgent,d=/Android/.test(u)?"android":/iPhone|iPad/.test(u)?"ios":null;if(!d){return}h.setAttribute(${JSON.stringify(DEVICE_ATTRIBUTE)},d);if(h.hasAttribute(${JSON.stringify(USAGE_NOTICE_ATTRIBUTE)})||(d==="ios"&&!/CriOS|FxiOS|EdgiOS/.test(u))){return}try{if(localStorage.getItem(${JSON.stringify(APP_BANNER_ANSWERED_KEY)})){return}}catch(e){return}h.setAttribute(${JSON.stringify(APP_BANNER_ATTRIBUTE)},"")})()`;
