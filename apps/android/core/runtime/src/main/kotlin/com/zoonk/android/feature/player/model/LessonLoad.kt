package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.recode
import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.android.feature.activities.play.canDrawFrom
import com.zoonk.android.feature.player.drawing.Drawing
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.drawing.toEndings
import com.zoonk.android.feature.player.drawing.toScreen
import com.zoonk.android.feature.player.drawing.toTitle
import com.zoonk.android.ui.components.LessonVisual
import com.zoonk.api.ApiJson
import com.zoonk.api.encodeWithKnownEnums
import com.zoonk.api.models.ActivityBaseMap
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.AppliedFigure
import com.zoonk.api.models.DrawnExplanation
import com.zoonk.api.models.ExplanationLesson
import com.zoonk.api.models.LessonExercise
import com.zoonk.api.models.LessonIcon
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonTutorSuggestion
import com.zoonk.api.models.LibraryLessonRunAnswer
import com.zoonk.api.models.PlayScore
import com.zoonk.api.models.PlayableLibraryLessonResponse
import com.zoonk.api.models.PlayableLibraryLessonResponseNotGeneratedLesson
import com.zoonk.api.models.PlayableLibraryStep
import com.zoonk.api.models.PlayableLibraryStepActivityContentKeyboardFretboardFields.Instruments
import com.zoonk.api.models.PlayableLibraryStepActivityImage
import com.zoonk.api.models.PlayableLibraryStepActivityOptionPicturesValue
import com.zoonk.api.models.PlayableLibraryStepCheckVoice
import com.zoonk.api.models.PlayableLibraryStepExplanationContentExplore
import com.zoonk.api.models.PlayableLibraryStepExplanationExploreExpected
import com.zoonk.api.models.PlayableLibraryStepHookContent
import com.zoonk.api.models.PlayableLibraryStepLanguageExercise
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.ScreenPicture
import com.zoonk.api.models.ScriptChoice
import com.zoonk.api.models.StepMarks
import com.zoonk.api.models.TutorFigureContentTableFields
import com.zoonk.api.models.TutorFigureContentWorkedStepsFields
import kotlinx.serialization.SerializationStrategy
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.util.UUID
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentKeyboardFretboardValue as KeyboardContent
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPlayValue as PlayContent

/** What `/learn/{lessonId}` opens to: its screens, its outline waiting to be written, or a visitor's gate. */
@Immutable
sealed interface LessonLoad {
    data class Ready(
        val lesson: PlayableLesson,
    ) : LessonLoad

    data class NotGenerated(
        val outline: LessonOutline,
    ) : LessonLoad

    /** A visitor: screens load only with a session, a guest's included. */
    data class SessionRequired(
        val outline: LessonOutline,
    ) : LessonLoad
}

@Immutable
data class LessonOutline(
    val id: String,
    val title: String,
    val description: String,
)

@Immutable
data class PlayableLesson(
    val id: String,
    val title: String,
    val description: String,
    val language: String,
    val targetLanguage: String?,
    val chapterId: String?,
    val steps: List<LessonStep>,
    val map: LessonMap?,
    val tutorSuggestions: List<LessonTutorSuggestion>,
    val resume: List<LibraryLessonRunAnswer> = emptyList(),
    val saved: Boolean? = null,
    val guestRuns: Map<String, String> = emptyMap(),
    /** Guests whose progress moved to the learner. */
    val guestIds: List<String> = emptyList(),
    /** The script the learner reads [targetLanguage] in, which the screens are written in; null for a language written one way. */
    val readingScript: ReadingScript? = null,
    /** The scripts the learner can switch to from the lesson's menu; empty for a language written one way. */
    val scriptChoices: List<ScriptChoice> = emptyList(),
    val appliedFigures: List<AppliedFigure> = emptyList(),
    val pendingChangeId: UUID? = null,
    /** What this lesson settles in the learner's narrow goal, for its tutor only. */
    val goalConnection: String? = null,
    val place: LessonPlace? = null,
    val deferredPractice: com.zoonk.api.models.ExplanationLessonDeferredPractice? = null,
    val drawing: Drawing? = null,
    /** Screens of lessons the learner finished, played before this one's first to bring back the words due today. */
    val openers: List<LessonStep> = emptyList(),
)

