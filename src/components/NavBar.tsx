import Ionicons from '@expo/vector-icons/Ionicons';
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
 * Mockup nav bar: white bar, icons only, order Home / Udhaar /
 * centre lime + (raised slightly) / Stats / Profile, lime
 * underline under the active icon.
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
        <View style={[styles.activeBar, isActive && styles.activeBarOn]} />
      </Pressable>
    );
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {item('home', 'home', 'home-outline')}
      {item('udhaar', 'people', 'people-outline')}
      <View style={styles.tab}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          onPress={() => {
            feedback.addOpen();
            onAdd();
          }}
        >
          <View style={styles.fab}>
            <Ionicons name="add" size={26} color={colors.ink} />
          </View>
        </Pressable>
      </View>
      {item('stats', 'bar-chart', 'bar-chart-outline')}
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
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -18,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    shadowColor: colors.green,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  activeBar: {
    width: 18,
    height: 3,
    borderRadius: 2,
    marginTop: 4,
    backgroundColor: 'transparent',
  },
  activeBarOn: { backgroundColor: colors.lime },
});
