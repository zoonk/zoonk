package com.zoonk.android.feature.activities

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import com.zoonk.android.feature.activities.music.DeviceDelayStore
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.steps.activityRenderers
import com.zoonk.android.ui.components.ReservedRoomKey
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.GraphicsMode
import kotlin.math.abs
import kotlin.math.roundToInt

/** The places where a check moves text on purpose, by the fixture's own words. Everything else on the screen holds still. */
private val movesOnPurpose: Map<String, (JsonObject) -> Set<String>> =
    mapOf(
        // The steps slide into the right order, in a list that keeps its size.
        "processOrder" to { fields -> texts(fields["steps"], "text") },
        // The events land on their real dates on the line, which keeps its size.
        "timeline" to { fields -> texts(fields["events"], "label") },
    )

/** On a phone, a wrong ending stays in its cell, struck through, with the right form under it. */
private val movesOnPurposeOnAPhone: Map<String, (JsonObject) -> Set<String>> =
    mapOf("patternTable" to { fields -> texts(fields["rows"], "answer") + texts(fields["rows"], "form") })

/**
 * At 200% text a labeled diagram's wrong spot can't hold the struck name and the right one on one line, so its row grows to
 * hold both, as on Apple at the accessibility sizes: the spots under it move down and the board grows below what's above it.
 */
private val growsAtLargeText: Map<String, (JsonObject) -> Set<String>> =
    mapOf(
        "labeledDiagram" to { fields ->
            texts(fields["parts"], "label") + (1..(fields["parts"] as? JsonArray).orEmpty().size).map { "$it" }
        },
    )

private fun texts(
    list: JsonElement?,
    key: String,
): Set<String> =
    (list as? JsonArray)
        .orEmpty()
        .mapNotNull { ((it as? JsonObject)?.get(key) as? JsonPrimitive)?.content }
        .toSet()

private class Size(
    val name: String,
    val qualifiers: String,
    val isPhone: Boolean,
    val fontScale: Float = 1f,
)

private val sizes =
    listOf(
        Size("on a phone", "w411dp-h891dp-xxhdpi", isPhone = true),
        Size("on a phone at 200% text", "w411dp-h891dp-xxhdpi", isPhone = true, fontScale = 2f),
        Size("on a wide screen", "w1280dp-h800dp-land-xhdpi", isPhone = false),
    )

private class Place(
    val id: Int,
    val text: String,
    val top: Float,
)

/** What a page shows: its pieces, and where the last thing on it ends, by the page's id (a wide screen can show two). */
private class Pages(
    val places: List<Place>,
    val ends: Map<Int, Float>,
)

