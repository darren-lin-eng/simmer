/**
 * Photo downscaling for the cooking log. Photos are stored as JPEG Blobs, at most
 * 1280 px on the long side, so a year of cooking does not fill the phone.
 *
 * HEIC: iPhone cameras save HEIC, but Safari converts the picked photo to JPEG when
 * it hands it to an `<input type="file" accept="image/*">`, so the decoder here only
 * ever sees formats the browser can draw. If a browser passes HEIC through and cannot
 * decode it, the decode fails and the person sees the plain message below.
 */

export const PHOTO_ERROR = 'This photo could not be read. Try another one.';

/** Size that fits inside a max × max square, keeping the aspect ratio. Never upscales. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  if (!(w > 0) || !(h > 0) || !(max > 0)) return { width: 0, height: 0 };
  const long = Math.max(w, h);
  if (long <= max) return { width: Math.round(w), height: Math.round(h) };
  const k = max / long;
  return {
    width: Math.max(1, Math.round(w * k)),
    height: Math.max(1, Math.round(h * k)),
  };
}

type Decoded = { source: CanvasImageSource; width: number; height: number; done: () => void };

async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() };
    } catch {
      // Fall through to the image element, which some browsers decode more formats with.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(PHOTO_ERROR));
      img.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      done: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

/** Decodes an image, fits it within maxSide and re-encodes it as JPEG. Rejects with PHOTO_ERROR. */
export async function downscaleImage(file: Blob, maxSide = 1280, quality = 0.8): Promise<Blob> {
  if (file.type && !file.type.startsWith('image/')) throw new Error(PHOTO_ERROR);
  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new Error(PHOTO_ERROR);
  }
  try {
    const { width, height } = fitWithin(decoded.width, decoded.height, maxSide);
    if (width === 0 || height === 0) throw new Error(PHOTO_ERROR);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(PHOTO_ERROR);
    // JPEG has no transparency; a white ground keeps transparent PNGs from turning black.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    );
    if (!blob) throw new Error(PHOTO_ERROR);
    return blob;
  } catch {
    throw new Error(PHOTO_ERROR);
  } finally {
    decoded.done();
  }
}
