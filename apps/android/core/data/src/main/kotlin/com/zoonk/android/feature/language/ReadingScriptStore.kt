package com.zoonk.android.feature.language

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.perform
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.ReadingScriptInput

fun interface ReadingScriptApi {
    suspend fun set(
        session: AuthenticatedSession,
        language: String,
        script: ReadingScript,
    )
}

class LiveReadingScriptApi(
    private val api: ApiClients,
) : ReadingScriptApi {
    override suspend fun set(
        session: AuthenticatedSession,
        language: String,
        script: ReadingScript,
    ) {
        perform { api.clients(session).account.setCurrentUserReadingScript(language, ReadingScriptInput(script)) }
    }
}

/**
 * The script a learner reads a language in, which every text of that language they receive is written in, as core's
 * write revalidates goals and the profile. The summary shows the pick even when reading it again fails.
 */
class ReadingScriptStore(
    private val api: ReadingScriptApi,
    private val cache: AppCache,
    private val summary: Resource<LearnerSummary>,
) {
    suspend fun set(
        language: String,
        script: ReadingScript,
    ): MutationResult<Unit> =
        cache.save {
            when (val result = cache.request(setOf(DataDomain.Goals, DataDomain.LearningProfile)) { api.set(it, language, script) }) {
                is MutationResult.Done -> {
                    summary.update { shown ->
                        shown.copy(goals = shown.goals.map { if (it.targetLanguage == language) it.copy(readingScript = script) else it })
                    }
                    result
                }

                is MutationResult.Failed, MutationResult.Obsolete -> {
                    result
                }
            }
        }
}
