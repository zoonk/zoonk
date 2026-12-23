package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import org.junit.Assert.assertEquals
import org.junit.Test

/** The cases of main's `live-call-transcript.test.ts`. */
class LiveCallTranscriptTest {
    private fun transcript(vararg words: LiveCallEvent.Words) =
        words.fold(emptyList<TranscriptTurn>()) { turns, next -> turns.adding(next) }

    private fun character(text: String) = LanguageConversationTurn(Speaker.CHARACTER, text)

    private fun learner(text: String) = LanguageConversationTurn(Speaker.LEARNER, text)

    @Test
    fun whatASpeakerSaidUntilTheOtherOneTalksIsOneTurn() {
        assertEquals(
            listOf(
                character("Hi! Are you calling about the flat?"),
                learner("Yes, is it still available?"),
                character("It is."),
            ),
            transcript(
                characterSays("Hi! Are you", startMs = 0),
                characterSays(" calling about the flat?", startMs = 900),
                learnerSays("Yes, is it", startMs = 3000),
                learnerSays(" still available?", startMs = 4000),
                characterSays("It is.", startMs = 6000),
            ).conversationTurns,
        )
    }

    @Test
    fun lateWordsGoWhereTheyWereSaidEvenInsideWhatASpeakerAlreadySaid() {
        assertEquals(
            listOf(learner("I like it."), character("Really?"), learner("Yes.")),
            transcript(
                learnerSays("I", startMs = 0),
                learnerSays(" Yes.", startMs = 900),
                characterSays("Really?", startMs = 500),
                learnerSays(" like it.", startMs = 100),
            ).conversationTurns,
        )
    }

    @Test
    fun twoStretchesOfOneSpeakerArePartedWithASpaceUnlessTheyBringTheirOwn() {
        assertEquals(
            listOf(character("It's still available. Are you there? $2,400")),
            transcript(
                characterSays("It's still available.", "a"),
                characterSays("Are you there?", "b"),
                characterSays(" $2,", "c"),
                characterSays("400", "c"),
            ).conversationTurns,
        )
    }

    @Test
    fun aTypedReplyStandsAloneAndLateWordsNeverGoBeforeIt() {
        assertEquals(
            listOf(learner("Hello?"), learner("Saturday?"), learner("And the deposit?")),
            transcript(learnerSays("Hello?", startMs = 5000))
                .addingTypedReply("Saturday?")
                .adding(learnerSays("And the deposit?", startMs = 4000))
                .conversationTurns,
        )
    }

    @Test
    fun aNewConnectionsWordsNeverGoInsideOrJoinTheEarlierTurns() {
        val earlier =
            transcript(
                learnerSays("Is it", startMs = 8000),
                learnerSays(" still free?", startMs = 9000),
            ).carriedOver

        assertEquals(listOf(TranscriptTurn(Speaker.LEARNER, "Is it still free?")), earlier)
        assertEquals(
            listOf(learner("Is it still free?"), learner("Hello?")),
            earlier.adding(learnerSays("Hello?", startMs = 100)).conversationTurns,
        )
    }

    @Test
    fun savedTurnsAreTrimmedNeverBlankAndALongCallKeepsItsLatest() {
        val turns =
            listOf(TranscriptTurn(Speaker.LEARNER, "  ")) +
                List(300) { TranscriptTurn(Speaker.LEARNER, "Sí $it") } +
                TranscriptTurn(Speaker.CHARACTER, " ${"a".repeat(2100)} ")

        val saved = turns.conversationTurns

        assertEquals(300, saved.size)
        assertEquals("Sí 1", saved.first().text)
        assertEquals(character("a".repeat(2000)), saved.last())
    }
}
