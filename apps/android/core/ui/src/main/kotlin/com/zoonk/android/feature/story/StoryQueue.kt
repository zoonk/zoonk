package com.zoonk.android.feature.story

import androidx.compose.runtime.Immutable
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockCompletionNext
import com.zoonk.api.models.StudyCompletionQueue
import com.zoonk.api.models.StudyDayProgress
import com.zoonk.api.models.StudyNextHold
import kotlinx.datetime.LocalDate
import java.util.UUID

@Immutable
data class StoryQueue(
    val sessionId: UUID,
    val goalId: UUID?,
    val localDate: LocalDate,
    val blocks: List<StudyBlock>,
    val completedBlocks: Long,
    val next: StudyBlockCompletionNext?,
    val sessionCompleted: Boolean,
    val dayProgress: StudyDayProgress,
    val finishedChapterId: UUID?,
    val testOutChapterId: UUID? = null,
    /** The `blocks[].position` of the step that's free to start while the next one is held, as the contract names it. */
    val alternativePosition: Long? = null,
    /** The cap holding [next], as the contract says it. */
    val held: StudyNextHold? = null,
) {
    val alternative: StudyBlock? get() = alternativePosition?.let { position -> blocks.firstOrNull { it.position == position } }

    val shownNext: StudyBlockCompletionNext? get() = next.takeUnless { sessionCompleted }

    val upNextInPlace: Boolean
        get() {
            val next = shownNext ?: return false
            if (next.block.screen in OWN_START_SCREENS) return false
            return held != null || next.block.lessonReady()
        }
}

private val OWN_START_SCREENS = setOf(StudyBlock.Screen.CHALLENGE, StudyBlock.Screen.ESSAY, StudyBlock.Screen.PATTERN)

/** Main's `getQueuedLesson(block) === "ready"`: a lesson nobody asked for yet reads as ready, since its Start is what asks for it. */
private fun StudyBlock.lessonReady(): Boolean = kind != StudyBlock.Kind.LEARN || lesson?.status?.value !in setOf("generating", "failed")

val StudyBlockCompletion.queue: StoryQueue
    get() =
        StoryQueue(
            sessionId = sessionId,
            goalId = goalId ?: finishedChapter?.goalId,
            localDate = localDate,
            blocks = blocks,
            completedBlocks = sessionBar.completed,
            next = next,
            sessionCompleted = sessionCompleted,
            dayProgress = dayProgress,
            finishedChapterId = finishedChapterId,
            testOutChapterId = testOutOffer?.chapterId,
            alternativePosition = alternativePosition,
            held = held,
        )

val StudyCompletionQueue.queue: StoryQueue
    get() =
        StoryQueue(
            sessionId = sessionId,
            goalId = goalId,
            localDate = localDate,
            blocks = blocks,
            completedBlocks = sessionBar.completed,
            next = next,
            sessionCompleted = sessionCompleted,
            dayProgress = dayProgress,
            finishedChapterId = finishedChapterId,
            alternativePosition = alternativePosition,
            held = held,
        )
