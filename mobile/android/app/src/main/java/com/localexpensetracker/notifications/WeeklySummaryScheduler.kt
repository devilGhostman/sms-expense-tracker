package com.localexpensetracker.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import java.util.Calendar

object WeeklySummaryScheduler {
  private const val REQUEST_CODE = 7_001
  private const val WEEK_MILLIS = 7L * 24 * 60 * 60 * 1000

  fun reconcile(context: Context) {
    val preferences = NotificationPreferences(context)
    val alarmManager = context.getSystemService(AlarmManager::class.java)
    val pendingIntent =
      PendingIntent.getBroadcast(
        context,
        REQUEST_CODE,
        Intent(context, WeeklySummaryReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    alarmManager.cancel(pendingIntent)
    if (!preferences.weeklyEnabled) return

    val next =
      Calendar.getInstance().apply {
        set(Calendar.DAY_OF_WEEK, preferences.weeklyDay.coerceIn(0, 6) + 1)
        set(Calendar.HOUR_OF_DAY, preferences.weeklyHour.coerceIn(0, 23))
        set(Calendar.MINUTE, preferences.weeklyMinute.coerceIn(0, 59))
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        if (timeInMillis <= System.currentTimeMillis()) {
          add(Calendar.DAY_OF_YEAR, 7)
        }
      }
    alarmManager.setInexactRepeating(
      AlarmManager.RTC_WAKEUP,
      next.timeInMillis,
      WEEK_MILLIS,
      pendingIntent,
    )
  }
}
