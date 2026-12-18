import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  ChipRow,
  Field,
  MenuRow,
  PrimaryButton,
  SectionTitle,
  SheetModal,
  confirmAction,
  type IconName,
} from '../components/forms';
import { Mascot } from '../components/Mascot';
import {
  HISU_SHARE_TEXT,
  HISU_TAGLINE,
  MONEY_PROBLEM_OPTIONS,
  moneyProblemLabel,
} from '../hisu';
import { ScreenHeader } from '../components/ui';
import {
  feedback,
  initFeedback,
  isFeedbackEnabled,
  setFeedbackEnabled,
} from '../feedback';
import { useHisab } from '../store';
import { colors, formatINR } from '../theme';
import { isValidUpiId } from '../upi';

const ONEGUY_URL = 'https://www.oneguy.in/for-connectors';

function SwitchRow({
  icon,
  iconBg,
  iconFg,
  label,
  value,
  onValueChange,
  last,
}: {
  icon: IconName;
  iconBg: string;
  iconFg: string;
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  last?: boolean;
}) {
  return (
    <View style={[styles.switchRow, last && styles.switchRowLast]}>
      <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={16} color={iconFg} />
      </View>
      <Text style={styles.rowLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#D8D7DE', true: colors.ink }}
        thumbColor={value ? colors.lime : '#FFFFFF'}
        style={styles.switch}
      />
    </View>
  );
}

export function ProfileScreen({
  onNavigate,
  onRedoSetup,
}: {
  onNavigate: (screen: string) => void;
  onRedoSetup?: () => void;
}) {
  const { data, updateSettings, resetData } = useHisab();
  const settings = data.settings;

  const [feedbackOn, setFeedbackOn] = useState(isFeedbackEnabled());
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [languageOpen, setLanguageOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [upiOpen, setUpiOpen] = useState(false);
  const [upiInput, setUpiInput] = useState('');
  const [problemOpen, setProblemOpen] = useState(false);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [incomeInput, setIncomeInput] = useState('');

  useEffect(() => {
    initFeedback().then(setFeedbackOn).catch(() => undefined);
  }, []);

  const name = settings.name?.trim() || 'Hisab user';
  const languageLabel = settings.language === 'ml' ? 'മലയാളം' : 'English';

  const toggleFeedback = (value: boolean) => {
    setFeedbackOn(value);
    void setFeedbackEnabled(value);
  };

  const activatePremium = () => {
    updateSettings({ premium: true });
    feedback.success();
    setPremiumOpen(false);
    Alert.alert('Premium active', 'Welcome to Hisab Premium.');
  };

  const cancelPremium = () => {
    confirmAction(
      'Cancel Premium?',
      'You will move back to the Free plan. Your hisab data stays as it is.',
      () => {
        updateSettings({ premium: false });
        feedback.success();
        setPremiumOpen(false);
      },
    );
  };

  const saveName = () => {
    if (!nameInput.trim()) {
      Alert.alert('Name needed', 'Enter your name first.');
      return;
    }
    updateSettings({ name: nameInput.trim() });
    feedback.success();
    setNameOpen(false);
  };

  const savePin = () => {
    if (!/^\d{4}$/.test(pinInput.trim())) {
      Alert.alert('Check PIN', 'Enter exactly 4 digits.');
      return;
    }
    updateSettings({ pin: pinInput.trim() });
    feedback.success();
    setPinInput('');
    setPinOpen(false);
    Alert.alert('App lock on', 'Hisab will ask for this PIN when it opens.');
  };

  const removePin = () => {
    confirmAction(
      'Remove app lock?',
      'Hisab will open without a PIN.',
      () => {
        updateSettings({ pin: null });
        feedback.success();
        setPinInput('');
        setPinOpen(false);
      },
    );
  };

  const shareHisab = async () => {
    feedback.select();
    try {
      await Share.share({ message: HISU_SHARE_TEXT });
    } catch {
      Alert.alert('Share Hisab', HISU_SHARE_TEXT);
    }
  };

  const openOneGuy = () => {
    feedback.select();
    Linking.openURL(ONEGUY_URL).catch(() => {
      Alert.alert('Could not open', 'Visit oneguy.in/for-connectors in your browser.');
    });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Profile" subtitle="Account & settings" />

      <View style={styles.profileCard}>
        <Mascot size={52} />
        <View style={styles.profileText}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.plan}>
            {settings.premium ? 'Premium plan' : 'Free plan'} · On this phone
          </Text>
          <Text style={styles.hisuLine}>Hisu, your money buddy · {HISU_TAGLINE}</Text>
        </View>
        <Pressable
          style={styles.premiumPill}
          onPress={() => {
            feedback.select();
            setPremiumOpen(true);
          }}
        >
          <Text style={styles.premiumText}>
            {settings.premium ? 'Premium' : 'Go Premium'}
          </Text>
        </Pressable>
      </View>

      <SectionTitle title="Your hisab" />
      <View style={styles.group}>
        <MenuRow
          icon="qr-code-outline"
          iconBg={colors.green}
          iconFg={colors.greenDark}
          label="Scan & Pay"
          onPress={() => onNavigate('scan')}
        />
        <MenuRow
          icon="wallet-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="Accounts"
          value={`${data.accounts.length}`}
          onPress={() => onNavigate('accounts')}
        />
        <MenuRow
          icon="pie-chart-outline"
          iconBg={colors.lime}
          iconFg={colors.ink}
          label="Budgets"
          onPress={() => onNavigate('budgets')}
        />
        <MenuRow
          icon="receipt-outline"
          iconBg={colors.blue}
          iconFg="#FFFFFF"
          label="Bills & Recurring"
          value={`${data.bills.filter((b) => b.active).length} active`}
          onPress={() => onNavigate('bills')}
        />
        <MenuRow
          icon="flag-outline"
          iconBg={colors.ink}
          iconFg={colors.lime}
          label="Goals"
          value={`${data.goals.length}`}
          onPress={() => onNavigate('goals')}
        />
        <MenuRow
          icon="time-outline"
          iconBg="#EEEEF2"
          iconFg={colors.ink}
          label="History"
          onPress={() => onNavigate('history')}
        />
        <MenuRow
          icon="bar-chart-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="Reports"
          onPress={() => onNavigate('reports')}
          last
        />
      </View>

      <SectionTitle title="Your setup" />
      <View style={styles.group}>
        <MenuRow
          icon="heart-outline"
          iconBg={colors.lime}
          iconFg={colors.ink}
          label="Money headache"
          value={moneyProblemLabel(settings.moneyProblem)}
          onPress={() => setProblemOpen(true)}
        />
        <MenuRow
          icon="wallet-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="Monthly income"
          value={
            settings.incomeVaries
              ? 'Varies'
              : settings.monthlyIncome
                ? formatINR(settings.monthlyIncome)
                : 'Not set'
          }
          onPress={() => {
            setIncomeInput(
              settings.monthlyIncome ? String(settings.monthlyIncome) : '',
            );
            setIncomeOpen(true);
          }}
        />
        <MenuRow
          icon="refresh-outline"
          iconBg={colors.paleBlue}
          iconFg={colors.ink}
          label="Redo setup with Hisu"
          onPress={() => {
            feedback.select();
            onRedoSetup?.();
          }}
          last
        />
      </View>

      <SectionTitle title="Settings" />
      <View style={styles.group}>
        <MenuRow
          icon="person-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="Edit name"
          value={name}
          onPress={() => {
            setNameInput(settings.name ?? '');
            setNameOpen(true);
          }}
        />
        <MenuRow
          icon="at-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="My UPI ID"
          value={settings.ownUpiId ?? 'Not set'}
          onPress={() => {
            setUpiInput(settings.ownUpiId ?? '');
            setUpiOpen(true);
          }}
        />
        <MenuRow
          icon="card-outline"
          iconBg={colors.lime}
          iconFg={colors.ink}
          label="Premium"
          value={settings.premium ? 'Active' : '₹499/year'}
          onPress={() => setPremiumOpen(true)}
        />
        <MenuRow
          icon="globe-outline"
          iconBg={colors.blue}
          iconFg="#FFFFFF"
          label="Language"
          value={languageLabel}
          onPress={() => setLanguageOpen(true)}
        />
        <MenuRow
          icon="lock-closed-outline"
          iconBg={colors.ink}
          iconFg={colors.lime}
          label="App lock"
          value={settings.pin ? 'PIN set' : 'Off'}
          onPress={() => {
            setPinInput('');
            setPinOpen(true);
          }}
        />
        <SwitchRow
          icon="notifications-outline"
          iconBg="#EEEEF2"
          iconFg={colors.ink}
          label="Reminders"
          value={!!settings.reminders}
          onValueChange={(value) => {
            feedback.toggle();
            updateSettings({ reminders: value });
          }}
        />
        <SwitchRow
          icon="phone-portrait-outline"
          iconBg={colors.lime}
          iconFg={colors.ink}
          label="Haptics"
          value={feedbackOn}
          onValueChange={toggleFeedback}
          last
        />
      </View>

      <SectionTitle title="Data" />
      <View style={styles.localCard}>
        <Ionicons name="phone-portrait-outline" size={18} color={colors.ink} />
        <Text style={styles.localText}>
          Your data stays on this phone — no server, no account. Export a
          backup below to keep a copy.
        </Text>
      </View>
      <View style={styles.group}>
        <MenuRow
          icon="download-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="Export hisab"
          value="CSV"
          onPress={() => onNavigate('reports')}
        />
        <MenuRow
          icon="cloud-upload-outline"
          iconBg={colors.blue}
          iconFg="#FFFFFF"
          label="Backup & restore"
          value="JSON"
          onPress={() => onNavigate('reports')}
        />
        <MenuRow
          icon="share-outline"
          iconBg={colors.lime}
          iconFg={colors.ink}
          label="Share Hisab with Hisu"
          onPress={() => void shareHisab()}
        />
        <MenuRow
          icon="trash-outline"
          iconBg="rgba(224,49,49,0.12)"
          iconFg={colors.red}
          label="Reset data"
          onPress={() =>
            confirmAction(
              'Reset all data?',
              'This clears everything on this phone and starts clean at ₹0. Export a backup first if you need one.',
              () => {
                resetData();
                feedback.success();
              },
            )
          }
          last
        />
      </View>

      <View style={styles.promoCard}>
        <Text style={styles.promoLabel}>Powered by OneGuy</Text>
        <Text style={styles.promoTitle}>
          Introduce a client.{'\n'}We deliver. You earn.
        </Text>
        <Pressable style={styles.joinPill} onPress={openOneGuy}>
          <Text style={styles.joinText}>Join free</Text>
          <Ionicons name="arrow-forward" size={13} color={colors.ink} />
        </Pressable>
      </View>

      {/* My UPI ID */}
      <SheetModal
        visible={upiOpen}
        title="My UPI ID"
        onClose={() => setUpiOpen(false)}
      >
        <Text style={styles.modalText}>
          Used for Request via UPI links and QR codes, so people can pay
          you directly. Hisab never asks for your UPI PIN.
        </Text>
        <Field
          label="Your UPI ID"
          value={upiInput}
          onChangeText={(t) => setUpiInput(t.trim())}
          placeholder="yourname@okhdfcbank"
        />
        <PrimaryButton
          label="Save UPI ID"
          disabled={!isValidUpiId(upiInput)}
          onPress={() => {
            updateSettings({ ownUpiId: upiInput.toLowerCase() });
            feedback.success();
            setUpiOpen(false);
          }}
        />
      </SheetModal>

      {/* Premium */}
      <SheetModal
        visible={premiumOpen}
        title={settings.premium ? 'Hisab Premium' : 'Go Premium'}
        onClose={() => setPremiumOpen(false)}
      >
        <Text style={styles.modalText}>
          {settings.premium
            ? 'Premium is active on this device. You can move back to the Free plan anytime — your data stays.'
            : 'Hisab Premium is ₹499/year: unlimited exports, backup & restore, app lock and priority features as they launch.'}
        </Text>
        {settings.premium ? (
          <PrimaryButton
            label="Cancel Premium"
            onPress={cancelPremium}
            tone="ink"
          />
        ) : (
          <PrimaryButton
            label="Activate Premium · ₹499/year"
            onPress={activatePremium}
            tone="ink"
          />
        )}
      </SheetModal>

      {/* Edit name */}
      <SheetModal
        visible={nameOpen}
        title="Edit name"
        onClose={() => setNameOpen(false)}
      >
        <Field
          label="Your name"
          value={nameInput}
          onChangeText={setNameInput}
          placeholder="Your name"
        />
        <PrimaryButton label="Save name" onPress={saveName} tone="ink" />
      </SheetModal>

      {/* Language */}
      <SheetModal
        visible={languageOpen}
        title="Language"
        onClose={() => setLanguageOpen(false)}
      >
        <ChipRow
          options={[
            { label: 'English', value: 'en' as const },
            { label: 'മലയാളം', value: 'ml' as const },
          ]}
          value={settings.language === 'ml' ? 'ml' : 'en'}
          onChange={(value) => {
            updateSettings({ language: value });
            feedback.success();
            setLanguageOpen(false);
          }}
        />
      </SheetModal>

      {/* App lock PIN */}
      <SheetModal
        visible={pinOpen}
        title="App lock"
        onClose={() => setPinOpen(false)}
      >
        <Text style={styles.modalText}>
          {settings.pin
            ? 'A PIN is set. Enter a new 4-digit PIN to change it, or remove the lock below.'
            : 'Set a 4-digit PIN. Hisab will ask for it every time the app opens.'}
        </Text>
        <Field
          label={settings.pin ? 'New 4-digit PIN' : '4-digit PIN'}
          value={pinInput}
          onChangeText={(text) => setPinInput(text.replace(/[^0-9]/g, '').slice(0, 4))}
          placeholder="••••"
          keyboardType="number-pad"
          secureTextEntry
        />
        <PrimaryButton
          label={settings.pin ? 'Change PIN' : 'Set PIN'}
          onPress={savePin}
          tone="ink"
        />
        {settings.pin ? (
          <Pressable style={styles.removeBtn} onPress={removePin}>
            <Ionicons name="lock-open-outline" size={16} color={colors.red} />
            <Text style={styles.removeBtnText}>Remove PIN</Text>
          </Pressable>
        ) : null}
      </SheetModal>
      {/* Money headache */}
      <SheetModal
        visible={problemOpen}
        title="Money headache"
        onClose={() => setProblemOpen(false)}
      >
        <Text style={styles.modalText}>
          Hisu watches this one closely and personalises your tips.
        </Text>
        {MONEY_PROBLEM_OPTIONS.map((opt) => (
          <MenuRow
            key={opt.value}
            icon={opt.icon as never}
            iconBg={
              settings.moneyProblem === opt.value ? colors.lime : colors.paleLavender
            }
            iconFg={colors.ink}
            label={opt.label}
            value={settings.moneyProblem === opt.value ? 'Selected' : undefined}
            onPress={() => {
              updateSettings({ moneyProblem: opt.value });
              feedback.success();
              setProblemOpen(false);
            }}
          />
        ))}
      </SheetModal>

      {/* Monthly income */}
      <SheetModal
        visible={incomeOpen}
        title="Monthly income"
        onClose={() => setIncomeOpen(false)}
      >
        <Text style={styles.modalText}>
          A planning figure for budget tips and safe-to-spend. It is
          never counted as money received, so recording real income
          will not double-count.
        </Text>
        <Field
          label="Monthly income (₹)"
          value={incomeInput}
          onChangeText={(t) => setIncomeInput(t.replace(/[^0-9]/g, ''))}
          placeholder="50000"
          keyboardType="number-pad"
        />
        <PrimaryButton
          label="Save income"
          tone="ink"
          disabled={!(Number(incomeInput) > 0)}
          onPress={() => {
            updateSettings({
              monthlyIncome: Number(incomeInput),
              incomeVaries: undefined,
            });
            feedback.success();
            setIncomeOpen(false);
          }}
        />
        <Pressable
          style={styles.removeBtn}
          onPress={() => {
            updateSettings({ monthlyIncome: undefined, incomeVaries: true });
            feedback.success();
            setIncomeOpen(false);
          }}
        >
          <Text style={styles.variesText}>My income varies</Text>
        </Pressable>
      </SheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28 },
  profileCard: {
    backgroundColor: colors.blue,
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginBottom: 14,
  },
  profileText: { flex: 1 },
  name: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  plan: {
    color: 'rgba(255,255,255,0.82)',
    fontWeight: '600',
    fontSize: 12,
    marginTop: 2,
  },
  hisuLine: {
    color: colors.lime,
    fontWeight: '700',
    fontSize: 11.5,
    marginTop: 3,
  },
  premiumPill: {
    backgroundColor: colors.lime,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  premiumText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  group: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  switchRowLast: { borderBottomWidth: 0 },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  switch: { marginLeft: 'auto' },
  localCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.lavender,
    borderRadius: 20,
    padding: 14,
    marginBottom: 11,
  },
  localText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.ink, lineHeight: 17 },
  promoCard: {
    backgroundColor: colors.ink,
    borderRadius: 24,
    padding: 16,
    marginBottom: 11,
  },
  promoLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.62)',
  },
  promoTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
    marginTop: 6,
  },
  joinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: colors.lime,
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: 999,
    marginTop: 11,
  },
  joinText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  modalText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.muted,
    lineHeight: 19,
    marginBottom: 14,
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    marginTop: 4,
  },
  removeBtnText: { fontSize: 13, fontWeight: '800', color: colors.red },
  variesText: { fontSize: 13, fontWeight: '800', color: colors.blue },
});
