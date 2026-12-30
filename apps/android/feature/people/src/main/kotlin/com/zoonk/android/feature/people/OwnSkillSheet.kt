package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.courseLevelName
import com.zoonk.android.feature.placementtest.TestOfferCard
import com.zoonk.android.feature.stages.levelName
import com.zoonk.android.feature.skilltest.SkillTestQuery
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowPlus
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Skeleton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnSkill
import com.zoonk.api.models.SkillTestOption
import com.zoonk.api.models.SkillTestOptions
import com.zoonk.api.models.SkillTestTarget
import java.time.ZoneId
import java.util.UUID
import kotlin.time.toJavaInstant

/** A skill of one's own: its test first, until it has one, and where it shows. */
@Composable
internal fun OwnSkillSheet(
    sheet: PageSheet.Skill,
    page: OwnPage,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val skill = page.skills.firstOrNull { it.id == UUID.fromString(sheet.id) }
    var isEditing by rememberSaveable { mutableStateOf(false) }
    if (sheet.isNew || skill == null || skill.test != null || isEditing) {
        EditSkillSheet(sheet, page, pages)
        return
    }
    val language = currentLocale().language
    val tests by app.skillTests.options[remember(skill.id, language) { SkillTestQuery(language, skillId = skill.id) }].collectShown()
    val isRead = tests is LoadState.Loaded || tests is LoadState.Failed || tests == LoadState.Empty
    // What they learned here that no test is of has only where it shows.
    if (!skill.isTyped && isRead && tests.value?.options.isNullOrEmpty()) {
        EditSkillSheet(sheet, page, pages)
        return
    }
    SkillToTest(skill, tests.value, isRead, pages, app, navigator) { isEditing = true }
}

/** A passed one shows its check on the page, one with a date can't start before it, and one newer than the build has no name here. */
private val SkillTestOption.canStart
    get() = testedAt == null && retryAt == null && target !is SkillTestTarget.SkillTestTargetUnknownValue