fun PlayableLibraryLessonResponse.toLessonLoad(): LessonLoad =
    when (this) {
        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseUnknownValue -> {
            throw ApiException(ApiError.UpdateNeeded)
        }

        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseReadyValue -> {
            val lesson = value.lesson
            val drawing = lesson.drawing?.let(Drawing::read)
            LessonLoad.Ready(
                PlayableLesson(
                    id = lesson.id.toString(),
                    title = lesson.title,
                    description = lesson.description,
                    language = lesson.language,
                    targetLanguage = lesson.targetLanguage,
                    chapterId = lesson.chapter?.id?.toString(),
                    steps = lesson.steps.toLessonSteps(lesson.title, drawing, drawing?.icons ?: lesson.icons.orEmpty()),
                    drawing = drawing,
                    appliedFigures = lesson.appliedFigures.orEmpty(),
                    pendingChangeId = lesson.pendingChangeId,
                    map = lesson.summary.withIdeas(),
                    tutorSuggestions = value.tutorSuggestions,
                    resume = value.resume.orEmpty(),
                    place = value.place,
                    deferredPractice = lesson.deferredPractice,
                    saved = value.saved,
                    guestRuns = value.guestRuns.orEmpty().associate { it.runId.toString() to it.guestId.toString() },
                    guestIds = value.guestIds.orEmpty().map(UUID::toString),
                    readingScript = lesson.readingScript,
                    scriptChoices = lesson.scriptChoices,
                    goalConnection = value.goalConnection,
                    openers = value.openers.orEmpty().toLessonSteps(lesson.title, drawing = null),
                ),
            )
        }

        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseNotGeneratedValue -> {
            LessonLoad.NotGenerated(value.lesson.toOutline())
        }

        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseSessionRequiredValue -> {
            LessonLoad.SessionRequired(value.lesson.toOutline())
        }
    }

/** A quick explanation's lesson, which comes with it already written. */
fun ExplanationLesson.toPlayableLesson(): PlayableLesson =
    PlayableLesson(
        id = id.toString(),
        title = title,
        description = description,
        language = language,
        targetLanguage = targetLanguage,
        chapterId = chapter?.id?.toString(),
        steps = steps.toLessonSteps(title, drawing = null),
        appliedFigures = appliedFigures.orEmpty(),
        map = summary.withIdeas(),
        tutorSuggestions = tutorSuggestions,
    )

/** The lesson's map, where it has one to draw. */
fun LessonMap?.withIdeas() = this?.takeIf { it.ideas.isNotEmpty() }

private fun PlayableLibraryLessonResponseNotGeneratedLesson.toOutline() =
    LessonOutline(id = id.toString(), title = title, description = description)

fun List<PlayableLibraryStep>.toLessonSteps(
    title: String,
    drawing: Drawing?,
    icons: Map<String, LessonIcon?> = emptyMap(),
): List<LessonStep> {
    val written = mapIndexed { index, step -> step.toLessonStep(index, title, drawing, icons) }
    val shown =
        written.mapNotNullTo(HashSet()) {
            ((it.content as? StepContent.Explanation)?.drawn as? DrawnScreen.Tool)?.tool?.frame?.template
        }
    return written.map { step ->
        val task = step.content as? StepContent.Activity
        if (task != null && task.frame.template in shown) step.copy(content = task.copy(isShownByLesson = true)) else step
    }
}

/**
 * The lesson's screen at [index] as the app plays it. One this build can't show becomes [StepContent.Unsupported] instead of
 * failing the lesson: the learner can update the app or go on without it. That's a kind it doesn't know, or a known kind whose
 * content holds a value newer than the build (a variant, a layout, a language), which it would otherwise draw as something else.
 * [title], [drawing] and [icons] are its lesson's, for a drawn screen; one this build can't draw shows its content's own words.
 */
fun PlayableLibraryStep.toLessonStep(
    index: Int = 0,
    title: String = "",
    drawing: Drawing? = null,
    icons: Map<String, LessonIcon?> = drawing?.icons.orEmpty(),
): LessonStep =
    supportedStep()?.takeIf { it.content.isKnown }?.let { it.copy(content = it.content.drawnFrom(title, drawing, icons)) }
        ?: unsupported(index)

private fun StepContent.drawnFrom(
    title: String,
    drawing: Drawing?,
    icons: Map<String, LessonIcon?>,
): StepContent =
    when (this) {
        is StepContent.Activity -> {
            copy(
                drawn =
                    (content as? CategorizeContent)
                        ?.value
                        ?.fields
                        ?.drawn
                        ?.toEndings(drawing),
            )
        }

        is StepContent.Explanation -> {
            copy(drawn = content.drawn?.toScreen(drawing, icons, content.drawn?.heardRhythm() ?: explore))
        }

        is StepContent.Fact -> {
            copy(drawn = content.drawn?.toTitle(title, icons))
        }

        else -> {
            this
        }
    }

