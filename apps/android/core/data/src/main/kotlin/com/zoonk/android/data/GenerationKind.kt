package com.zoonk.android.data

import androidx.annotation.StringRes
import com.zoonk.android.R

/** [count] numbered lines (`Writing question 3…`) with [review] after every second one. */
data class NumberedLines(
    val count: Int,
    @StringRes val line: Int,
    @StringRes val review: Int,
)

/**
 * [seconds] is its usual duration on real runs, which weighs it in the bar; an [optional] phase
 * shows once the run reports a step of it. [lines] say what it's doing while it runs, then cycle.
 * An [alongside] phase runs at the same time as the one before it, so each finishes on its own steps.
 */
data class GenerationPhase(
    val id: String,
    val seconds: Int,
    @StringRes val label: Int,
    val lines: List<Int> = emptyList(),
    val numbered: NumberedLines? = null,
    val optional: Boolean = false,
    val alongside: Boolean = false,
)

sealed interface StepPlace {
    data class Phase(
        val id: String,
    ) : StepPlace

    data object Done : StepPlace

    /** The run handed over to one already writing the same thing, named in the event's `entityId`. */
    data object Join : StepPlace
}

/**
 * What a run writes, with its steps mapped to the wait's phases as main's
 * `packages/learn/src/generation/generation-kinds.ts` maps them. A lane adds its kind as one entry
 * here, with its words in its own strings file; the goal phases' words are shared.
 */
