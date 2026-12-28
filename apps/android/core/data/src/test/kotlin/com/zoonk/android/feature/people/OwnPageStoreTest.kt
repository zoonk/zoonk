package com.zoonk.android.feature.people

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.api.models.InterestSuggestion
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnPageChange
import com.zoonk.api.models.OwnShare
import com.zoonk.api.models.PageDetailsInput
import com.zoonk.api.models.PageMission
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class OwnPageStoreTest {
    private val dispatcher = StandardTestDispatcher()
    private val ana = AuthenticatedSession("ana", "token", "local")
    private val session = FakeSession(ana)
    private val cache = AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))
    private val api = FakeOwnPageApi()
    private val store = OwnPageStore(api, cache)

    private val shown get() = store.edits.value.fold(store.page.state.value.value!!) { page, pending -> pending.edit(page) }

    private fun line(words: String) = PageChange.Details(PageDetailsInput(line = words))

    private fun showing(words: String): PageEdit = { it.copy(line = words) }

    @Test
    fun changesMadeInARowAreSavedInOrderAndTheLastOneStaysShownMeanwhile() =
        runTest(dispatcher) {
            val reading = launch { store.page.shown.collect {} }
            advanceUntilIdle()

            val first = async { store.change(line("One"), showing("One")) }
            val second = async { store.change(line("Two"), showing("Two")) }
            advanceUntilIdle()
            assertEquals("Two", shown.line)
            assertEquals(listOf("One"), api.lines)

            api.answer()
            advanceUntilIdle()
            assertEquals(PageOutcome.Saved, first.await())
            assertEquals("Two", shown.line)

            api.answer()
            advanceUntilIdle()
            assertEquals(PageOutcome.Saved, second.await())
            assertEquals(listOf("One", "Two"), api.lines)
            assertEquals(
                "Two",
                store.page.state.value.value
                    ?.line,
            )
            assertEquals(emptyList<Any>(), store.edits.value)
            reading.cancel()
        }

    @Test
    fun refusedWordsComeBackWithWhatTheyWereAndThePageGoesBackToWhatItSaid() =
        runTest(dispatcher) {
            val reading = launch { store.page.shown.collect {} }
            advanceUntilIdle()
            val before = shown.line

            val change = async { store.change(line("Rude"), showing("Rude")) }
            advanceUntilIdle()
            val details =
                buildJsonObject {
                    put("ids", JsonArray(listOf(JsonPrimitive("line"))))
                    put("texts", JsonArray(listOf(JsonPrimitive("Rude"))))
                }
            api.refuse(ApiException(ApiError.Unavailable, code = "WORDS_REFUSED", status = 422, details = details))
            advanceUntilIdle()

            assertEquals(PageOutcome.Refused(ids = setOf("line"), texts = setOf("Rude")), change.await())
            assertEquals(before, shown.line)
            reading.cancel()
        }

    @Test
    fun aChangeStillWaitingItsTurnNeverReachesTheNextAccountsPage() =
        runTest(dispatcher) {
            val reading = launch { store.page.shown.collect {} }
            advanceUntilIdle()
            val first = async { store.change(line("One"), showing("One")) }
            val waiting = async { store.change(line("Ana's"), showing("Ana's")) }
            advanceUntilIdle()

            session.session = AuthenticatedSession("bia", "token-b", "local-b")
            cache.followSession()
            api.answer()
            advanceUntilIdle()

            assertEquals(PageOutcome.Failed, first.await())
            assertEquals(PageOutcome.Failed, waiting.await())
            assertEquals(listOf("One"), api.lines)
            assertEquals(emptyList<Any>(), store.edits.value)
            reading.cancel()
        }
}

private class FakeOwnPageApi : OwnPageApi {
    private var page = knownValue<OwnPage>("OwnPage.state").copy(line = "Before")
    private var gate = CompletableDeferred<Unit>()

    /** What reached the server, in order. */
    val lines = mutableListOf<String?>()

    fun answer() = gate.complete(Unit)

    fun refuse(error: ApiException) = gate.completeExceptionally(error)

    override suspend fun page(session: AuthenticatedSession) = page

    override suspend fun change(
        session: AuthenticatedSession,
        change: PageChange,
    ): OwnPageChange {
        val line = (change as PageChange.Details).input.line
        lines += line
        val answer = gate
        try {
            answer.await()
        } finally {
            gate = CompletableDeferred()
        }
        page = page.copy(line = line)
        return OwnPageChange(changed = true, id = null, page = page)
    }

    override suspend fun share(session: AuthenticatedSession): OwnShare = error("Not read here")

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
