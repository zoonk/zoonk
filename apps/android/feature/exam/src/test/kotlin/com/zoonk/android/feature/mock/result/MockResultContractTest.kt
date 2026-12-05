package com.zoonk.android.feature.mock.result

import org.junit.Assert.assertEquals
import org.junit.Test

class MockResultContractTest {
    @Test
    fun decodesOverallAndAreaScoreBounds() {
        val result = checkNotNull(finishedMock(result("irt", IRT)).result)
        val scale = checkNotNull(result.irt).scale

        assertEquals(0.0, scale.min, 0.0)
        assertEquals(1000.0, scale.max, 0.0)
        assertEquals(listOf(0.0, 0.0), result.areas.map { it.score?.scale?.min })
        assertEquals(listOf(1000.0, 1000.0), result.areas.map { it.score?.scale?.max })
    }
}
