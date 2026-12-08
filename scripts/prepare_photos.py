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
# Full facade textures, CC0 urban pack by Scouser. Download the archive once,
# keep only actual facade image files; do not include doors, shutters or construction views.
urls=["https://opengameart.org/sites/default/files/buildings-apartments-shopfronts-shutters.zip","https://lpc.opengameart.org/sites/default/files/buildings-apartments-shopfronts-shutters.zip"]
archive=None
for url in urls:
    try: archive=zipfile.ZipFile(io.BytesIO(fetch(url)));break
    except Exception as e: print("Archive endpoint unavailable:",e)
if archive is None: raise RuntimeError("Could not obtain urban texture pack")
names=[n for n in archive.namelist() if re.search(r"\.(png|jpe?g)$",n,re.I) and re.search(r"(building|apartment|house|facade)",pathlib.PurePosixPath(n).name,re.I) and not re.search(r"(construction|normal|rough|bump|height|specular|roof|shutter|door|window|preview|thumb)",pathlib.PurePosixPath(n).name,re.I)]
names=sorted(names,key=lambda n:(not bool(re.search(r"(house|apartment|residential|flat)",n,re.I)),n.lower()))
used=set();idx=0
for n in names:
    if idx>=30:break
    if pathlib.PurePosixPath(n).name.lower() in used:continue
    try:
        add("wall"+str(idx),archive.read(n),"https://opengameart.org/content/free-urban-textures-buildings-apartments-shop-fronts#"+n)
        idx+=1;used.add(pathlib.PurePosixPath(n).name.lower())
    except Exception as e: print("Skipping invalid facade",n,e)
if idx<5:raise RuntimeError("Not enough usable facade photographs/textures")
# A separately documented actual window photograph.
for url in ["https://opengameart.org/sites/default/files/window1.png","https://lpc.opengameart.org/sites/default/files/window1.png"]:
    try:
        add("window",fetch(url),"https://opengameart.org/content/window-texture");break
    except Exception as e: print("Window endpoint unavailable:",e)
else:
    # Actual photo-derived facade remains available; use it for the window
    # plane rather than failing the entire build on an optional image.
    print("Standalone window photograph unavailable; using a crop of facade",flush=True)
    raw=base64.b64decode(out["wall0"].split(",",1)[1])
    with Image.open(io.BytesIO(raw)) as im:
        w,h=im.size;b=io.BytesIO();im.crop((w//3,h//3,w*2//3,h*2//3)).save(b,"PNG")
    add("window",b.getvalue(),next(c["source"] for c in credits if c["key"]=="wall0"))
ROOT.joinpath("photo-data.generated.js").write_text("export const photoData="+json.dumps(out,separators=(",",":"))+";\nexport const facadeCount="+str(idx)+";\n")
lic=pathlib.Path("app/src/main/assets/licenses");lic.mkdir(parents=True,exist_ok=True)
(lic/"photographic-textures.json").write_text(json.dumps(credits,indent=2))
print("Embedded",len(out),"photo-derived color/normal textures;",idx,"urban facades")
