package com.zoonk.android.ui.components

import com.zoonk.android.ui.components.AnswerDiffKind.Right
import com.zoonk.android.ui.components.AnswerDiffKind.Same
import com.zoonk.android.ui.components.AnswerDiffKind.Wrong
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AnswerDiffTest {
    @Test
    fun putsTheLearnersWrongWordBeforeTheRightOneWithPunctuationInNeither() {
        assertEquals(
            listOf(part(Same, "Quero dois "), part(Wrong, "pão"), part(Same, " "), part(Right, "pães"), part(Same, ", por favor.")),
            diffAnswer("Quero dois pão por favor", "Quero dois pães, por favor."),
        )
    }

    @Test
    fun showsAWordTheLearnerLeftOutAndOneTheyAdded() {
        assertEquals(
            listOf(part(Same, "Eu "), part(Right, "não"), part(Same, " quero "), part(Wrong, "muito"), part(Same, " pão")),
            diffAnswer("Eu quero muito pão", "Eu não quero pão"),
        )
    }

    @Test
    fun hasNoDiffWhenOnlyCaseAndPunctuationDiffer() {
        assertNull(diffAnswer("dois pães por favor", "Dois pães, por favor."))
    }

    @Test
    fun hasNoDiffWhenTheSentencesShareTooLittle() {
        assertNull(diffAnswer("Boa noite", "Quero dois pães, por favor."))
    }

    @Test
    fun placesEachCorrectionInTheLearnersSentence() {
        assertEquals(
            listOf(part(Same, "Dois "), part(Wrong, "pão"), part(Same, " "), part(Right, "pães"), part(Same, ", por favor.")),
            placeCorrections("Dois pão, por favor.", listOf(AnswerFix(wrong = "pão", right = "pães"))),
        )
    }

    @Test
    fun leavesAWrongPartsPunctuationInTheSentenceUnlessTheFixChangesIt() {
        assertEquals(
            listOf(
                part(Same, "Quero dois "),
                part(Wrong, "pão"),
                part(Same, " "),
                part(Right, "pães"),
                part(Same, ", por "),
                part(Wrong, "favor."),
                part(Same, " "),
                part(Right, "favor!"),
            ),
            placeCorrections(
                "Quero dois pão, por favor.",
                listOf(AnswerFix(wrong = "pão,", right = "pães,"), AnswerFix(wrong = "favor.", right = "favor!")),
            ),
        )
    }

    @Test
    fun strikesOnlyTheWordsAWideCorrectionChanges() {
        assertEquals(
            listOf(
                part(Same, "There "),
                part(Wrong, "is"),
                part(Same, " "),
                part(Right, "are"),
                part(Same, " two "),
                part(Wrong, "bedroom"),
                part(Same, " "),
                part(Right, "bedrooms"),
                part(Same, " and there "),
                part(Wrong, "are"),
                part(Same, " "),
                part(Right, "is"),
                part(Same, " a big kitchen."),
            ),
            placeCorrections(
                "There is two bedroom and there are a big kitchen.",
                listOf(
                    AnswerFix(wrong = "There is two bedroom", right = "There are two bedrooms"),
                    AnswerFix(wrong = "there are a big kitchen", right = "there is a big kitchen"),
                ),
            ),
        )
    }

    @Test
    fun givesUpWhenAWrongPartIsntInTheSentence() {
        assertNull(placeCorrections("Dois pão", listOf(AnswerFix(wrong = "pao", right = "pães"))))
    }

    private fun part(
        kind: AnswerDiffKind,
        text: String,
    ) = AnswerDiffPart(kind, text)
}
