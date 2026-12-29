package com.zoonk.android.feature.home

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.Learn
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.MistakeListAvailability
import com.zoonk.api.models.Practice
import kotlinx.coroutines.CompletableDeferred
import java.util.UUID
import kotlin.time.Instant

class FakeLearnApi(
    var answers: List<Learn>,
) : LearnApi {
    var reads = 0
    var changed = false
    var offline = false
    val asked = mutableListOf<Instant>()

    override suspend fun practice(
        session: AuthenticatedSession,
        goalId: UUID?,
    ): Practice = error("Not used")

    override suspend fun stage(
        session: AuthenticatedSession,
        goalId: UUID,
        stageId: Long,
        timeZone: String,
    ): com.zoonk.api.models.PickedStage = error("Not used")

    override suspend fun stages(
        session: AuthenticatedSession,
        goalId: UUID,
    ): com.zoonk.api.models.GoalStages = error("Not used")

    override suspend fun learn(
        session: AuthenticatedSession,
        timeZone: String,
    ): Learn {
        if (offline) throw ApiException(ApiError.Network)
        return answers[minOf(reads++, answers.lastIndex)]
    }

    override suspend fun learnChanged(
        session: AuthenticatedSession,
        goalId: UUID,
        since: Instant,
    ): Boolean {
        asked += since
        return changed
    }

    /** Answered in order, then the last one again; a lesson without any can't be read. */
    val readiness = mutableMapOf<UUID, MutableList<() -> LessonReadiness>>()
    val readinessAsked = mutableListOf<UUID>()

    override suspend fun lessonReadiness(
        session: AuthenticatedSession,
        lessonId: UUID,
    ): LessonReadiness {
        readinessAsked += lessonId
        val answers = readiness[lessonId] ?: throw ApiException(ApiError.Unavailable, "SERVICE_UNAVAILABLE", 503)
        return (if (answers.size > 1) answers.removeAt(0) else answers.single())()
    }

    override suspend fun mistakes(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = GoalMistakes(MistakeListAvailability(resume = false, ready = 0), total = 0)

    override suspend fun language(
        session: AuthenticatedSession,
        goalId: UUID,
    ): LanguageToday = error("Not used")

    /** What a resume throws once [resumeGate] opens. */
    var resumeFailure: ApiException? = null
    var resumeGate: CompletableDeferred<Unit>? = null

    override suspend fun resume(
        session: AuthenticatedSession,
        goalId: UUID,
    ) {
        resumeGate?.await()
        resumeFailure?.let { throw it }
    }
}
