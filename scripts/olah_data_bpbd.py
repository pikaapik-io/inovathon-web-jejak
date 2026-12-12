# Konversi shapefile/xlsx BPBD (posko, rumah pompa, patahan, peralatan) ke JSON di src/data/. Butuh pyshp, pyproj, pandas, openpyxl.
import json, shapefile, pandas as pd, sys
from pyproj import Transformer
OUT=sys.argv[1]
# posko + personel (PDF CC112 2026) 
pers={'Mastrip':4,'Surabaya Selatan':5,'Surabaya Barat':6,'Jemursari':5,'Surabaya Timur':6,'Surabaya Utara':5,'Kedung Cowek':4,'Dukuh Pakis':5,'Wiyung':4,'Surabaya Pusat':6}
r=shapefile.Reader('/tmp/data/posko/Lokasi Posko Terpadu Kedaruratan Kota Surabaya/Lokasi_Posko_Terpadu.shp')
posko=[]
for rec in r.records():
    d=rec.as_dict(); n=d['Nama'].replace('Posko Terpadu ','')
    posko.append({'id':f"PSK-{int(d['No']):02d}",'nama':d['Nama'],'singkat':n,'alamat':d['Alamat'],'keterangan':d['Keterangan'] or '','lat':d['Latitude'],'lng':d['Longitude'],'personel_bpbd':pers[n],'label_data':'AKTUAL','sumber':'Shapefile Lokasi Posko Terpadu Kedaruratan (BPBD) + personel dari paparan Command Center 112 (2026)'})
json.dump(posko,open(f'{OUT}/posko.json','w'),ensure_ascii=False,indent=1)
# rumah pompa
r=shapefile.Reader('/tmp/data/pompa/Data Rumah Pompa Tahun 2025/Lokasi_Rumah_Pompa.shp')
rp=[]
for rec,s in zip(r.records(),r.shapes()):
    d=rec.as_dict()
    if not d['RUMAH_POMP'].strip(): continue
    x,y=s.points[0]
    rp.append([d['RUMAH_POMP'].strip(),(d['ALAMAT'] or '').strip(),round(y,6),round(x,6)])
json.dump(rp,open(f'{OUT}/rumah_pompa.json','w'),ensure_ascii=False,separators=(',',':'))
# patahan
t=Transformer.from_crs('EPSG:32749','EPSG:4326',always_xy=True)
r=shapefile.Reader('/tmp/data/patahan/PATAHAN AKTIF SURABAYA/PATAHAN AKTIF SURABAYA/PATAHAN.shp')
feats=[]
for rec,s in zip(r.records(),r.shapes()):
    d=rec.as_dict(); parts=list(s.parts)+[len(s.points)]
    lines=[[ [round(c,6) for c in t.transform(*p)] for p in s.points[parts[i]:parts[i+1]]] for i in range(len(parts)-1)]
    feats.append({'type':'Feature','properties':{'nama':d['NAMOBJ'],'segmen':d['SEGMEN'],'kode':d['SIMOBJ'],'panjang_m':d['PJGPTHN'],'mmaks':d['MCEPTHN'].replace(',','.'),'lokasi':d['LOKASI']},'geometry':{'type':'MultiLineString','coordinates':lines}})
json.dump({'type':'FeatureCollection','features':feats},open(f'{OUT}/patahan.json','w'),ensure_ascii=False,separators=(',',':'))
# peralatan
df=pd.read_excel('/mnt/user-data/uploads/da5ac986-Peralatan_Darlog.xlsx',header=None)
alat=[];kat=None
for _,row in df.iloc[3:].iterrows():
    if pd.isna(row[1]) and pd.notna(row[0]): kat=str(row[0]).strip(); continue
    if pd.isna(row[1]): continue
    jml=row[3]
    try: jml=int(jml)
    except: jml=None
    alat.append({'kategori':kat,'nama':str(row[1]).strip(),'merk':'' if pd.isna(row[2]) or str(row[2]).strip()=='-' else str(row[2]).strip(),'jumlah':jml,'satuan':'' if pd.isna(row[4]) else str(row[4]).strip(),'kondisi':'' if pd.isna(row[5]) else str(row[5]).strip()})
json.dump(alat,open(f'{OUT}/peralatan_bpbd.json','w'),ensure_ascii=False,indent=0)
print(len(posko),len(rp),len(feats),len(alat), feats[0]['geometry']['coordinates'][0][:2])
import collections; print(collections.Counter(a['kategori'] for a in alat))
print([a['nama'] for a in alat if a['kategori'] in ('Kendaraan Air','Medis','Mesin Alkon','Lain - Lain')])
