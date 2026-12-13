"""Build the revised, manual single-file EX planner with the bundled research skill."""
from pathlib import Path
import sys,tempfile,subprocess,shutil
here=Path(__file__).resolve().parent
skill=here.parents[1]/'skills'/'monster-strike-quest-research'
dest=Path(sys.argv[1]).absolute()
logo="""<svg class="mark" viewBox="0 0 64 64" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="sea" x2=".85" y2="1"><stop stop-color="#24568f"/><stop offset="1" stop-color="#081e3d"/></linearGradient></defs>
 <rect x="1" y="1" width="62" height="62" rx="17" fill="url(#sea)"/>
 <circle cx="32" cy="32" r="20" stroke="#8fdaff" stroke-opacity=".36" stroke-dasharray="2 3" fill="none"/>
 <path d="M8 32h48M32 8v48" stroke="#a1dfff" stroke-opacity=".37"/><circle cx="32" cy="32" r="13" stroke="#40d6ff" stroke-width="1.3" fill="#254f7d"/>
 <path d="m15 49 10.8-21.7L49 15 37 38Z" fill="#61dbfd"/><path d="M49 15 32 32l5 6Z" fill="#fff"/>
 <circle cx="32" cy="32" r="4" fill="#123155" stroke="white" stroke-width="2"/>
 <path d="m15 12 1.4 4.6L21 18l-4.6 1.4L15 24l-1.4-4.6L9 18l4.6-1.4Z" fill="#ffdb7e"/>
</svg>"""
graphics="""
function mapFeatures(ctx,schematic){
 const es=entities().filter(activeEntity);
 for(const e of es){
   if(e.rect){
     const [a,b,c,d]=e.rect;
     ctx.fillStyle=e.kind==='box'?(e.color==='b'?'#397fff75':'#ffa16475'):'#8596b473';
     ctx.fillRect(a,b,c-a,d-b);ctx.strokeStyle='#ccefff';ctx.lineWidth=1.3;ctx.strokeRect(a,b,c-a,d-b);
   }else if(schematic){
     const color=({water:'#5be1ff',dark:'#cf96ff',dragon:'#9affc3',crystal:'#91fff7',sword:'#ffe475',swap:'#a2caec',heal:'#ff88bc',mine:'#adc5d9'})[e.kind]||'#f4cc81';
     ring(ctx,e.x,e.y,e.r,color,1.35,color+'18');
     if(e.weak)ring(ctx,e.weak[0],e.weak[1],12,'#ffdf6e',2);
   }
 }
 if(phase.mode==='charge'){
   const lines=phase.puw||['left','right','top','bottom'].filter(s=>s!==values.missing).map(s=>[s,0,s==='top'||s==='bottom'?360:phase.height]);
   for(const [side,a,b] of lines){ctx.lineWidth=5;ctx.strokeStyle='#ffbd4d';ctx.beginPath();
     if(side==='top'||side==='bottom'){const y=bounds[side==='top'?1:3];ctx.moveTo(a,y);ctx.lineTo(b,y)}
     else{const x=bounds[side==='left'?0:2];ctx.moveTo(x,a);ctx.lineTo(x,b)}ctx.stroke()}
 }
 if(schematic)for(const e of es){
   const x=Math.min(328,Math.max(32,e.x)), y=Math.min(phase.height-10,e.y+3);
   ctx.fillStyle='#061729c9';ctx.fillRect(x-29,y-10,58,14);ctx.fillStyle='#f4fdff';
   ctx.fillText(e.name+(e.count?' '+e.count:''),x,y,55)
 }
}
"""
def change(s,b,a):
 if s.count(b)!=1:raise ValueError(b)
 return s.replace(b,a)
with tempfile.TemporaryDirectory() as t:
 temp=Path(t)/'skill'
 shutil.copytree(skill,temp)
 files=temp/'assets'/'planner'
 index=files/'index.html'
 page=change(index.read_text('utf8'),'<div class="workspace-title">','<div class="workspace-title">'+logo)
 page=change(page,'點彈珠','點圖放珠')
 page=change(page,'<div class="board-footer">','''<section class="mine-strip" aria-label="地雷設定">
 <div class="mine-bar"><span>起手持雷</span><div id="mine-keys" role="group" aria-label="持雷顆數"></div></div>
 <details id="mine-drawer"><summary><span id="ground-toggle"></span><small>核對位置</small></summary>
 <p id="mine-description"></p><div id="mine-points"></div>
 <div class="all-none"><button type="button" id="ground-all">全選</button><button type="button" id="ground-none">全部清除</button></div>
 </details></section><div class="board-footer">''')
 page=change(page,'id="controls"></div>','id="controls"></div><p id="mine-note"></p>')
 block='<div id="route-choices" class="choices" aria-label="比較路線" role="group" hidden></div>'
 page=change(change(page,block,''),'<div class="route-filters">',block+'<div class="route-filters">')
 index.write_text('\n'.join(line.rstrip() for line in page.rstrip().splitlines())+'\n',encoding='utf8')
 css=files/'style.css'
 css.write_text(css.read_text('utf8')+'\n'+(here/'water.css').read_text('utf8'),encoding='utf8')
 js=files/'app.js'
 app=js.read_text('utf8')
 app=change(app,'function activate(id){',(here/'board-ui.js').read_text('utf8')+'\nfunction activate(id){')
 app=change(app,"const p=phase, prev=values;", "$('mine-drawer').open=false;const p=phase, prev=values;")
 app=change(app,'label.append(s);return label',"label.append(s);if(['mines','ground'].includes(c.key))label.hidden=true;return label")
 app=change(app,"index=0;focus=null;notice='';drawBase();","index=0;focus=null;notice='';refreshMines();drawBase();")
 app=change(app,"res.append(goal);","res.append(goal,resourcePanel(r));")
 app=change(app,"quick.append(make('div',r.ok?r.action:r.summary));", """quick.append(make('div',r.ok?r.action:r.summary));
  if(r.inventory.atTarget)quick.append(make('small','關鍵命中前 '+countText(r.inventory.atTarget)+' 雷 · 火力待證'));""")
 start=app.index('  for(const e of entities()',app.index('function drawBase'))
 end=app.index('function draw(){',start)
 app=app[:start]+'  mapFeatures(ctx,true);\n}\n'+graphics+app[end:]
 app=change(app,'  const r=routes[index];','  if($(\'geometry\').open)mapFeatures(ctx,false);\n  const r=routes[index];')
 app=change(app,"if($('geometry').open){ring", "if($('geometry').open&&!e.rect){ring")
 app=change(app,'entities().filter(e=>shown.has(e.id))','entities().filter(activeEntity)')
 app=change(app,'  const r=routes[index];','''  if($('mine-drawer').open)for(const e of phase.entities.filter(e=>e.kind==='mine')){
    ring(ctx,e.x,e.y,12,activeEntity(e)?'#63ffce':'#c6cace',2,'#0e263a');
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 14px monospace';ctx.fillText(String(1+Number(e.id.slice(1))),e.x,e.y)
  }
  const r=routes[index];''')
 app=change(app,'r.ok?r.action:r.summary','r.status===\'邊界敏感\'||r.status===\'水晶風險\'?r.summary:r.action')
 js.write_text(app,encoding='utf8')
 subprocess.run([sys.executable,'-B',str(temp/'scripts'/'build_site.py'),str(here),'--out',str(dest)],check=True)
