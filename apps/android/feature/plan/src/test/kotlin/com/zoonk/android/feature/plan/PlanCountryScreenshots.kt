package com.zoonk.android.feature.plan

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.CountryStore
import com.zoonk.android.feature.country.LocalCountryCatalog
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.GoalAudience
import com.zoonk.api.models.GoalContentCountry
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.LearningProfileSuggestedInner
import com.zoonk.api.models.PathGoalExamCountry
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

/** Review screenshots of a goal's country on the Plan, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PlanCountryScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1000dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h1000dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200", interactive = false)
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expanded() = capture("expanded", interactive = false)

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-night-xhdpi")
    fun expandedDark() = capture("expanded-dark", dark = true, interactive = false)

    private val brasil = LearningProfileSuggestedInner("BR", "Brazil", null)
    private val portugal =
        LearningProfileSuggestedInner(
            "PT",
            "Portugal",
            LearningProfileSuggestedInner.Tag.HOME,
        )

    private val country =
        GoalContentCountry(
            "PT",
            "Portugal",
            editable = true,
            kind = GoalContentCountry.Kind.CONTENT,
            source = GoalContentCountry.Source.PICKED,
        )

    private fun capture(
        suffix: String,
        dark: Boolean = false,
        interactive: Boolean = true,
    ) {
        val summary = learnerSummary(title = "Manage personal finances")

        fun goal(rebuild: LearnerSummaryGoal.Rebuild) =
            summary.goals.first().copy(
                contentCountry = country,
                countryDependent = true,
                rebuild = rebuild,
                suggested = listOf(portugal, brasil),
            )
        val exam =
            summary.goals.first().copy(
                kind = LearnerSummaryGoal.Kind.EXAM,
                title = "Ingreso a la UBA",
                displayName = "Ingreso a la UBA",
                contentCountry =
                    GoalContentCountry(
                        "AR",
                        "Argentina",
                        editable = false,
                        kind = GoalContentCountry.Kind.EXAM,
                        source = GoalContentCountry.Source.SAID,
                    ),
            )
        val general =
            summary.goals.first().copy(
                title = "Learn Python",
                displayName = "Learn Python",
                examplesCountry = PathGoalExamCountry("PT", "Portugal"),
            )
        val pages =
            linkedMapOf(
                "plan-rebuild-preparing" to (goal(LearnerSummaryGoal.Rebuild.PREPARING) to RebuildNotice.Shown(PlanRebuild.Preparing)),
                "plan-rebuild-failed" to (goal(LearnerSummaryGoal.Rebuild.FAILED) to RebuildNotice.Shown(PlanRebuild.Failed)),
                "plan-rebuild-limit" to (goal(LearnerSummaryGoal.Rebuild.LIMIT_REACHED) to RebuildNotice.Shown(PlanRebuild.LimitReached)),
                "plan-rebuild-sign-up" to
                    (goal(LearnerSummaryGoal.Rebuild.SIGN_UP_REQUIRED) to RebuildNotice.Shown(PlanRebuild.SignUpRequired)),
                "plan-rebuild-ready" to (goal(LearnerSummaryGoal.Rebuild.NONE) to RebuildNotice.Ready),
                "plan-country-exam" to (exam to null),
                "plan-country-examples" to (general to null),
            )
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val countries =
            CountryStore(
                {
                    listOf(
                        CountryChoice("AR", "Argentina"),
                        CountryChoice("BR", "Brazil"),
                        CountryChoice("US", "United States"),
                        CountryChoice("AE", "United Arab Emirates"),
                        CountryChoice("GB", "United Kingdom"),
                    )
                },
                cache,
            )
        var shown by mutableStateOf<String?>(pages.keys.first())
        var audience by mutableStateOf<PlanRebuild?>(null)

        compose.setContent {
            val navigator = rememberAppNavigator()
            ZoonkTheme(darkTheme = dark) {
                CompositionLocalProvider(LocalCountryCatalog provides countries.catalog) {
                    Surface {
                        val name = shown
                        val switching = audience
                        if (switching != null) {
                            PlanAudienceChoice(
                                GoalAudience(GoalAudience.Built.GENERAL, choice = null, GoalAudience.Switching.PRACTITIONER),
                                switching,
                                PlanEdits(),
                                remember { EditorDrafts() },
                                Modifier.padding(16.dp),
                            )
                        } else if (name == null) {
                            EditorRows(goal(LearnerSummaryGoal.Rebuild.NONE), general)
                        } else {
                            val (goal, rebuild) = pages.getValue(name)
                            val page = PlanPageState(goal, learnPlan(), summary.copy(goals = listOf(goal)))
                            PlanContent(
                                page = page,
                                standing = null,
                                structure = null,
                                links = PlanLinks(navigator, page),
                                resume = Resume.Plain,
                                isSaving = false,
                                onSetStatus = {},
                                onAdjust = {},
                                rebuild = rebuild,
                            )
                        }
                    }
                }
            }
        }
        pages.keys.forEach { name ->
            shown = name
            compose.waitForIdle()
            write("$name-$suffix", compose.onRoot().captureRender().asAndroidBitmap())
        }
        shown = null
        compose.waitForIdle()
        write("plan-country-editor-$suffix", compose.onRoot().captureRender().asAndroidBitmap())
        listOf(PlanRebuild.Preparing, PlanRebuild.Failed, PlanRebuild.LimitReached, PlanRebuild.SignUpRequired).forEach {
            audience = it
            compose.waitForIdle()
            write("plan-audience-${it.name.lowercase()}-$suffix", compose.onRoot().captureRender().asAndroidBitmap())
        }
        audience = null
        compose.waitForIdle()
        if (!interactive) return

        compose.onNode(hasText(appString(R.string.country_label)) and hasClickAction()).tapForRender()
        compose.waitForIdle()
        write("plan-country-picker-$suffix", compose.onNode(isDialog()).captureRender().asAndroidBitmap())
        compose.onNode(hasSetTextAction()).performTextInput("uni")
        compose.waitForIdle()
        write("plan-country-picker-search-$suffix", compose.onNode(isDialog()).captureRender().asAndroidBitmap())
        compose.onAllNodesWithText("United Kingdom").onFirst().tapForRender()
        compose.waitForIdle()
        write("plan-country-confirm-$suffix", compose.onAllNodes(isDialog())[1].captureRender().asAndroidBitmap())
    }

    @androidx.compose.runtime.Composable
    private fun EditorRows(
        goal: LearnerSummaryGoal,
        general: LearnerSummaryGoal,
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            ContentCountryRow(
                goal.editorState(plan()),
                goal.contentCountry!!,
                remember {
                    EditorDrafts()
                },
                onPick = {},
                pending = false,
                failed = false,
            )
            CountryFacts(general.editorState(plan()))
        }
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }
}
