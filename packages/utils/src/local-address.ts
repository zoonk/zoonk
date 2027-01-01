const LOCAL = /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?(?:[/?#]|$)/iu;

/** Something someone runs on their own computer, which has no certificate to open over `https:`. */
export const isLocalAddress = (url: string): boolean => LOCAL.test(url);
