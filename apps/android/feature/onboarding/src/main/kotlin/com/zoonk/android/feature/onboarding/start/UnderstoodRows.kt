package com.zoonk.android.feature.onboarding.start

import android.content.res.Resources
import android.icu.text.ListFormatter
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.pickable
import com.zoonk.android.feature.stages.languageAimTitle
import com.zoonk.android.feature.stages.varietyNote
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.format.varietyName
import com.zoonk.api.models.GoalContentCountry
import com.zoonk.api.models.InstrumentChoice
import com.zoonk.api.models.LanguageAim
import com.zoonk.api.models.OnboardingDraftSource
import com.zoonk.api.models.OnboardingExamDate
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathGoalDraftOutput
import com.zoonk.api.models.PathUnderstoodGoal
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.RegionChoice
import com.zoonk.api.models.ScriptChoice
import com.zoonk.api.models.SourceReadStatus
import com.zoonk.api.models.TargetCutoff
import kotlinx.datetime.toJavaLocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.text.Normalizer
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import java.util.Locale

enum class EditorKind { Text, Instrument, Date, Region, Script, Country, Focus, Purpose }

enum class EditableField(
    val key: String,
    val kind: EditorKind,
) {
    DisplayName("displayName", EditorKind.Text),
    Instrument("instrument", EditorKind.Instrument),
    Purpose("purpose", EditorKind.Purpose),
    TargetDate("targetDate", EditorKind.Date),
    Institution("institution", EditorKind.Text),
    Reason("reason", EditorKind.Text),
    Role("role", EditorKind.Text),
    TargetCourse("targetCourse", EditorKind.Text),
    TargetPosition("targetPosition", EditorKind.Text),
    TargetScore("targetScore", EditorKind.Text),
    TargetRegion("targetRegion", EditorKind.Region),
    ReadingScript("readingScript", EditorKind.Script),
    ContentCountry("contentCountry", EditorKind.Country),
    LanguageFocus("languageFocus", EditorKind.Focus),
}

data class RowSource(
    val title: String?,
    val url: String,
)

data class GoalFacts(
    val isLanguage: Boolean,
    val targetLanguage: String?,
    val targetRegion: String?,
    val taughtRegion: String?,
    val details: Map<String, JsonElement?>?,
    val displayName: String,
    val language: String,
    /** The alphabet the learner said they read the language in; null when they named none. */
    val readingScript: ReadingScript? = null,
    /** The alphabets the learner can switch to on the card; empty where the alphabet doesn't change. */
    val scriptChoices: List<ScriptChoice> = emptyList(),
    val isLearn: Boolean = false,
)

fun PathUnderstoodGoal.facts() =
    GoalFacts(
        draft.kind == PathGoalDraftOutput.Kind.LANGUAGE,
        draft.targetLanguage,
        draft.targetRegion,
        regionChoices.taughtRegion(),
        draft.details,
        draft.displayName.orEmpty(),
        draft.language,
        draft.readingScript,
        scriptChoices,
        isLearn = draft.kind == PathGoalDraftOutput.Kind.LEARN,
    )

fun PathGoal.facts() =
    GoalFacts(
        kind == PathGoal.Kind.LANGUAGE,
        targetLanguage,
        targetRegion,
        regionChoices.taughtRegion(),
        details,
        displayName,
        language,
        isLearn = kind == PathGoal.Kind.LEARN,
    )

internal val PathUnderstoodGoal.instrument: InstrumentChoice?
    get() = instrumentChoices.pickable.firstOrNull { it.id == draft.instrument }

private fun List<RegionChoice>.taughtRegion() = firstOrNull { it.taught }?.code

data class UnderstoodRow(
    val id: String,
    val label: String,
    val value: String,
    val badge: String? = null,
    val note: String? = null,
    val materialWarning: Boolean = false,
    val source: RowSource? = null,
    val editable: EditableField? = null,
    /** What the editor starts with when the fact has no value of its own yet. */
    val editDefault: String? = null,
    val editLabel: String? = null,
    /** Offered with one tap, never put in place of the learner's date. */
    val suggestedDate: LocalDate? = null,
    val choiceDates: List<LocalDate> = emptyList(),
    val scriptChoices: List<ScriptChoice> = emptyList(),
    val instrument: InstrumentChoice? = null,
)

