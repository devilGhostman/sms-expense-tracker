package com.localexpensetracker.notifications

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

class NotificationPreferences(context: Context) {
  private val preferences =
    context.getSharedPreferences(PREFERENCES_NAME, Context.MODE_PRIVATE)

  var realTimeEnabled: Boolean
    get() = preferences.getBoolean(KEY_REAL_TIME_ENABLED, false)
    set(value) = preferences.edit().putBoolean(KEY_REAL_TIME_ENABLED, value).apply()

  var budgetEnabled: Boolean
    get() = preferences.getBoolean(KEY_BUDGET_ENABLED, false)
    set(value) = preferences.edit().putBoolean(KEY_BUDGET_ENABLED, value).apply()

  var budgetAmount: Double
    get() = preferences.getFloat(KEY_BUDGET_AMOUNT, 0f).toDouble()
    set(value) = preferences.edit().putFloat(KEY_BUDGET_AMOUNT, value.toFloat()).apply()

  var budget80Enabled: Boolean
    get() = preferences.getBoolean(KEY_BUDGET_80_ENABLED, true)
    set(value) = preferences.edit().putBoolean(KEY_BUDGET_80_ENABLED, value).apply()

  var budget100Enabled: Boolean
    get() = preferences.getBoolean(KEY_BUDGET_100_ENABLED, true)
    set(value) = preferences.edit().putBoolean(KEY_BUDGET_100_ENABLED, value).apply()

  var monthSpent: Double
    get() = preferences.getFloat(KEY_MONTH_SPENT, 0f).toDouble()
    set(value) = preferences.edit().putFloat(KEY_MONTH_SPENT, value.toFloat()).apply()

  var monthKey: String
    get() = preferences.getString(KEY_MONTH_KEY, "") ?: ""
    set(value) = preferences.edit().putString(KEY_MONTH_KEY, value).apply()

  var weeklyEnabled: Boolean
    get() = preferences.getBoolean(KEY_WEEKLY_ENABLED, false)
    set(value) = preferences.edit().putBoolean(KEY_WEEKLY_ENABLED, value).apply()

  var weekSpent: Double
    get() = preferences.getFloat(KEY_WEEK_SPENT, 0f).toDouble()
    set(value) = preferences.edit().putFloat(KEY_WEEK_SPENT, value.toFloat()).apply()

  var weeklyDay: Int
    get() = preferences.getInt(KEY_WEEKLY_DAY, 1)
    set(value) = preferences.edit().putInt(KEY_WEEKLY_DAY, value).apply()

  var weeklyHour: Int
    get() = preferences.getInt(KEY_WEEKLY_HOUR, 18)
    set(value) = preferences.edit().putInt(KEY_WEEKLY_HOUR, value).apply()

  var weeklyMinute: Int
    get() = preferences.getInt(KEY_WEEKLY_MINUTE, 0)
    set(value) = preferences.edit().putInt(KEY_WEEKLY_MINUTE, value).apply()

  var dailyEnabled: Boolean
    get() = preferences.getBoolean(KEY_DAILY_ENABLED, true)
    set(value) = preferences.edit().putBoolean(KEY_DAILY_ENABLED, value).apply()

  var previousDaySpent: Double
    get() = preferences.getFloat(KEY_PREVIOUS_DAY_SPENT, 0f).toDouble()
    set(value) = preferences.edit().putFloat(KEY_PREVIOUS_DAY_SPENT, value.toFloat()).apply()

  var daySpent: Double
    get() = preferences.getFloat(KEY_DAY_SPENT, 0f).toDouble()
    set(value) = preferences.edit().putFloat(KEY_DAY_SPENT, value.toFloat()).apply()

  var dayKey: String
    get() = preferences.getString(KEY_DAY_KEY, "") ?: ""
    set(value) = preferences.edit().putString(KEY_DAY_KEY, value).apply()

  var dailyHour: Int
    get() = preferences.getInt(KEY_DAILY_HOUR, 9)
    set(value) = preferences.edit().putInt(KEY_DAILY_HOUR, value).apply()

  var dailyMinute: Int
    get() = preferences.getInt(KEY_DAILY_MINUTE, 0)
    set(value) = preferences.edit().putInt(KEY_DAILY_MINUTE, value).apply()

  fun rollDayIfNeeded(now: Long = System.currentTimeMillis()) {
    val today = formatDay(now)
    if (dayKey == today) return
    val yesterday = formatDay(now - TimeUnit.DAYS.toMillis(1))
    if (dayKey == yesterday) {
      previousDaySpent = daySpent
    }
    daySpent = 0.0
    dayKey = today
  }

  fun isDuplicate(key: String): Boolean {
    if (preferences.getString(KEY_LAST_SMS, null) == key) return true
    preferences.edit().putString(KEY_LAST_SMS, key).apply()
    return false
  }

  fun wasBudgetThresholdSent(month: String, threshold: Int): Boolean =
    preferences.getBoolean("$KEY_BUDGET_SENT_PREFIX$month:$threshold", false)

  fun markBudgetThresholdSent(month: String, threshold: Int) {
    preferences.edit().putBoolean("$KEY_BUDGET_SENT_PREFIX$month:$threshold", true).apply()
  }

  companion object {
    private const val PREFERENCES_NAME = "ledger_notifications"
    private const val KEY_REAL_TIME_ENABLED = "real_time_enabled"
    private const val KEY_BUDGET_ENABLED = "budget_enabled"
    private const val KEY_BUDGET_AMOUNT = "budget_amount"
    private const val KEY_BUDGET_80_ENABLED = "budget_80_enabled"
    private const val KEY_BUDGET_100_ENABLED = "budget_100_enabled"
    private const val KEY_MONTH_SPENT = "month_spent"
    private const val KEY_MONTH_KEY = "month_key"
    private const val KEY_WEEKLY_ENABLED = "weekly_enabled"
    private const val KEY_WEEK_SPENT = "week_spent"
    private const val KEY_WEEKLY_DAY = "weekly_day"
    private const val KEY_WEEKLY_HOUR = "weekly_hour"
    private const val KEY_WEEKLY_MINUTE = "weekly_minute"
    private const val KEY_DAILY_ENABLED = "daily_enabled"
    private const val KEY_PREVIOUS_DAY_SPENT = "previous_day_spent"
    private const val KEY_DAY_SPENT = "day_spent"
    private const val KEY_DAY_KEY = "day_key"
    private const val KEY_DAILY_HOUR = "daily_hour"
    private const val KEY_DAILY_MINUTE = "daily_minute"
    private const val KEY_LAST_SMS = "last_sms_key"
    private const val KEY_BUDGET_SENT_PREFIX = "budget_sent:"

    private val dayFormatter = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)

    fun formatDay(millis: Long): String = dayFormatter.format(Date(millis))
  }
}
