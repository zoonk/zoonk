package com.zoonk.android.feature.people

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.api.models.PageDetailsInput
import com.zoonk.api.models.PageInterestInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import java.util.UUID

/** What the page's sheets owe someone: nothing they hid goes public, a failure stays on its row, and what they typed waits under what opens over it. */
@OptIn(ExperimentalCoroutinesApi::class)
class OwnPageViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val api = FakeOwnPageApi()
    private val cache =
        AppCache(FakeSession(AuthenticatedSession("ana", "token", "local")), CoroutineScope(SupervisorJob() + dispatcher))
    private val generations =
        object : GenerationSource {
            override fun events(id: String): Flow<GenerationEvent> = error("Not read here")

            override suspend fun status(id: String) = error("Not read here")
        }

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private val pages by lazy {
        OwnPageViewModel(OwnPageStore(api, cache), generations, SavedStateHandle())
    }

    private fun switch(
        row: String,
        isOn: Boolean = false,
    ) = pages.change(PageChange.Details(PageDetailsInput(isSearchable = isOn)), edit = { it.copy(isSearchable = isOn) }, row = row)

    @Test
    fun aFailureStaysOnItsRowWhileAnotherSavesAndGoesOnceItsOwnDoes() =
        runTest(dispatcher) {
            pages.open(PageSheet.Seen)
            switch(PageRow.BELT)
            switch(PageRow.SEARCH)
            runCurrent()
            api.refuse(ApiException(ApiError.Network))
            runCurrent()
            api.answer()
            runCurrent()
            assertEquals(setOf(PageRow.BELT), pages.rowProblems.keys)

            switch(PageRow.PHOTO)
            runCurrent()
            assertEquals(setOf(PageRow.BELT), pages.rowProblems.keys)
            api.answer()
            runCurrent()

            switch(PageRow.BELT)
            assertEquals(emptySet<String>(), pages.rowProblems.keys)
        }

    @Test
    fun aSwitchThatFailsAfterItsSheetClosedIsSaidOnThePage() =
        runTest(dispatcher) {
            pages.open(PageSheet.Seen)
            switch(PageRow.SEARCH)
            runCurrent()
            pages.close()
            api.refuse(ApiException(ApiError.Network))
            runCurrent()
            assertEquals(PageOutcome.Failed, pages.refusal.value)
        }

    @Test
    fun aTypedInterestThatDidNotSaveComesBackToItsField() =
        runTest(dispatcher) {
            pages.open(PageSheet.AddInterest)
            val interest = PageInterestInput(title = "Torto Arado", verb = PageInterestInput.Verb.READ)
            pages.change(PageChange.Interest(UUID.randomUUID(), isNew = true, interest), edit = { it }, typed = listOf(interest.title))
            runCurrent()
            api.refuse(ApiException(ApiError.Network))
            runCurrent()
            assertEquals(interest.title, pages.unsavedInterest.value)
            assertEquals(PageOutcome.Failed, pages.problem)
        }
}
