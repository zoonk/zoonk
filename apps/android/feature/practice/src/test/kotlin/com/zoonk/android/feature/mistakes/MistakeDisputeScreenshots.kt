package com.zoonk.android.feature.mistakes

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.FakeSpokenTakeApi
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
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
 * Review screenshots of a notebook replay's wrong spoken take and "I said it right": what we heard
 * with the action, the note when the dispute didn't get through, "Not counted" with the ask to send
 * the recording, then "Recording sent". Written
 * only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*MistakeDisputeScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MistakeDisputeScreenshots {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone", "pt")

    @Test
    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    fun english() = capture("phone-en", "en")

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun counted() = capture("phone", "pt", counted = true)

    @Test
    @Config(qualifiers = "pt-rBR-w320dp-h640dp-xhdpi")
    fun narrowPortuguese() {
        RuntimeEnvironment.setFontScale(2f)
        capture("320-200-pt", "pt")
    }

    @Test
    @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    fun largestText() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-200", "en")
    }

    private val target = "Is the apartment still available?"

    private fun entry(language: String): JsonObject =
        ApiJson
            .parseToJsonElement(
                """
                {"cause":"gap","ideasFirst":false,"drill":{"kind":"retry","lesson":null},"mistakeId":"$FIRST_MISTAKE","questions":[],
                 "showing":"${showing(FIRST_MISTAKE)}",
                 "snapshot":{"answer":"Is the apartment steel available?","question":"${if (language == "pt") "Fale em voz alta" else "Say it out loud"}\n\n$target"},
                 "tutorAvailable":true,
                 "lesson":{"language":"$language","lessonId":"3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","level":"beginner","targetLanguage":"en",
                  "step":{"id":"4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","kind":"spokenAnswer","position":12,
                   "skillId":"5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","citation":null,"image":null,"imagePending":false,"marks":null,
                   "content":{"language":"en","prompt":"${if (language == "pt") "Fale em voz alta" else "Say it out loud"}","targetText":"$target",
                    "translation":"O apartamento ainda está disponível?"}}}}
                """.trimIndent(),
            ).jsonObject

    private fun grade(language: String): SpokenAnswerGrade =
        ApiJson
            .decodeFromString(
                SpokenAnswerGrade.serializer(),
                """
                {"attemptId":"00000000-0000-4000-8000-000000000099","disputeId":"00000000-0000-4000-8000-000000000099","isCorrect":false,"score":0.8,"explanation":null,
                 "transcript":"Is the apartment steel available?",
                 "words":[{"text":"Is","status":"correct","heard":null},{"text":"the","status":"correct","heard":null},
                  {"text":"apartment","status":"correct","heard":null},{"text":"still","status":"different","heard":"steel"},
                  {"text":"available?","status":"correct","heard":null}],
                 "wordsToPractice":[{"text":"still","status":"different","heard":"steel","audioUrl":null,"respelling":"STIL",
                  "tip":"${if (language == "pt") "O i é curto e rápido, como em “til”. Se esticar, vira *steel*, aço." else "Keep the i short, as in *sit*. Stretch it and it turns into *steel*."}"}]}
                """.trimIndent(),
            ).copy(
                practice =
                    practiceFeedback(isCorrect = false, answerId = "00000000-0000-4000-8000-000000000099").copy(
                        lessonResult =
                            ApiJson.decodeFromString(
                                com.zoonk.api.models.LessonStepCheckResult
                                    .serializer(),
                                """{"checked":true,"correctAnswer":"$target","corrections":[],"expected":null,"feedback":null,
                                   "isCorrect":false,"keyPoints":null,"savedMistake":false,"score":0.8,"spelling":null}""",
                            ),
                    ),
            )

    private fun capture(
        name: String,
        language: String,
        disputes: Boolean = true,
        counted: Boolean = false,
    ) {
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val api = FakeMistakesApi(practice(entry(language)), speak = { grade(language) })
        val takesApi = FakeSpokenTakeApi()
        val viewModel = practiceViewModel(cache, api, sessions = session, takes = takesApi)
        val started = viewModel.started()
        val task = started.read.tasks.single() as MistakePracticeTask.Lesson
        runBlocking { viewModel.gradeSpoken(task, VoiceRecording(ByteArray(8), 1_800)) }

        rule.setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                val state by viewModel.state.collectAsStateWithLifecycle()
                state?.let { PracticeRun(it, viewModel, AppContainer.preview(rule.activity), navigator) }
            }
        }
        rule.waitForIdle()
        if (!counted) shoot("replay-spoken-wrong-$name")
        if (!disputes) return

        if (counted) {
            takesApi.dispute = { DisputeAnswer.Counted }
            viewModel.disputeTake()
            rule.waitUntil {
                viewModel.state.value
                    ?.dispute
                    ?.notice != null
            }
            rule.waitForIdle()
            shoot("replay-spoken-dispute-counted-$name")
            return
        }

        takesApi.dispute = { throw ApiException(ApiError.Network) }
        viewModel.disputeTake()
        rule.waitUntil {
            viewModel.state.value
                ?.dispute
                ?.notice != null
        }
        rule.waitForIdle()
        shoot("replay-spoken-dispute-failed-$name")

        takesApi.dispute = { DisputeAnswer.Disputed(recordingWanted = true) }
        viewModel.disputeTake()
        rule.waitUntil {
            viewModel.state.value
                ?.disputed
                ?.isNotEmpty() == true
        }
        rule.waitForIdle()
        shoot("replay-spoken-disputed-$name")

        viewModel.sendTakeRecording()
        rule.waitUntil { takesApi.recordings.isNotEmpty() }
        rule.waitForIdle()
        shoot("replay-spoken-sent-$name")
    }

    private fun shoot(name: String) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, rule.onRoot().captureRender(scenario = name).asAndroidBitmap())
        println("Screenshot ${file.path}")
    }
}
