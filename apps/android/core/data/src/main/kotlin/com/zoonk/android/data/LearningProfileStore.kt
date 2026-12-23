package com.zoonk.android.data

import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.shownLanguage
import com.zoonk.api.apis.AccountApi.LanguageGetCurrentUserLearningProfile
import com.zoonk.api.apis.AccountApi.LanguageUpdateCurrentUserLearningProfile
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.LearningProfile
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.util.UUID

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
    cache: AppCache,
) {
    private val saves = QueuedSaves(cache, DataDomain.LearningProfile, fetch = api::profile)
    val profile: Resource<LearningProfile> = saves.resource

    suspend fun setSoundsEnabled(enabled: Boolean): Boolean =
        update({ it.copy(soundsEnabled = enabled) }, buildJsonObject { put("soundsEnabled", enabled) })

    suspend fun setShareUsageData(share: Boolean): Boolean =
        update({ it.copy(shareUsageData = share) }, buildJsonObject { put("shareUsageData", share) })

    suspend fun setLeftHanded(isLeftHanded: Boolean): Boolean =
        update({ it.copy(leftHanded = isLeftHanded) }, buildJsonObject { put("leftHanded", isLeftHanded) })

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

    private suspend fun update(
        optimistic: (LearningProfile) -> LearningProfile,
        change: JsonObject,
    ): Boolean = saves.save(optimistic, confirmed = { _, saved -> saved }) { session -> api.update(session, change) } is MutationResult.Done
}
