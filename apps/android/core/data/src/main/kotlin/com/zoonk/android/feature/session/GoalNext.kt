package com.zoonk.android.feature.session

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.plan.PathStageView
import com.zoonk.android.feature.plan.toView
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.reached
import com.zoonk.api.models.GoalBlock
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.GoalNextStudy
import com.zoonk.api.models.GoalReviewStop
import com.zoonk.api.models.GoalStop
import com.zoonk.api.models.GoalStopKind
import com.zoonk.api.models.GoalStopPaper
import com.zoonk.api.models.NextLevelCourse
import com.zoonk.api.models.NextLevelOffer
import com.zoonk.api.models.PathNextLevelOffer
import java.util.UUID

enum class StopKind { Lesson, Practice, Trickster, Call, Mock, Essay, Test, Review, Mistakes }

enum class StopStatus { Later, Todo, Active, Done, Skipped, Known }

/** One stop of a goal's path, or the day's Review. */
@Immutable
data class PathStop(
    val key: String,
    val kind: StopKind,
    val status: StopStatus,
    /** Null when its kind names it. */
    val title: String? = null,
    val summary: String? = null,
    val minutes: Int? = null,
    val questions: Int? = null,
    val number: Int? = null,
    val answeredShare: Float = 0f,
    /** A mock with the exam's real paper and clock. */
    val fullPaper: Boolean = false,
    val paper: GoalStopPaper? = null,
    val canSkip: Boolean = false,
    /** The lesson cap that holds it: a lesson the learner hasn't started, once their lesson starts are used up. */
    val hold: Limit.Reached? = null,
    val writing: Boolean = false,
    val blockId: UUID? = null,
    val sessionId: UUID? = null,
    val lessonId: UUID? = null,
    val planItemId: UUID? = null,
    val practiceKey: String? = null,
    /** A call's: who the learner talks to, once its situation is written. */
    val characterName: String? = null,
    /** The Trickster's fight's: the stage it ends. */
    val stage: Int? = null,
) {
    val needsIntro: Boolean get() = kind == StopKind.Mock && status == StopStatus.Todo

    val isOver: Boolean
        get() = status == StopStatus.Done || status == StopStatus.Skipped || status == StopStatus.Known

    val isOpen: Boolean get() = status == StopStatus.Todo || status == StopStatus.Active

    /** A skipped stop is still the learner's to take. */
    val canStart: Boolean get() = isOpen || status == StopStatus.Skipped
}

/** Up to four lessons of one chapter and the stop that closes them, or one long task. */
@Immutable
data class StudyBlock(
    val title: String?,
    val stops: List<PathStop>,
    /** An exam's subject, named as the plan's areas are. */
    val subject: String? = null,
    val longTask: Boolean = false,
)

@Immutable
data class FollowingBlock(
    val title: String,
    val lessons: Int,
)

@Immutable
data class ExamSoon(
    val name: String,
    val daysLeft: Int,
    val estimated: Boolean,
)

/** Where a finished goal can go on. */
@Immutable
sealed interface NextLevel {
    val courses: List<NextLevelCourse> get() = emptyList()
    val goalId: UUID

    data class Level(
        override val goalId: UUID,
        val title: String,
        val startedGoalId: UUID?,
        val field: NextLevelCourse? = null,
    ) : NextLevel {
        override val courses: List<NextLevelCourse> get() = listOfNotNull(this.field)
    }

    data class Aim(
        override val goalId: UUID,
        val from: String,
        val to: String,
    ) : NextLevel

    data class Related(
        override val goalId: UUID,
        override val courses: List<NextLevelCourse>,
    ) : NextLevel
}

/** What comes next in a goal, as Today, Up next and onboarding's last screen draw it. */
@Immutable
sealed interface GoalNextView {
    /** The goal's exam in its last 30 days, in every state; null outside them. */
    val exam: ExamSoon?

    /** A full mock the learner dated, shown over what's next until it's taken or skipped. */
    val datedMock: PathStop?

