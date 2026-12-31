package com.zoonk.android.feature.people

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.OwnSkill
import com.zoonk.api.models.PersonNews
import com.zoonk.api.models.ProfileSkill
import com.zoonk.api.models.ProjectSkill
import com.zoonk.api.models.PublicSkill
import com.zoonk.api.models.SkillLessons
import com.zoonk.api.models.SkillTestPassed
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate

/** What a skill says of itself, wherever it's listed. [level] is a language's, and [courseLevel] the one of the course it was learned in. */
data class SkillFacts(
    val name: String?,
    val targetLanguage: String?,
    val level: String?,
    val courseLevel: String?,
    val lessons: SkillLessons? = null,
    val test: SkillTestPassed? = null,
)

/** A level newer than the build is one nobody can name here, so it isn't said. */
private fun OwnSkill.Level.known() = value.takeIf { this != OwnSkill.Level.UNKNOWN_DEFAULT_OPEN_API }

val OwnSkill.facts get() = SkillFacts(name, targetLanguage, level?.known(), courseLevel?.value, lessons, test)

val ProfileSkill.facts
    get() =
        SkillFacts(
            name,
            targetLanguage,
            level?.takeIf { it != ProfileSkill.Level.UNKNOWN_DEFAULT_OPEN_API }?.value,
            courseLevel?.value,
            lessons,
            test,
        )

val PublicSkill.facts
    get() =
        SkillFacts(
            name,
            targetLanguage,
            level?.takeIf { it != PublicSkill.Level.UNKNOWN_DEFAULT_OPEN_API }?.value,
            courseLevel?.value,
            lessons,
            test,
        )

val ProjectSkill.facts get() = SkillFacts(name, targetLanguage, level = null, courseLevel = null)

/** A language is named in the reader's own. */
@Composable
fun SkillFacts.shownName(): String = name ?: targetLanguage?.let { languageName(it, currentLocale()) }.orEmpty()

@Composable
fun SkillFacts.levelName(): String? = level ?: courseLevel?.let { courseLevelName(it, audience = null) }

/** What stands behind a skill: its level, then the test passed here, or the lessons finished, with when. */
@Composable
fun SkillFacts.detail(): String {
    val locale = currentLocale()
    val tested = test
    val learned = lessons
    return listOfNotNull(
        levelName(),
        when {
            tested != null -> {
                stringResource(R.string.people_tested)
            }

            learned != null -> {
                pluralStringResource(R.plurals.people_lessons, learned.count.toInt(), formatNumber(learned.count.toDouble(), locale))
            }

            else -> {
                null
            }
        },
        (tested?.testedOn ?: learned?.finishedOn)?.month(),
    ).factsLine()
}

/** A test says its day in full; lessons finished read as they do on the row. */
@Composable
fun SkillFacts.line(): String {
    val tested = test ?: return detail()
    val day = formatDate(tested.testedOn.toJavaLocalDate(), currentLocale(), DateStyle.LongYear)
    return listOfNotNull(levelName(), stringResource(R.string.people_tested_on, day)).factsLine()
}

@Composable
private fun LocalDate.month(): String = formatDate(toJavaLocalDate(), currentLocale(), DateStyle.MonthShort)

/** What's newest on somebody's page, in the place of what they do. A kind of news newer than the build isn't one it can say. */
@Composable
fun PersonNews.headline(): String? =
    when (kind) {
        PersonNews.Kind.TEST -> {
            val level = level?.takeIf { it != PersonNews.Level.UNKNOWN_DEFAULT_OPEN_API }?.value
            val skill = SkillFacts(title, targetLanguage, level, courseLevel?.value)
            listOfNotNull(stringResource(R.string.people_passed_test, skill.shownName()), skill.levelName()).factsLine()
        }

        PersonNews.Kind.PROJECT, PersonNews.Kind.ROLE -> {
            title
        }

        PersonNews.Kind.UNKNOWN_DEFAULT_OPEN_API -> {
            null
        }
    }
