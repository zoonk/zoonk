package com.zoonk.android.feature.player.model

import com.zoonk.android.data.FUTURE_VALUE
import com.zoonk.android.data.UnknownAnswer
import com.zoonk.android.data.recode
import com.zoonk.android.data.unknownAnswer
import com.zoonk.android.data.unknownValuesInside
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
        val explore = screens.first { it.field == "PlayableLibraryStepExplanation.content.explore" }.known.jsonObject

        val wrong =
            screens.filterNot { screen ->
                // What an exploration expects is read only where there's one.
                val on = if (screen.field.isExpected) explore.getValue("content") else null
                val known = screen.known.asStep(on).shown(screen.field)
                val unknown = screen.unknown.asStep(on).shown(screen.field)
                // A map's drawing is read from the API by its name, so a new one is drawn as it is.
                if (screen.field.endsWith("Map.baseMapId")) known && unknown else known && !unknown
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
        val step = if (content == null) this else JsonObject(jsonObject + ("content" to content))
        return ApiJson.decodeFromJsonElement(PlayableLibraryStep.serializer(), step).toLessonStep()
    }

    /** Whether the screen shows the part [field] is in. */
    private fun LessonStep.shown(field: String): Boolean {
        if (field.startsWith("LessonStepCitation")) return citation != null
        return when (val content = content) {
            is StepContent.Unsupported -> {
                false
            }

            // Without its canvas the step asks for the update.
            is StepContent.Activity -> {
                content.frame.hasSupportedCanvas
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

    private val String.isExpected get() = endsWith(".exploreExpected") || startsWith("ActivityExpected")

    private val StepVisual?.isDrawn get() = this?.recode<StepVisual, LessonVisual>().let { it != null && it != LessonVisual.Unknown }
}
