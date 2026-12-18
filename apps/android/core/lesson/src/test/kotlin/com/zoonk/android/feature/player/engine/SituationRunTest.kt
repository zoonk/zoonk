package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.ChapterCase
import com.zoonk.android.feature.player.model.SimulationContent
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.caseSituation
import com.zoonk.android.feature.player.model.engine
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SituationCarriedWorld
import com.zoonk.api.models.SituationCarriedWorldPendingInner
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
