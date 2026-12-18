package com.zoonk.android.feature.catalog

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CourseResource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review screenshots of a course's page, its outline in view, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CoursePageScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("catalog-course-outline-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("catalog-course-outline-phone-dark")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneHere() = captureHere("catalog-course-outline-here-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneHereDark() = captureHere("catalog-course-outline-here-phone-dark")

    /** A learner whose plan is at the third chapter. */
    private fun captureHere(name: String) {
        val chapters =
            listOf("Inside the atom", "Bonds", "Molecules", "Reactions", "Energy").mapIndexed { index, title ->
                chapter(
                    "00000000-0000-4000-8000-00000000020$index",
                    title,
                    "overview",
                    index,
                    listOf(
                        "00000000-0000-4000-8000-00000000030$index" to "$title, part one",
                        "00000000-0000-4000-8000-00000000031$index" to "$title, part two",
                    ),
                )
            }
        val goal = learnerSummary().goals.single().copy(courseId = UUID.fromString(COURSE), courseChapterId = chapters[2].id)

        compose.setContent {
            ZoonkTheme {
                Surface {
                    CourseOutline(
                        rememberAppNavigator(),
                        CourseDetail(course(), chapters),
                        lead = null,
                        openLevel = null,
                        goal = goal,
                        disclosures = Disclosures(),
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        }
        compose.waitForIdle()
        writeRender(File(folder, "$name.png"), compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun capture(name: String) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val app = AppContainer.preview(RuntimeEnvironment.getApplication())
        val catalog = CatalogStore(OutlineCatalogApi(), AppCache(FakeSession(null), scope))

        compose.setContent {
            ZoonkTheme {
                CourseScreen(AppRoute.CatalogCourse(COURSE), app, rememberAppNavigator(), catalog)
            }
        }
        compose.waitForIdle()
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(2)
        compose.waitForIdle()
        writeRender(File(folder, "$name.png"), compose.onRoot().captureRender().asAndroidBitmap())
        scope.cancel()
    }
}

/** The catalog fixture's course without a lesson to try, so its outline follows the hero and audience. */
private class OutlineCatalogApi(
    private val base: FakeCatalogApi = FakeCatalogApi(),
) : CatalogApi by base {
    override suspend fun course(
        session: AuthenticatedSession?,
        courseId: String,
    ): CourseResource = base.course(session, courseId).copy(tryLesson = null)
}