    /** The goal's mistakes from earlier days, offered as its stage starts, over the block or the wait for its lessons. */
    val mistakes: PathStop? get() = null

    /** Every stop the learner can take now, in the order they're listed. */
    val rows: List<PathStop> get() = listOfNotNull(datedMock, mistakes)

    /** The stop that comes next: without a block to study, a dated mock, then the stage's mistakes. */
    val next: PathStop? get() = datedMock ?: mistakes

    /** The stage the next stop is in; null for a goal with no stages. */
    val stage: PathStageView? get() = null

    data class Study(
        val block: StudyBlock,
        val nextKey: String?,
        /** A lesson that came back, offered beside the block and never counted in it. */
        val returning: PathStop?,
        val review: PathStop?,
        /** The block's stop the Review comes after; null when it comes before them all. */
        val reviewAfterKey: String?,
        val following: FollowingBlock?,
        override val exam: ExamSoon?,
        override val stage: PathStageView? = null,
        override val datedMock: PathStop? = null,
        override val mistakes: PathStop? = null,
    ) : GoalNextView {
        /**
         * A dated mock, the stage's mistakes, the block's stops with the day's Review in its place among them, then the
         * lesson that came back.
         */
        override val rows: List<PathStop> =
            buildList {
                datedMock?.let(::add)
                mistakes?.let(::add)
                addAll(blockRows)
                returning?.let(::add)
            }

        /** The block's stops with the day's Review in its place among them. */
        val blockRows: List<PathStop>
            get() =
                buildList {
                    addAll(block.stops)
                    review?.let { add(block.stops.indexOfFirst { stop -> stop.key == reviewAfterKey } + 1, it) }
                }

        override val next: PathStop? = rows.firstOrNull { it.key == nextKey }
    }

    data class Preparing(
        val writing: Boolean,
        override val exam: ExamSoon? = null,
        override val stage: PathStageView? = null,
        override val datedMock: PathStop? = null,
        override val mistakes: PathStop? = null,
    ) : GoalNextView

    /** [left] holds a lesson the learner asked to go over again, then the Trickster's fights still to win. */
    data class Finished(
        val offer: NextLevel?,
        val left: List<PathStop> = emptyList(),
        override val exam: ExamSoon? = null,
        override val datedMock: PathStop? = null,
    ) : GoalNextView {
        override val rows: List<PathStop> = listOfNotNull(datedMock) + left
    }
}

/** Null for a status this app doesn't know. */
fun GoalNext.toView(): GoalNextView? =
    when (this) {
        is GoalNext.GoalNextStudyValue -> {
            value.toView()
        }

        is GoalNext.GoalNextPreparingValue -> {
            GoalNextView.Preparing(
                value.writing,
                value.exam?.let { ExamSoon(it.name, it.daysLeft.toInt(), it.estimated) },
                value.stage?.toView(),
                value.datedMock?.toPathStop(),
                value.mistakes?.toPathStop(),
            )
        }

        is GoalNext.GoalNextFinishedValue -> {
            GoalNextView.Finished(
                offer = value.offer?.toNextLevel(),
                left = (listOfNotNull(value.returning) + value.fights).mapNotNull { it.toPathStop() },
                exam = value.exam?.let { ExamSoon(it.name, it.daysLeft.toInt(), it.estimated) },
                datedMock = value.datedMock?.toPathStop(),
            )
        }

        is GoalNext.GoalNextUnknownValue -> {
            null
        }
    }

private fun GoalNextStudy.toView(): GoalNextView.Study =
    GoalNextView.Study(
        block =
            StudyBlock(
                block.title,
                block.stops.mapNotNull { it.toPathStop() },
                block.subject,
                longTask = block.kind == GoalBlock.Kind.LONG_TASK,
            ),
        nextKey = nextKey,
        returning = returning?.toPathStop(),
        review = review?.toPathStop(),
        reviewAfterKey = review?.afterKey,
        following = following?.let { FollowingBlock(it.title, it.lessons.toInt()) },
        exam = exam?.let { ExamSoon(it.name, it.daysLeft.toInt(), it.estimated) },
        stage = stage?.toView(),
        datedMock = datedMock?.toPathStop(),
        mistakes = mistakes?.toPathStop(),
    )

