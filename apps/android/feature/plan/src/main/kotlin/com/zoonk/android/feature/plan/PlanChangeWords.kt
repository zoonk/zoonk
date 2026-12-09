package com.zoonk.android.feature.plan

import android.icu.text.ListFormatter
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.DAYS_PER_WEEK
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.format.planWeekday
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanEffect
import com.zoonk.api.models.PlanFinishPrecision
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.ChronoUnit
import kotlin.math.abs

/*
 * What a plan change says, as main's `use-change-sentence`, `use-effect-text` and their helpers
 * write it: one sentence for what it does, then what it moves. Shared by the Plan, Today and the
 * tutor's plan-change card.
 */

private val NEVER_APPLIED = setOf(PlanChange.Status.PROPOSED, PlanChange.Status.DECLINED, PlanChange.Status.REPLACED)

/**
 * What a plan change says: [title], the question a proposal asks or what an applied change did, and at most one [why].
 * A [general] title ("Change your plan?") names no change, so a line showing it says [why] too.
 */
data class ChangeWords(
    val title: String,
    val why: String?,
    val general: Boolean = false,
)

/**
 * Main's `useChangeWords`: a change nobody applied yet asks a question in the learner's words; once
 * applied it says what it did. What it moves is never said here: that's its effect ([PlanEffectDiff]).
 */
@Composable
fun planChangeWords(change: PlanChange): ChangeWords {
    val ops = change.operations.map { it.op }
    val first = ops.firstOrNull()

    if (change.kind == NOTICE_CHANGED) return noticeChangedWords(change)
    systemChangeSentence(change)?.let { return ChangeWords(it, null) }
    if (change.source == OWN_LEVEL_SOURCE && first is PlanOp.AddSkills) {
        return ChangeWords(stringResource(R.string.plan_change_own_level_first, shortList(first.names, ListKind.Topics)), null)
    }
    if (change.source == FOCUS_TEST_SOURCE && first is PlanOp.FocusAreas && first.areas.isNotEmpty()) {
        return ChangeWords(stringResource(R.string.plan_change_focus_test, joinList(first.areas)), null)
    }

    val statements = @Composable { ops.map { operationStatement(it) }.joinSentences() }
    if (change.status !in NEVER_APPLIED) {
        return ChangeWords(if (ops.isEmpty()) stringResource(R.string.plan_change_changed) else statements(), null)
    }

    estimatedDateQuestion(ops)?.let { return ChangeWords(it, change.reason) }
    val own = first?.takeIf { ops.size == 1 }?.let { operationQuestion(it) }
    if (own != null) return ChangeWords(own, change.reason ?: sourceReason(change))
    return ChangeWords(stringResource(R.string.plan_ask_change), change.reason ?: statements().ifEmpty { null }, general = true)
}

/** Main's `useSourceReason`: why a proposal the plan made by itself is asked, where it saved no reason of its own. */
@Composable
private fun sourceReason(change: PlanChange): String? =
    if (change.source == BALANCED_LANGUAGE_SOURCE) stringResource(R.string.plan_change_skipped_calls_reason) else null

/** The title alone, where a change shows in one line. */
@Composable
fun planChangeSentence(change: PlanChange): String = planChangeWords(change).title

/** What an applied change says under its sentence; a switch of whom the lessons are for says its rebuild instead. */
@Composable
fun planChangeAppliedLine(effect: PlanEffect?): String? =
    if (effect?.audience !=
        null
    ) {
        null
    } else {
        stringResource(R.string.plan_change_from_now_on)
    }

/** Whom lessons are written for, as the catalog names it: one name everywhere. */
@Composable
fun audienceName(practitioner: Boolean): String =
    stringResource(if (practitioner) R.string.catalog_for_professionals else R.string.catalog_for_everyone)

/** The switch's one question, wherever it's asked (Today's offer, Adjust plan's confirm). */
@Composable
fun audienceQuestion(practitioner: Boolean): String =
    stringResource(if (practitioner) R.string.plan_ask_lessons_professionals else R.string.plan_ask_lessons_everyone)

