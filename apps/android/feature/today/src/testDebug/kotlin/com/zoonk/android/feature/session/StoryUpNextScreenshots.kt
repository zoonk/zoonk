package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.feature.story.UpNextStory
import com.zoonk.android.feature.story.queue
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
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

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun testOutNextChapterLargeText() = capture("test-out-next-chapter-font200", offer = false)

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun storyActionsShareARow() = capture("story-next-phone", verifyRow = true)

    @Test
    @Config(qualifiers = "w390dp-h850dp-night-xxhdpi", fontScale = 2f)
    fun storyActionsShareARowAtLargeText() = capture("story-next-phone-dark-font200", verifyRow = true)

    private fun capture(
        name: String,
        held: Boolean = false,
        offer: Boolean = false,
        verifyRow: Boolean = false,
    ) {
        val app = AppContainer.preview(compose.activity)
        val completion = completion(held, offer)
        compose.setContent {
            ZoonkTheme {
                StoryUpNext(
                    UpNextStory(
                        completion.queue,
                        StoryEnd(arrives = false, back = {}, total = 4, position = 3, onClose = {}),
                        extra = null,
                    ),
                    app,
                    rememberAppNavigator(),
                )
            }
        }
        compose.waitForIdle()
        val bitmap =
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
        if (verifyRow) compose.assertUpNextActionsInOneRow()
    }

    private fun completion(
        held: Boolean,
        offer: Boolean,
    ): StudyBlockCompletion {
        val blocks =
            listOf(
                lesson(0, "What a cell is", "completed", CHAPTER),
                lesson(1, "Inside the nucleus", "pending", if (offer) CHAPTER else NEXT_CHAPTER),
                block(2, "review", "Review: cells", 8),
            )
        val next =
            buildJsonObject {
                put("block", blocks[1])
                put("opensInPlayer", true)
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
