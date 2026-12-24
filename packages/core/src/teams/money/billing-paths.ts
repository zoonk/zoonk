/** Where Stripe sends whoever paid back, so the page can say it's being confirmed. */
export const PAID_PARAM = "paid";

/** The owner's place for what the company pays. */
export function getBillingPath(address: string): string {
  return `/c/${address}/settings/billing`;
}

/** A page of this company, whatever was sent: a page with two dots or a host in it still opens under its address. */
export function getOwnPagePath(address: string, page: string): string {
  const home = `/c/${address}`;
  const asked = `${home}/${page}`.replaceAll(/\/{2,}/gu, "/");
  const { hash, pathname, search } = new URL(asked, "https://own.invalid");

  return pathname.startsWith(`${home}/`) ? `${pathname}${search}${hash}` : home;
}
