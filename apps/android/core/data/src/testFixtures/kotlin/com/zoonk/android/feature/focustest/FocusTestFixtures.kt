package com.zoonk.android.feature.focustest

import com.zoonk.android.data.AppCache

/** For screens whose Focus test suggestion a test doesn't dismiss. */
fun unusedFocusTests(cache: AppCache) = FocusTestStore(api = { _, _, _ -> error("Not used") }, cache = cache)
