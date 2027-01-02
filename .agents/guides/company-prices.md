# What we sell at, and where the price lives

Read this before adding or changing a price of a company's plan, or what it pays for AI. Whose bill work goes on is in [who pays](company-billing.md).

- **A price is in Stripe, and code finds it by its lookup key** (`company-price.ts`, `getStripePrices`). Lint refuses a price in an environment variable, a price ID and `price_data` (`zoonk/stripe-price-lookup-key`). `BRAND_PRICES` holds the public amounts our static pages show: checkout refuses a monthly price in Stripe that differs, and a finished lesson, which Stripe never sells, is billed from there. `TEAM_PRICES` does the same for Teams: its plan in Stripe is free (`TEAMS_PLAN`), and its people are lines at the price a person's checkout or contract agreed to.
- **A new price for Plus ends with a release of Main.** Its public pages keep the one they were drawn with until then.
- **What was sold keeps its price.** Moving a lookup key to a new price is for what's sold after it. Where Stripe can't be asked on each use, save the price on what was sold and read it there.
- **What a company pays for our AI** (`AI_PRICE_LOOKUP_KEY`) is what it's billed for one dollar of our cost. Checkout names the one it sold, the API saves it on the plan (`subscriptions.aiPriceMicros`), and every hold and call reads it there. A contract saves the one of the day our team gives it. A plan without one yet has nothing on its bill until the hourly run saves it.
- **That price is private:** never in the repository, a log, an error or a staff read. Amounts reach a screen as finished cents, never as a rate.
