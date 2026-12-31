import mailboxProviders from "email-providers/all.json";
import freeDomains from "free-email-domains";

/** Neither list knows them all: each has hundreds of services the other misses. */
const sharedDomains = new Set<string>([...freeDomains, ...mailboxProviders]);

/** Anybody gets an address there, so one says nothing of where its owner works. */
export function isSharedMailDomain(domain: string): boolean {
  return sharedDomains.has(domain);
}
