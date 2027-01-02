package com.zoonk.android.feature.catalog

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.openWebPage
import com.zoonk.android.feature.howitworks.WorthList
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMoney
import com.zoonk.android.ui.format.formattingLocale
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ExamPage
import com.zoonk.api.models.ExamPageChoice
import com.zoonk.api.models.ExamPageJob
import com.zoonk.api.models.ExamPagePart
import com.zoonk.api.models.ExamPageSubject
import com.zoonk.api.models.ExamPay
import com.zoonk.api.models.ExamSubjectWorth
import kotlinx.datetime.LocalDate
import kotlinx.datetime.toJavaLocalDate

/** Main's `MAX_JOB_STARTS`: more of them would push the page's own words off the first screen. */
private const val MAX_JOB_STARTS = 4

/**
 * The jobs, phases or papers that each start from a card of their own. None for a single one, which needs no choosing, or
 * for so many that one start asks which.
 */
internal val ExamPage.jobStarts: List<ExamPageJob> get() = if (jobs.size in 2..MAX_JOB_STARTS) jobs else emptyList()

/** The one job, phase or paper the exam is taken for; null when it has several, or is one itself. */
internal val ExamPage.onlyJob: ExamPageJob? get() = jobs.singleOrNull()

/** An exam's next day in words, as its notice says it; null when no document names one. */
@Composable
internal fun examDay(
    day: LocalDate?,
    expected: Boolean,
): String? {
    val date = formatDate(day?.toJavaLocalDate() ?: return null, currentLocale(), DateStyle.Short)
    return if (expected) stringResource(R.string.catalog_exam_date_expected, date) else date
}

/** What an exam's job pays, in words, as its notice says it; null when it doesn't, or for a period this build doesn't know. */
@Composable
internal fun examPay(pay: ExamPay?): String? {
    val words =
        when (pay?.per) {
            ExamPay.Per.HOUR -> R.string.catalog_exam_pay_hour
            ExamPay.Per.WEEK -> R.string.catalog_exam_pay_week
            ExamPay.Per.MONTH -> R.string.catalog_exam_pay_month
            ExamPay.Per.YEAR -> R.string.catalog_exam_pay_year
            ExamPay.Per.UNKNOWN_DEFAULT_OPEN_API, null -> return null
        }
    val cents = if (pay.amount % 1 == 0.0) 0 else 2
    val locale = formattingLocale(currentLocale().language)
    return stringResource(
        words,
        formatMoney(pay.amount, pay.currency, locale, maximumFractionDigits = cents, minimumFractionDigits = cents),
    )
}

/** Main's `readLastExam`: when it was last held, in words, for an exam with no day ahead. */
@Composable
internal fun lastExam(year: Long?): String? = year?.let { stringResource(R.string.catalog_exam_last, it.toString()) }

/** What an exam's page, or one of its jobs, says of it; nothing shows when its notice says none of it. */
internal class ExamFactWords(
    val job: String? = null,
    val pay: String? = null,
    val day: String? = null,
    val lastExam: String? = null,
    val board: String? = null,
) {
    val isEmpty = listOfNotNull(job, pay, day, lastExam, board).isEmpty()
}

/** Main's `ExamFacts`: what it's for, what that pays, when the exam is, or was last, and who runs it, each only when the official notice says so. */
@Composable
internal fun ExamFacts(words: ExamFactWords) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        words.job?.let { ExamFact(R.drawable.ic_work, label = null, it) }
        words.pay?.let { ExamFact(R.drawable.ic_payments, label = null, it) }
        if (words.day != null) {
            ExamFact(R.drawable.ic_calendar_month, stringResource(R.string.catalog_exam_date), words.day)
        } else if (words.lastExam != null) {
            ExamFact(R.drawable.ic_calendar_month, label = null, words.lastExam)
        }
        words.board?.let { ExamFact(R.drawable.ic_account_balance, stringResource(R.string.catalog_exam_board), it) }
    }
}

@Composable
private fun ExamFact(
    @DrawableRes icon: Int,
    /** Read aloud before a value that doesn't say what it is. */
    label: String?,
    value: String,
) {
    LineWithIcon(
        icon,
        value,
        Modifier.clearAndSetSemantics { contentDescription = listOfNotNull(label, value).joinToString(" ") },
        color = MaterialTheme.colorScheme.onSurface,
        style = MaterialTheme.typography.titleSmall,
    )
}