enum class GenerationKind(
    /** What the wait is doing, for screen readers on its bar. */
    @StringRes val label: Int,
    val phases: List<GenerationPhase>,
    val steps: Map<String, StepPlace>,
    /** Done once this step completes, before the run's own end: the screen needs only what it wrote. */
    val doneOnCompleted: String? = null,
) {
    Understanding(
        label = R.string.generation_understanding,
        phases =
            listOf(
                GenerationPhase(
                    "read",
                    8,
                    R.string.generation_understanding_read,
                    listOf(
                        R.string.generation_understanding_read_line_1,
                        R.string.generation_understanding_read_line_2,
                        R.string.generation_understanding_read_line_3,
                    ),
                ),
                GenerationPhase(
                    "dates",
                    12,
                    R.string.generation_understanding_dates,
                    listOf(R.string.generation_understanding_dates_line_1, R.string.generation_understanding_dates_line_2),
                    optional = true,
                ),
            ),
        steps =
            mapOf(
                "findExamDates" to StepPlace.Phase("dates"),
                "joinRunningUnderstanding" to StepPlace.Join,
                "readGoal" to StepPlace.Phase("read"),
                "understandingReady" to StepPlace.Done,
            ),
    ),
    Curriculum(
        label = R.string.generation_curriculum,
        phases =
            GOAL_PHASES +
                GenerationPhase(
                    "plan",
                    15,
                    R.string.generation_curriculum_plan,
                    listOf(
                        R.string.generation_curriculum_plan_line_1,
                        R.string.generation_curriculum_plan_line_2,
                        R.string.generation_curriculum_plan_line_3,
                    ),
                ),
        steps =
            GOAL_STEPS +
                mapOf(
                    "createPlan" to StepPlace.Phase("plan"),
                    "goalReady" to StepPlace.Done,
                    "outlineCourses" to StepPlace.Done,
                    "prepareFirstLessons" to StepPlace.Done,
                    "preparePlacement" to StepPlace.Phase("plan"),
                    "saveSkills" to StepPlace.Phase("plan"),
                ),
        doneOnCompleted = "createPlan",
    ),
    Placement(
        label = R.string.generation_placement,
        phases = GOAL_PHASES + placementQuestionsPhase(),
        steps =
            GOAL_STEPS +
                mapOf(
                    "createPlan" to StepPlace.Phase("questions"),
                    "goalReady" to StepPlace.Done,
                    "outlineCourses" to StepPlace.Phase("questions"),
                    "prepareFirstLessons" to StepPlace.Phase("questions"),
                    "preparePlacement" to StepPlace.Phase("questions"),
                    "saveSkills" to StepPlace.Phase("questions"),
                ),
    ),
    PlacementQuestions(
        label = R.string.generation_placement,
        phases = listOf(placementQuestionsPhase()),
        steps = mapOf("preparePlacement" to StepPlace.Phase("questions")),
    ),
    FirstLesson(
        label = R.string.generation_first_lesson,
        phases =
            GOAL_PHASES +
                GenerationPhase(
                    "day",
                    15,
                    R.string.generation_first_lesson_day,
                    listOf(R.string.generation_first_lesson_day_line_1, R.string.generation_first_lesson_day_line_2),
                ),
        steps =
            GOAL_STEPS +
                mapOf(
                    "createPlan" to StepPlace.Phase("day"),
                    "goalReady" to StepPlace.Done,
                    "outlineCourses" to StepPlace.Done,
                    "prepareFirstLessons" to StepPlace.Done,
                    "preparePlacement" to StepPlace.Phase("day"),
                    "saveSkills" to StepPlace.Phase("day"),
                ),
        doneOnCompleted = "createPlan",
    ),

    /** An exam's official documents read after its plan was built; no run reports it, so it's drawn by time. */
    NoticeReading(
        label = R.string.onboarding_reveal_reading_title,
        phases = readingPhases(R.string.onboarding_reveal_reading_line_notice),
        steps = READING_STEPS,
    ),
    GuideReading(
        label = R.string.onboarding_reveal_reading_title,
        phases = readingPhases(R.string.onboarding_reveal_reading_line_guide),
        steps = READING_STEPS,
    ),
    LevelTestBank(
        label = R.string.generation_level_test,
        phases =
            listOf(
                GenerationPhase(
                    "bank",
                    60,
                    R.string.generation_level_test_bank,
                    listOf(
                        R.string.generation_level_test_bank_line_1,
                        R.string.generation_level_test_bank_line_2,
                        R.string.generation_level_test_bank_line_3,
                        R.string.generation_level_test_bank_line_4,
                    ),
                ),
            ),
        steps =
            mapOf(
                "joinLevelTestBank" to StepPlace.Phase("bank"),
                "levelTestBankReady" to StepPlace.Done,
                "writeLevelTestBank" to StepPlace.Phase("bank"),
            ),
    ),
    Explanation(
        label = R.string.explain_writing,
        phases =
            listOf(
                GenerationPhase("read", 2, R.string.explain_phase_read, listOf(R.string.explain_phase_read_line)),
                GenerationPhase("find", 2, R.string.explain_phase_find, listOf(R.string.explain_phase_find_line)),
                GenerationPhase(
                    "write",
                    12,
                    R.string.explain_phase_write,
                    numbered = NumberedLines(5, R.string.explain_phase_write_line, R.string.explain_phase_write_review),
                ),
            ),
        steps =
            mapOf(
                "classifyQuestion" to StepPlace.Phase("read"),
                "explanationReady" to StepPlace.Done,
                "findExplanation" to StepPlace.Phase("find"),
                "joinRunningExplanation" to StepPlace.Join,
                "writeExplanation" to StepPlace.Phase("write"),
            ),
        doneOnCompleted = "writeExplanation",
    ),
    Lesson(
        label = R.string.player_writing_lesson,
        phases =
            listOf(
                GenerationPhase(
                    "plan",
                    40,
                    R.string.player_phase_plan,
                    listOf(R.string.player_phase_plan_line_1, R.string.player_phase_plan_line_2),
                ),
                GenerationPhase(
                    "write",
                    50,
                    R.string.player_phase_write,
                    numbered = NumberedLines(6, R.string.player_phase_write_line, R.string.generation_question_review),
                ),
                GenerationPhase(
                    "mark",
                    10,
                    R.string.player_phase_mark,
                    listOf(R.string.player_phase_mark_line_1, R.string.player_phase_mark_line_2),
                ),
                GenerationPhase(
                    "draw",
                    45,
                    R.string.player_phase_draw,
                    listOf(R.string.player_phase_draw_line_1, R.string.player_phase_draw_line_2),
                    alongside = true,
                ),
            ),
        steps =
            mapOf(
                "drawPictures" to StepPlace.Phase("draw"),
                "joinRunningLesson" to StepPlace.Join,
                "lessonReady" to StepPlace.Done,
                "markLesson" to StepPlace.Phase("mark"),
                "planLesson" to StepPlace.Phase("plan"),
                "writeLesson" to StepPlace.Phase("write"),
            ),
    ),
    Challenge(
        label = R.string.challenge_writing,
        phases =
            listOf(
                GenerationPhase(
                    "plan",
                    75,
                    R.string.player_challenge_phase_plan,
                    listOf(R.string.player_challenge_phase_plan_line_1, R.string.player_challenge_phase_plan_line_2),
                ),
                GenerationPhase(
                    "write",
                    50,
                    R.string.player_challenge_phase_write,
                    listOf(R.string.player_challenge_phase_write_line_1, R.string.player_challenge_phase_write_line_2),
                ),
                GenerationPhase(
                    "fix",
                    25,
                    R.string.player_challenge_phase_fix,
                    listOf(R.string.player_challenge_phase_fix_line_1, R.string.player_challenge_phase_write_line_2),
                    optional = true,
                ),
            ),
        steps =
            mapOf(
                "fixChallenge" to StepPlace.Phase("fix"),
                "joinRunningLesson" to StepPlace.Join,
                "lessonReady" to StepPlace.Done,
                "planChallenge" to StepPlace.Phase("plan"),
                "recheckChallenge" to StepPlace.Phase("fix"),
                "redraftChallenge" to StepPlace.Phase("fix"),
                "reviewChallenge" to StepPlace.Phase("write"),
                "writeChallenge" to StepPlace.Phase("write"),
            ),
    ),
    ConversationCall(
        label = R.string.conversation_writing_call,
        phases =
            listOf(
                GenerationPhase(
                    "write",
                    40,
                    R.string.conversation_writing_call_phase,
                    listOf(
                        R.string.conversation_writing_call_line_1,
                        R.string.conversation_writing_call_line_2,
                        R.string.conversation_writing_call_line_3,
                        R.string.conversation_writing_call_line_4,
                    ),
                ),
            ),
        steps = CALL_STEPS,
    ),
    ExamSpeaking(
        label = R.string.conversation_writing_task,
        phases =
            listOf(
                GenerationPhase(
                    "write",
                    30,
                    R.string.conversation_writing_task_phase,
                    listOf(
                        R.string.conversation_writing_task_line_1,
                        R.string.conversation_writing_task_line_2,
                        R.string.conversation_writing_task_line_3,
                        R.string.conversation_writing_task_line_4,
                    ),
                ),
            ),
        steps = CALL_STEPS,
    ),
    ChallengeQuestions(
        label = R.string.challenge_writing,
        phases =
            listOf(
                GenerationPhase(
                    "questions",
                    32,
                    R.string.challenge_writing_questions,
                    listOf(R.string.challenge_writing_line),
                    numbered = NumberedLines(10, R.string.generation_question_line, R.string.generation_question_review),
                ),
            ),
        steps =
            mapOf(
                "challengeQuestionsReady" to StepPlace.Done,
                "joinChallengeQuestions" to StepPlace.Join,
                "writeChallengeQuestions" to StepPlace.Phase("questions"),
            ),
    ),
    MockPaper(
        label = R.string.mock_preparing_title,
        phases =
            listOf(
                GenerationPhase("texts", 40, R.string.mock_writing_texts, optional = true),
                GenerationPhase("questions", 200, R.string.mock_writing_questions),
                GenerationPhase("listening", 120, R.string.mock_writing_listening, optional = true),
            ),
        steps =
            mapOf(
                "mockPaperReady" to StepPlace.Done,
                "recordMockListening" to StepPlace.Phase("listening"),
                "writeMockQuestions" to StepPlace.Phase("questions"),
                "writeMockTexts" to StepPlace.Phase("texts"),
            ),
    ),
    TestOutQuestions(
        label = R.string.testout_writing,
        phases =
            listOf(
                GenerationPhase(
                    "questions",
                    20,
                    R.string.testout_writing,
                    listOf(R.string.testout_writing_line),
                    numbered = NumberedLines(8, R.string.generation_question_line, R.string.generation_question_review),
                ),
            ),
        steps =
            mapOf(
                "joinTestOutQuestions" to StepPlace.Join,
                "testOutQuestionsReady" to StepPlace.Done,
                "writeTestOutQuestions" to StepPlace.Phase("questions"),
            ),
    ),
    SpeakingMock(
        label = R.string.speaking_writing_mock,
        phases =
            listOf(
                GenerationPhase(
                    "write",
                    22,
                    R.string.speaking_writing_mock_phase,
                    listOf(
                        R.string.speaking_writing_mock_line_1,
                        R.string.speaking_writing_mock_line_2,
                        R.string.speaking_writing_mock_line_3,
                        R.string.speaking_writing_mock_line_4,
                    ),
                ),
            ),
        steps = CALL_STEPS,
    ),
    SpeakingPaper(
        label = R.string.mock_speaking_writing_paper,
        phases =
            listOf(
                GenerationPhase(
                    "write",
                    50,
                    R.string.mock_speaking_writing_paper_phase,
                    listOf(
                        R.string.mock_speaking_writing_paper_line_1,
                        R.string.mock_speaking_writing_paper_line_2,
                        R.string.mock_speaking_writing_paper_line_3,
                        R.string.mock_speaking_writing_paper_line_4,
                    ),
                ),
            ),
        steps = CALL_STEPS,
    ),
    SetupLesson(
        label = R.string.plan_tool_writing_setup,
        phases =
            listOf(
                GenerationPhase(
                    "write",
                    15,
                    R.string.plan_tool_writing_setup_phase,
                    listOf(
                        R.string.plan_tool_writing_setup_line_1,
                        R.string.plan_tool_writing_setup_line_2,
                        R.string.plan_tool_writing_setup_line_3,
                    ),
                ),
            ),
        steps =
            mapOf(
                "joinSetupLessons" to StepPlace.Join,
                "setupLessonsReady" to StepPlace.Done,
                "writeSetupLessons" to StepPlace.Phase("write"),
            ),
    ),

    /** The question a written task opens on (`apps/api/src/workflows/sessions/writing-prompt-workflow.ts`). */
    WritingPrompt(
        label = R.string.generation_writing_prompt,
        phases =
            listOf(
                // One model call: its wait shows no steps (`IndeterminateWait`), so this names the run only.
                GenerationPhase("question", 45, R.string.generation_writing_prompt, emptyList()),
            ),
        steps =
            mapOf(
                "ready" to StepPlace.Done,
                "signUpRequired" to StepPlace.Done,
                "writeWritingPrompt" to StepPlace.Phase("question"),
            ),
        doneOnCompleted = "writeWritingPrompt",
    ),
    ;

    fun isDone(steps: Map<String, StepState>): Boolean =
        steps.keys.any { this.steps[it] == StepPlace.Done } ||
            (doneOnCompleted != null && steps[doneOnCompleted] == StepState.Completed)

    internal fun stepsOf(phase: String): List<String> = steps.filterValues { it == StepPlace.Phase(phase) }.keys.toList()
}

