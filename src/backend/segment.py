#!/usr/bin/env python3
import os, sys, logging
from flask import Flask, request, send_file
from flask_cors import CORS
from tempfile import mkstemp
import numpy as np
import imageio.v2 as imageio
from skimage import filters, segmentation, measure

logging.basicConfig(stream=sys.stdout, level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
app = Flask(__name__)
CORS(app)  # <-- habilita CORS para todos os origins

@app.route("/segment", methods=["POST"])
def segment():
    logging.info("=== New segmentation request ===")
    # log dos arquivos
    for key, file in request.files.items():
        data = file.read()
        logging.info("Got field '%s': filename=%r, bytes=%d", key, file.filename, len(data))
        file.stream.seek(0)

    # salva temporários
    img_fp = mkstemp(suffix=os.path.splitext(request.files["image"].filename)[1])[1]
    mark_fp = mkstemp(suffix=os.path.splitext(request.files["marker"].filename)[1])[1]
    request.files["image"].save(img_fp)
    request.files["marker"].save(mark_fp)
    logging.info("Saved image → %s; marker → %s", img_fp, mark_fp)

    # --- leitura e conversão
    img = imageio.imread(img_fp)
    if img.ndim == 3:
        logging.info("Converted color image to grayscale")
        img = np.dot(img[..., :3], [0.299, 0.587, 0.114]).astype(np.uint8)
    h, w = img.shape
    logging.info("Original image shape: %dx%d", w, h)

    mark = imageio.imread(mark_fp)
    # marker PNG vem RGBA possivelmente
    if mark.ndim == 3:
        mark = mark[...,3]  # alpha channel
    # redimensiona marker p/ mesma shape
    if mark.shape != img.shape:
        logging.info("Resizing marker from %s to %dx%d", mark.shape, w, h)
        from skimage.transform import resize
        mark = resize(mark, (h, w), order=0, preserve_range=True).astype(np.uint8)

    # extrai coords de in-markers e adiciona 4 corners como out-markers
    in_pts = np.argwhere(mark>0)
    logging.info("#in_markers=%d", len(in_pts))
    out_pts = [(0,0),(0,w-1),(h-1,0),(h-1,w-1)]
    logging.info("Added negative markers at corners")

    # build markers array
    markers = np.zeros_like(img, dtype=np.int32)
    for y,x in in_pts: markers[y,x] = 1
    for y,x in out_pts: markers[y,x] = 2

    # gradient + watershed
    grad = filters.sobel(img)
    logging.info("Computed Sobel gradient")
    labels = segmentation.watershed(grad, markers)
    logging.info("Ran watershed segmentation")

    # pega região do primeiro marcador positivo
    y0,x0 = in_pts[0]
    region = (labels==labels[y0,x0]).astype(np.uint8)*255
    logging.info("Extracted region for first marker")

    # grava máscara de saída
    out_fp = mkstemp(suffix=".png")[1]
    imageio.imwrite(out_fp, region, format="PNG")
    logging.info("Wrote output mask to %s", out_fp)
    logging.info("=== End segmentation request ===\n")

    return send_file(out_fp, mimetype="image/png")

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000)
