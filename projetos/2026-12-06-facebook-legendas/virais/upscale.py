# Upscale 4x com Real-ESRGAN (ONNX), em blocos com sobreposição.
# Uso: python3 upscale.py modelo.onnx entrada.jpg saida.png
import sys, numpy as np, onnxruntime as ort
from PIL import Image
model, src, dst = sys.argv[1:4]
s = ort.InferenceSession(model)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255.0
H, W, _ = img.shape; T, O, S = 160, 16, 4
out = np.zeros((H*S, W*S, 3), np.float32); wsum = np.zeros((H*S, W*S, 1), np.float32)
for y in range(0, H, T):
    for x in range(0, W, T):
        y0, x0 = max(y-O, 0), max(x-O, 0); y1, x1 = min(y+T+O, H), min(x+T+O, W)
        tile = img[y0:y1, x0:x1].transpose(2, 0, 1)[None]
        r = s.run(None, {'input': tile})[0][0].transpose(1, 2, 0)
        # copia só a parte central (sem a margem de sobreposição)
        cy0, cx0 = (y-y0)*S, (x-x0)*S
        cy1, cx1 = cy0 + (min(y+T, H)-y)*S, cx0 + (min(x+T, W)-x)*S
        out[y*S:min(y+T,H)*S, x*S:min(x+T,W)*S] = r[cy0:cy1, cx0:cx1]
Image.fromarray((np.clip(out, 0, 1)*255).round().astype(np.uint8)).save(dst)
print(dst, out.shape)