/** For a waiting change that would set the exam's official date: what the notice or calendar says. */
@Composable
fun planChangeOfficialDateLine(change: PlanChange): String? {
    val official = change.officialDate?.takeIf { change.status == PlanChange.Status.PROPOSED } ?: return null
    return stringResource(R.string.plan_change_official_date, longDate(official.date.toJavaLocalDate()))
}

private const val NOTICE_CHANGED = "noticeChanged"

/** The plan's own proposal to practice every skill evenly after the learner skipped most of their unit calls. */
private const val BALANCED_LANGUAGE_SOURCE = "unitCallSkips"
private const val OWN_LEVEL_SOURCE = "ownLevel"

/** A focus the learner's Focus test answers suggest, which they apply as "Update my plan". */
const val FOCUS_TEST_SOURCE = "focusTest"

@Composable
internal fun longDate(date: LocalDate): String = formatDate(date, currentLocale(), DateStyle.Long)

@Composable
internal fun joinList(items: List<String>): String = ListFormatter.getInstance(currentLocale()).format(items)

internal enum class ListKind { Lessons, Topics }

/** One name reads "X was added" and a list "X and Y were added", as on the web and iPhone. */
private fun addedStatement(count: Int): Int = if (count == 1) R.string.plan_change_topic_added else R.string.plan_change_topics_added

/**
 * Main's `useShortList`: three names and how many more. Topics drop the notice's numbering ("12
 * Noções…" read as a count); lessons count the rest without a unit.
 */
@Composable
internal fun shortList(
    listed: List<String>,
    kind: ListKind,
    named: Int = NAMED,
): String {
    val names = if (kind == ListKind.Topics) listed.map(::topicWords) else listed
    val shown = names.take(named)
    val more = names.size - shown.size
    if (more == 0) return joinList(shown)
    val first = shown.joinToString(", ")
    return if (kind == ListKind.Lessons) {
        pluralStringResource(R.plurals.plan_change_names_and_more, more, first, more)
    } else {
        pluralStringResource(R.plurals.plan_change_names_and_more_topics, more, first, more)
    }
}

private const val NAMED = 3

@Composable
private fun examples(names: List<String>): String = joinList(names.take(NAMED))

/** A notice's item number or code before a topic ("1.2", "H18 –"), never a year opening one. */
internal fun topicWords(name: String): String = (ITEM_NUMBER.matchEntire(name) ?: ITEM_CODE.matchEntire(name))?.groupValues?.get(2) ?: name

private val ITEM_NUMBER = Regex("""^\s*(\d{1,3}(?:\.\d{1,3})*)\.?\s+(\S.*)$""", RegexOption.DOT_MATCHES_ALL)
private val ITEM_CODE = Regex("""^\s*([A-Z]{1,3}\d{1,3})\s*[-–—:]\s+(\S.*)$""", RegexOption.DOT_MATCHES_ALL)

/** Main's `useEstimatedDateQuestion`: a notice that gives only a likely date asks about that date; every other date reads as any date. */
@Composable
private fun estimatedDateQuestion(ops: List<PlanOp>): String? {
    val day = ops.filterIsInstance<PlanOp.NoticeDate>().firstOrNull()?.takeIf { it.estimated } ?: return null
    return stringResource(R.string.plan_ask_exam_date_around, longDate(day.date))
}

/** The plan followed the exam's guide by itself: what left it, by name, never as a count of lessons. */
@Composable
private fun noticeChangedWords(change: PlanChange): ChangeWords {
    val removed = change.effect?.noticeRemoved.orEmpty()
    val notice = change.examDocument == ExamDocument.NOTICE
    val title = stringResource(if (notice) R.string.plan_change_now_follows_notice else R.string.plan_change_now_follows_guide)
    // Every name, however many: nothing else says what left the plan.
    return ChangeWords(title, if (removed.isEmpty()) null else stringResource(R.string.plan_change_out_of_plan, joinList(removed)))
}

