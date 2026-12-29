package com.zoonk.android.feature.missions

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.feature.home.LearnStore
import com.zoonk.api.models.OnboardingMissionSkipsInput
import com.zoonk.api.models.OnboardingMissions

interface OnboardingMissionApi {
    /** Mission or step [keys] to skip; every mission key ends them all. */
    suspend fun skip(
        session: AuthenticatedSession,
        keys: List<String>,
    ): OnboardingMissions?

    suspend fun restore(
        session: AuthenticatedSession,
        key: String,
    ): OnboardingMissions?
}

class LiveOnboardingMissionApi(
    private val api: ApiClients,
) : OnboardingMissionApi {
    override suspend fun skip(
        session: AuthenticatedSession,
        keys: List<String>,
    ) = perform {
        api.clients(session).learner.skipOnboardingMissions(
            OnboardingMissionSkipsInput(
                keys.mapNotNull { key ->
                    OnboardingMissionSkipsInput.PropertyKeys.entries.find { it.value == key }
                },
            ),
        )
    }.onboardingMissions

    override suspend fun restore(
        session: AuthenticatedSession,
        key: String,
    ) = perform { api.clients(session).learner.restoreOnboardingMissionSkip(key) }.onboardingMissions
}

/**
 * The onboarding missions' skips: a mission, a step or all of them, and bringing one back. Learn's read carries the
 * missions, so each answer replaces them there at once.
 */
class OnboardingMissionStore(
    private val api: OnboardingMissionApi,
    private val cache: AppCache,
    private val home: LearnStore,
) {
    suspend fun skip(keys: List<String>): MutationResult<OnboardingMissions?> = change { api.skip(it, keys) }

    suspend fun restore(key: String): MutationResult<OnboardingMissions?> = change { api.restore(it, key) }

    private suspend fun change(write: suspend (AuthenticatedSession) -> OnboardingMissions?): MutationResult<OnboardingMissions?> =
        cache.mutate(
            invalidating = setOf(DataDomain.UserProgress),
            replacing = { missions ->
                listOfNotNull(
                    (home.learn.state.value.value as? LearnRead.Day)?.let { day ->
                        home.learn.replacing(day.copy(learn = day.learn.copy(onboardingMissions = missions)))
                    },
                )
            },
            write = write,
        )
}