private fun placementQuestionsPhase() =
    GenerationPhase(
        "questions",
        40,
        R.string.generation_placement_questions,
        listOf(R.string.generation_placement_questions_line),
        questionLines(count = 6),
    )

/** The phases every goal's run starts with; `notice` only runs for a plan built from the learner's own material. */
val GOAL_PHASES: List<GenerationPhase>
    get() =
        listOf(
            GenerationPhase("goal", 8, R.string.generation_goal, listOf(R.string.generation_goal_line_1, R.string.generation_goal_line_2)),
            GenerationPhase(
                "notice",
                15,
                R.string.generation_notice,
                listOf(R.string.generation_notice_line_1, R.string.generation_notice_line_2),
                optional = true,
            ),
            GenerationPhase(
                "skills",
                60,
                R.string.generation_skills,
                listOf(R.string.generation_skills_line_1, R.string.generation_skills_line_2, R.string.generation_skills_line_3),
            ),
        )

val GOAL_STEPS: Map<String, StepPlace>
    get() =
        mapOf(
            "buildSkillGraph" to StepPlace.Phase("skills"),
            "joinRunningGoal" to StepPlace.Join,
            "readExamNotice" to StepPlace.Phase("notice"),
            "understandGoal" to StepPlace.Phase("goal"),
        )