@Composable
fun noticeDayText(
    date: LocalDate,
    estimated: Boolean,
): String =
    stringResource(
        if (estimated) R.string.plan_change_likely_date else R.string.plan_change_notice_says,
        longDate(date).replace('\u00A0', ' '),
    )

/** Main's `useOperationQuestion`: a change nobody applied yet is a question; null when the operation has none of its own. */
@Composable
private fun operationQuestion(op: PlanOp): String? =
    when (op) {
        is PlanOp.AddSkills -> {
            stringResource(R.string.plan_ask_add_topics, shortList(op.names, ListKind.Topics))
        }

        is PlanOp.FocusAreas -> {
            if (op.areas.isEmpty()) {
                stringResource(
                    R.string.plan_ask_remove_focus,
                )
            } else {
                stringResource(R.string.plan_ask_focus, focusNames(op))
            }
        }

        is PlanOp.ReduceAreas -> {
            stringResource(R.string.plan_ask_less_time, joinList(op.areas))
        }

        is PlanOp.SkipAreas -> {
            stringResource(R.string.plan_ask_skip_areas, joinList(op.areas))
        }

        is PlanOp.RestoreAreas -> {
            stringResource(R.string.plan_ask_restore_areas, joinList(op.areas))
        }

        is PlanOp.AreaStart -> {
            stringResource(if (op.pastBasics) R.string.plan_ask_skip_basics else R.string.plan_ask_from_basics, joinList(op.areas))
        }

        is PlanOp.TargetDate -> {
            stringResource(R.string.plan_ask_exam_date, longDate(op.date))
        }

        is PlanOp.NoticeDate -> {
            stringResource(R.string.plan_ask_exam_date, longDate(op.date))
        }

        is PlanOp.FullCourse -> {
            stringResource(if (op.fullCourse) R.string.plan_ask_keep_studying else R.string.plan_ask_end_at_exam)
        }

        is PlanOp.PracticeBias -> {
            stringResource(if (op.bias == "morePractice") R.string.plan_ask_more_practice else R.string.plan_ask_more_explanation)
        }

        is PlanOp.DifficultyBias -> {
            stringResource(
                when (op.bias) {
                    "harder" -> R.string.plan_ask_harder
                    "easier" -> R.string.plan_ask_easier
                    else -> R.string.plan_ask_usual_difficulty
                },
            )
        }

        is PlanOp.SkipActivities -> {
            stringResource(R.string.plan_ask_skip_activities, activityList(op.activities))
        }

        is PlanOp.RestoreActivities -> {
            stringResource(R.string.plan_ask_restore_activities, activityList(op.activities))
        }

        is PlanOp.BaseChoices -> {
            stringResource(R.string.plan_ask_prerequisites)
        }

        is PlanOp.Aim -> {
            stringResource(R.string.plan_ask_aim, op.aim)
        }

        is PlanOp.Audience -> {
            audienceQuestion(op.audience == PRACTITIONER)
        }

        is PlanOp.LanguageFocus -> {
            stringResource(if (op.focus == CONVERSATION) R.string.plan_ask_conversation_focus else R.string.plan_ask_balanced_focus)
        }

        is PlanOp.Extras -> {
            stringResource(if (op.skillIds.isEmpty()) R.string.plan_ask_remove_extras else R.string.plan_extra_offer_title)
        }

        else -> {
            null
        }
    }

/** A focus names its subjects by the parts the learner sees. */
@Composable
private fun focusNames(op: PlanOp.FocusAreas): String =
    joinList(
        op.areas.map { area ->
            op.parts.firstOrNull { it.area == area }?.name
                ?: area
        },
    )

