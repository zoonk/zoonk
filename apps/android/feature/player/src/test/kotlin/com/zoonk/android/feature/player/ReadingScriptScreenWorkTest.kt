package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ReadingScript
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/** A checked Serbian pattern table read in Latin letters and back keeps the learner's right endings right in each. */
@RunWith(AndroidJUnit4::class)
class ReadingScriptScreenWorkTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    @Test
    fun aCheckedTableSwitchedToLatinAndBackShowsItsRightEndingsInEach() {
        val cyrillic = Table(stem = "глед", model = "чита", ti = "ти", endings = listOf("ам", "аш", "а", "амо", "ате", "ају"))
        val latin = Table(stem = "gled", model = "čita", ti = "ti", endings = listOf("am", "aš", "a", "amo", "ate", "aju"))
        harness.play(
            listOf(cyrillic.step(), summaryStep(END)),
            targetLanguage = "sr",
            readingScript = ReadingScript.CYRL,
            heldAnswer = LessonAnswer.Activity(assignmentAnswer(cyrillic.picked)),
        ) {
            grade = { _, _ -> checkResult(true, expected = cyrillic.expected()) }
        }
        rule.runOnIdle {
            harness.viewModel.act()
            harness.viewModel.check()
        }
        rule.waitUntil {
            harness.viewModel.state.value
                ?.results
                ?.containsKey(TABLE) == true
        }
        assertRightEndings(cyrillic)

        showIn(latin, ReadingScript.LATN)
        assertRightEndings(latin)

        showIn(cyrillic, ReadingScript.CYRL)
        assertRightEndings(cyrillic)
    }

    /** Each picked ending sits in its cell as one right form; a crossed-out cell also writes the right form beside it. */
    private fun assertRightEndings(table: Table) {
        val cells =
            rule
                .onAllNodesWithText(table.stem, substring = true, useUnmergedTree = true)
                .fetchSemanticsNodes()
                // A cell also lays out every checked pair unseen, only to keep its size.
                .filter { it.layoutInfo.isPlaced }
                .flatMap { it.config.getOrNull(SemanticsProperties.Text).orEmpty() }
                .map { it.text }
        assertEquals("No ending is crossed out", emptyList<String>(), cells.filter { "  " in it })
        table.picked.values.forEach { ending -> assertTrue("${table.stem}$ending is drawn", table.stem + ending in cells) }
    }

    private fun showIn(
        table: Table,
        script: ReadingScript,
    ) {
        val api = harness.api
        api.runAnswers = "[${table.runAnswer()}]"
        val lesson = playable(listOf(table.step(), summaryStep(END))).copy(targetLanguage = "sr", readingScript = script)
        api.load = LessonLoad.Ready(lesson)
        rule.runOnIdle { harness.viewModel.open(lesson) }
        rule.waitUntil {
            val step =
                harness.viewModel.state.value
                    ?.steps
                    ?.get(TABLE)
                    ?.content as? StepContent.Activity
            step?.frame?.prompt == table.prompt && harness.viewModel.state.value
                ?.results
                ?.containsKey(TABLE) == true
        }
        rule.waitForIdle()
    }

    private class Table(
        val stem: String,
        val model: String,
        val ti: String,
        val endings: List<String>,
    ) {
        val prompt = "$model / $stem"
        val picked = mapOf("0" to endings[0], "4" to endings[4])

        fun step() =
            ActivityFixtures.step(
                buildJsonObject {
                    put("template", "patternTable")
                    put("prompt", prompt)
                    putJsonObject("check") {
                        put("kind", "interaction")
                        put("explanation", "$model → $stem")
                    }
                    putJsonObject("fields") {
                        put("choices", JsonArray(listOf(0, 1, 4, 5).map { JsonPrimitive(endings[it]) }))
                        put("modelWord", model + ti)
                        put("modelMeaning", "to read")
                        put("newWord", stem + endings[2] + ti)
                        put("newMeaning", "to watch")
                        put(
                            "rows",
                            buildJsonArray {
                                endings.forEachIndexed { index, ending ->
                                    add(
                                        buildJsonObject {
                                            put("answer", stem + ending)
                                            put("blank", "$index" in picked)
                                            put("label", "$index")
                                            put("labelMeaning", "$index")
                                            put("model", model.dropLast(1) + ending)
                                        },
                                    )
                                }
                            },
                        )
                    }
                },
                id = TABLE,
            )

        fun expected(): ActivityExpected =
            ApiJson.decodeFromString(ActivityExpected.serializer(), """{"kind":"interaction","answer":${pairs()}}""")

        fun runAnswer() =
            """
            {"answer":{"kind":"activity","answer":${pairs()}},"answeredAt":"2026-10-28T10:01:00Z","isCorrect":true,"stepId":"$TABLE",
             "result":{"answerText":null,"checked":true,"correctAnswer":null,"corrections":[],
             "expected":{"kind":"interaction","answer":${pairs()}},"feedback":null,"isCorrect":true,"keyPoints":null,
             "savedMistake":false,"score":null,"spelling":null}}
            """.trimIndent()

        private fun pairs() = """{"kind":"assignment","pairs":{"0":"${endings[0]}","4":"${endings[4]}"}}"""
    }

    private companion object {
        const val TABLE = "00000000-0000-4000-8000-000000000402"
        const val END = "00000000-0000-4000-8000-000000000403"
    }
}
