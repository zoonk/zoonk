package com.zoonk.android.feature.player

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.player.engine.LESSON_MAP_STEP_ID
import com.zoonk.android.feature.player.language.dictation
import com.zoonk.android.feature.player.model.ActivityFrame
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.feature.player.model.CheckOption
import com.zoonk.android.feature.player.model.CheckStepContent
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.GuessHook
import com.zoonk.android.feature.player.model.GuessOption
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.SpokenAnswerStepContent
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.SummaryStepContent
import com.zoonk.android.feature.player.model.TypedAnswerStepContent
import com.zoonk.android.feature.player.model.WorkedExampleStepContent
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonMapIdeasInner
import com.zoonk.api.models.PlayableLibraryStepHookContentGuess
import com.zoonk.api.models.PlayableLibraryStepSummaryContentIdeasInner
import com.zoonk.api.models.PlayableLibraryStepWorkedExampleContentStepsInner
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import org.junit.rules.TemporaryFolder
import com.zoonk.api.models.PlayableLibraryStepExplanationContentExampleLineSlot as ExampleLineSlot
import com.zoonk.api.models.TutorActivityLabeledDiagramFieldsPicture as OptionPicture

/** The learner's buddy, as every lesson has one: its ask holds the bar's end. */
val testTutor = LessonTutor(TutorIdentity("Sam", BuddyLook())) { _, _, _, _, _ -> }

/** The player with [lesson] open, for a test that reads its state rather than its screens. */
@OptIn(ExperimentalCoroutinesApi::class)
internal suspend fun TestScope.openPlayer(
    api: FakeLessonPlayerApi,
    lesson: PlayableLesson,
    session: FakeSession,
    folder: TemporaryFolder,
    cache: AppCache = AppCache(session, backgroundScope),
    readingScripts: ReadingScriptStore? = null,
): LessonPlayerViewModel {
    val drafts = DraftStore(folder.newFolder(), backgroundScope, StandardTestDispatcher(testScheduler))
    drafts.follow { DraftsChange("ana") }
    return LessonPlayerViewModel(
        lessonId = LESSON_ID,
        studySessionId = null,
        firstAnswer = null,
        tapped = true,
        store = LessonPlayerStore(api, cache),
        cache = cache,
        sessions = session,
        choices = TodayChoices(drafts),
        drafts = drafts,
        saved = SavedStateHandle(),
        readingScripts = readingScripts,
    ).also { it.open(lesson) }
}

fun explanationStep(
    id: String,
    skillId: String? = null,
    exampleIdea: String? = null,
    everydayExample: String? = null,
) = LessonStep(
    id,
    skillId,
    StepContent.Explanation(
        ExplanationStepContent(
            text = "Idea $id",
            title = "Title $id",
            visual = null,
            exampleLineSlot =
                if (exampleIdea == null && everydayExample == null) null else ExampleLineSlot(idea = exampleIdea, line = everydayExample),
        ),
    ),
)

fun workedExampleStep(id: String) =
    LessonStep(
        id,
        null,
        StepContent.WorkedExample(
            WorkedExampleStepContent(
                problem = "What is 25% of 80?",
                result = "20",
                steps =
                    listOf("Split 80 into four parts", "Each part is 20", "So 25% is 20")
                        .map { PlayableLibraryStepWorkedExampleContentStepsInner(text = it) },
            ),
        ),
    )

/** [checkStep]'s options: a miss shows the right one as its heading, so they read as a real question's. */
const val RIGHT_OPTION = "Tiny water droplets"
const val WRONG_OPTION = "Water vapor"
const val MISS_REASON = "Vapor is invisible. You see the droplets it turns into."

fun checkStep(
    id: String,
    skillId: String? = null,
) = LessonStep(
    id,
    skillId,
    StepContent.Check(
        CheckStepContent(
            basis = null,
            options =
                listOf(
                    CheckOption(id = "right", isCorrect = true, reason = "They're light enough to stay up.", text = RIGHT_OPTION),
                    CheckOption(id = "wrong", isCorrect = false, reason = MISS_REASON, text = WRONG_OPTION),
                ),
            question = "What is a cloud made of?",
        ),
    ),
)

