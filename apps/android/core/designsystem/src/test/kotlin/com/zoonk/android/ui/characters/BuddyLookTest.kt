package com.zoonk.android.ui.characters

import com.zoonk.api.models.LearnerSummaryBuddy
import org.junit.Assert.assertEquals
import org.junit.Test

class BuddyLookTest {
    @Test
    fun knowsEveryKindPairOfGlassesAndBeltTheApiSends() {
        val kinds = LearnerSummaryBuddy.Kind.entries.filterNot { it == LearnerSummaryBuddy.Kind.UNKNOWN_DEFAULT_OPEN_API }
        val glasses = LearnerSummaryBuddy.Glasses.entries.filterNot { it == LearnerSummaryBuddy.Glasses.UNKNOWN_DEFAULT_OPEN_API }
        val belts = LearnerSummaryBuddy.BeltColor.entries.filterNot { it == LearnerSummaryBuddy.BeltColor.UNKNOWN_DEFAULT_OPEN_API }
        val buddy = LearnerSummaryBuddy(belts.first(), null, glasses.first(), kinds.first(), null, false)

        assertEquals(kinds.map { it.value }, kinds.map { buddy.copy(kind = it).look() }.map { it.kind.key })
        assertEquals(glasses.map { it.value }, glasses.map { buddy.copy(glasses = it).look() }.map { it.glasses.key })
        assertEquals(belts.map { it.value }, belts.map { buddy.copy(beltColor = it).look() }.map { it.belt.name.lowercase() })
    }
}
