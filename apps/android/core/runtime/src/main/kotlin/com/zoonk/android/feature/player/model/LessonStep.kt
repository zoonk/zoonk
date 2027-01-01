package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.android.feature.player.drawing.Drawing
import com.zoonk.android.feature.player.drawing.DrawnEndings
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.drawing.DrawnTitle
import com.zoonk.api.models.ActivityBaseMap
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityCheckNumeric
import com.zoonk.api.models.ActivityData
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityRoundedAnswer
import com.zoonk.api.models.LanguageUnitGrammarTipsInnerTipStepsInner
import com.zoonk.api.models.LessonExercise
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.LessonStepCitation
import com.zoonk.api.models.PlayScore
import com.zoonk.api.models.PlayableLibraryStepActivityContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelImage
import com.zoonk.api.models.PlayableLibraryStepActivityMinTolerance
import com.zoonk.api.models.PlayableLibraryStepCheckContent
import com.zoonk.api.models.PlayableLibraryStepCheckContentOptionsInner
import com.zoonk.api.models.PlayableLibraryStepExplanationContent
import com.zoonk.api.models.PlayableLibraryStepHookContentGuess
import com.zoonk.api.models.PlayableLibraryStepHookContentGuessOptionsInner
import com.zoonk.api.models.PlayableLibraryStepHookContentText
import com.zoonk.api.models.PlayableLibraryStepLanguageExerciseWordHints
import com.zoonk.api.models.PlayableLibraryStepSpokenAnswerContent
import com.zoonk.api.models.PlayableLibraryStepSpokenAnswerFromMemory
import com.zoonk.api.models.PlayableLibraryStepSummaryContent
import com.zoonk.api.models.PlayableLibraryStepTypedAnswerContent
import com.zoonk.api.models.PlayableLibraryStepWorkedExampleContent
import com.zoonk.api.models.ScreenPicture
import com.zoonk.api.models.StepMarks
import kotlinx.serialization.json.JsonElement

// The contract's names for each screen's content, so code reads by meaning, not by union position.
typealias ActivityStepContent = PlayableLibraryStepActivityContent
typealias ActivityAnswer = LessonStepAnswerActivityAnswer
typealias NumericCheck = ActivityCheckNumeric
typealias ActivityTolerance = PlayableLibraryStepActivityMinTolerance
typealias CheckStepContent = PlayableLibraryStepCheckContent
typealias CheckOption = PlayableLibraryStepCheckContentOptionsInner
typealias ExplanationStepContent = PlayableLibraryStepExplanationContent

typealias GrammarTipStep = LanguageUnitGrammarTipsInnerTipStepsInner
typealias GuessHook = PlayableLibraryStepHookContentGuess
typealias GuessOption = PlayableLibraryStepHookContentGuessOptionsInner
typealias TextHook = PlayableLibraryStepHookContentText
typealias SpokenAnswerStepContent = PlayableLibraryStepSpokenAnswerContent
typealias SpokenAnswerFromMemory = PlayableLibraryStepSpokenAnswerFromMemory
typealias SummaryStepContent = PlayableLibraryStepSummaryContent
typealias TypedAnswerStepContent = PlayableLibraryStepTypedAnswerContent
typealias WorkedExampleStepContent = PlayableLibraryStepWorkedExampleContent
typealias LanguageExercise = LessonExercise
typealias WordHints = PlayableLibraryStepLanguageExerciseWordHints
typealias StepCitation = LessonStepCitation

typealias StepVisual = JsonElement
typealias PictureDescription = PlayableLibraryStepActivityContentFormulaModelImage

enum class StepKind {
    Activity,
    Check,
    Explanation,
    Hook,
    Map,
    SpokenAnswer,
    Summary,
    TypedAnswer,
    WorkedExample,
    Alphabet,
    FillBlank,
    Listening,
    MatchColumns,
    MultipleChoice,
    Reading,
    Reply,
    Translation,
    Vocabulary,
    Unsupported,
}

@Immutable
data class StepImage(
    val id: String,
    val url: String,
    val alt: String,
    val width: Long?,
    val height: Long?,
    val clip: String? = null,
)

@Immutable
sealed interface StepContent {
    val kind: StepKind

    /** [frame] is what every template shares; [content] is the template's own, for its renderer. */
    data class Activity(
        val content: ActivityStepContent,
        val frame: ActivityFrame,
        val baseMap: ActivityBaseMap? = null,
        val offersSolution: Boolean = false,
        val roundedAnswer: ActivityRoundedAnswer? = null,
        val minTolerance: ActivityTolerance? = null,
        val codeLanguage: CodeLanguageDescriptor? = null,
        val score: PlayScore? = null,
        val drawn: DrawnEndings? = null,
        /** A screen of the lesson's own already has this tool do its thing for the learner to watch. */
        val isShownByLesson: Boolean = false,
    ) : StepContent {
        override val kind get() = StepKind.Activity
    }

    data class Check(
        val content: CheckStepContent,
    ) : StepContent {
        override val kind get() = StepKind.Check
    }

    data class Explanation(
        val content: ExplanationStepContent,
        val explore: ExploredActivity? = null,
        val drawn: DrawnScreen? = null,
    ) : StepContent {
        override val kind get() = StepKind.Explanation
    }

