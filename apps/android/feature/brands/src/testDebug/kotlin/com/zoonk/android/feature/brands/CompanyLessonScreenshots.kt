package com.zoonk.android.feature.brands

import androidx.activity.ComponentActivity
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.Dp
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.CompanyLesson
import com.zoonk.api.models.LessonVisitInput
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.lang.reflect.Proxy
import java.util.UUID

/**
 * Review screenshots of a company's course and of each kind of screen its lessons have, written only on demand:
 * `./gradlew :feature:brands:testDebugUnitTest --tests '*CompanyLessonScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CompanyLessonScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xhdpi")
    fun phoneDark() = capture("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xhdpi")
    fun phoneSideways() = capture("phone-sideways")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun tabletDark() = capture("tablet-dark", dark = true)

    @Test
    @Config(qualifiers = "w800dp-h1280dp-port-xhdpi")
    fun tabletPortrait() = capture("tablet-portrait")

    private fun capture(
        look: String,
        dark: Boolean = false,
    ) {
        var screen by mutableStateOf<@Composable () -> Unit>({})
        var name by mutableStateOf("")
        compose.setContent { ZoonkTheme(darkTheme = dark) { key(name) { Surface { screen() } } } }

        fun shoot(
            next: String,
            content: (@Composable () -> Unit)? = null,
        ) {
            if (content != null) {
                screen = content
                name = next
            }
            compose.waitForIdle()
            val image = compose.onAllNodes(isRoot()).onLast().captureRender(scenario = next)
            writeRender(File(folder, "$look/$next.png").apply { parentFile?.mkdirs() }, image.asAndroidBitmap())
        }

        val course = CompanyLessonFixtures.course
        val lessons = course.lessons.map { it.id }
        val half = lessons.take(4).toSet()
        val taught = listOf(course, course.copy(id = UUID(0, 1)), CompanyLessonFixtures.alone).map { PageEntry.Company(it) }

        shoot("page") {
            LazyVerticalGrid(
                GridCells.Fixed(
                    titleColumns(
                        Dp(
                            compose.activity.resources.configuration.screenWidthDp
                                .toFloat(),
                        ),
                    ),
                ),
            ) {
                productLessons(taught, RowLook(color = null, finished = half, onOpen = {})) {}
            }
        }
        listOf("course-new" to emptySet(), "course-half" to half, "course-done" to lessons.toSet()).forEach { (state, finished) ->
            shoot(state) { CoursePage(course, finished, onBack = {}, onOpen = {}) }
        }

        val played = lesson(hasNext = true)
        val player: @Composable () -> Unit = { CompanyLessonPlayer(played, lessons.take(1).toSet(), onClose = {}, onOpen = {}) }
        CompanyLessonFixtures.names.forEachIndexed { index, step ->
            shoot("lesson-$step", player.takeIf { index == 0 })
            if (step == "sort") {
                listOf("Wait", "Wait", "Wait", "Call").forEach { group ->
                    compose
                        .onAllNodesWithText(group, substring = true)
                        .onFirst()
                        .performScrollTo()
                        .tapForRender()
                    compose.waitForIdle()
                }
                shoot("lesson-sort-sorted")
                played.goOn()
                shoot("lesson-sort-checked")
                compose.onNodeWithText(compose.activity.getString(R.string.verdict_explain)).tapForRender()
                shoot("lesson-sort-explain")
                compose.activity.onBackPressedDispatcher.onBackPressed()
                compose.waitForIdle()
            }
            played.goOn()
        }
        shoot("lesson-end")

        val last = lesson(hasNext = false)
        repeat(CompanyLessonFixtures.names.size + 1) {
            last.sort(assignmentAnswer(CompanyLessonFixtures.groups))
            last.goOn()
        }
        shoot("lesson-last-end") { CompanyLessonPlayer(last, lessons.toSet(), onClose = {}, onOpen = {}) }
    }

    private fun lesson(hasNext: Boolean): CompanyLessonViewModel {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val brands = BrandsStore(OfflineBrands, AppCache(FakeSession(null as AuthenticatedSession?), scope))
        val preferences = compose.activity.getSharedPreferences(FinishedLessons.FILE, 0)
        return CompanyLessonViewModel(
            CompanyLessonFixtures.lesson(hasNext),
            PageLessonAddress("marlowick", "send-invoices", "first", "en"),
            SavedStateHandle(),
            brands,
            FinishedLessons(preferences),
        )
    }
}

private object OfflineBrands : BrandsApi by unasked() {
    override suspend fun lesson(address: PageLessonAddress): CompanyLesson = throw ApiException(ApiError.Network)

    override suspend fun countVisit(
        session: AuthenticatedSession?,
        brandSlug: String,
        lessonId: UUID,
        visit: LessonVisitInput,
    ) = Unit
}

private fun unasked(): BrandsApi =
    Proxy.newProxyInstance(BrandsApi::class.java.classLoader, arrayOf(BrandsApi::class.java)) { _, method, _ ->
        error("Not asked for here: ${method.name}")
    } as BrandsApi
