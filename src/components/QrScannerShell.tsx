import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { feedback } from '../feedback';
import { colors } from '../theme';
import { parseUpiPayload } from '../upi';
import { Mascot } from './Mascot';

export interface ScannerInnerProps {
  torchOn: boolean;
  onRaw: (raw: string) => boolean;
  onError: (msg: string) => void;
  onTorchReady: (
    supported: boolean,
    toggle?: ((on: boolean) => void) | null,
  ) => void;
}

/**
 * Scan & Pay shell: viewfinder frame, Hisu header, torch, paste
 * fallback. Platform scanners (web getUserMedia / native
 * expo-camera) plug in as children. Only UPI QRs are accepted —
 * anything else shows an honest message and keeps scanning.
 */
export function QrScannerShell({
  visible,
  onClose,
  onScanned,
  extraAction,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  onScanned: (raw: string) => void;
  extraAction?: (props: {
    onRaw: (raw: string) => boolean;
    onError: (msg: string) => void;
  }) => React.ReactNode;
  children: (props: ScannerInnerProps) => React.ReactNode;
}) {
  const [error, setError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const scanAnim = useRef(new Animated.Value(0)).current;
  const doneRef = useRef(false);
  const torchToggleRef = useRef<((on: boolean) => void) | null>(null);

  const handleRaw = useCallback(
    (raw: string): boolean => {
      if (doneRef.current) return true;
      const text = raw.trim();
      if (!text) return false;
      if (!parseUpiPayload(text)) {
        setError(
          `That QR is not a UPI payment code (${text.slice(0, 60)}${text.length > 60 ? '…' : ''}). Point at a UPI QR, or paste instead.`,
        );
        return false;
      }
      doneRef.current = true;
      feedback.success();
      onScanned(text);
      return true;
    },
    [onScanned],
  );

  useEffect(() => {
    if (!visible) return undefined;
    doneRef.current = false;
    setError('');
    setTorchOn(false);
    setShowTips(false);
    const tipTimer = setTimeout(() => setShowTips(true), 8000);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(scanAnim, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scanAnim, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => {
      clearTimeout(tipTimer);
      anim.stop();
    };
  }, [visible, scanAnim]);

  const onTorchReady = useCallback(
    (supported: boolean, toggle?: ((on: boolean) => void) | null) => {
      setTorchSupported(supported);
      torchToggleRef.current = toggle ?? null;
    },
    [],
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        {visible
          ? children({
              torchOn,
              onRaw: handleRaw,
              onError: setError,
              onTorchReady,
            })
          : null}
        <View style={styles.frameWrap} pointerEvents="none">
          <View style={styles.frame}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
            <Animated.View
              style={[
                styles.scanLine,
                {
                  transform: [
                    {
                      translateY: scanAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [14, 232],
                      }),
                    },
                  ],
                },
              ]}
            />
          </View>
          <Text style={styles.hint}>Point at a UPI QR code</Text>
          {showTips && !error ? (
            <Text style={styles.tips}>
              Not scanning? Move a little closer, keep the QR flat and
              well lit, or use Scan from photo below.
            </Text>
          ) : null}
        </View>
        <View style={styles.topBar}>
          <Pressable
            style={styles.roundBtn}
            onPress={() => {
              feedback.select();
              onClose();
            }}
            accessibilityLabel="Close scanner"
          >
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </Pressable>
          <View style={styles.titleRow}>
            <Mascot size={30} expression="thinking" />
            <View>
              <Text style={styles.title}>Scan &amp; Pay</Text>
              <Text style={styles.subtitle}>Point at any UPI QR code</Text>
            </View>
          </View>
          {torchSupported ? (
            <Pressable
              style={[styles.roundBtn, torchOn && styles.roundBtnOn]}
              onPress={() => {
                const next = !torchOn;
                setTorchOn(next);
                feedback.select();
                torchToggleRef.current?.(next);
              }}
              accessibilityLabel={torchOn ? 'Turn torch off' : 'Turn torch on'}
            >
              <Ionicons
                name={torchOn ? 'flashlight' : 'flashlight-outline'}
                size={19}
                color={torchOn ? colors.ink : '#FFFFFF'}
              />
            </Pressable>
          ) : (
            <View style={styles.roundSpacer} />
          )}
        </View>
        <View style={styles.bottom}>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {extraAction?.({ onRaw: handleRaw, onError: setError })}
          <Pressable
            style={styles.pasteBtn}
            onPress={() => {
              feedback.select();
              onClose();
            }}
          >
            <Ionicons name="clipboard-outline" size={17} color={colors.ink} />
            <Text style={styles.pasteText}>Paste QR / UPI ID instead</Text>
          </Pressable>
          <Text style={styles.privacy}>
            Camera is used only to read the QR on this device. PIN is
            entered only in your UPI app.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

export const scannerStyles = StyleSheet.create({
  cameraFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  galleryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(23,22,27,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  galleryText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  permissionBox: {
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 14,
  },
  permissionText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    lineHeight: 21,
  },
  permissionBtn: {
    backgroundColor: colors.ink,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 13,
  },
  permissionBtnText: { fontSize: 14, fontWeight: '800', color: colors.lime },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0B0E' },
  frameWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: { width: 252, height: 252 },
  scanLine: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.lime,
    opacity: 0.9,
  },
  hint: {
    marginTop: 20,
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  tips: {
    marginTop: 8,
    paddingHorizontal: 36,
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: colors.lime },
  cornerTL: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 26 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 26 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 26 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 26 },
  topBar: {
    position: 'absolute',
    top: 0, left: 0, right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 54,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  title: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.75)' },
  roundBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: 'rgba(23,22,27,0.55)',
    alignItems: 'center', justifyContent: 'center',
  },
  roundBtnOn: { backgroundColor: colors.lime },
  roundSpacer: { width: 42, height: 42 },
  bottom: {
    position: 'absolute',
    left: 0, right: 0, bottom: 0,
    paddingHorizontal: 20,
    paddingBottom: 38,
    alignItems: 'center',
    gap: 12,
  },
  error: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    color: '#FFFFFF',
    backgroundColor: 'rgba(224,49,49,0.92)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.lime,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 14,
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  pasteText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  privacy: {
    fontSize: 11.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    lineHeight: 16,
  },
});
