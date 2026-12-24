package com.zoonk.schools.tests

import com.zoonk.schools.api.models.SeePileOutput
import com.zoonk.schools.api.models.SeePileOutputSheetsInner
import com.zoonk.schools.api.models.ShownName
import com.zoonk.schools.data.SheetOnPhone
import com.zoonk.schools.paper.Paper
import com.zoonk.schools.paper.SheetPage
import com.zoonk.schools.paper.SheetQuestion
import com.zoonk.schools.paper.layoutSheet

/** Room to write in, in millimeters. Sheets printed last month are read with these, so they never change. */
private const val NUMBER_BOX = 16.0
private const val WORDS_BOX = 42.0

/** Where a printer's tray holds Letter. Everywhere else it's A4, as the web's `getPaper` says. */
private val LETTER_COUNTRIES = "BZ CA CL CO CR GT MX NI PA PH PR SV US VE".split(" ").toSet()

/** Somebody in the class. */
internal class Owner(
    val enrollmentId: String,
    val name: ShownName,
)

/** As if the school had what this phone read and couldn't send yet, so a pile left halfway goes on from there. */
internal fun SeePileOutput.with(onPhone: List<SheetOnPhone>): SeePileOutput {
    val owners = onPhone.associate { it.input.sheet to it.input.enrollmentId.toString() }
    return copy(
        sheets =
            sheets.map { sheet ->
                val questions = layouts[sheet.variant].orEmpty().map { it.questionId }
                val pages = onPhone.filter { it.input.sheet == sheet.number }
                val rows = pages.flatMap { it.input.answers }.map { questions.indexOf(it.questionId.toString()) + 1L }
                // Whoever wrote on another sheet left the one with their name.
                val printedFor = sheet.enrollmentId.takeUnless { sheet.rowsRead.isEmpty() && it in owners.values }
                sheet.copy(enrollmentId = owners[sheet.number] ?: printedFor, rowsRead = sheet.rowsRead + rows)
            },
    )
}

/** The test being read, with where everything is on each page of each version. */
internal class PilePaper(
    val pile: SeePileOutput,
) {
    val pagesOf: Map<String, List<SheetPage>> =
        pile.layouts.mapValues { (_, rows) ->
            val paper = if (pile.place.substringBefore('-') in LETTER_COUNTRIES) Paper.Letter else Paper.A4
            layoutSheet(
                paper,
                rows.mapIndexed { index, row ->
                    if (row.choices > 0) {
                        SheetQuestion(index + 1, choices = row.choices.toInt())
                    } else {
                        SheetQuestion(index + 1, boxHeight = if (row.isNumber) NUMBER_BOX else WORDS_BOX)
                    }
                },
            )
        }

    val students = pile.students.map { Owner(it.enrollmentId, it.name) }

    fun findPrinted(number: Int): SeePileOutputSheetsInner? = pile.sheets.firstOrNull { it.number == number.toLong() }

    fun findName(enrollmentId: String?): ShownName? = students.firstOrNull { it.enrollmentId == enrollmentId }?.name

    fun pages(number: Int): List<SheetPage> = pagesOf[findPrinted(number)?.variant].orEmpty()
}

internal val SheetPage.numbers get() = bubbles.map { it.number } + written.map { it.number }

/** Waiting for a person: whose it is, or what a row says. */
internal data class Asked(
    val settled: Settled,
    /** Who a person said it's from. Null while nobody had to. */
    val enrollmentId: String? = null,
    /** Nothing is on any page of it, and only a person knows whether its student was there. */
    val isBlank: Boolean = false,
) {
    val read get() = settled.read

    fun answer(
        number: Int,
        choice: Int?,
    ) = copy(settled = Settled(read.copy(choices = read.choices + (number to choice)), settled.doubts.filter { it.number != number }))
}

/** What this phone read of one sheet. */
internal data class SheetRead(
    val enrollmentId: String,
    val got: Int = 0,
    val of: Int = 0,
    val pages: List<Int> = emptyList(),
    /** Boxes with something written in them. */
    val waiting: Int = 0,
)

/** One page nobody has a doubt about, on its way to the school. */
internal class SettledPage(
    val enrollmentId: String,
    val layout: SheetPage,
    val read: PageRead,
)