/** Where a plan starts, by what each subject counts. [job] names whose order it is when it isn't everyone's. */
internal class ExamOrderWords(
    val job: String?,
    val worth: List<ExamSubjectWorth>,
)

/** What every subject counts, or those of the first of its jobs, phases or papers that says it; null when none does. */
internal val ExamPage.shownOrder: ExamOrderWords?
    get() =
        if (worth.isNotEmpty()) {
            ExamOrderWords(job = null, worth)
        } else {
            jobs.firstOrNull { it.worth.isNotEmpty() }?.let { ExamOrderWords(it.name, it.worth) }
        }

/** Main's `ExamOrder`: where a plan for this exam starts, by what its notice says each subject counts. */
@Composable
internal fun ExamOrder(order: ExamOrderWords) {
    Column(Modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Column(Modifier.semantics(mergeDescendants = true) { heading() }) {
            Text(
                stringResource(R.string.catalog_exam_order_usual),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.titleLarge,
            )
            Text(stringResource(R.string.catalog_exam_order_here), style = MaterialTheme.typography.titleLarge)
        }
        // The page is for reading: nothing on it plays.
        OutlinedCard(Modifier.fillMaxWidth()) {
            order.job?.let {
                Text(
                    it,
                    Modifier.padding(start = 20.dp, top = 16.dp, end = 20.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.titleSmall,
                )
            }
            CelebrationScope(play = false) { WorthList(order.worth) }
        }
    }
}

/** Main's `ExamSyllabus`: what's on the exam, as its official notice splits it. */
@Composable
internal fun ExamSyllabus(
    exam: ExamPage,
    lead: String?,
    disclosures: Disclosures,
) {
    Column(Modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(28.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.spacedBy(4.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                SectionTitle(stringResource(R.string.exam_map_title), Modifier.padding(end = 12.dp))
                exam.noticeUrl?.let { OfficialGuide(it) }
            }

            lead?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
        }

        if (exam.jobs.isEmpty()) {
            exam.parts.forEachIndexed { index, part -> SyllabusPart(part, "exam:$index", disclosures) }
        } else {
            Column(Modifier.bleed(LIST_ITEM_INSET)) {
                exam.jobs.forEachIndexed { index, job ->
                    if (index > 0) ListDivider()
                    SyllabusJob(exam, job, disclosures)
                }
            }
        }
    }
}

@Composable
private fun OfficialGuide(url: String) {
    val context = LocalContext.current

    // Not a button, whose least width would hold a short word such as “Edital” off the column's edge.
    LinkLabel(
        stringResource(R.string.catalog_exam_guide),
        Modifier.clickable(role = Role.Button) { openWebPage(context, url) },
        style = MaterialTheme.typography.labelLarge,
    )
}

/** Main's `SyllabusJob`: one of the exam's jobs, phases or papers, which opens to what it asks and what only its notice says. */
@Composable
private fun SyllabusJob(
    exam: ExamPage,
    job: ExamPageJob,
    disclosures: Disclosures,
) {
    val key = "job:${job.name}"
    val byDefault = exam.jobs.size == 1
    val expanded = disclosures.isOpen(key, byDefault)

    ListRow(
        headline = { Text(job.name, style = MaterialTheme.typography.titleLarge) },
        meta = job.questions?.let { { Text(questionCount(it)) } },
        onClick = { disclosures.toggle(key, byDefault) },
        expanded = expanded,
    )

    if (expanded) {
        Column(
            Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, top = 8.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(28.dp),
        ) {
            val noticeUrl = job.noticeUrl.takeIf { exam.noticeUrl == null }
            val words =
                ExamFactWords(
                    pay = examPay(job.pay.takeIf { exam.pay == null }),
                    day = if (exam.examDate == null) examDay(job.examDate, job.examDateExpected) else null,
                    lastExam = lastExam(job.lastYear.takeIf { exam.lastYear == null }),
                    board = job.board.takeIf { exam.board == null },
                )

            if (!words.isEmpty) ExamFacts(words)
            job.parts.forEachIndexed { index, part -> SyllabusPart(part, "$key:$index", disclosures) }
            noticeUrl?.let { OfficialGuide(it) }
        }
    }
}

@Composable
private fun SyllabusPart(
    part: ExamPagePart,
    key: String,
    disclosures: Disclosures,
) {
    val questions = part.questions?.let { questionCount(it) }

    PageSection(part.name, detail = questions, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (part.name == null && questions != null) {
            Text(
                questions,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        }

        if (part.subjects.isNotEmpty()) {
            Column(Modifier.bleed(LIST_ITEM_INSET)) { SubjectRows(part.subjects, key, disclosures) }
        }

        part.choices.forEachIndexed { index, choice -> ChoiceCard(choice, part.questions, "$key:choice:$index", disclosures) }
    }
}

/** What candidates pick between: a card of its own, so nobody reads every option as theirs. */
@Composable
private fun ChoiceCard(
    choice: ExamPageChoice,
    partQuestions: Long?,
    key: String,
    disclosures: Disclosures,
) {
    // An option's count shows only where it isn't the whole part's, which the part already says.
    val options = choice.options.map { if (it.questions == partQuestions) it.copy(questions = null) else it }
    val showAll = disclosures.isOpen(key, byDefault = options.size <= LONG_CHOICE)

    OutlinedCard(Modifier.fillMaxWidth()) {
        SectionHeader(
            choice.name,
            Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, top = 16.dp, bottom = 12.dp),
            detail = choiceCount(choice),
        )
        ListDivider()
        SubjectRows(if (showAll) options else options.take(FIRST_OPTIONS), key, disclosures)

        if (!showAll) {
            val more = options.size - FIRST_OPTIONS
            OutlinedButton(
                onClick = { disclosures.toggle(key, byDefault = false) },
                modifier = Modifier.padding(start = LIST_ITEM_INSET, top = 4.dp, bottom = 12.dp),
                size = ButtonSize.Small,
            ) {
                Text(pluralStringResource(R.plurals.catalog_exam_show_more, more, more))
            }
        }
    }
}

/** How many of the options a candidate takes; null when no one number is right for all of them. */
@Composable
private fun choiceCount(choice: ExamPageChoice): String? =
    choice.take?.let { take ->
        stringResource(if (choice.fewest < take) R.string.catalog_exam_pick_up_to else R.string.catalog_exam_pick, take)
    }

/** The exam's subjects, each opening in place to what the notice says it covers. */
@Composable
private fun SubjectRows(
    subjects: List<ExamPageSubject>,
    key: String,
    disclosures: Disclosures,
) {
    val someOpen = subjects.any { it.topics.isNotEmpty() }

    subjects.forEachIndexed { index, subject ->
        val subjectKey = "$key:$index"
        val opens = subject.topics.isNotEmpty()
        val expanded = opens && disclosures.isOpen(subjectKey, byDefault = false)

        if (index > 0) ListDivider()
        ListRow(
            headline = { Text(subject.name) },
            supporting =
                if (subject.onlyFor.isEmpty()) {
                    null
                } else {
                    {
                        Text(
                            stringResource(R.string.catalog_exam_only_for, subject.onlyFor.joinToString(", ")),
                            // An exam can name every job a subject is for: one line until the subject opens.
                            maxLines = if (opens && !expanded) 1 else Int.MAX_VALUE,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                },
            meta = subject.questions?.let { { Text(questionCount(it)) } },
            onClick = if (opens) ({ disclosures.toggle(subjectKey, byDefault = false) }) else null,
            expanded = expanded.takeIf { opens },
            chevronSpace = someOpen,
        )
        if (expanded) Topics(subject.topics)
    }
}

@Composable
private fun Topics(topics: List<String>) {
    Column(
        Modifier.fillMaxWidth().padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET + 28.dp, bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        topics.forEach { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
    }
}

@Composable
private fun questionCount(count: Long): String = pluralStringResource(R.plurals.exam_questions, count.toInt(), count.toInt())

/** A choice longer than this shows its first options and folds the rest behind a button. */
private const val LONG_CHOICE = 8
private const val FIRST_OPTIONS = 5
