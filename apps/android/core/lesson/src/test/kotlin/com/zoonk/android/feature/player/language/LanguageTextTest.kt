package com.zoonk.android.feature.player.language

import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.AnswerResult.Right
import com.zoonk.android.ui.components.AnswerResult.Wrong
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cases come from main's tests of the same rules, so both platforms read text alike. */
class LanguageTextTest {
    @Test
    fun aSentenceInQuotesLosesThemUnlessQuotesInsideWouldStandAlone() {
        assertEquals("hello there", stripWrappingQuotes("  \"hello there\"  "))
        assertEquals("hello there", stripWrappingQuotes("“hello there”"))
        assertEquals("\"hello there", stripWrappingQuotes("\"hello there"))
        assertEquals("He said \"wait\" and left.", stripWrappingQuotes("He said \"wait\" and left."))
        assertEquals("\"", stripWrappingQuotes("\""))
        assertEquals("It's ready", stripWrappingQuotes("'It's ready'"))
        assertEquals("It’s ready", stripWrappingQuotes("‘It’s ready’"))
        val quoted = "\"this\" should preserve quotes in the first and last \"words\""
        assertEquals(quoted, stripWrappingQuotes(quoted))
    }

    @Test
    fun wordsKeepTheirPunctuationAndTextWithoutSpacesSplitsAtWordBoundaries() {
        assertEquals(listOf("Yo", "veo", "un", "gato."), segmentWords("Yo veo un gato."))
        assertEquals(listOf("a", "b", "c"), segmentWords("a  b  c"))
        assertEquals(listOf("Comment", "allez-vous?"), segmentWords("Comment allez-vous ?"))
        assertEquals(listOf("Oui,", "je", "suis", "là!"), segmentWords("Oui , je suis là !"))
        assertEquals(listOf("gato-prueba"), segmentWords("gato-prueba"))
        assertEquals(listOf("l'heure"), segmentWords("l'heure"))
        assertEquals(listOf("¿Hola?"), segmentWords("¿Hola?"))
        assertEquals(listOf("猫"), segmentWords("猫"))
        assertEquals(emptyList<String>(), segmentWords(""))
        val japanese = segmentWords("あのきれいな花")
        assertTrue(japanese.toString(), japanese.size > 1 && japanese.joinToString("") == "あのきれいな花")
    }

    @Test
    fun anArrangedWordIsKeyedWithoutItsPunctuationOrCaseAsCoreDoes() {
        assertEquals(arrangeWordKey("走って、"), arrangeWordKey("走って。"))
        assertEquals("marie", arrangeWordKey("Marie."))
        assertEquals("कम", arrangeWordKey("कम"))
        assertTrue(arrangeWordKey("कम") != arrangeWordKey("काम"))
    }

    @Test
    fun oneMovedWordDoesNotMakeTheFollowingWordsWrong() {
        val miss = StepResult(isCorrect = false)
        val rent = listOf("How", "much", "is", "the", "rent?")
        val built = listOf("how", "much", "the", "rent", "is")
        assertEquals(listOf(Right, Right, Right, Right, Wrong), tileMarks(miss, built, rent))
        assertEquals(listOf(Right, Right, Right, Right), tileMarks(miss, rent.drop(1), rent))
        assertEquals(listOf(Wrong, Right, Right, Right), tileMarks(miss, listOf("b", "a", "b", "c"), listOf("a", "b", "c")))
        assertEquals(listOf(Wrong, Right), tileMarks(miss, listOf("b", "a"), listOf("a", "b")))
        assertEquals(List(5) { Right }, tileMarks(StepResult(isCorrect = true), built, rent))
    }

    @Test
    fun aReplyTheServerDidNotCheckShowsNoMarks() {
        val unchecked = StepResult(isCorrect = false, checked = false)
        assertEquals(
            emptyList<AnswerResult>(),
            tileMarks(unchecked, listOf("near", "the", "station"), listOf("Is", "it", "near", "the", "station?")),
        )
    }

    @Test
    fun repeatedWordsKeepTheirOwnSlotsEvenAfterRemovingTheFirstOne() {
        val bank = listOf("the", "cat", "the").map { WordBankOption(null, null, null, it) }
        val restored = restoreWords(bank, listOf("the", "the", "cat"))
        assertEquals(listOf(0, 2, 1), restored.map { it.bankIndex })
        assertEquals(listOf(false, true, true), usedTiles(bank, restored.drop(1)))
        assertEquals(listOf(false, false, true), usedTiles(bank, listOf(null, PlacedWord("the", 2))))
    }

