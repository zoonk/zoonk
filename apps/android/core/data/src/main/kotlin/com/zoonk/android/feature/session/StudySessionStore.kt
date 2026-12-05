package com.zoonk.android.feature.session

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.recode
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockSkipInput
import com.zoonk.api.models.StudyBlockSkipInputTarget
import com.zoonk.api.models.StudyBlockSkipTargetBlock
import com.zoonk.api.models.StudyBlockSkipTargetRef
import com.zoonk.api.models.StudyCompletionStory
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.StudySessionSummary
import com.zoonk.api.models.StudySessionSummaryVisitInput
import java.util.UUID

data class CompletedStudyBlock(
    val sessionId: UUID,
    val blockId: UUID,
)

class StudySessionStore(
    private val api: StudyApi,
    private val cache: AppCache,
    private val timeZone: () -> String,
) {
    val day: KeyedResources<UUID, StudySession> =
        cache.keyed(Audience.SignedIn, DOMAINS) { session, sessionId -> session?.let { api.session(it, sessionId, timeZone()) } }

    val summary: KeyedResources<UUID, StudySessionSummary> =
        cache.keyed(Audience.SignedIn, DOMAINS) { session, sessionId -> session?.let { api.summary(it, sessionId, timeZone()) } }

    val blockStories: KeyedResources<CompletedStudyBlock, StudyCompletionStory> =
        cache.keyed(Audience.SignedIn, DOMAINS) { session, block ->
            session?.let { api.blockStory(it, block.sessionId, block.blockId) }
        }

    suspend fun recordSummaryVisit(
        sessionId: UUID,
        visitId: UUID,
        kind: StudySessionSummaryVisitInput.Kind,
    ) = cache.mutate { api.recordSummaryVisit(it, sessionId, visitId, kind) }

    suspend fun setBlockSkipped(
        goalId: UUID,
        day: DayView,
        step: DayStep,
    ) = cache.mutate(invalidating = DOMAINS + DataDomain.LearnerModel) {
        api.setBlockSkipped(
            it,
            goalId,
            StudyBlockSkipInput(
                shownDate = day.localDate,
                skipped = step.skip == StudyBlock.Skip.OFFER,
                target =
                    step.id?.let { id ->
                        StudyBlockSkipInputTarget.BlockWrapper(StudyBlockSkipTargetBlock(id, StudyBlockSkipTargetBlock.Kind.BLOCK))
                    } ?: StudyBlockSkipInputTarget.RefWrapper(
                        StudyBlockSkipTargetRef(StudyBlockSkipTargetRef.Kind.REF, step.shown().recode()),
                    ),
                skipRevision = step.skipRevision,
                timeZone = timeZone(),
            ),
        )
    }

    private companion object {
        val DOMAINS = setOf(DataDomain.Goals, DataDomain.UserProgress, DataDomain.UserSession)
    }
}
