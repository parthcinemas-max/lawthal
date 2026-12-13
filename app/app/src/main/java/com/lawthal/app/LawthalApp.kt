package com.lawthal.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import com.lawthal.app.data.Prefs
import com.lawthal.app.data.Repo
import com.lawthal.app.work.SyncWorker

class LawthalApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Repo.init(this)
        Prefs.init(this)
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(SyncWorker.CHANNEL, getString(R.string.channel_new), NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Only for sections you follow, and only when you turn alerts on in Settings."
            }
        )
        SyncWorker.schedule(this)
    }
}
