import { allowOneConnectionPerTransaction } from "@zoonk/testing/one-connection-per-transaction";
import { skipAfterTimeout } from "@zoonk/testing/skip-after-timeout";

skipAfterTimeout();
allowOneConnectionPerTransaction();