/** Main's `useOperationStatement`: what an applied operation did. */
@Composable
private fun operationStatement(op: PlanOp): String =
    when (op) {
        is PlanOp.Aim -> {
            stringResource(R.string.plan_change_aim, op.aim)
        }

        is PlanOp.Audience -> {
            stringResource(
                if (op.audience == PRACTITIONER) R.string.plan_change_lessons_professionals else R.string.plan_change_lessons_everyone,
            )
        }

        is PlanOp.LanguageFocus -> {
            stringResource(if (op.focus == CONVERSATION) R.string.plan_change_conversation_focus else R.string.plan_change_balanced_focus)
        }

        is PlanOp.SkipActivities -> {
            stringResource(R.string.plan_change_activities_left_out, activityList(op.activities))
        }

        is PlanOp.RestoreActivities -> {
            stringResource(R.string.plan_change_activities_back, activityList(op.activities))
        }

        is PlanOp.PracticeBias -> {
            stringResource(if (op.bias == "morePractice") R.string.plan_change_more_practice else R.string.plan_change_more_explanation)
        }

        is PlanOp.DifficultyBias -> {
            difficultySentence(op.bias)
        }

        is PlanOp.WrittenCadence -> {
            stringResource(
                when (op.cadence) {
                    "biweekly" -> R.string.plan_change_writing_biweekly
                    "finalWeeks" -> R.string.plan_change_writing_final_weeks
                    else -> R.string.plan_change_writing_weekly
                },
            )
        }

        is PlanOp.AddSkills -> {
            stringResource(addedStatement(op.names.size), shortList(op.names, ListKind.Topics))
        }

        PlanOp.FollowNotice -> {
            stringResource(R.string.plan_change_follows_guide)
        }

        is PlanOp.NoticeDate -> {
            stringResource(R.string.plan_change_exam_date, longDate(op.date))
        }

        is PlanOp.Tools -> {
            toolSentence(op.tools)
        }

        is PlanOp.Extras -> {
            stringResource(if (op.skillIds.isEmpty()) R.string.plan_change_extras_removed else R.string.plan_change_extras_added)
        }

        is PlanOp.ExamChoice -> {
            stringResource(R.string.plan_change_exam_choice, op.group, joinList(op.subjects))
        }

        is PlanOp.TargetDate -> {
            stringResource(R.string.plan_change_exam_date, longDate(op.date))
        }

        is PlanOp.FullCourse -> {
            stringResource(if (op.fullCourse) R.string.plan_change_full_course else R.string.plan_change_ends_at_exam)
        }

        is PlanOp.BaseChoices -> {
            baseChoicesSentence(op.choices)
        }

        is PlanOp.FocusAreas -> {
            if (op.areas.isEmpty()) {
                stringResource(
                    R.string.plan_change_no_focus,
                )
            } else {
                stringResource(R.string.plan_change_more_time_for, focusNames(op))
            }
        }

        is PlanOp.ReduceAreas -> {
            stringResource(R.string.plan_change_less_time_for, joinList(op.areas))
        }

        is PlanOp.SkipAreas -> {
            stringResource(
                if (op.areas.size ==
                    1
                ) {
                    R.string.plan_change_area_left_out
                } else {
                    R.string.plan_change_areas_left_out_many
                },
                joinList(op.areas),
            )
        }

        is PlanOp.RestoreAreas -> {
            stringResource(addedStatement(op.areas.size), joinList(op.areas))
        }

        is PlanOp.AreaStart -> {
            stringResource(
                when {
                    op.pastBasics -> R.string.plan_change_start_past_basics
                    op.areas.size == 1 -> R.string.plan_change_area_from_basics
                    else -> R.string.plan_change_areas_from_basics
                },
                joinList(op.areas),
            )
        }

        PlanOp.Unknown -> {
            stringResource(R.string.plan_change_changed)
        }
    }

@Composable
private fun activityList(activities: List<String>): String =
    joinList(
        activities.map {
            stringResource(
                when (it) {
                    "vocabulary" -> R.string.plan_activity_vocabulary
                    "listening" -> R.string.plan_activity_listening
                    "writing" -> R.string.plan_activity_writing
                    else -> R.string.plan_activity_speaking
                },
            )
        },
    )

@Composable
fun difficultySentence(bias: String): String =
    stringResource(
        when (bias) {
            "harder" -> R.string.plan_change_harder
            "easier" -> R.string.plan_change_easier
            else -> R.string.plan_change_usual_difficulty
        },
    )

