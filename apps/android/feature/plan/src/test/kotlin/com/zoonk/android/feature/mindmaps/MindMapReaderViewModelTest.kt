package com.zoonk.android.feature.mindmaps

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.api.models.LibraryMindMapSave
import com.zoonk.api.models.MindMapRequestAnswer
import com.zoonk.api.models.MindMapRequestInput
import com.zoonk.api.models.MindMapShare
import com.zoonk.api.models.OwnMindMap
import com.zoonk.api.models.OwnMindMaps
import com.zoonk.api.models.PublicMindMap
import com.zoonk.api.models.SharedMindMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@OptIn(ExperimentalCoroutinesApi::class)
class MindMapReaderViewModelTest {
    private val guest = AuthenticatedSession("guest", "token-g", "local-g")
    private val dispatcher = StandardTestDispatcher()

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun stop() = Dispatchers.resetMain()

    @Test
    fun aVisitorsSaveThatFailsOnceTheyBecameAGuestSaysSo() =
        runTest(dispatcher) {
            val sessions = FakeSession(null)
            val cache = AppCache(sessions, CoroutineScope(SupervisorJob() + dispatcher))
            val api = FailingSaveApi()
            val reader =
                MindMapReaderViewModel(
                    OwnMindMapStore(api, cache),
                    MindMapStore(FakeMindMapApi(), cache),
                    { sessions.current },
                    { null },
                    {
                        sessions.session = guest
                        SignInResult.SignedIn
                    },
                )

            reader.keep(SLUG, kept = null)
            advanceUntilIdle()

            assertEquals(listOf(guest to SLUG), api.saves)
            assertEquals(true, reader.keepFailed.value)
            assertFalse(reader.keeping)
        }

    private class FailingSaveApi : OwnMindMapApi {
        val saves = mutableListOf<Pair<AuthenticatedSession, String>>()

        override suspend fun saveLibrary(
            session: AuthenticatedSession,
            slug: String,
        ): OwnMindMap {
            saves += session to slug
            throw ApiException(ApiError.Unavailable)
        }

        override suspend fun list(session: AuthenticatedSession): OwnMindMaps = error("Not read here")

        override suspend fun map(
            session: AuthenticatedSession,
            id: UUID,
        ): OwnMindMap = error("Not read here")

        override suspend fun request(
            session: AuthenticatedSession,
            input: MindMapRequestInput,
        ): MindMapRequestAnswer = error("Not asked here")

        override suspend fun retry(
            session: AuthenticatedSession,
            id: UUID,
            clientKey: UUID,
        ): MindMapRequestAnswer = error("Not asked here")

        override suspend fun savedLibrary(
            session: AuthenticatedSession,
            slug: String,
        ): LibraryMindMapSave = error("Not read here")

        override suspend fun delete(
            session: AuthenticatedSession,
            id: UUID,
        ) = error("Not deleted here")

        override suspend fun share(
            session: AuthenticatedSession,
            id: UUID,
        ): MindMapShare = error("Not shared here")

        override suspend fun stopSharing(
            session: AuthenticatedSession,
            id: UUID,
        ) = error("Not shared here")

        override suspend fun library(
            session: AuthenticatedSession?,
            slug: String,
        ): PublicMindMap = error("Not read here")

        override suspend fun shared(
            session: AuthenticatedSession?,
            code: String,
        ): SharedMindMap = error("Not read here")
    }

    private companion object {
        const val SLUG = "water-cycle"
    }
}
