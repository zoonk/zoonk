package com.zoonk.android.feature.search

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Review screenshots of search, written only on demand: `--tests '*SearchScreenshots*' --rerun -Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SearchScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = overPage("search-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        overPage("search-phone-font200")
    }

    /** A Pixel Fold unfolded flat: the page beside the 80dp navigation rail, the fold down the window's middle. */
    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun openBook() = overPage("search-open-book", fold = true)

    /** The drawer's box, as wide as Material's drawer sheet, with its results docked under it. */
    @Test
    @Config(qualifiers = "w1280dp-h800dp-xhdpi")
    fun tablet() {
        compose.setContent {
            ZoonkTheme {
                Surface {
                    val context = LocalContext.current
                    val app = remember { AppContainer.preview(context) }
                    SearchHost(app, rememberAppNavigator(), signedIn = true) {
                        Column(Modifier.width(DRAWER_WIDTH).padding(12.dp)) { DrawerSearchBar(app, rememberAppNavigator()) }
                    }
                }
            }
        }
        write("search-tablet-closed")
        compose.onNodeWithText(appString(R.string.search_placeholder)).tapForRender()
        write("search-tablet-open")
        query("search-tablet-query")
    }

    /** Search as the bottom bar's or the rail's Search item opens it: full screen over the page. */
    private fun overPage(
        name: String,
        fold: Boolean = false,
    ) {
        lateinit var search: AppSearch
        compose.setContent {
            ZoonkTheme {
                Surface {
                    val context = LocalContext.current
                    val app = remember { AppContainer.preview(context) }
                    SearchHost(app, rememberAppNavigator(), signedIn = true) { search = checkNotNull(LocalAppSearch.current) }
                }
            }
        }
        compose.runOnIdle { search.open() }
        if (fold) compose.unfoldBook(folds)
        write("$name-open")
        query("$name-query")
    }

    private fun query(name: String) {
        compose.onAllNodes(hasSetTextAction()).onLast().performTextInput("set")
        compose.mainClock.advanceTimeBy(500)
        write(name)
    }

    private fun write(name: String) {
        compose.waitForIdle()
        val bitmap = compose.captureScreenRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }

    private companion object {
        val DRAWER_WIDTH = 360.dp
    }
}
