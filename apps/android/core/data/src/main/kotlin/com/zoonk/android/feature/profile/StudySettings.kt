package com.zoonk.android.feature.profile

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.perform
import com.zoonk.api.models.LearnerSayingEdit
import com.zoonk.api.models.LearnerSayingInput
import com.zoonk.api.models.LessonOrder
import com.zoonk.api.models.LessonOrderInput
import com.zoonk.api.models.SituationWorldList
import java.util.UUID

class StudySettings(
    private val api: ApiClients,
    private val cache: AppCache,
) {
    private val domains = setOf(DataDomain.Memory, DataDomain.LearningProfile, DataDomain.Goals, DataDomain.LearnerModel)
    val preferences =
        cache.resource(Audience.SignedIn, domains) { session ->
            session?.let { perform { api.clients(it).profile.getHowYouLearn() } }
        }
    val worlds =
        cache.keyed<UUID, SituationWorldList>(Audience.SignedIn, setOf(DataDomain.Goals)) { session, goal ->
            session?.let { perform { api.clients(it).learner.listSituationWorlds(goal) } }
        }

    suspend fun save(
        id: UUID?,
        text: String,
    ) = cache.mutate(domains) { session ->
        val profile = api.clients(session).profile
        if (id == null) {
            perform { profile.createSaying(LearnerSayingInput(text)) }
        } else {
            perform { profile.updateSaying(id, LearnerSayingEdit(text)) }
        }
    }

    suspend fun remove(id: UUID) = cache.mutate(domains) { session -> perform { api.clients(session).profile.deleteSaying(id) } }

    suspend fun order(
        goal: UUID,
        order: LessonOrder,
    ) = cache.mutate(domains) { session ->
        perform { api.clients(session).profile.setGoalLessonOrder(goal, LessonOrderInput(order)) }
    }

    suspend fun restart(
        goal: UUID,
        id: String,
    ) = cache.mutate(setOf(DataDomain.Goals)) { session ->
        perform { api.clients(session).learner.restartSituationWorld(goal, id) }
    }
}
