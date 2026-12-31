/** The parts of libheif-js that lib/ocr/heic.ts uses. The package has no types for this file. */
declare module "libheif-js/wasm-bundle" {
  interface Pixels {
    data: Uint8ClampedArray;
    width: number;
    height: number;
  }
  interface HeifImage {
    get_width(): number;
    get_height(): number;
    /** Fills in `pixels` and passes them on, or null if the picture can't be decoded. */
    display(pixels: Pixels, done: (pixels: Pixels | null) => void): void;
    free(): void;
  }
  interface HeifDecoder {
    /** The open file, once there is one. */
    decoder: { delete(): void } | null;
    decode(bytes: Uint8Array): HeifImage[];
  }
  const libheif: { ready: Promise<unknown>; HeifDecoder: new () => HeifDecoder; HEAPU8: Uint8Array };
  export default libheif;
}
