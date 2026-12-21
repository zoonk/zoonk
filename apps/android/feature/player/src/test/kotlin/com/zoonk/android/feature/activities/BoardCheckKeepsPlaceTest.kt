package com.zoonk.android.feature.activities

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import com.zoonk.android.R
import com.zoonk.android.feature.activities.music.DeviceDelayStore
import com.zoonk.android.feature.activities.sorting.timelineYearFormat
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.steps.activityRenderers
import com.zoonk.android.ui.components.ReservedRoomKey
import com.zoonk.android.ui.components.WrappedLineKey
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.api.ApiJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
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
        "timeline" to { fields ->
            val format =
                timelineYearFormat(
                    (fields.getValue("start") as JsonPrimitive).content.toLong(),
                    appLocale(),
                    appString(R.string.activities_sorting_year_bce),
                    appString(R.string.activities_sorting_year_ce),
                )
            texts(fields["events"], "label") + texts(fields["events"], "year").map { format(it.toLong()) }
        },
    )

/**
 * A wrong square of a grid shows the right value and its trait where the learner's were, with theirs struck under it in a line
 * every square holds from the start, so the learner's words and their trait trade places with others in the same squares. By
 * template, from the fields and the miss: the values the learner put in and the traits they show.
 */
private val wordsAMissTrades: Map<String, (JsonObject, JsonObject) -> Set<String>> =
    mapOf(
        "combinationGrid" to { fields, missed ->
            val cells = (missed["cells"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }
            val traits = (fields["traits"] as? JsonObject)?.values.orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }
            (cells + traits).toSet()
        },
    )

/** On a phone, a wrong ending stays in its cell, struck through, with the right form under it. */
private val movesOnPurposeOnAPhone: Map<String, (JsonObject) -> Set<String>> =
    mapOf("patternTable" to { fields -> texts(fields["rows"], "answer") + texts(fields["rows"], "form") })

/**
 * At large text a labeled diagram's wrong spot may not hold the struck name and the right one on one line, so that row grows to
 * hold both, as on Apple at the accessibility sizes. Only a wrong row whose right name starts under the struck one may grow,
 * and only by the line that takes and the gap above it, as the row measures them ([WrappedLineKey]): what's under it moves
 * down by as much, and the page grows by as much. Every right row, and everything above the first row that
 * grew, holds still. By template: the label of the list of rows, and the numbers of the rows the miss got wrong.
 */
private val rowsThatWrapAtLargeText: Map<String, Pair<Int, (JsonObject, JsonObject) -> Set<Int>>> =
    mapOf(
        "labeledDiagram" to (
            R.string.activities_sorting_spots_to_label to { fields, missed ->
                val pairs = missed["pairs"] as? JsonObject
                texts(fields["parts"], "label")
                    .mapIndexedNotNull { index, label ->
                        (index + 1).takeIf { (pairs?.get("$it") as? JsonPrimitive)?.content != label }
                    }.toSet()
            }
        ),
    )

/**
 * Misses beyond each fixture's own, by case name: the fixture and the learner's answer. The source comparison's marks need all
 * three entries of its key.
 */
private val moreMisses: Map<String, Pair<String, String>> =
    mapOf(
        "sourceComparison.everyKeyEntry" to ("sourceComparison" to """{"kind":"selection","ids":["p2","p1b"]}"""),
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
        Size("on a narrow phone at 150% text", "w320dp-h690dp-xhdpi", isPhone = true, fontScale = 1.5f),
        Size("on a wide screen", "w1280dp-h800dp-land-xhdpi", isPhone = false),
    )

private class Place(
    val pageId: Int,
    val id: Int,
    val text: String,
    val top: Float,
)

/** A row of a list that may grow, by where it starts and ends on its page, and what a correction wrapped under its answer adds. */
private class Row(
    val top: Float,
    val bottom: Float,
    val wrapped: Float,
)

/** What a page shows: its pieces, where the last thing on it ends, by the page's id (a wide screen can show two), and the rows that may grow. */
private class Pages(
    val places: List<Place>,
    val ends: Map<Int, Float>,
    val rows: List<Row>,
)

