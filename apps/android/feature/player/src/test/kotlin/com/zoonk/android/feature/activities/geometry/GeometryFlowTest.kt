package com.zoonk.android.feature.activities.geometry

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.hasAppPlural
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class GeometryFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    private fun play(
        fixture: String,
        isCorrect: Boolean,
        restoration: StateRestorationTester,
    ) = harness.play(listOf(ActivityFixtures.step(fixture)), restoration = restoration) {
        grade = { _, _ -> checkResult(isCorrect, expected = ActivityFixtures.expected(fixture)) }
    }

    private fun add(element: String) = rule.onNodeWithContentDescription(element).performScrollTo().performClick()

    private fun buildCarbonDioxide() {
        add(appString(R.string.activities_geometry_molecule_add, carbon))
        add(appString(R.string.activities_geometry_molecule_add_bonded, oxygen, atom(carbon, 1)))
        add(appString(R.string.activities_geometry_molecule_add_bonded, oxygen, atom(carbon, 1)))
    }

    @Test
    fun moleculeBuilderKeepsItsUndoWhenAndroidRecreatesTheScreen() {
        val restoration = StateRestorationTester(rule)
        play("moleculeBuilder", isCorrect = true, restoration = restoration)

        buildCarbonDioxide()
        restoration.emulateSavedInstanceStateRestore()
        rule.onNodeWithContentDescription(appString(R.string.activities_geometry_molecule_undo)).performScrollTo().performClick()

        rule.onNode(hasAppPlural(R.plurals.activities_geometry_molecule_atom_bonds, 2, atom(oxygen, 2), null, null)).assertDoesNotExist()
        rule
            .onNodeWithContentDescription(
                appPlural(R.plurals.activities_geometry_molecule_atom_bonds, 2, atom(oxygen, 1), 1, 2),
            ).assertExists()
    }
}

private val carbon get() = appString(R.string.activities_geometry_element_carbon)
private val oxygen get() = appString(R.string.activities_geometry_element_oxygen)

/** An atom as the board names it, "Oxygen 1". */
private fun atom(
    element: String,
    number: Int,
): String = appString(R.string.activities_geometry_molecule_atom, element, "$number")
