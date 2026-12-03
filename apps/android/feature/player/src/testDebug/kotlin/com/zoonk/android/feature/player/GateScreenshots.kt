package com.zoonk.android.feature.player

import android.graphics.Bitmap
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.audio.RecordButton
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Instant
import java.time.temporal.ChronoUnit

/**
 * Review screenshots of the subscription gate and the limits in a lesson, written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*GateScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class GateScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = PHONE)
    fun lessonFreeLaterToday() = capture("gate-lesson-free-today-phone") { Access(free(Instant.now().plusSeconds(60))) }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonFreeTomorrow() = capture("gate-lesson-free-tomorrow-phone") { Access(free(Instant.now().plus(1, ChronoUnit.DAYS))) }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonFreeOnADay() = capture("gate-lesson-free-on-day-phone") { Access(free(Instant.now().plus(9, ChronoUnit.DAYS))) }

    @Test
    @Config(qualifiers = PHONE_DARK)
    fun lessonFreeOnADayDark() = capture("gate-lesson-free-on-day-phone-dark") { Access(free(Instant.now().plus(9, ChronoUnit.DAYS))) }

    @Test
    @Config(qualifiers = TABLET)
    fun lessonFreeOnADayTablet() = capture("gate-lesson-free-on-day-tablet") { Access(free(Instant.now().plus(9, ChronoUnit.DAYS))) }

    @Test
    @Config(qualifiers = PHONE_TALL)
    fun lessonFreeOnADayLargeText() {
        RuntimeEnvironment.setFontScale(2f)
        capture("gate-lesson-free-on-day-phone-font200") { Access(free(Instant.now().plus(9, ChronoUnit.DAYS))) }
    }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonFreeReady() = capture("gate-lesson-free-ready-phone") { Access(free(Instant.now().minusSeconds(60))) }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonFreeReadyInPlace() =
        capture("gate-lesson-free-ready-in-place-phone") {
            Column(Modifier.padding(16.dp)) {
                LessonNotWrittenNotice(
                    LessonWriting.Refused(LessonRefusal.Limited(free(Instant.now().minusSeconds(60)))),
                    onRetry = {},
                    onOpen = {},
                )
            }
        }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonFreeNoDay() = capture("gate-lesson-free-no-day-phone") { Access(free(null)) }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonGuest() = capture("gate-lesson-guest-phone") { Access(Limit.Reached(LimitTier.Guest, LimitPeriod.Total)) }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonSubscriberDay() = capture("gate-lesson-subscriber-day-phone") { Access(Limit.Reached(LimitTier.Plus, LimitPeriod.Day)) }

    @Test
    @Config(qualifiers = PHONE)
    fun lessonGone() = capture("gate-lesson-gone-phone") { Access(LessonRefusal.NotFound) }

    @Test
    @Config(qualifiers = PHONE)
    fun inPlacePhone() = capture("gate-in-place-phone") { InPlaceNotices() }

    @Test
    @Config(qualifiers = PHONE_DARK)
    fun inPlacePhoneDark() = capture("gate-in-place-phone-dark") { InPlaceNotices() }

    @Test
    @Config(qualifiers = PHONE_TALL, fontScale = 2f)
    fun inPlace() = capture("gate-in-place-phone-font200") { InPlaceNotices() }

    @Composable
    private fun InPlaceNotices() =
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            listOf(
                free(Instant.now().plus(9, ChronoUnit.DAYS)) to LimitSubject.Lessons,
                Limit.Reached(LimitTier.Free, LimitPeriod.Day) to LimitSubject.Explanations,
                Limit.Reached(LimitTier.Guest, LimitPeriod.Day) to LimitSubject.Messages,
                Limit.Reached(LimitTier.Plus, LimitPeriod.Rolling30Days, Instant.now().plus(9, ChronoUnit.DAYS)) to LimitSubject.Help,
                Limit.SignUpRequired to LimitSubject.Help,
                Limit.SlowDown(90, Instant.now().plusSeconds(90)) to LimitSubject.Messages,
                Limit.Reached(LimitTier.Free, LimitPeriod.Day) to LimitSubject.Questions,
            ).forEach { (limit, subject) ->
                LimitNotice(limit, subject, onCreateAccount = {}, onSubscribe = {})
                HorizontalDivider()
            }
            LimitNotice(
                free(Instant.now().plus(1, ChronoUnit.DAYS)),
                LimitSubject.Uploads,
                onCreateAccount = {},
                onSubscribe = {},
                allowance = ShownAllowance(0, 3, null),
                mark = R.drawable.ic_attach_file,
            )
        }

    // One record button per picture, as a spoken step shows one.
    @Test
    @Config(qualifiers = PHONE, fontScale = 2f)
    fun recordIdle() = capture("gate-record-idle-phone-font200") { RecordButton(VoiceRecorder.Status.Idle, onStart = {}, onStop = {}) }

    @Test
    @Config(qualifiers = PHONE, fontScale = 2f)
    fun recording() =
        capture("gate-recording-phone-font200") {
            RecordButton(VoiceRecorder.Status.Recording(SystemClock.elapsedRealtime() - 7_000), onStart = {}, onStop = {})
        }

    @Test
    @Config(qualifiers = PHONE_TALL, fontScale = 2f)
    fun lessonFreeOnADayFont200() =
        capture("gate-lesson-free-on-day-phone-config-font200") { Access(free(Instant.now().plus(9, ChronoUnit.DAYS))) }

    @Test
    @Config(qualifiers = TABLET)
    fun lessonFreeReadyTablet() = capture("gate-lesson-free-ready-tablet") { Access(free(Instant.now().minusSeconds(60))) }

    @Test
    @Config(qualifiers = PHONE_TALL, fontScale = 2f)
    fun lessonFreeReadyFont200() = capture("gate-lesson-free-ready-phone-font200") { Access(free(Instant.now().minusSeconds(60))) }

    @Test
    @Config(qualifiers = PHONE_TALL)
    fun liftedInPlace() = capture("gate-lifted-in-place-phone") { LiftedNotices() }

    @Test
    @Config(qualifiers = PHONE_TALL, fontScale = 2f)
    fun liftedInPlaceFont200() = capture("gate-lifted-in-place-phone-font200") { LiftedNotices() }

    @Test
    @Config(qualifiers = TABLET)
    fun liftedInPlaceTablet() = capture("gate-lifted-in-place-tablet") { LiftedNotices() }

    /** Each subject's notice once its day has come: the one sentence, with no title and no Subscribe. */
    @Composable
    private fun LiftedNotices() =
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            listOf(
                LimitSubject.Messages,
                LimitSubject.Explanations,
                LimitSubject.Help,
                LimitSubject.Uploads,
                LimitSubject.Questions,
                LimitSubject.Lessons,
                LimitSubject.MapLessons,
            ).forEach { subject ->
                LimitNotice(free(Instant.now().minusSeconds(60)), subject, onCreateAccount = {}, onSubscribe = {})
                HorizontalDivider()
            }
        }

    private companion object {
        const val FREE_LESSONS = 20
    }

    private fun free(availableAt: Instant?) = Limit.Reached(LimitTier.Free, LimitPeriod.Rolling30Days, availableAt)

    @Composable
    private fun Access(limit: Limit) = Access(LessonRefusal.Limited(limit))

    @Composable
    private fun Access(refusal: LessonRefusal) =
        LessonFrame(title = "Multiplying powers of ten", onClose = {}, bottomBar = lessonAccessBar(refusal, onRetry = {}, exits = EXITS)) {
            LessonAccessScreen(refusal, onRetry = {}, freeLessons = { FREE_LESSONS })
        }

    private fun capture(
        name: String,
        content: @Composable () -> Unit,
    ) {
        compose.setContent { ZoonkTheme { Surface(Modifier.fillMaxSize()) { content() } } }
        compose.waitForIdle()
        val bitmap: Bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }
}

private val EXITS =
    object : LessonPlayerExits {
        override fun close() = Unit

        override fun open(route: AppRoute) = Unit

        override fun replace(route: AppRoute) = Unit
    }

private const val PHONE = "w411dp-h891dp-xxhdpi"
private const val PHONE_DARK = "w411dp-h891dp-night-xxhdpi"
private const val PHONE_TALL = "w411dp-h1800dp-xxhdpi"
private const val TABLET = "w1280dp-h800dp-land-xhdpi"