@Composable
private fun baseChoicesSentence(choices: List<BaseChoice>): String {
    fun count(choice: String) = choices.count { it.choice == choice }
    val deep = count("deep")
    val essential = count("essential")
    val quick = count("quick")
    val skip = count("skip")
    return listOfNotNull(
        if (deep > 0) pluralStringResource(R.plurals.plan_change_bases_deep, deep, deep) else null,
        if (essential > 0) pluralStringResource(R.plurals.plan_change_bases_essential, essential, essential) else null,
        if (quick > 0) pluralStringResource(R.plurals.plan_change_bases_quick, quick, quick) else null,
        if (skip > 0) pluralStringResource(R.plurals.plan_change_bases_skip, skip, skip) else null,
    ).let { stringResource(R.string.plan_change_bases, joinList(it)) }
}

@Composable
private fun toolSentence(tools: List<ToolPick>): String {
    val names = joinList(tools.map { it.name })
    val first = tools.firstOrNull()
    val system = first?.system
    return when {
        first?.choice == "setup" && system != null -> stringResource(R.string.plan_change_tool_setup, names, systemName(system))
        first?.choice == "have" -> stringResource(R.string.plan_change_tool_have, names)
        else -> stringResource(R.string.plan_change_tool_none, names)
    }
}

/** Main's `useSystemName`: `phone` is a phone with no computer. */
@Composable
fun systemName(system: String): String =
    when (system) {
        "chromebook" -> stringResource(R.string.plan_system_chromebook)
        "linux" -> stringResource(R.string.plan_system_linux)
        "macos" -> stringResource(R.string.plan_system_macos)
        "phone" -> stringResource(R.string.plan_system_phone)
        else -> stringResource(R.string.plan_system_windows)
    }

/** Main's `useSystemChangeSentence`: a change the plan made by itself says why in one sentence; what moved is its effect. */
@Composable
private fun systemChangeSentence(change: PlanChange): String? {
    val effect = change.effect
    return when (change.kind) {
        "estimateUpdated" -> {
            if (effect != null &&
                effect.lessonsAdded != effect.lessonsRemoved
            ) {
                stringResource(R.string.plan_change_estimate_updated)
            } else {
                null
            }
        }

        "testedOut" -> {
            val lessons = change.lessonsSkipped.toInt()
            pluralStringResource(R.plurals.plan_change_tested_out, lessons, lessons)
        }

        "relearn" -> {
            val lessons = change.lessonsSkipped.toInt()
            if (lessons > 0) {
                stringResource(
                    R.string.plan_change_skipped_and_back,
                    pluralStringResource(R.plurals.plan_change_tested_out, lessons, lessons),
                    relearnSentence(effect),
                )
            } else {
                relearnSentence(effect)
            }
        }

        "coverageChanged" -> {
            stringResource(if (effect?.fromPlacement == true) R.string.plan_change_from_test else R.string.plan_change_changed)
        }

        else -> {
            null
        }
    }
}

@Composable
private fun relearnSentence(effect: PlanEffect?): String {
    val areas = effect?.topicsAdded.orEmpty()
    val topics = areas.flatMap { area -> area.topics.map(::topicWords) }
    if (topics.size <= MAX_NAMED_TOPICS) {
        return pluralStringResource(R.plurals.plan_change_relearn_topics, topics.size, joinList(topics))
    }
    val named = areas.take(MAX_NAMED_SUBJECTS).map { it.area }
    val more = areas.size - named.size
    val subjects = named + if (more > 0) listOf(pluralStringResource(R.plurals.plan_change_other_subjects, more, more)) else emptyList()
    return pluralStringResource(R.plurals.plan_change_relearn_subjects, topics.size, topics.size, joinList(subjects))
}

private const val MAX_NAMED_TOPICS = 3
private const val MAX_NAMED_SUBJECTS = 3

/**
 * Main's `countLessons` and `useNames`: lessons added and left out. Without a date the plan keeps every
 * lesson, so it has fewer or more of them, never "left out". When names aren't one per lesson, a
 * few are examples ("such as A, B and C"). Beside a diff ([named]), which counts them first, only a
 * sentence naming the lessons left out says more.
 */
