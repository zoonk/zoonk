package com.zoonk.android.feature.catalog

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollToIndex
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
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

/** Review screenshots of a course's page, its example plan in view, written only with `-Pzoonk.shots=<folder>`. No goldens. */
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
    fun phone() = capture("catalog-course-plan-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("catalog-course-plan-phone-dark")

    private fun capture(name: String) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val app = AppContainer.preview(RuntimeEnvironment.getApplication())
        val catalog = CatalogStore(PlanCatalogApi(), AppCache(FakeSession(null), scope))

        compose.setContent {
            ZoonkTheme {
                CourseScreen(AppRoute.CatalogCourse(COURSE), app, rememberAppNavigator(), catalog)
            }
        }
        compose.waitForIdle()
        // The hero, then the plan: the list's second item.
        compose.onNode(hasScrollToIndexAction()).performScrollToIndex(1)
        compose.waitForIdle()
        writeRender(File(folder, "$name.png"), compose.onRoot().captureRender().asAndroidBitmap())
        scope.cancel()
    }
}

/** The catalog fixture's course, its first day holding all three of its lessons. */
private class PlanCatalogApi(
    private val base: FakeCatalogApi = FakeCatalogApi(),
) : CatalogApi by base {
    override suspend fun course(
        session: AuthenticatedSession?,
        courseId: String,
    ): CourseResource {
        val course = ApiJson.encodeToJsonElement(CourseResource.serializer(), base.course(session, courseId)).jsonObject
        // The fixture's three lessons fill a 15-minute day, in minutes that don't round evenly.
        val lessons = base.chapters(session, courseId).flatMap { chapter -> chapter.lessons.map { chapter.id to it } }
        val firstDay =
            lessons.zip(listOf(6.5, 5.0, 3.5)).map { (lesson, minutes) ->
                JsonObject(
                    mapOf(
                        "chapterId" to JsonPrimitive(lesson.first.toString()),
                        "dayMinutes" to JsonPrimitive(minutes),
                        "estimatedMinutes" to JsonPrimitive(minutes),
                        "lessonId" to JsonPrimitive(lesson.second.id.toString()),
                        "title" to JsonPrimitive(lesson.second.title),
                    ),
                )
            }
        val estimate = listOf("examplePlan", "pace", "estimate")
        // A course this small takes a week. Without a lesson to try, the plan follows the hero, as main shows it.
        val changed =
            JsonObject(
                course
                    .with(estimate + "firstDay", JsonArray(firstDay))
                    .with(estimate + "weeks", JsonPrimitive(1)) - "tryLesson",
            )
        return ApiJson.decodeFromJsonElement(CourseResource.serializer(), changed)
    }
}

private fun JsonObject.with(
    path: List<String>,
    value: JsonElement,
): JsonObject {
    val key = path.first()
    val next = if (path.size == 1) value else getValue(key).jsonObject.with(path.drop(1), value)
    return JsonObject(this + (key to next))
}
