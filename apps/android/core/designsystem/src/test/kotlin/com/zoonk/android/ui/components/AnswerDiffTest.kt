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
    fun showsAMissingMarkThatStandsAloneAsAdded() {
        assertEquals(
            listOf(
                part(Same, "Bonjour "),
                part(Right, "!"),
                part(Same, " Je "),
                part(Wrong, "m'appele"),
                part(Same, " "),
                part(Right, "m'appelle"),
                part(Same, " Marie, et toi "),
                part(Right, "?"),
            ),
            diffAnswer("Bonjour je m'appele Marie et toi", "Bonjour ! Je m'appelle Marie, et toi ?"),
        )
        assertEquals(
            listOf(part(Same, "Bonjour "), part(Right, "! Je"), part(Same, " m'appelle Marie")),
            diffAnswer("Bonjour m'appelle Marie", "Bonjour ! Je m'appelle Marie"),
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
        assertEquals(
            listOf(part(Same, "I ate "), part(Wrong, "a"), part(Same, " "), part(Right, "an"), part(Same, " apple.")),
            placeCorrections("I ate a apple.", listOf(AnswerFix(wrong = "a", right = "an"))),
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
                part(Wrong, "fabor"),
                part(Same, " "),
                part(Right, "favor"),
                part(Same, "!"),
            ),
            placeCorrections(
                "Quero dois pão, por fabor.",
                listOf(AnswerFix(wrong = "pão,", right = "pães,"), AnswerFix(wrong = "fabor.", right = "favor!")),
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
    fun leavesAWordThatDiffersOnlyInCaseOrPunctuationUnstruck() {
        assertEquals(
            listOf(part(Same, "There "), part(Wrong, "is"), part(Same, " "), part(Right, "are"), part(Same, " two bedrooms.")),
            placeCorrections(
                "there is two bedrooms",
                listOf(AnswerFix(wrong = "there is two bedrooms", right = "There are two bedrooms.")),
            ),
        )
    }

    @Test
    fun keepsTheSpacesAtACorrectionsEndsInTheSentence() {
        assertEquals(
            listOf(part(Same, "There "), part(Wrong, "is"), part(Same, " "), part(Right, "are"), part(Same, " two rooms.")),
            placeCorrections("There is two rooms.", listOf(AnswerFix(wrong = "is ", right = "are "))),
        )
    }

    @Test
    fun narrowsAChangeInAScriptWithoutSpacesToTheCharactersThatDiffer() {
        assertEquals(
            listOf(part(Same, "私は"), part(Wrong, "犬"), part(Same, " "), part(Right, "猫"), part(Same, "が好きです。")),
            placeCorrections("私は犬が好きです。", listOf(AnswerFix(wrong = "私は犬が好きです。", right = "私は猫が好きです。"))),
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
