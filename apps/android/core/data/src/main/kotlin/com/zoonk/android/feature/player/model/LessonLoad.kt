package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.recode
import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.api.ApiJson
import com.zoonk.api.encodeWithKnownEnums
import com.zoonk.api.models.ActivityBaseMap
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ExplanationLesson
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonTutorSuggestion
import com.zoonk.api.models.LibraryLessonRunAnswer
import com.zoonk.api.models.PlayableLibraryLessonResponse
import com.zoonk.api.models.PlayableLibraryLessonResponseOneOf1Lesson
import com.zoonk.api.models.PlayableLibraryStep
import com.zoonk.api.models.PlayableLibraryStepAnyOf3ContentExplore
import com.zoonk.api.models.PlayableLibraryStepAnyOf3ExploreExpected
import com.zoonk.api.models.PlayableLibraryStepAnyOf4Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf5Listening
import com.zoonk.api.models.PlayableLibraryStepAnyOf9
import com.zoonk.api.models.PlayableLibraryStepAnyOf9Exercise
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOf30Fields.Instruments
import com.zoonk.api.models.PlayableLibraryStepAnyOfImage
import com.zoonk.api.models.PlayableLibraryStepAnyOfOptionPicturesValue
import com.zoonk.api.models.ScreenPicture
import com.zoonk.api.models.StepMarks
import kotlinx.serialization.SerializationStrategy
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import com.zoonk.api.models.PlayableLibraryStepAnyOfContent.PlayableLibraryStepAnyOfContentOneOf30Value as KeyboardContent
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfCheck.PlayableLibraryStepAnyOfContentOneOfCheckOneOf2Value as NumericCheckValue
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfCheck.PlayableLibraryStepAnyOfContentOneOfCheckOneOfValue as ChoiceCheckValue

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
    val estimatedMinutes: Long,
)

@Immutable
data class PlayableLesson(
    val id: String,
    val title: String,
    val description: String,
    val estimatedMinutes: Long,
    val language: String,
    val targetLanguage: String?,
    val chapterId: String?,
    val steps: List<LessonStep>,
    val map: LessonMap?,
    val tutorSuggestions: List<LessonTutorSuggestion>,
    val resume: List<LibraryLessonRunAnswer> = emptyList(),
    val saved: Boolean? = null,
)

fun PlayableLibraryLessonResponse.toLessonLoad(): LessonLoad =
    when (this) {
        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseOneOf3Value -> {
            throw ApiException(ApiError.Unavailable)
        }

        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseOneOfValue -> {
            val lesson = value.lesson
            LessonLoad.Ready(
                PlayableLesson(
                    id = lesson.id.toString(),
                    title = lesson.title,
                    description = lesson.description,
                    estimatedMinutes = lesson.estimatedMinutes,
                    language = lesson.language,
                    targetLanguage = lesson.targetLanguage,
                    chapterId = lesson.chapter?.id?.toString(),
                    steps = lesson.steps.toLessonSteps(),
                    map = lesson.summary.withIdeas(),
                    tutorSuggestions = value.tutorSuggestions,
                    resume = value.resume.orEmpty(),
                    saved = value.saved,
                ),
            )
        }

        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseOneOf1Value -> {
            LessonLoad.NotGenerated(value.lesson.toOutline())
        }

        is PlayableLibraryLessonResponse.PlayableLibraryLessonResponseOneOf2Value -> {
            LessonLoad.SessionRequired(value.lesson.toOutline())
        }
    }

/** A quick explanation's lesson, which comes with it already written. */
fun ExplanationLesson.toPlayableLesson(): PlayableLesson =
    PlayableLesson(
        id = id.toString(),
        title = title,
        description = description,
        estimatedMinutes = estimatedMinutes,
        language = language,
        targetLanguage = targetLanguage,
        chapterId = chapter?.id?.toString(),
        steps = steps.toLessonSteps(),
        map = summary.withIdeas(),
        tutorSuggestions = emptyList(),
    )

private fun LessonMap?.withIdeas() = this?.takeIf { it.ideas.isNotEmpty() }

private fun PlayableLibraryLessonResponseOneOf1Lesson.toOutline() =
    LessonOutline(id = id.toString(), title = title, description = description, estimatedMinutes = estimatedMinutes)

