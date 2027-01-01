package com.zoonk.android.app

import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.window.layout.FoldingFeature
import androidx.window.testing.layout.FoldingFeature
import androidx.window.testing.layout.TestWindowLayoutInfo
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.MainActivity
import com.zoonk.android.data.SignInResult
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.float
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowLooper
import java.io.File
import java.nio.ByteBuffer
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeSource

/** One picture of the running app: a page's path, then the texts to tap (`Notes=words` types them in that field), each drawn once it settles. */
class Screen(
    val name: String,
    val path: String,
    val taps: List<String>,
    val look: String,
    val qualifiers: String,
    val fontScale: Float,
    val isBook: Boolean,
)

/**
 * Pictures of any page of the real app on the JVM, against the local API: `pnpm android:capture` writes what to draw and runs it.
 * The whole activity draws with its live stores, so a page needs no code of its own here.
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AppScreenshots(
    @Suppress("unused") private val title: String,
    private val screen: Screen,
) {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app get() = (RuntimeEnvironment.getApplication() as ZoonkApplication).container

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Test
    fun draws() {
        readyNativePictures()
        setWindowQualifiers(screen.qualifiers)
        RuntimeEnvironment.setFontScale(screen.fontScale)
        requested["token"]?.jsonPrimitive?.contentOrNull?.let { token ->
            var signedIn: SignInResult? = null
            app.scope.launch { signedIn = app.sessions.signIn { token } }
            wait("The sign-in") { signedIn != null }
            check(signedIn == SignInResult.SignedIn) { "The local API refused the learner: $signedIn" }
        }

        val url = "https://www.zoonk.com${screen.path}"
        checkNotNull(AppLink.parse(url)) { "The app opens no page at ${screen.path}: name one of main's paths" }
        val link = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        val activity = Robolectric.buildActivity(MainActivity::class.java, link).setup().get()

        if (screen.isBook) {
            compose.waitForIdle()
            val fold = FoldingFeature(activity, state = FoldingFeature.State.FLAT, orientation = FoldingFeature.Orientation.VERTICAL)
            folds.overrideWindowLayoutInfo(TestWindowLayoutInfo(listOf(fold)))
        }

        settle()
        write("${screen.name}-${screen.look}", taps = 0)

        screen.taps.forEachIndexed { index, tap ->
            act(tap)
            settle()
            write("${screen.name}-${index + 1}-${screen.look}", taps = index + 1)
        }
    }

    /** The JVM crashes when its first pictures decode at once, unless one call has set up Android's native code: https://github.com/robolectric/robolectric/issues/12044 */
    private fun readyNativePictures() =
        Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888).copyPixelsToBuffer(ByteBuffer.allocate(Int.SIZE_BYTES))

    private fun act(tap: String) {
        if ('=' in tap) {
            val (label, words) = tap.split('=', limit = 2)
            find(hasSetTextAction() and says(label), label).performTextInput(words)
            // What waits for a pause in typing, such as a search, waits on Compose's clock, which stands still.
            compose.waitForIdle()
            compose.mainClock.advanceTimeBy(TYPING_PAUSE.inWholeMilliseconds)
        } else {
            find(hasClickAction() and says(tap), tap).tapForRender()
        }
    }

    /** The first match, scrolled into view: a list draws only the rows near the ones it shows. */
    private fun find(
        target: SemanticsMatcher,
        said: String,
    ): SemanticsNodeInteraction {
        val lists = compose.onAllNodes(hasScrollToNodeAction())
        for (index in lists.fetchSemanticsNodes().indices) {
            if (isShown(target)) break
            try {
                lists[index].performScrollToNode(target)
            } catch (_: AssertionError) {
                // Another list holds it, or none does, which the check below says.
            }
        }
        check(isShown(target)) { "Nothing here says “$said”. On the screen: ${texts().distinct()}" }
        val found = compose.onAllNodes(target).onFirst()
        val scrolls = generateSequence(found.fetchSemanticsNode().parent) { it.parent }.any { SemanticsActions.ScrollBy in it.config }
        return if (scrolls) found.performScrollTo() else found
    }

    private fun isShown(target: SemanticsMatcher) = compose.onAllNodes(target).fetchSemanticsNodes().isNotEmpty()

    private fun says(text: String) =
        SemanticsMatcher("says “$text”") { node -> node.words().any { it == text } || node.words().joinToString(" ") == text }

    /** Waits until nothing loads and the words on the screen, with their places, stay the same for a moment. */
    private fun settle() {
        var last: List<String>? = null
        var since = TimeSource.Monotonic.markNow()
        val started = since
        while (since.elapsedNow() < STILL_FOR) {
            turn()
            val now = compose.onAllNodes(isRoot()).fetchSemanticsNodes().flatMap { it.places() }
            if (now != last || (isLoading() && started.elapsedNow() < LOADED_WITHIN)) since = TimeSource.Monotonic.markNow()
            last = now
            check(started.elapsedNow() < SETTLED_WITHIN) { "${screen.path} never held still. On the screen: ${texts().distinct()}" }
        }
    }

    private fun isLoading() =
        app.api.http.dispatcher
            .runningCallsCount() > 0 || showsProgress()

    private fun showsProgress() =
        compose
            .onAllNodes(SemanticsMatcher.expectValue(SemanticsProperties.ProgressBarRangeInfo, ProgressBarRangeInfo.Indeterminate))
            .fetchSemanticsNodes()
            .isNotEmpty()

    private fun texts() =
        compose
            .onAllNodes(isRoot())
            .fetchSemanticsNodes()
            .flatMap { it.withChildren() }
            .flatMap { it.words() }

    private fun wait(
        what: String,
        done: () -> Boolean,
    ) {
        val started = TimeSource.Monotonic.markNow()
        while (!done()) {
            turn()
            check(started.elapsedNow() < SETTLED_WITHIN) { "$what never ended: is the local API running (`pnpm dev main api`)?" }
        }
    }

    /** Requests answer on real threads, and what follows them waits for the main looper. */
    private fun turn() {
        Thread.sleep(TURN.inWholeMilliseconds)
        ShadowLooper.idleMainLooper()
        compose.waitForIdle()
    }

    private fun write(
        name: String,
        taps: Int,
    ) {
        val file = File(folder, "$name.png")
        val scenario = (listOf(screen.path) + screen.taps.take(taps)).joinToString(" > ")
        writeRender(file, compose.captureScreenRender(scenario, showsFailure = true).asAndroidBitmap())
        println("Screenshot ${file.path}")
    }

    companion object {
        private val TURN = 50.milliseconds
        private val TYPING_PAUSE = 1.seconds
        private val STILL_FOR = 1.seconds
        private val LOADED_WITHIN = 20.seconds
        private val SETTLED_WITHIN = 45.seconds

        /** What `pnpm android:capture` asked for. */
        private val requested: JsonObject =
            checkNotNull(AppScreenshots::class.java.classLoader?.getResourceAsStream("zoonk-screens.json")) {
                "Run `pnpm android:capture`, which says what to draw"
            }.use { Json.parseToJsonElement(it.reader().readText()).jsonObject }

        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun screens(): List<Array<Any>> =
            requested.getValue("screens").jsonArray.map { item ->
                val screen = item.jsonObject
                val text = { key: String -> screen.getValue(key).jsonPrimitive.content }
                arrayOf(
                    "${text("name")}-${text("look")}",
                    Screen(
                        name = text("name"),
                        path = text("path"),
                        taps = screen.getValue("taps").jsonArray.map { it.jsonPrimitive.content },
                        look = text("look"),
                        qualifiers = text("qualifiers"),
                        fontScale = screen.getValue("fontScale").jsonPrimitive.float,
                        isBook = screen.getValue("isBook").jsonPrimitive.boolean,
                    ),
                )
            }
    }
}

private fun SemanticsNode.withChildren(): List<SemanticsNode> = listOf(this) + children.flatMap { it.withChildren() }

private fun SemanticsNode.words(): List<String> =
    config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } +
        config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()

private fun SemanticsNode.places(): List<String> = withChildren().map { "${it.words()} ${it.boundsInRoot}" }
