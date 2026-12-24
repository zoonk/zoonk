package com.zoonk.android.feature.livecall

import com.zoonk.api.models.LanguageConversationTurn
import com.zoonk.api.models.LanguageConversationTurn.Speaker
import com.zoonk.api.models.LiveCallSdpResponse.Protocol
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The timelines and results of main's `live-call-wire.test.ts`. */
class LiveCallWireTest {
    /** Google's events for one exchange, as recorded on a call. */
    private val exchange =
        listOf(
            """{"event_type":"interaction.connected"}""",
            """{"event_type":"interaction.status_update","status":"in_progress"}""",
            """{"event_type":"output.transcript.start","source":"user","transcript_id":"tr_1"}""",
            """{"event_type":"output.transcript.delta","text":"Is it still free?","transcript_id":"tr_1","transcription_type":"final"}""",
            """{"event_type":"output.transcript.stop","transcript_id":"tr_1"}""",
            """{"event_type":"output.audio.start","stream_id":"out_1"}""",
            """{"event_type":"output.transcript.start","source":"model","transcript_id":"tr_2"}""",
            """{"event_type":"output.transcript.delta","text":"Yes, it","transcript_id":"tr_2","transcription_type":"interim"}""",
            """{"event_type":"output.transcript.delta","text":"Yes, it is ","transcript_id":"tr_2","transcription_type":"final"}""",
            """{"event_type":"output.transcript.delta","text":"still available.","transcript_id":"tr_2","transcription_type":"final"}""",
            """{"event_type":"interaction.status_update","status":"idle"}""",
        )

    private val heard =
        listOf(
            LiveCallEvent.Connected,
            LiveCallEvent.TurnStarted,
            LiveCallEvent.Words("tr_1", Speaker.LEARNER, "Is it still free?", order = 0),
            LiveCallEvent.Words("tr_2", Speaker.CHARACTER, "Yes, it is ", order = 1),
            LiveCallEvent.Words("tr_2", Speaker.CHARACTER, "still available.", order = 1),
            LiveCallEvent.TurnEnded,
        )

    @Test
    fun geminiLiveIsReadOneEventAMessageOrMany() {
        val many = liveCallWire(Protocol.GEMINI_LIVE)
        val single = liveCallWire(Protocol.GEMINI_LIVE)

        assertEquals(heard, many.read("""{"events":[${exchange.joinToString(",")}]}""", 0).events)
        assertEquals(heard, exchange.flatMap { single.read(it, 0).events })
    }

    @Test
    fun geminiLivesAnswerStaysWholeWhenItsFirstWordsComeBeforeTheLearnersEvenAllAtOnce() {
        val wire = liveCallWire(Protocol.GEMINI_LIVE)
        // The order recorded on a call.
        val recorded =
            listOf(
                """{"event_type":"output.transcript.start","source":"user","transcript_id":"tr_7"}""",
                """{"event_type":"output.transcript.start","source":"model","transcript_id":"tr_8"}""",
                delta("The rent is ", "tr_8"),
                delta("How much is the rent?", "tr_7"),
                delta("two thousand four", "tr_8"),
            )

        val turns =
            recorded
                .flatMap { wire.read(it, 0).events }
                .filterIsInstance<LiveCallEvent.Words>()
                .fold(emptyList<TranscriptTurn>()) { said, words -> said.adding(words) }

        assertEquals(
            listOf(
                LanguageConversationTurn(Speaker.LEARNER, "How much is the rent?"),
                LanguageConversationTurn(Speaker.CHARACTER, "The rent is two thousand four"),
            ),
            turns.conversationTurns,
        )
    }

    private fun delta(
        text: String,
        id: String,
    ) = """{"event_type":"output.transcript.delta","text":"$text","transcript_id":"$id","transcription_type":"final"}"""

    @Test
    fun geminiLiveSaysWhenItEnds() {
        val wire = liveCallWire(Protocol.GEMINI_LIVE)

        assertEquals(listOf(LiveCallEvent.Closed), wire.read("""{"event_type":"interaction.completed"}""", 0).events)
        assertEquals(listOf(LiveCallEvent.Closed), wire.read("""{"event_type":"interaction.cancelled"}""", 0).events)
    }

    @Test
    fun geminiLiveTakesEveryTextAsTheLearnersInput() {
        val wire = liveCallWire(Protocol.GEMINI_LIVE)
        val input = Json.parseToJsonElement("""{"event_type":"input","content":[{"type":"text","text":"Say \"hi\""}]}""")

        assertEquals(input, Json.parseToJsonElement(wire.say("Say \"hi\"")))
        assertEquals(input, Json.parseToJsonElement(wire.instruct("Say \"hi\"")))
    }

    private fun speaks(source: String) = """{"event_type":"output.transcript.start","source":"$source","transcript_id":"$source"}"""

    private fun texts(message: String) =
        Json
            .parseToJsonElement(message)
            .jsonObject
            .getValue("content")
            .jsonArray
            .map {
                it.jsonObject
                    .getValue("text")
                    .jsonPrimitive.content
            }

