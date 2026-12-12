# Olah peta risiko BPBD (JPG) menjadi overlay + indeks per kelurahan. Langkah 1: python geo3.py <folder_keluaran> src/data/batas_wilayah.json (sumber JPG di '4. RISIKO/JPG/').
import sys, json, glob, os
from PIL import Image, ImageDraw
import numpy as np
Image.MAX_IMAGE_PIXELS=None
src='/tmp/data/risiko/4. RISIKO/JPG/'; out=sys.argv[1]; batas=sys.argv[2]
os.makedirs(out,exist_ok=True)
X0,DX=489,(5707-489)/3   # px per 5'
Y0,DY=1550,(3292-1550)
lon0=112+35/60; lat0=-7.25; deg=5/60
px=lambda lng:X0+(lng-lon0)/deg*DX
py=lambda lat:Y0+(lat0-lat)/deg*DY
LNG=(112.58,112.86); LAT=(-7.355,-7.18)
x1,x2=int(px(LNG[0])),int(px(LNG[1])); y1,y2=int(py(LAT[1])),int(py(LAT[0]))
print('crop',x1,x2,y1,y2)
B=json.load(open(batas))
def hsvidx(a):
    rgb=a/255.0; mx=rgb.max(-1); mn=rgb.min(-1); d=mx-mn+1e-9
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    s=d/(mx+1e-9)
    risk=(s>0.55)&(mx>0.45)&(h<135)&(h>=0)&~((h>300))
    idx=np.interp(h,[0,30,45,60,75,115],[1,0.8,0.6,0.45,0.3,0])
    return risk,idx
meta={}
SC=4 # downscale
for f in sorted(glob.glob(src+'*.jpg')):
    nama=os.path.basename(f).replace('PETA RISIKO ','').replace(' KOTA SURABAYA.jpg','')
    slug=nama.lower().replace(' & ','-').replace(' ','-')
    im=Image.open(f).convert('RGB').crop((x1,y1,x2,y2))
    im=im.resize((im.width//SC,im.height//SC),Image.LANCZOS)
    a=np.asarray(im).astype(np.float32)
    risk,idx=hsvidx(a)
    rgba=np.zeros(a.shape[:2]+(4,),np.uint8); rgba[...,:3]=a.astype(np.uint8); rgba[...,3]=np.where(risk,255,0)
    Image.fromarray(rgba).save(f'{out}/risiko-{slug}.png',optimize=True)
    # per kelurahan
    w,h=im.size; per={}
    fx=lambda lng:(px(lng)-x1)/SC; fy=lambda lat:(py(lat)-y1)/SC
    for kode,p in B['kelurahan'].items():
        m=Image.new('L',(w,h),0); d=ImageDraw.Draw(m)
        for ring in p['luar']: d.polygon([(fx(q[1]),fy(q[0])) for q in ring],fill=1)
        for ring in p['dalam']: d.polygon([(fx(q[1]),fy(q[0])) for q in ring],fill=0)
        mk=np.asarray(m).astype(bool); tot=mk.sum(); rk=mk&risk
        if tot==0: continue
        v=idx[rk]
        per[kode]={'i':round(float(v.mean()),3) if v.size else 0,'t':round(float((v>=0.6).sum()/tot),3),'c':round(float(rk.sum()/tot),3)}
    meta[slug]={'nama':nama.title(),'per':per}
    print(slug, len(per), np.mean([x['i'] for x in per.values()]))
json.dump({'bounds':[[LNG[0],LAT[1]],[LNG[1],LAT[0]]],'peta':meta},open(f'{out}/risiko_kelurahan.json','w'),separators=(',',':'))