/** Whose page was just read, and how it went. */
internal data class ShownRead(
    val sheet: Int,
    val name: ShownName,
    /** Read before, so nothing of it was added. */
    val isAgain: Boolean,
    val pagesRead: Int,
    val pagesOf: Int,
    /** Null while another page of theirs is missing, when it wasn't all read now, and for a test that's no mark. */
    val score: Pair<Int, Int>?,
    val waiting: Int,
)

internal class Step(
    val book: PileBook,
    val saved: List<SettledPage> = emptyList(),
    /** Null when the page says nothing new to whoever holds the phone. */
    val shown: ShownRead? = null,
    /** The sheet is of somebody who isn't in this class. */
    val isStranger: Boolean = false,
)

internal class MissingPages(
    val name: ShownName,
    val sheet: Int,
    val pages: List<Int>,
)

internal class PileCount(
    val count: Int,
    val of: Int,
    /** Who has nothing read yet, for a sheet with no name. */
    val unread: List<Owner>,
)

/** A pile as far as this phone got, by the number each sheet's code has. As the web's `pile-book`. */
internal data class PileBook(
    private val paper: PilePaper,
    val asked: List<Asked> = emptyList(),
    /** Pages with nothing on them, of sheets nothing else was read of yet. */
    private val empty: Map<Int, List<PageRead>> = emptyMap(),
    private val sheets: Map<Int, SheetRead> = emptyMap(),
) {
    /** The pages of a sheet the school or this phone has. A page is in once all its rows are. */
    private fun pagesIn(number: Int): List<Int> {
        val atSchool =
            paper
                .findPrinted(number)
                ?.rowsRead
                .orEmpty()
                .map { it.toInt() }
        val here = sheets[number]?.pages.orEmpty()
        return paper.pages(number).filter { it.page in here || atSchool.containsAll(it.numbers) }.map { it.page }
    }

    /** Whose sheet it is. Null for one with no name, or whose student wrote on another. */
    fun findOwner(number: Int): String? {
        val here = sheets[number]
        val sheet = paper.findPrinted(number)
        if (here != null || sheet == null || sheet.rowsRead.isNotEmpty()) return here?.enrollmentId ?: sheet?.enrollmentId
        val hasAnother = sheets.values.any { it.enrollmentId == sheet.enrollmentId }
        return sheet.enrollmentId?.takeUnless { hasAnother || paper.findName(it) == null }
    }

    /** Whose the page a person is asked about is. */
    fun findName(asked: Asked): ShownName? = paper.findName(asked.enrollmentId ?: findOwner(asked.read.sheet))

    /** A question whose key was wrong gives everyone its point. */
    fun isRight(
        variant: String,
        number: Int,
        answer: Int?,
    ): Boolean {
        val right =
            paper.pile.layouts[variant]
                ?.getOrNull(number - 1)
                ?.right
        return right == null || right == answer?.toLong()
    }

    private fun show(
        number: Int,
        isAgain: Boolean = false,
    ): ShownRead? {
        val name = paper.findName(findOwner(number)) ?: return null
        val here = sheets[number]
        val of = paper.pages(number).size
        val isAllHere = here != null && here.pages.size == of && here.of > 0
        return ShownRead(
            number,
            name,
            isAgain,
            pagesRead = pagesIn(number).size + empty[number].orEmpty().size,
            pagesOf = of,
            score = here?.takeIf { isAllHere && !isAgain && !paper.pile.isFirst }?.let { it.got to it.of },
            waiting = here?.waiting ?: 0,
        )
    }

    /** A page with no doubt left, and with it the empty ones of the same sheet that came before. */
    private fun save(
        enrollmentId: String,
        read: PageRead,
    ): Step {
        val number = read.sheet
        val others = empty[number].orEmpty().filter { it.page != read.page }
        val saved =
            (listOf(read) + others).mapNotNull { one ->
                paper.pages(number).firstOrNull { it.page == one.page }?.let { SettledPage(enrollmentId, it, one) }
            }
        val sheet = saved.fold(sheets[number] ?: SheetRead(enrollmentId)) { before, page -> before.add(page) }
        val next = copy(empty = empty - number, sheets = sheets + (number to sheet))
        return Step(next, saved, next.show(number))
    }

    /** Adds a page by the key in the phone. A question whose key was wrong gives everyone its point. */
    private fun SheetRead.add(page: SettledPage): SheetRead {
        val rows = paper.pile.layouts[page.read.variant].orEmpty()
        val asked =
            page.layout.numbers.mapNotNull { number ->
                rows.getOrNull(number - 1)?.takeIf { it.choices > 0 }?.let {
                    number to
                        it.right
                }
            }
        return copy(
            enrollmentId = page.enrollmentId,
            got = got + asked.count { (number, right) -> right == null || page.read.choices[number]?.toLong() == right },
            of = of + asked.size,
            pages = pages + page.read.page,
            waiting =
                waiting +
                    page.read.pictures.values
                        .count { it != null },
        )
    }

    /** Every page in line that needs nobody anymore, such as another page of a sheet somebody just put a name to. */
    private fun goOn(): Step {
        var step = Step(this)
        for (one in asked) {
            val book = step.book
            val owner = one.enrollmentId ?: book.findOwner(one.read.sheet)
            val rest = book.copy(asked = book.asked.drop(1))
            step =
                if (one.read.page in book.pagesIn(one.read.sheet)) {
                    Step(rest, step.saved, step.shown)
                } else if (owner != null && one.settled.doubts.isEmpty() && !one.isBlank) {
                    rest.save(owner, one.read).let { Step(it.book, step.saved + it.saved, it.shown) }
                } else {
                    return step
                }
        }
        return step
    }

    /** Changes the page a person is asked about, and goes on as far as nobody is needed. */
    fun answerAsked(change: (Asked) -> Asked): Step = copy(asked = asked.take(1).map(change) + asked.drop(1)).goOn()

    /** Lets go of the page a person is asked about. For an empty sheet, of all of it: its student wasn't there. */
    fun skipAsked(): Step {
        val left =
            asked
                .firstOrNull()
                ?.takeIf { it.isBlank }
                ?.read
                ?.sheet
        return copy(asked = asked.drop(1), empty = empty.filterKeys { it != left }).goOn()
    }

    /** The same pile, as the school has it by now. */
    fun on(newer: PilePaper): PileBook = copy(paper = newer)

    /** The school turned a sheet down, so it's back on the pile to be read again. */
    fun putBack(number: Int): PileBook = copy(sheets = sheets - number)

    /**
     * One page that was read. What it still needs from a person goes in line, and the rest is saved at once. A page with nothing on it
     * says nothing alone: it waits for the others of its sheet, whatever order the pile is in, and when they're all empty a person says
     * whether its student was there.
     */
    fun take(settled: Settled): Step {
        val number = settled.read.sheet
        val page = settled.read.page
        val pagesIn = pagesIn(number)
        val owner = findOwner(number)
        if (paper.findPrinted(number) == null ||
            (pagesIn.isNotEmpty() && paper.findName(owner) == null)
        ) {
            return Step(this, isStranger = true)
        }
        if (page in pagesIn) return Step(this, shown = show(number, isAgain = true))
        if (settled.isUntouched && pagesIn.isEmpty()) {
            val pages = empty[number].orEmpty().filter { it.page != page } + settled.read
            val next = copy(empty = empty + (number to pages))
            val isWhole = pages.size == paper.pages(number).size
            return if (isWhole && owner != null) {
                Step(next.copy(asked = asked + Asked(settled, isBlank = true)))
            } else {
                Step(next, shown = next.show(number))
            }
        }
        return if (owner != null && settled.doubts.isEmpty()) save(owner, settled.read) else Step(copy(asked = asked + Asked(settled)))
    }

    /** Whose sheet has a page that never came, and which. */
    fun listMissing(): List<MissingPages> =
        paper.pile.sheets.mapNotNull { sheet ->
            val number = sheet.number.toInt()
            val seen = pagesIn(number) + empty[number].orEmpty().map { it.page }
            val pages = paper.pages(number).map { it.page } - seen.toSet()
            val name = paper.findName(findOwner(number))
            if (name == null || seen.isEmpty() || pages.isEmpty()) null else MissingPages(name, number, pages)
        }

    /** How many students' tests are all here. */
    fun count(): PileCount {
        val begun =
            paper.pile.sheets.map { it.number.toInt() }.filter { pagesIn(it).isNotEmpty() }.map { number ->
                findOwner(number) to (pagesIn(number).size == paper.pages(number).size)
            }
        val whole = begun.filter { it.second }.map { it.first }.toSet()
        val some = begun.map { it.first }.toSet()
        val students = paper.students
        return PileCount(students.count { it.enrollmentId in whole }, students.size, students.filter { it.enrollmentId !in some })
    }
}