private fun List<PlayableLibraryStep>.toLessonSteps() = mapIndexed { index, step -> step.toLessonStep(index) }

/**
 * The lesson's screen at [index] as the app plays it. One this build can't show becomes [StepContent.Unsupported] instead of
 * failing the lesson: the learner can update the app or go on without it. That's a kind it doesn't know, or a known kind whose
 * content holds a value newer than the build (a variant, a layout, a language), which it would otherwise draw as something else.
 */
fun PlayableLibraryStep.toLessonStep(index: Int = 0): LessonStep = supportedStep()?.takeIf { it.content.isKnown } ?: unsupported(index)

/**
 * Whether every value in a screen's own content is one this build knows. An activity decides in [activityFrame], which can still
 * ask a choice without its canvas, and an explanation's explore is an extra it leaves out on its own.
 */
private val StepContent.isKnown: Boolean
    get() =
        when (this) {
            is StepContent.Activity, is StepContent.Map, is StepContent.Unsupported -> true
            is StepContent.Challenge -> content.knownBy(ChallengeStepContent.serializer())
            is StepContent.Check -> content.knownBy(CheckStepContent.serializer())
            is StepContent.Explanation -> content.copy(explore = null).knownBy(ExplanationStepContent.serializer())
            is StepContent.Guess -> content.knownBy(GuessHook.serializer())
            is StepContent.Fact -> content.knownBy(TextHook.serializer())
            is StepContent.SpokenAnswer -> content.knownBy(SpokenAnswerStepContent.serializer())
            is StepContent.Summary -> content.knownBy(SummaryStepContent.serializer())
            is StepContent.TypedAnswer -> content.knownBy(TypedAnswerStepContent.serializer())
            is StepContent.WorkedExample -> content.knownBy(WorkedExampleStepContent.serializer())
            is StepContent.Language -> exercise.knownBy(LanguageExercise.serializer())
        }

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
        is PlayableLibraryStep.PlayableLibraryStepAnyOf10Value -> {
            null
        }

        is PlayableLibraryStep.PlayableLibraryStepAnyOfValue -> {
            with(value) {
                teaching(
                    id = id.toString(),
                    skillId = skillId?.toString(),
                    content =
                        StepContent.Activity(
                            content,
                            activityFrame(content) ?: return@with null,
                            baseMap,
                            roundedAnswer,
                            minTolerance,
                            codeLanguage,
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf1Value -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.Challenge(content),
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf2Value -> {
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
                )
            }
        }

        is PlayableLibraryStep.PlayableLibraryStepAnyOf3Value -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.Explanation(content, content.explore?.let { exploredActivity(it, exploreExpected, baseMap, codeLanguage) }),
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf4Value -> {
            with(value) {
                val hook =
                    when (val hook = content) {
                        is PlayableLibraryStepAnyOf4Content.PlayableLibraryStepAnyOf4ContentOneOf2Value -> return@with null
                        is PlayableLibraryStepAnyOf4Content.PlayableLibraryStepAnyOf4ContentOneOfValue -> StepContent.Guess(hook.value)
                        is PlayableLibraryStepAnyOf4Content.PlayableLibraryStepAnyOf4ContentOneOf1Value -> StepContent.Fact(hook.value)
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf5Value -> {
            with(value) {
                teaching(
                    id.toString(),
                    skillId?.toString(),
                    StepContent.SpokenAnswer(
                        content,
                        listening?.takeIf { it.knownBy(PlayableLibraryStepAnyOf5Listening.serializer()) }?.toExercise(),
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf6Value -> {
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf7Value -> {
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf8Value -> {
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

        is PlayableLibraryStep.PlayableLibraryStepAnyOf9Value -> {
            with(value) {
                if (exercise is PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf8Value) return@with null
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
private fun teaching(
    id: String,
    skillId: String?,
    content: StepContent,
    image: PlayableLibraryStepAnyOfImage?,
    imagePending: Boolean,
    pictureWaitStartedAt: Long?,
    optionPictures: Map<String, PlayableLibraryStepAnyOfOptionPicturesValue>?,
    citation: StepCitation?,
    picture: ScreenPicture?,
    position: Int,
    marks: StepMarks?,
) = LessonStep(
    id = id,
    skillId = skillId,
    content = content,
    image = image?.let { StepImage(it.id.toString(), it.url, it.alt, it.width, it.height) },
    imagePending = imagePending,
    pictureWaitStartedAt = pictureWaitStartedAt,
    optionPictures =
        optionPictures.orEmpty().mapValues { (_, picture) ->
            StepImage(picture.id.toString(), picture.url, picture.alt, picture.width, picture.height)
        },
    citation = citation,
    picture = picture,
    position = position,
    marks = marks,
)

/** Main's `toCanvasContent`: the explore's template, fields and data, drawn as an activity with nothing to ask. */
private fun exploredActivity(
    explore: PlayableLibraryStepAnyOf3ContentExplore,
    expected: PlayableLibraryStepAnyOf3ExploreExpected?,
    baseMap: ActivityBaseMap?,
    codeLanguage: CodeLanguageDescriptor?,
): ExploredActivity? {
    val written = ApiJson.encodeToJsonElement(PlayableLibraryStepAnyOf3ContentExplore.serializer(), explore).jsonObject
    val content = ApiJson.decodeFromJsonElement(ActivityStepContent.serializer(), JsonObject(written + NOTHING_TO_ASK))
    return ExploredActivity(
        content,
        activityFrame(content)?.takeIf { it.hasSupportedCanvas } ?: return null,
        expected?.recode<PlayableLibraryStepAnyOf3ExploreExpected, ActivityExpected>(),
        baseMap,
        codeLanguage,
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
    val supported = encodeWithKnownEnums(serializer, content.withPlayableInstruments())
    if (supported != null) return ApiJson.decodeFromJsonElement(ActivityFrame.serializer(), supported)

    val payload = ApiJson.encodeToJsonElement(serializer, content).jsonObject
    if ("check" !in payload) return null
    val frame = ApiJson.decodeFromJsonElement(ActivityFrame.serializer(), payload)
    if (frame.check !is ChoiceCheckValue && frame.check !is NumericCheckValue) return null
    if (canvasOwnsAnswer(frame.template) || encodeWithKnownEnums(ActivityCheck.serializer(), frame.check) == null) return null
    return frame.copy(hasSupportedCanvas = false)
}

private fun ActivityStepContent.withPlayableInstruments(): ActivityStepContent {
    if (this !is KeyboardContent || Instruments.UNKNOWN_DEFAULT_OPEN_API !in value.fields.instruments) return this
    val supported = value.fields.instruments.filter { it != Instruments.UNKNOWN_DEFAULT_OPEN_API }
    if (supported.isEmpty()) return this
    return KeyboardContent(value.copy(fields = value.fields.copy(instruments = supported)))
}

private fun PlayableLibraryStepAnyOf9.Kind.toStepKind() =
    when (this) {
        PlayableLibraryStepAnyOf9.Kind.ALPHABET -> StepKind.Alphabet
        PlayableLibraryStepAnyOf9.Kind.FILL_BLANK -> StepKind.FillBlank
        PlayableLibraryStepAnyOf9.Kind.LISTENING -> StepKind.Listening
        PlayableLibraryStepAnyOf9.Kind.MATCH_COLUMNS -> StepKind.MatchColumns
        PlayableLibraryStepAnyOf9.Kind.MULTIPLE_CHOICE -> StepKind.MultipleChoice
        PlayableLibraryStepAnyOf9.Kind.READING -> StepKind.Reading
        PlayableLibraryStepAnyOf9.Kind.TRANSLATION -> StepKind.Translation
        PlayableLibraryStepAnyOf9.Kind.VOCABULARY -> StepKind.Vocabulary
    }

/** The spoken screen's fallback and a language screen's exercise are one schema, generated twice. */
private fun PlayableLibraryStepAnyOf5Listening.toExercise(): LanguageExercise? =
    when (this) {
        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf8Value -> {
            null
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOfValue -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOfValue(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf1Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf1Value(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf2Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf2Value(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf3Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf3Value(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf4Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf4Value(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf5Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf5Value(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf6Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf6Value(value)
        }

        is PlayableLibraryStepAnyOf5Listening.PlayableLibraryStepAnyOf5ListeningOneOf7Value -> {
            PlayableLibraryStepAnyOf9Exercise.PlayableLibraryStepAnyOf5ListeningOneOf7Value(value)
        }
    }
