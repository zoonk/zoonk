package com.zoonk.android.feature.memory

import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSessionApi
import com.zoonk.android.data.MemoryCredentials
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.StoredSession
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Memory
import com.zoonk.api.models.MemoryChangeReference
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemoryFactDeletionChange
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import java.util.UUID

private val FACT_ID: UUID = UUID.fromString("0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c0f1")

private fun memory(enabled: Boolean = true): Memory =
    ApiJson.decodeFromString(
        """
        {"enabled":$enabled,"facts":[{"category":"routine","confidence":null,"createdAt":"2026-10-28T12:00:00.000Z",
         "expiresAt":null,"id":"$FACT_ID","origin":"said","sensitive":false,"source":null,
         "statement":"Studies after work","updatedAt":"2026-10-28T12:00:00.000Z"}]}
        """.trimIndent(),
    )

private class FakeMemoryApi : MemoryApi {
    var current = memory()
    val restores = mutableListOf<UUID>()
    var gate: CompletableDeferred<Unit>? = null
    var failure: ApiException? = null

    override suspend fun memory(session: AuthenticatedSession): Memory {
        if (failure?.error == ApiError.Network) throw ApiException(ApiError.Network)
        return current
    }

    override suspend fun setEnabled(
        session: AuthenticatedSession,
        enabled: Boolean,
    ): Boolean {
        gate?.await()
        failure?.let { throw it }
        current = current.copy(enabled = enabled)
        return enabled
    }

    override suspend fun updateFact(
        session: AuthenticatedSession,
        id: UUID,
        statement: String,
    ): MemoryFact {
        gate?.await()
        failure?.let { throw it }
        val fact = current.facts.single { it.id == id }.copy(statement = statement)
        current = current.copy(facts = listOf(fact))
        return fact
    }

    override suspend fun deleteFact(
        session: AuthenticatedSession,
        id: UUID,
    ): MemoryFactDeletionChange {
        gate?.await()
        failure?.let { throw it }
        val fact = current.facts.single { it.id == id }
        current = current.copy(facts = current.facts - fact)
        return MemoryFactDeletionChange(MemoryFactDeletionChange.Action.REMOVED, null, fact)
    }

    override suspend fun undo(
        session: AuthenticatedSession,
        changes: List<MemoryChangeReference>,
    ) {
        restores += requireNotNull(changes.single().previousFactId)
        failure?.let { throw it }
        current = current.copy(facts = memory().facts)
    }
}

