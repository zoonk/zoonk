package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.FixtureBaseMaps
import com.zoonk.android.feature.maps.LocalBaseMaps
import com.zoonk.android.feature.maps.UnreachableBaseMaps
import com.zoonk.android.ui.testing.captureRender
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

/**
 * Review renders of thematic maps in each state the sketches drew, on phones and a tablet, written
 * only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*MapVisualScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MapVisualScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w390dp-h1400dp-xxhdpi")
    fun phone() = capture("390-light", STATES)

    @Test
    @Config(qualifiers = "w390dp-h1400dp-night-xxhdpi")
    fun phoneDark() = capture("390-dark", STATES, dark = true)

    @Test
    @Config(qualifiers = "w390dp-h1400dp-xxhdpi")
    fun phoneMoreContrast() = capture("390-contrast", STATES.filterKeys { it in CONTRAST }, moreContrast = true)

    @Test
    @Config(qualifiers = "w360dp-h1800dp-xxhdpi")
    fun narrowPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("360-font200", STATES.filterKeys { it in LARGE_FONT })
    }

    @Test
    @Config(qualifiers = "w390dp-h1400dp-xxhdpi")
    fun rightToLeft() = capture("390-rtl", STATES.filterKeys { it in RTL }, rtl = true)

    @Test
    @Config(qualifiers = "w800dp-h1280dp-xhdpi")
    fun tablet() = capture("800-light", STATES.filterKeys { it in TABLET })

    @Test
    @Config(qualifiers = "w390dp-h844dp-xxhdpi")
    fun enlarged() = capture("390-light", ENLARGED, page = true)

    @Test
    @Config(qualifiers = "w390dp-h844dp-night-xxhdpi")
    fun enlargedDark() = capture("390-dark", ENLARGED, dark = true, page = true)

    private fun capture(
        suffix: String,
        states: Map<String, MapState>,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        page: Boolean = false,
        rtl: Boolean = false,
    ) {
        var shown by mutableStateOf(states.values.first())
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                CompositionLocalProvider(
                    LocalBaseMaps provides shown.maps,
                    LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LocalLayoutDirection.current,
                ) {
                    Surface(Modifier.testTag(TAG).then(if (page) Modifier.fillMaxSize() else Modifier)) {
                        if (page) shown.Page() else Box(Modifier.padding(16.dp)) { shown.Screen() }
                    }
                }
            }
        }
        states.forEach { (name, state) ->
            shown = state
            compose.waitForIdle()
            val file = File(folder, "android-map-$name-$suffix.png")
            file.parentFile?.mkdirs()
            writeRender(file, compose.onNodeWithTag(TAG).captureRender().asAndroidBitmap())
        }
    }

    /** One state of a figure, laid out as a lesson's explanation or a question shows it. */
    private class MapState(
        val visual: LessonVisual.Map,
        val pick: MapPick? = null,
        val question: Boolean = false,
        val maps: BaseMaps = FixtureBaseMaps,
    ) {
        private val figure by lazy { maps.drawn(visual.baseMapId)?.let { MapFigure(it, visual, mapCrop(it, visual)) } }

        @Composable
        fun Screen() {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                val drawn = figure
                if (drawn == null) {
                    MapVisual(visual, compact = question, Modifier)
                } else {
                    MapFigureCard(drawn, compact = question, pick = pick, onPick = {}, onEnlarge = {})
                }
                if (question) Question()
            }
        }

        @Composable
        fun Page() {
            figure?.let { MapEnlargedPage(it, pick, onPick = {}, onDismiss = {}) }
        }

        @Composable
        private fun Question() {
            Text("Em qual região ficam todos os estados com taxa acima de 15%?", style = MaterialTheme.typography.titleLarge)
            listOf("Norte", "Nordeste", "Centro-Oeste", "Sudeste").forEach {
                OutlinedCard(Modifier.fillMaxWidth()) { Text(it, Modifier.padding(16.dp), style = MaterialTheme.typography.bodyLarge) }
            }
        }
    }

    private companion object {
        const val TAG = "map"

        val STATES =
            mapOf(
                "A-lesson" to MapState(MapVisualFixtures.literacy),
                "B1-region" to MapState(MapVisualFixtures.literacy, MapPick.Region("BR-BA")),
                "B1-federal-district" to MapState(MapVisualFixtures.literacy, MapPick.Region("BR-DF")),
                "B2-legend" to MapState(MapVisualFixtures.literacy, MapPick.Class(1)),
                "D-question" to MapState(MapVisualFixtures.literacy, question = true),
                "D-question-legend" to MapState(MapVisualFixtures.literacy, MapPick.Class(1), question = true),
                "D-question-region" to MapState(MapVisualFixtures.literacy, MapPick.Region("BR-PI"), question = true),
                "D-regions" to MapState(MapVisualFixtures.brazilRegions, question = true),
                "D-wide" to MapState(MapVisualFixtures.timeZones, question = true),
                "E-categories" to MapState(MapVisualFixtures.timeZones),
                "E-categories-hawaii" to MapState(MapVisualFixtures.timeZones, MapPick.Region("US-HI")),
                "F-unnumbered" to MapState(MapVisualFixtures.humanDevelopment, MapPick.Region("BR-SP")),
                "F-unnumbered-legend" to MapState(MapVisualFixtures.humanDevelopment, MapPick.Class(2)),
                "G-list" to MapState(MapVisualFixtures.literacy, maps = UnreachableBaseMaps),
            )

        val ENLARGED =
            mapOf(
                "C-enlarged" to MapState(MapVisualFixtures.literacy, MapPick.Region("BR-SE")),
                "C-enlarged-legend" to MapState(MapVisualFixtures.literacy, MapPick.Class(3)),
            )

        val CONTRAST = setOf("A-lesson", "B1-region", "B2-legend", "E-categories")
        val LARGE_FONT = setOf("A-lesson", "B1-region", "B2-legend", "D-question", "D-question-legend", "G-list")
        val RTL = setOf("A-lesson", "B2-legend", "D-question")
        val TABLET = setOf("A-lesson", "D-question", "D-question-legend", "E-categories")
    }
}
