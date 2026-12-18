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
 * Web Scan & Pay (iPhone Safari preview): getUserMedia rear camera at
 * high resolution, BarcodeDetector when genuinely supported (iOS
 * Safari does not ship it, so jsQR is the real path there), multi-pass
 * frame decoding, plus scan-from-photo. Kept in a .web file so
 * expo-camera (and its web barcode polyfill) never enters the web
 * bundle.
 *
 * Why the first version missed QRs on iPhone: getUserMedia with only
 * facingMode gives Safari's low default resolution, and decoding only
 * a centre square crop misses any QR that is not dead-centre (the
 * cover-fit preview and the video frame do not line up). This version
 * requests 1920x1080, decodes the FULL frame first, then a centre
 * crop, then a contrast-stretched pass, at ~10fps.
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

/** Stretch contrast in-place; helps jsQR on glare / low light frames. */
function contrastStretch(image: ImageData): ImageData {
  const d = image.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < d.length; i += 16) {
    const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  if (max - min < 40) return image;
  const scale = 255 / (max - min);
  for (let i = 0; i < d.length; i += 4) {
    const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114 - min) * scale;
    const v = lum < 0 ? 0 : lum > 255 ? 255 : lum;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
  return image;
}

function decodeCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  stretch: boolean,
): string | null {
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(
    (stretch ? contrastStretch(image) : image).data,
    canvas.width,
    canvas.height,
    { inversionAttempts: 'attemptBoth' },
  );
  return code?.data ?? null;
}

function WebScanner({ onRaw, onError, onTorchReady }: ScannerInnerProps) {
  const hostRef = useRef<any>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    let busy = false;
    let pass = 0;
    let lastDecode = 0;
    const host = hostRef.current as unknown as HTMLElement | null;
    if (!host || typeof document === 'undefined') return undefined;

    const video = document.createElement('video');
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.setAttribute('muted', 'true');
    video.muted = true;
    video.autoplay = true;
    video.disableRemotePlayback = true;
    video.style.position = 'absolute';
    video.style.inset = '0';
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
    host.appendChild(video);

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    // BarcodeDetector: only trust it after confirming qr_code support.
    // iOS Safari has no BarcodeDetector, so this stays null there and
    // jsQR runs every frame. If detect() keeps failing, disable it.
    type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
    let detector: Detector | null = null;
    let detectorFails = 0;
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: (new (opts?: object) => Detector) & {
          getSupportedFormats?: () => Promise<string[]>;
        };
      }
    ).BarcodeDetector;
    if (DetectorCtor?.getSupportedFormats) {
      DetectorCtor.getSupportedFormats()
        .then((formats) => {
          if (!stopped && formats.includes('qr_code')) {
            try {
              detector = new DetectorCtor({ formats: ['qr_code'] });
            } catch {
              detector = null;
            }
          }
        })
        .catch(() => undefined);
    }

    const drawPass = (mode: number): boolean => {
      if (!ctx) return false;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (mode === 1) {
        // Centre square crop at high resolution (QR filling frame).
        const side = Math.min(vw, vh);
        const size = Math.min(side, 1024);
        canvas.width = size;
        canvas.height = size;
        ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
      } else {
        // Full frame, capped so jsQR stays fast on iPhone.
        const maxDim = mode === 2 ? 800 : 1280;
        const scale = Math.min(1, maxDim / Math.max(vw, vh));
        canvas.width = Math.max(2, Math.round(vw * scale));
        canvas.height = Math.max(2, Math.round(vh * scale));
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      }
      return true;
    };

    const decodeFrame = async () => {
      if (stopped || busy || video.readyState < 2 || !video.videoWidth || !ctx) return;
      busy = true;
      try {
        if (detector) {
          try {
            const codes = await detector.detect(video);
            if (codes.length > 0 && onRaw(codes[0].rawValue)) {
              stop();
              return;
            }
            detectorFails = 0;
            return;
          } catch {
            detectorFails += 1;
            if (detectorFails >= 3) detector = null;
            // fall through to jsQR this frame
          }
        }
        // Rotate passes so a QR anywhere, at any size, gets a chance:
        // 0 full frame, 1 centre crop, 2 full frame contrast-stretched.
        const mode = pass % 3;
        pass += 1;
        if (!drawPass(mode)) return;
        const data = decodeCanvas(canvas, ctx, mode === 2);
        if (data && onRaw(data)) {
          stop();
          return;
        }
        // Second quick chance each tick on the centre crop when the
        // full-frame pass missed (most common aiming position).
        if (mode === 0 && drawPass(1)) {
          const centre = decodeCanvas(canvas, ctx, false);
          if (centre && onRaw(centre)) stop();
        }
      } finally {
        busy = false;
      }
    };

    const loop = (now: number) => {
      if (stopped) return;
      if (now - lastDecode >= 90) {
        lastDecode = now;
        void decodeFrame();
      }
      raf = requestAnimationFrame(loop);
    };

    const stop = () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    };

    const openCamera = async (): Promise<MediaStream> => {
      // Resolution ladder: Safari honours ideal sizes, and a sharper
      // frame is the single biggest jsQR accuracy win.
      const attempts: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        },
        {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        { video: true, audio: false },
      ];
      let lastError: unknown = null;
      for (const constraints of attempts) {
        try {
          return await navigator.mediaDevices.getUserMedia(constraints);
        } catch (e) {
          lastError = e;
          // Permission denied will not fix itself with other sizes.
          if ((e as { name?: string })?.name === 'NotAllowedError') throw e;
        }
      }
      throw lastError;
    };

    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        onError(
          'Camera needs a secure (HTTPS) page in this browser. Paste the QR text or UPI ID instead.',
        );
        return;
      }
      try {
        stream = await openCamera();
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
      // Wait until frames are actually flowing before decoding;
      // readyState alone can be true with a black first frame.
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        video.addEventListener('playing', done, { once: true });
        video.addEventListener('loadedmetadata', () => {
          video.play().then(done).catch(done);
        }, { once: true });
        video.play().catch(() => undefined);
        setTimeout(done, 2500);
      });
      if (stopped) return;

      const track = stream.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as MediaTrackCapabilities & {
        torch?: boolean;
        focusMode?: string[];
      };
      // Continuous autofocus keeps printed QRs sharp at close range.
      if (caps.focusMode?.includes('continuous')) {
        track
          .applyConstraints({
            advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
          })
          .catch(() => undefined);
      }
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
      raf = requestAnimationFrame(loop);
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

/** Web bonus: decode a QR from a photo/screenshot, multi-scale. */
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
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error('no ctx');
          let found: string | null = null;
          // Try several scales: jsQR can miss very large or very
          // small renderings of the same code.
          for (const max of [1600, 1000, 640]) {
            const scale = Math.min(1, max / Math.max(img.width, img.height));
            canvas.width = Math.max(2, Math.round(img.width * scale));
            canvas.height = Math.max(2, Math.round(img.height * scale));
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            found = decodeCanvas(canvas, ctx, false);
            if (found) break;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            found = decodeCanvas(canvas, ctx, true);
            if (found) break;
          }
          if (!found) {
            // Centre square crop (screenshot with QR in the middle).
            const side = Math.min(img.width, img.height);
            const size = Math.min(side, 1024);
            canvas.width = size;
            canvas.height = size;
            ctx.drawImage(
              img,
              (img.width - side) / 2,
              (img.height - side) / 2,
              side,
              side,
              0,
              0,
              size,
              size,
            );
            found = decodeCanvas(canvas, ctx, false);
          }
          if (found) onRaw(found);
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
