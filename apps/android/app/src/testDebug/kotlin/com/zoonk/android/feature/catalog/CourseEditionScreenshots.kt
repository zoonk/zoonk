package com.zoonk.android.feature.catalog

import androidx.activity.ComponentActivity
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.navigation3.runtime.NavEntry
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppShell
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.CourseResource
import com.zoonk.api.models.CourseResourceEditionsInner
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/** Review screenshots of a course page that offers its edition in the reader's language, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CourseEditionScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun phone() = capture("catalog-course-edition-phone")

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("catalog-course-edition-phone-dark")

    private fun capture(name: String) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val catalog = CatalogStore(EditionCatalogApi(), AppCache(FakeSession(null), scope))
        lateinit var navigator: AppNavigator

        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            navigator = rememberAppNavigator()
            val entries =
                remember(navigator) {
                    entryProvider<NavKey>(fallback = { key -> NavEntry(key) {} }) {
                        entry<AppRoute.CatalogCourse> { CourseScreen(it, app, navigator, catalog) }
                    }
                }
            ZoonkTheme { AppShell(navigator, entries, onSendFeedback = {}) }
        }
        compose.runOnIdle { navigator.open(AppRoute.CatalogCourse(COURSE)) }
        compose.waitForIdle()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
        scope.cancel()
    }
}

/** The catalog fixture's English course, with an edition in the Portuguese reader's language. */
private class EditionCatalogApi(
    private val base: FakeCatalogApi = FakeCatalogApi(),
) : CatalogApi by base {
    override suspend fun course(
        session: AuthenticatedSession?,
        courseId: String,
    ): CourseResource =
        base.course(session, courseId).copy(
            editions = listOf(CourseResourceEditionsInner(UUID.fromString("00000000-0000-4000-8000-0000000000e1"), "pt", "Átomos")),
        )
}
