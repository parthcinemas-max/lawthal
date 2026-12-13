package com.lawthal.app.work

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.lawthal.app.MainActivity
import com.lawthal.app.R
import com.lawthal.app.data.Prefs
import com.lawthal.app.data.Repo
import com.lawthal.app.widget.TodayWidget
import java.util.concurrent.TimeUnit

/**
 * Every few hours, when online: fetch new pieces from Lawthal's site, keep them on the device for offline
 * reading, refresh the widget, and, only if the reader turned alerts on, notify them of new pieces in the
 * sections they follow. Alerts are generated on the phone itself: no push service, no device token, no server.
 */
class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        Repo.init(applicationContext); Prefs.init(applicationContext)
        val fresh = Repo.refresh() ?: return Result.success()
        TodayWidget.refreshAll(applicationContext)
        if (Prefs.alerts && fresh.isNotEmpty()) notify(fresh)
        return Result.success()
    }

    private fun notify(slugs: List<String>) {
        val ctx = applicationContext
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val feed = Repo.feed ?: return
        val mine = slugs.mapNotNull(feed::article).filter { it.section in Prefs.followed }.take(3)
        mine.forEach { a ->
            val open = PendingIntent.getActivity(ctx, a.slug.hashCode(),
                Intent(ctx, MainActivity::class.java).putExtra(MainActivity.EXTRA_SLUG, a.slug).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            val n = NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_lawthal)
                .setContentTitle("${a.format} · ${a.sectionLabel}")
                .setContentText(a.title)
                .setStyle(NotificationCompat.BigTextStyle().bigText(a.title))
                .setContentIntent(open).setAutoCancel(true)
                .build()
            NotificationManagerCompat.from(ctx).notify(a.slug.hashCode(), n)
        }
    }

    companion object {
        const val CHANNEL = "new-pieces"
        fun schedule(context: Context) {
            if (!Repo.canRefresh) return
            val req = PeriodicWorkRequestBuilder<SyncWorker>(6, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork("sync", ExistingPeriodicWorkPolicy.KEEP, req)
        }
    }
}
