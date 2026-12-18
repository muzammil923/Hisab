import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Mascot } from '../components/Mascot';
import { feedback } from '../feedback';
import { MONEY_PROBLEM_OPTIONS, moneyProblemLabel } from '../hisu';
import { useHisab, type MoneyProblem } from '../store';
import { colors, formatINR } from '../theme';
import { isValidUpiId } from '../upi';

/**
 * First-run onboarding, pin-to-pin to Muzammil's mockup
 * (18 Dec 2026): Welcome → biggest money headache → monthly
 * income → You're set. Hisu on every screen. Answers stored on
 * this phone; monthly income is a planning figure only.
 */
const INCOME_CHIPS = [
  { amount: 15000, label: '15k' },
  { amount: 25000, label: '25k' },
  { amount: 50000, label: '50k' },
  { amount: 100000, label: '1L' },
];
const TOTAL_STEPS = 4;
const LIME = '#B9E62E';
const LIME_BTN = '#A9E20C';
const PALE_LIME_BLOB = '#F0FBD3';
const SELECTED_BG = '#E7F9B4';

const OPTION_STYLE: Record<
  MoneyProblem,
  { icon: string; bg: string; iconColor: string; label: string }
> = {
  forgetSpending: {
    icon: 'search',
    bg: '#17161B',
    iconColor: LIME,
    label: 'I forget where\nmoney goes',
  },
  udhaarForgotten: {
    icon: 'people',
    bg: '#E6E2FB',
    iconColor: '#6C5CE7',
    label: 'Udhaar gets forgotten',
  },
  clientPayments: {
    icon: 'time',
    bg: '#DCE9FD',
    iconColor: '#3760F9',
    label: 'Client payments pending',
  },
  budgetBreaks: {
    icon: 'bar-chart',
    bg: '#FDEBD9',
    iconColor: '#E07B39',
    label: 'Month-end budget breaks',
  },
  billsSurprise: {
    icon: 'notifications',
    bg: '#E9E4FC',
    iconColor: '#8B5CF6',
    label: 'Bills surprise me',
  },
};

function Confetti() {
  const pieces = [
    { left: '6%', top: 18, bg: LIME_BTN, rotate: '24deg', w: 7, h: 13 },
    { left: '14%', top: 74, bg: '#B9A7F9', rotate: '-30deg', w: 6, h: 11 },
    { left: '10%', top: 132, bg: '#3760F9', rotate: '12deg', w: 6, h: 6 },
    { left: '84%', top: 30, bg: '#3760F9', rotate: '40deg', w: 6, h: 11 },
    { left: '90%', top: 92, bg: '#B9A7F9', rotate: '-18deg', w: 7, h: 12 },
    { left: '80%', top: 148, bg: LIME_BTN, rotate: '55deg', w: 6, h: 10 },
    { left: '24%', top: 8, bg: '#8B5CF6', rotate: '0deg', w: 5, h: 5 },
    { left: '70%', top: 12, bg: LIME_BTN, rotate: '0deg', w: 5, h: 5 },
  ] as const;
  return (
    <>
      {pieces.map((p, i) => (
        <View
          key={i}
          style={[
            styles.confetti,
            {
              left: p.left as never,
              top: p.top,
              width: p.w,
              height: p.h,
              backgroundColor: p.bg,
              transform: [{ rotate: p.rotate }],
            },
          ]}
        />
      ))}
    </>
  );
}

function Underline({ width, center }: { width: number; center?: boolean }) {
  return (
    <View
      style={[
        styles.underline,
        { width },
        center ? { alignSelf: 'center' } : null,
      ]}
    />
  );
}

function Dots({ step }: { step: number }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
        <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
      ))}
    </View>
  );
}

