package com.zoonk.android.feature.profile

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.api.models.LearnerSayingEdit
import com.zoonk.api.models.LearnerSayingInput
import java.util.UUID

class SayingsStore(
    private val api: ApiClients,
    private val cache: AppCache,
) {
    private val domains = setOf(DataDomain.LearningProfile, DataDomain.LearnerModel)
    val sayings =
        cache.resource(Audience.SignedIn, domains) { session ->
            session?.let { perform { api.clients(it).profile.getHowYouLearn() } }
        }

    suspend fun save(
        id: UUID?,
        text: String,
    ) = cache.save {
        val result =
            cache.mutate(domains) { session ->
                val profile = api.clients(session).profile
                if (id == null) {
                    perform { profile.createSaying(LearnerSayingInput(text)) }
                } else {
                    perform { profile.updateSaying(id, LearnerSayingEdit(text)) }
                }.saying
            }
        if (result is MutationResult.Done) {
            val saved = result.value
            sayings.update { view ->
                val rows = view.sayings
                view.copy(
                    sayings =
                        if (rows.none { it.id == saved.id }) {
                            rows + saved
                        } else {
                            rows.map {
                                if (it.id ==
                                    saved.id
                                ) {
                                    saved
                                } else {
                                    it
                                }
                            }
                        },
                )
            }
        }
        result
    }

    suspend fun remove(id: UUID) =
        cache.save {
            val result = cache.mutate(domains) { session -> perform { api.clients(session).profile.deleteSaying(id) } }
            if (result is MutationResult.Done) sayings.update { view -> view.copy(sayings = view.sayings.filterNot { it.id == id }) }
            result
        }
}
