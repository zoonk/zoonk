package com.zoonk.android.feature.player.model

import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.android.feature.session.fixture
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ExplanationLesson
import com.zoonk.api.models.PlayableLibraryLessonResponse
import com.zoonk.api.models.PlayableLibraryStep
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class LessonLoadTest {
    @Test
    fun aLessonWithAnUnknownStepKindOpensWithAPlaceholder() {
        val placeholder = assertOpensWithPlaceholder("""{"kind":"futureQuestion","id":"$UNSUPPORTED_ID","position":1}""")
        assertEquals(StepKind.Unsupported, placeholder.kind)
    }

    @Test
    fun anActivityWhoseCanvasTheAppDoesntHaveOpensWithAPlaceholderNamingItsScreen() {
        val placeholder =
            assertOpensWithPlaceholder(
                """
                {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity",
                 "content":{"template":"futureCanvas","prompt":"Run","check":{"kind":"interaction","explanation":"Output"},
                 "fields":{"cells":[1,2,3]}}}
                """.trimIndent(),
            )
        assertEquals(StepContent.Unsupported(UNSUPPORTED_ID), placeholder.content)
        assertEquals(UNSUPPORTED_ID, placeholder.id)
        assertEquals(1, placeholder.position)
    }

    @Test
    fun aKnownKindWithANewValueInItsContentOpensWithAPlaceholderNamingItsScreen() {
        val case =
            """
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"simulation",
             "content":{"screen":{"kind":"case"},"case":{"variant":"work","setting":"Plant floor","title":"Fill line","mission":"Keep it in spec.","team":[],
              "meters":[{"id":"quality","label":"Quality","start":50,"goodWhen":"high"}],"panels":[],"skills":[],
              "beats":[{"id":"n1","prompt":"Stop the line?","messages":[],
                "moves":[{"id":"stop","label":"Stop it","ops":[{"op":"end","outcome":"end"}],"quality":"strong","notes":[],"replies":[]}]}],
              "outcomes":[{"id":"end","text":"Caught early."}]}}}
            """.trimIndent()
        assertEquals(StepKind.Simulation, ApiJson.decodeFromString<PlayableLibraryStep>(case).toLessonStep().kind)

        for (future in listOf(""""variant":"futureVariant"""", """"goodWhen":"futureDirection"""", """"quality":"futureQuality"""")) {
            val known = future.substringBefore(":")
            val step = case.replace(Regex("""$known:"[a-z]+""""), future)
            val placeholder = assertOpensWithPlaceholder(step)
            assertEquals(StepContent.Unsupported(UNSUPPORTED_ID), placeholder.content)
            assertEquals(1, placeholder.position)
        }

        val hook =
            """
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"hook",
             "content":{"variant":"futureHook","text":"Did you know?"}}
            """.trimIndent()
        assertEquals(StepContent.Unsupported(UNSUPPORTED_ID), assertOpensWithPlaceholder(hook).content)
    }

    @Test
    fun aCodeRunnerInALanguageAddedAfterThisBuildOpensWithTheServersDescription() {
        val step =
            ApiJson
                .decodeFromString<PlayableLibraryStep>(
                    """
                    {"id":"00000000-0000-4000-8000-000000000002","position":1,"imagePending":false,"kind":"activity",
                     "codeLanguage":{"fileName":"main.nl","name":"New Lang","runsOnDevice":false},
                     "content":{"template":"codeRunner","prompt":"Run","check":{"kind":"interaction","explanation":"Output"},
                     "fields":{"language":"new-lang","editableLines":[1],"expectedOutput":"1","mistakes":[],
                     "starterCode":"print(0)","solution":"print(1)"}}}
                    """.trimIndent(),
                ).toLessonStep()

        assertEquals(
            CodeLanguageDescriptor(fileName = "main.nl", name = "New Lang", runsOnDevice = false),
            (step.content as StepContent.Activity).codeLanguage,
        )
    }

    @Test
    fun aKnownKindWhoseContentHasAShapeTheAppCantReadOpensWithAPlaceholderNamingItsScreen() {
        val step =
            """
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity",
             "content":{"template":"keyboardFretboard","prompt":"Play it","data":{"isExample":true},
             "check":{"kind":"interaction","explanation":"Play the chord"},
             "fields":{"instruments":["piano"],"target":{"kind":"chord","root":"C","quality":"major"}}}}
            """.trimIndent()
        assertEquals(StepKind.Activity, ApiJson.decodeFromString<PlayableLibraryStep>(step).toLessonStep().kind)

        val placeholder = assertOpensWithPlaceholder(step.replace(""""isExample":true""", """"futureProvenance":{"by":"teacher"}"""))
        assertEquals(StepContent.Unsupported(UNSUPPORTED_ID), placeholder.content)
        assertEquals(1, placeholder.position)
    }

    @Test
    fun anInteractionWithAnUnknownChordQualityOpensAsAPlaceholder() {
        val step =
            """
            {"id":"00000000-0000-4000-8000-000000000002","position":1,"imagePending":false,"kind":"activity",
             "content":{"template":"keyboardFretboard","prompt":"unknown_default_open_api",
             "check":{"kind":"interaction","explanation":"Play the chord"},
             "fields":{"instruments":["piano"],"target":{"kind":"chord","root":"C","quality":"major"}}}}
            """.trimIndent()
        val known = ApiJson.decodeFromString<PlayableLibraryStep>(step)
        assertEquals(StepKind.Activity, known.toLessonStep().kind)
        val instruments = step.replace(""""piano"""", """"futureInstrument","piano"""")
        assertEquals(StepKind.Activity, ApiJson.decodeFromString<PlayableLibraryStep>(instruments).toLessonStep().kind)
        assertOpensWithPlaceholder(step.replace("piano", "futureInstrument"))
        val unknown = step.replace("major", "futureQuality")
        assertOpensWithPlaceholder(unknown)

        val choice =
            unknown.replace(
                """{"kind":"interaction","explanation":"Play the chord"}""",
                """{"kind":"choice","question":"Which chord?","options":[{"id":"a","text":"C","reason":"C major","isCorrect":true}]}""",
            )
        val activity = ApiJson.decodeFromString<PlayableLibraryStep>(choice).toLessonStep().content as StepContent.Activity
        assertFalse(activity.frame.hasSupportedCanvas)
    }

    @Test
    fun aLessonKeepsWhatItSettlesInANarrowGoalSoItsTutorCanSayWhy() {
        val lesson =
            """
            {"id":"00000000-0000-4000-8000-000000000001","description":"",
             "language":"en","title":"Test","level":"beginner","skills":[],"readingScript":null,"scriptChoices":[],"steps":[]}
            """.trimIndent()

        fun opened(goalConnection: String?): String? {
            val field = goalConnection?.let { "\"$it\"" } ?: "null"
            val response =
                ApiJson.decodeFromString<PlayableLibraryLessonResponse>(
                    """{"status":"ready","lesson":$lesson,"tutorSuggestions":[],"goalConnection":$field}""",
                )
            return (response.toLessonLoad() as LessonLoad.Ready).lesson.goalConnection
        }

        assertEquals(listOf(CONNECTION, null), listOf(opened(CONNECTION), opened(null)))
    }

    /** A lesson and a quick explanation with [unsupported] after a check both open, its screen as the placeholder. */
    private fun assertOpensWithPlaceholder(unsupported: String): LessonStep {
        val check = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject.getValue("step")
        val lesson =
            """
            {"id":"00000000-0000-4000-8000-000000000001","description":"",
             "language":"en","title":"Test","level":"beginner","skills":[],"readingScript":null,"scriptChoices":[],"tutorSuggestions":[{"id":"simpler","label":"Explain it more simply"}],"steps":[$check,$unsupported]}
            """.trimIndent()
        val library =
            ApiJson.decodeFromString<PlayableLibraryLessonResponse>(
                """{"status":"ready","lesson":$lesson,"tutorSuggestions":[]}""",
            )
        val explanation = ApiJson.decodeFromString<ExplanationLesson>(lesson)

        val opened = (library.toLessonLoad() as LessonLoad.Ready).lesson.steps
        assertEquals(listOf(StepKind.Check, StepKind.Unsupported), opened.map(LessonStep::kind))
        val quick = explanation.toPlayableLesson()
        assertEquals(opened, quick.steps)
        assertEquals(explanation.tutorSuggestions, quick.tutorSuggestions)
        return opened.last()
    }
}

private const val UNSUPPORTED_ID = "00000000-0000-4000-8000-000000000002"
private const val CONNECTION = "Ferritin is how you tell iron deficiency apart in heart failure."
