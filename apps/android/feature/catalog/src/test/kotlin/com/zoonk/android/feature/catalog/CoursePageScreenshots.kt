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
    fun editionNotice() = capture("catalog-course-edition-phone", EditionCatalogApi(), scrollTo = null)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun editionNoticeDark() = capture("catalog-course-edition-phone-dark", EditionCatalogApi(), scrollTo = null)

    private fun capture(
        name: String,
        api: CatalogApi = OutlineCatalogApi(),
        scrollTo: Int? = 2,
    ) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val app = AppContainer.preview(RuntimeEnvironment.getApplication())
        val catalog = CatalogStore(api, AppCache(FakeSession(null), scope))

        compose.setContent {
            ZoonkTheme {
                CourseScreen(AppRoute.CatalogCourse(COURSE), app, rememberAppNavigator(), catalog)
            }
        }
        compose.waitForIdle()
        scrollTo?.let { compose.onNode(hasScrollToIndexAction()).performScrollToIndex(it) }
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

/** The catalog fixture's course in Portuguese, with its edition in the reader's English. */
private class EditionCatalogApi(
    private val base: FakeCatalogApi = FakeCatalogApi(),
) : CatalogApi by base {
    override suspend fun course(
        session: AuthenticatedSession?,
        courseId: String,
    ): CourseResource {
        val course = ApiJson.encodeToJsonElement(CourseResource.serializer(), base.course(session, courseId)).jsonObject
        val edition =
            JsonObject(
                mapOf(
                    "id" to JsonPrimitive("00000000-0000-4000-8000-0000000000e1"),
                    "language" to JsonPrimitive("en"),
                    "title" to JsonPrimitive("Atoms"),
                ),
            )
        val withEdition: Map<String, JsonElement> =
            course + mapOf("language" to JsonPrimitive("pt"), "editions" to JsonArray(listOf(edition)))

        return ApiJson.decodeFromJsonElement(CourseResource.serializer(), JsonObject(withEdition))
    }
}
