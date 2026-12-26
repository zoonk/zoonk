package com.zoonk.schools.app

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import com.zoonk.schools.data.WaitingChanges
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlin.time.Duration.Companion.seconds

/** The application, for what Android starts by itself. */
interface HoldsSchoolsContainer {
    val container: SchoolsContainer
}

/** Sends [WaitingChanges] as soon as the phone has a signal, with the app closed and after a restart too. */
class SendWaitingJob : JobService() {
    private var round: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val container = (application as HoldsSchoolsContainer).container
        round =
            container.scope.launch {
                container.waiting.sendAll()
                jobFinished(params, container.waiting.hasSomethingToSend)
            }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        round?.cancel()
        return true
    }

    companion object {
        private const val ID = 1
        private val BACK_OFF = 30.seconds

        fun follow(
            context: Context,
            isWaiting: Boolean,
        ) {
            val jobs = context.getSystemService(JobScheduler::class.java)
            when {
                !isWaiting -> jobs.cancel(ID)
                jobs.getPendingJob(ID) == null -> jobs.schedule(whenOnline(context))
            }
        }

        private fun whenOnline(context: Context) =
            JobInfo
                .Builder(ID, ComponentName(context, SendWaitingJob::class.java))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(BACK_OFF.inWholeMilliseconds, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .setPersisted(true)
                .build()
    }
}