@Composable
fun lessonsText(
    effect: PlanEffect?,
    byDate: Boolean = true,
    named: Boolean = false,
): String? {
    val added = (effect?.lessonsAdded ?: 0).toInt()
    val about = effect?.lessonsAddedEstimated == true
    val removed = (effect?.lessonsRemoved ?: 0).toInt()
    val leftOut = effect?.lessonsLeftOut.orEmpty()
    val someOf = leftOut.size != removed
    val names =
        if (leftOut.isEmpty()) {
            null
        } else if (someOf) {
            examples(leftOut)
        } else {
            shortList(leftOut, ListKind.Lessons)
        }
    val unwritten =
        effect
            ?.unwrittenLeftOut
            .orEmpty()
            .map {
                pluralStringResource(R.plurals.plan_change_unwritten_skill, it.lessons.toInt(), it.skill, it.lessons.toInt())
            }.let {
                if (it.isEmpty()) null else stringResource(R.string.plan_change_unwritten, joinList(it))
            }
    if (named) {
        // Beside a diff, which already counts them, only the names say more. Lessons swapped within a
        // skill remove none in total, so the diff has no count for them and the names keep "and N more".
        val shown = if (removed == 0 && leftOut.isNotEmpty()) shortList(leftOut, ListKind.Lessons) else names
        val left =
            shown?.let {
                stringResource(
                    if (someOf &&
                        removed > 0
                    ) {
                        R.string.plan_change_left_out_include
                    } else {
                        R.string.plan_change_left_out
                    },
                    it,
                )
            }
        return listOfNotNull(left, unwritten).joinSentences().ifEmpty { null }
    }

    val counts = lessonCounts(added, about, removed, names, someOf, byDate)
    // Counts net skill by skill, so a lesson swapped within its skill still needs its name.
    val netted =
        if (removed == 0 && leftOut.isNotEmpty()) {
            lessonCounts(0, false, leftOut.size, shortList(leftOut, ListKind.Lessons), someOf = false, byDate = true)
        } else {
            null
        }
    return listOfNotNull(counts, netted, unwritten).joinSentences().ifEmpty { null }
}

@Composable
private fun lessonCounts(
    added: Int,
    about: Boolean,
    removed: Int,
    names: String?,
    someOf: Boolean,
    byDate: Boolean,
): String? {
    val addedWords =
        when {
            byDate && about -> pluralStringResource(R.plurals.plan_change_adds_about, added, added)
            byDate -> pluralStringResource(R.plurals.plan_change_adds, added, added)
            about -> pluralStringResource(R.plurals.plan_change_about_more_lessons, added, added)
            else -> pluralStringResource(R.plurals.plan_change_more_lessons, added, added)
        }
    val removedWords =
        if (byDate) {
            pluralStringResource(R.plurals.plan_change_leaves_out, removed, removed)
        } else {
            pluralStringResource(R.plurals.plan_change_fewer_lessons, removed, removed)
        }
    val both = added > 0 && removed > 0
    return when {
        both && byDate -> {
            val counts = pluralStringResource(R.plurals.plan_change_adds_and_leaves_out, removed, addedWords, removed)
            withNames(counts, names, someOf)
        }

        both -> {
            val counts =
                stringResource(
                    R.string.plan_change_more_and_fewer,
                    addedWords,
                    pluralStringResource(R.plurals.plan_change_fewer, removed, removed),
                )
            withNames(counts, names, someOf)
        }

        added > 0 -> {
            stringResource(R.string.plan_change_sentence, addedWords)
        }

        removed > 0 -> {
            withNames(removedWords, names, someOf)
        }

        else -> {
            null
        }
    }
}

@Composable
private fun withNames(
    counts: String,
    names: String?,
    someOf: Boolean,
): String =
    when {
        names == null -> stringResource(R.string.plan_change_sentence, counts)
        someOf -> stringResource(R.string.plan_change_such_as, counts, names)
        else -> stringResource(R.string.plan_change_named, counts, names)
    }
