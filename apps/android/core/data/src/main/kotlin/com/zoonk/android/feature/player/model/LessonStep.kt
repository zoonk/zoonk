package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.api.models.ActivityBaseMap
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityRoundedAnswer
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonStepAnswerOneOf3Answer
import com.zoonk.api.models.PlayableLibraryStepAnyOf1Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentEndingsInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentMetersInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentNodesInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInnerNotesInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInnerRepliesInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInnerTimeJumpPanel
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentSkillsInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf1ContentTeamInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf2Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf2ContentBasis
import com.zoonk.api.models.PlayableLibraryStepAnyOf2ContentOptionsInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf3Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf4ContentOneOf
import com.zoonk.api.models.PlayableLibraryStepAnyOf4ContentOneOf1
import com.zoonk.api.models.PlayableLibraryStepAnyOf4ContentOneOfOptionsInner
import com.zoonk.api.models.PlayableLibraryStepAnyOf5Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf6Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf7Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf8Content
import com.zoonk.api.models.PlayableLibraryStepAnyOf9Exercise
import com.zoonk.api.models.PlayableLibraryStepAnyOf9WordHints
import com.zoonk.api.models.PlayableLibraryStepAnyOfCitation
import com.zoonk.api.models.PlayableLibraryStepAnyOfContent
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfCheck
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfCheckOneOf
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfCheckOneOf1
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfCheckOneOf2
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfData
import com.zoonk.api.models.PlayableLibraryStepAnyOfContentOneOfImage
import com.zoonk.api.models.PlayableLibraryStepAnyOfMinTolerance
import com.zoonk.api.models.ScreenPicture
import com.zoonk.api.models.StepMarks
import kotlinx.serialization.json.JsonElement

// The contract's names for each screen's content, so code reads by meaning, not by union position.
typealias ActivityStepContent = PlayableLibraryStepAnyOfContent
typealias ActivityCheck = PlayableLibraryStepAnyOfContentOneOfCheck
typealias ActivityData = PlayableLibraryStepAnyOfContentOneOfData
typealias ActivityAnswer = LessonStepAnswerOneOf3Answer
typealias ChoiceCheck = PlayableLibraryStepAnyOfContentOneOfCheckOneOf
typealias InteractionCheck = PlayableLibraryStepAnyOfContentOneOfCheckOneOf1
typealias NumericCheck = PlayableLibraryStepAnyOfContentOneOfCheckOneOf2
typealias ActivityTolerance = PlayableLibraryStepAnyOfMinTolerance
typealias ChallengeStepContent = PlayableLibraryStepAnyOf1Content
typealias ChallengeNode = PlayableLibraryStepAnyOf1ContentNodesInner
typealias ChallengeChoice = PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInner
typealias ChallengeEnding = PlayableLibraryStepAnyOf1ContentEndingsInner
typealias ChallengeMeter = PlayableLibraryStepAnyOf1ContentMetersInner
typealias ChallengeNote = PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInnerNotesInner
typealias ChallengeSkill = PlayableLibraryStepAnyOf1ContentSkillsInner
typealias ChallengeSlot = PlayableLibraryStepAnyOf1ContentTeamInner
typealias ChallengeMessage = PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInnerRepliesInner
typealias ChallengePanel = PlayableLibraryStepAnyOf1ContentNodesInnerChoicesInnerTimeJumpPanel
typealias CheckStepContent = PlayableLibraryStepAnyOf2Content
typealias CheckOption = PlayableLibraryStepAnyOf2ContentOptionsInner
typealias ExplanationStepContent = PlayableLibraryStepAnyOf3Content
typealias GuessHook = PlayableLibraryStepAnyOf4ContentOneOf
typealias GuessOption = PlayableLibraryStepAnyOf4ContentOneOfOptionsInner
typealias TextHook = PlayableLibraryStepAnyOf4ContentOneOf1
typealias SpokenAnswerStepContent = PlayableLibraryStepAnyOf5Content
typealias SummaryStepContent = PlayableLibraryStepAnyOf6Content
typealias TypedAnswerStepContent = PlayableLibraryStepAnyOf7Content
typealias WorkedExampleStepContent = PlayableLibraryStepAnyOf8Content
typealias LanguageExercise = PlayableLibraryStepAnyOf9Exercise
typealias WordHints = PlayableLibraryStepAnyOf9WordHints
typealias StepCitation = PlayableLibraryStepAnyOfCitation

typealias StepVisual = JsonElement
typealias StepBasis = PlayableLibraryStepAnyOf2ContentBasis
typealias PictureDescription = PlayableLibraryStepAnyOfContentOneOfImage

enum class StepKind {
    Activity,
    Challenge,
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
)

@Immutable
sealed interface StepContent {
    val kind: StepKind

    /** [frame] is what every template shares; [content] is the template's own, for its renderer. */
    data class Activity(
        val content: ActivityStepContent,
        val frame: ActivityFrame,
        val baseMap: ActivityBaseMap? = null,
        val roundedAnswer: ActivityRoundedAnswer? = null,
        val minTolerance: ActivityTolerance? = null,
        val codeLanguage: CodeLanguageDescriptor? = null,
    ) : StepContent {
        override val kind get() = StepKind.Activity
    }

    data class Challenge(
        val content: ChallengeStepContent,
    ) : StepContent {
        override val kind get() = StepKind.Challenge
    }

    data class Check(
        val content: CheckStepContent,
    ) : StepContent {
        override val kind get() = StepKind.Check
    }

    data class Explanation(
        val content: ExplanationStepContent,
        val explore: ExploredActivity? = null,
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
    ) : StepContent {
        override val kind get() = StepKind.Hook
    }

    /** [listening] is the same sentence as a listening exercise, for "I can't talk now"; null when there's none. */
    data class SpokenAnswer(
        val content: SpokenAnswerStepContent,
        val listening: LanguageExercise?,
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
) {
    val kind: StepKind get() = content.kind
}

/** An explanation's activity to explore (main's `ActivityExplore`): its template's canvas with nothing to answer. */
@Immutable
data class ExploredActivity(
    val content: ActivityStepContent,
    val frame: ActivityFrame,
    val expected: ActivityExpected?,
    val baseMap: ActivityBaseMap? = null,
    val codeLanguage: CodeLanguageDescriptor? = null,
)

/** What every activity template shares: the frame draws it, the template's renderer the rest. */
@Immutable
@kotlinx.serialization.Serializable
data class ActivityFrame(
    val template: String,
    val prompt: String,
    val check: ActivityCheck,
    val data: ActivityData? = null,
    @kotlinx.serialization.Transient val hasSupportedCanvas: Boolean = true,
)

fun canvasOwnsAnswer(template: String): Boolean = template == "guessReveal"
