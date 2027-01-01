package com.zoonk.android.feature.people

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.value
import com.zoonk.api.models.OwnAddresses
import com.zoonk.api.models.OwnShare
import com.zoonk.api.models.PageAddress
import com.zoonk.api.models.PageDetailsInput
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
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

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
    fun aChangeThatSavedThoughItsAnswerWasLostIsShown() =
        runTest(dispatcher) {
            val reading = launch { store.page.shown.collect {} }
            advanceUntilIdle()
            val change = async { store.change(line("One"), showing("One")) }
            advanceUntilIdle()
            api.page = api.page.copy(line = "One")
            api.refuse(ApiException(ApiError.Network))
            advanceUntilIdle()

            assertEquals(PageOutcome.Failed, change.await())
            assertEquals("One", shown.line)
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

    @Test
    fun waitingForWhatIsOnItsWaySaysWhetherAllOfItSavedOneMadeMeanwhileToo() =
        runTest(dispatcher) {
            assertTrue(store.untilSaved())
            launch { store.change(line("One"), showing("One")) }
            val all = async { store.untilSaved() }
            advanceUntilIdle()
            launch { store.change(line("Two"), showing("Two")) }
            advanceUntilIdle()

            api.answer()
            advanceUntilIdle()
            assertFalse(all.isCompleted)
            api.refuse(ApiException(ApiError.Network))
            advanceUntilIdle()
            assertFalse(all.await())
        }

    @Test
    fun theCodeOfANameTheyLeftIsNotOfTheirPageWhileTheNewOneCannotBeRead() =
        runTest(dispatcher) {
            fun address(name: String) = PageAddress(label = "zoonk.com/@$name", url = "https://zoonk.com/@$name")

            fun named(name: String) =
                api.page.copy(addresses = OwnAddresses(address(name), site = null, siteState = OwnAddresses.SiteState.NEEDS_PLUS))
            api.page = named("ana")
            api.share = { OwnShare(address("ana"), code = emptyList()) }
            val reading = launch { store.page.shown.collect {} }
            val sharing = launch { store.share.shown.collect {} }
            advanceUntilIdle()

            fun isTheirs() =
                store.share.state.value.value!!
                    .isFor(store.page.state.value.value!!, store.share.freshState.value)
            assertTrue(isTheirs())

            api.page = named("ana_maria")
            api.share = { throw ApiException(ApiError.Network) }
            cache.invalidate(setOf(DataDomain.UserSession))
            advanceUntilIdle()
            assertFalse(isTheirs())

            api.share = { OwnShare(address("ana_maria"), code = emptyList()) }
            store.share.refresh()
            advanceUntilIdle()
            assertTrue(isTheirs())
            reading.cancel()
            sharing.cancel()
        }

    @Test
    fun aPhotoChangedOnThePageIsTheAccountsToo() =
        runTest(dispatcher) {
            val change = async { store.change(PageChange.Picture(file = null)) }
            advanceUntilIdle()
            api.page = api.page.copy(photoUrl = "https://zoonk.test/new.webp")
            api.answer()
            advanceUntilIdle()
            assertEquals(PageOutcome.Saved, change.await())
            assertEquals("https://zoonk.test/new.webp", session.photo)
        }

    private val FakeOwnPageApi.lines get() = changes.map { (it as PageChange.Details).input.line }
}
