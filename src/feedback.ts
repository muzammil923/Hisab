import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

/**
 * Centralised haptics. Screens call one function per interaction; the
 * Profile toggle ("Haptics") enables/disables them, persisted in
 * AsyncStorage.
 */

const STORAGE_KEY = 'hisab.feedbackEnabled.v1';

let enabled = true;
let initialised = false;

export async function initFeedback(): Promise<boolean> {
  if (!initialised) {
    initialised = true;
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      if (saved !== null) enabled = saved === 'true';
    } catch {
      // Feedback is best-effort; never block the app on it.
    }
  }
  return enabled;
}

export function isFeedbackEnabled(): boolean {
  return enabled;
}

export async function setFeedbackEnabled(value: boolean): Promise<void> {
  enabled = value;
  try {
    await AsyncStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // ignore persistence failures
  }
  if (value) feedback.toggle();
}

function haptic(fn: () => Promise<void>) {
  if (!enabled) return;
  fn().catch(() => undefined);
}

export const feedback = {
  /** Nav tab tap: light impact. */
  tab() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  /** Category chips / segmented controls: selection haptic. */
  select() {
    haptic(() => Haptics.selectionAsync());
  },
  /** Centre Add button: light impact. */
  addOpen() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  /** Keypad taps: light haptic. */
  keypad() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  /** Save: success notification haptic. */
  success() {
    haptic(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    );
  },
  /** Toggle switch itself. */
  toggle() {
    haptic(() => Haptics.selectionAsync());
  },
};