/**
 * Main's board sweep (`check-keeps-place.browser.test.tsx`): every board with a renderer, played in the real player with the miss
 * main checks held, keeps every piece of text and every picture that was on its screen in place when the miss is checked. The
 * board draws the right state on what is already there; the words a check adds go to the bar or to Explain.
 *
 * Named exceptions, as on main: the process order's steps and the timeline's events move into place on purpose, and a pattern
 * table's last column on a phone puts the right form under a wrong one. As on Apple, at 200% text a labeled diagram's wrong
 * spots grow to hold the struck name and the right one. The argument builder, the guitar chord, the molecule builder and the
 * SQL playground keep their right state in Explain, so they hold still like the rest. Match pairs are judged pair by pair, so
 * their check is the last pair's, and they hold still too.
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class BoardCheckKeepsPlaceTest(
    private val fixture: String,
    private val sizeName: String,
) {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    private val size get() = sizes.first { it.name == sizeName }

    @Before
    fun atSize() {
        RuntimeEnvironment.setQualifiers(size.qualifiers)
        RuntimeEnvironment.setFontScale(size.fontScale)
    }

    /** The rhythm tapper's sound set-up stored as skipped, as it is for a learner who skipped it, so its board shows. */
    @Before
    fun skipTheSoundSetUp() {
        RuntimeEnvironment
            .getApplication()
            .getSharedPreferences(DeviceDelayStore.FILE, Context.MODE_PRIVATE)
            .edit()
            .putString(DeviceDelayStore.KEY, "skipped")
            .commit()
    }

    @Test
    fun aMissedCheckKeepsWhatWasOnTheScreenInPlace() {
        assumeTrue("$fixture has no board", fixture.substringBefore('.') in activityRenderers)
        val missed = checkNotNull(ActivityFixtures.missed(fixture))
        harness.play(listOf(ActivityFixtures.step(fixture, id = fixture)), heldAnswer = LessonAnswer.Activity(missed)) {
            grade = { _, _ -> checkResult(false, expected = ActivityFixtures.expected(fixture)) }
        }
        val before = settledPages()

        rule.runOnIdle { harness.viewModel.check() }
        rule.waitUntil {
            harness.viewModel.state.value
                ?.results
                ?.containsKey(fixture) == true
        }
        val after = settledPages()

        val onPurpose = onPurpose()
        val moved =
            before.places.mapNotNull { place ->
                val now =
                    after.places.firstOrNull { it.id == place.id } ?: nearest(after.places, before.places, place) ?: return@mapNotNull null
                val shift = now.top - place.top
                if (abs(shift) < 1f || place.text in onPurpose) {
                    null
                } else {
                    "“${place.text.take(48)}” moved ${shift.roundToInt()}dp from ${place.top.roundToInt()}"
                }
            }
        // Words a check adds go to the bar or to Explain, and what it takes away keeps its room, so the board keeps its size.
        val grows = size.fontScale > 1f && fixture.substringBefore('.') in growsAtLargeText
        val grown =
            before.ends.filterKeys { !grows }.mapNotNull { (page, end) ->
                val now = after.ends[page] ?: return@mapNotNull null
                when {
                    now - end >= 1f -> "the page grew ${(now - end).roundToInt()}dp"
                    end - now >= 1f -> "the page shrank ${(end - now).roundToInt()}dp"
                    else -> null
                }
            }
        assertEquals("$fixture, a miss, $sizeName", emptyList<String>(), moved + grown)
    }

    private fun onPurpose(): Set<String> {
        val template = fixture.substringBefore('.')
        val fields = ActivityFixtures.fields(fixture)
        val always = movesOnPurpose[template]?.invoke(fields).orEmpty()
        val phone = movesOnPurposeOnAPhone[template]?.takeIf { size.isPhone }?.invoke(fields).orEmpty()
        val large = growsAtLargeText[template]?.takeIf { size.fontScale > 1f }?.invoke(fields).orEmpty()
        return always + phone + large
    }

    /** A piece Compose drew again is the same piece: the nearest new one with the same words. */
    private fun nearest(
        after: List<Place>,
        before: List<Place>,
        place: Place,
    ): Place? {
        val kept = before.map { it.id }.toSet()
        return after.filter { it.text == place.text && it.id !in kept }.minByOrNull { abs(it.top - place.top) }
    }

    /** Waits for every animation to end, then reads where each piece sits on its page. */
    private fun settledPages(): Pages {
        rule.mainClock.advanceTimeBy(SETTLE)
        rule.waitForIdle()
        var last = pages()
        repeat(SETTLE_TRIES) {
            rule.mainClock.advanceTimeBy(SETTLE)
            rule.waitForIdle()
            val next = pages()
            if (next.places.map { it.text to it.top } == last.places.map { it.text to it.top } && next.ends == last.ends) return next
            last = next
        }
        return last
    }

    /**
     * Every piece of text and picture on the lesson's page, with where it sits on that page. A place on the page, not on the
     * screen: as the bar grows into its verdict the player scrolls the page by as much, so the answer stays above it.
     */
    private fun pages(): Pages {
        val density = rule.activity.resources.displayMetrics.density
        val root = rule.onRoot(useUnmergedTree = true).fetchSemanticsNode()
        val places = mutableListOf<Place>()
        val ends = mutableMapOf<Int, Float>()

        fun visit(node: SemanticsNode) {
            val page = node.page()
            val words = node.words()
            if (page != null && node.size.height > 0) {
                val scrolled = page.config[SemanticsProperties.VerticalScrollAxisRange].value()
                val bottom = (node.positionInRoot.y - page.positionInRoot.y + scrolled + node.size.height) / density
                ends[page.id] = maxOf(ends[page.id] ?: 0f, bottom)
            }
            // Room held for words a state may show isn't drawn: it counts for the page's size, never as words on the screen.
            if (node.config.contains(ReservedRoomKey)) return
            // Unclipped, so a piece the page scrolled partly out of view still says where it sits. A box that names the
            // words drawn inside it (a chip) is placed by those words.
            if (page != null && !words.isNullOrBlank() && node.size.height > 0 && !node.saysInside(words)) {
                val scrolled = page.config[SemanticsProperties.VerticalScrollAxisRange].value()
                val top = node.positionInRoot.y - page.positionInRoot.y + scrolled
                places += Place(node.id, words, top / density)
            }
            node.children.forEach(::visit)
        }
        visit(root)
        return Pages(places, ends)
    }

    private fun SemanticsNode.words(): String? =
        (
            config.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text }
                ?: config.getOrNull(SemanticsProperties.ContentDescription)?.joinToString(" ")
        )?.trim()

    private fun SemanticsNode.saysInside(words: String): Boolean = children.any { it.words() == words || it.saysInside(words) }

    /** The lesson's page a piece scrolls with; the bars outside it aren't the board's. */
    private fun SemanticsNode.page(): SemanticsNode? {
        var node: SemanticsNode? = parent
        while (node != null) {
            if (node.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange) != null) return node
            node = node.parent
        }
        return null
    }

    companion object {
        private const val SETTLE = 1000L
        private const val SETTLE_TRIES = 6

        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}, {1}")
        fun cases(): List<Array<String>> =
            ActivityFixtures.names
                .filter { ActivityFixtures.missed(it) != null }
                .sorted()
                .flatMap { name -> sizes.map { arrayOf(name, it.name) } }
    }
}
