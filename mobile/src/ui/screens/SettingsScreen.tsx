import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  nextDailyTimestamp,
  nextWeeklyTimestamp,
} from '../../notifications/notificationService';
import {
  NotificationPreferences,
  NotificationState,
} from '../../notifications/notificationStore';
import {
  CategoryBudget,
  IgnoreRule,
} from '../../data/model/types';
import { StoredCategory } from '../../data/repository/expenseRepository';
import { CATEGORY_COLOR_PALETTE } from '../../data/storage/schema';
import { formatCurrency } from '../formatters';
import { AppColors } from '../theme/tokens';
import { SetPinModal, SetPinMode } from '../components/SetPinModal';

type Props = {
  state: NotificationState;
  permissionGranted: boolean;
  colors: AppColors;
  categories: StoredCategory[];
  categoryBudgets: CategoryBudget[];
  ignoreRules: IgnoreRule[];
  lockEnabled: boolean;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  onRequestPermission: () => Promise<boolean>;
  onUpdate: (update: Partial<NotificationPreferences>) => Promise<void>;
  onCancelReminder: (id: string) => Promise<void>;
  onCreateCategory: (label: string, color: string) => Promise<void>;
  onRenameCategory: (id: string, label: string) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onSetCategoryBudget: (label: string, amount: number) => Promise<void>;
  onClearCategoryBudget: (label: string) => Promise<void>;
  onAddIgnoreRule: (kind: IgnoreRule['kind'], value: string) => Promise<void>;
  onRemoveIgnoreRule: (id: number) => Promise<void>;
  onExportMonthCsv: () => Promise<void>;
  onExportBackup: () => Promise<void>;
  onDownloadBackup: () => Promise<void>;
  onRestoreBackup: (raw: string) => Promise<boolean>;
  onRestoreBackupFromFile: () => Promise<boolean>;
  onEnableAppLock: (pin: string) => Promise<void>;
  onDisableAppLock: (currentPin: string) => Promise<void>;
  onChangeAppLockPin: (oldPin: string, nextPin: string) => Promise<void>;
  onToggleBiometric: (enabled: boolean) => Promise<void>;
};

