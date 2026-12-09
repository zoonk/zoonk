package com.zoonk.android.feature.focustest

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.api.models.FocusTestControlsInput
import com.zoonk.api.models.FocusTestSummary
import java.util.UUID

fun interface FocusTestApi {
    suspend fun update(
        session: AuthenticatedSession,
        goalId: UUID,
        input: FocusTestControlsInput,
    ): FocusTestSummary
}

class LiveFocusTestApi(
    private val api: ApiClients,
) : FocusTestApi {
    override suspend fun update(
        session: AuthenticatedSession,
        goalId: UUID,
        input: FocusTestControlsInput,
    ) = perform { api.clients(session).learner.updateGoalFocusTest(goalId, input) }
}

/** Today's suggestion of an exam goal's Focus test, which the learner can dismiss. The test itself is the goal's placement. */
class FocusTestStore(
    private val api: FocusTestApi,
    private val cache: AppCache,
) {
    suspend fun dismissSuggestion(goalId: UUID): MutationResult<FocusTestSummary> =
        cache.mutate(setOf(DataDomain.Goals)) {
            api.update(it, goalId, FocusTestControlsInput(suggestion = FocusTestControlsInput.Suggestion.DISMISSED))
        }
}
