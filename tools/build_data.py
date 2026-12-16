import pyarrow.parquet as pq, json, math, os, collections, re, shutil
OUT='/mnt/project-files/roamquest-app/data'
shutil.rmtree(OUT,ignore_errors=True); os.makedirs(OUT+'/t',exist_ok=True)
infra=pq.read_table('/tmp/ov/infra.parquet')
KEEP={'fee','charge','sanitary_dump_station','toilets','shower','power_supply','drinking_water','tents','caravans','motorhome','website','phone','dog','internet_access','opening_hours','backcountry','camp_site','capacity','capacity:caravans','maxstay','access','operator','description','water_point','bin','fireplace','check_date','survey:date','seasonal','name:en','wheelchair'}
recs=[]
for cls,name,x,y,x2,y2,src in zip(*[infra[c].to_pylist() for c in ['cls','name','x','y','x2','y2','src']]):
    d=dict(src or [])
    lon=(x+x2)/2; lat=(y+y2)/2
    t=None
    if cls=='camp_site' or d.get('tourism')=='camp_site': t='camp'
    elif d.get('tourism')=='caravan_site' or d.get('motorhome') in ('yes','designated') and cls in ('parking','parking_space','camp_site'): t='mh'
    elif d.get('amenity')=='sanitary_dump_station': t='dump'
    elif cls=='drinking_water': t='water'
    elif cls=='toilets': t='wc'
    elif cls=='viewpoint': t='view'
    elif cls=='charging_station': t='ev'
    if not t: continue
    if t=='wc' and d.get('access') in ('private','customers','no'): continue
    tags={k:v for k,v in d.items() if k in KEEP and v}
    recs.append([t,round(lon,5),round(lat,5),name or '',tags,'osm'])
places=pq.read_table('/tmp/ov/nordic.parquet')
PMAP={'campground':'camp','rv_park':'mh','gas_station':'fuel','laundromat':'laundry','sauna':'sauna','hot_springs':'sauna','rest_stop':'rest'}
camps=[(r[1],r[2]) for r in recs if r[0] in ('camp','mh')]
grid=collections.defaultdict(list)
for lo,la in camps: grid[(round(lo,2),round(la,2))].append((lo,la))
def near(lo,la,m=0.004):
    for dx in (-0.01,0,0.01):
        for dy in (-0.01,0,0.01):
            for a,b in grid.get((round(lo+dx,2),round(la+dy,2)),[]):
                if abs(a-lo)<m*2 and abs(b-la)<m: return True
    return False
nplace=collections.Counter()
for cat,name,x,y,conf,status,web in zip(*[places[c].to_pylist() for c in ['cat','name','x','y','conf','status','web']]):
    t=PMAP.get(cat)
    if not t: continue
    if status and status!='open': continue
    if conf is not None and conf<0.5: continue
    if t in('camp','mh') and near(x,y): continue
    tags={}
    if web: tags['website']=web[0]
    recs.append([t,round(x,5),round(y,5),name or '',tags,'ov']); nplace[t]+=1
# dump flags from camps
for r in recs:
    pass
extra=[]
for r in recs:
    if r[4].get('sanitary_dump_station') in ('yes','customers','public') and r[0] in ('camp','mh','wc','water'):
        extra.append(['dump',r[1],r[2],(r[3]+' dump station').strip() if r[3] else 'Dump station',{'at':r[3] or r[0], **({'fee':r[4]['fee']} if 'fee' in r[4] else {})},'osm'])
recs+=extra
print(collections.Counter(r[0] for r in recs), nplace)
tiles=collections.defaultdict(list)
for i,r in enumerate(recs):
    tiles[(math.floor(r[2]),math.floor(r[1]))].append(r)
idx={}
for (la,lo),rs in tiles.items():
    fn=f'{la}_{lo}.json'
    with open(f'{OUT}/t/{fn}','w') as f: json.dump(rs,f,ensure_ascii=False,separators=(',',':'))
    idx[f'{la}_{lo}']=collections.Counter(r[0] for r in rs)
# overview: sleep spots only lightweight for low zoom
ov=[[r[0],r[1],r[2]] for r in recs if r[0] in ('camp','mh')]
json.dump({'tiles':idx,'source':'Overture Maps 2026-11-18 (OpenStreetMap contributors, ODbL; Overture places CDLA-Permissive-2.0)','bbox':[4,54.5,32,71.5]},open(OUT+'/index.json','w'),separators=(',',':'))
json.dump(ov,open(OUT+'/sleep.json','w'),separators=(',',':'))
print(len(tiles),'tiles')
shutil.copy('/tmp/dl/package/countries-50m.json',OUT+'/countries.json')
