package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.PracticeFixtures
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.controlAnswer
import com.zoonk.android.feature.activities.controls
import com.zoonk.android.feature.activities.math.formulaModelRenderer
import com.zoonk.android.feature.player.FakeLessonPlayerApi
import com.zoonk.android.feature.player.LESSON_ID
import com.zoonk.android.feature.player.LessonPlayer
import com.zoonk.android.feature.player.LessonPlayerExits
import com.zoonk.android.feature.player.LessonPlayerStore
import com.zoonk.android.feature.player.LessonPlayerViewModel
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.playable
import com.zoonk.android.feature.player.testTutor
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.LessonStepAnswer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PracticeScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val temporary = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "pt-rBR-w390dp-h844dp-xhdpi")
    fun june() = capture(true)

    @Test
    @Config(qualifiers = "pt-rBR-w390dp-h844dp-xhdpi")
    fun ohm() = capture(false)

    @Test
    @Config(qualifiers = "w390dp-h844dp-xhdpi")
    fun drawnControls() {
        val json =
            ApiJson.parseToJsonElement(
                """
                {"template":"formulaModel","prompt":"Measure the exposed strip",
                "practice":{"bridge":{"title":"Measure","text":"Lift the cover."},"hints":[{"text":"Slide the guide."},{"text":"Count guide lengths."}]},
                "fields":{"variables":[
                {"name":"cover","label":"Cover","initial":0,"min":0,"max":1,"step":1,"choices":[{"label":"Lift","value":1},{"label":"Lower","value":0}]},
                {"name":"guide","label":"Guide","initial":1,"min":1,"max":4,"step":1,"control":"stepper"},
                {"name":"length","label":"Length","initial":0,"min":0,"max":10,"step":0.5,"unit":"cm","control":"answer"}],
                "outputs":[{"id":"record","label":"Measurement","formula":"cover*length"},
                {"id":"strip","label":"Strip","formula":"cover","states":[{"label":"Hidden","value":0},{"label":"Exposed","value":1}]}],
                "shapes":{"alt":"A strip and a movable guide","items":[
                {"kind":"rectangle","x":"40","y":"65","width":"100","height":"20","opacity":"cover","tone":"ink"},
                {"kind":"line","x":"40*guide","x2":"40*guide+40","y":"100","y2":"100"},
                {"kind":"text","x":"40","y":"150","size":"12","text":"1 cm"}]}},
                "check":{"kind":"numeric","answer":2.5,"unit":"cm","output":"record","question":"How long?",
                "inputs":[{"name":"cover","value":1},{"name":"length","value":2.5}],"tolerance":{"kind":"absolute","value":0},"explanation":"Two and a half guide lengths."}}
                """.trimIndent(),
            )
        val model = ActivityFixtures.step(json, "model").content as StepContent.Activity
        compose.setContent {
            ZoonkTheme(darkTheme = false) {
                formulaModelRenderer.canvas(
                    ActivityProps(
                        model.content,
                        controlAnswer(mapOf("cover" to 1.0, "guide" to 2.0)),
                        null,
                        null,
                        ActivityPhase.Answering,
                        false,
                        {},
                    ),
                )
            }
        }
        val file = File(folder, "drawn-controls.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun capture(june: Boolean) {
        val id = "00000000-0000-4000-8000-000000000001"
        val step = ActivityFixtures.step(if (june) PracticeFixtures.juneBudget else PracticeFixtures.ohmsLaw, id).copy(position = 1)
        val recap = if (june) "Cada real com um destino" else "O que limita a corrente?"
        val intro = explanationStep("intro").copy(content = StepContent.Explanation(ExplanationStepContent(title = recap, text = recap)))
        val lesson =
            playable(
                listOf(intro, step, checkStep("after")),
            ).copy(language = "pt", title = if (june) "Orçamento de junho" else "Lei de Ohm")
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, scope)
        val drafts = DraftStore(temporary.newFolder(), scope)
        val api =
            FakeLessonPlayerApi(LessonLoad.Ready(lesson)).apply {
                grade = { _, input ->
                    val answer = (input.answer as LessonStepAnswer.LessonStepAnswerActivityValue).value.answer
                    val numeric = ((step.content as StepContent.Activity).frame.check as? ActivityCheck.ActivityCheckNumericValue)?.value
                    val right = answer.controls?.get("R") == 12.0
                    checkResult(
                        right,
                        feedback = numeric?.explanation,
                        checked = !june && !answer.isRevealed,
                        correctAnswer = if (right || june || answer.isRevealed) null else "0,5 A",
                        expected =
                            if (june) {
                                null
                            } else {
                                ApiJson.decodeFromString<ActivityExpected>(
                                    """{"kind":"numeric","inputs":[{"name":"R","value":12}],"value":0.5}""",
                                )
                            },
                    )
                }
            }
        val exits =
            object : LessonPlayerExits {
                override fun close() = Unit

                override fun open(route: AppRoute) = Unit

                override fun replace(route: AppRoute) = Unit
            }
        var visit by mutableIntStateOf(0)
        lateinit var player: LessonPlayerViewModel
        compose.setContent {
            ZoonkTheme(darkTheme = false) {
                CompositionLocalProvider(LocalSnackbarHostState provides SnackbarHostState()) {
                    key(visit) {
                        val model =
                            remember {
                                LessonPlayerViewModel(
                                    LESSON_ID,
                                    null,
                                    null,
                                    LessonPlayerStore(api, cache),
                                    cache,
                                    session,
                                    TodayChoices(drafts),
                                    drafts,
                                    saved = SavedStateHandle(),
                                    tapped = true,
                                )
                            }
                        player = model
                        val state by model.state.collectAsState()
                        val ending by model.ending.collectAsState()
                        LaunchedEffect(Unit) { model.open(lesson.copy(place = api.runPlace)) }
                        state?.let { LessonPlayer(lesson, it, ending, model, exits, rememberAppNavigator(), testTutor) }
                    }
                }
            }
        }
        val name = if (june) "june" else "ohm"

        fun shot(stage: String) {
            compose.mainClock.advanceTimeBy(700)
            compose.waitForIdle()
            val file = File(folder, "$name-$stage.png").apply { parentFile?.mkdirs() }
            writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
        }

        fun tap(label: Int) {
            compose.onNodeWithText(appString(label)).tapForRender()
            compose.waitForIdle()
        }

        fun adjust(
            first: Double,
            second: Double = 0.0,
        ) {
            if (june) {
                val current =
                    (
                        player.state.value
                            ?.answers
                            ?.get(id) as? LessonAnswer.Activity
                    )?.answer.controls.orEmpty()

                fun amount(
                    key: String,
                    label: String,
                    target: Double,
                ) {
                    val change = ((target - (current[key] ?: 0.0)) / 50).toInt()
                    val action = if (change > 0) R.string.player_increase else R.string.player_decrease
                    repeat(kotlin.math.abs(change)) {
                        compose.onNodeWithContentDescription(compose.activity.getString(action, label)).tapForRender()
                        compose.waitForIdle()
                    }
                }
                amount("leisure", "Lazer", first)
                amount("savings", "Reserva", second)
            } else {
                compose
                    .onNode(
                        SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress),
                    ).performSemanticsAction(SemanticsActions.SetProgress) { check(it(((first - 6) / 2).toFloat())) }
                compose.waitForIdle()
            }
            val answer =
                player.state.value
                    ?.answers
                    ?.get(id) as? LessonAnswer.Activity
            check(answer?.answer.controls?.get(if (june) "leisure" else "R") == first)
        }
        compose.waitForIdle()
        compose.runOnIdle { player.dispatch(LessonAction.Continue) }
        shot("bridge")
        tap(R.string.player_start_this_lesson)
        shot("start")
        if (june) {
            compose.mainClock.advanceTimeBy(91_000)
            compose.waitForIdle()
            check(
                player.state.value
                    ?.revealed
                    ?.get(id) == 1,
            )
        } else {
            tap(R.string.activities_code_hint)
        }
        shot("hint")
        adjust(if (june) 100.0 else 20.0)
        shot("edited")
        tap(R.string.activities_code_hint)
        shot("later")
        compose.runOnIdle {
            api.runPlace = requireNotNull(player.state.value?.localPlace)
            visit++
        }
        shot("restored")
        if (june) {
            adjust(600.0)
            shot("over")
            adjust(100.0, 200.0)
            shot("complete")
            tap(R.string.player_see_result)
            shot("result")
            tap(R.string.player_action_try_again)
            adjust(0.0, 300.0)
            tap(R.string.player_see_result)
            shot("other")
        } else {
            tap(R.string.player_show_solution)
            shot("solution")
            tap(R.string.player_action_try_again)
            adjust(12.0)
            shot("complete")
            tap(R.string.player_action_check)
            shot("result")
            tap(R.string.player_action_try_again)
            adjust(20.0)
            tap(R.string.player_action_check)
            shot("miss")
        }
        val rounds = api.checks.map { it.second.retryRound }
        check(rounds == if (june) listOf(null, 0L) else listOf(null, 0L, 0L)) { "Unexpected practice rounds: $rounds" }
    }
}
