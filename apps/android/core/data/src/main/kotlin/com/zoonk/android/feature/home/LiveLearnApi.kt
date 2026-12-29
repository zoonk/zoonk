package com.zoonk.android.feature.home

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.api.apis.MistakesApi
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.Learn
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.PlanWatch
import com.zoonk.api.models.Practice
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID
import kotlin.time.Instant

class LiveLearnApi(
    private val api: ApiClients,
) : LearnApi {
    override suspend fun practice(
        session: AuthenticatedSession,
        goalId: UUID?,
    ): Practice = perform { api.clients(session).goalPath.getPractice(goalId) }

    override suspend fun stage(
        session: AuthenticatedSession,
        goalId: UUID,
        stageId: Long,
        timeZone: String,
    ): com.zoonk.api.models.PickedStage = perform { api.clients(session).goalPath.getGoalStage(goalId, stageId, timeZone) }

    override suspend fun stages(
        session: AuthenticatedSession,
        goalId: UUID,
    ): com.zoonk.api.models.GoalStages =
        perform {
            api.clients(session).goalPath.getGoalStages(goalId)
        }

    override suspend fun learn(
        session: AuthenticatedSession,
        timeZone: String,
    ): Learn = perform { api.clients(session).goalPath.getLearn(timeZone = timeZone) }

    override suspend fun lessonReadiness(
        session: AuthenticatedSession,
        lessonId: UUID,
    ): LessonReadiness = perform { api.clients(session).contentGeneration.getLibraryLessonReadiness(lessonId) }

    override suspend fun mistakes(
        session: AuthenticatedSession,
        goalId: UUID,
    ): GoalMistakes =
        perform {
            api
                .clients(
                    session,
                ).mistakes
                .listCurrentUserMistakes(goalId = goalId, limit = 1, status = MistakesApi.StatusListCurrentUserMistakes.OPEN)
        }.let { GoalMistakes(it.availability, total = it.counts.open + it.counts.fixed + it.counts.unavailable) }

    override suspend fun language(
        session: AuthenticatedSession,
        goalId: UUID,
    ): LanguageToday = perform { api.clients(session).language.getLanguageToday(goalId) }

    override suspend fun resume(
        session: AuthenticatedSession,
        goalId: UUID,
    ) {
        perform { api.clients(session).goals.updateGoal(goalId, buildJsonObject { put("status", LearnerSummaryGoal.Status.ACTIVE.value) }) }
    }

    override suspend fun learnChanged(
        session: AuthenticatedSession,
        goalId: UUID,
        since: Instant,
    ) = perform { api.clients(session).plans.getPlanChangedSince(goalId, since, PlanWatch.TODAY) }.changed
}
