package com.zoonk.schools.today

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.api.models.SayHowItWentInput
import com.zoonk.schools.api.models.SendBoardPhotoInput
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.HowItWent
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.NoDay
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.TodayApi
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.data.who
import com.zoonk.schools.files.FileToSend
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/** A school that answers each photo when the test says so. */
private class BoardAtSchool : TodayApi by NoDay {
    val arrived = mutableListOf<String>()
    var answer = CompletableDeferred<Unit>()
    var isSaid = false

    override suspend fun sendBoardPhoto(
        session: AuthenticatedSession,
        input: SendBoardPhotoInput,
        photo: FileToSend,
    ) {
        arrived += photo.name
        answer.await()
    }

    override suspend fun sayHowItWent(
        session: AuthenticatedSession,
        input: SayHowItWentInput,
    ) {
        isSaid = true
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class HowItWentViewModelTest {
    private val school = BoardAtSchool()
    private val meeting: ListTodayOutputMeetingsInner =
        ApiJson.decodeFromString(
            """{"classId":"6A","className":"6A","classSubjectId":"00000000-0000-4000-8000-0000000000c1","day":"2026-12-24","ends":null,
            "endsAt":null,"languages":["en"],"plans":[],"schoolId":"s","sessionSlot":1,"starts":null,"startsAt":null,"subjectKey":"math",
            "subjectName":null,"roll":null,"state":"planned"}""",
        )

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    /** A class with two photos of its board, one of them on its way. */
    private fun sending(use: suspend TestScope.(HowItWentViewModel) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val people = FakeSessionApi(mutableMapOf("grace" to who("adult", "Grace", "s")))
            val sessions = SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("grace", SessionKind.Account))
            val model = HowItWentViewModel(TodayStore(school, AppCache(sessions, backgroundScope)))
            listOf("left", "right").forEach { model.take(FileToSend(it, "image/jpeg", byteArrayOf(1))) }
            model.save(meeting, HowItWent.Taught, note = "", sendsPhotos = true)
            use(model)
        }

    @Test
    fun `a photo taken out while another is on its way never leaves`() =
        sending { model ->
            model.remove(model.photos.last())
            school.answer.complete(Unit)

            assertEquals(listOf("left"), school.arrived)
            assertEquals(true, school.isSaid)
        }

    @Test
    fun `a photo taken out never leaves, though the sheet closes right after`() =
        sending { model ->
            model.remove(model.photos.last())
            model.visit.end()
            school.answer.complete(Unit)

            assertEquals(listOf("left"), school.arrived)
        }

    @Test
    fun `a photo whose answer was lost stays, since the school may have it`() =
        sending { model ->
            school.answer.completeExceptionally(ApiException(ApiError.Network))
            assertEquals(true, model.hasFailed)

            model.photos.forEach(model::remove)
            assertEquals(listOf("left"), model.photos.map { it.file.name })
        }

    @Test
    fun `a sheet closed while its photos go sends them all`() =
        sending { model ->
            model.visit.end()
            school.answer.complete(Unit)

            assertEquals(listOf("left", "right"), school.arrived)
            assertEquals(true, school.isSaid)
        }
}
