import json, math, pathlib, time, urllib.request, urllib.parse
ROOT=pathlib.Path('.drive-map-cache')
ROOT.mkdir(exist_ok=True)
OUT=pathlib.Path('web/drive-map-snapshots.generated.js')
CITIES=[('Paris',48.8566,2.3522),('İstanbul',41.0082,28.9784)]
ENDPOINTS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass.kumi.systems/api/interpreter']
def valid(d):
    els=d.get('elements',[])
    return not d.get('remark') and any(x.get('tags',{}).get('highway') and len(x.get('geometry',[]))>=2 for x in els) and any(x.get('tags',{}).get('building') and len(x.get('geometry',[]))>=3 for x in els)
def query(lat,lon,r):
    dy=r/111320; dx=dy/math.cos(math.radians(lat))
    b=','.join(f'{v:.6f}' for v in (lat-dy,lon-dx,lat+dy,lon+dx))
    return '[out:json][timeout:25];(way["highway"]('+b+');way["building"]('+b+');way["building:part"]('+b+');way["natural"~"water|wood|tree_row|coastline"]('+b+');way["landuse"~"forest|grass|recreation_ground|meadow"]('+b+');way["leisure"="park"]('+b+');way["waterway"]('+b+');way["railway"]('+b+');node["natural"="tree"]('+b+'););out geom;'
def load(name,lat,lon):
    p=ROOT/(f'{lat}-{lon}.json')
    if p.exists():
        try:
            data=json.loads(p.read_text())
            if valid(data['osm']): return data
        except Exception: pass
    for radius in (350,250):
        for url in ENDPOINTS:
            try:
                req=urllib.request.Request(url,data=urllib.parse.urlencode({'data':query(lat,lon,radius)}).encode(),headers={'User-Agent':'TorkDriveWorld/0.2 (https://github.com/hasan61665/Tork-World-Studio)','Accept':'application/json','Content-Type':'application/x-www-form-urlencoded'})
                with urllib.request.urlopen(req,timeout=35) as f: d=json.load(f)
                if not valid(d): raise ValueError('No usable real road/building data')
                data={'name':name,'lat':lat,'lon':lon,'radius':radius,'osm':d,'elevation':None,'source':'OpenStreetMap via Overpass'}
                dy=radius/111320;dx=dy/math.cos(math.radians(lat))
                la=[];lo=[]
                for z in range(9):
                    for x in range(9):
                        la.append(f'{lat+dy-z*dy/4:.6f}');lo.append(f'{lon-dx+x*dx/4:.6f}')
                try:
                    url2='https://api.open-meteo.com/v1/elevation?latitude='+','.join(la)+'&longitude='+','.join(lo)
                    with urllib.request.urlopen(url2,timeout=15) as f: h=json.load(f).get('elevation',[])
                    if len(h)==81 and all(isinstance(n,(int,float)) and math.isfinite(n) for n in h): data['elevation']=h
                except Exception as e: print('DEM optional:',e,flush=True)
                p.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')))
                print(name, 'real OSM elements:',len(d['elements']), 'radius:',radius,flush=True)
                return data
            except Exception as e:
                print(name,url,str(e),flush=True);time.sleep(2)
    return None
data=[]
for name,lat,lon in CITIES:
    d=load(name,lat,lon)
    if d: data.append(d)
OUT.write_text('export const snapshots='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
if not any(d['name']=='Paris' for d in data): raise SystemExit('Paris real map missing: refusing to publish an unverified offline fallback')
print('Validated real map snapshots:',len(data),flush=True)
