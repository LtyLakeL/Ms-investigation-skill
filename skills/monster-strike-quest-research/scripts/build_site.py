"""Bundle a trusted quest model with the offline-capable route UI. No publishing."""
import argparse, json, math, re, sys, zipfile
from pathlib import Path
from html import escape
from urllib.parse import urlparse

def check(ok,msg):
    if not ok:
        raise ValueError(msg)

def number(a):
    return type(a) in (float,int) and math.isfinite(a)

def safe_url(value):
    u=urlparse(value)
    return u.scheme=='https' and u.hostname and not u.username and not u.password

def validate(data):
    check(data['title'].strip() and data['phases'],"Missing title or phases")
    check(all(safe_url(r['url']) for r in data.get('sources',[])),"Use public HTTPS references")
    ids=set()
    for p in data['phases']:
        key=p['id']
        check(re.fullmatch(r'[\w-]+',key) and key not in ids,'Invalid or duplicate phase ID')
        ids.add(key)
        check(p['group'] and p['label'] and p['objective'] and p['steps'],key+' missing phase information')
        check(safe_url(p['image']),key+' needs HTTPS board')
        w,h=p['width'],p['height']
        check(number(w) and number(h) and w>0 and h>0,key+' board size')
        left,top,right,bottom=p['bounds']
        check(0<=left<right<=w and 0<=top<bottom<=h,key+' bounds')
        x,y=p['start']
        check(left<=x<=right and top<=y<=bottom,key+' example start')
        names=set()
        for ob in p['entities']:
            check(ob['id'] not in names and ob['name'] and number(ob['r']) and ob['r']>0 and
                  0<=ob['x']<=w and 0<=ob['y']<=h,key+' bad object '+ob['id'])
            names.add(ob['id'])
        controls=set()
        for c in data.get('controls',[])+p.get('controls',[]):
            check(re.fullmatch(r'[a-z][a-z0-9-]*',c['key']) and c['key'] not in controls and c['label'] and c['options'],key+' invalid control')
            controls.add(c['key'])
            check(all(isinstance(o,list) and len(o)==2 and all(isinstance(i,str) for i in o) for o in c['options']),key+' invalid options')
    return data

def build(folder,target):
    data=validate(json.loads((folder/'site.json').read_text(encoding='utf-8-sig')))
    engine=(folder/'engine.js').read_text(encoding='utf-8-sig')
    check('QuestModel' in engine and 'recommend' in engine and '</script' not in engine.lower(),'Missing or invalid engine')
    check(re.fullmatch('[a-z0-9-]+',target.name),'Use a lowercase ASCII output name with hyphens')
    template=Path(__file__).resolve().parents[1]/'assets'/'planner'
    read=lambda f:(template/f).read_text(encoding='utf8')
    inline=json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':')).replace('<',r'\u003c')
    parts={'TITLE':escape(data['title']),'STYLE':read('style.css'),'DATA':inline,'ENGINE':engine,'APP':read('app.js')}
    html=re.sub(r'@@(\w+)@@',lambda m:parts[m[1]],read('index.html'))
    zfile=target.parent/(target.name+'.zip')
    check(not target.exists() and not zfile.exists(),'Choose a new output name to preserve previous releases')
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
