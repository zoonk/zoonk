package com.zoonk.android.feature.subscription

import com.zoonk.android.feature.mindmaps.item
import com.zoonk.android.feature.mindmaps.reachedCap
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.AllowanceItem
import com.zoonk.api.models.AllowanceResponse

/** How many of something a free learner gets ([total]) and how many are [left]; [limit] once none are. */
data class ShownAllowance(
    val left: Int,
    val total: Int,
    val limit: Limit.Reached?,
)

/** A limit shows from this many left, before the learner runs out. */
const val ALLOWANCE_SHOWS_FROM = 3

/**
 * Main's `findShownAllowance`: a free learner's allowance of [kind] once few enough are left to plan around,
 * as the cap that runs out first, and a guest's with [guests]. Null for anyone whose plan has no such cap to plan around.
 * [spent] is what the screen used that this read doesn't count yet, as main's `useSpendAllowance` counts it.
 */
fun AllowanceResponse?.shownAllowance(
    kind: AllowanceItem.Kind,
    spent: Int = 0,
    guests: Boolean = false,
): ShownAllowance? {
    if (this == null || (tier != AllowanceResponse.Tier.FREE && !(guests && tier == AllowanceResponse.Tier.GUEST))) return null
    val item = item(kind) ?: return null
    val remaining = item.remaining?.minus(spent)?.coerceAtLeast(0) ?: return null
    if (remaining > ALLOWANCE_SHOWS_FROM) return null

    val total =
        listOf(
            item.dailyLimit to item.usedToday,
            item.rollingLimit to item.usedLast30Days,
            item.totalLimit to item.usedTotal,
        ).mapNotNull { (limit, used) -> limit?.let { (it - used).coerceAtLeast(0) to it } }
            .minByOrNull { it.first }
            ?.second ?: return null

    return ShownAllowance(remaining.toInt(), total.toInt(), reachedCap(kind, spent))
}
