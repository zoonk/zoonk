package com.zoonk.android.feature.activities.play

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.FUTURE_VALUE
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonAnswer
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepAnswerOutput
import com.zoonk.api.models.PlayDrawing
import com.zoonk.api.models.PlayDrawingHoles
import com.zoonk.api.models.PlayInstrument
import com.zoonk.api.models.PlayPosition
import com.zoonk.api.models.PlayPositionKeys
import com.zoonk.api.models.PlayScore
import com.zoonk.api.models.PlayScoreChord
import com.zoonk.api.models.PlayScoreNote
import com.zoonk.api.models.PlayScorePart
import com.zoonk.api.models.PlayScoreStep
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** A set with a detail newer than the build is played without it, and never says another in its place. */
@RunWith(AndroidJUnit4::class)
class PlayUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private fun score(name: String): PlayScore = requireNotNull((PlaySets.step(name).content as StepContent.Activity).score)

    private fun PlayScore.set(): PlaySet = requireNotNull(toPlaySet())

    @Test
    fun aPartShownInANewWayIsPlayedInBlocks() {
        val guitar = score("onTheBeat")
        val view = unknownValue<PlayScorePart>("PlayScorePart.view").view

        val shown = guitar.copy(parts = guitar.parts.map { it.copy(view = view) }).set()

        assertEquals(guitar.set().copy(parts = guitar.set().parts.map { it.copy(view = PlayPart.View.Blocks) }), shown)
    }

    @Test
    fun aNewInstrumentIsPlayedFromItsOwnDrawingAndTunedApartFromTheOthers() {
        val guitar = score("guitar")
        val id = unknownValue<PlayInstrument>("PlayInstrument.id").id

        val new = guitar.copy(instrument = guitar.instrument.copy(id = id)).set()

        assertEquals(guitar.set(), new.copy(instrument = guitar.set().instrument))
        val tuned = TunedOnDevice(ApplicationProvider.getApplicationContext())
        tuned.keepTuned(guitar.set().instrument)
        assertFalse(tuned.needsTuning(guitar.set().instrument))
        assertTrue(tuned.needsTuning(new.instrument))
    }

    @Test
    fun aHoleClosedByANewFingerOrHandIsDrawnAndNotSaid() {
        val flute = score("flute")
        val drawing = (flute.instrument.drawing as PlayDrawing.PlayDrawingHolesValue).value
        val finger = unknownValue<PlayDrawingHoles>("PlayDrawingHoles.holes.finger").holes.first().finger
        val hand = unknownValue<PlayDrawingHoles>("PlayDrawingHoles.holes.hand").holes.first().hand
        val shown = ShownWords(compose)

        fun words(holes: PlayDrawingHoles) =
            shown.of {
                NewThing(flute.copy(instrument = flute.instrument.copy(drawing = PlayDrawing.PlayDrawingHolesValue(holes))).set())
            }

        val leftThumb = appString(R.string.activities_play_left_thumb)
        assertTrue(words(drawing).any { leftThumb in it })

        listOf(
            drawing.copy(holes = drawing.holes.map { it.copy(finger = finger) }),
            drawing.copy(holes = drawing.holes.map { it.copy(hand = hand) }),
        ).forEach { holes ->
            assertEquals(words(drawing).drop(1), words(holes).drop(1))
            assertFalse(words(holes).any { leftThumb in it || appString(R.string.activities_play_no_fingers) in it })
        }
    }

    @Test
    fun aKeyPressedByANewHandIsDrawnAndSaidByNeither() {
        val piano = score("piano")
        val hand = unknownValue<PlayPositionKeys>("PlayPositionKeys.keys.hand").propertyKeys.first().hand

        fun PlayPosition.newHand(): PlayPosition {
            val keys = (this as PlayPosition.PlayPositionKeysValue).value
            return PlayPosition.PlayPositionKeysValue(keys.copy(propertyKeys = keys.propertyKeys.map { it.copy(hand = hand) }))
        }

        fun PlayScoreStep.newHand(): PlayScoreStep =
            when (this) {
                is PlayScoreStep.PlayScoreNoteValue -> note(value.copy(position = value.position.newHand()))
                is PlayScoreStep.PlayScoreChordValue -> chord(value.copy(position = value.position.newHand()))
                else -> this
            }

        val shown = ShownWords(compose)

        fun words(score: PlayScore) = shown.of { NewThing(score.set()) }

        fun saysAHand(words: List<String>) = words.any { word -> HANDS.any { word.contains(it, ignoreCase = true) } }

        val new = words(piano.copy(parts = piano.parts.map { part -> part.copy(steps = part.steps.map { it.newHand() }) }))
        assertTrue(saysAHand(words(piano)))
        assertFalse(saysAHand(new))
        assertEquals(words(piano).drop(1), new.drop(1))
    }

    @Test
    fun aSavedSetWithAMarkThisBuildCannotReadIsNotShownAsAnother() {
        fun saved(mark: String): LessonStepAnswerOutput =
            ApiJson.decodeFromString(
                """{"kind":"activity","answer":{"kind":"played","listened":true,
                    "parts":[{"key":"em-d/change","marks":["heard","$mark"],"tempo":60}]}}""",
            )

        assertTrue(saved("missed").toLessonAnswer() is LessonAnswer.Activity)
        assertNull(saved(FUTURE_VALUE).toLessonAnswer())
    }

    private fun note(value: PlayScoreNote) = PlayScoreStep.PlayScoreNoteValue(value)

    private fun chord(value: PlayScoreChord) = PlayScoreStep.PlayScoreChordValue(value)

    private companion object {
        val HANDS = listOf("left hand", "right hand")
    }
}
