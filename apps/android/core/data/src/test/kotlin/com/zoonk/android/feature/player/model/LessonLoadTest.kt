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
    fun anExplorationOrANewerCheckLeavesTheRestOfTheLessonPlayable() {
        val sheet =
            """
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"activity","offersSolution":false,
             "content":{"template":"sheet","prompt":"Split","check":{"kind":"explore","explanation":"Total"},
             "practice":{"bridge":{"title":"Try","text":"Budget"},"hints":[{"text":"A"},{"text":"B"}]},
             "fields":{"rows":[{"id":"rent","label":"Rent","initial":20},
             {"id":"food","label":"Food","initial":0,"edit":{"min":0,"max":20,"step":1}}],"total":30,"unit":"BRL"}}}
            """.trimIndent()
        assertEquals(StepKind.Activity, ApiJson.decodeFromString<PlayableLibraryStep>(sheet).toLessonStep().kind)
        assertOpensWithPlaceholder(sheet.replace("explore", "future"))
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
    fun aKnownKindWithANewValueInItsContentOpensWithAPlaceholderNamingItsScreen() {
        val hook =
            """
            {"id":"$UNSUPPORTED_ID","position":1,"imagePending":false,"kind":"hook",
             "content":{"variant":"text","text":"Did you know?"}}
            """.trimIndent()
        assertEquals(StepKind.Hook, ApiJson.decodeFromString<PlayableLibraryStep>(hook).toLessonStep().kind)

        val placeholder = assertOpensWithPlaceholder(hook.replace(""""variant":"text"""", """"variant":"futureHook""""))
        assertEquals(StepContent.Unsupported(UNSUPPORTED_ID), placeholder.content)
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
