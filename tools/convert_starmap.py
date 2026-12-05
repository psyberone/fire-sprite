#!/usr/bin/env python3
"""Convert NASA's Deep Star Maps 2020 EXR into the two JPEGs the sky layer loads.

Usage:
    python3 tools/convert_starmap.py /path/to/starmap_2020_8k.exr web/public/

Source file: starmap_2020_8k.exr from https://svs.gsfc.nasa.gov/4851
(8192 x 4096, plate carree, celestial coordinates, centred on 0h right
ascension with right ascension increasing to the left).

Needs: pip install OpenEXR numpy pillow opencv-python-headless
"""
import os
import sys

import cv2
import numpy as np
import OpenEXR
from PIL import Image


def encode(linear):
    """Gamma-encode so the faint Milky Way survives 8 bits. The shader stretches it back."""
    return (np.power(linear, 1 / 2.2) * 255 + 0.5).astype(np.uint8)


def main(src, out_dir):
    linear = np.clip(OpenEXR.File(src).channels()["RGB"].pixels.astype(np.float32), 0, 1)
    for name, size, quality in [("sky-8k.jpg", None, 88), ("sky-4k.jpg", (4096, 2048), 90)]:
        img = linear if size is None else cv2.resize(linear, size, interpolation=cv2.INTER_AREA)
        path = os.path.join(out_dir, name)
        Image.fromarray(encode(img), "RGB").save(path, quality=quality, subsampling=0, optimize=True)
        print(f"{name}: {img.shape[1]} x {img.shape[0]}, {os.path.getsize(path) / 1e6:.2f} MB")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
