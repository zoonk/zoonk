package com.zoonk.schools.classes.paths

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.value
import com.zoonk.schools.api.models.AddToPathInput
import com.zoonk.schools.api.models.AskForStopsInput
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.GivePathsInput
import com.zoonk.schools.api.models.GivePathsOutput
import com.zoonk.schools.api.models.LearningPathGoal
import com.zoonk.schools.api.models.OpenPathsOutput
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.api.models.PathStudent
import com.zoonk.schools.api.models.ShownName
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.PathsApi
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.data.PathsStore
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.who
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.UUID

internal fun id(number: Int) = UUID(0x4000, Long.MIN_VALUE + number).toString()

private val CLASS = id(1)
private val MATH = id(2)
internal val DISCOUNTS = id(3)
internal val FRACTIONS = id(4)
internal val LESSON = id(5)

internal fun student(number: Int) =
    PathStudent(enrollmentId = id(100 + number), name = ShownName("S $number", "S", "S", "S"), personId = id(200 + number))

internal fun practice(
    skillId: String,
    state: FoundStop.State = FoundStop.State.READY,
) = FoundStop(
    itemId = null,
    itemIds = if (state == FoundStop.State.READY) listOf(id(10), id(11), id(12)) else emptyList(),
    key = "practice:$skillId",
    kind = FoundStop.Kind.PRACTICE,
    lessonId = null,
    minutes = null,
    picture = null,
    skillId = skillId,
    state = state,
    title = "Practice",
)

internal val lesson =
    practice(DISCOUNTS).copy(itemIds = emptyList(), key = "lesson:$LESSON", kind = FoundStop.Kind.LESSON, lessonId = LESSON, minutes = 6)

internal fun unwritten(topic: String) = lesson.copy(key = "topic:$topic", itemId = topic, lessonId = null, state = FoundStop.State.MISSING)

internal fun row(
    vararg students: PathStudent,
    stops: List<FoundStop> = listOf(lesson, practice(DISCOUNTS)),
    more: List<FoundStop> = emptyList(),
    goal: String = DISCOUNTS,
) = PathRow(14, MATH, LearningPathGoal(goal, "Discounts", null), emptyList(), "9", more, stops, students.toList())

