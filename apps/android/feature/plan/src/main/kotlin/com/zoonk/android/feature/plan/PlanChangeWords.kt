package com.zoonk.android.feature.plan

import android.icu.text.ListFormatter
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.api.models.PlanChange
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate

/*
 * What a plan change says, as main's `use-change-sentence`, `use-effect-text` and their helpers
 * write it: one sentence for what it does, then what it moves. Shared by the Plan, Today and the
 * tutor's plan-change card.
 */

private val NEVER_APPLIED = setOf(PlanChange.Status.PROPOSED, PlanChange.Status.DECLINED, PlanChange.Status.REPLACED)

data class ChangeWords(
    val title: String,
    val why: List<String> = emptyList(),
)

/**
 * Main's `useChangeWords`: a change nobody applied yet asks a question in the learner's words; once
 * applied it says what it did. What it moves is never said here: that's its effect ([PlanEffectDiff]).
 */
@Composable
fun planChangeWords(
    change: PlanChange,
    ops: List<PlanOp> = change.operations.map { it.op },
): ChangeWords {
    val first = ops.firstOrNull()

    systemChangeSentence(change)?.let { return ChangeWords(it) }
    if (change.source == OWN_LEVEL_SOURCE && first is PlanOp.AddSkills) {
        return ChangeWords(stringResource(R.string.plan_change_own_level_first, topicNames(first.names)))
    }
    if (change.source == FOCUS_TEST_SOURCE && first is PlanOp.FocusAreas && first.areas.isNotEmpty()) {
        return ChangeWords(stringResource(R.string.plan_change_focus_test, joinList(first.areas)))
    }

    if (change.status !in NEVER_APPLIED) {
        val title = ops.map { operationStatement(it) }.joinSentences().ifEmpty { stringResource(R.string.plan_change_changed) }
        return ChangeWords(title)
    }

    val reason = listOfNotNull(change.reason)
    val question = estimatedDateQuestion(ops) ?: ops.singleOrNull()?.let { operationQuestion(it) }
    if (question != null) return ChangeWords(question, reason)
    val why = reason.ifEmpty { ops.filterNot { it is PlanOp.AddMockTurns }.map { operationStatement(it) } }
    return ChangeWords(stringResource(R.string.plan_ask_change), why)
}

/** The title alone, where a change shows in one line. */
@Composable
fun planChangeSentence(change: PlanChange): String = planChangeWords(change).title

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
    val day = official.date.toJavaLocalDate()
    val target =
        change.operations
            .map { it.op }
            .filterIsInstance<PlanOp.TargetDate>()
            .lastOrNull()
            ?.date
    val line = if (target != null && target > day) R.string.plan_change_after_official_date else R.string.plan_change_official_date
    return stringResource(line, longDate(day))
}

private const val OWN_LEVEL_SOURCE = "ownLevel"

/** A focus the learner's Focus test answers suggest, which they apply as "Update my plan". */
const val FOCUS_TEST_SOURCE = "focusTest"

@Composable
internal fun longDate(date: LocalDate): String = formatDate(date, currentLocale(), DateStyle.Long)

@Composable
internal fun joinList(items: List<String>): String = ListFormatter.getInstance(currentLocale()).format(items)

/** One name reads "X was added" and a list "X and Y were added", as on the web and iPhone. */
private fun addedStatement(count: Int): Int = if (count == 1) R.string.plan_change_topic_added else R.string.plan_change_topics_added

/** Main's `useEstimatedDateQuestion`: a notice that gives only a likely date asks about that date; every other date reads as any date. */
@Composable
private fun estimatedDateQuestion(ops: List<PlanOp>): String? {
    val day = ops.filterIsInstance<PlanOp.NoticeDate>().firstOrNull()?.takeIf { it.estimated } ?: return null
    return stringResource(R.string.plan_ask_exam_date_around, longDate(day.date))
}

@Composable
fun noticeDayText(
    date: LocalDate,
    estimated: Boolean,
    dayNumber: Int?,
): String {
    val day = longDate(date).replace('\u00A0', ' ')
    val label = dayNumber?.let { stringResource(R.string.exam_day_time, stringResource(R.string.exam_format_day, it), day) } ?: day
    return stringResource(
        if (estimated) R.string.plan_change_likely_date else R.string.plan_change_notice_says,
        label,
    )
}

