# Langkah 2: warnai ulang & kompres overlay (keluaran -> public/risiko/).
import glob, os, numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS=None
out='/tmp/overlay2'; os.makedirs(out,exist_ok=True)
STOPS=[(0,(34,197,94)),(0.35,(163,206,40)),(0.5,(250,204,21)),(0.7,(249,115,22)),(1,(220,38,38))]
def warna(v):
    xs=[s[0] for s in STOPS]
    return np.stack([np.interp(v,xs,[s[1][k] for s in STOPS]) for k in range(3)],-1)
for f in glob.glob('/tmp/overlay/risiko-*.png'):
    a=np.asarray(Image.open(f)).astype(np.float32)
    rgb=a[...,:3]/255; m=a[...,3]>0
    mx=rgb.max(-1); mn=rgb.min(-1); d=mx-mn+1e-9; r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    idx=np.interp(h,[0,30,45,60,75,115],[1,0.8,0.6,0.45,0.3,0]); idx[~m]=0
    # downscale ~1.6x, fill holes
    W,H=m.shape[1], m.shape[0]
    I=Image.fromarray((idx*255).astype(np.uint8)).resize((W,H),Image.BOX)
    M=Image.fromarray((m*255).astype(np.uint8)).resize((W,H),Image.BOX)
    Mf=M.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(3))
    num=np.asarray(I.filter(ImageFilter.BoxBlur(3))).astype(np.float32); den=np.asarray(M.filter(ImageFilter.BoxBlur(3))).astype(np.float32)
    v=np.clip(num/np.maximum(den,1),0,1)
    v=np.round(v*12)/12
    mask=np.asarray(Mf)>127
    rgba=np.zeros((H,W,4),np.uint8); rgba[...,:3]=warna(v).astype(np.uint8); rgba[...,3]=np.where(mask,255,0)
    im=Image.fromarray(rgba).quantize(colors=24,method=Image.FASTOCTREE)
    p=os.path.join(out,os.path.basename(f)); im.save(p,optimize=True); print(p,W,H,os.path.getsize(p)//1024,'KB')
