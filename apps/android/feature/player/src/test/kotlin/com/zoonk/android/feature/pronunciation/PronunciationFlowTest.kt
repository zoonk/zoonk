package com.zoonk.android.feature.pronunciation

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.previewSpeech
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PronunciationFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private fun store(api: FakePronunciationApi) =
        PronunciationStore(
            api,
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            ),
        ) { "America/Sao_Paulo" }

    private fun open(
        api: FakePronunciationApi,
        store: PronunciationStore = store(api),
    ) {
        rule.setContent {
            ZoonkTheme {
                PronunciationTask(GOAL_ID, "local", store, previewSpeech(), rememberAppNavigator(), buddy = null, ceremony = {
                    _,
                    _,
                    ->
                })
            }
        }
    }

    @Test
    fun aLimitWhoseLoginOpensOverTheRoundIsGoneOnReturn() {
        val round =
            PronunciationRound(
                "es",
                listOf(sentence(1, "Hola", "¡Hola, Ana!")),
                answer = {
                    _,
                    _,
                    _,
                    ->
                    com.zoonk.android.feature.audio.GradeOutcome
                        .Limited(com.zoonk.android.ui.components.Limit.SignUpRequired)
                },
                complete = {
                    com.zoonk.android.data.MutationResult
                        .Done(RESULT)
                },
            )
        val model = PronunciationViewModel(rule.activity)
        lateinit var navigator: com.zoonk.android.navigation.AppNavigator
        rule.setContent {
            ZoonkTheme {
                navigator = rememberAppNavigator()
                if (navigator.currentRoute != com.zoonk.android.navigation.AppRoute.Login) {
                    PronunciationRoundScreen(round, model, previewSpeech(), navigator, buddy = null, ceremony = { _, _ -> })
                }
            }
        }
        rule.runOnIdle { runBlocking { round.record(round.attempt, RECORDING) } }
        rule.onNodeWithText("Create a free account").performClick()
        rule.runOnIdle { navigator.back() }
        rule.onNodeWithText("Create a free account").assertDoesNotExist()
    }

    @Test
    fun reopeningAfterARoundShowsTheSentencesDueNowNotTheCachedOnes() {
        val api = FakePronunciationApi(reviews(sentence(1, "hola", "Hola, Ana.")))
        val store = store(api)
        runBlocking { store.reviews(GOAL_ID).refresh() }
        api.sentences = reviews(sentence(2, "gracias", "Muchas gracias."))

        open(api, store)

        rule.onNodeWithText("Muchas gracias.").assertIsDisplayed()
        rule.onNodeWithText("Hola, Ana.").assertDoesNotExist()
    }

    @Test
    fun aFailedReadNeverStartsTheRoundFromTheCachedSentences() {
        val api = FakePronunciationApi(reviews(sentence(1, "hola", "Hola, Ana.")))
        val store = store(api)
        runBlocking { store.reviews(GOAL_ID).refresh() }
        api.sentences = reviews(sentence(2, "gracias", "Muchas gracias."))
        api.reviewsFail = true

        open(api, store)

        rule.onNodeWithText("This page didn't load").assertIsDisplayed()
        rule.onNodeWithText("Hola, Ana.").assertDoesNotExist()

        api.reviewsFail = false
        rule.onNodeWithText("Try again").performClick()
        rule.onNodeWithText("Muchas gracias.").assertIsDisplayed()
    }
}