@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class MemoryStoreTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val api = FakeMemoryApi()

    private suspend fun TestScope.loadedStore(): MemoryStore {
        val main = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        val sessions =
            SessionStore(
                FakeSessionApi().apply { accounts += "token-a" to ANA },
                MemoryCredentials(StoredSession(AuthenticatedSession(ANA, "token-a", "local-a"))),
                DraftStore(folder.root, main, io = StandardTestDispatcher(testScheduler)),
                onChange = { _, _ -> },
                clearCredentialState = {},
            )
        sessions.restore()
        val store = MemoryStore(api, AppCache(sessions, main))
        store.memory.load()
        advanceUntilIdle()
        return store
    }

    @Test
    fun anEditStaysVisibleDuringRefreshAndRollsBackOffline() =
        runTest {
            val store = loadedStore()
            api.gate = CompletableDeferred()
            val edit = async { store.setEnabled(false) }
            runCurrent()
            store.memory.refresh()
            assertEquals(memory(enabled = false), store.memory.state.value.value)

            api.failure = ApiException(ApiError.Network)
            api.gate!!.complete(Unit)
            assertFalse(edit.await())
            store.memory.load()
            assertEquals(memory(), store.memory.state.value.value)
        }

    @Test
    fun anUndoWaitsForTheEarlierEditAndSurvivesLeaving() =
        runTest {
            val store = loadedStore()
            store.deleteFact(FACT_ID)
            api.gate = CompletableDeferred()
            val edit = async { store.setEnabled(false) }
            val undo = async { store.undo(listOf(MemoryChangeReference(null, FACT_ID))) }
            runCurrent()
            assertTrue(api.current.facts.isEmpty())

            undo.cancel()
            api.gate!!.complete(Unit)
            assertTrue(edit.await())
            runCurrent()
            store.memory.load()
            assertEquals(memory(enabled = false), store.memory.state.value.value)
        }

    @Test
    fun aDeletedFactLeavesAtOnce() =
        runTest {
            val store = loadedStore()
            api.gate = CompletableDeferred()

            val deletion = async { store.deleteFact(FACT_ID) }
            runCurrent()
            assertTrue(
                store.memory.state.value.value!!
                    .facts
                    .isEmpty(),
            )

            api.gate!!.complete(Unit)
            assertEquals(FACT_ID, deletion.await()?.previous?.id)
            advanceUntilIdle()
            assertTrue(
                store.memory.state.value.value!!
                    .facts
                    .isEmpty(),
            )
        }

    @Test
    fun removingTheLastTwoFactsKeepsEachUndoWithItsFactEvenAfterAFailedRestore() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                val second =
                    api.current.facts
                        .single()
                        .copy(id = UUID.randomUUID(), statement = "Studies at night")
                api.current = api.current.copy(facts = api.current.facts + second)
                val store = loadedStore()
                val screen = MemoryViewModel(store, SavedStateHandle())
                screen.deleteFact(FACT_ID)
                screen.deleteFact(second.id)
                advanceUntilIdle()
                store.memory.load()
                assertEquals(
                    emptyList<MemoryFact>(),
                    store.memory.state.value.value
                        ?.facts,
                )

                val latest = requireNotNull(screen.removal)
                api.failure = ApiException(ApiError.Network)
                screen.finishRemoval(latest, undo = true)
                screen.finishRemoval(latest, undo = true)
                advanceUntilIdle()
                assertEquals(MemoryUndo.Failed, screen.removal?.status)
                api.failure = null
                screen.finishRemoval(requireNotNull(screen.removal), undo = true)
                advanceUntilIdle()
                assertEquals(listOf(second.id, second.id), api.restores)

                screen.finishRemoval(latest, undo = true)
                assertEquals(FACT_ID, screen.removal?.id)
                screen.finishRemoval(requireNotNull(screen.removal), undo = true)
                advanceUntilIdle()
                assertEquals(listOf(second.id, second.id, FACT_ID), api.restores)
                assertNull(screen.removal)
            } finally {
                Dispatchers.resetMain()
            }
        }

    @Test
    fun aDeletionThatFinishesAfterLeavingOffersNoUndoOnReturn() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                val screen = MemoryViewModel(loadedStore(), SavedStateHandle())
                api.gate = CompletableDeferred()
                screen.deleteFact(FACT_ID)
                runCurrent()
                screen.visit.end()
                api.gate!!.complete(Unit)
                advanceUntilIdle()
                assertTrue(api.current.facts.isEmpty())
                assertNull(screen.removal)
            } finally {
                Dispatchers.resetMain()
            }
        }

    @Test
    fun anEditStaysOpenAndCantBeClosedWhileItsSaveIsOut() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                val screen = MemoryViewModel(loadedStore(), SavedStateHandle())
                api.gate = CompletableDeferred()

                screen.openEdit(FACT_ID)
                screen.saveEdit("Studies before work")
                runCurrent()
                screen.closeEdit()
                screen.openEdit(FACT_ID)

                assertEquals(FactEdit(FACT_ID, saving = true), screen.factEdit)

                api.gate!!.complete(Unit)
                advanceUntilIdle()

                assertNull(screen.factEdit)
                assertEquals(
                    "Studies before work",
                    api.current.facts
                        .single()
                        .statement,
                )
            } finally {
                Dispatchers.resetMain()
            }
        }

    @Test
    fun anOpenEditComesBackAfterTheProcessIsReclaimedWithoutItsSave() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                val store = loadedStore()
                val handle = SavedStateHandle()
                val screen = MemoryViewModel(store, handle)
                api.failure = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", 500)

                screen.openEdit(FACT_ID)
                screen.saveEdit("Studies before work")
                advanceUntilIdle()
                val restored =
                    MemoryViewModel(store, SavedStateHandle.createHandle(handle.savedStateProvider().saveState(), null))

                assertEquals(FactEdit(FACT_ID), restored.factEdit)
            } finally {
                Dispatchers.resetMain()
            }
        }

    @Test
    fun aChangeThatFailsAfterTheLearnerLeftSaysNothingOnReturn() = leave(first = true)

    private fun leave(first: Boolean) =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                val screen = MemoryViewModel(loadedStore(), SavedStateHandle())
                api.gate = CompletableDeferred()
                api.failure = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", 500)

                screen.setEnabled(false)
                runCurrent()
                if (first) screen.visit.end()
                api.gate!!.complete(Unit)
                advanceUntilIdle()
                if (!first) {
                    assertEquals(Unit, screen.saveFailure.value)
                    screen.visit.end()
                }

                assertNull(screen.saveFailure.value)
            } finally {
                Dispatchers.resetMain()
            }
        }

    @Test
    fun aFailedEditStaysOpenToTryAgain() =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                val screen = MemoryViewModel(loadedStore(), SavedStateHandle())
                api.failure = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", 500)

                screen.openEdit(FACT_ID)
                screen.saveEdit("Studies before work")
                advanceUntilIdle()

                assertEquals(FactEdit(FACT_ID, failed = true), screen.factEdit)
            } finally {
                Dispatchers.resetMain()
            }
        }

    @Test
    fun aRefusedChangeShowsTheSavedMemoryAgain() =
        runTest {
            val store = loadedStore()
            api.failure = ApiException(ApiError.Unavailable, "INTERNAL_ERROR", 500)

            assertFalse(store.setEnabled(false))
            store.memory.load()
            advanceUntilIdle()

            assertTrue(
                store.memory.state.value.value!!
                    .enabled,
            )
            assertEquals(
                1,
                store.memory.state.value.value!!
                    .facts.size,
            )
        }

    /** Only the API's conflict ends Undo, and shows memory as it is now; a dropped connection keeps Undo for another tap. */
    @Test
    fun anUndoThatChangedSinceEndsButOneThatDidNotReachTheServerCanBeTriedAgain() =
        runTest {
            val store = loadedStore()
            val change = listOf(MemoryChangeReference(null, FACT_ID))

            api.current = api.current.copy(enabled = false)
            api.failure = ApiException(ApiError.Unavailable, "MEMORY_CHANGE_ALREADY_UNDONE", 409)
            assertEquals(MemoryUndo.Changed, store.undo(change).memoryUndo())
            store.memory.load()
            advanceUntilIdle()
            assertFalse(
                store.memory.state.value.value!!
                    .enabled,
            )

            api.failure = ApiException(ApiError.Network)
            assertEquals(MemoryUndo.Failed, store.undo(change).memoryUndo())

            api.failure = null
            assertEquals(MemoryUndo.Undone, store.undo(change).memoryUndo())
        }
}
