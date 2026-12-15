package com.zoonk.android.feature.completedlessons

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.lessons.LessonsHeader
import com.zoonk.android.feature.savedlessons.FakeSavedLessonsApi
import com.zoonk.android.feature.savedlessons.SavedLessonsStore
import com.zoonk.android.feature.savedlessons.rememberLessonSaves
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CompletedLessonList
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate
import java.util.UUID

/**
 * Review screenshots of Completed lessons, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*CompletedLessonsScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CompletedLessonsScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()
    private val goalId = UUID.fromString("00000000-0000-4000-8000-0000000000a1")

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private fun list(
        empty: Boolean,
        group: String?,
    ): CompletedLessonList {
        val today = LocalDate.now()
        val lessons =
            listOf(
                Lesson("How cells divide", "Cell biology", today, "biology"),
                Lesson("Mitosis step by step", "Cell biology", today, "biology"),
                Lesson("What a gene is", "Genetics", today.minusDays(1), "biology"),
                Lesson("Proteins and what they do", null, today.minusDays(3), "chemistry", available = false),
                Lesson(
                    "Why the cell membrane lets some things through and keeps others out",
                    "Cell biology",
                    today.minusDays(3),
                    "biology",
                ),
                Lesson("Photosynthesis", "Energy in living things", today.minusMonths(1), "biology"),
                Lesson("Balancing an equation", "Reactions", today.minusMonths(1), "chemistry"),
                Lesson("Respiration", "Energy in living things", today.minusYears(1), "biology"),
            ).takeUnless { empty }.orEmpty()
        val data =
            lessons.filter { group == null || it.group == group }.mapIndexed { index, lesson ->
                """{"chapterTitle":${lesson.chapter?.let { "\"$it\"" } ?: "null"},"finishedOn":"${lesson.day}",
                "available":${lesson.available},"group":"${lesson.group}","lessonId":"00000000-0000-4000-8000-00000000000$index","saved":${index == 1},"title":"${lesson.title}"}"""
            }
        val filter =
            """{"groups":[{"key":"biology","lessons":212,"name":"Biology"},{"key":"chemistry","lessons":96,"name":"Chemistry"},
            {"key":"languages","lessons":41,"name":"Languages, codes and their technologies"}],"kind":"subjects","total":349}"""
        return ApiJson.decodeFromString(
            CompletedLessonList.serializer(),
            """{"data":[${data.joinToString(",")}],"filter":${if (empty) "null" else filter},
            "pagination":{"hasMore":false,"nextCursor":null}}""",
        )
    }

    private data class Lesson(
        val title: String,
        val chapter: String?,
        val day: LocalDate,
        val group: String,
        val available: Boolean = true,
    )

    private fun show(
        name: String,
        dark: Boolean = false,
        empty: Boolean = false,
        fold: Boolean = false,
        group: String? = null,
    ) {
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val store = CompletedLessonsStore({ _, query, _, _ -> list(empty, query.group) }, cache, session)
        val saved = SavedLessonsStore(FakeSavedLessonsApi(), cache, store)
        rule.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    PageScaffold(onBack = {}) { padding ->
                        Box(
                            Modifier.fillMaxSize().padding(padding),
                        ) {
                            val saves = rememberLessonSaves(saved, goalId, AppSnackbars())
                            val header = @Composable { LessonsHeader(saved = false) {} }
                            CompletedLessons(goalId, LocalDate.now(), store, saves, rememberLazyListState(), header, {}) {}
                        }
                    }
                }
            }
        }
        if (fold) rule.unfoldBook(folds)
        group?.let {
            rule.waitForIdle()
            rule.onAllNodesWithText(it).onFirst().tapForRender()
        }
        rule.mainClock.advanceTimeBy(1_000)
        rule.waitForIdle()
        val bitmap = rule.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "completed-lessons-$name.png"), bitmap)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = show("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = show("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        show("phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneEmpty() = show("phone-empty", empty = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneOneSubject() = show("phone-one-subject", group = "Chemistry")

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = show("medium")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletOneSubject() = show("tablet-one-subject", group = "Chemistry")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun tabletDark() = show("tablet-dark", dark = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = show("tablet")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun foldUnfolded() = show("fold", fold = true)
}
