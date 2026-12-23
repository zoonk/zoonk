/** Each app that mounts these screens generates its own; `[lang]` is in all of them. */
declare module "next/root-params" {
  export function lang(): Promise<string>;
}