    @Test
    fun geminiLiveGetsTheLastReplyNoteOnlyWithWhatTheLearnerSaysOrTypes() {
        val note = "Say goodbye next."
        val spoken = liveCallWire(Protocol.GEMINI_LIVE)
        spoken.read(speaks("model"), 0)

        assertEquals(WireStep(), spoken.lastReply(note))
        assertTrue(spoken.read(speaks("model"), 1000).replies.isEmpty())
        // An exchange that came whole was answered without the note.
        assertTrue(spoken.read("""{"events":[${exchange.joinToString(",")}]}""", 2000).replies.isEmpty())

        val heard = spoken.read(speaks("user"), 5000)
        assertEquals(listOf(LiveCallEvent.LastReplyNext), heard.events)
        assertEquals(listOf(listOf(note)), heard.replies.map(::texts))
        assertTrue(spoken.read(speaks("user"), 9000).replies.isEmpty())

        val typed = liveCallWire(Protocol.GEMINI_LIVE)
        typed.lastReply(note)
        assertEquals(listOf("Are they there?"), texts(typed.say("Are they there?")))
        assertEquals(listOf(listOf(note, "They typed: hello")), typed.reply("They typed: hello").replies.map(::texts))

        val answering = liveCallWire(Protocol.GEMINI_LIVE)
        answering.read(speaks("user"), 0)
        assertEquals(listOf(listOf(note)), answering.lastReply(note).replies.map(::texts))

        val answered = liveCallWire(Protocol.GEMINI_LIVE)
        answered.read(speaks("user"), 0)
        answered.read("""{"event_type":"output.transcript.stop"}""", 0)
        assertEquals(WireStep(), answered.lastReply(note))
    }

    @Test
    fun gptLiveGetsTheLastReplyNoteOnceTheCharacterStoppedEvenWhenAReplyIsTypedOverIt() {
        val speaking = arrayOf(character(1000, 800, "Do you cook?"), Step(1500, lastReply = "Last one."))
        val sent = "sent session.instructions.append | Last one."

        assertEquals(
            listOf("3000 $sent", "3000 TurnEnded", "3000 LastReplyNext"),
            runGptLive(*speaking, until = 5000).takeLast(3),
        )
        assertEquals(
            listOf("2000 sent session.commentary.append | They typed: yes", "3000 $sent", "3000 TurnEnded", "3000 LastReplyNext"),
            runGptLive(*speaking, Step(2000, reply = "They typed: yes"), until = 5000).takeLast(4),
        )
    }

    @Test
    fun unknownAndBrokenMessagesAreIgnored() {
        listOf(Protocol.GEMINI_LIVE, Protocol.GPT_LIVE).forEach { protocol ->
            val wire = liveCallWire(protocol)
            listOf("""{"type":"new"}""", """{"events":[1,null]}""", "not json").forEach {
                assertEquals("$protocol: $it", WireStep(), wire.read(it, 0))
            }
        }
    }

    /** What each side of a GPT-Live call does, at its time on the clock. */
    private class Step(
        val at: Long,
        val message: String? = null,
        val say: String? = null,
        val reply: String? = null,
        val lastReply: String? = null,
    )

    /** Runs a call on the clock, ticking as the transport does, and lists what came out and when. */
    private fun runGptLive(
        vararg steps: Step,
        until: Long,
    ): List<String> {
        val wire = liveCallWire(Protocol.GPT_LIVE)
        return (0..until step 100).flatMap { at ->
            val now = steps.filter { it.at == at }
            now.flatMap { step ->
                listOfNotNull(step.say?.let { "$at sent ${line(wire.say(it))}" }) +
                    step.reply?.let { lines(at, wire.reply(it)) }.orEmpty() +
                    step.lastReply?.let { lines(at, wire.lastReply(it)) }.orEmpty() +
                    step.message?.let { lines(at, wire.read(it, at)) }.orEmpty()
            } + lines(at, wire.tick(at))
        }
    }

    private fun line(message: String): String {
        val body = Json.parseToJsonElement(message).jsonObject
        return listOf("type", "event_id", "delegation_id", "content")
            .mapNotNull { body[it]?.jsonPrimitive?.contentOrNull }
            .joinToString(" | ")
    }

    private fun lines(
        at: Long,
        step: WireStep,
    ) = step.replies.map { "$at sent ${line(it)}" } +
        step.events.map { if (it is LiveCallEvent.Words) "$at ${it.transcriptId}: ${it.text}" else "$at $it" }

    private fun words(
        side: String,
        at: Long,
        startMs: Long,
        text: String,
    ) = Step(at, """{"type":"session.${side}_transcript.delta","delta":"$text","start_ms":$startMs,"end_ms":${startMs + 200}}""")

    private fun character(
        at: Long,
        startMs: Long,
        text: String,
    ) = words("output", at, startMs, text)

    private fun learner(
        at: Long,
        startMs: Long,
        text: String,
    ) = words("input", at, startMs, text)

    private fun acknowledged(
        at: Long,
        id: String,
    ) = Step(at, """{"type":"session.commentary.appended","client_event_id":"$id","start_ms":$at}""")

