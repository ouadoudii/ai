const validPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif']);
const maxInputBytes = 24 * 1024 * 1024;
const maxPhotoSide = 960;
const maxStoredStringLength = 380_000;

export async function encodeLocalMealPhoto(file: File): Promise<string> {
  if (file.size === 0 || file.size > maxInputBytes || !validPhotoTypes.has(file.type)) throw new Error('Unsupported photo');
  const url = URL.createObjectURL(file);
  try {
    const source = new Image();
    source.src = url;
    await source.decode();
    const { naturalWidth: width, naturalHeight: height } = source;
    if (width < 1 || height < 1 || width * height > 48_000_000) throw new Error('Invalid photo size');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, maxPhotoSide / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Photo encoding unavailable');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.45]) {
      const encoded = canvas.toDataURL('image/jpeg', quality);
      if (encoded.startsWith('data:image/jpeg;base64,') && encoded.length <= maxStoredStringLength) return encoded;
    }
    throw new Error('Photo encoding too large');
  } finally {
    URL.revokeObjectURL(url);
  }
}