    @Test
    fun japaneseInTheLearnersLanguageSplitsIntoPhrases() {
        assertEquals(listOf("私は", "学生です。"), segmentLearnerWords("私は学生です。"))
        assertEquals(listOf("毎朝", "コーヒーを", "飲みます。"), segmentLearnerWords("毎朝コーヒーを飲みます。"))
        assertEquals(listOf("この", "本はとても", "面白かったです。"), segmentLearnerWords("この本はとても面白かったです。"))
        assertEquals(listOf("彼は", "「はい」と", "言った。"), segmentLearnerWords("彼は「はい」と言った。"))
        assertEquals(listOf("私は", "iPhone", "15を", "使います"), segmentLearnerWords("私はiPhone 15を使います"))
        assertEquals(listOf("コーヒー・ケーキ", "3個"), segmentLearnerWords("コーヒー・ケーキ3個"))
        assertEquals(listOf("東京", "ﾊﾞｽに", "乗る"), segmentLearnerWords("東京ﾊﾞｽに乗る"))
        assertEquals(listOf("東京大学"), segmentLearnerWords("東京大学"))
        assertEquals(listOf("私は", "毎日", "写真を", "撮ります"), segmentLearnerWords("私は毎日写真を撮ります"))
        assertEquals(listOf("毎日", "勉強します。"), segmentLearnerWords("毎日勉強します。"))
        assertEquals(listOf("来週", "東京駅で", "会いましょう。"), segmentLearnerWords("来週東京駅で会いましょう。"))
        assertEquals(listOf("今日中に", "来週末の", "予定を", "決めます。"), segmentLearnerWords("今日中に来週末の予定を決めます。"))
        assertEquals(listOf("毎日新聞を", "読みます。"), segmentLearnerWords("毎日新聞を読みます。"))
        assertEquals(listOf("明日香村に", "行きます。"), segmentLearnerWords("明日香村に行きます。"))
        assertEquals(listOf("毎日曜日に", "泳ぎます。"), segmentLearnerWords("毎日曜日に泳ぎます。"))
        assertEquals(listOf("今日子さんに", "会います。"), segmentLearnerWords("今日子さんに会います。"))
        assertEquals(listOf("今日", "子供と", "出かけます。"), segmentLearnerWords("今日子供と出かけます。"))
        assertEquals(listOf("毎日、", "写真を", "撮ります。"), segmentLearnerWords("毎日、写真を撮ります。"))
        assertEquals(listOf("毎日", "Netflixを", "見ます。"), segmentLearnerWords("毎日Netflixを見ます。"))
        assertEquals(listOf("今日", "2時に", "会います。"), segmentLearnerWords("今日2時に会います。"))
        assertEquals(listOf("Oui,", "je", "suis", "là!"), segmentLearnerWords("Oui , je suis là !"))
        assertEquals(listOf("저는", "학생이에요."), segmentLearnerWords("저는 학생이에요."))
    }

    @Test
    fun wordsAreCountedInTextWithAndWithoutSpaces() {
        assertEquals(6, countWords("Yo veo un gato - ¿y tú?"))
        assertTrue(countWords("私は学生です。毎朝コーヒーを飲みます。") >= 8)
    }

    @Test
    fun theRomanizationHidesOnlyTheAnswersWholeWord() {
        assertNull(templateRomanization("o", null))
        assertEquals("okane o onegai shimasu.", templateRomanization(null, "okane o onegai shimasu."))
        assertEquals("okane ____ onegai shimasu.", templateRomanization("o", "okane o onegai shimasu."))
        assertEquals("____ okane onegai shimasu.", templateRomanization("o", "o okane onegai shimasu."))
        assertEquals("watashi wa ____.", templateRomanization("o", "watashi wa o."))
        assertEquals("____, sore wa ii desu.", templateRomanization("o", "o, sore wa ii desu."))
        assertEquals("____ o shimasu", templateRomanization("o", "o o shimasu"))
        assertEquals("say hello ____ now", templateRomanization("(world)", "say hello (world) now"))
        assertEquals("say ____ smith now", templateRomanization("mr.", "say mr. smith now"))
    }
}
