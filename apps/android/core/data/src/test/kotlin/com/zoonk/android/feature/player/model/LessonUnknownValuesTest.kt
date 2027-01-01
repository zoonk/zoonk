package com.zoonk.android.feature.player.model

import com.zoonk.android.data.ApiContract
import com.zoonk.android.data.FUTURE_VALUE
import com.zoonk.android.data.UnknownAnswer
import com.zoonk.android.data.recode
import com.zoonk.android.data.unknownAnswer
import com.zoonk.android.data.unknownValuesInside
import com.zoonk.android.feature.activities.play.canDrawFrom
import com.zoonk.android.feature.player.drawing.Drawing
import com.zoonk.android.feature.player.drawing.DrawnLessons
import com.zoonk.android.ui.components.LessonVisual
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonDrawing
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * A lesson's screens hold most of the values the API adds, so one rule covers them all: a screen that needs a value this build
 * doesn't know says to update the app, and a part it can do without is left out. None is ever drawn or graded as something else.
 */
class LessonUnknownValuesTest {
    @Test
    fun aNewValueAnywhereInAScreenIsNeverShownAsAnother() {
        val screens = unknownValuesInside("PlayableLibraryStep")
        assertTrue("${screens.size} fields", screens.size > 100)

        fun content(field: String) = screens.first { it.field == field }.known.jsonObject["content"]

        val explore = content("PlayableLibraryStepExplanation.content.explore")
        val play = content("PlayableLibraryStepActivityContentPlay.fields.instrument")

        val wrong =
            screens.filterNot { screen ->
                // What an exploration expects is read only where there's one, and a score only for a set.
                val on = if (screen.field.isExpected) explore else play.takeIf { "score" in screen.known.jsonObject }
                val known = screen.known.asStep(on).shown(screen.field)
                val unknown = screen.unknown.asStep(on).shown(screen.field)
                if (screen.field.isGoneWithout) known && unknown else known && !unknown
            }

        assertEquals(emptyList<String>(), wrong.map(UnknownAnswer::field))
    }

    @Test
    fun aTutorsDrawingWithANewValueIsLeftOut() {
        val drawings = unknownValuesInside("TutorFigureContent")
        assertTrue("${drawings.size} fields", drawings.size > 8)

        val wrong = drawings.filterNot { lessonDrawing(it.known) != null && lessonDrawing(it.unknown) == null }

        assertEquals(emptyList<String>(), wrong.map(UnknownAnswer::field))
    }

    /** A drawing goes on without a sound it doesn't know; any other new value leaves the lesson to its own words. */
    @Test
    fun aDrawingWithANewValueIsNeverDrawnAsAnother() {
        val drawings = unknownValuesInside("LessonDrawing")
        assertTrue("${drawings.size} fields", drawings.size > 5)

        val wrong =
            drawings.filterNot { drawing ->
                val goesOn = drawing.field.endsWith(".sound")
                drawing.known.asDrawing() != null && (drawing.unknown.asDrawing() != null) == goesOn
            }

        assertEquals(emptyList<String>(), wrong.map(UnknownAnswer::field))
    }

    @Test
    fun aDrawnScreenFromTheFutureShowsItsOwnWords() {
        val written = DrawnLessons.json(DrawnLessons.GEARS).jsonObject
        val steps = written.getValue("steps").jsonArray
        val future =
            steps.map { step ->
                val content = step.jsonObject.getValue("content").jsonObject
                val drawn = content["drawn"]?.jsonObject?.takeIf { step.jsonObject["kind"]?.jsonPrimitive?.content == "explanation" }
                if (drawn == null) {
                    step
                } else {
                    val unknown = JsonObject(drawn + ("kind" to JsonPrimitive(FUTURE_VALUE)))
                    JsonObject(step.jsonObject + ("content" to JsonObject(content + ("drawn" to unknown))))
                }
            }

        val lesson = DrawnLessons.lesson(JsonObject(written + ("steps" to JsonArray(future))))
        val explanations = lesson.steps.mapNotNull { it.content as? StepContent.Explanation }

        assertTrue(explanations.isNotEmpty() && explanations.all { it.drawn == null && it.content.text.isNotBlank() })
        assertEquals(steps.size, lesson.steps.count { it.content !is StepContent.Unsupported })
    }