export function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const { data, updateSettings } = useHisab();
  const settings = data.settings;

  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState<MoneyProblem | undefined>(
    settings.moneyProblem,
  );
  const [incomeText, setIncomeText] = useState(
    settings.monthlyIncome ? String(settings.monthlyIncome) : '',
  );
  const [incomeVaries, setIncomeVaries] = useState(!!settings.incomeVaries);
  const [name, setName] = useState(settings.name ?? '');
  const [upi, setUpi] = useState(settings.ownUpiId ?? '');

  const income = Number(incomeText.replace(/[^0-9]/g, '')) || 0;

  const next = () => {
    feedback.tab();
    setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  };
  const back = () => {
    feedback.select();
    setStep((s) => Math.max(0, s - 1));
  };
  const skipAll = () => {
    feedback.select();
    setStep(TOTAL_STEPS - 1);
  };

  const finish = () => {
    const cleanUpi = upi.trim().toLowerCase();
    updateSettings({
      onboarded: true,
      setupDismissed: true,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(isValidUpiId(cleanUpi) ? { ownUpiId: cleanUpi } : {}),
      moneyProblem: problem,
      monthlyIncome: incomeVaries || income <= 0 ? undefined : income,
      incomeVaries: incomeVaries || undefined,
    });
    feedback.success();
    onDone();
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.body}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {step === 0 ? (
          <>
            <View style={styles.hero}>
              <View style={styles.limeBlob} />
              <Confetti />
              <Pressable style={styles.skipPill} onPress={skipAll}>
                <Text style={styles.skipPillText}>Skip</Text>
              </Pressable>
              <Text style={styles.sparkle}>✦</Text>
              <View style={styles.heroMascot}>
                <Mascot size={158} expression="happy" arms tint={LIME} />
              </View>
            </View>
            <Text style={styles.welcomeTitle}>Meet Hisu,</Text>
            <Text style={styles.welcomeSub}>Finance made friendly.</Text>
            <Underline width={196} />
            <Text style={styles.welcomeBody}>
              Track khata, udhaar and payments —{'\n'}your money, made
              simple and stress-free.
            </Text>
            <View style={styles.features}>
              {[
                {
                  bg: '#DFF7A8',
                  icon: null,
                  title: 'Track Udhaar',
                  sub: 'Never forget who owes you',
                },
                {
                  bg: '#E6E2FB',
                  icon: 'bar-chart',
                  iconColor: '#6C5CE7',
                  title: 'Smart Insights',
                  sub: 'Understand where money goes',
                },
                {
                  bg: '#DCE9FD',
                  icon: 'shield-checkmark',
                  iconColor: '#3760F9',
                  title: 'Safe & Private',
                  sub: 'Your data stays yours',
                },
              ].map((f) => (
                <View key={f.title} style={styles.featureRow}>
                  <View
                    style={[styles.featureIcon, { backgroundColor: f.bg }]}
                  >
                    {f.icon ? (
                      <Ionicons
                        name={f.icon as never}
                        size={20}
                        color={f.iconColor}
                      />
                    ) : (
                      <Text style={styles.featureRupee}>₹</Text>
                    )}
                  </View>
                  <View>
                    <Text style={styles.featureTitle}>{f.title}</Text>
                    <Text style={styles.featureSub}>{f.sub}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : step === 1 ? (
          <>
            <View style={styles.stepTop}>
              <Pressable onPress={back} accessibilityLabel="Back" hitSlop={10}>
                <Ionicons name="chevron-back" size={22} color={colors.ink} />
              </Pressable>
              <Text style={styles.stepCount}>1 of 3</Text>
            </View>
            <Text style={styles.title}>
              What's your biggest{'\n'}money headache?
            </Text>
            <Underline width={150} />
            <View style={styles.headacheHead}>
              <Text style={styles.headSub}>
                Tell us so Hisu can{'\n'}help you better.
              </Text>
              <View style={styles.thinkingWrap}>
                <View style={styles.questionBubble}>
                  <Text style={styles.questionMark}>?</Text>
                </View>
                <View style={styles.thinkingMascot}>
                  <Mascot size={92} expression="happy" tint={LIME} />
                </View>
              </View>
            </View>
            <View style={styles.options}>
              {MONEY_PROBLEM_OPTIONS.map((opt) => {
                const selected = problem === opt.value;
                const os = OPTION_STYLE[opt.value];
                return (
                  <Pressable
                    key={opt.value}
                    style={[styles.option, selected && styles.optionOn]}
                    onPress={() => {
                      feedback.select();
                      setProblem(opt.value);
                    }}
                  >
                    <View
                      style={[styles.optionIcon, { backgroundColor: os.bg }]}
                    >
                      <Ionicons
                        name={os.icon as never}
                        size={19}
                        color={os.iconColor}
                      />
                    </View>
                    <Text style={styles.optionLabel}>{os.label}</Text>
                    {selected ? (
                      <View style={styles.checkCircle}>
                        <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                      </View>
                    ) : (
                      <View style={styles.radio} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : step === 2 ? (
          <>
            <View style={styles.stepTop}>
              <Pressable onPress={back} accessibilityLabel="Back" hitSlop={10}>
                <Ionicons name="chevron-back" size={22} color={colors.ink} />
              </Pressable>
              <Text style={styles.stepCount}>2 of 3</Text>
            </View>
            <Text style={styles.title}>
              What's your{'\n'}monthly income?
            </Text>
            <Underline width={172} />
            <Text style={styles.headSubWide}>
              This helps Hisu personalise your{'\n'}insights. You can
              change it anytime.
            </Text>
            <View style={styles.coinHero}>
              <View style={styles.lavenderBlob} />
              <Text style={[styles.tick, { left: '18%', top: 26 }]}>╲</Text>
              <Text style={[styles.tick, { right: '18%', top: 26 }]}>╱</Text>
              <Mascot size={150} expression="coin" tint={LIME} />
            </View>
            <View style={styles.amountCard}>
              <Text style={styles.amountLabel}>Enter monthly income</Text>
              <View style={styles.amountRow}>
                <Text style={styles.rupee}>₹</Text>
                <TextInput
                  style={styles.amountInput}
                  value={
                    income > 0 ? income.toLocaleString('en-IN') : incomeText
                  }
                  onChangeText={(t) => {
                    setIncomeText(t.replace(/[^0-9]/g, ''));
                    setIncomeVaries(false);
                  }}
                  placeholder="25,000"
                  placeholderTextColor={colors.faint}
                  keyboardType="number-pad"
                  accessibilityLabel="Monthly income in rupees"
                />
                <Ionicons name="pencil" size={17} color={colors.faint} />
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {INCOME_CHIPS.map(({ amount, label }) => {
                const selected = !incomeVaries && income === amount;
                return (
                  <Pressable
                    key={amount}
                    style={[styles.chip, selected && styles.chipOn]}
                    onPress={() => {
                      feedback.select();
                      setIncomeText(String(amount));
                      setIncomeVaries(false);
                    }}
                  >
                    <Text style={styles.chipText}>
                      {label}
                      {selected ? '  ✓' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text style={styles.incomeNote}>
              ₹ = Indian Rupees (monthly take-home)
            </Text>
            <View style={styles.incomeLinks}>
              <Pressable
                onPress={() => {
                  feedback.select();
                  setIncomeVaries(true);
                  setIncomeText('');
                }}
              >
                <Text
                  style={[
                    styles.linkText,
                    incomeVaries && styles.linkTextOn,
                  ]}
                >
                  Income varies
                </Text>
              </Pressable>
              <Text style={styles.linkDot}>·</Text>
              <Pressable
                onPress={() => {
                  setIncomeText('');
                  setIncomeVaries(false);
                  next();
                }}
              >
                <Text style={styles.linkText}>Skip</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <View style={styles.hero}>
              <View style={styles.limeBlob} />
              <Confetti />
              <View style={styles.allSetPill}>
                <Text style={styles.skipPillText}>All set</Text>
              </View>
              <View style={styles.checkBadge}>
                <Ionicons name="checkmark" size={26} color="#FFFFFF" />
              </View>
              <View style={styles.doneMascot}>
                <Mascot size={138} expression="happy" arms tint={LIME} />
              </View>
            </View>
            <Text style={styles.doneTitle}>You're set!</Text>
            <Underline width={118} center />
            <Text style={styles.doneSub}>Hisu keeps your hisab.</Text>
            <Text style={styles.doneBody}>
              Now let's make your money{'\n'}feel lighter, together.
            </Text>
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <View style={[styles.summaryIcon, { backgroundColor: '#DFF7A8' }]}>
                  <Ionicons name="sparkles" size={17} color={colors.ink} />
                </View>
                <Text style={styles.summaryLabel}>Biggest headache</Text>
                <Text style={styles.summaryValue} numberOfLines={1}>
                  {problem
                    ? moneyProblemLabel(problem).replace(/^I forget where money goes$/, 'Where money goes')
                    : 'Not set'}
                </Text>
              </View>
              <View style={[styles.summaryRow, styles.summaryBorder]}>
                <View style={[styles.summaryIcon, { backgroundColor: '#E6E2FB' }]}>
                  <Text style={styles.summaryRupee}>₹</Text>
                </View>
                <Text style={styles.summaryLabel}>Monthly income</Text>
                <Text style={styles.summaryValue}>
                  {incomeVaries
                    ? 'Varies'
                    : income > 0
                      ? formatINR(income)
                      : 'Not set'}
                </Text>
              </View>
              <View style={[styles.summaryRow, styles.summaryBorder]}>
                <View style={[styles.summaryIcon, { backgroundColor: '#DCE9FD' }]}>
                  <Ionicons name="shield-checkmark" size={16} color="#3760F9" />
                </View>
                <Text style={styles.summaryLabel}>Privacy</Text>
                <Text style={styles.summaryValue}>On-device & secure</Text>
              </View>
              <View style={[styles.summaryRow, styles.summaryBorder]}>
                <View style={[styles.summaryIcon, { backgroundColor: '#FDE3E3' }]}>
                  <Ionicons name="heart" size={16} color={colors.ink} />
                </View>
                <Text style={styles.summaryLabel}>Your money buddy</Text>
                <View style={styles.hisuPill}>
                  <Text style={styles.hisuPillText}>Hisu</Text>
                </View>
              </View>
            </View>
            <View style={styles.doneInputs}>
              <TextInput
                style={[styles.input, styles.inputFlex]}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={colors.faint}
                accessibilityLabel="Your name"
              />
              <TextInput
                style={[styles.input, styles.inputFlex]}
                value={upi}
                onChangeText={(t) => setUpi(t.trim())}
                placeholder="UPI ID (optional)"
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel="Your UPI ID, optional"
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* Footer: mockup pill button + progress dots */}
      <View style={styles.footer}>
        {step === 0 ? (
          <Pressable style={styles.primaryBlack} onPress={next}>
            <Text style={styles.primaryBlackText}>Get Started</Text>
            <View style={styles.arrowCircleLime}>
              <Ionicons name="arrow-forward" size={17} color={colors.ink} />
            </View>
          </Pressable>
        ) : step === 1 ? (
          <Pressable
            style={[styles.primaryBlack, !problem && styles.disabled]}
            disabled={!problem}
            onPress={next}
          >
            <Text style={styles.primaryBlackText}>Continue</Text>
            <Ionicons
              name="arrow-forward"
              size={17}
              color="#FFFFFF"
              style={styles.arrowRight}
            />
          </Pressable>
        ) : step === 2 ? (
          <Pressable
            style={[
              styles.primaryLime,
              !incomeVaries && income <= 0 && styles.disabled,
            ]}
            disabled={!incomeVaries && income <= 0}
            onPress={next}
          >
            <Text style={styles.primaryLimeText}>Continue</Text>
            <Ionicons
              name="arrow-forward"
              size={17}
              color={colors.ink}
              style={styles.arrowRight}
            />
          </Pressable>
        ) : (
          <>
            <Pressable style={styles.primaryLime} onPress={finish}>
              <Text style={styles.primaryLimeText}>Start Your Hisab</Text>
              <Ionicons
                name="arrow-forward"
                size={17}
                color={colors.ink}
                style={styles.arrowRight}
              />
            </Pressable>
            <Text style={styles.terms}>
              By continuing, you agree to our{'\n'}
              <Text style={styles.termsLink}>Terms & Privacy Policy</Text>
            </Text>
          </>
        )}
        <Dots step={step} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FCFCF9' },
  body: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 8 },
  confetti: { position: 'absolute', borderRadius: 3, zIndex: 1 },
  underline: {
    height: 5,
    borderRadius: 3,
    backgroundColor: LIME,
    marginTop: 3,
    transform: [{ rotate: '-0.6deg' }],
  },
  /* Welcome / Done hero */
  hero: {
    height: 248,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginHorizontal: -24,
    overflow: 'hidden',
  },
  limeBlob: {
    position: 'absolute',
    top: -120,
    right: -70,
    width: 330,
    height: 330,
    borderRadius: 165,
    backgroundColor: PALE_LIME_BLOB,
  },
  skipPill: {
    position: 'absolute',
    top: 12,
    right: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 13,
    zIndex: 3,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  allSetPill: {
    position: 'absolute',
    top: 12,
    right: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 13,
    zIndex: 3,
  },
  skipPillText: { fontSize: 12, fontWeight: '600', color: colors.text },
  sparkle: {
    position: 'absolute',
    left: 26,
    top: 26,
    fontSize: 17,
    color: LIME_BTN,
    fontWeight: '800',
  },
  heroMascot: { marginBottom: 6, zIndex: 2 },
  doneMascot: { marginBottom: 2, zIndex: 2 },
  checkBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: LIME_BTN,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    marginBottom: -8,
  },
  welcomeTitle: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    color: colors.text,
    marginTop: 14,
  },
  welcomeSub: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
    marginTop: 3,
  },
  welcomeBody: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.muted,
    lineHeight: 19,
    marginTop: 12,
  },
  features: { marginTop: 18, gap: 15 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureRupee: { fontSize: 21, fontWeight: '800', color: colors.ink },
  featureTitle: { fontSize: 14.5, fontWeight: '800', color: colors.text },
  featureSub: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.muted,
    marginTop: 2,
  },
  /* Question steps */
  stepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginBottom: 20,
  },
  stepCount: { fontSize: 12.5, fontWeight: '600', color: colors.muted },
  title: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: colors.text,
    lineHeight: 33,
  },
  headSub: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
    lineHeight: 18,
    marginTop: 14,
  },
  headSubWide: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.muted,
    lineHeight: 18,
    marginTop: 12,
  },
  headacheHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    minHeight: 104,
  },
  thinkingWrap: { width: 130, alignItems: 'center' },
  questionBubble: {
    position: 'absolute',
    right: 2,
    top: 2,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E9E4FC',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  questionMark: { fontSize: 21, fontWeight: '800', color: colors.ink },
  thinkingMascot: {
    marginTop: 18,
    transform: [{ rotate: '-4deg' }],
  },
  options: { gap: 11, marginTop: 2 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 15,
    minHeight: 62,
  },
  optionOn: { backgroundColor: SELECTED_BG, borderColor: SELECTED_BG },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 18,
  },
  radio: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 1.4,
    borderColor: '#C9C8D0',
  },
  checkCircle: {
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /* Income */
  coinHero: {
    height: 196,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginHorizontal: -24,
    marginTop: 6,
    overflow: 'hidden',
  },
  lavenderBlob: {
    position: 'absolute',
    top: 34,
    right: -60,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: '#ECE9FD',
  },
  tick: {
    position: 'absolute',
    fontSize: 15,
    fontWeight: '800',
    color: colors.ink,
    zIndex: 2,
  },
  amountCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 17,
    marginTop: 14,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  amountLabel: { fontSize: 12, fontWeight: '500', color: colors.muted },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 5,
  },
  rupee: { fontSize: 27, fontWeight: '800', color: colors.text },
  amountInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
    padding: 0,
    minWidth: 0,
  },
  chipRow: { flexDirection: 'row', gap: 10, paddingTop: 14, paddingRight: 8 },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 21,
  },
  chipOn: { backgroundColor: LIME_BTN, borderColor: LIME_BTN },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  incomeNote: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.faint,
    textAlign: 'center',
    marginTop: 14,
  },
  incomeLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  linkText: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
  linkTextOn: { color: '#4C7A06', textDecorationLine: 'underline' },
  linkDot: { color: colors.faint },
  /* Done */
  doneTitle: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: colors.text,
    textAlign: 'center',
    marginTop: 10,
  },
  doneSub: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: colors.text,
    textAlign: 'center',
    marginTop: 7,
  },
  doneBody: {
    fontSize: 12.5,
    fontWeight: '500',
    color: colors.muted,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 7,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 3,
    marginTop: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
  },
  summaryBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  summaryIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryRupee: { fontSize: 16, fontWeight: '800', color: '#6C5CE7' },
  summaryLabel: { fontSize: 12, fontWeight: '500', color: colors.muted },
  summaryValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
  },
  hisuPill: {
    marginLeft: 'auto',
    backgroundColor: '#E7F9B4',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  hisuPillText: { fontSize: 12, fontWeight: '800', color: colors.ink },
  doneInputs: { flexDirection: 'row', gap: 10, marginTop: 12 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  inputFlex: { flex: 1, minWidth: 0 },
  /* Footer */
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20 },
  primaryBlack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B0B0D',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 9,
    minHeight: 56,
  },
  primaryBlackText: {
    flex: 1,
    textAlign: 'center',
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '700',
    marginLeft: 38,
  },
  arrowCircleLime: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: LIME_BTN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLime: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: LIME_BTN,
    borderRadius: 999,
    paddingVertical: 17,
    paddingHorizontal: 20,
    minHeight: 56,
  },
  primaryLimeText: {
    flex: 1,
    textAlign: 'center',
    color: colors.ink,
    fontSize: 15.5,
    fontWeight: '800',
    marginLeft: 17,
  },
  arrowRight: {},
  disabled: { opacity: 0.3 },
  terms: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 15,
    marginTop: 11,
  },
  termsLink: { textDecorationLine: 'underline', fontWeight: '600' },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 16,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#DDDDE3' },
  dotOn: { width: 26, backgroundColor: LIME_BTN },
});
