package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryBeat
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.feature.story.StoryHost
import com.zoonk.android.feature.story.StoryTask
import com.zoonk.android.feature.story.UpNextStory
import com.zoonk.android.feature.story.queue
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Up next as a story's last screen, written only on demand:
 * `./gradlew :feature:today:testDebugUnitTest --tests '*StoryUpNextScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 * Held by the free cap with the contract's free step, and ready with the test-out row for this chapter and the next.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StoryUpNextScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun held() = capture("held", held = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun heldDark() = capture("held-dark", held = true)

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun heldLargeText() = capture("held-font200", held = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun testOutThisChapter() = capture("test-out-this-chapter", offer = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun testOutNextChapter() = capture("test-out-next-chapter", offer = false)

    /** English labels fit one row at twice the font size; longer ones, as German's, put Start on a row of its own. */
    @Test
    @Config(qualifiers = "en-w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun testOutNextChapterLargeText() = capture("test-out-next-chapter-font200", verifyRow = true)

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun storyActionsShareARow() = capture("story-next-phone", verifyRow = true, showMenu = true)

    @Test
    @Config(qualifiers = "w390dp-h850dp-night-xxhdpi", fontScale = 2f)
    fun storyActionsShareARowAtLargeText() = capture("story-next-phone-dark-font200", verifyRow = true)

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun mistakesPractice() = capture("mistakes-up-next-phone", verifyRow = true, mistakes = true)

    @Test
    @Config(qualifiers = "w390dp-h850dp-night-xxhdpi", fontScale = 2f)
    fun mistakesPracticeAtLargeText() = capture("mistakes-up-next-phone-dark-font200", verifyRow = true, mistakes = true)

    /** A narrow goal's next lesson says what it settles in the learner's question, in place of what it teaches. */
    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun narrowGoal() = capture("narrow-goal-up-next-phone", narrow = true)

    @Test
    @Config(qualifiers = "w390dp-h850dp-night-xxhdpi")
    fun narrowGoalDark() = capture("narrow-goal-up-next-phone-dark", narrow = true)

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun narrowGoalLargeText() = capture("narrow-goal-up-next-phone-font200", narrow = true)

    private fun capture(
        name: String,
        held: Boolean = false,
        offer: Boolean = false,
        verifyRow: Boolean = false,
        mistakes: Boolean = false,
        narrow: Boolean = false,
        showMenu: Boolean = false,
    ) {
        val app = AppContainer.preview(compose.activity)
        val completion = completion(held, offer, mistakes, narrow)
        compose.setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                if (mistakes) {
                    CompositionLocalProvider(LocalStoryHost provides StoryHost(upNext = { StoryUpNext(it, app, navigator) })) {
                        Story(
                            beats = listOf(StoryBeat.Done("done", StoryTask.Learn, 30, correct = 3, total = 3)),
                            live = true,
                            onClose = {},
                            navigate = navigator::open,
                            queue = completion.queue,
                        )
                    }
                } else {
                    StoryUpNext(
                        UpNextStory(
                            completion.queue,
                            StoryEnd(arrives = false, back = {}, total = 4, position = 3, onClose = {}),
                            extra = null,
                        ),
                        app,
                        navigator,
                    )
                }
            }
        }
        if (mistakes) {
            compose.onNodeWithText(appString(R.string.session_next_continue)).tapForRender()
            compose.onNodeWithText(appPlural(R.plurals.session_block_fix_mistakes, 3, 3)).assertIsDisplayed()
            compose.onNodeWithContentDescription(appString(R.string.navigation_back)).tapForRender()
            compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
            compose.onNodeWithText(appString(R.string.session_next_continue)).tapForRender()
        }
        compose.waitForIdle()
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
        if (verifyRow) compose.assertUpNextActionsInOneRow()
        if (showMenu) {
            val title =
                requireNotNull(
                    completion.queue.shownNext
                        ?.block
                        ?.title,
                )
            compose.onNodeWithContentDescription(appString(R.string.today_step_more_options, title)).tapForRender()
            val menu = compose.captureScreenRender().asAndroidBitmap()
            writeRender(File(folder, "$name-menu.png"), menu)
        }
    }

    private fun completion(
        held: Boolean,
        offer: Boolean,
        mistakes: Boolean,
        narrow: Boolean,
    ): StudyBlockCompletion {
        val blocks =
            listOf(
                if (narrow) {
                    lesson(
                        0,
                        "What ferritin measures",
                        "completed",
                        CHAPTER,
                    )
                } else {
                    lesson(0, "What a cell is", "completed", CHAPTER)
                },
                if (narrow) {
                    JsonObject(
                        lesson(1, "Ferritin when inflammation is high", "pending", NEXT_CHAPTER) +
                            mapOf(
                                "canDo" to JsonPrimitive("Read a ferritin result when inflammation is high"),
                                "goalConnection" to
                                    JsonPrimitive(
                                        "Ferritin is how you tell iron deficiency apart in heart failure, where inflammation raises it.",
                                    ),
                            ),
                    )
                } else if (mistakes) {
                    fixture(
                        "study-block",
                        "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d41",
                        "position" to 1,
                        "kind" to "practice",
                        "screen" to "mistakesPractice",
                        "questions" to 3,
                        "estimatedMinutes" to 5,
                    )
                } else {
                    lesson(1, "Inside the nucleus", "pending", if (offer) CHAPTER else NEXT_CHAPTER)
                },
                block(2, "review", if (narrow) "Review: iron studies" else "Review: cells", 8),
            )
        val next =
            buildJsonObject {
                put("block", blocks[1])
                put("opensInPlayer", !mistakes)
                put(
                    "target",
                    buildJsonObject {
                        put("blockId", blocks[1]["id"]!!)
                        put("kind", "block")
                    },
                )
                if (held) put("availability", HOLD)
            }
        return decodeFixture(
            "study-block-completion",
            "blocks" to JsonArray(blocks),
            "next" to next,
            "goalId" to GOAL,
            "finishedChapterId" to CHAPTER,
            "alternativePosition" to if (held) 2 else null,
            "held" to if (held) HOLD else null,
            "testOutOffer" to
                if (offer) {
                    buildJsonObject {
                        put("chapterId", CHAPTER)
                        put("chapterTitle", "Cells")
                        put("goalId", GOAL)
                        put("lessonsLeft", 4)
                    }
                } else {
                    null
                },
        )
    }

    private fun lesson(
        position: Int,
        title: String,
        status: String,
        chapter: String,
    ): JsonObject =
        fixture(
            "study-block",
            "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d${40 + position}",
            "position" to position,
            "kind" to "learn",
            "screen" to "lesson",
            "status" to status,
            "title" to title,
            "lessonId" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d${60 + position}",
            "chapterId" to chapter,
            "canTestOut" to true,
            "estimatedMinutes" to 6,
        )

    private fun block(
        position: Int,
        kind: String,
        title: String,
        minutes: Int,
    ): JsonObject =
        fixture(
            "study-block",
            "id" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d${40 + position}",
            "position" to position,
            "kind" to kind,
            "title" to title,
            "estimatedMinutes" to minutes,
            "questions" to 10,
        )

    private companion object {
        val HOLD =
            buildJsonObject {
                put("status", "limitReached")
                put(
                    "limit",
                    buildJsonObject {
                        put("availableAt", "2026-12-03T00:00:00.000Z")
                        put("limit", 3)
                        put("period", "day")
                        put("resource", "lessonStart")
                        put("tier", "free")
                    },
                )
            }
        const val GOAL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01"
        const val CHAPTER = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a11"
        const val NEXT_CHAPTER = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a12"
    }
}