/** One without a check yet: the test that gives it one, at the level they finished or at the one they pick for words they typed. */
@Composable
private fun SkillToTest(
    skill: OwnSkill,
    tests: SkillTestOptions?,
    isRead: Boolean,
    pages: OwnPageViewModel,
    app: AppContainer,
    navigator: AppNavigator,
    onEdit: () -> Unit,
) {
    val name = skill.facts.shownName()
    val ready = tests?.options.orEmpty().filter { it.canStart }
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    val picked = ready.firstOrNull { it.key == chosen } ?: ready.firstOrNull { it.isSuggested } ?: ready.firstOrNull()
    val sender = rememberGoalSender(app, navigator)

    TitledSheet(
        name,
        onDismiss = pages::close,
        line = skill.facts.detail().ifEmpty { if (ready.size > 1) stringResource(R.string.skilltest_pick_level) else null },
        menu =
            if (skill.isTyped) {
                {
                    IconButton(onClick = onEdit) {
                        Icon(painterResource(R.drawable.ic_edit), contentDescription = stringResource(R.string.people_edit_skill))
                    }
                }
            } else {
                null
            },
        footer =
            if (picked == null && !skill.isTyped) {
                null
            } else {
                {
                    SheetFooter(failure = null) {
                        picked?.let {
                            Button(
                                onClick = {
                                    pages.close()
                                    navigator.open(it.route(skill.id.takeIf { skill.isTyped }))
                                },
                                modifier = Modifier.fillMaxWidth(),
                                size = ButtonSize.Large,
                            ) { Text(stringResource(R.string.skilltest_take)) }
                        }
                        if (skill.isTyped) {
                            LearnThisButton(
                                sender,
                                stringResource(R.string.people_learn_skill, name),
                                Modifier.fillMaxWidth(),
                                isQuiet = picked != null,
                            )
                        }
                    }
                }
            },
    ) {
        when {
            !isRead -> {
                Skeleton(Modifier.fillMaxWidth().height(88.dp), RoundedCornerShape(ZoonkRadius.xl))
            }

            tests != null -> {
                Offers(tests, ready, picked, onLearn = {
                    pages.close()
                    navigator.open(AppRoute.SkillTest(skillTestId = it))
                }) { chosen = it }
            }
        }
        val isUsed = skill.projectIds.isNotEmpty() || skill.roleIds.isNotEmpty()
        ListRow(
            headline = { Text(stringResource(if (isUsed) R.string.people_skill_used else R.string.skilltest_where_used)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = onEdit,
            leading = { MarkIcon(R.drawable.ic_image) },
            meta =
                if (skill.pictures.isEmpty() && skill.brands.isEmpty()) {
                    null
                } else {
                    { SkillWork(skill.pictures, skill.brands) }
                },
            chevron = isUsed,
            trailing = if (isUsed) null else ({ ListRowPlus() }),
        )
    }
}

@Composable
private fun Offers(
    tests: SkillTestOptions,
    ready: List<SkillTestOption>,
    picked: SkillTestOption?,
    /** Opens what's left to learn before the next try. */
    onLearn: (sittingId: String) -> Unit,
    onPick: (String) -> Unit,
) {
    val failed = tests.options.firstOrNull { it.failedId != null }
    when {
        ready.isEmpty() -> {
            failed?.let { option ->
                ListRow(
                    headline = { Text(stringResource(R.string.skilltest_next_try)) },
                    modifier = Modifier.bleed(LIST_ITEM_INSET),
                    onClick = { onLearn(option.failedId.toString()) },
                    leading = {
                        option.retryAt?.let { DateLeaf(it.toJavaInstant().atZone(ZoneId.systemDefault()).toLocalDate()) }
                    },
                    headlineStyle = MaterialTheme.typography.titleMedium,
                )
            }
        }

        ready.size == 1 -> {
            val rules = tests.passRules
            TestOfferCard(
                label = passForCheck(),
                picked = false,
                onPick = null,
                drawn =
                    mapOf(
                        CHECK to
                            InlineTextContent(
                                CHECK_ROOM,
                            ) { MarkIcon(R.drawable.ic_check, size = 16.dp, tint = MaterialTheme.colorScheme.tertiary) },
                    ),
                kind = LearnKind.Mock,
                minutes = (if (tests.moreTime) rules.extendedMinutes else rules.minutes).toInt(),
            )
        }

        else -> {
            val hasOneTitle = ready.map { it.title }.distinct().size == 1
            Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ready.forEach { option ->
                    TestOfferCard(
                        label = AnnotatedString(option.label(isTitled = !hasOneTitle)),
                        picked = option.key == picked?.key,
                        onPick = { onPick(option.key) },
                        line = option.line()?.let(::AnnotatedString),
                    )
                }
            }
        }
    }
}

/** What tells a level from the next: what its course starts with, or how far it goes in a language. */
@Composable
private fun SkillTestOption.line(): String? =
    when (val of = target) {
        is SkillTestTarget.SkillTestTargetLanguageLevelValue -> levelName(of.value.level.value)?.let { stringResource(it) }
        else -> topics.joinToString(", ").ifEmpty { null }
    }

private const val CHECK = "check"
private val CHECK_ROOM = Placeholder(16.sp, 16.sp, PlaceholderVerticalAlign.TextCenter)

/** "Pass for a ✓ on your page": the check itself, where the words leave its place. */
@Composable
private fun passForCheck(): AnnotatedString {
    val words = stringResource(R.string.skilltest_pass_for, CHECK_PLACE)
    return buildAnnotatedString {
        append(words.substringBefore(CHECK_PLACE))
        appendInlineContent(CHECK, "✓")
        append(words.substringAfter(CHECK_PLACE, ""))
    }
}

private const val CHECK_PLACE = "\u0001"

private val SkillTestOption.key: String
    get() =
        when (val of = target) {
            is SkillTestTarget.SkillTestTargetCourseValue -> "${of.value.courseId}:${of.value.courseLevel.value}"
            is SkillTestTarget.SkillTestTargetLanguageLevelValue -> of.value.level.value
            is SkillTestTarget.SkillTestTargetUnknownValue -> ""
        }

@Composable
private fun SkillTestOption.label(isTitled: Boolean): String {
    val (name, level) =
        when (val of = target) {
            is SkillTestTarget.SkillTestTargetCourseValue -> {
                title.orEmpty() to
                    courseLevelName(of.value.courseLevel.value, audience = null).orEmpty()
            }

            is SkillTestTarget.SkillTestTargetLanguageLevelValue -> {
                languageName(of.value.targetLanguage, currentLocale()) to
                    of.value.level.value
            }

            is SkillTestTarget.SkillTestTargetUnknownValue -> {
                title.orEmpty() to ""
            }
        }
    return if (isTitled) listOf(name, level).filter { it.isNotEmpty() }.factsLine() else level
}

private fun SkillTestOption.route(profileSkillId: UUID?): AppRoute =
    when (val of = target) {
        is SkillTestTarget.SkillTestTargetCourseValue -> {
            AppRoute.SkillTest(
                courseId = of.value.courseId.toString(),
                level = of.value.courseLevel.value,
                profileSkillId = profileSkillId?.toString(),
            )
        }

        is SkillTestTarget.SkillTestTargetLanguageLevelValue -> {
            AppRoute.SkillTest(
                targetLanguage = of.value.targetLanguage,
                level = of.value.level.value,
                profileSkillId = profileSkillId?.toString(),
            )
        }

        is SkillTestTarget.SkillTestTargetUnknownValue -> {
            AppRoute.Person()
        }
    }
