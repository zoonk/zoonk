/**
 * Everything has a page of its own. Next.js 16.5 takes `[[...shown]]` without a value for the page of every address under
 * it, so whoever pressed "Print or save" quickly got everybody's records instead of one training's.
 */
export { default, generateMetadata } from "./[...shown]/page";
