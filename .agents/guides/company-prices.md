# What a company is charged

Read this before adding or changing a price, or what turns our cost into one. When a company pays is in [who pays](company-billing.md).

- **A price is in Stripe, and code finds it by its lookup key** (`company-price.ts`, `getStripePrices`). Lint refuses a price in an environment variable, a price ID and `price_data` (`zoonk/stripe-price-lookup-key`). `BRAND_PRICES` holds the public amounts our static pages show: checkout refuses a monthly price in Stripe that differs, and a finished lesson, which Stripe never sells, is billed from there.
- **A new price for Plus ends with a release of Main.** Its public pages keep the one they were drawn with until then.
- **What was sold keeps its price.** Moving a lookup key to a new price is for what's sold after it. Where Stripe can't be asked on each use, save the price on what was sold and read it there.
- **What a company pays for our AI** (`AI_PRICE_LOOKUP_KEY`) is what it's billed for one dollar of our cost. Checkout names the one it sold, the API saves it on the plan (`subscriptions.aiPriceMicros`), and every hold and call reads it there. A plan without one yet has nothing on its bill until the hourly run saves it.
- **That price is private:** never in the repository, a log, an error or a staff read. Amounts reach a screen as finished cents, never as a rate.
