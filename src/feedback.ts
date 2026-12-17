import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

/**
 * Centralised haptics + premium UI sounds.
 * Screens call one function per interaction; the Profile toggle
 * ("Sound & Haptics") enables/disables both, persisted in AsyncStorage.
 * Sounds respect the platform silent-mode defaults (playsInSilentMode: false).
 */

const STORAGE_KEY = 'hisab.feedbackEnabled.v1';

let enabled = true;
let initialised = false;

const sources = {
  tap: require('../assets/sounds/tap.wav'),
  tick: require('../assets/sounds/tick.wav'),
  toggle: require('../assets/sounds/toggle.wav'),
  open: require('../assets/sounds/open.wav'),
  success: require('../assets/sounds/success.wav'),
} as const;

type SoundName = keyof typeof sources;
const players: Partial<Record<SoundName, AudioPlayer>> = {};

export async function initFeedback(): Promise<boolean> {
  if (!initialised) {
    initialised = true;
    try {
      const saved = await AsyncStorage.getItem(STORAGE_KEY);
      if (saved !== null) enabled = saved === 'true';
      await setAudioModeAsync({ playsInSilentMode: false });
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

function play(name: SoundName, volume: number) {
  if (!enabled) return;
  try {
    let player = players[name];
    if (!player) {
      player = createAudioPlayer(sources[name]);
      players[name] = player;
    }
    player.volume = volume;
    void player.seekTo(0).then(() => player?.play());
  } catch {
    // ignore audio failures (e.g. web, silent hardware)
  }
}

function haptic(fn: () => Promise<void>) {
  if (!enabled) return;
  fn().catch(() => undefined);
}

export const feedback = {
  /** Nav tab tap: light impact + very soft tap. */
  tab() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    play('tap', 0.5);
  },
  /** Category chips / segmented controls: selection haptic + toggle sound. */
  select() {
    haptic(() => Haptics.selectionAsync());
    play('toggle', 0.55);
  },
  /** Centre Add button: medium impact + soft open chime. */
  addOpen() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    play('open', 0.7);
  },
  /** Keypad taps: light haptic + very soft tick. */
  keypad() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    play('tick', 0.45);
  },
  /** Save Expense: success notification haptic + success chime. */
  success() {
    haptic(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    );
    play('success', 0.85);
  },
  /** Toggle switch itself. */
  toggle() {
    haptic(() => Haptics.selectionAsync());
    play('toggle', 0.6);
  },
};
