package com.zoonk.android.feature.player.language

import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.SpokenMode
import com.zoonk.android.feature.player.engine.isUnspeakable
import com.zoonk.android.feature.player.engine.shownStep
import com.zoonk.android.feature.player.engine.spokenMode
import com.zoonk.android.feature.player.model.LanguageExercise
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SpokenAnswerFromMemory
import com.zoonk.android.feature.player.model.SpokenAnswerStepContent
import com.zoonk.android.feature.player.model.SpokenHeard
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.ApiJson
import com.zoonk.api.models.WordTile
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CantListenTest {
    private val listening =
        ApiJson.decodeFromString(
            LanguageExercise.serializer(),
            """
            {"content":{},"fillBlankOptions":[],"id":"00000000-0000-4000-8000-000000000001","kind":"listening",
             "matchColumnsRightItems":[],"position":0,"readingPromptWords":[],
             "sentence":{"audioUrl":"$AUDIO","distractors":[],"explanation":null,"id":"s-1","ordersPending":false,
               "otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":false,"romanization":null,"sentence":"Tengo hambre.",
               "translation":"I'm hungry.","translationDistractors":[]},
             "sentenceWordOptions":[],"translationOptions":[],"vocabularyOptions":[],"word":null,"wordBankOptions":[]}
            """.trimIndent(),
        )

    private val listeningStep = LessonStep("hear", null, StepContent.Language(StepKind.Listening, listening, wordHints = null))

    private val spoken =
        StepContent.SpokenAnswer(
            SpokenAnswerStepContent(
                language = "es",
                prompt = "Say that you're hungry",
                targetText = "Tengo hambre",
                translation = "I'm hungry",
            ),
            listening = listening,
        )

    private val spokenStep = LessonStep("say", null, spoken)

    private val unanswered =
        LessonPlayerState("lesson", mapOf(listeningStep.id to listeningStep, spokenStep.id to spokenStep), listOf("say"))

    @Test
    fun aLineFromMemoryIsBuiltByALearnerWhoCantTalk() {
        val tile = WordTile(audioUrl = null, romanization = null, translation = null, word = "Tengo")
        val step = LessonStep("say", null, spoken.copy(fromMemory = SpokenAnswerFromMemory(listOf(tile))))
        val built = unanswered.shownStep(step, cantTalk = true, cantListen = true).content as StepContent.Language

        assertEquals(SpokenMode.Speak, unanswered.spokenMode(step, cantTalk = false, cantListen = false))
        assertEquals(SpokenMode.Build, unanswered.spokenMode(step, cantTalk = true, cantListen = false))
        assertEquals(StepKind.Reading, built.kind)
        assertEquals(listOf(tile), built.exercise.toExercise()?.wordBankOptions)
        assertEquals(listOf(ReadingPromptWord(translation = null, word = "I'm hungry.")), built.exercise.toExercise()?.readingPromptWords)
    }

    @Test
    fun aLineToSayIsHeardOnlyWhileItsShown() {
        val memory = LessonStep("say", null, spoken.copy(fromMemory = SpokenAnswerFromMemory(emptyList())))
        val sound = { step: LessonStep, state: LessonPlayerState -> lineAudioUrl(step, state, cantTalk = false, cantListen = false) }

        assertEquals(AUDIO, sound(spokenStep, unanswered))
        assertNull(sound(memory, unanswered))
        assertEquals(AUDIO, sound(memory, unanswered.copy(helped = listOf("say"))))
        assertEquals(AUDIO, sound(memory, unanswered.copy(results = mapOf("say" to StepResult(isCorrect = false)))))
    }

    @Test
    fun aSentenceToHearPlaysUntilTheLearnerCantListen() {
        assertEquals(AUDIO, shownPromptUrl(listeningStep, unanswered, cantTalk = false, cantListen = false))
        assertNull(shownPromptUrl(listeningStep, unanswered, cantTalk = false, cantListen = true))
    }

    @Test
    fun aSpokenScreenCanStayOpenAsATranslationWhenTheLearnerCantTalkOrListen() {
        assertEquals(SpokenMode.Listen, unanswered.spokenMode(spokenStep, cantTalk = true, cantListen = false))
        assertEquals(StepKind.Listening, unanswered.shownStep(spokenStep, cantTalk = true, cantListen = false).kind)
        assertEquals(AUDIO, shownPromptUrl(spokenStep, unanswered, cantTalk = true, cantListen = false))

        assertEquals(SpokenMode.Listen, unanswered.spokenMode(spokenStep, cantTalk = true, cantListen = true))
        assertNull(shownPromptUrl(spokenStep, unanswered, cantTalk = true, cantListen = true))
        assertFalse(spokenStep.isUnspeakable(cantListen = true))
        assertFalse(spokenStep.isUnspeakable(cantListen = false))

        assertEquals(SpokenMode.Speak, unanswered.spokenMode(spokenStep, cantTalk = false, cantListen = true))
    }

    @Test
    fun aSpokenScreenWithNothingToHearHasNoAnswerOnceTheLearnerCantTalk() {
        val unheard = spokenStep.copy(content = spoken.copy(listening = null))
        val state = unanswered.copy(steps = mapOf(unheard.id to unheard))

        assertNull(state.spokenMode(unheard, cantTalk = true, cantListen = false))
        assertTrue(unheard.isUnspeakable(cantListen = false))
        assertEquals(SpokenMode.Speak, state.spokenMode(unheard, cantTalk = false, cantListen = false))
    }

    @Test
    fun aSpokenScreenAnsweredByEarStaysHeardOnceTheLearnerCanTalkAgain() {
        val heard = unanswered.copy(answers = mapOf("say" to LessonAnswer.Listening(listOf("I'm", "hungry."))))

        assertEquals(SpokenMode.Listen, heard.spokenMode(spokenStep, cantTalk = false, cantListen = false))
        assertEquals(StepKind.Listening, heard.shownStep(spokenStep, cantTalk = false, cantListen = false).kind)
        assertEquals(AUDIO, shownPromptUrl(spokenStep, heard, cantTalk = false, cantListen = false))
    }

    @Test
    fun aSpokenScreenSaidOutLoudStaysSaidOnceTheLearnerCantTalk() {
        val said =
            unanswered.copy(
                results = mapOf("say" to StepResult(isCorrect = true, heard = SpokenHeard("Tengo hambre", emptyList(), emptyList()))),
            )

        assertEquals(SpokenMode.Speak, said.spokenMode(spokenStep, cantTalk = true, cantListen = false))
        assertNull(shownPromptUrl(spokenStep, said, cantTalk = true, cantListen = false))
    }

    @Test
    fun aSpokenScreenAnOlderAppTypedStillShowsItsTypedAnswer() {
        val typed = unanswered.copy(answers = mapOf("say" to LessonAnswer.Spoken("Tengo hambre")))

        assertEquals(SpokenMode.Typed, typed.spokenMode(spokenStep, cantTalk = false, cantListen = false))
        assertEquals(SpokenMode.Typed, typed.spokenMode(spokenStep, cantTalk = true, cantListen = true))
    }

    private companion object {
        const val AUDIO = "https://audio.zoonk.test/sentence.mp3"
    }
}
