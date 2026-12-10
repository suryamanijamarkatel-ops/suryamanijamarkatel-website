import { SCHEMA_LIMITS } from '../types/course';

/**
 * Compresses an uploaded image file (QR code or teacher photo) in the browser
 * so it stays crisp and scannable while fitting safely inside Firestore document limits.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 480,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('कृपया मान्य फोटो फाइल (PNG, JPG वा WebP) मात्र छान्नुहोस्।');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('फोटो पढ्न सकिएन।'));
      image.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ब्राउजरमा फोटो प्रशोधन गर्न सकिएन।');
    }

    // White backdrop ensures transparent QR PNGs remain crisp and scannable
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const qualities = [0.88, 0.78, 0.65, 0.5];
    for (const q of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', q);
      if (dataUrl.length <= SCHEMA_LIMITS.SITE_MEDIA_MAX - 1000) {
        return dataUrl;
      }
    }

    // Fallback smaller dimension if image is extremely dense
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.min(320, width);
    smallCanvas.height = Math.min(320, height);
    const sCtx = smallCanvas.getContext('2d');
    if (!sCtx) {
      throw new Error('फोटो साइज सानो बनाउन सकिएन।');
    }
    sCtx.fillStyle = '#FFFFFF';
    sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
    sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
    const smallUrl = smallCanvas.toDataURL('image/jpeg', 0.7);
    if (smallUrl.length > SCHEMA_LIMITS.SITE_MEDIA_MAX) {
      throw new Error('यो फोटो धेरै ठूलो छ। कृपया सानो साइजको फोटो छान्नुहोस्।');
    }
    return smallUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