    private val List<String>.turnEnds get() = filter { it.endsWith("TurnEnded") }

    @Test
    fun gptLiveEndsTheCharactersTurnOnceItsWordsStoppedForTwoSeconds() {
        assertEquals(
            listOf(
                "0 Connected",
                "1000 TurnStarted",
                "1000 character-0: Hi!",
                "1300 character-0:  How are you?",
                "3300 TurnEnded",
                "9000 Closed",
            ),
            runGptLive(
                Step(0, """{"type":"session.started","session":{"id":"live_1"}}"""),
                character(1000, 800, "Hi!"),
                character(1300, 1100, " How are you?"),
                Step(9000, """{"type":"session.closed","reason":"client"}"""),
                until = 9000,
            ),
        )
    }

    @Test
    fun gptLiveKeepsTheTurnOpenForTheLearnersWordsThatComeBackAfterTheAnswerBegan() {
        assertEquals(
            listOf("2500 TurnEnded", "9700 TurnEnded"),
            runGptLive(
                character(500, 500, "Hello."),
                learner(5500, 4200, "Is it"),
                character(6100, 6000, "It is."),
                learner(7700, 5900, " free?"),
                until = 12_000,
            ).turnEnds,
        )
    }

    @Test
    fun theLearnersNextWordsDontHoldTheCharactersTurn() {
        assertEquals(
            listOf("3000 TurnEnded"),
            runGptLive(
                character(1000, 1000, "Yes?"),
                learner(2500, 1900, "I"),
                learner(2900, 2300, " am"),
                until = 6000,
            ).turnEnds,
        )
    }

    @Test
    fun aPauseStartsANewStretchWhoseWordsComeWithoutASpace() {
        assertEquals(
            listOf("1000 learner-0: I will", "1300 learner-0:  stay", "3000 learner-1: for two years"),
            runGptLive(
                learner(1000, 0, "I will"),
                learner(1300, 300, " stay"),
                learner(3000, 1500, "for two years"),
                until = 3000,
            ),
        )
    }

    @Test
    fun anOpeningHeardButNeverSaidIsAskedForOnceMoreThenTheCallGoesOn() {
        assertEquals(
            listOf(
                "0 sent session.commentary.append | opening-1 | Greet the caller.",
                "6000 sent session.commentary.append | opening-2 | Greet the caller.",
                "12000 TurnEnded",
            ),
            runGptLive(
                Step(0, say = "Greet the caller."),
                acknowledged(1000, "opening-1"),
                acknowledged(7000, "opening-2"),
                until = 20_000,
            ),
        )
    }

    @Test
    fun theOpeningIsNeverAskedForAgainOnceTheCharacterSpoke() {
        assertEquals(
            listOf(
                "0 sent session.commentary.append | opening-1 | Greet the caller.",
                "800 TurnStarted",
                "800 character-0: Hi!",
                "2800 TurnEnded",
                "5000 sent session.commentary.append | Ask whether they're still there.",
            ),
            runGptLive(
                Step(0, say = "Greet the caller."),
                character(800, 700, "Hi!"),
                acknowledged(1000, "opening-1"),
                Step(5000, say = "Ask whether they're still there."),
                acknowledged(5500, ""),
                until = 15_000,
            ),
        )
    }

    @Test
    fun theOpeningIsDroppedOnceTheLearnerSpeaksOrWritesFirstSoTheCharacterDoesntGreetOverThem() {
        val opening = arrayOf(Step(0, say = "Greet the caller."), acknowledged(100, "opening-1"))

        assertEquals(
            listOf("5000 learner-0: Hello?", "10000 TurnEnded"),
            runGptLive(*opening, learner(5000, 3500, "Hello?"), until = 12_000).drop(1),
        )
        assertEquals(
            listOf("200 sent session.commentary.append | They typed: hello", "5200 TurnEnded"),
            runGptLive(*opening, Step(200, say = "They typed: hello"), until = 12_000).drop(1),
        )
    }

    @Test
    fun anAnswerToALearnerWhoWentFirstIsOneTurn() {
        assertEquals(
            listOf("1500 TurnStarted", "1500 character-0: Hi!", "3500 TurnEnded"),
            runGptLive(
                Step(0, say = "Greet the caller."),
                Step(200, say = "They typed: hello"),
                character(1500, 1300, "Hi!"),
                until = 12_000,
            ).drop(2),
        )
    }

    @Test
    fun aLookupIsAnsweredByItselfSoTheCharacterDoesntWaitInSilence() {
        assertEquals(
            listOf("0 sent session.thinking.append | item_1 | Nothing to look up: answer from your role and your notes."),
            runGptLive(Step(0, """{"type":"session.delegation.created","delegation":{"id":"item_1"}}"""), until = 0),
        )
    }

    @Test
    fun gptLiveTakesAnExamsInstructionOnItsOwnChannel() {
        assertEquals(
            Json.parseToJsonElement("""{"type":"session.instructions.append","content":"Move on to part two.","delegation_id":null}"""),
            Json.parseToJsonElement(liveCallWire(Protocol.GPT_LIVE).instruct("Move on to part two.")),
        )
    }
}
