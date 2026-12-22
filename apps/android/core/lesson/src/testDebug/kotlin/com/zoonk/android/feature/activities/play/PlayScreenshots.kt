package com.zoonk.android.feature.activities.play

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.music.MusicClock
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlayDrawingHolesHolesInner
import com.zoonk.api.models.PlayMark
import com.zoonk.api.models.PlayScore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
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

/**
 * The playing screens' stage for every kind of instrument, written only on demand:
 * `./gradlew :core:lesson:testDebugUnitTest --tests '*PlayScreenshots*' --rerun -Pzoonk.shots=<folder>`. With a
 * `play-scores.json` in that folder (each instrument's lessons, each with its `score` and `shows`), it draws those too.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PlayScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private val lessons: Map<String, JsonArray> by lazy {
        File(folder, "play-scores.json").takeIf { it.exists() }?.let { file ->
            ApiJson.parseToJsonElement(file.readText()).jsonObject.mapValues { it.value.jsonArray }
        } ?: emptyMap()
    }

    private fun lesson(
        instrument: String,
        index: Int,
        key: String = "score",
    ): PlaySet? =
        lessons[instrument]
            ?.get(index)
            ?.jsonObject
            ?.getValue(key)
            ?.let { ApiJson.decodeFromJsonElement<PlayScore?>(it) }
            ?.toPlaySet()

    private fun waiting(
        set: PlaySet,
        part: Int = 0,
        heard: Int = 1,
        hint: PlayHint? = null,
        transpose: Int? = null,
    ): @Composable () -> Unit =
        {
            val marks = set.parts.mapIndexed { index, _ -> if (index == part) List(heard) { PlayMark.HEARD } else emptyList() }
            val work = PlayWork(listened = true, marks = marks, part = part, transpose = transpose)
            val snapshot = PlaySnapshot(work, PlayStage.Playing, step = heard, hint = hint)
            StepView(set, snapshot, rememberPlayWords(set), isLeftHanded = false, pitch = { 60.8 })
        }

    /** [beat] beats into a part that keeps time, counted from its first note. */
    private fun timed(
        set: PlaySet,
        part: Int,
        beat: Double,
        isAlong: Boolean = false,
    ): @Composable () -> Unit =
        {
            val own = set.parts[part]
            val beatMs = 60_000.0 / own.tempo
            val made = PlayTimeline.of(own, from = 0, now = 0.0, earlyMs = 200)
            val shift = MusicClock.now() * 1000 - made.firstAt - beat * beatMs
            val move = { times: List<Double> -> times.map { it + shift } }
            val timeline =
                made.copy(
                    clicks = move(made.clicks),
                    endsAt = made.endsAt + shift,
                    opens = move(made.opens),
                    shows = move(made.shows),
                    starts = move(made.starts),
                )
            val now = MusicClock.now() * 1000
            val step = timeline.stepAt(now, timeline.shows)
            val passed = timeline.starts.count { it < now }
            val marks =
                List(passed) {
                    if (isAlong) {
                        PlayMark.ALONG
                    } else if (it % 4 == 2) {
                        PlayMark.MISSED
                    } else {
                        PlayMark.HEARD
                    }
                }
            val work = PlayWork(isAlong, true, set.parts.mapIndexed { index, _ -> if (index == part) marks else emptyList() }, part)
            StepView(
                set,
                PlaySnapshot(work, PlayStage.Playing, step, timeline = timeline),
                rememberPlayWords(set),
                isLeftHanded = false,
            ) { null }
        }

    private fun tuner(
        cents: Int?,
        tuned: Int,
        direction: TuningDirection? = null,
    ): @Composable () -> Unit =
        {
            val set = PlaySets.named("guitar")
            TunerView(
                set.strings.orEmpty(),
                TuningView(cents, tuned, direction, 8.0, List(set.strings.orEmpty().size) { it < tuned }),
                rememberPlayWords(set),
            )
        }

    /** F on a guitar, one finger across six strings, with one sound of its barre missing. */
    private fun barre(guitar: PlaySet): @Composable () -> Unit {
        val frets = listOf(1 to 1, 3 to 3, 3 to 4, 2 to 2, 1 to 1, 1 to 1)
        val midis = listOf(41, 48, 53, 57, 60, 65)
        val presses = frets.zip(midis) { (fret, finger), midi -> Position.Press(fret, finger, midi) }
        val chord = (guitar.parts[2].steps.first() as PlayStep.Chord).copy(position = Position.Neck(presses), midis = midis)
        val part = guitar.parts[2].copy(steps = listOf(chord))
        return waiting(guitar.copy(parts = listOf(part)), heard = 0, hint = PlayHint(60))
    }

    /** A clarinet's open G: every hole open, its thumb's beside the tube. */
    private fun openClarinet(): @Composable () -> Unit {
        val flute = PlaySets.named("flute")
        val holes = (flute.drawing as PlaySet.Drawing.Holes).holes
        val thumb = holes.first().copy(shape = PlayDrawingHolesHolesInner.Shape.HOLE, x = -1.4, y = 0.0)
        val key = holes.last().copy(id = "a-key", x = 0.0, y = -1.2)
        val step = (flute.parts[0].steps.first() as PlayStep.Note).copy(position = Position.Holes(emptyList()))
        val part = flute.parts[0].copy(steps = listOf(step))
        val set = flute.copy(drawing = PlaySet.Drawing.Holes(holes.drop(1).dropLast(1) + thumb + key), parts = listOf(part))
        return waiting(set, heard = 0, hint = PlayHint(null))
    }

    /** A woodwind's hint with only [closed], over a first hole that can be half open. */
    private fun windHint(closed: (List<PlayDrawingHolesHolesInner>) -> List<String>): @Composable () -> Unit {
        val flute = PlaySets.named("flute")
        val holes = (flute.drawing as PlaySet.Drawing.Holes).holes
        val half = holes.first().copy(id = "half", shape = PlayDrawingHolesHolesInner.Shape.HALF)
        val step = (flute.parts[0].steps.first() as PlayStep.Note).copy(position = Position.Holes(closed(holes)))
        val part = flute.parts[0].copy(steps = listOf(step))
        val set = flute.copy(drawing = PlaySet.Drawing.Holes(holes + half), parts = listOf(part))
        return waiting(set, heard = 0, hint = PlayHint(null))
    }

    private fun leftHanded(set: PlaySet): @Composable () -> Unit =
        {
            val snapshot = PlaySnapshot(PlayWork.start(set).copy(part = 2), PlayStage.Paused)
            StepView(set, snapshot, rememberPlayWords(set), isLeftHanded = true) { null }
        }

    private fun result(
        set: PlaySet,
        listened: Boolean = true,
        mark: (part: Int, index: Int) -> PlayMark,
    ): @Composable () -> Unit =
        {
            val marks = set.parts.mapIndexed { part, own -> own.sequence.indices.map { mark(part, it) } }
            PlayedStrips(set, PlayWork(listened = listened, marks = marks).toPlayedSet(set), Modifier.padding(16.dp))
        }

    private fun new(set: PlaySet): @Composable () -> Unit = { Box(Modifier.padding(16.dp)) { NewThing(set) } }

    private val scenes: Map<String, @Composable () -> Unit> by lazy {
        val guitar = PlaySets.named("guitar")
        buildMap {
            PlaySets.names.forEach { name -> put("fixture-$name", waiting(PlaySets.named(name), heard = 0)) }
            put(
                "guitar-chord-help",
                waiting(guitar, part = 2, heard = 0, hint = PlayHint((guitar.parts[2].steps.first() as PlayStep.Chord).midis[3])),
            )
            PlaySets.names.forEach { name -> put("hint-$name", waiting(PlaySets.named(name), heard = 0, hint = PlayHint(null))) }
            put("guitar-left", leftHanded(guitar))
            put("hint-barre", barre(guitar))
            put("hint-clarinet", openClarinet())
            put("hint-half-hole", windHint { holes -> listOf("half") + holes.takeLast(2).map { it.id } })
            put("guitar-beat", timed(PlaySets.named("onTheBeat"), 0, beat = 3.7))
            put("guitar-count-in", timed(PlaySets.named("onTheBeat"), 0, beat = -1.5))
            put("trumpet-count-in", timed(PlaySets.named("trumpet"), 0, beat = -1.5))
            put("trombone-beat", timed(PlaySets.named("trombone"), 0, beat = 1.2))
            put("tuner-wait", tuner(null, 1))
            put("tuner-low", tuner(-34, 1, TuningDirection.Higher))
            put("tuner-high", tuner(34, 1, TuningDirection.Lower))
            put("tuner-right", tuner(3, 2))
            put("hum") { HumView { 0.6f } }
            put(
                "result",
                result(guitar) { part, index ->
                    if (part == 1) {
                        PlayMark.ALONG
                    } else if (index % 5 == 3) {
                        PlayMark.HELPED
                    } else {
                        PlayMark.HEARD
                    }
                },
            )
            put("result-along", result(guitar, listened = false) { _, _ -> PlayMark.ALONG })
            lesson("piano", 14)?.let {
                put(
                    "result-most-lines",
                    result(it) { _, index ->
                        if (index % 7 ==
                            4
                        ) {
                            PlayMark.MISSED
                        } else {
                            PlayMark.HEARD
                        }
                    },
                )
            }
            lesson("violin", 10)?.let {
                put(
                    "result-longest-line",
                    result(it) { _, index ->
                        if (index % 7 ==
                            4
                        ) {
                            PlayMark.MISSED
                        } else {
                            PlayMark.HEARD
                        }
                    },
                )
            }
            put("new-flute", new(PlaySets.named("flute")))
            put("new-voice", new(PlaySets.named("voice")))
            put("new-guitar", new(guitar))
            lessons.keys.forEach { name -> lesson(name, 14)?.let { put("lesson14-$name", waiting(it, part = 1)) } }
            lessons.keys.forEach { name ->
                lesson(name, 20)?.let { put("lesson20-$name", waiting(it, part = it.parts.lastIndex, heard = 3)) }
            }
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone", scenes.keys)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("dark", FEW, dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWithMoreContrast() = capture("contrast", FEW, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDarkWithMoreContrast() = capture("dark-contrast", FEW, dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w320dp-h640dp-xhdpi")
    fun smallPhone() = capture("small", FEW)

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xxhdpi")
    fun phoneOnItsSide() = capture("side", FEW)

    @Test
    @Config(qualifiers = "w568dp-h320dp-land-xhdpi")
    fun smallPhoneOnItsSide() = capture("side-small", FEW)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet", FEW)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("font200", FEW)
    }

    private fun capture(
        size: String,
        names: Collection<String>,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        var shown by mutableStateOf(names.first())

        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface(Modifier.fillMaxSize().testTag("shot"), color = MaterialTheme.colorScheme.background) {
                    // A task's bars take about this much of the window.
                    Box(
                        if (size.startsWith("side")) Modifier.padding(vertical = 72.dp) else Modifier.padding(top = 88.dp, bottom = 84.dp),
                    ) {
                        key(shown) { scenes.getValue(shown)() }
                    }
                }
            }
        }

        names.filter { it in scenes }.forEach { name ->
            shown = name
            compose.waitForIdle()
            val file = File(folder, "play-$size-$name.png").apply { parentFile?.mkdirs() }
            writeRender(file, compose.onNodeWithTag("shot").captureRender().asAndroidBitmap())
        }
    }

    private companion object {
        val FEW =
            setOf(
                "fixture-guitar",
                "fixture-flute",
                "fixture-violin",
                "fixture-piano",
                "fixture-trumpet",
                "fixture-voice",
                "guitar-beat",
                "guitar-chord-help",
                "hint-guitar",
                "hint-trumpet",
                "hint-flute",
                "hint-piano",
                "hint-voice",
                "hint-barre",
                "hint-clarinet",
                "hint-half-hole",
                "guitar-count-in",
                "trumpet-count-in",
                "tuner-low",
                "tuner-wait",
                "result",
                "result-longest-line",
                "new-guitar",
                "hum",
            )
    }
}