type PanelId =
  | 'notifications'
  | 'scheduled'
  | 'categories'
  | 'privacy'
  | 'export';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatScheduledAt(timestamp: number): string {
  return new Date(timestamp).toLocaleString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SettingsScreen({
  state,
  permissionGranted,
  colors,
  categories,
  categoryBudgets,
  ignoreRules,
  lockEnabled,
  biometricAvailable,
  biometricEnabled,
  onRequestPermission,
  onUpdate,
  onCancelReminder,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onSetCategoryBudget,
  onClearCategoryBudget,
  onAddIgnoreRule,
  onRemoveIgnoreRule,
  onExportMonthCsv,
  onExportBackup,
  onDownloadBackup,
  onRestoreBackup,
  onRestoreBackupFromFile,
  onEnableAppLock,
  onDisableAppLock,
  onChangeAppLockPin,
  onToggleBiometric,
}: Props) {
  const preferences = state.preferences;
  const [openPanel, setOpenPanel] = useState<PanelId | null>(null);
  const [pinModalMode, setPinModalMode] = useState<SetPinMode | null>(null);
  const [budget, setBudget] = useState(String(preferences.monthlyBudget || ''));
  const [weeklyTime, setWeeklyTime] = useState(
    `${String(preferences.weeklyHour).padStart(2, '0')}:${String(
      preferences.weeklyMinute,
    ).padStart(2, '0')}`,
  );
  const [dailyTime, setDailyTime] = useState(
    `${String(preferences.dailyHour).padStart(2, '0')}:${String(
      preferences.dailyMinute,
    ).padStart(2, '0')}`,
  );
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState<string>(CATEGORY_COLOR_PALETTE[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [ignoreValue, setIgnoreValue] = useState('');
  const [ignoreKind, setIgnoreKind] =
    useState<IgnoreRule['kind']>('pattern');
  const [restoreText, setRestoreText] = useState('');
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setBudget(String(preferences.monthlyBudget || ''));
  }, [preferences.monthlyBudget]);

  useEffect(() => {
    const next: Record<string, string> = {};
    for (const cat of categories) {
      const existing = categoryBudgets.find(
        item => item.categoryLabel === cat.label,
      );
      next[cat.label] = existing ? String(existing.amount) : '';
    }
    setBudgetDrafts(next);
  }, [categories, categoryBudgets]);

  const persistTime = () => {
    const [hour, minute] = weeklyTime.split(':').map(Number);
    if (
      Number.isInteger(hour) &&
      hour >= 0 &&
      hour <= 23 &&
      Number.isInteger(minute) &&
      minute >= 0 &&
      minute <= 59
    ) {
      onUpdate({ weeklyHour: hour, weeklyMinute: minute });
    }
  };

  const persistDailyTime = () => {
    const [hour, minute] = dailyTime.split(':').map(Number);
    if (
      Number.isInteger(hour) &&
      hour >= 0 &&
      hour <= 23 &&
      Number.isInteger(minute) &&
      minute >= 0 &&
      minute <= 59
    ) {
      onUpdate({ dailyHour: hour, dailyMinute: minute });
    }
  };

  const submitCategory = async () => {
    const label = newLabel.trim();
    if (!label) return;
    await onCreateCategory(label, newColor);
    setNewLabel('');
  };

  const togglePanel = (id: PanelId) => {
    setOpenPanel(prev => (prev === id ? null : id));
  };

  const upcomingReminders = useMemo(
    () =>
      [...state.reminders]
        .filter(reminder => reminder.fireAt > Date.now())
        .sort((a, b) => a.fireAt - b.fireAt),
    [state.reminders],
  );

  const scheduledSummaries = useMemo(() => {
    const items: Array<{ id: string; title: string; copy: string }> = [];
    if (preferences.dailyEnabled) {
      const nextAt = nextDailyTimestamp(
        preferences.dailyHour,
        preferences.dailyMinute,
      );
      items.push({
        id: 'daily-summary',
        title: "Yesterday's spending",
        copy: `Repeats daily · next ${formatScheduledAt(nextAt)}`,
      });
    }
    if (preferences.weeklyEnabled) {
      const nextAt = nextWeeklyTimestamp(
        preferences.weeklyDay,
        preferences.weeklyHour,
        preferences.weeklyMinute,
      );
      items.push({
        id: 'weekly-summary',
        title: 'Weekly spending total',
        copy: `Repeats ${DAYS[preferences.weeklyDay]} · next ${formatScheduledAt(nextAt)}`,
      });
    }
    return items;
  }, [
    preferences.dailyEnabled,
    preferences.dailyHour,
    preferences.dailyMinute,
    preferences.weeklyDay,
    preferences.weeklyEnabled,
    preferences.weeklyHour,
    preferences.weeklyMinute,
  ]);

  const hasScheduled =
    scheduledSummaries.length > 0 || upcomingReminders.length > 0;

  const scheduledCount =
    scheduledSummaries.length + upcomingReminders.length;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.heading, { color: colors.ink }]}>Settings</Text>

      <ExpandPanel
        title="Notifications"
        subtitle={
          permissionGranted
            ? 'Alerts, budget, and summaries'
            : 'Permission needed'
        }
        open={openPanel === 'notifications'}
        colors={colors}
        onToggle={() => togglePanel('notifications')}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <SettingRow
            title="Notification access"
            copy={
              permissionGranted
                ? 'Granted'
                : 'Required for reminders and alerts'
            }
            colors={colors}
            control={
              permissionGranted ? null : (
                <Pressable
                  onPress={onRequestPermission}
                  style={[styles.button, { backgroundColor: colors.primary }]}
                >
                  <Text style={styles.buttonText}>Allow</Text>
                </Pressable>
              )
            }
          />
          {Platform.OS === 'android' ? (
            <SettingRow
              title="Real-time SMS expenses"
              copy="Private amount and category alerts"
              colors={colors}
              control={
                <Switch
                  value={preferences.realTimeSmsEnabled}
                  onValueChange={value =>
                    onUpdate({ realTimeSmsEnabled: value })
                  }
                />
              }
            />
          ) : null}
        </View>

        <Text style={[styles.section, { color: colors.inkMuted }]}>Budget</Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <SettingRow
            title="Monthly budget alerts"
            copy="Notify once at enabled thresholds"
            colors={colors}
            control={
              <Switch
                value={preferences.budgetEnabled}
                onValueChange={value => onUpdate({ budgetEnabled: value })}
              />
            }
          />
          <TextInput
            value={budget}
            onChangeText={setBudget}
            onEndEditing={() =>
              onUpdate({ monthlyBudget: Math.max(0, Number(budget) || 0) })
            }
            keyboardType="decimal-pad"
            placeholder="Monthly budget (₹)"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                color: colors.ink,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
          <View style={styles.thresholds}>
            <ToggleChip
              label="80%"
              selected={preferences.budget80Enabled}
              colors={colors}
              onPress={() =>
                onUpdate({ budget80Enabled: !preferences.budget80Enabled })
              }
            />
            <ToggleChip
              label="100%"
              selected={preferences.budget100Enabled}
              colors={colors}
              onPress={() =>
                onUpdate({ budget100Enabled: !preferences.budget100Enabled })
              }
            />
          </View>
        </View>

        <Text style={[styles.section, { color: colors.inkMuted }]}>
          Daily summary
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <SettingRow
            title="Yesterday's spending"
            copy="Local daily total for the previous day"
            colors={colors}
            control={
              <Switch
                value={preferences.dailyEnabled}
                onValueChange={value => onUpdate({ dailyEnabled: value })}
              />
            }
          />
          <TextInput
            value={dailyTime}
            onChangeText={setDailyTime}
            onEndEditing={persistDailyTime}
            placeholder="09:00"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                color: colors.ink,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
        </View>

        <Text style={[styles.section, { color: colors.inkMuted }]}>
          Weekly summary
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <SettingRow
            title="Weekly spending total"
            copy="Delivered locally at your chosen time"
            colors={colors}
            control={
              <Switch
                value={preferences.weeklyEnabled}
                onValueChange={value => onUpdate({ weeklyEnabled: value })}
              />
            }
          />
          <View style={styles.days}>
            {DAYS.map((day, index) => (
              <ToggleChip
                key={day}
                label={day}
                selected={preferences.weeklyDay === index}
                colors={colors}
                onPress={() => onUpdate({ weeklyDay: index })}
              />
            ))}
          </View>
          <TextInput
            value={weeklyTime}
            onChangeText={setWeeklyTime}
            onEndEditing={persistTime}
            placeholder="18:00"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                color: colors.ink,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
        </View>
      </ExpandPanel>

      <ExpandPanel
        title="Scheduled"
        subtitle={
          hasScheduled
            ? `${scheduledCount} upcoming`
            : 'No upcoming notifications'
        }
        open={openPanel === 'scheduled'}
        colors={colors}
        onToggle={() => togglePanel('scheduled')}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {!hasScheduled ? (
            <Text style={[styles.copy, { color: colors.inkMuted }]}>
              No upcoming notifications. Enable daily/weekly summaries under
              Notifications, or set a bill reminder from a transaction.
            </Text>
          ) : null}
          {scheduledSummaries.map(item => (
            <View key={item.id} style={styles.scheduledRow}>
              <View style={styles.settingCopy}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  {item.title}
                </Text>
                <Text style={[styles.copy, { color: colors.inkMuted }]}>
                  {item.copy}
                </Text>
              </View>
              <Text style={[styles.scheduledBadge, { color: colors.primary }]}>
                Recurring
              </Text>
            </View>
          ))}
          {upcomingReminders.map(reminder => (
            <View key={reminder.id} style={styles.scheduledRow}>
              <View style={styles.settingCopy}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  Bill · {reminder.title}
                </Text>
                <Text style={[styles.copy, { color: colors.inkMuted }]}>
                  {formatCurrency(reminder.amount)} ·{' '}
                  {formatScheduledAt(reminder.fireAt)}
                </Text>
              </View>
              <Pressable
                onPress={() =>
                  Alert.alert(
                    'Cancel reminder?',
                    `Remove the upcoming alert for ${reminder.title}.`,
                    [
                      { text: 'Keep', style: 'cancel' },
                      {
                        text: 'Cancel reminder',
                        style: 'destructive',
                        onPress: () => onCancelReminder(reminder.id),
                      },
                    ],
                  )
                }
              >
                <Text style={{ color: colors.danger, fontWeight: '700' }}>
                  Cancel
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      </ExpandPanel>

      <ExpandPanel
        title="Categories"
        subtitle={`${categories.length} categories · ${ignoreRules.length} ignore rules`}
        open={openPanel === 'categories'}
        colors={colors}
        onToggle={() => togglePanel('categories')}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            Create categories here. Assign them on a transaction to teach
            merchant matching.
          </Text>
          {categories.map(cat => (
            <View key={cat.id} style={styles.categoryRow}>
              <View style={[styles.catDot, { backgroundColor: cat.color }]}>
                <Text style={styles.catLetter}>{cat.letter}</Text>
              </View>
              {editingId === cat.id ? (
                <TextInput
                  value={editingLabel}
                  onChangeText={setEditingLabel}
                  onEndEditing={async () => {
                    if (editingLabel.trim()) {
                      await onRenameCategory(cat.id, editingLabel.trim());
                    }
                    setEditingId(null);
                  }}
                  autoFocus
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      color: colors.ink,
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                />
              ) : (
                <Text style={[styles.title, { color: colors.ink, flex: 1 }]}>
                  {cat.label}
                </Text>
              )}
              {!cat.isBuiltin ? (
                <View style={styles.catActions}>
                  <Pressable
                    onPress={() => {
                      setEditingId(cat.id);
                      setEditingLabel(cat.label);
                    }}
                  >
                    <Text style={{ color: colors.primary, fontWeight: '700' }}>
                      Rename
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert(
                        'Delete category?',
                        'Past transactions keep their title. Merchant rules for this category are removed.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => onDeleteCategory(cat.id),
                          },
                        ],
                      )
                    }
                  >
                    <Text style={{ color: colors.danger, fontWeight: '700' }}>
                      Delete
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={{ color: colors.inkFaint, fontSize: 12 }}>
                  Built-in
                </Text>
              )}
            </View>
          ))}

          <TextInput
            value={newLabel}
            onChangeText={setNewLabel}
            placeholder="New category name"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                color: colors.ink,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
          <View style={styles.colorRow}>
            {CATEGORY_COLOR_PALETTE.map(color => (
              <Pressable
                key={color}
                onPress={() => setNewColor(color)}
                style={[
                  styles.colorSwatch,
                  {
                    backgroundColor: color,
                    borderWidth: newColor === color ? 3 : 0,
                    borderColor: colors.ink,
                  },
                ]}
              />
            ))}
          </View>
          <Pressable
            onPress={submitCategory}
            style={[
              styles.button,
              { backgroundColor: colors.primary, alignSelf: 'flex-start' },
            ]}
          >
            <Text style={styles.buttonText}>Add category</Text>
          </Pressable>
        </View>

        <Text style={[styles.section, { color: colors.inkMuted }]}>
          Category budgets
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            Monthly caps per category. Clear the field to remove.
          </Text>
          {categories.map(cat => (
            <View key={cat.id} style={{ gap: 6 }}>
              <Text style={[styles.title, { color: colors.ink }]}>
                {cat.label}
              </Text>
              <TextInput
                value={budgetDrafts[cat.label] ?? ''}
                onChangeText={value =>
                  setBudgetDrafts(prev => ({ ...prev, [cat.label]: value }))
                }
                onEndEditing={async () => {
                  const raw = (budgetDrafts[cat.label] ?? '').trim();
                  const amount = Number(raw);
                  if (!raw || !(amount > 0)) {
                    await onClearCategoryBudget(cat.label);
                    return;
                  }
                  await onSetCategoryBudget(cat.label, amount);
                }}
                keyboardType="decimal-pad"
                placeholder="No budget"
                placeholderTextColor={colors.inkFaint}
                style={[
                  styles.input,
                  {
                    color: colors.ink,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
              />
            </View>
          ))}
        </View>

        <Text style={[styles.section, { color: colors.inkMuted }]}>
          Ignore rules
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            Skip matching SMS from import and hide existing matches.
          </Text>
          <View style={styles.days}>
            {(['pattern', 'sender', 'fingerprint'] as const).map(kind => (
              <ToggleChip
                key={kind}
                label={kind}
                selected={ignoreKind === kind}
                colors={colors}
                onPress={() => setIgnoreKind(kind)}
              />
            ))}
          </View>
          <TextInput
            value={ignoreValue}
            onChangeText={setIgnoreValue}
            placeholder="Value to ignore"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                color: colors.ink,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}
          />
          <Pressable
            onPress={async () => {
              if (!ignoreValue.trim()) return;
              await onAddIgnoreRule(ignoreKind, ignoreValue.trim());
              setIgnoreValue('');
            }}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonText}>Add rule</Text>
          </Pressable>
          {ignoreRules.map(rule => (
            <View key={rule.id} style={styles.categoryRow}>
              <Text style={[styles.title, { color: colors.ink, flex: 1 }]}>
                {rule.kind}: {rule.value}
              </Text>
              <Pressable onPress={() => onRemoveIgnoreRule(rule.id)}>
                <Text style={{ color: colors.danger, fontWeight: '700' }}>
                  Remove
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      </ExpandPanel>

      <ExpandPanel
        title="Privacy"
        subtitle={
          lockEnabled ? 'App lock on' : 'PIN lock for privacy'
        }
        open={openPanel === 'privacy'}
        colors={colors}
        onToggle={() => togglePanel('privacy')}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            Local UI lock only. Does not encrypt the database. There is no
            forgot-PIN recovery — remember your PIN or reinstall.
          </Text>
          <SettingRow
            title="App lock"
            copy="Require PIN when opening the app"
            colors={colors}
            control={
              <Switch
                value={lockEnabled}
                onValueChange={value => {
                  if (value) setPinModalMode('enable');
                  else setPinModalMode('disable');
                }}
              />
            }
          />
          {Platform.OS === 'android' ? (
            <SettingRow
              title="Biometric unlock"
              copy={
                biometricAvailable
                  ? 'Use fingerprint after PIN is set'
                  : 'No fingerprint sensor available'
              }
              colors={colors}
              control={
                <Switch
                  value={biometricEnabled}
                  disabled={!lockEnabled || !biometricAvailable}
                  onValueChange={value => {
                    onToggleBiometric(value).catch(() => undefined);
                  }}
                />
              }
            />
          ) : null}
          {lockEnabled ? (
            <Pressable
              onPress={() => setPinModalMode('change')}
              style={[styles.button, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.buttonText}>Change PIN</Text>
            </Pressable>
          ) : null}
        </View>
      </ExpandPanel>

      <ExpandPanel
        title="Export"
        subtitle="CSV, backup, and restore"
        open={openPanel === 'export'}
        colors={colors}
        onToggle={() => togglePanel('export')}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={onExportMonthCsv}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonText}>Export this month CSV</Text>
          </Pressable>
          <Pressable
            onPress={onExportBackup}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonText}>Share backup (JSON)</Text>
          </Pressable>
          <Pressable
            onPress={onDownloadBackup}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonText}>Download backup (JSON)</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              Alert.alert(
                'Restore from file?',
                'This replaces transactions, rules, budgets, and ignore list with the selected backup.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Choose file',
                    style: 'destructive',
                    onPress: () => {
                      onRestoreBackupFromFile().catch(() => undefined);
                    },
                  },
                ],
              );
            }}
            style={[styles.button, { backgroundColor: colors.primary }]}
          >
            <Text style={styles.buttonText}>Restore from file</Text>
          </Pressable>
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            Or paste a Ledger backup JSON to restore (replaces local data).
          </Text>
          <TextInput
            value={restoreText}
            onChangeText={setRestoreText}
            multiline
            placeholder="Paste backup JSON"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                minHeight: 100,
                color: colors.ink,
                backgroundColor: colors.background,
                borderColor: colors.border,
                textAlignVertical: 'top',
              },
            ]}
          />
          <Pressable
            onPress={() => {
              Alert.alert(
                'Restore backup?',
                'This replaces transactions, rules, budgets, and ignore list.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Restore',
                    style: 'destructive',
                    onPress: async () => {
                      const ok = await onRestoreBackup(restoreText);
                      if (ok) setRestoreText('');
                    },
                  },
                ],
              );
            }}
            style={[styles.button, { backgroundColor: colors.danger }]}
          >
            <Text style={styles.buttonText}>Restore from paste</Text>
          </Pressable>
        </View>
      </ExpandPanel>

      <SetPinModal
        visible={pinModalMode != null}
        mode={pinModalMode ?? 'enable'}
        colors={colors}
        onClose={() => setPinModalMode(null)}
        onEnable={onEnableAppLock}
        onChange={onChangeAppLockPin}
        onDisable={onDisableAppLock}
      />
    </ScrollView>
  );
}