/**
 * Whether every value in a screen's own content is one this build knows. An activity decides in [activityFrame], which can still
 * ask a choice without its canvas, and an explanation's explore is an extra it leaves out on its own, as how a screen is drawn is.
 */
private val StepContent.isKnown: Boolean
    get() =
        when (this) {
            is StepContent.Activity, is StepContent.Map, is StepContent.Unsupported -> true
            is StepContent.Check -> content.knownBy(CheckStepContent.serializer()) && content.visual.isReadable
            is StepContent.Explanation -> content.copy(drawn = null, explore = null).knownBy(ExplanationStepContent.serializer())
            is StepContent.Guess -> content.knownBy(GuessHook.serializer()) && content.visual.isReadable
            is StepContent.Fact -> content.copy(drawn = null).knownBy(TextHook.serializer())
            is StepContent.SpokenAnswer -> content.knownBy(SpokenAnswerStepContent.serializer())
            is StepContent.Summary -> content.knownBy(SummaryStepContent.serializer())
            is StepContent.TypedAnswer -> content.knownBy(TypedAnswerStepContent.serializer()) && content.visual.isReadable
            is StepContent.WorkedExample -> content.knownBy(WorkedExampleStepContent.serializer())
            is StepContent.Language -> exercise.knownBy(LanguageExercise.serializer())
        }

/** A question about a visual this build can't draw can't be answered, while what only explains goes on without its picture. */
private val StepVisual?.isReadable: Boolean get() = this == null || recode<StepVisual, LessonVisual>() != LessonVisual.Unknown

private fun <T> T.knownBy(serializer: SerializationStrategy<T>) = encodeWithKnownEnums(serializer, this) != null

/** Keeps the server's id, so completion can name the screen as unplayable, and its place as written. */
private fun PlayableLibraryStep.unsupported(index: Int): LessonStep {
    val written = ApiJson.encodeToJsonElement(PlayableLibraryStep.serializer(), this).jsonObject
    val id = (written["id"] as? JsonPrimitive)?.contentOrNull
    return LessonStep(
        id = id ?: "$UNSUPPORTED_STEP_ID-$index",
        skillId = null,
        content = StepContent.Unsupported(id),
        position = (written["position"] as? JsonPrimitive)?.intOrNull ?: index,
    )
}

private const val UNSUPPORTED_STEP_ID = "unsupported"