class UnderstoodRows(
    private val resources: Resources,
    private val locale: Locale,
    /** The draft's calendar day in its zone, as core counts its dates. */
    private val today: LocalDate,
) {
    private fun text(
        id: Int,
        vararg args: Any,
    ) = resources.getString(id, *args)

    fun nameRow(goal: PathUnderstoodGoal) =
        UnderstoodRow("displayName", text(R.string.onboarding_row_goal), goal.draft.displayName.orEmpty())

    /**
     * [keepLanguage]: the learner cleared the country on this screen, so its row stays to choose again. Without a
     * subscription ([callsRequirePlus]) a language plan's calls are locked, so its focus says so.
     */
    fun rows(
        goal: PathUnderstoodGoal,
        keepLanguage: Boolean = false,
        callsRequirePlus: Boolean = false,
    ): List<UnderstoodRow> {
        val draft = goal.draft
        val levelNote = draft.details.text("levelNote")

        return listOfNotNull(
            instrumentRow(goal) ?: nameRow(goal).copy(editable = EditableField.DisplayName),
            subjectsRow(draft),
            weakTopicsRow(draft),
            dateRow(draft, goal.examDates),
            countryRow(goal),
        ) + languageRows(goal.facts(), keepLanguage) + listOfNotNull(purposeRow(goal)) +
            detailRows(goal.facts(), goal.cutoff, goal.languageAim) +
            listOfNotNull(
                focusRow(goal, callsRequirePlus),
                levelNote?.let {
                    UnderstoodRow(
                        "level",
                        text(R.string.onboarding_row_level),
                        it,
                        badge = text(R.string.onboarding_row_you_said),
                    )
                },
            )
    }

    /** The goal is its instrument, so this row stands in for the goal's name. */
    private fun instrumentRow(goal: PathUnderstoodGoal): UnderstoodRow? =
        goal.instrument?.let {
            UnderstoodRow(
                id = "instrument",
                label = text(R.string.onboarding_row_instrument),
                value = it.name,
                editable = EditableField.Instrument,
                editDefault = it.id.value,
                instrument = it,
            )
        }

    private fun examNames(
        draft: PathGoalDraftOutput,
        key: String,
    ): List<String> {
        if (draft.kind != PathGoalDraftOutput.Kind.EXAM) return emptyList()
        return (draft.details?.get(key) as? JsonArray).orEmpty().mapNotNull {
            (it as? JsonPrimitive)
                ?.takeIf { name -> name.isString }
                ?.content
                ?.trim()
                ?.takeIf(String::isNotEmpty)
        }
    }

    /** What of the exam the learner said is hard for them, which their plan opens with. */
    private fun weakTopicsRow(draft: PathGoalDraftOutput): UnderstoodRow? {
        val topics = examNames(draft, "weakTopics").ifEmpty { return null }
        return UnderstoodRow("weakTopics", text(R.string.plan_where_to_focus), ListFormatter.getInstance(locale).format(topics))
    }

    private fun subjectsRow(draft: PathGoalDraftOutput): UnderstoodRow? {
        val subjects = examNames(draft, "examSubjects")
        if (subjects.all { isSaidIn(draft.displayName.orEmpty(), it) }) return null
        return UnderstoodRow("examSubjects", text(R.string.onboarding_row_subjects), ListFormatter.getInstance(locale).format(subjects))
    }

    /**
     * A country-dependent goal's country, from the learner's words or where they live, which they can
     * change here before anything is built; an exam's, which they can't. Shown even when the
     * title names it: this row is where it changes. A goal whose country is unknown is asked next.
     */
    fun countryRow(goal: PathUnderstoodGoal): UnderstoodRow? {
        val country = goal.contentCountry ?: return null
        val exam = country.kind == GoalContentCountry.Kind.EXAM
        return UnderstoodRow(
            "contentCountry",
            text(if (exam) R.string.country_exam_label else R.string.country_label),
            country.name,
            badge =
                when (country.source) {
                    GoalContentCountry.Source.SAID -> text(R.string.onboarding_row_you_said)
                    GoalContentCountry.Source.HOME -> text(R.string.onboarding_country_from_home)
                    else -> null
                },
            editable = EditableField.ContentCountry.takeIf { country.editable },
        )
    }

    /**
     * Main's `usePurposeRow`: what a learn goal is for, one tap from its picker. A whole field whose purpose the words
     * didn't say shows it too, so a quick overview or a refresh is one tap away.
     */
    private fun purposeRow(goal: PathUnderstoodGoal): UnderstoodRow? {
        if (goal.draft.kind != PathGoalDraftOutput.Kind.LEARN) return null
        val purpose = GoalPurpose.read(goal.draft.details.text("purpose"))
        if (purpose == null && goal.breadth != PathUnderstoodGoal.Breadth.FIELD) return null
        return UnderstoodRow(
            id = "purpose",
            label = text(R.string.onboarding_row_for),
            value = purpose?.let { text(it.label) } ?: text(R.string.plan_choose),
            editable = EditableField.Purpose,
            editDefault = purpose?.value.orEmpty(),
        )
    }

    /**
     * Main's `useFocusRow`: shown for both values, so a reading that missed what the learner asked for can be corrected
     * before the plan is built. Absent for a goal that can't have a focus.
     */
    private fun focusRow(
        goal: PathUnderstoodGoal,
        callsRequirePlus: Boolean,
    ): UnderstoodRow? {
        val focus = goal.languageFocus?.value ?: return null
        val conversation = focus == com.zoonk.android.feature.stages.CONVERSATION
        return UnderstoodRow(
            id = "languageFocus",
            label = text(R.string.plan_focus_title),
            value = text(if (conversation) R.string.plan_focus_conversation else R.string.plan_focus_balanced),
            note =
                if (conversation) {
                    text(
                        com.zoonk.android.feature.stages
                            .languageFocusLineResource(callsRequirePlus),
                    )
                } else {
                    null
                },
            editable = EditableField.LanguageFocus,
        )
    }

    /**
     * Lists the material the plan follows (a file still being read counts: the plan waits for it). When some couldn't be
     * read, the note names what (nothing readable in it, or gone: [missing]), and the row stays, even with none left, to
     * say the plan won't follow it.
     */
    fun materialRow(
        material: List<OnboardingDraftSource>,
        missing: Boolean,
    ): UnderstoodRow? {
        val (read, unread) = material.partition { it.readStatus != SourceReadStatus.UNREADABLE }
        if (read.isEmpty() && unread.isEmpty() && !missing) return null
        val title = { source: OnboardingDraftSource -> source.title.ifBlank { text(R.string.onboarding_your_text) } }
        val note =
            when {
                !missing && unread.isEmpty() -> text(R.string.onboarding_row_material_note)

                read.isEmpty() && material.size > 1 -> text(R.string.onboarding_row_material_all_unread_note)

                read.isEmpty() -> text(R.string.onboarding_row_material_all_missing_note)

                !missing && unread.size == 1 -> text(R.string.onboarding_row_material_unread_one_note, title(unread.single()))

                // Past the one-file note, a file it couldn't read means two or more weren't read.
                unread.isNotEmpty() -> text(R.string.onboarding_row_material_unread_some_note)

                else -> text(R.string.onboarding_row_material_missing_note)
            }
        // With nothing readable, the files it couldn't read stay named, so the note's "it" or "them" has something to point at.
        return UnderstoodRow(
            id = "material",
            label = text(R.string.onboarding_row_material),
            value = read.ifEmpty { material }.joinToString(", ") { title(it) },
            note = note,
            materialWarning = missing || unread.isNotEmpty(),
        )
    }

    /** A country the learner asked for shows, with how far it reaches, even when the title names the language. */
    fun languageRows(
        draft: GoalFacts,
        keep: Boolean = false,
    ): List<UnderstoodRow> {
        val target = draft.targetLanguage
        if (!draft.isLanguage || target == null) return emptyList()
        val region = draft.targetRegion
        val choosing = region != null || keep
        val language = varietyName(target, region, locale)
        val native = draft.details.text("nativeLanguage") ?: draft.language

        return listOfNotNull(
            UnderstoodRow(
                "targetLanguage",
                text(R.string.onboarding_row_language),
                language,
                note = varietyNote(resources, locale, target, region, draft.taughtRegion),
                editable = EditableField.TargetRegion.takeIf { choosing },
            ).takeUnless { !choosing && isSaidIn(draft.displayName, language) },
            draft.readingScript?.let {
                UnderstoodRow(
                    "readingScript",
                    text(R.string.language_reading_script),
                    scriptName(it),
                    editable = EditableField.ReadingScript.takeIf { draft.scriptChoices.isNotEmpty() },
                    editDefault = it.value,
                    scriptChoices = draft.scriptChoices,
                )
            },
            UnderstoodRow("nativeLanguage", text(R.string.onboarding_row_you_speak), languageName(native)),
        )
    }

    private fun scriptName(script: ReadingScript): String =
        Locale
            .Builder()
            .setScript(script.value)
            .build()
            .getDisplayScript(locale)
            .replaceFirstChar { it.titlecase(locale) }

    fun detailRows(
        draft: GoalFacts,
        cutoff: TargetCutoff?,
        languageAim: LanguageAim? = null,
    ): List<UnderstoodRow> {
        // A learn goal's place and position stay in view, even when its title names them.
        fun unsaid(key: String) =
            draft.details.text(key)?.takeUnless {
                !(draft.isLearn && (key == "institution" || key == "targetPosition")) && isSaidIn(draft.displayName, it)
            }

        val course = unsaid("targetCourse")
        val institution = unsaid("institution")
        val aim = languageAim?.aim?.value
        val target = if (languageAim == null) unsaid("targetScore") else aim
        val position = unsaid("targetPosition")
        val reason = unsaid("reason")
        val role = unsaid("role")
        val careerChange = (draft.details?.get("purpose") as? JsonPrimitive)?.contentOrNull == "careerChange"

        return listOfNotNull(
            course?.let {
                UnderstoodRow(
                    id = "targetCourse",
                    label = text(R.string.onboarding_row_course),
                    value = it,
                    // A label, not "at {institution}": the preposition's article depends on the name ("na USP").
                    note = institution?.let { place -> text(R.string.onboarding_row_where_note, place) },
                    editable = EditableField.TargetCourse,
                )
            },
            institution?.takeIf { course == null }?.let {
                UnderstoodRow("institution", text(R.string.onboarding_row_where), it, editable = EditableField.Institution)
            },
            position?.let {
                UnderstoodRow(
                    id = "targetPosition",
                    label = text(if (careerChange) R.string.onboarding_row_role_you_want else R.string.onboarding_row_position),
                    value = it,
                    editable = EditableField.TargetPosition,
                )
            },
            target?.let {
                UnderstoodRow(
                    id = "targetScore",
                    label =
                        if (draft.isLanguage) {
                            languageAimTitle(resources, draft.targetLanguage, locale)
                        } else {
                            text(R.string.onboarding_row_target_score)
                        },
                    value =
                        if (aim ==
                            null
                        ) {
                            it
                        } else {
                            listOfNotNull(
                                languageAim.label ?: aim,
                                com.zoonk.android.feature.stages.languageAimNameResource(aim)?.let { name ->
                                    text(name)
                                },
                            ).factsLine()
                        },
                    editable = EditableField.TargetScore,
                )
            },
            cutoff?.let(::cutoffRow),
            reason?.let {
                UnderstoodRow(
                    "reason",
                    text(R.string.onboarding_row_reason),
                    com.zoonk.android.feature.stages
                        .reasonTitleResource(it)
                        ?.let { title -> text(title) } ?: it,
                    editable = EditableField.Reason.takeUnless { draft.isLanguage },
                )
            },
            role?.let {
                UnderstoodRow(
                    id = "role",
                    label = text(if (careerChange) R.string.onboarding_row_what_you_do else R.string.onboarding_row_your_role),
                    value = it,
                    editable = EditableField.Role,
                )
            },
        )
    }

    /** Named by its site: a search's page titles are often file names ("Notas-minimas.pdf"). */
    private fun cutoffRow(cutoff: TargetCutoff): UnderstoodRow {
        fun number(value: Double) = formatNumber(value, locale, maximumFractionDigits = 1)
        val detail =
            listOf(cutoff.course, cutoff.position, cutoff.institution.takeIf { cutoff.course != null }, cutoff.edition, cutoff.quota)
                .filterNot { it.isNullOrBlank() }
                .factsLine()
        return UnderstoodRow(
            id = "cutoff",
            label = text(R.string.onboarding_row_last_cutoff),
            value = text(R.string.onboarding_row_cutoff_score, number(cutoff.score), number(cutoff.maxScore)),
            note = detail.ifBlank { null },
            source = RowSource(title = null, url = cutoff.source.url),
        )
    }

    private fun dateRow(
        draft: PathGoalDraftOutput,
        examDates: List<OnboardingExamDate>,
    ): UnderstoodRow? {
        if (draft.kind != PathGoalDraftOutput.Kind.EXAM) return null
        draft.targetDate?.let { return ownDateRow(draft, examDates, it.toJavaLocalDate()) }
        // A booked exam's day is the learner's own booking, which the date question asks.
        if (draft.details.text("examDay") == "booked") return null

        val first =
            examDates.firstOrNull()
                ?: return UnderstoodRow(
                    id = "targetDate",
                    label = text(R.string.onboarding_row_exam_date),
                    value = toBeConfirmed(ExamSittings.examMonth(draft.details), ExamSittings.examYear(draft.details)),
                    // Only a public exam the learner names has a notice or a calendar; a class test on their notes doesn't.
                    note =
                        when {
                            draft.details.text("examName").isNullOrEmpty() -> null
                            isGuide(draft) -> text(R.string.onboarding_row_date_not_out_guide)
                            else -> text(R.string.onboarding_row_date_not_out_notice)
                        },
                    editable = EditableField.TargetDate,
                )

        val estimated = examDates.any { it.estimated }
        if (!estimated) (keptMonthRow(draft, examDates) ?: sittingChoiceRow(draft, examDates))?.let { return it }

        val sitting =
            ExamSittings.learnerSitting(examDates, today, ExamSittings.namedMonthStart(draft.details, today)) ?: examDates
        val day = sitting.firstOrNull() ?: first

        return UnderstoodRow(
            id = "examDates",
            label = text(if (sitting.size == 1) R.string.onboarding_row_exam_date else R.string.onboarding_row_exam_dates),
            value = examDaysText(sitting),
            note = if (estimated) text(R.string.onboarding_row_dates_estimated) else daysLeft(day.day),
            source = if (estimated) null else day.source?.let { RowSource(it.title, it.url) },
            editable = EditableField.TargetDate,
            editDefault = day.day.toString(),
            editLabel = text(R.string.onboarding_row_exam_date),
        )
    }

    private fun ownDateRow(
        draft: PathGoalDraftOutput,
        examDates: List<OnboardingExamDate>,
        targetDate: LocalDate,
    ): UnderstoodRow {
        val official = examDates.find { it.source != null && !it.estimated && it.day == targetDate }
        val suggested =
            if (official != null) {
                null
            } else {
                ExamSittings
                    .meantDay(examDates, draft.details, today, targetDate)
                    ?.takeUnless { day -> day.estimated || examDates.any { it.day == targetDate } }
            }
        val note = official?.let { daysLeft(it.day) } ?: suggested?.let { noticeDayText(it.day) }

        return UnderstoodRow(
            id = "targetDate",
            label = text(R.string.onboarding_row_exam_date),
            value = formatDate(targetDate, locale, DateStyle.Short, today),
            note = note,
            source = (official ?: suggested)?.source?.let { RowSource(it.title, it.url) },
            editable = EditableField.TargetDate,
            suggestedDate = suggested?.day,
        )
    }

    private fun keptMonthRow(
        draft: PathGoalDraftOutput,
        examDates: List<OnboardingExamDate>,
    ): UnderstoodRow? {
        val noticeDay = ExamSittings.meantDay(examDates, draft.details, today, goalDate = null)
        val kept =
            (
                if (noticeDay != null) {
                    ExamSittings.keptMonthStart(draft.details, noticeDay.day, today)
                } else {
                    ExamSittings.namedMonthStart(draft.details, today)
                }
            ) ?: return null

        return UnderstoodRow(
            id = "targetDate",
            label = text(R.string.onboarding_row_exam_date),
            value = formatDate(kept, locale, DateStyle.Month, today).replaceFirstChar { it.titlecase(locale) },
            note = noticeDay?.let { noticeDayText(it.day) },
            source = noticeDay?.source?.let { RowSource(it.title, it.url) },
            editable = EditableField.TargetDate,
            editDefault = kept.toString(),
            suggestedDate = noticeDay?.day,
        )
    }

    /** Until the learner picks, the plan counts down to the first sitting. */
    private fun sittingChoiceRow(
        draft: PathGoalDraftOutput,
        examDates: List<OnboardingExamDate>,
    ): UnderstoodRow? {
        val open = ExamSittings.openSittings(SITTING_CHOICES, examDates, today)
        val first = open.firstOrNull()
        if (ExamSittings.examMonth(draft.details) != null || !ExamSittings.hasSeveral(examDates) || first == null ||
            open.size < 2
        ) {
            return null
        }

        return UnderstoodRow(
            id = "examDates",
            label = text(R.string.onboarding_row_exam_date),
            value = text(R.string.onboarding_row_pick_date),
            note = text(R.string.onboarding_row_several_sittings),
            source = first.source?.let { RowSource(it.title, it.url) },
            editable = EditableField.TargetDate,
            editDefault = first.day.toString(),
            editLabel = text(R.string.onboarding_row_exam_date),
            choiceDates = open.map { it.day },
        )
    }

    private fun noticeDayText(date: LocalDate) = text(R.string.onboarding_row_notice_says, formatDate(date, locale, DateStyle.Long, today))

    private fun daysLeft(date: LocalDate): String? {
        val days = ChronoUnit.DAYS.between(today, date).toInt()
        if (days < 0) return null
        return resources.getQuantityString(R.plurals.onboarding_row_days_left, days, days)
    }

    private fun toBeConfirmed(
        month: Int?,
        year: Int?,
    ): String =
        when {
            year == null -> {
                text(R.string.onboarding_row_to_be_confirmed)
            }

            month == null -> {
                text(R.string.onboarding_row_year_to_be_confirmed, formatNumber(year.toDouble(), locale, grouping = false))
            }

            else -> {
                text(R.string.onboarding_row_date_to_be_confirmed, formatDate(LocalDate.of(year, month, 1), locale, DateStyle.Month, today))
            }
        }

    private fun examDaysText(days: List<OnboardingExamDate>): String {
        val sameYear = days.map { it.day.year }.distinct().size == 1
        return ListFormatter.getInstance(locale).format(
            days.mapIndexed { index, day ->
                val style = if (sameYear && index < days.lastIndex) DateStyle.DayNoYear else DateStyle.Short
                formatDate(day.day, locale, style, today).replace(' ', NO_BREAK_SPACE)
            },
        )
    }

    private fun languageName(tag: String): String = languageName(tag, locale).replaceFirstChar { it.titlecase(locale) }

    private companion object {
        const val SITTING_CHOICES = 3
        const val NO_BREAK_SPACE = '\u00a0'
    }
}

/** A language certificate's dates come from its official guide, any other exam's from its notice. */
private fun isGuide(draft: PathGoalDraftOutput) = draft.kind == PathGoalDraftOutput.Kind.EXAM && draft.targetLanguage != null

internal fun Map<String, JsonElement?>?.text(key: String): String? =
    (this?.get(key) as? JsonPrimitive)
        ?.takeIf {
            it.isString
        }?.content
        ?.takeIf { it.isNotBlank() }

/** As whole words, ignoring accents and case, so "dev" isn't said in "development". */
internal fun isSaidIn(
    title: String,
    value: String,
): Boolean {
    val words = words(value)
    return words.isNotBlank() && words(title).contains(words)
}

private fun words(text: String): String {
    val plain = Normalizer.normalize(text, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()
    return " " + plain.replace(Regex("[^\\p{L}\\p{N}]+"), " ").trim() + " "
}
