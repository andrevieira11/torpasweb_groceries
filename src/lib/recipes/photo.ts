/** Is this import a photographed page (its `url` is only a label then), not a video link? */
export const isPhoto = (url: string) => url.startsWith("photo:");

/** Long side in pixels: small print on a full cookbook page is still sharp, the upload stays small. */
const MAX_SIDE = 2000;

/**
 * A picked picture → a JPEG that is upright and small enough to send (browser only). Drawing it
 * through a canvas also leaves the phone's extras behind (place, date, camera).
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    if (!blob) throw new Error("no jpeg");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
