package com.zoonk.android.data

import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.shownLanguage
import com.zoonk.api.apis.AccountApi.LanguageGetCurrentUserLearningProfile
import com.zoonk.api.apis.AccountApi.LanguageUpdateCurrentUserLearningProfile
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.LearningProfile
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException

interface LearningProfileApi {
    suspend fun profile(session: AuthenticatedSession): LearningProfile

    /** [change] sends only the fields it sets; an explicit null clears one. */
    suspend fun update(
        session: AuthenticatedSession,
        change: JsonObject,
    ): LearningProfile
}

/** Countries come named in the app's language, which Settings shows them in. */
class LiveLearningProfileApi(
    private val api: ApiClients,
) : LearningProfileApi {
    override suspend fun profile(session: AuthenticatedSession): LearningProfile =
        perform {
            api.clients(session).account.getCurrentUserLearningProfile(
                LanguageGetCurrentUserLearningProfile.entries.firstOrNull { it.value == shownLanguage() }
                    ?: LanguageGetCurrentUserLearningProfile.EN,
            )
        }.profile

    override suspend fun update(
        session: AuthenticatedSession,
        change: JsonObject,
    ): LearningProfile =
        perform {
            api.clients(session).account.updateCurrentUserLearningProfile(
                change,
                LanguageUpdateCurrentUserLearningProfile.entries.firstOrNull { it.value == shownLanguage() }
                    ?: LanguageUpdateCurrentUserLearningProfile.EN,
            )
        }.profile
}

/** The learner's preferences (sounds, usage data, buddy, daily limit, active goal, where they live): one read every screen shares. */
class LearningProfileStore(
    private val api: LearningProfileApi,
    private val cache: AppCache,
) {
    val profile: Resource<LearningProfile> =
        cache.resource(Audience.SignedIn, setOf(DataDomain.LearningProfile)) { session ->
            session?.let { api.profile(it) }
        }

    suspend fun setSoundsEnabled(enabled: Boolean): Boolean =
        update({ it.copy(soundsEnabled = enabled) }, buildJsonObject { put("soundsEnabled", enabled) })

    suspend fun setShareUsageData(share: Boolean): Boolean =
        update({ it.copy(shareUsageData = share) }, buildJsonObject { put("shareUsageData", share) })

    suspend fun setActiveGoal(goalId: UUID): Boolean =
        update({ it.copy(activeGoalId = goalId) }, buildJsonObject { put("activeGoalId", goalId.toString()) })

    /** Null clears it. New goals and examples follow it; no plan the learner has changes. */
    suspend fun setHomeCountry(country: CountryChoice?): Boolean =
        update(
            { it.copy(homeCountry = country?.code, homeCountryName = country?.name) },
            buildJsonObject { put("homeCountry", country?.code) },
        )

    /** [name] null keeps the buddy's own name. */
    suspend fun setBuddy(
        kind: Buddy.Kind,
        glasses: Buddy.Glasses,
        name: String?,
    ): Boolean {
        if (kind == Buddy.Kind.UNKNOWN_DEFAULT_OPEN_API || glasses == Buddy.Glasses.UNKNOWN_DEFAULT_OPEN_API) return false
        return update(
            { it.copy(buddy = it.buddy.copy(kind = kind, glasses = glasses, name = name, picked = true)) },
            buildJsonObject {
                putJsonObject("buddy") {
                    put("kind", kind.value)
                    put("glasses", glasses.value)
                    put("name", name)
                }
            },
        )
    }

    suspend fun setBuddyGlasses(glasses: Buddy.Glasses): Boolean {
        if (glasses == Buddy.Glasses.UNKNOWN_DEFAULT_OPEN_API) return false
        return update(
            { it.copy(buddy = it.buddy.copy(glasses = glasses)) },
            buildJsonObject { put("buddyGlasses", glasses.value) },
        )
    }

    private val writing = Mutex()
    private var pending = 0

    /**
     * Shows [optimistic] at once, and no read can bring back what it replaced while writes are on their
     * way. Writes go out one at a time, in the order they were made. The last one's answer has every
     * earlier change, so it's shown as saved, and an earlier one's answer leaves the profile as shown; a
     * refused or abandoned last write reads the profile again rather than restoring an older copy over
     * later changes.
     */
    private suspend fun update(
        optimistic: (LearningProfile) -> LearningProfile,
        change: JsonObject,
    ): Boolean {
        profile.state.value.value
            ?.let { profile.replace(optimistic(it)) }
        pending++
        val result =
            try {
                writing.withLock {
                    cache.mutate(
                        invalidating = setOf(DataDomain.LearningProfile),
                        replacing = { saved: LearningProfile ->
                            listOf(if (pending == 1) profile.replacing(saved) else Replacement(profile) {})
                        },
                    ) { session -> api.update(session, change) }
                }
            } catch (e: CancellationException) {
                settle(saved = false)
                throw e
            }
        settle(saved = result !is MutationResult.Failed)
        return result is MutationResult.Done
    }

    private fun settle(saved: Boolean) {
        pending--
        if (!saved && pending == 0) profile.invalidate()
    }
}
