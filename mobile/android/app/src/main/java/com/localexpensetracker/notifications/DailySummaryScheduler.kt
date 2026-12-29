package com.localexpensetracker.notifications

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import java.util.Calendar
import java.util.concurrent.TimeUnit

object DailySummaryScheduler {
  private const val REQUEST_CODE = 7_002

  fun reconcile(context: Context) {
    val preferences = NotificationPreferences(context)
    val alarmManager = context.getSystemService(AlarmManager::class.java)
    val pendingIntent =
      PendingIntent.getBroadcast(
        context,
        REQUEST_CODE,
        Intent(context, DailySummaryReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    alarmManager.cancel(pendingIntent)
    if (!preferences.dailyEnabled) return

    val next =
      Calendar.getInstance().apply {
        set(Calendar.HOUR_OF_DAY, preferences.dailyHour.coerceIn(0, 23))
        set(Calendar.MINUTE, preferences.dailyMinute.coerceIn(0, 59))
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
        if (timeInMillis <= System.currentTimeMillis()) {
          add(Calendar.DAY_OF_YEAR, 1)
        }
      }
    alarmManager.setInexactRepeating(
      AlarmManager.RTC_WAKEUP,
      next.timeInMillis,
      TimeUnit.DAYS.toMillis(1),
      pendingIntent,
    )
  }
}
