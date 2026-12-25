package com.zoonk.android.feature.guide

import com.zoonk.android.feature.player.engine.guide
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.api.ApiJson
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.decodeFromJsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** What a press means is core's rule: every play in its samples leaves each turn where core says. */
class TurnProgressTest {
    @Serializable
    private data class Play(
        val turn: String,
        val presses: List<Expected>,
    )

    @Serializable
    private data class Expected(
        val press: String,
        val isDone: Boolean,
        val line: String?,
        val missed: Boolean,
        val placed: List<String>,
        val struck: List<String>,
    )

    @Test
    fun everySampleIsPlayedAsCorePlaysIt() {
        val wrong =
            PracticeGuides.all.flatMap { (name, sample) ->
                val guide = requireNotNull(PracticeGuides.step(name).forThisApp().guide) { "$name can't be played" }
                val plays = ApiJson.decodeFromJsonElement<List<Play>>(sample.getValue("plays"))
                plays.flatMap { play ->
                    val turn = guide.turns.first { it.id == play.turn }
                    play.presses
                        .runningFold(TurnWork()) { work, expected -> TurnWork(turn.addPress(work, expected.press)) }
                        .drop(1)
                        .zip(play.presses)
                        .filterNot { (work, expected) ->
                            val read = turn.read(work)
                            expected == Expected(expected.press, read.isDone, read.line, read.missed, read.placed, read.struck)
                        }.map { "$name ${play.turn} ${it.second.press}" }
                }
            }

        assertTrue(PracticeGuides.all.size > 40)
        assertEquals(emptyList<String>(), wrong)
    }
}