function ExpandPanel({
  title,
  subtitle,
  open,
  colors,
  onToggle,
  children,
}: {
  title: string;
  subtitle: string;
  open: boolean;
  colors: AppColors;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.panel}>
      <Pressable
        onPress={onToggle}
        style={[
          styles.panelButton,
          {
            backgroundColor: open ? colors.primarySoft : colors.surface,
            borderColor: open ? colors.primary : colors.border,
          },
        ]}
      >
        <View style={styles.settingCopy}>
          <Text style={[styles.panelTitle, { color: colors.ink }]}>{title}</Text>
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            {subtitle}
          </Text>
        </View>
        <Text
          style={[
            styles.chevron,
            { color: open ? colors.primary : colors.inkMuted },
          ]}
        >
          {open ? '▾' : '▸'}
        </Text>
      </Pressable>
      {open ? <View style={styles.panelBody}>{children}</View> : null}
    </View>
  );
}

function SettingRow({
  title,
  copy,
  colors,
  control,
}: {
  title: string;
  copy: string;
  colors: AppColors;
  control: React.ReactNode;
}) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingCopy}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.copy, { color: colors.inkMuted }]}>{copy}</Text>
      </View>
      {control}
    </View>
  );
}

function ToggleChip({
  label,
  selected,
  colors,
  onPress,
}: {
  label: string;
  selected: boolean;
  colors: AppColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : colors.background,
        },
      ]}
    >
      <Text style={{ color: selected ? colors.primary : colors.inkMuted }}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 130, gap: 12 },
  heading: { fontSize: 30, fontWeight: '800', marginBottom: 6 },
  section: {
    marginTop: 8,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  panel: { gap: 10 },
  panelButton: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  panelTitle: { fontSize: 17, fontWeight: '800' },
  panelBody: { gap: 4 },
  chevron: { fontSize: 18, fontWeight: '700', width: 20, textAlign: 'center' },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 14 },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  settingCopy: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700' },
  copy: { fontSize: 12, marginTop: 3 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  thresholds: { flexDirection: 'row', gap: 8 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  button: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  buttonText: { color: '#fff', fontWeight: '700' },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catDot: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLetter: { color: '#fff', fontWeight: '800', fontSize: 12 },
  catActions: { flexDirection: 'row', gap: 12 },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorSwatch: { width: 28, height: 28, borderRadius: 14 },
  scheduledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  scheduledBadge: { fontSize: 11, fontWeight: '800' },
});
