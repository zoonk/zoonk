package com.zoonk.android.feature.session

import androidx.compose.runtime.Immutable
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.reached
import com.zoonk.api.models.GoalDatedMockStop
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.GoalNextSet
import com.zoonk.api.models.GoalReviewStop
import com.zoonk.api.models.GoalSet
import com.zoonk.api.models.GoalStop
import com.zoonk.api.models.GoalStopKind
import com.zoonk.api.models.GoalStopPaper
import com.zoonk.api.models.NextLevelCourse
import com.zoonk.api.models.NextLevelOffer
import com.zoonk.api.models.PathNextLevelOffer
import java.util.UUID

enum class StopKind { Lesson, Practice, Trickster, Call, Mock, Essay, Test, Review }

enum class StopStatus { Later, Todo, Active, Done, Skipped, Known }

/** A set stop, the daily Review or a mock the learner dated. */
@Immutable
data class SetStop(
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
    /** The Trickster's fight that ends a phase. */
    val big: Boolean = false,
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
    val turnId: UUID? = null,
) {
    val needsIntro: Boolean get() = kind == StopKind.Mock && status == StopStatus.Todo

    val isOver: Boolean
        get() = status == StopStatus.Done || status == StopStatus.Skipped || status == StopStatus.Known
}

enum class SetKind { Lessons, Mock, Essay, Test }

@Immutable
data class GoalSetView(
    /** The same before and after starting or skipping one of its stops opens it. */
    val id: UUID,
    val kind: SetKind,
    val title: String?,
    val stops: List<SetStop>,
)

@Immutable
data class SetFollowing(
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
    val datedMock: SetStop?
    val rows: List<SetStop> get() = listOfNotNull(datedMock)
    val next: SetStop? get() = datedMock

    data class OnSet(
        val set: GoalSetView,
        val nextKey: String?,
        val review: SetStop?,
        /** The set's stop the Review comes after; null when it comes before them all. */
        val reviewAfterKey: String?,
        val following: SetFollowing?,
        override val exam: ExamSoon?,
        override val datedMock: SetStop? = null,
    ) : GoalNextView {
        /** The set's stops with the day's Review in its place among them. */
        val setRows: List<SetStop> =
            if (review == null) {
                set.stops
            } else {
                val at = set.stops.indexOfFirst { it.key == reviewAfterKey } + 1
                set.stops.take(at) + review + set.stops.drop(at)
            }

        override val rows = if (datedMock == null) setRows else listOf(datedMock) + setRows
        override val next: SetStop? = rows.firstOrNull { it.key == nextKey }
    }

    data class Preparing(
        val writing: Boolean,
        override val exam: ExamSoon? = null,
        override val datedMock: SetStop? = null,
    ) : GoalNextView

    data class Finished(
        val offer: NextLevel?,
        override val exam: ExamSoon? = null,
        override val datedMock: SetStop? = null,
    ) : GoalNextView
}

/** Null for a status this app doesn't know. */
fun GoalNext.toView(): GoalNextView? =
    when (this) {
        is GoalNext.GoalNextSetValue -> {
            value.toView()
        }

        is GoalNext.GoalNextPreparingValue -> {
            GoalNextView.Preparing(
                value.writing,
                value.exam?.let {
                    ExamSoon(it.name, it.daysLeft.toInt(), it.estimated)
                },
                value.datedMock?.toSetStop(),
            )
        }

        is GoalNext.GoalNextFinishedValue -> {
            GoalNextView.Finished(
                value.offer?.toNextLevel(),
                value.exam?.let {
                    ExamSoon(it.name, it.daysLeft.toInt(), it.estimated)
                },
                value.datedMock?.toSetStop(),
            )
        }

        is GoalNext.GoalNextUnknownValue -> {
            null
        }
    }

private fun GoalNextSet.toView(): GoalNextView.OnSet? {
    val kind = setKind(set.kind) ?: return null
    return GoalNextView.OnSet(
        set = GoalSetView(set.id, kind, set.title, set.stops.mapNotNull { it.toSetStop() }),
        nextKey = nextKey,
        datedMock = datedMock?.toSetStop(),
        review = review?.toSetStop(),
        reviewAfterKey = review?.afterKey,
        following = following?.let { SetFollowing(it.title, it.lessons.toInt()) },
        exam = exam?.let { ExamSoon(it.name, it.daysLeft.toInt(), it.estimated) },
    )
}

private fun setKind(kind: GoalSet.Kind): SetKind? =
    when (kind) {
        GoalSet.Kind.LESSONS -> SetKind.Lessons
        GoalSet.Kind.MOCK -> SetKind.Mock
        GoalSet.Kind.ESSAY -> SetKind.Essay
        GoalSet.Kind.TEST -> SetKind.Test
        GoalSet.Kind.UNKNOWN_DEFAULT_OPEN_API -> null
    }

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
        GoalStopKind.UNKNOWN_DEFAULT_OPEN_API -> null
    }

fun stopStatus(value: String): StopStatus? = StopStatus.entries.firstOrNull { it.name.equals(value, ignoreCase = true) }

fun GoalStop.toSetStop(): SetStop? {
    return SetStop(
        key = key,
        kind = kind.toStopKind() ?: return null,
        status = stopStatus(status.value) ?: return null,
        title = title,
        summary = summary,
        minutes = minutes?.toInt(),
        questions = questions?.toInt(),
        number = number?.toInt(),
        answeredShare = answeredShare.toFloat(),
        big = big,
        fullPaper = fullPaper,
        paper = paper,
        canSkip = canSkip,
        hold = hold?.reached(),
        writing = wait == GoalStop.Wait.WRITING,
        blockId = blockId,
        sessionId = sessionId,
        lessonId = lessonId,
        planItemId = planItemId,
    )
}

private fun GoalDatedMockStop.toSetStop(): SetStop? {
    return SetStop(
        key = key,
        turnId = turnId,
        kind = kind.toStopKind() ?: return null,
        status = stopStatus(status.value) ?: return null,
        title = title,
        summary = summary,
        minutes = minutes?.toInt(),
        questions = questions?.toInt(),
        number = number?.toInt(),
        answeredShare = answeredShare.toFloat(),
        big = big,
        fullPaper = fullPaper,
        paper = paper,
        canSkip = canSkip,
        hold = hold?.reached(),
        writing = wait == GoalDatedMockStop.Wait.WRITING,
        blockId = blockId,
        sessionId = sessionId,
        lessonId = lessonId,
        planItemId = planItemId,
    )
}

private fun GoalReviewStop.toSetStop(): SetStop? {
    return SetStop(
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
