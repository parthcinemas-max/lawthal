package com.lawthal.app.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import com.lawthal.app.MainActivity
import com.lawthal.app.R
import com.lawthal.app.data.Repo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Home-screen widget: today's three newest analyses. Tap one to open it. */
class TodayWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try { render(context, manager, ids) } finally { pending.finish() }
        }
    }

    companion object {
        private val ROWS = listOf(Triple(R.id.row0, R.id.kick0, R.id.title0), Triple(R.id.row1, R.id.kick1, R.id.title1), Triple(R.id.row2, R.id.kick2, R.id.title2))

        suspend fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
            Repo.init(context)
            manager.updateAppWidget(ids, views(context, Repo.load()))
        }

        fun views(context: Context, feed: com.lawthal.app.data.Feed): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_today)
            views.setTextViewText(R.id.widget_date, SimpleDateFormat("EEE d MMM", Locale.UK).format(Date()))
            val openApp = PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
            views.setOnClickPendingIntent(R.id.widget_head, openApp)
            ROWS.forEachIndexed { i, (row, kick, title) ->
                val a = feed.articles.getOrNull(i)
                if (a == null) { views.setViewVisibility(row, View.GONE); return@forEachIndexed }
                views.setViewVisibility(row, View.VISIBLE)
                views.setTextViewText(kick, "${a.sectionLabel}${if (a.topic.isNotBlank()) " · ${a.topic}" else ""}".uppercase(Locale.UK))
                views.setTextViewText(title, a.title)
                val intent = Intent(context, MainActivity::class.java).putExtra(MainActivity.EXTRA_SLUG, a.slug)
                    .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
                views.setOnClickPendingIntent(row, PendingIntent.getActivity(context, 100 + i, intent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            }
            return views
        }

        fun refreshAll(context: Context) {
            val m = AppWidgetManager.getInstance(context)
            val ids = m.getAppWidgetIds(ComponentName(context, TodayWidget::class.java))
            if (ids.isEmpty()) return
            context.sendBroadcast(Intent(context, TodayWidget::class.java).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
        }
    }
}
