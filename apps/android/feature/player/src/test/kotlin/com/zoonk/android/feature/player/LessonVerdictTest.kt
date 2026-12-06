package com.zoonk.android.feature.player

import com.zoonk.android.ui.components.VerdictReasonText
import com.zoonk.android.ui.components.verdictReason
import org.junit.Assert.assertEquals
import org.junit.Test

/** A verdict's reason is one whole sentence or none. */
class LessonVerdictTest {
    @Test
    fun takesTheFirstSentenceOfALongReasonAndLeavesTheRestToExplain() {
        val feedback =
            "A photon's energy grows as its wavelength shrinks. " + "Violet has the shortest waves of these four colors. ".repeat(4)

        assertEquals(
            VerdictReasonText(more = true, reason = "A photon's energy grows as its wavelength shrinks."),
            verdictReason(feedback, "en"),
        )
    }

    @Test
    fun neverCutsASentenceInsideMathAndLeavesAListToExplain() {
        val math = "Since \$E = h \\cdot f. ${"x".repeat(200)}\$ holds, the energy grows."

        assertEquals(VerdictReasonText(more = true, reason = null), verdictReason(math, "en"))
        assertEquals(VerdictReasonText(more = true, reason = null), verdictReason("- one\n- two", "en"))
        assertEquals(VerdictReasonText(more = false, reason = null), verdictReason(null, "en"))
    }
}