/**
 * Main's board sweep (`check-keeps-place.browser.test.tsx`): every board with a renderer, played in the real player with the miss
 * main checks held, keeps every piece of text and every picture that was on its screen in place when the miss is checked. The
 * board draws the right state on what is already there. A tracer checked away from its pause appends the prediction log.
 *
 * Named exceptions, as on main: the process order's steps and the timeline's events move into place on purpose, and a pattern
 * table's last column on a phone puts the right form under a wrong one, and a grid's wrong square shows the right value in the
 * learner's place with theirs struck under it. As on Apple, at large text a labeled diagram's wrong
 * spot that can't hold the struck name and the right one on its line grows to hold both, and only by that. The argument builder, the guitar chord, the molecule builder and the
 * SQL playground keep their right state in Explain, so they hold still like the rest. Match pairs are judged pair by pair, so
 * their check is the last pair's, and they hold still too.
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class BoardCheckKeepsPlaceTest(
    private val case: String,
    private val sizeName: String,
) {
    private val fixture = moreMisses[case]?.first ?: case

    private val template = fixture.substringBefore('.')

    private val readings = ActivityFixtures.missedReadings(fixture)

    private val missed: ActivityAnswer =
        moreMisses[case]?.let { ApiJson.decodeFromString(ActivityAnswer.serializer(), it.second) }
            ?: checkNotNull(ActivityFixtures.missed(fixture))

    /** The list whose wrong rows may grow at this size, and those rows' numbers. */
    private val growingRows: Pair<String, Set<Int>>? by lazy {
        rowsThatWrapAtLargeText[template]?.takeIf { size.fontScale > 1f }?.let { (label, wrong) ->
            val answer = ApiJson.encodeToJsonElement(ActivityAnswer.serializer(), missed) as JsonObject
            rule.activity.getString(label) to wrong(ActivityFixtures.fields(fixture), answer)
        }
    }

    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    private val hasHint get() = readings != null || template == "fillTable"

    private val size get() = sizes.first { it.name == sizeName }

    @Before
    fun atSize() {
        setWindowQualifiers(size.qualifiers)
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
        assumeTrue("$fixture has no board", template in activityRenderers)
        harness.play(listOf(ActivityFixtures.step(fixture, id = fixture)), heldAnswer = LessonAnswer.Activity(missed)) {
            grade = { _, _ ->
                checkResult(
                    false,
                    expected = ActivityFixtures.expected(fixture),
                    feedback = ActivityFixtures.missedCheck(fixture)?.second.takeIf { readings != null },
                ).copy(readings = readings)
            }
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
        val (rowsGrown, growth) = rowGrowth(before.rows, after.rows)

        // What a wrong row grows by pushes down what's under it, and nothing else. What it holds is drawn again to hold both names.
        fun pushedDown(top: Float) =
            before.rows.indices
                .filter { before.rows[it].bottom <= top + 1f }
                .sumOf { growth[it].toDouble() }
                .toFloat()

        fun inAGrownRow(top: Float) =
            before.rows.indices.any {
                growth[it] > 0f && top >= before.rows[it].top - 1f &&
                    top < before.rows[it].bottom
            }
        val moved =
            before.places.mapNotNull { place ->
                val now =
                    after.places.firstOrNull { it.id == place.id } ?: nearest(after.places, before.places, place) ?: return@mapNotNull null
                val shift = now.top - place.top - pushedDown(place.top)
                if (abs(shift) < 1f || place.text in onPurpose || inAGrownRow(place.top)) {
                    null
                } else {
                    "“${place.text.take(48)}” moved ${shift.roundToInt()}dp from ${place.top.roundToInt()}"
                }
            }
        if (fixture == "board.place") {
            val cards = ActivityFixtures.fields(fixture).getValue("cards") as JsonArray
            val labels = texts(cards, "label")
            val lastCard = after.places.filter { it.text in labels }.maxOf { it.top }
            for (reason in texts(cards, "reason")) {
                assertTrue(reason, after.places.any { reason in it.text && it.top > lastCard })
            }
            assertEquals("$case, a miss, $sizeName", emptyList<String>(), moved)
            return
        }
        if (template == "markText") {
            val fields = ActivityFixtures.fields(fixture)
            val excerpt = (fields.getValue("excerpt") as JsonPrimitive).content
            val top = before.places.single { it.text == excerpt }.top
            assertEquals(top, after.places.single { it.text == excerpt }.top, 1f)
            val targets = (fields.getValue("passages") as JsonArray).mapNotNull { (it as JsonObject)["target"] as? JsonObject }
            for (reason in texts(JsonArray(targets), "reason")) {
                assertTrue(reason, after.places.any { reason in it.text && it.top > top })
            }
            assertEquals("$case, a miss, $sizeName", emptyList<String>(), moved)
            return
        }
        val appendedLog =
            if (template == "codeTracer") {
                val label = rule.activity.getString(R.string.activities_code_your_predictions)
                after.places.firstOrNull { it.text == label && before.places.none { place -> place.text == label } }
            } else {
                null
            }
        if (hasHint) {
            assertTrue(before.ends.isNotEmpty())
            assertTrue(after.ends.keys.containsAll(before.ends.keys))
        }
        val grown =
            before.ends.mapNotNull { (page, end) ->
                val now = after.ends[page] ?: return@mapNotNull null
                val change = now - end - growth.sum()
                when {
                    change >= 1f && appendedLog?.pageId == page && appendedLog.top >= end -> null
                    change >= 1f -> "the page grew ${change.roundToInt()}dp"
                    -change >= 1f -> "the page shrank ${(-change).roundToInt()}dp"
                    else -> null
                }
            }
        assertEquals("$case, a miss, $sizeName", emptyList<String>(), rowsGrown + moved + grown)
    }

    /**
     * How much each row of [growingRows]' list grew, and what grew that may not: a right row, or a row that shrank. Without such a
     * list every row is held to its size, as the rest of the board is.
     */
    private fun rowGrowth(
        before: List<Row>,
        after: List<Row>,
    ): Pair<List<String>, List<Float>> {
        val wrong = growingRows?.second.orEmpty()
        val problems = mutableListOf<String>()
        if (growingRows != null && before.size != after.size) problems += "the list had ${before.size} rows and has ${after.size}"
        val growth =
            before.mapIndexed { index, row ->
                val change = after.getOrNull(index)?.let { (it.bottom - it.top) - (row.bottom - row.top) } ?: 0f
                when {
                    abs(change) < 1f -> {
                        0f
                    }

                    change > 0f && index + 1 in wrong && after[index].wrapped > 0f && change <= after[index].wrapped + 1f -> {
                        change
                    }

                    else -> {
                        0f.also {
                            val wrapped = after.getOrNull(index)?.wrapped ?: 0f
                            problems += "row ${index + 1} ${if (change > 0f) "grew" else "shrank"} ${abs(
                                change,
                            ).roundToInt()}dp, with ${wrapped.roundToInt()}dp of wrapped correction"
                        }
                    }
                }
            }
        return problems to growth
    }

    private fun onPurpose(): Set<String> {
        val fields = ActivityFixtures.fields(fixture)
        val always = movesOnPurpose[template]?.invoke(fields).orEmpty()
        val phone = movesOnPurposeOnAPhone[template]?.takeIf { size.isPhone }?.invoke(fields).orEmpty()
        val answer = ApiJson.encodeToJsonElement(ActivityAnswer.serializer(), missed) as JsonObject
        val traded = wordsAMissTrades[template]?.invoke(fields, answer).orEmpty()
        return always + phone + traded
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
        val rows = mutableListOf<Row>()
        val rowList = growingRows?.first

        fun visit(node: SemanticsNode) {
            val page = node.page()
            val words = node.words()
            // The Hint button below the board disappears on check. Measure through the last answer label in both states.
            val board =
                !hasHint ||
                    (node.config.contains(SemanticsProperties.Text) && words != rule.activity.getString(R.string.activities_code_hint))
            if (board && page != null && node.size.height > 0) {
                val scrolled = page.config[SemanticsProperties.VerticalScrollAxisRange].value()
                val bottom = (node.positionInRoot.y - page.positionInRoot.y + scrolled + node.size.height) / density
                ends[page.id] = maxOf(ends[page.id] ?: 0f, bottom)
            }
            // Room held for words a state may show isn't drawn: it counts for the page's size, never as words on the screen.
            if (node.config.contains(ReservedRoomKey)) return
            if (page != null && rowList != null && node.words() == rowList) {
                val scrolled = page.config[SemanticsProperties.VerticalScrollAxisRange].value()
                rows +=
                    node.children.map {
                        val top = (it.positionInRoot.y - page.positionInRoot.y + scrolled) / density
                        Row(top, top + it.size.height / density, it.config.getOrNull(WrappedLineKey)?.invoke() ?: 0f)
                    }
            }
            // Unclipped, so a piece the page scrolled partly out of view still says where it sits. A box that names the
            // words drawn inside it (a chip) is placed by those words.
            if (page != null && !words.isNullOrBlank() && node.size.height > 0 && !node.saysInside(words)) {
                val scrolled = page.config[SemanticsProperties.VerticalScrollAxisRange].value()
                val top = node.positionInRoot.y - page.positionInRoot.y + scrolled
                places += Place(page.id, node.id, words, top / density)
            }
            node.children.forEach(::visit)
        }
        visit(root)
        return Pages(places, ends, rows)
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
            (ActivityFixtures.names.filter { ActivityFixtures.missed(it) != null } + moreMisses.keys)
                .sorted()
                .flatMap { name -> sizes.map { arrayOf(name, it.name) } }
    }
}
