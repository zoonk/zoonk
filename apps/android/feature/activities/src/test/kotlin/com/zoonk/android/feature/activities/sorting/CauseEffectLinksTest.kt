package com.zoonk.android.feature.activities.sorting

import org.junit.Assert.assertEquals
import org.junit.Test

/** Main's `cause-effect-links.test.ts`. */
class CauseEffectLinksTest {
    @Test
    fun togglesALinkAndTreatsAReversedOneAsDifferent() {
        val added = emptyList<CauseLink>().toggle(CauseLink("plow", "dust"))
        assertEquals(listOf(CauseLink("plow", "dust")), added)
        assertEquals(emptyList<CauseLink>(), added.toggle(CauseLink("plow", "dust")))
        assertEquals(2, listOf(CauseLink("a", "b")).toggle(CauseLink("b", "a")).size)
    }

    @Test
    fun marksRightAndWrongLinksAndListsTheMissedOnes() {
        assertEquals(
            listOf(
                LinkResult(CauseLink("plow", "dust"), LinkState.Correct),
                LinkResult(CauseLink("dust", "plow"), LinkState.Incorrect),
                LinkResult(CauseLink("drought", "dust"), LinkState.Missed),
            ),
            compareLinks(
                listOf(CauseLink("plow", "dust"), CauseLink("dust", "plow")),
                listOf(CauseLink("plow", "dust"), CauseLink("drought", "dust")),
            ),
        )
    }
}