/** Questions being written, numbered, with a check of the answers between them. */
fun questionLines(count: Int) = NumberedLines(count, R.string.generation_question_line, R.string.generation_question_review)

enum class StepState { Started, Completed }

enum class PhaseStatus { Pending, Active, Completed, Failed }

data class PhaseProgress(
    val phase: GenerationPhase,
    val status: PhaseStatus,
    /** Server milliseconds from when the wait shows it as the running phase, so a shown start never moves later. */
    val startedAt: Long?,
    val endedAt: Long?,
)

data class RunProgress(
    val phases: List<PhaseProgress>,
    /** 0 to 1: the finished work. */
    val share: Float,
    /** 0 to 1: where [share] will be once the active phase finishes. */
    val target: Float,
    /** The active phase's usual duration, null when nothing is running. */
    val activeMillis: Long?,
    val activeSince: Long? = null,
)

/**
 * Main's `getPhaseProgress` and `getPhaseTimes`: an optional phase shows once a step of it is reported.
 * Phases that run at the same time make one stage, and stages run in order: the wait moves past a stage
 * once all of its phases finish, and the bar drifts over the longest one still running.
 */
fun GenerationKind.progress(run: GenerationRun): RunProgress {
    val visible = phases.filter { phase -> !phase.optional || stepsOf(phase.id).any(run.steps::containsKey) }
    val stages = stages(visible)
    val total = visible.sumOf { it.seconds }.toFloat()
    val done = run.status == GenerationRun.Status.Ready || isDone(run.steps)
    val activeIndex = if (done) stages.size else activeIndex(stages, run)

    val reported = stages.map { stage -> stage.map { phase -> reportedTimes(phase.id, run.stepTimes) } }
    val stageTimes = reported.map(::stageTimes)
    val doneAt = doneAt(run.stepTimes)
    val progress =
        stages.flatMapIndexed { index, stage ->
            val startedAt = passedAt(stageTimes, index - 1, doneAt)
            stage.mapIndexed { at, phase ->
                val times = reported[index][at]
                val reported = stepsOf(phase.id).any(run.steps::containsKey)
                when (val status = status(index, activeIndex, stage.size > 1 && finishedShare(phase.id, run) == 1f, reported, run)) {
                    PhaseStatus.Pending -> {
                        PhaseProgress(phase, status, null, null)
                    }

                    PhaseStatus.Completed -> {
                        val ownFinish = times.allFinished.takeIf { stage.size > 1 }
                        val endedAt = ownFinish ?: listOfNotNull(passedAt(stageTimes, index, doneAt), times.finished).maxOrNull()
                        PhaseProgress(phase, status, startedAt, endedAt)
                    }

                    else -> {
                        PhaseProgress(phase, status, startedAt, null)
                    }
                }
            }
        }

    if (done) return RunProgress(progress, share = 1f, target = 1f, activeMillis = null)

    val finished = stages.take(activeIndex).flatten().sumOf { it.seconds }
    val active = stages.getOrNull(activeIndex).orEmpty()
    val running = active.filter { finishedShare(it.id, run) < 1f }.ifEmpty { active }

    return RunProgress(
        phases = progress,
        share = share(finished + active.sumOf { finishedShare(it.id, run).toDouble() * it.seconds }.toFloat(), total),
        target = share(finished + active.sumOf { it.seconds }.toFloat(), total),
        activeMillis = running.maxOfOrNull { it.seconds * 1000L }?.takeIf { run.status != GenerationRun.Status.Failed },
        activeSince =
            active
                .flatMap { stepsOf(it.id) }
                .mapNotNull { run.stepTimes[it]?.started }
                .minOrNull()
                ?.plus(run.clockOffsetMillis ?: 0L),
    )
}

