import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Mascot } from './Mascot';
import {
  QrScannerShell,
  scannerStyles as styles,
  type ScannerInnerProps,
} from './QrScannerShell';

/**
 * Native Scan & Pay: expo-camera CameraView with QR barcode
 * scanning and torch. Web uses QrScanner.web.tsx instead, so this
 * file (and expo-camera) stays out of the web bundle.
 */
export function QrScanner(props: {
  visible: boolean;
  onClose: () => void;
  onScanned: (raw: string) => void;
}) {
  return (
    <QrScannerShell {...props}>
      {(inner) => <NativeScanner {...inner} />}
    </QrScannerShell>
  );
}

function NativeScanner({ torchOn, onRaw, onError, onTorchReady }: ScannerInnerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const askedRef = useRef(false);

  useEffect(() => {
    onTorchReady(true);
    return () => onTorchReady(false);
  }, [onTorchReady]);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain && !askedRef.current) {
      askedRef.current = true;
      requestPermission().catch(() => undefined);
    }
    if (permission && !permission.granted && !permission.canAskAgain) {
      onError(
        'Camera permission is off for Hisab. Enable it in system Settings, or paste the QR / UPI ID instead.',
      );
    }
  }, [permission, requestPermission, onError]);

  if (!permission?.granted) {
    return (
      <View style={[styles.cameraFill, styles.permissionBox]}>
        <Mascot size={64} expression="thinking" />
        <Text style={styles.permissionText}>
          Hisu needs camera permission to scan UPI QR codes.
        </Text>
        <Pressable
          style={styles.permissionBtn}
          onPress={() => void requestPermission()}
        >
          <Text style={styles.permissionBtnText}>Allow camera</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <CameraView
      style={styles.cameraFill}
      facing="back"
      enableTorch={torchOn}
      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      onBarcodeScanned={(result) => {
        onRaw(result.data);
      }}
    />
  );
}

