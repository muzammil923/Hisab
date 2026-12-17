import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NavBar, type Tab } from './src/components/NavBar';
import { initFeedback } from './src/feedback';
import { AddExpenseScreen } from './src/screens/AddExpenseScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { StatisticsScreen } from './src/screens/StatisticsScreen';
import { UdhaarScreen } from './src/screens/UdhaarScreen';
import { HisabProvider } from './src/store';
import { colors } from './src/theme';

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    initFeedback().catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      <HisabProvider>
        <SafeAreaView style={styles.root} edges={['top']}>
          <StatusBar style="dark" />
          <View style={styles.body}>
            {adding ? (
              <AddExpenseScreen
                onClose={() => setAdding(false)}
                onSaved={() => {
                  setAdding(false);
                  setTab('home');
                }}
              />
            ) : tab === 'home' ? (
              <DashboardScreen />
            ) : tab === 'stats' ? (
              <StatisticsScreen />
            ) : tab === 'udhaar' ? (
              <UdhaarScreen />
            ) : (
              <ProfileScreen />
            )}
          </View>
          <NavBar
            active={tab}
            onTab={(next) => {
              setAdding(false);
              setTab(next);
            }}
            onAdd={() => setAdding(true)}
          />
        </SafeAreaView>
      </HisabProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
});
