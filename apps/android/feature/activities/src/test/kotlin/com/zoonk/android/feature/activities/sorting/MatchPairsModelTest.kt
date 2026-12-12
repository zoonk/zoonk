package com.zoonk.android.feature.activities.sorting

import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.links
import com.zoonk.android.feature.activities.linksAnswer
import com.zoonk.android.feature.questions.MAX_MATCH_MISSES
import com.zoonk.android.feature.questions.MatchSide
import com.zoonk.android.feature.questions.MatchSpot
import com.zoonk.android.feature.questions.MatchTry
import com.zoonk.android.feature.questions.MatchWork
import com.zoonk.android.feature.questions.tap
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStepActivityContentMatchPairsFields
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Main's `match-pairs-columns.test.ts` and `match-pairs-progress.test.ts`; the layout is what main's returns. */
class MatchPairsModelTest {
    private val fields =
        ApiJson.decodeFromString<PlayableLibraryStepActivityContentMatchPairsFields>(
            """
            {
              "distractors": [
                {"side":"left","text":"carpeta","why":"Carpeta means folder."},
                {"side":"right","text":"embarrassed","why":"Embarrassed is avergonzado."}
              ],
              "pairs": [
                {"id":"a","left":"embarazada","right":"pregnant"},
                {"id":"b","left":"éxito","right":"success"},
                {"id":"c","left":"librería","right":"bookstore"}
              ]
            }
            """.trimIndent(),
        )
    private val columns = arrangeMatchColumns(fields)

    @Test
    fun laysOutOnlyRealPairsFromAnOlderLessonWithNoPairSideBySide() {
        assertEquals(listOf("c", "a", "b"), columns.first.map { it.id })
        assertEquals(listOf("b", "c", "a"), columns.second.map { it.id })
        assertEquals(columns, arrangeMatchColumns(fields))
    }

    @Test
    fun answersOnceEveryPairIsMatchedAndKeepsRepeatedMissesInOrder() {
        val (left, right) = columns
        val goesWith = { l: Int, r: Int -> left[l].id == right[r].id }

        fun MatchWork.pick(
            side: MatchSide,
            id: String,
        ) = tap(MatchSpot(side, (if (side == MatchSide.Left) left else right).indexOfFirst { it.id == id }), goesWith)

        val partial = MatchWork().pick(MatchSide.Left, "b").pick(MatchSide.Right, "a")
        val done =
            partial
                .pick(MatchSide.Right, "c")
                .pick(MatchSide.Right, "c")
                .pick(MatchSide.Right, "b")
                .pick(MatchSide.Left, "c")
                .pick(MatchSide.Right, "c")
                .pick(MatchSide.Left, "a")
                .pick(MatchSide.Right, "a")

        assertNull(matchAnswer(left, right, partial))
        val tried = linksAnswer(listOf("b" to "a", "b" to "c", "b" to "c", "c" to "c", "a" to "a", "b" to "b"))
        assertEquals(tried, matchAnswer(left, right, done))
        val restored = workFromAnswer(left, right, tried)
        assertEquals(done.pairs, restored.pairs)
        assertEquals(done.misses, restored.misses)

        val legacy = assignmentAnswer(mapOf("a" to "a", "b" to "a", "c" to "c"))
        assertEquals(restored.copy(misses = done.misses.take(1)), workFromAnswer(left, right, legacy))
    }

    @Test
    fun capsOnlyWrongTriesAndKeepsACleanBoardAsAnAssignment() {
        val (left, right) = columns
        val solution = mapOf("c" to "c", "a" to "a", "b" to "b")
        val clean = MatchWork(pairs = solvedRows(left, right).toMap())
        assertEquals(assignmentAnswer(solution), matchAnswer(left, right, clean))

        val work = clean.copy(misses = List(MAX_MATCH_MISSES) { MatchTry(1, 1) } + MatchTry(1, 0))
        assertEquals(List(MAX_MATCH_MISSES) { "a" to "c" } + solution.toList(), matchAnswer(left, right, work).links)
    }
}
