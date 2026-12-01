import { describe, it, expect, vi } from "vitest";
import { createBarcodeDetectorAdapter, createJsQrAdapter, pickQrEngine } from "./qr-reader";

const fakeVideo = { videoWidth: 640, videoHeight: 480 } as unknown as HTMLVideoElement;

describe("createBarcodeDetectorAdapter", () => {
  it("returns the value of the first code in frame", async () => {
    const detector = createBarcodeDetectorAdapter({
      detect: async () => [{ rawValue: "BS1.abc" }, { rawValue: "BS1.def" }],
    });
    expect(await detector.detect(fakeVideo)).toBe("BS1.abc");
  });

  it("returns null when the frame holds no code", async () => {
    const detector = createBarcodeDetectorAdapter({ detect: async () => [] });
    expect(await detector.detect(fakeVideo)).toBeNull();
  });

  it("swallows a decode error: a bad frame must not stop the loop", async () => {
    const detector = createBarcodeDetectorAdapter({
      detect: async () => {
        throw new Error("decode failed");
      },
    });
    expect(await detector.detect(fakeVideo)).toBeNull();
  });
});

describe("createJsQrAdapter", () => {
  const imageData = { data: new Uint8ClampedArray(4), width: 2, height: 2 } as ImageData;

  it("decodes the frame grabbed from the video", async () => {
    const decode = vi.fn(() => ({ data: "BS1.abc" }));
    const detector = createJsQrAdapter({ decode, grabFrame: () => imageData });
    expect(await detector.detect(fakeVideo)).toBe("BS1.abc");
    expect(decode).toHaveBeenCalledWith(imageData.data, imageData.width, imageData.height);
  });

  it("returns null when the frame holds no code", async () => {
    const detector = createJsQrAdapter({ decode: () => null, grabFrame: () => imageData });
    expect(await detector.detect(fakeVideo)).toBeNull();
  });

  it("returns null while the camera has not produced a frame yet", async () => {
    const decode = vi.fn(() => ({ data: "BS1.abc" }));
    const detector = createJsQrAdapter({ decode, grabFrame: () => null });
    expect(await detector.detect(fakeVideo)).toBeNull();
    expect(decode).not.toHaveBeenCalled();
  });

  it("swallows a decode error", async () => {
    const detector = createJsQrAdapter({
      decode: () => {
        throw new Error("boom");
      },
      grabFrame: () => imageData,
    });
    expect(await detector.detect(fakeVideo)).toBeNull();
  });
});

describe("pickQrEngine", () => {
  it("uses the browser detector when the browser has one", () => {
    const win = { BarcodeDetector: class {} } as unknown as Window;
    expect(pickQrEngine(win)).toBe("barcode-detector");
  });

  it("falls back to the bundled reader on Safari, which has no detector", () => {
    expect(pickQrEngine({} as Window)).toBe("jsqr");
  });
});
