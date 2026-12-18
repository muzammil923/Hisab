import Ionicons from '@expo/vector-icons/Ionicons';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { MenuRow, SheetModal } from './src/components/forms';
import { Mascot } from './src/components/Mascot';
import { NavBar, type Tab } from './src/components/NavBar';
import { HISU_TAGLINE } from './src/hisu';
import { feedback, initFeedback } from './src/feedback';
import { AddExpenseScreen } from './src/screens/AddExpenseScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import {
  AccountsScreen,
  BillsScreen,
  BudgetsScreen,
  GoalsScreen,
  HistoryScreen,
  ReportsScreen,
} from './src/screens/MoreScreens';
import { PayUpiScreen } from './src/screens/PayUpiScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { StatisticsScreen } from './src/screens/StatisticsScreen';
import { UdhaarScreen } from './src/screens/UdhaarScreen';
import { HisabProvider, useHisab, type Transaction } from './src/store';
import { colors } from './src/theme';
import type { UpiPayRequest } from './src/upi';
import { lockWebZoom } from './src/webZoomLock';

type SubScreen =
  | 'accounts'
  | 'budgets'
  | 'bills'
  | 'goals'
  | 'history'
  | 'reports'
  | null;

function LockScreen({ pin, onUnlock }: { pin: string; onUnlock: () => void }) {
  const [entered, setEntered] = useState('');
  const [error, setError] = useState(false);

  const press = (key: string) => {
    feedback.keypad();
    if (key === 'back') {
      setEntered((prev) => prev.slice(0, -1));
      setError(false);
      return;
    }
    const next = (entered + key).slice(0, 4);
    setEntered(next);
    if (next.length === 4) {
      if (next === pin) {
        feedback.success();
        onUnlock();
      } else {
        setError(true);
        setTimeout(() => setEntered(''), 350);
      }
    }
  };

  return (
    <View style={styles.lock}>
      <Mascot size={76} expression={error ? 'worried' : 'happy'} />
      <Text style={[styles.lockTitle, styles.lockTitleGap]}>
        Hisu is guarding your hisab
      </Text>
      <Text style={styles.lockSub}>
        {error ? 'Wrong PIN, try again' : 'Enter your 4-digit PIN'}
      </Text>
      <View style={styles.dots}>
        {[0, 1, 2, 3].map((i) => (
          <View
            key={i}
            style={[
              styles.dot,
              entered.length > i && styles.dotOn,
              error && styles.dotError,
            ]}
          />
        ))}
      </View>
      <View style={styles.lockPad}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'].map(
          (key, i) =>
            key === '' ? (
              <View key={i} style={styles.lockKey} />
            ) : (
              <Pressable
                key={i}
                style={styles.lockKey}
                onPress={() => press(key)}
                accessibilityLabel={key === 'back' ? 'Delete' : key}
              >
                {key === 'back' ? (
                  <Ionicons
                    name="backspace-outline"
                    size={24}
                    color={colors.ink}
                  />
                ) : (
                  <Text style={styles.lockKeyText}>{key}</Text>
                )}
              </Pressable>
            ),
        )}
      </View>
    </View>
  );
}

