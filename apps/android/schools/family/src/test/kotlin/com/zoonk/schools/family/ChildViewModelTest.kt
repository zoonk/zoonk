package com.zoonk.schools.family

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.schools.api.models.ListChildrenOutputInnerSaidAwayInner
import com.zoonk.schools.api.models.TakeBackAbsenceInput
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.FamilyApi
import com.zoonk.schools.data.FamilyStore
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.who
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.datetime.LocalDate
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.lang.reflect.Proxy
import java.util.UUID

private val nothingElse =
    Proxy.newProxyInstance(FamilyApi::class.java.classLoader, arrayOf(FamilyApi::class.java)) { _, method, _ ->
        error("Not asked: ${method.name}")
    } as FamilyApi

private class FakeFamily : FamilyApi by nothingElse {
    val takenBack = mutableListOf<Pair<TakeBackAbsenceInput, UUID>>()
    var failure: ApiException? = null

    override suspend fun takeBackAbsence(
        session: AuthenticatedSession,
        absence: TakeBackAbsenceInput,
        key: UUID,
    ) {
        takenBack += absence to key
        failure?.let { throw it }
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class ChildViewModelTest {
    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    @Test
    fun `a wrong day is taken back whole, and says so while the school still counts on it`() =
        runTest(UnconfinedTestDispatcher()) {
            val api = FakeFamily()
            val people = FakeSessionApi(mutableMapOf("mara" to who("family", "Mara", "a")))
            val sessions =
                SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("mara", SessionKind.School))
            val child = UUID.randomUUID()
            val model = ChildViewModel(FamilyStore(api, AppCache(sessions, backgroundScope)), child, SavedStateHandle())
            val said =
                ListChildrenOutputInnerSaidAwayInner(
                    canTakeBack = true,
                    comesLater = false,
                    endsOn = LocalDate(2026, 12, 26),
                    startsOn = LocalDate(2026, 12, 24),
                )

            api.failure = ApiException(ApiError.Network)
            model.takeBack(said)
            assertEquals(ChildViewModel.TAKE_BACK, model.problem?.change)

            api.failure = null
            model.takeBack(said)
            assertNull(model.problem)
            assertEquals(TakeBackAbsenceInput(said.endsOn, child, said.startsOn), api.takenBack.last().first)
            // The first try may have reached the school, so it goes again as the same one.
            assertEquals(api.takenBack[0], api.takenBack[1])
        }
}
