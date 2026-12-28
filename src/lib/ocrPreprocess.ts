/**
 * Real HTML5 Canvas image preprocessing pipeline for printed medicine foil/blister strips.
 * Converts glare-prone foil photos to high-contrast grayscale + adaptive local thresholding
 * before passing into Tesseract OCR, substantially improving recognition on curved labels.
 */

export async function preprocessStripForOcr(
  imageDataUrl: string,
  options: { enhanceContrast?: boolean; adaptiveThreshold?: boolean } = {}
): Promise<string> {
  const { enhanceContrast = true, adaptiveThreshold = true } = options;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode strip image for OCR preprocessing.'));
    el.src = imageDataUrl;
  });

  // Upscale small strip crops so Tesseract sees crisp character strokes
  const targetWidth = Math.max(640, Math.min(1600, img.naturalWidth));
  const scale = targetWidth / Math.max(1, img.naturalWidth);
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageDataUrl;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Step 1: Luminance grayscale
  const gray = new Uint8ClampedArray(w * h);
  let minVal = 255;
  let maxVal = 0;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    gray[p] = lum;
    if (lum < minVal) minVal = lum;
    if (lum > maxVal) maxVal = lum;
  }

  // Step 2: Contrast stretch (removes foil washout / dim counter lighting)
  if (enhanceContrast && maxVal - minVal > 12) {
    const span = maxVal - minVal;
    for (let p = 0; p < gray.length; p++) {
      gray[p] = Math.round(((gray[p] - minVal) / span) * 255);
    }
  }

  // Step 3: Fast integral-image adaptive threshold (handles uneven curved foil shadows)
  if (adaptiveThreshold) {
    const integral = new Uint32Array((w + 1) * (h + 1));
    for (let y = 1; y <= h; y++) {
      let rowSum = 0;
      const rowOffset = y * (w + 1);
      const prevRowOffset = (y - 1) * (w + 1);
      const gRowOffset = (y - 1) * w;
      for (let x = 1; x <= w; x++) {
        rowSum += gray[gRowOffset + x - 1];
        integral[rowOffset + x] = integral[prevRowOffset + x] + rowSum;
      }
    }

    const radius = Math.max(8, Math.round(Math.min(w, h) / 18));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(h - 1, y + radius);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(w - 1, x + radius);
        const count = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum =
          integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
          integral[y0 * (w + 1) + (x1 + 1)] -
          integral[(y1 + 1) * (w + 1) + x0] +
          integral[y0 * (w + 1) + x0];
        const mean = sum / count;
        const idx = y * w + x;
        const val = gray[idx] < mean * 0.88 ? 0 : 255;
        const di = idx * 4;
        d[di] = val;
        d[di + 1] = val;
        d[di + 2] = val;
        d[di + 3] = 255;
      }
    }
  } else {
    for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
      d[i] = gray[p];
      d[i + 1] = gray[p];
      d[i + 2] = gray[p];
      d[i + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}
