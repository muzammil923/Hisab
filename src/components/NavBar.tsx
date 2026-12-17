import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { feedback } from '../feedback';
import { colors } from '../theme';

export type Tab = 'home' | 'stats' | 'udhaar' | 'profile';

interface Props {
  active: Tab;
  onTab: (tab: Tab) => void;
  onAdd: () => void;
}

/**
 * Locked nav bar: white integrated bar, icons ONLY (no labels),
 * filled black active icon, outline grey inactive, centre green
 * gradient circle with sparkle sitting LEVEL with the other icons.
 */
export function NavBar({ active, onTab, onAdd }: Props) {
  const insets = useSafeAreaInsets();

  const item = (
    tab: Tab,
    filled: keyof typeof Ionicons.glyphMap,
    outline: keyof typeof Ionicons.glyphMap,
  ) => {
    const isActive = active === tab;
    return (
      <Pressable
        key={tab}
        accessibilityRole="button"
        accessibilityLabel={tab}
        style={styles.tab}
        onPress={() => {
          feedback.tab();
          onTab(tab);
        }}
      >
        <Ionicons
          name={isActive ? filled : outline}
          size={24}
          color={isActive ? colors.ink : colors.inactive}
        />
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {item('home', 'home', 'home-outline')}
      {item('stats', 'bar-chart', 'bar-chart-outline')}
      <View style={styles.tab}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          onPress={() => {
            feedback.addOpen();
            onAdd();
          }}
        >
          <LinearGradient
            colors={['#E9FFB0', colors.greenLight, colors.green]}
            start={{ x: 0.2, y: 0.1 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.fab}
          >
            <Ionicons name="sparkles" size={22} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>
      </View>
      {item('udhaar', 'wallet', 'wallet-outline')}
      {item('profile', 'person', 'person-outline')}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: 'rgba(23,22,27,0.05)',
    paddingTop: 14,
    paddingHorizontal: 18,
  },
  tab: {
    width: 52,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.green,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
  },
});