    @Test
    fun aLessonWhoseDrawingCantBeDrawnKeepsEveryScreen() {
        val lesson = DrawnLessons.lesson(JsonObject(DrawnLessons.json(DrawnLessons.GEARS).jsonObject - "drawing"))

        assertTrue(lesson.steps.none { it.content is StepContent.Unsupported })
        assertTrue(lesson.steps.mapNotNull { it.content as? StepContent.Activity }.all { it.drawn == null && it.frame.hasSupportedCanvas })
    }

    @Test
    fun aQuestionsMapIsReadFromTheApiByTheNameItSent() {
        val visual = ApiJson.decodeFromJsonElement(LessonVisual.serializer(), unknownAnswer("LessonVisualMap.baseMapId"))

        assertEquals(FUTURE_VALUE, (visual as LessonVisual.Map).baseMapId)
    }

    private fun JsonElement.asStep(content: JsonElement?): LessonStep {
        val shown = jsonObject + listOfNotNull(content?.let { "content" to it })
        val step = JsonObject(mapOf("score" to ApiContract.withKnown("PlayScore", "PlayInstrument.id")) + shown)
        return ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), step).toLessonStep(drawing = DRAWING)
    }

    private fun JsonElement.asDrawing() = Drawing.read(ApiJson.decodeFromJsonElement(LessonDrawing.serializer(), this))

    /** Whether the screen shows the part [field] is in. */
    private fun LessonStep.shown(field: String): Boolean {
        if (field.startsWith("LessonStepCitation")) return citation != null
        if (field == "DrawnExplanation") return (content as? StepContent.Explanation)?.drawn != null
        return when (val content = content) {
            is StepContent.Unsupported -> {
                false
            }

            // Without its canvas the step asks for the update.
            is StepContent.Activity -> {
                content.frame.hasSupportedCanvas && content.frame.canDrawFrom(content.score)
            }

            is StepContent.Explanation -> {
                when {
                    field.isExpected -> content.explore?.expected != null
                    "isual" in field -> content.content.visual.isDrawn
                    field.endsWith(".place.kind") -> content.content.place != null
                    else -> content.explore != null
                }
            }

            is StepContent.Fact -> {
                "isual" !in field || content.content.visual.isDrawn
            }

            is StepContent.WorkedExample -> {
                content.content.visual.isDrawn
            }

            is StepContent.SpokenAnswer -> {
                content.listening != null
            }

            else -> {
                true
            }
        }
    }

    /**
     * A map's drawing is read from the API by its name, so a new one is drawn as it is. A set is drawn and judged from its score,
     * never its fields, and goes on without these details of it (`PlayUnknownValuesTest`).
     */
    private val String.isGoneWithout
        get() =
            endsWith("Map.baseMapId") || startsWith("PlayableLibraryStepActivityContentPlay") ||
                startsWith("PlayableLibraryStepExplanationContentExplorePlay") || this in PLAY_DETAILS

    private val String.isExpected get() = endsWith(".exploreExpected") || startsWith("ActivityExpected")

    private val StepVisual?.isDrawn get() = this?.recode<StepVisual, LessonVisual>().let { it != null && it != LessonVisual.Unknown }

    private companion object {
        val DRAWING =
            Drawing.read(ApiJson.decodeFromJsonElement(LessonDrawing.serializer(), unknownValuesInside("LessonDrawing").first().known))
        val PLAY_DETAILS =
            setOf(
                "PlayDrawingHoles.holes.finger",
                "PlayDrawingHoles.holes.hand",
                "PlayInstrument.id",
                "PlayPositionKeys.keys.hand",
                "PlayScorePart.view",
            )
    }
}