/** Main's `useGenerationStepLabel`: the step the run is on, in the words its progress lists it by, and "Done" once it's finished. */
@StringRes
fun GenerationKind.stepLabel(run: GenerationRun): Int? {
    val progress = progress(run)
    if (progress.share == 1f) return R.string.player_generation_done
    val following = run.status == GenerationRun.Status.Waiting || run.status == GenerationRun.Status.Following
    return progress.phases
        .firstOrNull { it.status == PhaseStatus.Active }
        ?.phase
        ?.label
        ?.takeIf { following }
}

private fun stages(phases: List<GenerationPhase>): List<List<GenerationPhase>> =
    phases.fold(emptyList()) { stages, phase ->
        if (phase.alongside && stages.isNotEmpty()) stages.dropLast(1) + listOf(stages.last() + phase) else stages + listOf(listOf(phase))
    }

/**
 * A phase running alongside others is done once its own steps are, while they go on. A failed run marks where it
 * stopped only on a phase it reported starting: the API never names the phase that failed, so a run read as failed
 * with nothing reported marks none, and a run that never started stopped at its first phase (main's `getStatus`).
 */
private fun status(
    index: Int,
    activeIndex: Int,
    isDoneAlongside: Boolean,
    isReported: Boolean,
    run: GenerationRun,
): PhaseStatus =
    when {
        index < activeIndex -> PhaseStatus.Completed
        index > activeIndex -> PhaseStatus.Pending
        isDoneAlongside -> PhaseStatus.Completed
        run.failure == GenerationFailure.Generation -> if (isReported) PhaseStatus.Failed else PhaseStatus.Pending
        run.failure == GenerationFailure.NotStarted -> PhaseStatus.Failed
        else -> PhaseStatus.Active
    }

