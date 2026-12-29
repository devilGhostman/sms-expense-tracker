package com.localexpensetracker.notifications

object BudgetThresholds {
  fun reached(
    spent: Double,
    budget: Double,
    enabled80: Boolean,
    enabled100: Boolean,
    wasSent: (Int) -> Boolean,
  ): List<Int> {
    if (budget <= 0.0) return emptyList()
    val percent = spent / budget * 100.0
    return listOf(80, 100).filter { threshold ->
      val enabled = if (threshold == 80) enabled80 else enabled100
      enabled && percent >= threshold && !wasSent(threshold)
    }
  }
}
