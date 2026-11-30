import re, os, urllib.request, concurrent.futures, sys
BASE="https://openbot.run"
OUT="/tmp/dots-mirror/assets"
os.makedirs(OUT, exist_ok=True)
seen=set(); queue=[]
def add(u):
    if u not in seen:
        seen.add(u); queue.append(u)
html=open("/tmp/dots-mirror/index.html").read()
for m in re.finditer(r'["\'(/=](/assets/[^"\'\)\s>]+)', html): add(m.group(1))
# also any absolute openbot.run/assets refs
for m in re.finditer(r'https://openbot\.run(/assets/[^"\'\)\s>]+)', html): add(m.group(1))
pat=re.compile(r'["\'`(=]\s*(?:https://openbot\.run)?(/assets/[^"\'`\)\s>]+\.(?:js|css|woff2?|png|svg|webp|avif|json|wasm))')
count=0
def fetch(path):
    fn=path.split("/")[-1]
    fp=os.path.join(OUT,fn)
    if os.path.exists(fp): return fp
    try:
        req=urllib.request.Request(BASE+path, headers={"User-Agent":"Mozilla/5.0"})
        data=urllib.request.urlopen(req,timeout=30).read()
        open(fp,"wb").write(data)
        return fp
    except Exception as e:
        print("FAIL",path,e,file=sys.stderr); return None
with concurrent.futures.ThreadPoolExecutor(12) as ex:
    while queue:
        batch=queue[:]; queue.clear()
        for fp in ex.map(fetch,batch):
            if not fp: continue
            count+=1
            if fp.endswith(".js") or fp.endswith(".css"):
                try: txt=open(fp,encoding="utf-8",errors="ignore").read()
                except: continue
                for m in pat.finditer(txt): add(m.group(1))
        print(f"downloaded={count} queued={len(queue)}",flush=True)
print("TOTAL",count)
