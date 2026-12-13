"""Bundle a trusted quest model with the offline-capable route UI. No publishing."""
import argparse, json, math, re, sys, zipfile
from pathlib import Path
from html import escape
from urllib.parse import urlsplit

def check(ok,msg):
    if not ok:
        raise ValueError(msg)

def number(a):
    return type(a) in (float,int) and math.isfinite(a)

def safe_url(value):
    """Syntax only. Review hosts and redirects independently before publishing."""
    if not isinstance(value, str) or not value.startswith("https://"):
        return False
    if any(c.isspace() or not c.isprintable() or c == "\\" for c in value):
        return False
    try:
        u = urlsplit(value)
        host = u.hostname or ""
        if not host or u.username is not None or u.password is not None:
            return False
        if u.netloc.lower() not in (host, host + ":443"):
            return False
    except ValueError:
        return False
    # Require a DNS name. Exclude literal IPs, shortened numerical hostnames,
    # local suffixes and escaped authorities parsed differently by browsers.
    labels = host.split(".")
    return (len(host) <= 253 and len(labels) >= 2
            and labels[-1] not in {"localhost", "local", "internal", "lan", "home"}
            and bool(re.fullmatch(r"[a-z]{2,63}|xn--[a-z0-9-]+", labels[-1]))
            and all(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", part)
                    for part in labels))


def text(value):
    return isinstance(value, str) and bool(value.strip())


def check_links(items):
    check(isinstance(items, list) and all(
        isinstance(row, dict) and text(row.get("label")) and safe_url(row.get("url"))
        for row in items
    ), "Expected labeled HTTPS references")


def local_input(folder, name):
    file = folder / name
    check(file.is_file() and not file.is_symlink() and file.resolve().parent == folder.resolve(),
          f"Expected a local regular {name}")
    return file.read_text(encoding='utf-8-sig')


def validate(data):
    check(text(data['title']) and isinstance(data['phases'], list) and data['phases'],
          "Missing title or phases")
    check_links(data.get('sources', []))
    ids=set()
    for p in data['phases']:
        key=p['id']
        check(re.fullmatch(r'[\w-]+',key) and key not in ids,'Invalid or duplicate phase ID')
        ids.add(key)
        check(all(text(p[k]) for k in ('group', 'label', 'objective')) and
              isinstance(p['steps'], list) and p['steps'] and all(map(text, p['steps'])),
              key+' missing phase information')
        check_links(p.get('links', []))
        check(safe_url(p['image']),key+' needs HTTPS board')
        w,h=p['width'],p['height']
        check(number(w) and number(h) and w>0 and h>0,key+' board size')
        left,top,right,bottom=p['bounds']
        check(all(map(number, p['bounds'])) and 0<=left<right<=w and 0<=top<bottom<=h,key+' bounds')
        x,y=p['start']
        check(number(x) and number(y) and left<=x<=right and top<=y<=bottom,key+' example start')
        names=set()
        for ob in p['entities']:
            check(text(ob['id']) and ob['id'] not in names and text(ob['name']) and
                  all(number(ob[k]) for k in ('x', 'y', 'r')) and ob['r']>0 and
                  0<=ob['x']<=w and 0<=ob['y']<=h,key+' bad object '+ob['id'])
            names.add(ob['id'])
        controls=set()
        for c in data.get('controls',[])+p.get('controls',[]):
            check(re.fullmatch(r'[a-z][a-z0-9-]*',c['key']) and c['key'] not in controls and c['label'] and c['options'],key+' invalid control')
            controls.add(c['key'])
            check(all(isinstance(o,list) and len(o)==2 and all(isinstance(i,str) for i in o) for o in c['options']),key+' invalid options')
    return data

def build(folder,target):
    # Inputs are data plus an independently reviewed local engine. Never derive
    # source or output paths from page text, captions or the quest title.
    check('..' not in target.parts and not target.is_symlink(),
          'Use a direct output path without parent traversal')
    data=validate(json.loads(local_input(folder, 'site.json')))
    engine=local_input(folder, 'engine.js')
    check('QuestModel' in engine and 'recommend' in engine and '</script' not in engine.lower(),'Missing or invalid engine')
    check(re.fullmatch('[a-z0-9-]+',target.name),'Use a lowercase ASCII output name with hyphens')
    template=Path(__file__).resolve().parents[1]/'assets'/'planner'
    read=lambda f:(template/f).read_text(encoding='utf8')
    inline=json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')).replace('<',r'\u003c')
    parts={'TITLE':escape(data['title']),'STYLE':read('style.css'),'DATA':inline,'ENGINE':engine,'APP':read('app.js')}
    html=re.sub(r'@@(\w+)@@',lambda m:parts[m[1]],read('index.html'))
    zfile=target.parent/(target.name+'.zip')
    check(not target.exists() and not zfile.exists() and not zfile.is_symlink(),'Choose a new output name to preserve previous releases')
    target.mkdir(parents=True)
    out=target/'index.html'
    out.write_bytes(html.encode('utf8'))
    with zipfile.ZipFile(zfile,'x',compression=zipfile.ZIP_DEFLATED) as z:
        z.write(out,'index.html')
    with zipfile.ZipFile(zfile) as z:
        check(z.namelist()==['index.html'] and z.read('index.html')==out.read_bytes(),'Archive verification failed')
    print(f"{len(data['phases'])} phases -> {out} + {zfile}")

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model',type=Path)
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    try:
        build(args.model,args.out)
    except (ValueError,TypeError,KeyError,AttributeError,OSError) as exc:
        sys.exit(f'Cannot build site: {exc}')
