package com.zoonk.schools.student.work

import com.zoonk.schools.api.models.SeeHandInOutputReplyPointsInner
import com.zoonk.schools.api.models.TextSpan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private fun point(
    id: String,
    start: Long,
    end: Long,
) = SeeHandInOutputReplyPointsInner(criterion = id, id = id, level = 3, reason = "", span = TextSpan(end = end, start = start))

class TextRepliesTest {
    @Test
    fun `every word of a text stays when passages overlap, and the open one shows whole`() {
        val points = listOf(point("a", 2, 8), point("b", 5, 12))
        val closed = cutText(15, points, openId = null)
        assertEquals(listOf(0 to 2, 2 to 8, 8 to 12, 12 to 15), closed.map { it.start to it.end })
        assertEquals(listOf(null, "a", "b", null), closed.map { it.point?.id })

        val open = cutText(15, points, openId = "b")
        assertEquals(listOf(null, "a", "b", null), open.map { it.point?.id })
        assertEquals(5 to 12, open[2].let { it.start to it.end })
    }

    @Test
    fun `moving their own words around is never a paste, and somebody else's is`() {
        val own = "The river rose for three days before anyone in the valley noticed that the old bridge had begun to lean toward the mill. "
        val watch = PasteWatch()
        watch.note(own)
        watch.note("")
        watch.paste(own, text = "")
        assertFalse(watch.hasPasted)

        watch.paste("Someone else wrote this about the same river. ".repeat(4), text = own)
        assertTrue(watch.hasPasted)
        watch.tell(watch.pastes)
        assertFalse(watch.hasPasted)
    }

    @Test
    fun `a paste made while a draft is being saved is told with the next one`() {
        val watch = PasteWatch()
        watch.paste("a".repeat(LONG_PASTE), text = "")
        val asItLeft = watch.pastes
        watch.paste("b".repeat(LONG_PASTE), text = "")
        watch.tell(asItLeft)
        assertTrue(watch.hasPasted)
    }
}
