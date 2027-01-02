package com.zoonk.android.feature.subscription

import com.zoonk.android.ui.components.Limit

/** How many of something a free learner gets ([total]) and how many are [left]; [limit] once none are. */
data class ShownAllowance(
    val left: Int,
    val total: Int,
    val limit: Limit.Reached?,
)
