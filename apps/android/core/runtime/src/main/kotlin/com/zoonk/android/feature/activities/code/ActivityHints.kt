package com.zoonk.android.feature.activities.code

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.api.models.ActivityHint
import com.zoonk.api.models.ActivityHintRequest
import java.util.UUID

/**
 * Main's `hint` adapter: `POST /v1/steps/{stepId}/hints`, a hint about the learner's own work on a code runner or SQL playground
 * screen, metered as small AI help. Each tap sends a new [ActivityHintRequest.requestId]; a repeated one is refused with 409.
 */
fun interface ActivityHints {
    suspend fun hint(
        stepId: String,
        request: ActivityHintRequest,
    ): MutationResult<ActivityHint>
}

/** Refreshes the learner's allowance once it answered; its failures show on the screen that asked, never as a snackbar. */
class LiveActivityHints(
    private val api: ApiClients,
    private val cache: AppCache,
) : ActivityHints {
    override suspend fun hint(
        stepId: String,
        request: ActivityHintRequest,
    ) = cache.request(invalidating = setOf(DataDomain.Allowance), shows = null) { session ->
        perform { api.clients(session).libraryLessons.createStepHint(UUID.fromString(stepId), request) }
    }
}

/**
 * The lesson a code exercise is drawn in, for main's exercise events, what writes its hints (none in a quick check), and what
 * the lesson does once a hint showed on a step ([onHinted]): its check then says the learner had help.
 */
class ExerciseHelp(
    val lessonId: String,
    val hints: ActivityHints?,
    val onHinted: (stepId: String) -> Unit = {},
)
