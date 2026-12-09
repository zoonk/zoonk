package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.android.feature.essay.LiveEssayApi
import com.zoonk.android.feature.essay.startRoute
import com.zoonk.api.models.OpenStudyDayRequest
import com.zoonk.api.models.OpenedStudyDay
import com.zoonk.api.models.StudyBlockOpening
import com.zoonk.api.models.StudyBlockOpeningInput
import com.zoonk.api.models.StudyBlockOpeningTarget
import java.util.UUID

class LiveStudyApi(
    private val api: ApiClients,
) : StudyApi {
    private val essays = LiveEssayApi(api)

    override suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ) = essays.startRoute(session, blockId)

    override suspend fun openDay(
        session: AuthenticatedSession,
        goalId: UUID,
        body: OpenStudyDayRequest,
    ): OpenedStudyDay = perform { api.clients(session).studySessions.openStudyDay(goalId, body) }

    override suspend fun openBlock(
        session: AuthenticatedSession,
        target: StudyBlockOpeningTarget,
        timeZone: String,
    ): StudyBlockOpening = perform { api.clients(session).studySessions.openStudyBlock(StudyBlockOpeningInput(target, timeZone)) }
}
