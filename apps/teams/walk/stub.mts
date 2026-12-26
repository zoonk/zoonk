// What a page's request has and this script doesn't: no cookies and no headers.
import { registerHooks } from "node:module";
const source = "const none = { get: () => undefined, getAll: () => [], has: () => false, set() {}, delete() {} }; export const cookies = async () => none; export const headers = async () => new Headers(); export const draftMode = async () => ({ isEnabled: false });";
const url = `data:text/javascript,${encodeURIComponent(source)}`;
registerHooks({ resolve: (name, context, next) => (name === "next/headers" || name === "next/headers.js" ? { shortCircuit: true, url } : next(name, context)) });
