package com.zoonk.android.feature.feedback

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.BuildConfig
import com.zoonk.android.data.perform
import com.zoonk.api.models.FeedbackSubmission

class LiveFeedbackApi(
    private val api: ApiClients,
) : FeedbackApi {
    override suspend fun send(
        session: AuthenticatedSession?,
        submission: FeedbackSubmission,
    ) {
        val context = submission.context?.copy(appVersion = BuildConfig.VERSION_NAME)
        perform { api.clients(session).feedback.createFeedback(submission.copy(context = context)) }
    }
}
