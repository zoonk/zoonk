package com.zoonk.android.feature.player.model

import com.zoonk.android.data.ApiContract
import com.zoonk.android.data.FUTURE_VALUE
import com.zoonk.android.data.UnknownAnswer
import com.zoonk.android.data.recode
import com.zoonk.android.data.unknownAnswer
import com.zoonk.android.data.unknownValuesInside
import com.zoonk.android.feature.activities.play.canDrawFrom
import com.zoonk.android.ui.components.LessonVisual
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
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
        assertTrue("${drawings.size} fields", drawings.size > 30)

        val wrong = drawings.filterNot { lessonDrawing(it.known) != null && lessonDrawing(it.unknown) == null }

        assertEquals(emptyList<String>(), wrong.map(UnknownAnswer::field))
    }

    @Test
    fun aQuestionsMapIsReadFromTheApiByTheNameItSent() {
        val visual = ApiJson.decodeFromJsonElement(LessonVisual.serializer(), unknownAnswer("LessonVisualMap.baseMapId"))

        assertEquals(FUTURE_VALUE, (visual as LessonVisual.Map).baseMapId)
    }

    private fun JsonElement.asStep(content: JsonElement?): LessonStep {
        val shown = jsonObject + listOfNotNull(content?.let { "content" to it })
        val step = JsonObject(mapOf("score" to ApiContract.withKnown("PlayScore", "PlayInstrument.id")) + shown)
        return ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), step).toLessonStep()
    }

    /** Whether the screen shows the part [field] is in. */
    private fun LessonStep.shown(field: String): Boolean {
        if (field.startsWith("LessonStepCitation")) return citation != null
        return when (val content = content) {
            is StepContent.Unsupported -> {
                false
            }

            // Without its canvas the step asks for the update. Without its guide the practice is played whole on that canvas.
            is StepContent.Activity -> {
                val isDrawn = content.frame.hasSupportedCanvas && content.frame.canDrawFrom(content.score)
                if (field.isInGuide) isDrawn && content.guide != null else isDrawn
            }

            is StepContent.Explanation -> {
                when {
                    field.isExpected -> content.explore?.expected != null
                    "isual" in field -> content.content.visual.isDrawn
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

    /** A practice's step holds an answer only where its guide shows one. */
    private val String.isInGuide get() = GUIDE_PARTS.any(::startsWith)

    private val String.isExpected get() = endsWith(".exploreExpected") || startsWith("ActivityExpected")

    private val StepVisual?.isDrawn get() = this?.recode<StepVisual, LessonVisual>().let { it != null && it != LessonVisual.Unknown }

    private companion object {
        val GUIDE_PARTS = listOf("Guide", "LessonStepAnswerActivityAnswer", "PlayedPart")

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