    data class Guess(
        val content: GuessHook,
    ) : StepContent {
        override val kind get() = StepKind.Hook
    }

    data class Fact(
        val content: TextHook,
        val drawn: DrawnTitle? = null,
    ) : StepContent {
        override val kind get() = StepKind.Hook
    }

    /**
     * [listening] is the same sentence as a listening exercise, for "I can't talk now"; null when there's none. [fromMemory] has the
     * tiles of a line the learner already met: it stays covered until they ask to see it, and one who can't talk builds it instead.
     */
    data class SpokenAnswer(
        val content: SpokenAnswerStepContent,
        val listening: LanguageExercise?,
        val fromMemory: SpokenAnswerFromMemory? = null,
    ) : StepContent {
        override val kind get() = StepKind.SpokenAnswer
    }

    data class Summary(
        val content: SummaryStepContent,
    ) : StepContent {
        override val kind get() = StepKind.Summary
    }

    /** The map that ends a lesson, rooted on its [title]; the player adds it, so it has no screen on the server. */
    data class Map(
        val map: LessonMap,
        val title: String,
        /** What the map's cases are drawn from. */
        val drawing: Drawing? = null,
    ) : StepContent {
        override val kind get() = StepKind.Map
    }

    data class TypedAnswer(
        val content: TypedAnswerStepContent,
    ) : StepContent {
        override val kind get() = StepKind.TypedAnswer
    }

    data class WorkedExample(
        val content: WorkedExampleStepContent,
    ) : StepContent {
        override val kind get() = StepKind.WorkedExample
    }

    data class Language(
        override val kind: StepKind,
        val exercise: LanguageExercise,
        val wordHints: WordHints?,
    ) : StepContent

    /**
     * A screen this version of the app can't show: a kind, template or value newer than the build. The learner can update the
     * app or go on without it, and the lesson's completion names [stepId] as unplayable so it doesn't count. [stepId] is null
     * when the server's screen came without one the app can read.
     */
    data class Unsupported(
        val stepId: String?,
    ) : StepContent {
        override val kind get() = StepKind.Unsupported
    }
}

/**
 * [imagePending] while the screen's picture is still being drawn; its wait started at
 * [pictureWaitStartedAt] (epoch milliseconds), so reopening the lesson doesn't restart it.
 * [position] is its place in the lesson as written, which a question's `basis` names. [marks] say
 * which of the lesson map's ideas a teaching screen or question is about and how its text is
 * marked; a screen written before they existed has none.
 */
@Immutable
data class LessonStep(
    val id: String,
    val skillId: String?,
    val content: StepContent,
    val image: StepImage? = null,
    val imagePending: Boolean = false,
    val pictureWaitStartedAt: Long? = null,
    val optionPictures: Map<String, StepImage> = emptyMap(),
    val citation: StepCitation? = null,
    val picture: ScreenPicture? = null,
    val position: Int = 0,
    val marks: StepMarks? = null,
    val voice: StepVoice? = null,
) {
    val kind: StepKind get() = content.kind

    /** A screen for a child who doesn't read yet: a voice says it, and its answers are pictures. */
    val isHeard: Boolean
        get() =
            when (val part = content) {
                is StepContent.Check -> part.content.heard != null
                is StepContent.Explanation -> part.content.heard != null
                else -> false
            }
}

/** The clips of a screen that's heard. Null for a line that has none yet. */
@Immutable
data class StepVoice(
    val audioUrl: String?,
    val options: Map<String, OptionVoice> = emptyMap(),
    val count: List<CountedPlace> = emptyList(),
) {
    val urls: List<String>
        get() =
            listOfNotNull(audioUrl) + count.mapNotNull { it.audioUrl } +
                options.values.flatMap { listOfNotNull(it.audioUrl, it.reasonAudioUrl) }
}

/**
 * The box one of the things on a picture to count has to itself, as shares of the picture, in the order they're counted: the
 * first one's [text] and clip say one, whichever thing is touched first.
 */
@Immutable
data class CountedPlace(
    val left: Double,
    val top: Double,
    val width: Double,
    val height: Double,
    val text: String,
    val audioUrl: String?,
)

/** An answer's name, for when it's touched, and its reason, for after the check. */
@Immutable
data class OptionVoice(
    val audioUrl: String?,
    val reasonAudioUrl: String?,
)

/** An explanation's activity to explore (main's `ActivityExplore`): its template's canvas with nothing to answer. */
@Immutable
data class ExploredActivity(
    val content: ActivityStepContent,
    val frame: ActivityFrame,
    val expected: ActivityExpected?,
    val baseMap: ActivityBaseMap? = null,
    val codeLanguage: CodeLanguageDescriptor? = null,
    val score: PlayScore? = null,
)

/** What every activity template shares: the frame draws it, the template's renderer the rest. */
@Immutable
@kotlinx.serialization.Serializable
data class ActivityFrame(
    val template: String,
    val prompt: String,
    val check: ActivityCheck,
    val data: ActivityData? = null,
    val practice: com.zoonk.api.models.ActivityPractice? = null,
    @kotlinx.serialization.Transient val hasSupportedCanvas: Boolean = true,
)
