package com.zoonk.android.feature.collection

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.BuddyStatus
import com.zoonk.api.models.MilestoneList
import com.zoonk.api.models.MilestoneWinsPage
import kotlinx.coroutines.launch
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Review screenshots of the collection, its pair sheet and its trophy: `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CollectionScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun newLearnerPhone() = capture("collection-new-phone", NEW, wins = 0)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun newLearnerPhoneDark() = capture("collection-new-phone-dark", NEW, wins = 0)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun returningPhone() = capture("collection-returning-phone", RETURNING, wins = 7)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun returningPhoneDark() = capture("collection-returning-phone-dark", RETURNING, wins = 7)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun returningPhoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("collection-returning-phone-font200", RETURNING, wins = 7)
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun returningLarge() = capture("collection-returning-large", RETURNING, wins = 7)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun newLearnerLargeDark() = capture("collection-new-large-dark", NEW, wins = 0)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun pairSheetPhone() = capture("collection-pair-sheet-phone", RETURNING, wins = 7, open = { previewOf(R.string.buddy_glasses_heart) })

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun countedPairSheetPhoneDark() =
        capture("collection-counted-sheet-phone-dark", RETURNING, wins = 7, open = { previewOf(R.string.buddy_glasses_cat_eye) })

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun monocleSheetPhone() =
        capture("collection-monocle-sheet-phone", RETURNING, wins = 7, open = {
            previewOf(R.string.buddy_glasses_monocle)
        })

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun pairSheetLarge() = capture("collection-pair-sheet-large", RETURNING, wins = 7, open = { previewOf(R.string.buddy_glasses_heart) })

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun trophySheetPhone() =
        capture("collection-trophy-sheet-phone", RETURNING, wins = 7, open = {
            compose.onNodeWithText(appString(R.string.collection_challenge_wins)).tapForRender()
        })

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun trophySheetPhoneDark() =
        capture("collection-trophy-sheet-phone-dark", RETURNING, wins = 7, open = {
            compose.onNodeWithText(appString(R.string.collection_challenge_wins)).tapForRender()
        })

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun trophySheetLarge() =
        capture("collection-trophy-sheet-large", RETURNING, wins = 7, open = {
            compose.onNodeWithText(appString(R.string.collection_challenge_wins)).tapForRender()
        })

    private fun previewOf(name: Int) {
        compose.onNodeWithContentDescription(compose.activity.getString(R.string.collection_preview, appString(name))).tapForRender()
    }

    private fun capture(
        name: String,
        collection: MilestoneList,
        wins: Int,
        open: (() -> Unit)? = null,
    ) {
        val app = AppContainer.preview(compose.activity, account = account(ANA))
        app.scope.launch { app.sessions.restore() }
        repeat(RESTORE_TRIES) {
            shadowOf(Looper.getMainLooper()).idle()
            if (app.sessions.state.value is SessionState.SignedIn) return@repeat
            Thread.sleep(RESTORE_WAIT_MILLIS)
        }
        check(app.sessions.state.value is SessionState.SignedIn)
        compose.setContent {
            remember {
                app.apply {
                    buddy.status.replace(status(wins))
                    this.collection.collection.replace(collection)
                    this.collection.wins.replace(WINS)
                }
            }
            val navigator = rememberAppNavigator()
            ZoonkTheme {
                Surface { CollectionScreen(app, navigator) }
            }
        }
        compose.waitForIdle()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        if (open == null) {
            writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
            return
        }
        open()
        compose.waitForIdle()
        writeRender(file, compose.onNode(isDialog()).captureRender().asAndroidBitmap())
    }

    private companion object {
        const val RESTORE_TRIES = 100
        const val RESTORE_WAIT_MILLIS = 20L
        const val BLOCK = "8c1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f"
        const val CHAPTER = "6a1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f"
        const val GOAL = "7b1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f"

        fun status(wins: Int): BuddyStatus =
            ApiJson.decodeFromString(
                """
                {"belt":{"bpPerLevel":100,"bpToNextLevel":40,"color":"white","isMaxLevel":false,"level":2,"progressInLevel":60,"totalBrainPower":160},
                 "buddy":{"glasses":"round","kind":"zu","name":null,"picked":true},
                 "energy":{"current":64,"state":"awake","studiedToday":true},
                 "firstSteps":null,
                 "collection":{"pairs":4,"wins":$wins},
                 "nextStage":{"belt":"yellow","brainPowerToGo":240,"stage":"young"},
                 "stage":"baby",
                 "thisWeek":{"fixes":0,"newIdeas":3,"reviews":1},
                 "today":null}
                """.trimIndent(),
            )

        private val OFFERED =
            """
            {"glasses":"star","owned":false,"opens":{"kind":"block","blockId":"$BLOCK"}},
            {"glasses":"aviator","owned":false,"opens":{"kind":"today"}},
            {"glasses":"catEye","owned":false,"current":3,"target":7,"opens":{"kind":"today"}},
            {"glasses":"retro","owned":false,"current":18,"target":50,"opens":{"kind":"today"}},
            {"glasses":"monocle","owned":false},
            {"glasses":"diamond","owned":false,"opens":{"kind":"buddy"}},
            {"glasses":"heart","owned":false,"opens":{"kind":"call","chapterId":"$CHAPTER"}},
            {"glasses":"shutter","owned":false,"opens":{"kind":"pronunciation","goalId":"$GOAL"}},
            {"glasses":"hexagon","owned":false,"opens":{"kind":"mindMaps"}},
            {"glasses":"flipUp","owned":false,"opens":{"kind":"mistakes"}}
            """.trimIndent()

        val NEW: MilestoneList by lazy {
            ApiJson.decodeFromString(
                """{"ceremony":null,"next":"diamond","trophy":null,"worn":"round","glasses":[{"glasses":"round","owned":true},$OFFERED]}""",
            )
        }

        /** Lucas: a silver trophy, four pairs, star on. */
        val RETURNING: MilestoneList by lazy {
            ApiJson.decodeFromString(
                """
                {"ceremony":null,"next":"diamond","trophy":{"count":7,"nextAt":25,"tier":"silver"},"worn":"star","glasses":[
                 {"glasses":"round","owned":true},
                 {"glasses":"star","owned":true},
                 {"glasses":"aviator","owned":true},
                 {"glasses":"catEye","owned":false,"current":3,"target":7,"opens":{"kind":"today"}},
                 {"glasses":"retro","owned":false,"current":18,"target":50,"opens":{"kind":"today"}},
                 {"glasses":"monocle","owned":false},
                 {"glasses":"diamond","owned":false,"opens":{"kind":"buddy"}},
                 {"glasses":"heart","owned":false,"opens":{"kind":"call","chapterId":"$CHAPTER"}},
                 {"glasses":"shutter","owned":false,"opens":{"kind":"pronunciation","goalId":"$GOAL"}},
                 {"glasses":"hexagon","owned":true},
                 {"glasses":"flipUp","owned":false,"opens":{"kind":"mistakes"}}]}
                """.trimIndent(),
            )
        }

        val WINS: MilestoneWinsPage by lazy {
            ApiJson.decodeFromString(
                """
                {"nextCursor":"older","wins":[
                 {"id":"01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e51","earnedAt":"2026-12-06T18:00:00Z","kind":"weeklyTrickster","title":"Week 9 · Cell division"},
                 {"id":"01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e52","earnedAt":"2026-11-30T18:00:00Z","kind":"boss","title":"Phase 2 · Genetics"},
                 {"id":"01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e53","earnedAt":"2026-11-29T18:00:00Z","kind":"weeklyTrickster","title":"Week 8 · Inheritance"},
                 {"id":"01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e54","earnedAt":"2026-11-22T18:00:00Z","kind":"weeklyTrickster","title":null},
                 {"id":"01e3c2d3-4b5a-4c7d-8e9f-0a1b2c3d4e55","earnedAt":"2026-11-08T18:00:00Z","kind":null,"title":null}]}
                """.trimIndent(),
            )
        }
    }
}