fun GoalStopKind.toStopKind(): StopKind? =
    when (this) {
        GoalStopKind.LESSON -> StopKind.Lesson
        GoalStopKind.PRACTICE -> StopKind.Practice
        GoalStopKind.TRICKSTER -> StopKind.Trickster
        GoalStopKind.CALL -> StopKind.Call
        GoalStopKind.MOCK -> StopKind.Mock
        GoalStopKind.ESSAY -> StopKind.Essay
        GoalStopKind.TEST -> StopKind.Test
        GoalStopKind.REVIEW -> StopKind.Review
        GoalStopKind.MISTAKES -> StopKind.Mistakes
        GoalStopKind.UNKNOWN_DEFAULT_OPEN_API -> null
    }

fun stopStatus(value: String): StopStatus? = StopStatus.entries.firstOrNull { it.name.equals(value, ignoreCase = true) }

fun GoalStop.toPathStop(): PathStop? {
    return PathStop(
        key = key,
        kind = kind.toStopKind() ?: return null,
        status = stopStatus(status.value) ?: return null,
        title = title,
        summary = summary,
        minutes = minutes?.toInt(),
        questions = questions?.toInt(),
        number = number?.toInt(),
        answeredShare = answeredShare.toFloat(),
        fullPaper = fullPaper,
        paper = paper,
        canSkip = canSkip,
        hold = hold?.reached(),
        writing = wait == GoalStop.Wait.WRITING,
        blockId = blockId,
        sessionId = sessionId,
        lessonId = lessonId,
        planItemId = planItemId,
        practiceKey = practiceKey.takeIf { kind == GoalStopKind.CALL },
        characterName = characterName.takeIf { kind == GoalStopKind.CALL },
        stage = stage?.toInt(),
    )
}

private fun GoalReviewStop.toPathStop(): PathStop? {
    return PathStop(
        key = key,
        kind = kind.toStopKind() ?: return null,
        status = stopStatus(status.value) ?: return null,
        title = title,
        summary = summary,
        minutes = minutes?.toInt(),
        questions = questions?.toInt(),
        answeredShare = answeredShare.toFloat(),
        canSkip = canSkip,
        writing = wait == GoalReviewStop.Wait.WRITING,
        blockId = blockId,
        sessionId = sessionId,
    )
}

/** Null for an offer this app can't show: one it doesn't know, or related courses with none to list. */
fun NextLevelOffer.toNextLevel(): NextLevel? =
    when (this) {
        is NextLevelOffer.NextLevelOfferLevelValue -> {
            NextLevel.Level(value.goalId, value.title, value.startedGoalId, value.field)
        }

        is NextLevelOffer.NextLevelOfferAimValue -> {
            NextLevel.Aim(value.goalId, value.from.value, value.to.value)
        }

        is NextLevelOffer.NextLevelOfferRelatedValue -> {
            NextLevel.Related(value.goalId, value.courses).takeIf { it.courses.isNotEmpty() }
        }

        is NextLevelOffer.NextLevelOfferUnknownValue -> {
            null
        }
    }

/** The Plan's own copy of a finished goal's offer, read the same way. */
fun PathNextLevelOffer.toNextLevel(): NextLevel? =
    when (this) {
        is PathNextLevelOffer.NextLevelOfferLevelValue -> {
            NextLevel.Level(value.goalId, value.title, value.startedGoalId, value.field)
        }

        is PathNextLevelOffer.PathNextLevelAimValue -> {
            NextLevel.Aim(value.goalId, value.from.value, value.to.value)
        }

        is PathNextLevelOffer.NextLevelOfferRelatedValue -> {
            NextLevel.Related(value.goalId, value.courses).takeIf { it.courses.isNotEmpty() }
        }

        is PathNextLevelOffer.PathNextLevelOfferUnknownValue -> {
            null
        }
    }