/** The furthest stage the run reported a step of, or the next one once all of its steps completed. */
private fun GenerationKind.activeIndex(
    stages: List<List<GenerationPhase>>,
    run: GenerationRun,
): Int {
    val latest = stages.indexOfLast { stage -> stage.any { phase -> stepsOf(phase.id).any(run.steps::containsKey) } }.coerceAtLeast(0)
    val stage = stages.getOrNull(latest) ?: return latest
    return if (latest < stages.lastIndex && stage.all { finishedShare(it.id, run) == 1f }) latest + 1 else latest
}

private fun GenerationKind.finishedShare(
    phase: String,
    run: GenerationRun,
): Float {
    val steps = stepsOf(phase)
    return if (steps.isEmpty()) 0f else steps.count { run.steps[it] == StepState.Completed }.toFloat() / steps.size
}

private data class ReportedTimes(
    val started: Long?,
    val finished: Long?,
    val allFinished: Long?,
)

private fun GenerationKind.reportedTimes(
    phase: String,
    stepTimes: Map<String, StepTimes>,
): ReportedTimes {
    val times = stepsOf(phase).map { stepTimes[it] ?: StepTimes() }
    val finished = times.mapNotNull { it.completed }.maxOrNull()
    return ReportedTimes(
        started = times.mapNotNull { it.started ?: it.completed }.minOrNull(),
        finished = finished,
        allFinished = if (times.all { it.completed != null }) finished else null,
    )
}

private data class StageTimes(
    val started: Long?,
    val allFinished: Long?,
)

/** A stage starts with the first of its phases and is finished once all of them are. */
private fun stageTimes(phases: List<ReportedTimes>) =
    StageTimes(
        started = phases.mapNotNull { it.started }.minOrNull(),
        allFinished = if (phases.all { it.allFinished != null }) phases.mapNotNull { it.allFinished }.maxOrNull() else null,
    )

/** When the run reported what [GenerationKind.isDone] ends it on. */
private fun GenerationKind.doneAt(stepTimes: Map<String, StepTimes>): Long? {
    val done = steps.filterValues { it == StepPlace.Done }.keys.mapNotNull { step -> stepTimes[step]?.let { it.started ?: it.completed } }
    return (done + listOfNotNull(doneOnCompleted?.let { stepTimes[it]?.completed })).minOrNull()
}

/** [progress] moves past a stage once a later one reports a step, every step of one before the last finished, or the run is done. */
private fun passedAt(
    stages: List<StageTimes>,
    index: Int,
    doneAt: Long?,
): Long? {
    val finished = stages.getOrNull(index)?.allFinished?.takeIf { index < stages.lastIndex }
    return (listOfNotNull(finished, doneAt) + stages.drop(index + 1).mapNotNull { it.started }).minOrNull()
}

private fun share(
    value: Float,
    total: Float,
) = if (total == 0f) 0f else value / total

private val CALL_STEPS = mapOf("callReady" to StepPlace.Done, "joinRunningCall" to StepPlace.Join, "writeCall" to StepPlace.Phase("write"))

/** Main weighs the built plan as 40% of the wait and the reading, about four minutes, as the rest. */
private fun readingPhases(
    @StringRes findLine: Int,
) = listOf(
    GenerationPhase("plan", 160, R.string.onboarding_reveal_reading_done_step),
    GenerationPhase(
        "read",
        240,
        R.string.onboarding_reveal_reading_step,
        listOf(findLine, R.string.onboarding_reveal_reading_line_dates, R.string.onboarding_reveal_reading_line_fit),
    ),
)

private val READING_STEPS = mapOf("planBuilt" to StepPlace.Phase("plan"), "readNotice" to StepPlace.Phase("read"))

/** The run a notice reading shows: its plan built, its documents being read. */
val READING_RUN =
    GenerationRun(
        status = GenerationRun.Status.Following,
        steps = mapOf("planBuilt" to StepState.Completed, "readNotice" to StepState.Started),
    )
