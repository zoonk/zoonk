package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.data.waitFor
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.activities.code.ScriptedCodeRuns
import com.zoonk.android.feature.activities.code.ScriptedSandbox
import com.zoonk.android.feature.player.steps.LessonFigure
import com.zoonk.android.feature.tutor.LocalTutorDrawing
import com.zoonk.android.feature.tutor.TutorConversation
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.tutor.TutorThread
import com.zoonk.android.feature.tutor.TutorTurn
import com.zoonk.android.feature.tutor.thread
import com.zoonk.android.feature.tutor.turn
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TutorFigure
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

internal const val DRAWING_STEP = "00000000-0000-4000-8000-000000000003"

internal val tableDrawing =
    Json.parseToJsonElement(
        """{"template":"table","fields":{"headings":["Input","Output"],"rows":[["0","1"],["1","4"],["2","7"],["3","10"]]}}""",
    )

internal val functionDrawing =
    Json.parseToJsonElement(
        """
        {"template":"formulaModel","fields":{
          "title":"A function machine",
          "variables":[{"name":"x","label":"Input","initial":2,"min":0,"max":5,"step":1}],
          "outputs":[{"id":"y","label":"Output","formula":"3*x+1"}],
          "shapes":{"alt":"The output bar grows by three for each input unit.","items":[
            {"kind":"rectangle","x":"12","y":"80","width":"54","height":"40","tone":"secondary"},
            {"kind":"text","x":"21","y":"105","size":"15","text":"Input","tone":"ink"},
            {"kind":"line","x":"68","y":"100","x2":"103","y2":"100","arrow":true,"tone":"ink"},
            {"kind":"rectangle","x":"108","y":"68","width":"90","height":"64"},
            {"kind":"text","x":"123","y":"106","size":"18","text":"×3 + 1","tone":"ink"},
            {"kind":"line","x":"201","y":"100","x2":"236","y2":"100","arrow":true,"tone":"ink"},
            {"kind":"rectangle","x":"245","y":"166-(3*x+1)*9","width":"58","height":"(3*x+1)*9"},
            {"kind":"text","x":"249","y":"187","size":"15","text":"Output","tone":"ink"}
          ]}}}
        """.trimIndent(),
    )

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LessonDrawingScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() {
        val folder = System.getProperty("zoonk.shots").orEmpty()
        assumeTrue(folder.isNotEmpty())
        val app = AppContainer.preview(compose.activity, account = account(ANA))
        app.scope.launch { app.sessions.restore() }
        compose.waitFor { app.sessions.state.value is SessionState.SignedIn }
        val scope = TutorScope.Step(LESSON_ID, DRAWING_STEP, 1)
        val screens = mutableListOf<Pair<String, TutorTurn>>()

        fun card(
            name: String,
            form: TutorFigure.Form,
            request: String,
            content: JsonElement?,
            status: TutorFigure.Status = TutorFigure.Status.READY,
            decision: TeachingChange.Status = TeachingChange.Status.PROPOSED,
        ) {
            val figure = TutorFigure(content, form, UUID.randomUUID(), status)
            val change =
                TeachingChange(
                    canApply = content != null,
                    form = TeachingChange.Form.valueOf(form.name),
                    id = UUID.randomUUID(),
                    status = decision,
                )
            val question = turn(UUID.randomUUID().toString(), TutorTurn.Status.Completed, "Here you go.", request, TutorTurn.About.Step)
            val answer = question.copy(figure = figure, teachingChange = change)
            screens.add(name to answer)
        }
        val request = "Show this as a diagram."
        card("drawing", TutorFigure.Form.DIAGRAM, request, null, TutorFigure.Status.DRAWING)
        card("failed", TutorFigure.Form.DIAGRAM, request, null, TutorFigure.Status.FAILED)
        card("diagram", TutorFigure.Form.DIAGRAM, request, functionDrawing)
        card("applied", TutorFigure.Form.DIAGRAM, request, functionDrawing, decision = TeachingChange.Status.APPLIED)
        card("undone", TutorFigure.Form.DIAGRAM, request, functionDrawing, decision = TeachingChange.Status.UNDONE)
        card("table", TutorFigure.Form.TABLE, "Show a table of inputs and outputs.", tableDrawing)
        card(
            "worked",
            TutorFigure.Form.WORKED_STEPS,
            "Walk me through the steps.",
            Json.parseToJsonElement(
                """{"template":"workedSteps","fields":{"steps":["Start with 2.","Multiply by 3 to get 6.","Add 1 to get 7."]}}""",
            ),
        )

        fun activity(name: String) = Json.parseToJsonElement("""{"template":"$name","fields":${ActivityFixtures.fields(name)}}""")
        card("explorable", TutorFigure.Form.EXPLORABLE, "Let me try other interest rates.", activity("formulaModel"))
        card("timeline", TutorFigure.Form.TIMELINE, "Put the events on a timeline.", activity("timeline"))
        card("chart", TutorFigure.Form.CHART, "Show the change on a chart.", activity("chartReader"))
        card("code", TutorFigure.Form.CODE, "Show how to add these numbers in Python.", activity("codeRunner"))

        val sandbox = ScriptedSandbox(app.scope) { ScriptedSandbox.printed("5050\n") }.sandbox
        val runs = ScriptedCodeRuns()
        var index by mutableIntStateOf(-1)
        compose.setContent {
            ZoonkTheme {
                Surface {
                    val navigator = rememberAppNavigator()
                    CompositionLocalProvider(
                        LocalCodeSandbox provides sandbox,
                        LocalCodeRuns provides runs,
                        LocalTutorDrawing provides { drawing, id -> LessonFigure(drawing, id, navigator) },
                    ) {
                        if (index >= 0) key(index) { TutorConversation(scope, app, navigator, TutorIdentity("Zu", BuddyLook())) }
                    }
                }
            }
        }

        fun write(name: String) {
            val file = File(folder, "buddy-$name.png").apply { parentFile?.mkdirs() }
            writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
        }
        screens.forEachIndexed { i, (name, answer) ->
            compose.runOnIdle {
                app.tutor.threads[scope.thread].replace(TutorThread.Empty.copy(turns = listOf(answer)))
                index = i
            }
            compose.waitForIdle()
            compose.onAllNodesWithText(answer.question).onFirst().assertExists()
            write(name)
            if (name == "timeline") {
                compose.onNode(hasScrollToIndexAction()).performSemanticsAction(SemanticsActions.ScrollBy) { val _ = it(0f, 1000f) }
                compose.waitForIdle()
                write("timeline-end")
            }
            if (name == "code") {
                compose.onNodeWithText(appString(R.string.activities_code_run)).tapForRender()
                compose.waitForIdle()
                compose.mainClock.advanceTimeBy(600)
                compose.waitForIdle()
                write("code-output")
            }
        }
    }
}