private fun PlayableLibraryStep.supportedStep(): LessonStep? =
    when (this) {
        is PlayableLibraryStep.PlayableLibraryStepUnknownValue -> {
            null
        }

        is PlayableLibraryStep.PlayableLibraryStepActivityValue -> {
            with(value) {
                // It decides which rounded answers count.
                if (minTolerance?.knownBy(ActivityTolerance.serializer()) == false) return@with null
                teaching(
                    id = id.toString(),
                    skillId = skillId?.toString(),
                    content =
                        StepContent.Activity(
                            content,
                            activityFrame(content) ?: return@with null,
                            baseMap,
                            offersSolution,
                            roundedAnswer,
                            minTolerance,
                            codeLanguage,
                            score,
                        ),
                    image = image,
                    imagePending = imagePending,
                    pictureWaitStartedAt = pictureWaitStartedAt,
                    optionPictures = optionPictures,
                    citation = citation,
                    picture = picture,
                    position = position.toInt(),
                    marks = marks,
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepCheckValue -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.Check(content),
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                ).copy(voice = voice?.toStepVoice())
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepExplanationValue -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.Explanation(
                        content,
                        content.explore?.let { exploredActivity(it, exploreExpected, baseMap, codeLanguage, score) },
                    ),
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                ).copy(voice = voice?.toStepVoice())
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepHookValue -> {
            with(value) {
                val hook =
                    when (val hook = content) {
                        is PlayableLibraryStepHookContent.PlayableLibraryStepHookContentUnknownValue -> return@with null
                        is PlayableLibraryStepHookContent.PlayableLibraryStepHookContentGuessValue -> StepContent.Guess(hook.value)
                        is PlayableLibraryStepHookContent.PlayableLibraryStepHookContentTextValue -> StepContent.Fact(hook.value)
                    }
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    hook,
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepSpokenAnswerValue -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.SpokenAnswer(
                        content,
                        listening?.takeIf { it.knownBy(LessonExercise.serializer()) },
                        fromMemory,
                    ),
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepSummaryValue -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.Summary(content),
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepTypedAnswerValue -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.TypedAnswer(content),
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepWorkedExampleValue -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.WorkedExample(content),
                    image,
                    imagePending,
                    pictureWaitStartedAt,
                    optionPictures,
                    citation,
                    picture,
                    position.toInt(),
                    marks,
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepLanguageExerciseValue -> {
            with(value) {
                if (exercise is LessonExercise.LessonExerciseUnknownValue) return@with null
                LessonStep(
                    id = id.toString(),
                    skillId = skillId?.toString(),
                    content = StepContent.Language(kind.toStepKind(), exercise, wordHints),
                    position = position.toInt(),
                )
            }
        }
    }

@Suppress("LongParameterList")
private fun PlayableLibraryStepCheckVoice.toStepVoice() =
    StepVoice(
        audioUrl,
        options.orEmpty().mapValues { (_, option) -> OptionVoice(option.audioUrl, option.reasonAudioUrl) },
        count.orEmpty().map { CountedPlace(it.left, it.top, it.width, it.height, it.text, it.audioUrl) },
    )

private fun teaching(
    id: String,
    skillId: String?,
    content: StepContent,
    image: PlayableLibraryStepActivityImage?,
    imagePending: Boolean,
    pictureWaitStartedAt: Long?,
    optionPictures: Map<String, PlayableLibraryStepActivityOptionPicturesValue>?,
    citation: StepCitation?,
    picture: ScreenPicture?,
    position: Int,
    marks: StepMarks?,
) = LessonStep(
    id = id,
    skillId = skillId,
    content = content,
    image = image?.let { StepImage(it.id.toString(), it.url, it.alt, it.width, it.height, it.clip?.url) },
    imagePending = imagePending,
    pictureWaitStartedAt = pictureWaitStartedAt,
    optionPictures =
        optionPictures.orEmpty().mapValues { (_, picture) ->
            StepImage(picture.id.toString(), picture.url, picture.alt, picture.width, picture.height)
        },
    citation = citation?.takeIf { it.knownBy(StepCitation.serializer()) },
    picture = picture,
    position = position,
    marks = marks,
)

/** Main's `toCanvasContent`: the explore's template, fields and data, drawn as an activity with nothing to ask. */
private fun exploredActivity(
    explore: PlayableLibraryStepExplanationContentExplore,
    expected: PlayableLibraryStepExplanationExploreExpected?,
    baseMap: ActivityBaseMap?,
    codeLanguage: CodeLanguageDescriptor?,
    score: PlayScore?,
): ExploredActivity? {
    val written = ApiJson.encodeToJsonElement(PlayableLibraryStepExplanationContentExplore.serializer(), explore).jsonObject
    return exploredActivity(written, expected, baseMap, codeLanguage, score)
}

/** A rhythm that's only heard comes by itself. Nobody taps it, so how close a tap has to be says nothing. */
private fun DrawnExplanation.heardRhythm(): ExploredActivity? {
    val rhythm = (this as? DrawnExplanation.DrawnExplanationToolValue)?.value?.rhythm ?: return null
    val fields =
        buildJsonObject {
            put("pattern", rhythm.pattern)
            put("stepsPerBeat", rhythm.stepsPerBeat)
            put("tempo", rhythm.tempo)
            put("rounds", 1)
            put("toleranceMs", 0)
        }
    return exploredActivity(JsonObject(mapOf("template" to JsonPrimitive("rhythmTapper"), "fields" to fields)), null, null, null, null)
}

sealed interface LessonDrawing {
    data class Table(
        val fields: TutorFigureContentTableFields,
    ) : LessonDrawing

    data class Worked(
        val fields: TutorFigureContentWorkedStepsFields,
    ) : LessonDrawing

    data class Activity(
        val explore: ExploredActivity,
    ) : LessonDrawing
}

fun lessonDrawing(content: JsonElement): LessonDrawing? {
    val written = content as? JsonObject ?: return null
    val fields = written["fields"] ?: return null
    return try {
        when ((written["template"] as? JsonPrimitive)?.content) {
            "table" -> {
                val table = ApiJson.decodeFromJsonElement(TutorFigureContentTableFields.serializer(), fields)
                if (table.headings.size < 2 || table.rows.any { it.size != table.headings.size }) return null
                LessonDrawing.Table(table)
            }

            "workedSteps" -> {
                LessonDrawing.Worked(ApiJson.decodeFromJsonElement(TutorFigureContentWorkedStepsFields.serializer(), fields))
            }

            else -> {
                exploredActivity(written, null, null, null, null)?.let { LessonDrawing.Activity(it) }
            }
        }
    } catch (_: IllegalArgumentException) {
        null
    }
}

private fun exploredActivity(
    written: JsonObject,
    expected: PlayableLibraryStepExplanationExploreExpected?,
    baseMap: ActivityBaseMap?,
    codeLanguage: CodeLanguageDescriptor?,
    score: PlayScore?,
): ExploredActivity? {
    val content = ApiJson.decodeFromJsonElement(ActivityStepContent.serializer(), JsonObject(written + NOTHING_TO_ASK))
    return ExploredActivity(
        content,
        activityFrame(content)?.takeIf { it.hasSupportedCanvas && it.canDrawFrom(score) } ?: return null,
        expected
            ?.takeIf { it.knownBy(PlayableLibraryStepExplanationExploreExpected.serializer()) }
            ?.recode<PlayableLibraryStepExplanationExploreExpected, ActivityExpected>(),
        baseMap,
        codeLanguage,
        score,
    )
}

private val NOTHING_TO_ASK =
    mapOf(
        "check" to
            buildJsonObject {
                put("kind", "choice")
                put("options", JsonArray(emptyList()))
                put("question", "")
            },
        "prompt" to JsonPrimitive(""),
    )

private fun activityFrame(content: ActivityStepContent): ActivityFrame? {
    val serializer = ActivityStepContent.serializer()
    // A set is drawn and judged from its score, so what its fields say in a new way changes nothing.
    if (content is PlayContent) {
        return content.recode<ActivityStepContent, ActivityFrame>().takeIf {
            it.knownBy(
                ActivityFrame.serializer(),
            )
        }
    }
    val supported = encodeWithKnownEnums(serializer, content.withPlayableInstruments().withoutDrawing())
    if (supported != null) {
        val frame = ApiJson.decodeFromJsonElement(ActivityFrame.serializer(), supported)
        return frame
    }

    val payload = ApiJson.encodeToJsonElement(serializer, content).jsonObject
    if ("check" !in payload) return null
    val frame = ApiJson.decodeFromJsonElement(ActivityFrame.serializer(), payload)
    if (frame.check !is ChoiceCheckValue && frame.check !is NumericCheckValue) return null
    if (encodeWithKnownEnums(ActivityCheck.serializer(), frame.check) == null) return null
    return frame.copy(hasSupportedCanvas = false)
}

private fun ActivityStepContent.withoutDrawing(): ActivityStepContent =
    if (this is CategorizeContent) CategorizeContent(value.copy(fields = value.fields.copy(drawn = null))) else this

private fun ActivityStepContent.withPlayableInstruments(): ActivityStepContent {
    if (this !is KeyboardContent || Instruments.UNKNOWN_DEFAULT_OPEN_API !in value.fields.instruments) return this
    val supported = value.fields.instruments.filter { it != Instruments.UNKNOWN_DEFAULT_OPEN_API }
    if (supported.isEmpty()) return this
    return KeyboardContent(value.copy(fields = value.fields.copy(instruments = supported)))
}

private fun PlayableLibraryStepLanguageExercise.Kind.toStepKind() =
    when (this) {
        PlayableLibraryStepLanguageExercise.Kind.ALPHABET -> StepKind.Alphabet
        PlayableLibraryStepLanguageExercise.Kind.FILL_BLANK -> StepKind.FillBlank
        PlayableLibraryStepLanguageExercise.Kind.LISTENING -> StepKind.Listening
        PlayableLibraryStepLanguageExercise.Kind.MATCH_COLUMNS -> StepKind.MatchColumns
        PlayableLibraryStepLanguageExercise.Kind.MULTIPLE_CHOICE -> StepKind.MultipleChoice
        PlayableLibraryStepLanguageExercise.Kind.READING -> StepKind.Reading
        PlayableLibraryStepLanguageExercise.Kind.REPLY -> StepKind.Reply
        PlayableLibraryStepLanguageExercise.Kind.TRANSLATION -> StepKind.Translation
        PlayableLibraryStepLanguageExercise.Kind.VOCABULARY -> StepKind.Vocabulary
    }
