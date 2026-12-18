package com.zoonk.android.feature.player.model

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.code.CodeLanguageDescriptor
import com.zoonk.api.models.ActivityBaseMap
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityCheckChoice
import com.zoonk.api.models.ActivityCheckInteraction
import com.zoonk.api.models.ActivityCheckNumeric
import com.zoonk.api.models.ActivityData
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.ActivityRoundedAnswer
import com.zoonk.api.models.LanguageUnitGrammarTipsInnerTipStepsInner
import com.zoonk.api.models.LanguageUnitGrammarTipsInnerTipStepsInnerPartsInner
import com.zoonk.api.models.LessonExercise
import com.zoonk.api.models.LessonMap
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.LessonStepCitation
import com.zoonk.api.models.PlayableLibraryStepActivityContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelImage
import com.zoonk.api.models.PlayableLibraryStepActivityMinTolerance
import com.zoonk.api.models.PlayableLibraryStepCheckContent
import com.zoonk.api.models.PlayableLibraryStepCheckContentBasis
import com.zoonk.api.models.PlayableLibraryStepCheckContentOptionsInner
import com.zoonk.api.models.PlayableLibraryStepExplanationContent
import com.zoonk.api.models.PlayableLibraryStepExplanationContentTip
import com.zoonk.api.models.PlayableLibraryStepHookContentGuess
import com.zoonk.api.models.PlayableLibraryStepHookContentGuessOptionsInner
import com.zoonk.api.models.PlayableLibraryStepHookContentText
import com.zoonk.api.models.PlayableLibraryStepLanguageExerciseWordHints
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCase
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInner
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMessagesInner
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInner
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInnerNotesInner
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInnerTimeJumpPanel
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseMetersInner
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseSkillsInner
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseTeamInner
import com.zoonk.api.models.PlayableLibraryStepSpokenAnswerContent
import com.zoonk.api.models.PlayableLibraryStepSummaryContent
import com.zoonk.api.models.PlayableLibraryStepTypedAnswerContent
import com.zoonk.api.models.PlayableLibraryStepWorkedExampleContent
import com.zoonk.api.models.ScreenPicture
import com.zoonk.api.models.SituationCarriedWorld
import com.zoonk.api.models.SituationWorld
import com.zoonk.api.models.StepMarks
import kotlinx.serialization.json.JsonElement

// The contract's names for each screen's content, so code reads by meaning, not by union position.
typealias ActivityStepContent = PlayableLibraryStepActivityContent
typealias ActivityAnswer = LessonStepAnswerActivityAnswer
typealias ChoiceCheck = ActivityCheckChoice
typealias InteractionCheck = ActivityCheckInteraction
typealias NumericCheck = ActivityCheckNumeric
typealias ActivityTolerance = PlayableLibraryStepActivityMinTolerance
typealias ChapterCase = PlayableLibraryStepSimulationContentCaseScreenCase
typealias CaseBeat = PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInner
typealias CaseMove = PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInner
typealias CaseMeter = PlayableLibraryStepSimulationContentCaseScreenCaseMetersInner
typealias CaseNote = PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInnerNotesInner
typealias CaseSkill = PlayableLibraryStepSimulationContentCaseScreenCaseSkillsInner
typealias CaseSlot = PlayableLibraryStepSimulationContentCaseScreenCaseTeamInner
typealias CaseMessage = PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMessagesInner
typealias CasePanel = PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInnerTimeJumpPanel
typealias CheckStepContent = PlayableLibraryStepCheckContent
typealias CheckOption = PlayableLibraryStepCheckContentOptionsInner
typealias ExplanationStepContent = PlayableLibraryStepExplanationContent

typealias GrammarTip = PlayableLibraryStepExplanationContentTip
typealias GrammarTipStep = LanguageUnitGrammarTipsInnerTipStepsInner
typealias GrammarTipPart = LanguageUnitGrammarTipsInnerTipStepsInnerPartsInner
typealias GuessHook = PlayableLibraryStepHookContentGuess
typealias GuessOption = PlayableLibraryStepHookContentGuessOptionsInner
typealias TextHook = PlayableLibraryStepHookContentText
typealias SpokenAnswerStepContent = PlayableLibraryStepSpokenAnswerContent
typealias SummaryStepContent = PlayableLibraryStepSummaryContent
typealias TypedAnswerStepContent = PlayableLibraryStepTypedAnswerContent
typealias WorkedExampleStepContent = PlayableLibraryStepWorkedExampleContent
typealias LanguageExercise = LessonExercise
typealias WordHints = PlayableLibraryStepLanguageExerciseWordHints
typealias StepCitation = LessonStepCitation

typealias StepVisual = JsonElement
typealias StepBasis = PlayableLibraryStepCheckContentBasis
typealias PictureDescription = PlayableLibraryStepActivityContentFormulaModelImage

enum class StepKind {
    Activity,
    Simulation,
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

    data class Simulation(
        val content: SimulationContent,
        val carried: SituationCarriedWorld? = null,
        val saved: List<Situation.Choice> = emptyList(),
        val world: SituationWorld? = null,
        val canSaveRule: Boolean = false,
    ) : StepContent {
        override val kind get() = StepKind.Simulation
    }

    data class Case(
        val content: ChapterCase,
    ) : StepContent {
        override val kind get() = StepKind.Simulation
        val scene = content.caseSituation()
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
    val decision: Decision? get() =
        when (val part = content) {
            is StepContent.Activity -> part.frame.situation
            is StepContent.Guess -> part.content.situation?.let { Decision(it.replays?.toInt()) }
            else -> null
        }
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

@kotlinx.serialization.Serializable
data class Decision(
    val replays: Int? = null,
)

/** What every activity template shares: the frame draws it, the template's renderer the rest. */
@Immutable
@kotlinx.serialization.Serializable
data class ActivityFrame(
    val template: String,
    val prompt: String,
    val check: ActivityCheck,
    val data: ActivityData? = null,
    val situation: Decision? = null,
    @kotlinx.serialization.Transient val hasSupportedCanvas: Boolean = true,
)

fun canvasOwnsAnswer(template: String): Boolean = template == "guessReveal"
