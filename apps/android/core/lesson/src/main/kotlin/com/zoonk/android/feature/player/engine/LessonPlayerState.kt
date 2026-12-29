package com.zoonk.android.feature.player.engine

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LibraryLessonCompletion
import kotlin.time.Instant

enum class LessonPhase { Playing, Checking, Feedback, Completed }

enum class LessonNotice { AnswerNotSaved, PictureReady, SkillSkipped }

/** A typed or spoken answer the server couldn't grade for a reason the learner should see. */
@Immutable
sealed interface CheckIssue {
    data class Refused(
        val refusal: LessonRefusal,
    ) : CheckIssue

    data object NoSpeech : CheckIssue

    data object MissedStart : CheckIssue
}

/** A saved answer: [answer] is null for a recording, whose words are in [result]. */
@Immutable
data class RunAnswer(
    val stepId: String,
    val isCorrect: Boolean,
    val answeredAt: Instant,
    val answer: LessonAnswer?,
    val result: StepResult,
    private val originalChecked: Boolean? = null,
) {
    val counted: Boolean get() = originalChecked ?: result.checked
}

/** One attempt at a screen, as it showed: its answer, result, revealed steps and canvas [round]. */
@Immutable
data class LessonAttempt(
    val answer: LessonAnswer?,
    val result: StepResult,
    val revealed: Int?,
    val round: Int,
)

/** Where Hyperdrive stood when the run started: right answers on [knownStepIds] don't build it. */
@Immutable
data class HyperdriveStart(
    val knownStepIds: Set<String>,
    val streak: Int,
)

@Immutable
sealed interface LessonRun {
    data object Idle : LessonRun

    /** [carriedStepIds] were answered in an earlier sitting, so they don't replay Hyperdrive. */
    data class Started(
        val runId: String,
        val hyperdrive: HyperdriveStart,
        val carriedStepIds: Set<String>,
    ) : LessonRun

    data class Refused(
        val refusal: LessonRefusal,
    ) : LessonRun
}

enum class CompletionStatus { Ready, Saving, Saved, Failed }

/** [testedOut] when "I already know this" passed every check and skipped the rest. */
@Immutable
data class LessonCompletion(
    val status: CompletionStatus,
    val result: LibraryLessonCompletion? = null,
    val testedOut: Boolean = false,
    val saveFailures: Int = 0,
)

@Immutable
data class QuickCheck(
    val missed: Boolean,
    val returnPosition: Int,
    val returnQueue: List<String>,
)

@Immutable
data class Miss(
    val stepId: String,
    val skillId: String?,
)

/** A skill "Can't write now" or "I can't talk now" turns off for the day: its screens ahead leave the lesson until it's back on. */
@Immutable
sealed interface DaySkill {
    data object Writing : DaySkill

    /** Speaking screens leave when there's nothing to hear instead ([isUnspeakable]). */
    data class Speaking(
        val cantListen: Boolean,
    ) : DaySkill
}

/**
 * "Turn back on" for the [skill] just turned off: the lesson as it was ([position], [queue]) and the screens it [leftOut]. Left-out
 * writing is sent to the server as skipped; left-out speaking is this device's alone, kept with the screens it can't play.
 */
@Immutable
data class SkillRestore(
    val skill: DaySkill,
    val position: Int,
    val queue: List<String>,
    val leftOut: List<String>,
)

/**
 * One lesson's play, as main's reducer keeps it: [queue] is the order of screens (a missed check
 * comes back at its end), [position] the one in view. Times are epoch milliseconds.
 */
@Immutable
data class LessonPlayerState(
    val lessonId: String,
    val steps: Map<String, LessonStep>,
    val queue: List<String>,
    val position: Int = 0,
    val phase: LessonPhase = LessonPhase.Playing,
    val answers: Map<String, LessonAnswer> = emptyMap(),
    /** Moves on wherever a screen's answer starts over, so what the learner did on its canvas lasts exactly as long as the answer. */
    val rounds: Map<String, Int> = emptyMap(),
    val results: Map<String, StepResult> = emptyMap(),
    /** A question's attempt from before its retry started over, which its earlier copy still shows. */
    val firstAttempts: Map<String, LessonAttempt> = emptyMap(),
    /** The lesson's screens before the furthest one shown, which stay finished when Previous goes back over them. */
    val passed: Set<String> = emptySet(),
    val firstVerdicts: Map<String, Boolean> = emptyMap(),
    val checkFailed: Boolean = false,
    val checkIssue: CheckIssue? = null,
    val completion: LessonCompletion? = null,
    val helped: List<String> = emptyList(),
    val misses: List<Miss> = emptyList(),
    val notice: LessonNotice? = null,
    val quickCheck: QuickCheck? = null,
    /** After a finish the server found incomplete: the screens to answer again, each with why. */
    val recovery: Map<String, LessonNotice> = emptyMap(),
    val retried: List<String> = emptyList(),
    val revealed: Map<String, Int> = emptyMap(),
    val run: LessonRun = LessonRun.Idle,
    val reviewing: Boolean = false,
    val enteredByContinue: Boolean = false,
    /**
     * A first miss the learner fixes themselves (a word bank's): its verdict shows in the bar without the answer, which stays
     * theirs to change; their first change, or Try again, takes the verdict away and brings Check back.
     */
    val missedTry: StepResult? = null,
    val skippedWritingStepIds: List<String> = emptyList(),
    val stepStartedAt: Long = 0,
    val unavailableStepIds: List<String> = emptyList(),
    /** While [notice] is [LessonNotice.SkillSkipped]: how to put the skill's screens back. */
    val skillRestore: SkillRestore? = null,
    val resumedPlace: LessonPlace? = null,
    val localPlace: LessonPlace? = null,
    val startedPractices: Set<String> = emptySet(),
    val practiceWork: Map<String, String> = emptyMap(),
    val drawnWork: Map<String, DrawnWork> = emptyMap(),
    val notebook: Boolean = false,
    val original: LessonPlayerState? = null,
    /**
     * The screens of earlier lessons this one opens with. The learner plays them like any other, and they count for nothing
     * here: no score, streak, place or progress.
     */
    val openerIds: Set<String> = emptySet(),
    /** Null outside a language lesson, whose missed lines come back at its end. */
    val targetLanguage: String? = null,
    /** The screens whose first miss the learner was given back to put right, until the screen starts over. */
    val selfCorrected: Set<String> = emptySet(),
) {
    val currentStep: LessonStep? get() = queue.getOrNull(position)?.let(steps::get)

    companion object {
        fun initial(
            lessonId: String,
            steps: List<LessonStep>,
            now: Long,
            openers: List<LessonStep> = emptyList(),
            targetLanguage: String? = null,
        ): LessonPlayerState {
            val played = openers + steps
            val byId = played.associateBy(LessonStep::id)
            val queue = played.filterNot { it.kind == StepKind.Map }.map(LessonStep::id)
            val isEmpty = queue.isEmpty()

            return LessonPlayerState(
                lessonId = lessonId,
                steps = byId,
                queue = queue,
                phase = if (isEmpty) LessonPhase.Completed else LessonPhase.Playing,
                completion = if (isEmpty) LessonCompletion(CompletionStatus.Ready) else null,
                stepStartedAt = now,
                openerIds = openers.map(LessonStep::id).toSet(),
                targetLanguage = targetLanguage,
            )
        }
    }
}
