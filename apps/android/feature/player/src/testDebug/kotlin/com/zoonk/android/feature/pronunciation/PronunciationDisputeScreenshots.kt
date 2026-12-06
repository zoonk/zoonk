package com.zoonk.android.feature.pronunciation

import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.FakeSpokenTakeApi
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.previewSpeech
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of Say it again's wrong take and "I said it right": the verdict with the action,
 * the note when the dispute didn't get through or the take had counted, "Not counted" with the ask to
 * send the recording, then "Recording sent". Written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*PronunciationDisputeScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PronunciationDisputeScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone", pt = true)

    @Test
    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    fun english() = capture("phone-en")

    @Test
    @Config(qualifiers = "en-w320dp-h640dp-xhdpi")
    fun narrow() {
        RuntimeEnvironment.setFontScale(2f)
        capture("320-200")
    }

    @Test
    @Config(qualifiers = "pt-rBR-w320dp-h640dp-xhdpi")
    fun narrowPortuguese() {
        RuntimeEnvironment.setFontScale(2f)
        capture("320-200-pt", pt = true)
    }

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun counted() = capture("phone", pt = true, counted = true)

    @Test
    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    fun largestText() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-200")
    }

    private fun capture(
        name: String,
        pt: Boolean = false,
        counted: Boolean = false,
    ) {
        val still =
            sentence(
                1,
                "still",
                "Is the apartment still available?",
                respelling = "STIL",
                tip =
                    if (pt) {
                        "O i é curto e rápido, como em “til”. Se esticar, vira *steel*, aço."
                    } else {
                        "Keep the i short, as in *sit*. Stretch it and it turns into *steel*."
                    },
            )
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val takesApi = FakeSpokenTakeApi()
        val api =
            FakePronunciationApi(
                reviews(still, language = "en"),
                grade(isCorrect = false, heard = "steel", of = still, disputeId = "00000000-0000-4000-8000-000000000099"),
            )
        val store = PronunciationStore(api, cache) { "UTC" }
        val model = PronunciationViewModel(compose.activity).apply { start(GOAL_ID, api.sentences, store, SpokenTakes(takesApi, cache)) }
        runBlocking { model.round!!.record(model.round!!.attempt, RECORDING) }

        compose.setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalSnackbarHostState provides SnackbarHostState()) {
                    PronunciationRoundScreen(model.round!!, model, previewSpeech(), rememberAppNavigator(), buddy = null)
                }
            }
        }
        compose.waitForIdle()
        if (!counted) shoot("pronunciation-spoken-wrong-$name")

        if (counted) {
            takesApi.dispute = { DisputeAnswer.Counted }
            runBlocking { model.round!!.disputeTake() }
            compose.waitForIdle()
            shoot("pronunciation-spoken-dispute-counted-$name")
            return
        }

        takesApi.dispute = { throw ApiException(ApiError.Network) }
        runBlocking { model.round!!.disputeTake() }
        compose.waitForIdle()
        shoot("pronunciation-spoken-dispute-failed-$name")

        takesApi.dispute = { DisputeAnswer.Disputed(recordingWanted = true) }
        runBlocking { model.round!!.disputeTake() }
        compose.waitForIdle()
        shoot("pronunciation-spoken-disputed-$name")

        runBlocking { model.round!!.sendTakeRecording() }
        compose.waitForIdle()
        shoot("pronunciation-spoken-sent-$name")
    }

    private fun shoot(name: String) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender(scenario = name).asAndroidBitmap())
        println("Screenshot ${file.path}")
    }
}