/** Learners date a mock by its weekday, and a move names two days in one sentence. */
@Composable
private fun mockDates(days: List<LocalDate>) = joinList(days.map { formatDate(it, currentLocale(), DateStyle.WeekdayDay) })

@Composable
private fun datedWords(
    until: LocalDate?,
    usual: Int,
    dated: Int,
): String = if (until == null) stringResource(usual) else stringResource(dated, longDate(until))

/** Main's `useOperationQuestion`: a change nobody applied yet is a question; null when the operation has none of its own. */
@Composable
private fun operationQuestion(op: PlanOp): String? =
    when (op) {
        is PlanOp.AddSkills -> {
            stringResource(R.string.plan_ask_add_topics, topicNames(op.names))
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
            stringResource(R.string.plan_ask_later, joinList(op.areas))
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

        is PlanOp.Practice -> {
            when (op.amount) {
                "off" -> datedWords(op.until, R.string.plan_ask_practice_off, R.string.plan_ask_practice_off_until)
                "less" -> datedWords(op.until, R.string.plan_ask_practice_less, R.string.plan_ask_practice_less_until)
                "more" -> datedWords(op.until, R.string.plan_ask_practice_more, R.string.plan_ask_practice_more_until)
                else -> datedWords(op.until, R.string.plan_ask_practice_usual, R.string.plan_ask_practice_usual_until)
            }
        }

        is PlanOp.Review -> {
            if (op.off) {
                datedWords(op.until, R.string.plan_ask_review_off, R.string.plan_ask_review_off_until)
            } else {
                stringResource(R.string.plan_ask_review_on)
            }
        }

        is PlanOp.MockCadence -> {
            stringResource(
                when (op.cadence) {
                    "weekly" -> R.string.plan_ask_mock_weekly
                    "off" -> R.string.plan_ask_mock_off
                    else -> R.string.plan_ask_mock_usual
                },
            )
        }

        is PlanOp.AddMockTurns -> {
            stringResource(R.string.plan_ask_mock_dates, mockDates(op.turns.map { it.from.toJavaLocalDate() }))
        }

        is PlanOp.RemoveMockTurns -> {
            stringResource(R.string.plan_ask_remove_mock_dates, mockDates(op.froms))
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

        is PlanOp.Practice -> {
            when (op.amount) {
                "off" -> datedWords(op.until, R.string.plan_change_practice_off, R.string.plan_change_practice_off_until)
                "less" -> datedWords(op.until, R.string.plan_change_practice_less, R.string.plan_change_practice_less_until)
                "more" -> datedWords(op.until, R.string.plan_change_practice_more, R.string.plan_change_practice_more_until)
                else -> datedWords(op.until, R.string.plan_change_practice_usual, R.string.plan_change_practice_usual_until)
            }
        }

        is PlanOp.Review -> {
            if (op.off) {
                datedWords(op.until, R.string.plan_change_review_off, R.string.plan_change_review_off_until)
            } else {
                stringResource(R.string.plan_change_review_on)
            }
        }

        is PlanOp.MockCadence -> {
            stringResource(
                when (op.cadence) {
                    "weekly" -> R.string.plan_change_mock_weekly
                    "off" -> R.string.plan_change_mock_off
                    else -> R.string.plan_change_mock_usual
                },
            )
        }

        is PlanOp.AddMockTurns -> {
            stringResource(R.string.plan_change_mock_dates, mockDates(op.turns.map { it.from.toJavaLocalDate() }))
        }

        is PlanOp.RemoveMockTurns -> {
            stringResource(R.string.plan_change_remove_mock_dates, mockDates(op.froms))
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
            stringResource(addedStatement(op.names.size), topicNames(op.names))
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
            pluralStringResource(R.plurals.plan_change_later, op.areas.size, joinList(op.areas))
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
    val known = change.lessonsKnown.toInt()
    val skipped = @Composable { pluralStringResource(R.plurals.plan_change_tested_out, known, known) }
    return when (change.kind) {
        "testedOut" -> {
            skipped()
        }

        "relearn" -> {
            val back = relearnSentence(change.effect?.topics.orEmpty())
            if (known > 0) stringResource(R.string.plan_change_skipped_and_back, skipped(), back) else back
        }

        else -> {
            null
        }
    }
}

@Composable
private fun relearnSentence(topics: List<String>): String =
    pluralStringResource(R.plurals.plan_change_relearn_topics, topics.size, topicNames(topics))
