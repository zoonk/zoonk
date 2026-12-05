package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SpokenAnswerStepContent
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.runBlocking
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of a lesson's wrong spoken verdict and "I said it right": the verdict with the
 * action, "Not counted" with the ask to send the recording, then "Recording sent". Written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*LessonDisputeScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LessonDisputeScreenshots {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val temporary = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()
    private val harness = LessonPlayerHarness(rule) { temporary.newFolder() }

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone", pt = true)

    @Test
    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    fun english() = capture("phone-en")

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

    @Test
    @Config(qualifiers = "en-w411dp-h891dp-night-xxhdpi")
    fun dark() = capture("phone-dark")

    private val target = "There are two bedrooms and a small balcony."

    private fun step(pt: Boolean) =
        LessonStep(
            "00000000-0000-4000-8000-0000000000a1",
            null,
            StepContent.SpokenAnswer(
                SpokenAnswerStepContent(
                    language = "en",
                    prompt = if (pt) "Fale em voz alta" else "Say it out loud",
                    targetText = target,
                    translation = "Tem dois quartos e uma varanda pequena.",
                ),
                listening = null,
            ),
        )

    private fun wrongGrade(pt: Boolean): SpokenAnswerGrade =
        ApiJson.decodeFromString(
            SpokenAnswerGrade.serializer(),
            """
            {"attemptId":"00000000-0000-4000-8000-000000000099","disputeId":"00000000-0000-4000-8000-000000000099","isCorrect":false,"score":0.875,
             "explanation":"${if (pt) "Ouvimos “bad rooms” no lugar de “bedrooms”. O e de *bed* é curto e fechado." else "We heard “bad rooms” for “bedrooms”. The e in *bed* is short."}",
             "transcript":"There are two bad rooms and a small balcony.",
             "words":[{"text":"There","status":"correct","heard":null},{"text":"are","status":"correct","heard":null},
              {"text":"two","status":"correct","heard":null},{"text":"bedrooms","status":"different","heard":"bad rooms"},
              {"text":"and","status":"correct","heard":null},{"text":"a","status":"correct","heard":null},
              {"text":"small","status":"correct","heard":null},{"text":"balcony.","status":"correct","heard":null}],
             "wordsToPractice":[{"text":"bedrooms","status":"different","heard":"bad rooms","audioUrl":null,"respelling":"${if (pt) "BÉD-rums" else "BED-roomz"}",
              "tip":"${if (pt) "O e de *bed* é fechado, como em “bebê”. Aberto, vira *bad*." else "Keep the e in *bed* short. Open it and it turns into *bad*."}"}]}
            """.trimIndent(),
        )

    private fun capture(
        name: String,
        pt: Boolean = false,
        counted: Boolean = false,
    ) {
        val step = step(pt)
        val wrongGrade = wrongGrade(pt)
        harness.play(listOf(step, summaryStep("end")), withSpeech = true) { spokenGrade = { wrongGrade } }
        runBlocking { harness.viewModel.gradeSpoken(step.id, VoiceRecording(byteArrayOf(1, 2, 3), 1_800)) }
        rule.waitForIdle()
        if (!counted) shoot("lesson-spoken-wrong-$name")

        harness.takesApi.dispute = if (counted) ({ DisputeAnswer.Counted }) else ({ throw ApiException(ApiError.Network) })
        harness.viewModel.disputeTake()
        rule.waitUntil { harness.viewModel.disputeFor(step.id)?.notice != null }
        rule.waitForIdle()
        shoot(if (counted) "lesson-spoken-dispute-counted-$name" else "lesson-spoken-dispute-failed-$name")
        if (counted) return

        harness.takesApi.dispute = { DisputeAnswer.Disputed(recordingWanted = true) }
        harness.viewModel.disputeTake()
        rule.waitUntil {
            harness.viewModel.state.value
                ?.results
                ?.get(step.id)
                ?.disputed == true
        }
        rule.waitForIdle()
        shoot("lesson-spoken-disputed-$name")

        harness.viewModel.sendTakeRecording()
        rule.waitUntil { harness.takesApi.recordings.isNotEmpty() }
        rule.waitForIdle()
        shoot("lesson-spoken-sent-$name")
    }

    private fun shoot(name: String) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, rule.onRoot().captureRender(scenario = name).asAndroidBitmap())
        println("Screenshot ${file.path}")
    }
}
