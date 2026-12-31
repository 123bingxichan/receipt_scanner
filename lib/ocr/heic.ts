import libheif from "libheif-js/wasm-bundle";

/**
 * Open the picture in a HEIC file, as RGBA pixels. `check` sees its size first and can throw, before any
 * memory is spent on the picture itself. The decoder keeps a copy of the file until told otherwise, and
 * its memory never shrinks, so whatever happens it is told (the usual wrapper, heic-decode, forgets to
 * when a file has no picture in it).
 */
export async function decodeHeic(
  bytes: Uint8Array,
  check: (width: number, height: number) => void
): Promise<{ width: number; height: number; pixels: Buffer }> {
  await libheif.ready;
  const decoder = new libheif.HeifDecoder();
  let images: ReturnType<typeof decoder.decode> = [];
  try {
    images = decoder.decode(bytes);
    const [image] = images;
    if (!image) throw new Error("No picture in the file");
    const [width, height] = [image.get_width(), image.get_height()];
    if (!(width > 0 && height > 0)) throw new Error("The picture has no size");
    check(width, height);
    const data = new Uint8ClampedArray(width * height * 4);
    const drawn = await new Promise((resolve) => image.display({ data, width, height }, resolve));
    if (!drawn) throw new Error("The picture is damaged");
    return { width, height, pixels: Buffer.from(data.buffer) };
  } finally {
    for (const image of images) image.free();
    decoder.decoder?.delete();
  }
}
