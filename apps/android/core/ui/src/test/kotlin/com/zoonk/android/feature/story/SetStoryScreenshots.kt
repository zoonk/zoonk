package com.zoonk.android.feature.story

import android.Manifest
import android.app.NotificationManager
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.missions.MissionsRow
import com.zoonk.android.feature.plan.PathStageBar
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.UpNextStop
import com.zoonk.android.feature.session.toView
import com.zoonk.android.feature.today.StopRows
import com.zoonk.android.feature.today.StudiedDay
import com.zoonk.android.feature.today.StudiedWeek
import com.zoonk.android.feature.today.WeekRow
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageAlign
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.datetime.DatePeriod
import kotlinx.datetime.LocalDate
import kotlinx.datetime.plus
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * A set's rows, meter and line, the week and the story's screens for them, drawn from core's fixtures, only on demand:
 * `./gradlew :core:ui:testDebugUnitTest --tests '*SetStoryScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SetStoryScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = PHONE)
    fun phone() = captureAll("phone")

    @Test
    @Config(qualifiers = PHONE_DARK)
    fun dark() = captureAll("dark")

    @Test
    @Config(qualifiers = "w360dp-h800dp-xhdpi", fontScale = 2f)
    fun largeText() = captureAll("font200")

    @Test
    @Config(qualifiers = "w1024dp-h1366dp-mdpi")
    fun tablet() = captureAll("tablet")

    @Test
    @Config(qualifiers = "w800dp-h390dp-xhdpi")
    fun short() = captureAll("short")

    @Test
    @Config(qualifiers = PHONE)
    fun notificationsOff() {
        shadowOf(compose.activity.getSystemService(NotificationManager::class.java)).setNotificationsEnabled(false)
        shadowOf(compose.activity.application).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        compose.setContent { ZoonkTheme { StoryAt("reminder-ask", reminders = FakeReminders().store(CoroutineScope(Dispatchers.Main))) } }
        compose.onNodeWithText(appString(R.string.reminders_remind_me)).tapForRender()
        compose.waitForIdle()
        writeRender(File(folder, "week-ask-blocked-phone.png"), compose.onNode(isRoot()).captureRender().asAndroidBitmap())
    }

    private fun captureAll(size: String) {
        val screens: List<Pair<String, @Composable () -> Unit>> =
            listOf(
                "week" to { StoryAt("first-lesson-of-the-day") },
                "week-ask" to { StoryAt("reminder-ask", reminders = FakeReminders().store(CoroutineScope(Dispatchers.Main))) },
                "block-done" to { StoryAt("block-done") },
                "block-done-skipped-and-known" to { StoryAt("block-done-skipped-and-known") },
                "block-done-one" to { StoryAt("next-level", back = 1) },
                "missions" to { StoryAt("all-missions") },
                "missions-of-the-day" to { StoryAt("all-missions", patch = "missions" to DAY_MISSIONS) },
                "next-level" to { StoryAt("next-level") },
                "next-level-aim" to { OfferStage("finished-aim") },
                "next-level-related" to { OfferStage("finished-related") },
                "up-next" to { UpNextStage("lesson-under-way") },
                "up-next-review" to { UpNextStage("review-next") },
                "rows" to { Rows("mid-block-review-later") },
                "rows-known" to { Rows("lesson-under-way") },
                "rows-first-block" to { Rows("first-block") },
                "rows-mock" to { Rows("mock-next") },
                "rows-test" to { Rows("test-next") },
                "rows-returning" to { Rows("returning-lesson") },
                "stage-won" to { StoryAt("stage-won-by-practice") },
                "lesson-done" to { StoryAt("plain-lesson") },
                "lesson-done-stage-end" to { StoryAt("stage-won-by-practice", back = 1) },
                "stage-won-fight" to { StoryAt("duel-won") },
                "fight-lost" to { StoryAt("duel-lost-with-earnings", back = 2, rematch = DuelRematch("Rematch") {}) },
                "up-next-mock" to { UpNextStage("mock-next") },
                "up-next-practice" to { UpNextStage("mid-block-review-later", StopKind.Practice) },
                "up-next-call" to { UpNextStage("call-closes-the-unit", StopKind.Call) },
            )
        val shown = mutableIntStateOf(0)
        compose.setContent { ZoonkTheme { key(shown.intValue) { screens[shown.intValue].second() } } }
        screens.forEachIndexed { index, (name, _) ->
            compose.runOnIdle { shown.intValue = index }
            compose.waitForIdle()
            compose.mainClock.advanceTimeBy(2_000)
            val bitmap = compose.onNode(isRoot()).captureRender(scenario = name).asAndroidBitmap()
            writeRender(File(folder, "$name-$size.png").apply { parentFile?.mkdirs() }, bitmap)
        }
    }

    private companion object {
        const val PHONE = "w390dp-h844dp-xhdpi"
        const val PHONE_DARK = "w390dp-h844dp-night-xhdpi"
    }
}

private fun scenario(
    property: String,
    name: String,
) = ApiJson.parseToJsonElement(File(System.getProperty(property).orEmpty()).readText()).jsonObject.getValue(name)

private fun goalNext(name: String): GoalNextView? =
    ApiJson.decodeFromJsonElement<GoalNext>(scenario("zoonk.goalNextFixtures", name)).toView()

/** The story's last screen, or the one [back] before it, as it opens. */
@Composable
private fun StoryAt(
    name: String,
    back: Int = 0,
    reminders: StudyReminderStore? = null,
    patch: Pair<String, JsonObject>? = null,
    rematch: DuelRematch? = null,
) {
    val json = scenario("zoonk.completionStories", name).jsonObject
    val completion =
        ApiJson.decodeFromJsonElement<StudyBlockCompletion>(patch?.let { (kind, fields) -> json.withBeat(kind, fields) } ?: json)
    val beats = completion.storyBeats(StoryTask.Learn).dropLast(back).takeLast(1)
    CompositionLocalProvider(LocalStoryHost provides StoryHost(reminders = reminders, keepGoing = { true })) {
        Story(beats, live = true, onClose = {}, navigate = {}, duelRematch = rematch)
    }
}

@Composable
private fun OfferStage(name: String) {
    val offer = (goalNext(name) as GoalNextView.Finished).offer ?: return
    Page { Stage(align = StageAlign.Start) { NextLevelOffer(offer, onCourse = {}) } }
}

@Composable
private fun UpNextStage(
    name: String,
    kind: StopKind? = null,
) {
    val next = goalNext(name) as GoalNextView.Study
    val stop = kind?.let { next.block.stops.first { stop -> stop.kind == it } } ?: next.next
    Page { Stage { UpNextStop(next, stop = stop) } }
}

@Composable
private fun Rows(name: String) {
    val next = goalNext(name) as GoalNextView.Study
    val monday = LocalDate(2026, 12, 7)
    val week = StudiedWeek(List(7) { StudiedDay(monday.plus(DatePeriod(days = it)), it in setOf(0, 1, 3)) }, LocalDate(2026, 12, 11))
    Page {
        Column(Modifier.verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            next.stage?.let { PathStageBar(it) }
            next.block.title?.let { SectionHeader(it) }
            StopRows(next.blockRows, next.nextKey, Modifier.bleed(LIST_ITEM_INSET), next.following)
            Column(Modifier.padding(top = 16.dp)) {
                MissionsRow(done = 1, total = 3, buddy = BuddyLook(), modifier = Modifier.bleed(LIST_ITEM_INSET)) {}
                HorizontalDivider()
                WeekRow(week, Modifier.bleed(LIST_ITEM_INSET), onClick = {})
                HorizontalDivider()
                WeekRow(week.copy(days = week.days.map { it.copy(studied = false) }), Modifier.bleed(LIST_ITEM_INSET), onClick = {})
            }
        }
    }
}

@Composable
private fun Page(content: @Composable () -> Unit) {
    Surface(Modifier.fillMaxSize()) { content() }
}

/** The scenario with [fields] over its beat of [kind]. */
private fun JsonObject.withBeat(
    kind: String,
    fields: JsonObject,
): JsonObject {
    val story = getValue("story").jsonObject
    val beats =
        story.getValue("beats").jsonArray.map { beat ->
            if (beat.jsonObject["kind"] == JsonPrimitive(kind)) JsonObject(beat.jsonObject + fields) else beat
        }
    return JsonObject(this + ("story" to JsonObject(story + ("beats" to JsonArray(beats)))))
}

/** The day's three missions, the practice just done among them. */
private val DAY_MISSIONS =
    ApiJson
        .parseToJsonElement(
            """{"offered":[{"kind":"somethingNew","done":1,"total":1,"status":"done"},""" +
                """{"kind":"practice","done":1,"total":1,"status":"done"},""" +
                """{"kind":"review","done":0,"total":1,"status":"todo"}]}""",
        ).jsonObject