fun hookGuessStep(id: String) =
    LessonStep(
        id,
        null,
        StepContent.Guess(
            GuessHook(
                options = listOf(GuessOption("yes", false, "Yes"), GuessOption("no", true, "No")),
                question = "Guess?",
                reveal = "No, and here's why.",
                variant = PlayableLibraryStepHookContentGuess.Variant.GUESS,
            ),
        ),
    )

fun typedAnswerStep(id: String) =
    LessonStep(
        id,
        null,
        StepContent.TypedAnswer(
            TypedAnswerStepContent(
                basis = null,
                keyPoints = listOf("Names the cloud"),
                question = "Why a cloud?",
                sampleAnswer = "Because it maps chances.",
            ),
        ),
    )

/** A spoken screen; [heardInstead] gives it the listening exercise a learner who can't talk does instead. */
fun spokenStep(
    id: String,
    heardInstead: Boolean = false,
    targetText: String = "Tengo hambre",
) = LessonStep(
    id,
    null,
    StepContent.SpokenAnswer(
        SpokenAnswerStepContent(
            language = "es",
            prompt = "Say that you're hungry",
            targetText = targetText,
            translation = "I'm hungry",
        ),
        listening = if (heardInstead) (dictation("$id-heard").content as StepContent.Language).exercise else null,
    ),
)

fun lessonMapStep() =
    LessonStep(
        LESSON_MAP_STEP_ID,
        null,
        StepContent.Map(
            LessonMap(ideas = listOf(LessonMapIdeasInner(text = "A cloud is tiny droplets.")), shape = LessonMap.Shape.HUB),
            "Clouds",
        ),
    )

fun summaryStep(id: String) =
    LessonStep(id, null, StepContent.Summary(SummaryStepContent(listOf(PlayableLibraryStepSummaryContentIdeasInner("One idea.")))))

fun stepResult(
    isCorrect: Boolean,
    attemptId: String? = null,
) = StepResult(
    isCorrect = isCorrect,
    answerText = if (isCorrect) RIGHT_OPTION else WRONG_OPTION,
    correctAnswer = if (isCorrect) null else RIGHT_OPTION,
    feedback = "Because.",
    attemptId = attemptId,
)

/** A check only the template's own canvas can answer, so a template without a renderer can't be played. */
const val INTERACTION_ACTIVITY_CHECK = """{"kind":"interaction","explanation":"The lines cross at x = 2."}"""

private const val RENDERERLESS_FIELDS = """{"elements":["C","O","H"],"formula":"CO2"}"""

/** Every real template gets a renderer in time, so the frame names one that never will. */
private const val RENDERERLESS_TEMPLATE = "notInTheApp"

/** An activity whose template has no renderer: the frame alone asks it. */
fun activityStep(
    id: String,
    check: String,
): LessonStep {
    val content =
        ApiJson.decodeFromString(
            ActivityStepContent.serializer(),
            """{"template":"moleculeBuilder","prompt":"Compare the two lines.","fields":$RENDERERLESS_FIELDS,"check":$check}""",
        )
    val frame =
        ActivityFrame(RENDERERLESS_TEMPLATE, "Compare the two lines.", ApiJson.decodeFromString(ActivityCheck.serializer(), check))
    return LessonStep(id, null, StepContent.Activity(content, frame))
}

/** A check whose options are pictures: their names show only once it's checked. */
fun pictureCheckStep(id: String): LessonStep {
    val check = checkStep(id)
    val content = (check.content as StepContent.Check).content
    val options =
        content.options.map {
            it.copy(picture = OptionPicture(alt = "A doorway with a ${it.text.lowercase()} arch", prompt = "A doorway"))
        }
    return check.copy(content = StepContent.Check(content.copy(options = options)))
}
