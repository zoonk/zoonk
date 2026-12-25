package com.zoonk.android.ui.characters

import com.zoonk.android.ui.components.Belt
import com.zoonk.api.models.LearnerSummaryBuddy
import org.junit.Assert.assertEquals
import org.junit.Test

class BuddyLookTest {
    @Test
    fun knowsEveryKindPairOfGlassesAndBeltTheApiSends() {
        val kinds = LearnerSummaryBuddy.Kind.entries.filterNot { it == LearnerSummaryBuddy.Kind.UNKNOWN_DEFAULT_OPEN_API }
        val glasses = LearnerSummaryBuddy.Glasses.entries.filterNot { it == LearnerSummaryBuddy.Glasses.UNKNOWN_DEFAULT_OPEN_API }
        val belts = LearnerSummaryBuddy.BeltColor.entries.filterNot { it == LearnerSummaryBuddy.BeltColor.UNKNOWN_DEFAULT_OPEN_API }

        assertEquals(kinds.map { it.value }, kinds.map { BuddyKind.of(it.value).key })
        assertEquals(glasses.map { it.value }, glasses.map { BuddyGlasses.of(it.value).key })
        assertEquals(belts.map { it.value }, belts.map { Belt.fromKey(it.value)?.name?.lowercase() })
    }
}
