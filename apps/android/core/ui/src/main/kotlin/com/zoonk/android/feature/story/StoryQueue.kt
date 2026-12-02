package com.zoonk.android.feature.story

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockCompletionNext
import com.zoonk.api.models.StudyCompletionQueue
import com.zoonk.api.models.StudyDayProgress
import com.zoonk.api.models.StudyNextStartAvailability
import kotlinx.datetime.LocalDate
import java.util.UUID

@Immutable
data class StoryQueue(
    val sessionId: UUID,
    val goalId: UUID?,
    val localDate: LocalDate,
    val blocks: List<StudyBlock>,
    val next: StudyBlockCompletionNext?,
    val sessionCompleted: Boolean,
    val dayProgress: StudyDayProgress,
    val finishedChapterId: UUID?,
    val testOutChapterId: UUID? = null,
) {
    val shownNext: StudyBlockCompletionNext? get() = next.takeUnless { sessionCompleted }

    /**
     * Up next is drawn in place unless the next stop has a screen of its own to open on: a challenge, a mock, a writing task
     * and a mistakes practice start on theirs, and a lesson still being written, or whose writing failed, waits on the
     * session's. A cap holds the stop whatever its lesson's state, so that one is drawn in place too.
     */
    val upNextInPlace: Boolean
        get() {
            val next = shownNext ?: return false
            if (next.block.screen in OWN_START_SCREENS) return false
            return next.availability is StudyNextStartAvailability.StudyNextStartAvailabilityLimitReachedValue || next.block.lessonReady()
        }
}

private val OWN_START_SCREENS =
    setOf(StudyBlock.Screen.CHALLENGE, StudyBlock.Screen.ESSAY, StudyBlock.Screen.MISTAKES_PRACTICE, StudyBlock.Screen.PATTERN)

/** Main's `getQueuedLesson(block) === "ready"`: a lesson nobody asked for yet reads as ready, since its Start is what asks for it. */
private fun StudyBlock.lessonReady(): Boolean = kind != StudyBlock.Kind.LEARN || lesson?.status?.value !in setOf("generating", "failed")

val StudyBlockCompletion.queue: StoryQueue
    get() =
        StoryQueue(
            sessionId = sessionId,
            goalId = goalId ?: finishedChapter?.goalId,
            localDate = localDate,
            blocks = blocks,
            next = next,
            sessionCompleted = sessionCompleted,
            dayProgress = dayProgress,
            finishedChapterId = finishedChapterId,
            testOutChapterId = testOutOffer?.chapterId,
        )

val StudyCompletionQueue.queue: StoryQueue
    get() =
        StoryQueue(
            sessionId = sessionId,
            goalId = goalId,
            localDate = localDate,
            blocks = blocks,
            next = next,
            sessionCompleted = sessionCompleted,
            dayProgress = dayProgress,
            finishedChapterId = finishedChapterId,
        )
