package com.zoonk.android.feature.people

import androidx.activity.ComponentActivity
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnSkill
import com.zoonk.api.models.PersonNews
import com.zoonk.api.models.ProfileInterest
import com.zoonk.api.models.ProfileSkill
import com.zoonk.api.models.ProjectSkill
import com.zoonk.api.models.PublicSkill
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

/** A page stays readable when something on it has a kind, a level or a color this build doesn't know. */
@RunWith(AndroidJUnit4::class)
class PeopleUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val shown by lazy { ShownWords(compose) }

    @Test
    fun aBeltOfANewColorIsNotDrawnOrNamed() {
        assertFalse(shown.isEmpty { BeltFact(knownValue("ProfileBelt.color")) })
        assertTrue(shown.isEmpty { BeltFact(unknownValue("ProfileBelt.color")) })
    }

    @Test
    fun aSkillAtANewLevelKeepsItsNameAndSaysNoLevel() {
        listOf(
            unknownValue<ProfileSkill>("ProfileSkill.level").copy(courseLevel = null).facts,
            unknownValue<ProfileSkill>("ProfileSkill.courseLevel").copy(level = null).facts,
            unknownValue<PublicSkill>("PublicSkill.level").copy(courseLevel = null).facts,
            unknownValue<PublicSkill>("PublicSkill.courseLevel").copy(level = null).facts,
            unknownValue<OwnSkill>("OwnSkill.level").copy(courseLevel = null).facts,
            unknownValue<OwnSkill>("OwnSkill.courseLevel").copy(level = null).facts,
        ).forEach { facts ->
            assertTrue(shown.isEmpty { facts.levelName()?.let { Text(it) } })
            assertEquals(listOf(NAME), shown.of { Text(facts.copy(name = NAME).shownName()) })
        }
        assertFalse(shown.isEmpty { knownValue<ProfileSkill>("ProfileSkill.level").facts.levelName()?.let { Text(it) } })
    }

    @Test
    fun aProjectsSkillNeverSaysItsLevel() {
        val known = knownValue<ProjectSkill>("ProjectSkill.level").copy(name = NAME)
        listOf(
            unknownValue<ProjectSkill>("ProjectSkill.level").copy(name = NAME),
            unknownValue<ProjectSkill>("ProjectSkill.courseLevel").copy(name = NAME),
        ).forEach { assertEquals(known.facts, it.facts) }
    }

    @Test
    fun newsOfANewKindGivesItsPlaceToWhatTheyDo() {
        assertTrue(shown.isEmpty { unknownValue<PersonNews>("PersonNews.kind").copy(title = NAME).headline()?.let { Text(it) } })
        assertEquals(listOf(NAME), shown.of { Text(knownValue<PersonNews>("PersonNews.kind").copy(title = NAME).headline().orEmpty()) })
    }

    @Test
    fun newsOfATestAtANewLevelSaysTheTestAlone() {
        val passed = appString(R.string.people_passed_test, NAME)
        listOf(
            unknownValue<PersonNews>("PersonNews.level").copy(courseLevel = null),
            unknownValue<PersonNews>("PersonNews.courseLevel").copy(level = null),
        ).forEach { news ->
            val test = news.copy(kind = PersonNews.Kind.TEST, title = NAME)
            assertEquals(listOf(passed), shown.of { Text(test.headline().orEmpty()) })
        }
    }

    @Test
    fun aPageTakenDownForANewReasonSaysItBreaksOurRules() {
        val words = shown.of { RemovedNotice(unknownValue<OwnPage>("OwnPage.removedReason").removedReason) }
        assertTrue(appString(R.string.people_removed_other, appString(R.string.people_our_rules)) in words)
    }

    @Test
    fun anInterestOfANewKindKeepsItsPlaceInTheList() {
        val interests =
            listOf(
                knownValue<ProfileInterest>("ProfileInterest.verb").copy(title = NAME),
                unknownValue<ProfileInterest>("ProfileInterest.verb").copy(id = UUID.randomUUID(), title = OTHER),
            )
        val words = shown.of { LazyVerticalGrid(GridCells.Fixed(1)) { interests(interests, picked = null, onKind = {}, navigate = {}) } }
        assertTrue(words.containsAll(listOf(NAME, OTHER)))
    }

    private companion object {
        const val NAME = "Wound care"
        const val OTHER = "Torto Arado"
    }
}
