/**
 * Reading a QR from the camera, on whatever phone is at the door.
 *
 * Chrome on Android has a native `BarcodeDetector`: fast, no bundle cost.
 * Safari on iOS does not, and the door phone will most likely be an iPhone —
 * so a JS decoder (jsQR) is loaded on demand and fed frames off a canvas.
 * Both are hidden behind the same tiny interface, so the scanner component
 * does not care which one it got.
 *
 * Every failure path returns null instead of throwing: a frame that cannot be
 * decoded is the normal case, several times a second, and the scan loop must
 * never stop because of one bad frame.
 */

export type QrDetector = {
  detect: (video: HTMLVideoElement) => Promise<string | null>;
};

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
};

export function createBarcodeDetectorAdapter(detector: BarcodeDetectorLike): QrDetector {
  return {
    async detect(video) {
      try {
        const codes = await detector.detect(video);
        return codes[0]?.rawValue ?? null;
      } catch {
        return null;
      }
    },
  };
}

export type JsQrDeps = {
  decode: (
    data: Uint8ClampedArray,
    width: number,
    height: number,
  ) => { data: string } | null | undefined;
  /** Copies the current video frame into pixels, or null if there is no frame yet. */
  grabFrame: (video: HTMLVideoElement) => ImageData | null;
};

export function createJsQrAdapter(deps: JsQrDeps): QrDetector {
  return {
    async detect(video) {
      try {
        const frame = deps.grabFrame(video);
        if (!frame) return null;
        const code = deps.decode(frame.data, frame.width, frame.height);
        return code?.data ?? null;
      } catch {
        return null;
      }
    },
  };
}

export function pickQrEngine(win: Window): "barcode-detector" | "jsqr" {
  return "BarcodeDetector" in win ? "barcode-detector" : "jsqr";
}

/**
 * Frame grabber backed by a canvas kept alive between calls — allocating a
 * canvas per frame would churn memory on a phone running for hours.
 */
function createCanvasFrameGrabber(): (video: HTMLVideoElement) => ImageData | null {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });

  return (video) => {
    if (!context || !video.videoWidth || !video.videoHeight) return null;
    // Downscale wide frames: jsQR gets slower with pixel count and a QR held up
    // to the lens is legible well below the sensor's resolution.
    const scale = Math.min(1, 640 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  };
}

export async function createQrDetector(win: Window = window): Promise<QrDetector> {
  if (pickQrEngine(win) === "barcode-detector") {
    const Ctor = (win as unknown as { BarcodeDetector: new (o?: unknown) => BarcodeDetectorLike })
      .BarcodeDetector;
    return createBarcodeDetectorAdapter(new Ctor({ formats: ["qr_code"] }));
  }

  // Loaded only where it is needed, so Android does not pay for it.
  const { default: jsQR } = await import("jsqr");
  return createJsQrAdapter({
    decode: (data, width, height) => jsQR(data, width, height, { inversionAttempts: "dontInvert" }),
    grabFrame: createCanvasFrameGrabber(),
  });
}
