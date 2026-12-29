package com.localexpensetracker.sms

import android.Manifest
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.localexpensetracker.notifications.DailySummaryScheduler
import com.localexpensetracker.notifications.LedgerNotificationManager
import com.localexpensetracker.notifications.NotificationPreferences
import com.localexpensetracker.notifications.WeeklySummaryScheduler
import java.util.concurrent.Executors

@ReactModule(name = SmsInboxModule.NAME)
class SmsInboxModule(private val reactContext: ReactApplicationContext) :
  NativeSmsInboxSpec(reactContext) {
  private val executor = Executors.newSingleThreadExecutor()
  private val reader = SmsInboxReader(reactContext.contentResolver)

  override fun getName(): String = NAME

  override fun listInbox(maxCount: Double, minDateMillis: Double, promise: Promise) {
    if (
      ContextCompat.checkSelfPermission(reactContext, Manifest.permission.READ_SMS) !=
        PackageManager.PERMISSION_GRANTED
    ) {
      promise.reject(ERROR_PERMISSION_DENIED, "READ_SMS permission has not been granted")
      return
    }

    executor.execute {
      try {
        val messages =
          reader.read(
            maxCount = maxCount.toInt().coerceIn(1, MAX_MESSAGES),
            minDateMillis = minDateMillis.toLong().coerceAtLeast(0L),
          )
        val result = Arguments.createArray()
        messages.forEach { message ->
          result.pushMap(
            Arguments.createMap().apply {
              putString("id", message.id)
              putString("body", message.body)
              putDouble("date", message.date.toDouble())
            },
          )
        }
        promise.resolve(result)
      } catch (error: SecurityException) {
        promise.reject(ERROR_PERMISSION_DENIED, "Unable to read SMS inbox", error)
      } catch (error: Exception) {
        promise.reject(ERROR_READ_FAILED, "Unable to read SMS inbox", error)
      }
    }
  }

  override fun syncNotificationState(
    realTimeEnabled: Boolean,
    budgetEnabled: Boolean,
    budgetAmount: Double,
    budget80Enabled: Boolean,
    budget100Enabled: Boolean,
    monthSpent: Double,
    monthKey: String,
    weeklyEnabled: Boolean,
    weekSpent: Double,
    weeklyDay: Double,
    weeklyHour: Double,
    weeklyMinute: Double,
    dailyEnabled: Boolean,
    previousDaySpent: Double,
    daySpent: Double,
    dayKey: String,
    dailyHour: Double,
    dailyMinute: Double,
  ) {
    NotificationPreferences(reactContext).apply {
      this.realTimeEnabled = realTimeEnabled
      this.budgetEnabled = budgetEnabled
      this.budgetAmount = budgetAmount
      this.budget80Enabled = budget80Enabled
      this.budget100Enabled = budget100Enabled
      this.monthSpent = monthSpent
      this.monthKey = monthKey
      this.weeklyEnabled = weeklyEnabled
      this.weekSpent = weekSpent
      this.weeklyDay = weeklyDay.toInt()
      this.weeklyHour = weeklyHour.toInt()
      this.weeklyMinute = weeklyMinute.toInt()
      this.dailyEnabled = dailyEnabled
      this.previousDaySpent = previousDaySpent
      this.daySpent = daySpent
      this.dayKey = dayKey
      this.dailyHour = dailyHour.toInt()
      this.dailyMinute = dailyMinute.toInt()
    }
    LedgerNotificationManager(reactContext).createChannels()
    WeeklySummaryScheduler.reconcile(reactContext)
    DailySummaryScheduler.reconcile(reactContext)
  }

  override fun getSentBudgetThresholds(monthKey: String, promise: Promise) {
    val preferences = NotificationPreferences(reactContext)
    promise.resolve(
      Arguments.createArray().apply {
        listOf(80, 100).forEach { threshold ->
          if (preferences.wasBudgetThresholdSent(monthKey, threshold)) {
            pushInt(threshold)
          }
        }
      },
    )
  }

  override fun invalidate() {
    executor.shutdownNow()
    super.invalidate()
  }

  companion object {
    const val NAME = "NativeSmsInbox"
    private const val MAX_MESSAGES = 100_000
    private const val ERROR_PERMISSION_DENIED = "SMS_PERMISSION_DENIED"
    private const val ERROR_READ_FAILED = "SMS_READ_FAILED"
  }
}
