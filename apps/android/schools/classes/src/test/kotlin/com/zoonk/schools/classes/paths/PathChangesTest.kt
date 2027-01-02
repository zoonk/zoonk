package com.zoonk.schools.classes.paths

import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.data.PathsAsked
import org.junit.Assert.assertEquals
import org.junit.Test

class PathChangesTest {
    private val ana = student(1)
    private val bo = student(2)
    private val cai = student(3)

    private fun List<PathRow>.shown(changes: PathChanges) =
        with(changes) { emptyList() }.map { (row, isLeftOut) -> Triple(isLeftOut, row.stops.map { it.key }, row.students) }

    @Test
    fun `gives nobody back what a teacher took away once a lesson is written and the paths are proposed again`() {
        val before = row(ana, bo, cai, stops = listOf(unwritten(id(20)), practice(DISCOUNTS)))
        val changes =
            PathChanges()
                .leaveOut(before.copy(students = listOf(ana)))
                .setStops(before.copy(students = listOf(bo)), listOf(practice(DISCOUNTS)))

        val shown = listOf(row(cai, bo, ana)).shown(changes)

        assertEquals(
            listOf(
                Triple(false, listOf(lesson.key, "practice:$DISCOUNTS"), listOf(cai)),
                Triple(false, listOf("practice:$DISCOUNTS"), listOf(bo)),
                Triple(true, listOf(lesson.key, "practice:$DISCOUNTS"), listOf(ana)),
            ),
            shown,
        )
    }

    @Test
    fun `another skill is theirs alone, and its paths replace the one proposed`() {
        val both = row(ana, bo)
        val asked = PathsAsked(id(1), both.classSubjectId, listOf(ana.personId), FRACTIONS)
        val found = row(ana, goal = FRACTIONS, stops = listOf(practice(FRACTIONS)))

        val shown = listOf(both).with(PathChanges().pick(both.copy(students = listOf(ana)), asked)) { listOf(found) }

        assertEquals(listOf(found, row(bo)), shown.map { it.row })
    }

    @Test
    fun `whoever got their path starts over the next time`() {
        val both = row(ana, bo)
        val asked = PathsAsked(id(1), both.classSubjectId, listOf(ana.personId), FRACTIONS)
        val changes = PathChanges().pick(both.copy(students = listOf(ana)), asked).leaveOut(both.copy(students = listOf(bo)))

        assertEquals(PathChanges().leaveOut(row(bo)), changes.onlyOf(row(bo).studentKeys.toSet()))
    }

    @Test
    fun `a button counts each student once, whoever shares their path and however many subjects they're in`() {
        val math = row(ana, bo, cai)
        val science = row(ana).copy(classSubjectId = id(9))
        val changes = PathChanges().setApart(math, bo).leaveOut(math.copy(students = listOf(cai)))

        val going = listOf(math, science).with(changes) { emptyList() }.going()

        assertEquals(3, going.size)
        assertEquals(2, going.countStudents())
    }
}
