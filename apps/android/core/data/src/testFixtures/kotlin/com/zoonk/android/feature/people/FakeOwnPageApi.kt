package com.zoonk.android.feature.people

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.knownValue
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.api.models.InterestSuggestion
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnPageChange
import com.zoonk.api.models.OwnShare
import com.zoonk.api.models.PageMission
import kotlinx.coroutines.CompletableDeferred
import java.util.UUID

/** A server that holds each change until [answer] or [refuse], and keeps what it took. */
class FakeOwnPageApi(
    var page: OwnPage = knownValue<OwnPage>("OwnPage.state").copy(line = "Before"),
) : OwnPageApi {
    private var gate = CompletableDeferred<Unit>()

    /** What reached the server, in order. */
    val changes = mutableListOf<PageChange>()

    var share: () -> OwnShare = { error("Not read here") }

    fun answer() = gate.complete(Unit)

    fun refuse(error: ApiException) = gate.completeExceptionally(error)

    override suspend fun page(session: AuthenticatedSession) = page

    override suspend fun change(
        session: AuthenticatedSession,
        change: PageChange,
    ): OwnPageChange {
        changes += change
        try {
            gate.await()
        } finally {
            gate = CompletableDeferred()
        }
        page = page.with(change)
        return OwnPageChange(changed = true, id = null, page = page)
    }

    private fun OwnPage.with(change: PageChange) =
        when (change) {
            is PageChange.Details -> copy(line = change.input.line ?: line, isSearchable = change.input.isSearchable ?: isSearchable)
            is PageChange.Publish -> copy(state = OwnPage.State.PUBLIC)
            else -> this
        }

    override suspend fun share(session: AuthenticatedSession): OwnShare = share()

    override suspend fun interestSuggestions(session: AuthenticatedSession): List<InterestSuggestion> = emptyList()

    override suspend fun mission(session: AuthenticatedSession): PageMission? = null

    override suspend fun skipMission(session: AuthenticatedSession) = Unit

    override suspend fun importCv(
        session: AuthenticatedSession,
        file: PickedFile,
    ) = error("Not sent here")

    override suspend fun askWorkCode(
        session: AuthenticatedSession,
        roleId: UUID,
        email: String,
    ) = error("Not sent here")

    override suspend fun askForReview(session: AuthenticatedSession) = Unit
}
