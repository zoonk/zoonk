package com.zoonk.android.feature.player.model

import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.PlaySetView
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import java.io.File

/** Core's `play-sets.json`: every kind of instrument as the API sends it. */
class PlaySetsTest {
    private val fixtures = ApiJson.parseToJsonElement(File(System.getProperty("zoonk.playSets")!!).readText()).jsonObject

    @Test
    fun everySetKeepsItsWholeScoreThroughTheApp() {
        val steps = fixtures.getValue("steps").jsonObject
        assertEquals(8, steps.size)

        steps.forEach { (name, sent) ->
            val step = ApiJson.decodeFromJsonElement<PlayableLibraryStep>(sent).toLessonStep()
            val content = step.content as StepContent.Activity
            assertEquals(name, sent.jsonObject.getValue("score").plain(), ApiJson.encodeToJsonElement(content.score).plain())
        }

        val newThing = fixtures.getValue("explanation")
        val explanation = ApiJson.decodeFromJsonElement<PlayableLibraryStep>(newThing).toLessonStep().content as StepContent.Explanation
        assertEquals(newThing.jsonObject.getValue("score").plain(), ApiJson.encodeToJsonElement(explanation.explore?.score).plain())
    }

    @Test
    fun aBlocksSetAndEveryAnswerRoundTrip() {
        val block = fixtures.getValue("block")
        assertEquals(block.plain(), ApiJson.encodeToJsonElement(ApiJson.decodeFromJsonElement<PlaySetView>(block)).plain())
        assertNotNull(ApiJson.decodeFromJsonElement<PlaySetView>(block).played)

        fixtures.getValue("answers").jsonObject.forEach { (name, sent) ->
            assertEquals(name, sent.plain(), ApiJson.encodeToJsonElement(ApiJson.decodeFromJsonElement<LessonStepAnswer>(sent)).plain())
        }
    }

    /** The app may write 1 as 1.0 and leave a null field out; a string that isn't played stays null. */
    private fun JsonElement.plain(): Any? =
        when (this) {
            is JsonNull -> null
            is JsonObject -> filterValues { it !is JsonNull }.mapValues { (_, value) -> value.plain() }
            is JsonArray -> map { it.plain() }
            is JsonPrimitive -> if (isString) content else doubleOrNull ?: content
        }
}
