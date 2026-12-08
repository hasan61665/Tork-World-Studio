"""Fetch redistributable photographic texture assets at build time, never at game runtime."""
import base64, hashlib, io, json, pathlib, re, time, urllib.request, zipfile
from PIL import Image, ImageOps
ROOT=pathlib.Path("web")
CACHE=pathlib.Path(".photo-cache"); CACHE.mkdir(exist_ok=True)
out={}; credits=[]
def fetch(url):
    f=CACHE/hashlib.sha256(url.encode()).hexdigest()
    if f.exists(): return f.read_bytes()
    error=None
    for i in range(3):
        try:
            req=urllib.request.Request(url,headers={"User-Agent":"TorkWorldStudio/0.4 (https://github.com/hasan61665/Tork-World-Studio)"})
            with urllib.request.urlopen(req,timeout=120) as r: data=r.read(260*1024*1024+1)
            if not data or len(data)>260*1024*1024: raise ValueError("Unexpected size")
            f.write_bytes(data);return data
        except Exception as e:
            error=e;time.sleep(2*(i+1))
    raise RuntimeError("Asset fetch failed: "+url) from error
def add(key,data,source,normal=False):
    with Image.open(io.BytesIO(data)) as im:
        im=ImageOps.exif_transpose(im).convert("RGB")
        if min(im.size)<64: raise ValueError("Image too small: "+key)
        im=im.resize((1024,1024),Image.Resampling.LANCZOS)
        b=io.BytesIO();im.save(b,"JPEG",quality=90 if normal else 86,optimize=True)
    raw=b.getvalue();out[key]="data:image/jpeg;base64,"+base64.b64encode(raw).decode()
    credits.append({"key":key,"source":source,"license":"CC0","sha256":hashlib.sha256(raw).hexdigest()})
def poly(key,asset,normal=True):
    # Use the documented public download paths; the metadata API is not
    # required and can return errors/non-texture responses.
    for mapname,suffix in [("diff",""),("nor_gl","_normal")] if normal else [("diff","")]:
        error=None
        for ext in ("jpg","png"):
            url=f"https://dl.polyhaven.org/file/ph-assets/Textures/{ext}/1k/{asset}/{asset}_{mapname}_1k.{ext}"
            try:
                print("Downloading",key+suffix,url,flush=True)
                add(key+suffix,fetch(url),"https://polyhaven.com/a/"+asset,suffix!="")
                break
            except Exception as e:
                error=e
        else:
            if suffix:
                print("Optional normal map unavailable:",asset,error,flush=True)
            else:
                raise RuntimeError("Required photograph could not be downloaded: "+asset) from error
for k,a in [("asphalt","asphalt_02"),("walk","concrete_pavement"),("grass","leafy_grass"),("urban","dirty_concrete"),("roof","roof_tiles"),("roof2","grey_roof_tiles"),("roof3","dirty_concrete"),("brick","large_red_bricks")]:
    poly(k,a,normal=k not in ("roof2","roof3","brick"))
for k,a in [('sand','sand_01'),('rock','rock_ground'),('snow','snow_02'),('trunk','tree_bark_03')]:
    try:
        poly(k,a,normal=False)
    except Exception as e:
        print('Optional nature surface unavailable:',k,e,flush=True)
# Exterior wall scan, distinct from ground material. Real brick is the fallback.
try:
    poly("plaster","painted_plaster_wall",normal=False)
except Exception as e:
    print("Optional plaster scan unavailable; using real brick:",e,flush=True)
# Optional additional real facade materials; failure retains the existing wall photograph.
for k,a in [("concreteWall","concrete_wall_007"),("metalWall","corrugated_metal_02"),("stoneWall","stone_wall"),("woodWall","wood_planks")]:
    try:
        poly(k,a,normal=False)
    except Exception as e:
        print("Optional facade surface unavailable:",k,e,flush=True)
# Individual CC0 photographic openings; full building photographs are no longer stretched onto arbitrary walls.
def opening(key,name,source):
    for host in ["https://opengameart.org","https://lpc.opengameart.org"]:
        try:
            add(key,fetch(host+"/sites/default/files/"+name),source);return
        except Exception as e: print("Opening photo unavailable:",key,e,flush=True)
    # A real wall texture and a correctly sized neutral geometric opening remain.
    # Never pass a random facade crop off as a window.
    print("Optional opening texture missing:",key,flush=True)
opening("window","window1.png","https://opengameart.org/content/window-texture")
opening("door","door931-fixed.jpg","https://opengameart.org/content/3-burningwell-door-textures-high-resolution")
idx=0
ROOT.joinpath("photo-data.generated.js").write_text("export const photoData="+json.dumps(out,separators=(",",":"))+";\nexport const facadeCount="+str(idx)+";\n")
lic=pathlib.Path("app/src/main/assets/licenses");lic.mkdir(parents=True,exist_ok=True)
(lic/"photographic-textures.json").write_text(json.dumps(credits,indent=2))
print("Embedded",len(out),"photo-derived color/normal textures;",idx,"urban facades")