function Shell() {
  const { data, loaded } = useHisab();
  const [tab, setTab] = useState<Tab>('home');
  const [sub, setSub] = useState<SubScreen>(null);
  const [adding, setAdding] = useState(false);
  const [payRequest, setPayRequest] = useState<UpiPayRequest | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [redoSetup, setRedoSetup] = useState(false);
  const [centreOpen, setCentreOpen] = useState(false);

  const startPay = (request: UpiPayRequest) => {
    setAdding(false);
    setEditing(null);
    setSub(null);
    setPayRequest(request);
  };

  const navigate = (screen: string) => {
    if (screen === 'pay') {
      startPay({});
      return;
    }
    if (screen === 'scan') {
      startPay({ autoScan: true });
      return;
    }
    if (
      screen === 'accounts' ||
      screen === 'budgets' ||
      screen === 'bills' ||
      screen === 'goals' ||
      screen === 'history' ||
      screen === 'reports'
    ) {
      setSub(screen);
    } else if (screen === 'stats') {
      setSub(null);
      setTab('stats');
    } else if (screen === 'udhaar') {
      setSub(null);
      setTab('udhaar');
    } else if (screen === 'profile') {
      setSub(null);
      setTab('profile');
    } else {
      setSub(null);
      setTab('home');
    }
  };

  // Rehydrate from phone storage before rendering anything, so a
  // refresh never flashes zeros or overwrites saved data.
  if (!loaded) {
    return (
      <View style={styles.lock}>
        <Mascot size={76} expression="sleeping" />
        <Text style={[styles.lockTitle, styles.lockTitleGap]}>Hisab</Text>
        <Text style={styles.lockSub}>{HISU_TAGLINE}</Text>
      </View>
    );
  }

  if (data.settings.pin && !unlocked) {
    return (
      <LockScreen pin={data.settings.pin} onUnlock={() => setUnlocked(true)} />
    );
  }

  // First run: welcome → money headache → monthly income, Hisu on
  // every screen. Existing users are marked onboarded on load, so
  // they never see this unless they tap Redo setup in Profile.
  if (!data.settings.onboarded || redoSetup) {
    return (
      <OnboardingScreen
        onDone={() => {
          const wasRedo = redoSetup;
          setRedoSetup(false);
          setSub(null);
          setTab(wasRedo ? 'profile' : 'home');
        }}
      />
    );
  }

  const closeAdd = () => {
    setAdding(false);
    setEditing(null);
  };

  return (
    <>
      <View style={styles.body}>
        {payRequest ? (
          <PayUpiScreen
            request={payRequest}
            onBack={() => setPayRequest(null)}
            onDone={() => {
              setPayRequest(null);
              setSub(null);
              setTab('home');
            }}
          />
        ) : adding || editing ? (
          <AddExpenseScreen
            initial={editing}
            onClose={closeAdd}
            onSaved={() => {
              const wasEditing = !!editing;
              closeAdd();
              if (!wasEditing) {
                setSub(null);
                setTab('home');
              }
            }}
          />
        ) : sub === 'accounts' ? (
          <AccountsScreen onBack={() => setSub(null)} />
        ) : sub === 'budgets' ? (
          <BudgetsScreen onBack={() => setSub(null)} />
        ) : sub === 'bills' ? (
          <BillsScreen onBack={() => setSub(null)} onPayUpi={startPay} />
        ) : sub === 'goals' ? (
          <GoalsScreen onBack={() => setSub(null)} />
        ) : sub === 'history' ? (
          <HistoryScreen
            onBack={() => setSub(null)}
            onEditTransaction={(tx) => setEditing(tx)}
          />
        ) : sub === 'reports' ? (
          <ReportsScreen onBack={() => setSub(null)} />
        ) : tab === 'home' ? (
          <DashboardScreen onNavigate={navigate} onAdd={() => setAdding(true)} />
        ) : tab === 'stats' ? (
          <StatisticsScreen onNavigate={navigate} />
        ) : tab === 'udhaar' ? (
          <UdhaarScreen onNavigate={navigate} onPayUpi={startPay} />
        ) : (
          <ProfileScreen onNavigate={navigate} onRedoSetup={() => setRedoSetup(true)} />
        )}
      </View>
      <NavBar
        active={tab}
        onTab={(next) => {
          setPayRequest(null);
          closeAdd();
          setSub(null);
          setTab(next);
        }}
        onAdd={() => setCentreOpen(true)}
      />
      {/* Centre + sheet: scanner first (hero), Add expense second. */}
      <SheetModal
        visible={centreOpen}
        title="Quick add"
        onClose={() => setCentreOpen(false)}
      >
        <Pressable
          style={styles.centreScan}
          onPress={() => {
            setCentreOpen(false);
            startPay({ autoScan: true });
          }}
          accessibilityLabel="Scan and pay any UPI QR code"
        >
          <View style={styles.centreScanIcon}>
            <Ionicons name="qr-code-outline" size={26} color={colors.lime} />
          </View>
          <View style={styles.centreScanText}>
            <Text style={styles.centreScanTitle}>Scan &amp; Pay</Text>
            <Text style={styles.centreScanSub}>
              Scan any UPI QR — amount page opens by itself
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={17} color={colors.ink} />
        </Pressable>
        <MenuRow
          icon="add-circle-outline"
          iconBg={colors.lavender}
          iconFg={colors.ink}
          label="Add expense / income"
          onPress={() => {
            setCentreOpen(false);
            setPayRequest(null);
            setEditing(null);
            setAdding(true);
          }}
          last
        />
      </SheetModal>
    </>
  );
}

export default function App() {
  useEffect(() => {
    lockWebZoom();
    initFeedback().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      <HisabProvider>
        <SafeAreaView style={styles.root} edges={['top']}>
          <StatusBar style="dark" />
          <Shell />
        </SafeAreaView>
      </HisabProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  lock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    backgroundColor: colors.bg,
  },
  lockIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  lockTitle: { fontSize: 21, fontWeight: '800', letterSpacing: -0.6, color: colors.text },
  lockTitleGap: { marginTop: 16 },
  lockSub: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: 6 },
  dots: { flexDirection: 'row', gap: 14, marginVertical: 28 },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.inactive,
  },
  dotOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  dotError: { backgroundColor: colors.red, borderColor: colors.red },
  lockPad: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    maxWidth: 280,
  },
  lockKey: {
    width: 76,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockKeyText: { fontSize: 24, fontWeight: '700', color: colors.text },
  centreScan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: colors.lime,
    borderRadius: 20,
    paddingVertical: 15,
    paddingHorizontal: 15,
    marginBottom: 8,
  },
  centreScanIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centreScanText: { flex: 1, minWidth: 0 },
  centreScanTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4, color: colors.ink },
  centreScanSub: { fontSize: 12, fontWeight: '600', color: 'rgba(23,22,27,0.62)', marginTop: 2, lineHeight: 16 },
});
