/** Longest side to send. The text on a receipt stays sharp, and the file is small enough to upload quickly. */
const MAX_SIDE = 2600;
const SMALL_ENOUGH = 1_500_000;
/** Vercel refuses uploads over about 4.5 MB, including the form around the photo. */
const HOSTED_LIMIT = 4_300_000;

/**
 * Make a photo smaller before uploading it, as an upright JPEG. Works for whatever the browser can open:
 * Safari opens the iPhone's HEIC photos, other browsers don't, and those are sent as they are for the
 * server to convert.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  const smaller = await redraw(file).catch(() => null);
  const result = smaller ?? file;
  if (result.size > HOSTED_LIMIT && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) {
    throw new Error("This photo is too big to upload from this browser. Take a screenshot of it and upload that, or use Safari on your phone.");
  }
  return result;
}

async function redraw(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    if (scale === 1 && file.size <= SMALL_ENOUGH && file.type === "image/jpeg") return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context || !canvas.width || !canvas.height) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = "high";
    // Browsers turn the photo upright as they draw it.
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.88, 0.7]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= HOSTED_LIMIT) {
        return new File([blob], `${file.name.replace(/\.[^.]*$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
      }
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
