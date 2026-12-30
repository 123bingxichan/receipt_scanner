/** A real, tiny white PNG. Uploads are opened and redrawn, so a file with only a PNG's first bytes is refused. */
export const TINY_PNG = new Uint8Array(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC", "base64")
);

export const pngFile = (name = "r.png") => new File([TINY_PNG], name, { type: "image/png" });