/** A school with these paths to give, which may take a press and lose the answer. */
private class FakePaths(
    var rows: List<PathRow>,
) : PathsApi {
    val given = mutableListOf<Pair<GivePathsInput, UUID>>()
    var isOffline = false
    var others = mapOf<PathsAsked, List<PathRow>>()

    override suspend fun toGive(
        session: AuthenticatedSession,
        asked: PathsAsked,
    ) = OpenPathsOutput(CLASS, "9A", listOf("en"), false, others[asked] ?: rows, emptyList())

    override suspend fun give(
        session: AuthenticatedSession,
        paths: GivePathsInput,
        key: UUID,
    ): GivePathsOutput {
        given += paths to key
        if (isOffline) throw ApiException(ApiError.Network)
        return GivePathsOutput(givenTo = paths.paths.flatMap { it.enrollmentIds }, had = emptyList())
    }

    override suspend fun make(
        session: AuthenticatedSession,
        missing: AskForStopsInput,
    ) {
        rows = rows.map { row -> row.copy(stops = row.stops.map { it.copy(state = FoundStop.State.MAKING) }) }
    }

    override suspend fun ofClass(
        session: AuthenticatedSession,
        classId: String,
    ) = error("Not asked here")

    override suspend fun questions(
        session: AuthenticatedSession,
        classSubjectId: String,
        itemIds: List<String>,
    ) = error("Not asked here")

    override suspend fun work(
        session: AuthenticatedSession,
        personId: String,
    ) = error("Not asked here")

    override suspend fun skill(
        session: AuthenticatedSession,
        personId: String,
        skillId: String,
    ) = error("Not asked here")

    override suspend fun add(
        session: AuthenticatedSession,
        added: AddToPathInput,
        key: UUID,
    ) = error("Not asked here")

    override suspend fun takeOut(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = error("Not asked here")
}

@OptIn(ExperimentalCoroutinesApi::class)
class PathsViewModelTest {
    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    @get:Rule
    val folder = TemporaryFolder()

    private lateinit var session: AuthenticatedSession

    private suspend fun TestScope.storeOf(api: FakePaths): PathsStore {
        val people = FakeSessionApi(mutableMapOf("grace" to who("adult", "Grace", "a")))
        val sessions = SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
        sessions.open(NewSession("grace", SessionKind.Account))
        session = checkNotNull(sessions.current)
        return PathsStore(api, AppCache(sessions, backgroundScope))
    }

    private suspend fun TestScope.modelOf(
        store: PathsStore,
        handle: SavedStateHandle = SavedStateHandle(),
        draft: DraftHandle<PathChanges>? = null,
    ): PathsViewModel =
        PathsViewModel(PathsAsked(CLASS), store, draft, handle).also {
            it.proposed.load()
            runCurrent()
        }

    /** The rows that would be given, as the page has them. */
    private fun PathsViewModel.shown(store: PathsStore): List<PathRow> =
        checkNotNull(proposed.state.value.value)
            .rows
            .with(checkNotNull(changes)) {
                store
                    .toGive(it)
                    .state.value.value
                    ?.rows
                    .orEmpty()
            }.going()

    @Test
    fun `a press whose answer was lost sends the same paths with the same key`() =
        runTest(UnconfinedTestDispatcher()) {
            val api = FakePaths(listOf(row(student(1), student(2))))
            val store = storeOf(api)
            val handle = SavedStateHandle()
            val model = modelOf(store, handle)

            api.isOffline = true
            model.give(model.shown(store))
            assertNull(model.given.value)
            api.isOffline = false
            // Android closed the app in between.
            val again = modelOf(store, handle)
            again.give(again.shown(store))

            assertEquals(JustGiven(students = 2, isAll = true), again.given.value)
            assertEquals(api.given[0], api.given[1])
        }

    @Test
    fun `paths changed after a lost answer are others, with a key of their own`() =
        runTest(UnconfinedTestDispatcher()) {
            val first = row(student(1), student(2))
            val api = FakePaths(listOf(first))
            val store = storeOf(api)
            val model = modelOf(store)

            api.isOffline = true
            model.give(model.shown(store))
            model.takeOut(first, lesson)
            model.give(model.shown(store))

            assertNotEquals(api.given[0].second, api.given[1].second)
        }

    @Test
    fun `only what has all of its activities is given, and the rest waits`() =
        runTest(UnconfinedTestDispatcher()) {
            val api = FakePaths(listOf(row(student(1)), row(student(2), stops = listOf(practice(FRACTIONS, FoundStop.State.MISSING)))))
            val store = storeOf(api)
            val model = modelOf(store)

            model.give(model.shown(store))

            val (given) = api.given.single()
            assertEquals(listOf(student(1).enrollmentId), given.paths.flatMap { path -> path.enrollmentIds.map { it.toString() } })
            assertEquals(JustGiven(students = 1, isAll = false), model.given.value)
        }

    @Test
    fun `what a teacher changed stays once the lesson is written, and when they come back to the page`() =
        runTest(UnconfinedTestDispatcher()) {
            val first = row(student(1), student(2), stops = listOf(unwritten(id(20)), practice(DISCOUNTS)))
            val other = row(student(3), stops = first.stops)
            val api = FakePaths(listOf(first, other))
            val store = storeOf(api)
            val drafts = DraftStore(folder.root, backgroundScope, io = UnconfinedTestDispatcher(testScheduler))
            drafts.follow { DraftsChange(next = session.accountId) }
            val model = modelOf(store, draft = drafts.open(session, "paths", PathChanges.serializer()))
            model.takeOut(first, first.stops[0])
            model.leaveOut(other)

            model.make(model.shown(store))
            api.rows = listOf(row(student(1), student(2), student(3)))
            model.look()
            val stayed = model.shown(store)
            advanceTimeBy(1_000)
            val back = modelOf(store, draft = drafts.open(session, "paths", PathChanges.serializer()))

            assertEquals(listOf(row(student(1), student(2), stops = listOf(practice(DISCOUNTS)), more = listOf(lesson))), stayed)
            assertEquals(stayed, back.shown(store))
        }

    @Test
    fun `another skill takes the row's place once its paths are read`() =
        runTest(UnconfinedTestDispatcher()) {
            val first = row(student(1))
            val api = FakePaths(listOf(first, row(student(2))))
            val asked = PathsAsked(CLASS, MATH, listOf(student(1).personId), FRACTIONS)
            api.others = mapOf(asked to listOf(row(student(1), goal = FRACTIONS, stops = listOf(practice(FRACTIONS)))))
            val store = storeOf(api)
            val model = modelOf(store)

            model.pick(first, FRACTIONS)

            assertEquals(listOf(FRACTIONS, DISCOUNTS), model.shown(store).map { it.goal.id })
        }
}
