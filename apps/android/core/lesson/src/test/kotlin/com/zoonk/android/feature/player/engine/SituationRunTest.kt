package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.math.Geometry
import com.zoonk.android.feature.activities.math.drawShapes
import com.zoonk.android.feature.player.model.ChapterCase
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SimulationContent
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.caseSituation
import com.zoonk.android.feature.player.model.engine
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SituationCarriedWorld
import com.zoonk.api.models.SituationCarriedWorldPendingInner
import com.zoonk.api.models.SituationChoice
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class SituationRunTest {
    private val folder = File(requireNotNull(System.getProperty("zoonk.situations")))

    @Test
    fun aPendingLookShowsThePickedLampButNotWhetherTheGasGlows() {
        val scene = ApiJson.decodeFromString<Situation>(folder.resolve("atomic-light.json").readText())
        val choices = scene.paths.sound
        val context = RunContext()
        val picked = scene.shownBeforeEnd(choices.take(1), context)
        val pending = requireNotNull(scene.shownBeforeEnd(choices, context))
        assertEquals(picked, pending)
        assertEquals(2.1, pending["photon"])
        assertEquals(0.0, pending["absorbed"])
        val end = requireNotNull(scene.drawingValues(scene.runSituation(choices)))
        assertEquals(1.0, end["absorbed"])
        val marks = requireNotNull(drawShapes(scene.view.items, end))
        assertEquals(true, marks.any { (it.geometry as? Geometry.Line)?.arrow == true && it.wavelength == 590.0 })

        val twist = RunContext(facts = scene.twists.single().facts)
        val preview = requireNotNull(scene.shownBeforeEnd(choices, twist))
        assertEquals(2.6, preview["gap"])
        assertEquals(0.0, preview["absorbed"])
        assertEquals(null, drawShapes(scene.view.items, preview - "gap"))
    }

    @Test
    fun changingTheLampColorPreservesBrightness() {
        val lamp = ApiJson.decodeFromString<Situation>(folder.resolve("atomic-light.json").readText()).beats.first()
        val red = Situation.Choice(lamp.id, "red")
        val yellow = lamp.moves.first { it.id == "yellow" }
        assertEquals(3.0, lamp.switchMove(red, yellow).inputs["level"])
        val dimmed = red.copy(inputs = mapOf("level" to 2.0))
        assertEquals(2.0, lamp.switchMove(dimmed, yellow).inputs["level"])
    }

    @Test
    fun anEmptyOrRejectedCarryDoesNotBringTheSeededInstallmentsBack() {
        val scene = ApiJson.decodeFromString<Situation>(folder.resolve("casa-abril.json").readText())
        val step = StepContent.Simulation(SimulationContent(SimulationContent.Screen(SimulationContent.Kind.Run), scene))
        val last = SituationCarriedWorldPendingInner(-8000.0, 6, "parcela", 1)

        fun pending(vararg entries: SituationCarriedWorldPendingInner) =
            step.copy(carried = SituationCarriedWorld(entries.toList(), emptyMap())).context().pending

        assertEquals(null, step.context().pending)
        assertEquals(listOf(Pending("parcela", -8000.0, 6, 1)), pending(last))
        assertEquals(emptyList<Pending>(), pending())
        assertEquals(emptyList<Pending>(), pending(last.copy(remaining = 4)))
        assertEquals(emptyList<Pending>(), pending(last, last))
    }

    @Test
    fun advancingWithoutTouchingTheWayBackKeepsTheDisplayedMove() {
        val scene = ApiJson.decodeFromString<Situation>(folder.resolve("parcelamento.json").readText())
        val saved = listOf(Situation.Choice("jan", "buy", mapOf("save" to 1000.0)))
        val step = StepContent.Simulation(SimulationContent(SimulationContent.Screen(SimulationContent.Kind.WayBack), scene), saved = saved)
        val state = LessonPlayerState("lesson", emptyMap(), listOf("way-back"))
        assertEquals(saved, state.keptChoices("way-back", step))
        assertEquals(null, state.keptChoices("way-back", step.copy(saved = emptyList())))
    }

    @Test
    fun aReplayIgnoresWayBackSavingsButKeepsChangesToRunInputs() {
        val scene = ApiJson.decodeFromString<Situation>(folder.resolve("parcelamento.json").readText())
        val buy = listOf(Situation.Choice("jan", "buy"))
        val saved = listOf(SituationChoice("jan", mapOf("save" to 3000.0), "buy"))
        assertEquals(true, scene.isKeptDecision(buy, saved))

        val light = ApiJson.decodeFromString<Situation>(folder.resolve("atomic-light.json").readText())
        val beat = light.beats.first().id
        val red = listOf(Situation.Choice(beat, "red"))
        assertEquals(true, light.isKeptDecision(red, listOf(SituationChoice(beat, mapOf("level" to 3.0), "red"))))
        assertEquals(false, light.isKeptDecision(red, listOf(SituationChoice(beat, mapOf("level" to 2.0), "red"))))
    }

    @Test
    fun returningAfterNotNowCanSaveTheSameDraft() {
        val scene = ApiJson.decodeFromString<Situation>(folder.resolve("parcelamento.json").readText())
        val screen = SimulationContent.Screen(SimulationContent.Kind.Rule, slot = scene.ruleSlots.first().id)
        val content = StepContent.Simulation(SimulationContent(screen, scene), canSaveRule = true)
        val step = LessonStep("rule", null, content)
        val state = LessonPlayerState("lesson", mapOf(step.id to step, "next" to step.copy(id = "next")), listOf(step.id, "next"))
        val draft = state.ruleDraft(step.id, content).copy(value = 5000.0)
        val skipped = state.copy(answers = mapOf(step.id to LessonAnswer.Simulation(rule = draft, skip = true)))

        val returned = skipped.continueReading(1).goBack(2)
        assertEquals(LessonAnswer.Simulation(rule = draft), returned.answers[step.id])
    }

    @Test
    fun matchesEverySharedTrace() {
        val scenes =
            folder
                .listFiles()
                .orEmpty()
                .filter {
                    it.extension == "json" && it.name !in setOf("traces.json", "chapter-case.json")
                }.map { ApiJson.decodeFromString<Situation>(it.readText()) }
                .associateBy({ it.id }, { it.engine() })
        val chapters =
            mapOf("abTest" to ApiJson.decodeFromString<ChapterCase>(folder.resolve("chapter-case.json").readText()).caseSituation())
        val cases =
            ApiJson
                .parseToJsonElement(folder.resolve("traces.json").readText())
                .jsonObject
                .getValue("cases")
                .jsonArray
        for (row in cases) {
            val item = row.jsonObject

            fun field(key: String) = item.getValue(key).jsonPrimitive.content
            val scene = if ("case" in item) chapters.getValue(field("case")) else scenes.getValue(field("situation"))
            val actual =
                scene.runSituation(
                    ApiJson.decodeFromJsonElement(item.getValue("choices")),
                    ApiJson.decodeFromJsonElement(item.getValue("context")),
                )
            val expected = item.getValue("expected").jsonObject
            val result =
                when (expected.getValue("status").jsonPrimitive.content) {
                    "invalid" -> {
                        SituationRun.Invalid
                    }

                    "awaiting" -> {
                        assertEquals(
                            field("name"),
                            expected.getValue("beat").jsonPrimitive.content,
                            (actual as SituationRun.Awaiting).beat.id,
                        )
                        continue
                    }

                    "ended" -> {
                        ApiJson.decodeFromJsonElement<SituationRun.Ended>(JsonObject(expected - "status"))
                    }

                    else -> {
                        error(field("name"))
                    }
                }
            assertEquals(field("name"), result, actual)
        }
    }
}
