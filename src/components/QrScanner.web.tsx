import Ionicons from '@expo/vector-icons/Ionicons';
import jsQR from 'jsqr';
import React, { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { feedback } from '../feedback';
import {
  QrScannerShell,
  scannerStyles as styles,
  type ScannerInnerProps,
} from './QrScannerShell';

/**
 * Web Scan & Pay (iPhone Safari preview): getUserMedia rear camera,
 * BarcodeDetector when available, jsQR frame decoding otherwise,
 * plus scan-from-photo. Kept in a .web file so expo-camera (and its
 * web barcode polyfill) never enters the web bundle.
 */
export function QrScanner(props: {
  visible: boolean;
  onClose: () => void;
  onScanned: (raw: string) => void;
}) {
  return (
    <QrScannerShell
      {...props}
      extraAction={({ onRaw, onError }) => (
        <GalleryButton onRaw={onRaw} onError={onError} />
      )}
    >
      {(inner) => <WebScanner {...inner} />}
    </QrScannerShell>
  );
}

function WebScanner({ onRaw, onError, onTorchReady }: ScannerInnerProps) {
  const hostRef = useRef<any>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;
    const host = hostRef.current as unknown as HTMLElement | null;
    if (!host || typeof document === 'undefined') return undefined;

    const video = document.createElement('video');
    video.setAttribute('playsinline', 'true');
    video.setAttribute('muted', 'true');
    video.muted = true;
    video.autoplay = true;
    video.style.position = 'absolute';
    video.style.inset = '0';
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
    host.appendChild(video);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const Detector = (
      window as unknown as { BarcodeDetector?: new (opts?: object) => {
        detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]>;
      } }
    ).BarcodeDetector;
    let detector: InstanceType<NonNullable<typeof Detector>> | null = null;
    try {
      detector = Detector ? new Detector({ formats: ['qr_code'] }) : null;
    } catch {
      detector = null;
    }

    const decodeFrame = async () => {
      if (stopped || video.readyState < 2 || !video.videoWidth || !ctx) return;
      // Centre square crop, capped for decode speed.
      const side = Math.min(video.videoWidth, video.videoHeight);
      const size = Math.min(side, 720);
      canvas.width = size;
      canvas.height = size;
      ctx.drawImage(
        video,
        (video.videoWidth - side) / 2,
        (video.videoHeight - side) / 2,
        side,
        side,
        0,
        0,
        size,
        size,
      );
      try {
        if (detector) {
          const codes = await detector.detect(canvas);
          if (codes.length > 0 && onRaw(codes[0].rawValue)) stop();
          return;
        }
      } catch {
        detector = null; // fall through to jsQR
      }
      const image = ctx.getImageData(0, 0, size, size);
      const code = jsQR(image.data, size, size, {
        inversionAttempts: 'attemptBoth',
      });
      if (code?.data && onRaw(code.data)) stop();
    };

    const stop = () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    };

    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        onError(
          'Camera needs a secure (HTTPS) page in this browser. Paste the QR text or UPI ID instead.',
        );
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch (e) {
        const name = (e as { name?: string })?.name;
        onError(
          name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera for this site in Safari settings, or paste the QR / UPI ID instead.'
            : 'No camera could be opened on this device. Paste the QR text or UPI ID instead.',
        );
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      await video.play().catch(() => undefined);

      const track = stream.getVideoTracks()[0];
      const caps = (
        track?.getCapabilities?.() ?? {}
      ) as MediaTrackCapabilities & { torch?: boolean };
      if (caps.torch) {
        onTorchReady(true, (on) => {
          track
            .applyConstraints({
              advanced: [{ torch: on } as MediaTrackConstraintSet],
            })
            .catch(() => undefined);
        });
      } else {
        onTorchReady(false, null);
      }
      timer = setInterval(() => void decodeFrame(), 220);
    })();

    return () => {
      stop();
      onTorchReady(false, null);
      video.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <View ref={hostRef} style={styles.cameraFill} />;
}

/** Web bonus: decode a QR from a photo/screenshot. */
function GalleryButton({
  onRaw,
  onError,
}: {
  onRaw: (raw: string) => boolean;
  onError: (msg: string) => void;
}) {
  const pick = () => {
    feedback.select();
    if (typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const max = 1200;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('no ctx');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(image.data, canvas.width, canvas.height, {
            inversionAttempts: 'attemptBoth',
          });
          if (code?.data) onRaw(code.data);
          else onError('No QR code found in that photo. Try a clearer image, or paste instead.');
        } catch {
          onError('That photo could not be read. Paste the QR text or UPI ID instead.');
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        onError('That photo could not be read. Paste the QR text or UPI ID instead.');
      };
      img.src = url;
    };
    input.click();
  };

  return (
    <Pressable style={styles.galleryBtn} onPress={pick}>
      <Ionicons name="image-outline" size={17} color="#FFFFFF" />
      <Text style={styles.galleryText}>Scan from photo</Text>
    </Pressable>
  );
}

