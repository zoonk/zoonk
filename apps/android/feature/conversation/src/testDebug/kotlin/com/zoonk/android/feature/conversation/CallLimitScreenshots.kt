package com.zoonk.android.feature.conversation

import android.Manifest
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.livecall.LiveCallFailure
import com.zoonk.android.feature.speaking.SpeakingHub
import com.zoonk.android.feature.speaking.SpeakingRead
import com.zoonk.android.feature.speaking.speakingPaper
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CallHistory
import com.zoonk.api.models.CallPreparation
import com.zoonk.api.models.CallTime
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguagePracticeCall
import com.zoonk.api.models.PastCall
import com.zoonk.api.models.PersonalCall
import com.zoonk.api.models.UnitCall
import com.zoonk.api.models.UnitCalls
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
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import kotlin.time.toKotlinInstant

/**
 * Review screenshots of Speaking, previews and calls at a limit, before and after its day
 * comes: `./gradlew :feature:conversation:testDebugUnitTest --tests '*CallLimitScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CallLimitScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = PHONE)
    fun phone() = shots("phone")

    @Test
    @Config(qualifiers = PHONE)
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        shots("phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun dark() = shots("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = shots("medium-contrast", contrast = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = shots("book", folded = true)

    @Test
    @Config(qualifiers = TABLET)
    fun tablet() = shots("tablet")

    /** A test sets its content once, so each state is shown by swapping what that content draws. */
    private var shown by mutableStateOf<Pair<String, @Composable () -> Unit>>("" to {})

    private fun shots(
        size: String,
        dark: Boolean = false,
        contrast: Boolean = false,
        folded: Boolean = false,
    ) {
        compose.setContent { ZoonkTheme(darkTheme = dark, moreContrast = contrast) { key(shown.first) { shown.second() } } }
        if (folded) compose.unfoldBook(folds)
        hub("speaking-hub-$size")
        if (size == "phone") {
            hub("speaking-paused-loaded-$size", task = "1")
            hub("speaking-paused-missing-$size", task = "3")
        }
        if (size == "phone-font200") hub("speaking-history-$size", history = true)
        preview("call-choose-$size", practiceCall(), choose = true)
        preview("call-prepare-$size", practiceCall(), unwritten = true)
        preview("practice-call-sheet-$size", practiceCall())
        if (size == "phone" || size == "phone-font200" || size == "book") {
            preview("call-mic-denied-$size", practiceCall(), micRetry = false)
            preview("call-mic-retry-$size", practiceCall(), micRetry = true)
            val premium = practiceCall().copy(defaultMinutes = 5)
            preview("practice-plus-$size", premium)
        }
        val exam = ConversationHarness()
        exam.api.preview =
            exam.api.preview.copy(
                intro = null,
                previewId = null,
                title = "DELE B2",
                topics = listOf("Valorar propuestas"),
                activity = "weighProposals",
            )
        val source = CallPreparation(kind = CallPreparation.Kind.EXAM_SPEAKING, goalId = UUID.randomUUID(), task = "1")
        val model = CallPageModel(source, exam.store)
        screen("exam-prepare-$size") {
            CallPageContent(model, exam.exits) { _, _, _ -> error("A preview opens no call") }
        }
        exam.api.stored = examConversation(exam.id, "null").copy(status = LanguageConversation.Status.READY)
        screen("exam-intro-$size") { exam.Conversation() }
        if (size == "phone") {
            val locked = ConversationHarness()
            locked.api.stored = exam.api.stored.copy(id = locked.id, locked = true)
            screen("exam-locked-$size") { locked.Conversation() }
        }
        preview("practice-call-sheet-free-limit-$size", practiceCall(limit = limit("free", later)))
        preview("practice-call-sheet-guest-limit-$size", practiceCall(limit = """{"availableAt":null,"period":"total","tier":"guest"}"""))
        preview("practice-call-sheet-lifted-$size", practiceCall(limit = limit("free", Instant.now().minusSeconds(60))))
        screen("call-problem-limit-$size") { Problem(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, later)) }
        screen(
            "call-problem-lifted-$size",
        ) { Problem(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, Instant.now().minusSeconds(60))) }
        screen("dropped-call-limit-$size") { Dropped(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, later)) }
        screen(
            "dropped-call-lifted-$size",
        ) { Dropped(Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, Instant.now().minusSeconds(60))) }
    }

    private val later = Instant.now().plus(9, ChronoUnit.DAYS)

    private fun hub(
        name: String,
        history: Boolean = false,
        task: String? = null,
    ) {
        val current = UnitCall(UUID.randomUUID(), "Lucía", "Waiter", "Order breakfast at a café in Madrid.", "At the café")
        val seconds = if (task == null) 420L else 600L
        val calls =
            UnitCalls(
                call = practiceCall().copy(paused = task != null),
                current = current,
                earlier = listOf("On the bus", "Meeting friends").map { UnitCall(UUID.randomUUID(), null, null, null, it) },
                goalId = UUID.randomUUID(),
                hasPaper = task != null,
                mock = null,
                personal = PersonalCall(UUID.randomUUID(), "Pick up a package"),
                time = CallTime(600, CallTime.Period.DAY, Instant.now().plus(1, ChronoUnit.DAYS).toKotlinInstant(), seconds),
            )
        val past =
            PastCall(
                atLevel = null,
                bandHigh = null,
                bandLow = null,
                character = "Lucía",
                conversationId = UUID.randomUUID(),
                endedAt = kotlin.time.Instant.parse("2026-03-24T12:00:00Z"),
                goals = 3,
                level = "A2",
                met = 2,
                rated = null,
                stars = 2,
                title = "Order at the café",
            )
        val page =
            CallHistory(
                listOf(past, past.copy(conversationId = UUID.randomUUID(), title = "Ask for directions", character = "Pedro")),
                null,
            )
        val paper = if (task == null) LoadState.Idle else LoadState.Loaded(SpeakingRead.Paper(speakingPaper()))
        screen(name) {
            SpeakingHub(
                calls,
                LoadState.Loaded(page),
                {},
                {},
                {},
                { true },
                route = AppRoute.Speaking(task = task, history = history),
                paper = paper,
            ) {}
        }
    }

    private fun preview(
        name: String,
        call: LanguagePracticeCall,
        choose: Boolean = false,
        unwritten: Boolean = false,
        micRetry: Boolean? = null,
    ) {
        val harness = ConversationHarness()
        val page = harness.api.preview
        harness.api.preview =
            page.copy(
                call = call,
                intro = page.intro.takeUnless { choose || unwritten },
                topics = listOf("Ask for a coffee", "Ask the price"),
            )
        val model =
            if (choose) {
                CallPageModel(CallPreparation(kind = CallPreparation.Kind.PERSONAL, goalId = UUID.randomUUID()), harness.store)
            } else {
                previewModel(harness.store)
            }
        screen(name, prepare = {
            if (micRetry != null) {
                shadowOf(compose.activity.application).denyPermissions(Manifest.permission.RECORD_AUDIO)
                compose.onNodeWithText(appString(R.string.conversation_call, "Lucía")).tapForRender()
                compose.runOnIdle { compose.activity.refuseMicrophone(micRetry) }
            }
        }) {
            CallPageContent(model, harness.exits) { _, _, _ -> error("A preview opens no call") }
        }
    }

    private fun screen(
        name: String,
        prepare: () -> Unit = {},
        content: @Composable () -> Unit,
    ) {
        shown = name to content
        compose.waitForIdle()
        prepare()
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Composable
    private fun Problem(limit: Limit.Reached) =
        CallProblem(
            CallProblemKind.Failed(LiveCallFailure.Limit, limit),
            title = "Order at the café",
            actions = CallProblemActions({}, {}, {}, {}, {}),
        )

    @Composable
    private fun Dropped(limit: Limit.Reached) =
        DroppedCallScreen(
            DroppedCall(DroppedReason.Limit, retry = null),
            limit,
            characterName = "Lucía",
            title = "Order at the café",
            actions = DroppedCallActions({}, {}, {}, {}, {}, {}),
        )

    private fun write(
        name: String,
        bitmap: android.graphics.Bitmap,
    ) {
        val file = File(folder, "$name.png")
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }
}

private fun limit(
    tier: String,
    availableAt: Instant,
) = """{"availableAt":"$availableAt","period":"rolling30Days","tier":"$tier"}"""

private fun practiceCall(limit: String = "null"): LanguagePracticeCall =
    ApiJson.decodeFromString(
        """
        {"character":{"name":"Lucía","role":"Waiter"},"defaultMinutes":3,"limit":$limit,"minutes":[1,2,3],"paused":false,"plusMinutes":[5]}
        """.trimIndent(),
    )

private const val PHONE = "w411dp-h891dp-xxhdpi"
private const val TABLET = "w1280dp-h800dp-land-xhdpi"
