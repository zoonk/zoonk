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
import org.junit.Assert.assertTrue
import org.junit.Test

class LessonLoadTest {
    @Test
    fun anExplorationOrANewerCheckLeavesTheRestOfTheLessonPlayable() {
        val speak =
            """
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity","offersSolution":false,
             "content":{"template":"speak","prompt":"Suggest it","check":{"kind":"explore","explanation":"Clear"},
             "practice":{"bridge":{"title":"Try","text":"Volunteers"},"hints":[{"text":"A"},{"text":"B"}]},
             "fields":{"situation":"The pens go missing.","sample":"Shall we try a box?"}}}
            """.trimIndent()
        assertEquals(StepKind.Activity, ApiJson.decodeFromString<PlayableLibraryStep>(speak).toLessonStep().kind)
        assertOpensWithPlaceholder(speak.replace("explore", "future"))
    }

    /** What lets a build in the store keep playing once a lesson or a screen says more: `openers` and `fromMemory` came this way. */
    @Test
    fun aLessonPlaysTheSameWithFieldsAddedAfterThisBuild() {
        fun opened(
            onLesson: String,
            onStep: String,
        ): PlayableLesson {
            val say =
                """
                {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"spokenAnswer","citation":null,"image":null,"skillId":null,
                 "marks":null,"listening":null,"content":{"language":"es","prompt":"Say hi","targetText":"Hola"}$onStep}
                """.trimIndent()
            return ready(lessonJson(say), onLesson)
        }

        val today = opened("", "")
        assertEquals(StepKind.SpokenAnswer, today.steps.single().kind)
        assertEquals(
            today,
            opened(""","addedLater":[{"kind":"spokenAnswer","id":"later"}]""", ""","addedLater":{"tiles":[{"word":"Hola"}]}"""),
        )
    }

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
                {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity","offersSolution":true,
                 "content":{"template":"futureCanvas","prompt":"Run","check":{"kind":"interaction","explanation":"Output"},
                 "fields":{"cells":[1,2,3]}}}
                """.trimIndent(),
            )
        assertEquals(StepContent.Unsupported(UNSUPPORTED_ID), placeholder.content)
        assertEquals(UNSUPPORTED_ID, placeholder.id)
        assertEquals(1, placeholder.position)
    }

    @Test
    fun aCodeRunnerInALanguageAddedAfterThisBuildOpensWithTheServersDescription() {
        val step =
            ApiJson
                .decodeFromString<PlayableLibraryStep>(
                    """
                    {"id":"00000000-0000-4000-8000-000000000002","position":1,"imagePending":false,"kind":"activity","offersSolution":true,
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
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity","offersSolution":true,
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
            {"id":"00000000-0000-4000-8000-000000000002","position":1,"imagePending":false,"kind":"activity","offersSolution":true,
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
    fun aReopenedLessonKeepsTheDrawingOnItsOwnScreen() {
        val lesson =
            """
            {"id":"00000000-0000-4000-8000-000000000001","description":"",
             "language":"en","title":"Test","level":"beginner","skills":[],"readingScript":null,"scriptChoices":[],"steps":[],
             "appliedFigures":[{"changeId":"00000000-0000-4000-8000-000000000002","stepId":"$UNSUPPORTED_ID",
             "content":{"template":"workedSteps","fields":{"steps":["Multiply by 3","Add 1"]}}}]}
            """.trimIndent()
        val response =
            ApiJson.decodeFromString<PlayableLibraryLessonResponse>(
                """{"status":"ready","lesson":$lesson,"tutorSuggestions":[]}""",
            )
        val figure = (response.toLessonLoad() as LessonLoad.Ready).lesson.appliedFigures.single()
        assertEquals(UNSUPPORTED_ID, figure.stepId.toString())
        assertEquals(listOf("Multiply by 3", "Add 1"), (lessonDrawing(figure.content) as LessonDrawing.Worked).fields.steps)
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

    @Test
    fun aTryOnAToolTheLessonAlreadyShowedOpensOnTheWork() {
        val chord =
            """
            "template":"keyboardFretboard",
            "fields":{"instruments":["piano"],"target":{"kind":"chord","root":"C","quality":"major"}}
            """.trimIndent()

        fun opened(drawn: String): StepContent.Activity {
            val shown =
                """
                {"id":"00000000-0000-4000-8000-000000000003","position":0,"imagePending":false,"kind":"explanation",
                 "content":{"title":"First, C major","text":"Listen.","explore":{$chord}$drawn}}
                """.trimIndent()
            val work =
                """
                {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity","offersSolution":true,
                 "content":{$chord,"prompt":"Play it","check":{"kind":"interaction","explanation":"Play the chord"}}}
                """.trimIndent()
            val lesson =
                """
                {"id":"00000000-0000-4000-8000-000000000001","description":"",
                 "language":"en","title":"Test","level":"beginner","skills":[],"readingScript":null,"scriptChoices":[],
                 "steps":[$shown,$work]}
                """.trimIndent()
            val response =
                ApiJson.decodeFromString<PlayableLibraryLessonResponse>("""{"status":"ready","lesson":$lesson,"tutorSuggestions":[]}""")
            val steps = (response.toLessonLoad() as LessonLoad.Ready).lesson.steps
            return steps.last().content as StepContent.Activity
        }

        assertTrue(opened(""","drawn":{"kind":"tool","text":"Listen.","word":"C major","after":"Bright."}""").isShownByLesson)
        assertFalse(opened("").isShownByLesson)
    }

    /** A lesson and a quick explanation with [unsupported] after a check both open, its screen as the placeholder. */
    private fun lessonJson(vararg steps: Any) =
        """
        {"id":"00000000-0000-4000-8000-000000000001","description":"","language":"en","title":"Test","level":"beginner","skills":[],
         "readingScript":null,"scriptChoices":[],"tutorSuggestions":[{"id":"simpler","label":"Explain it more simply"}],
         "steps":[${steps.joinToString(",")}]}
        """.trimIndent()

    /** [added] is what the read says beside the lesson. */
    private fun ready(
        lesson: String,
        added: String = "",
    ): PlayableLesson {
        val read = """{"status":"ready","lesson":$lesson,"tutorSuggestions":[]$added}"""
        return (ApiJson.decodeFromString<PlayableLibraryLessonResponse>(read).toLessonLoad() as LessonLoad.Ready).lesson
    }

    private fun assertOpensWithPlaceholder(unsupported: String): LessonStep {
        val check = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject.getValue("step")
        val lesson = lessonJson(check, unsupported)
        val explanation = ApiJson.decodeFromString<ExplanationLesson>(lesson)

        val opened = ready(lesson).steps
        assertEquals(listOf(StepKind.Check, StepKind.Unsupported), opened.map(LessonStep::kind))
        val quick = explanation.toPlayableLesson()
        assertEquals(opened, quick.steps)
        assertEquals(explanation.tutorSuggestions, quick.tutorSuggestions)
        return opened.last()
    }
}

private const val UNSUPPORTED_ID = "00000000-0000-4000-8000-000000000002"
private const val CONNECTION = "Ferritin is how you tell iron deficiency apart in heart failure."
