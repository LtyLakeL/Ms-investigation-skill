(()=>{
'use strict';
const $=id=>document.getElementById(id), data=JSON.parse($('quest-data').textContent);
const model=window.QuestModel, overlay=$('overlay'), image=$('reference');
const entities=()=>model.objects?model.objects(phase,values):phase.entities;
function make(tag,text,cls){const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el}
function button(title,fn,pressed,cls='button'){const el=make('button',title,cls);el.type='button';el.onclick=fn;el.setAttribute('aria-pressed',String(pressed));return el}
function links(id,items){$(id).replaceChildren(...items.map(({label,url})=>{
  const a=make('a',label+' ↗');if(/^https:\/\//.test(url)){a.href=url;a.target='_blank';a.rel='noopener noreferrer'}return a
}))}
function option(s,values,selected){s.replaceChildren(...values.map(([id,t])=>new Option(t,id)));if(values.some(([id])=>id===selected))s.value=selected}
const groups=[...new Set(data.phases.map(p=>p.group))];
const key=make('div',null,'route-key');$('route-choices').before(key);
const quick=make('div',null,'quick-hint');$('mode-hint').parentElement.after(quick);
const sector=a=>Math.round(((a%360)+360)%360/45)%8;
const dirs=['右','右上','上','左上','左','左下','下','右下'],arrow=a=>['→','↗','↑','↖','←','↙','↓','↘'][sector(a)];
let phase,ball,routes=[],index=0,layer=-1,bounds,focus,shown,values={},notice='';
$('title').textContent=data.title;$('subtitle').textContent=data.subtitle;
$('warning').textContent=data.warning;links('credit',data.sources||[]);
$('credit').append('Monster Strike © MIXI');
function activate(id){
  phase=data.phases.find(p=>p.id===id)||data.phases[0];
  const p=phase, prev=values; values={};ball=null;focus=null;layer=-1;bounds=p.bounds.slice();shown=new Set(p.entities.filter(e=>e.on!==false).map(e=>e.id));
  $('entry').value=$('sector').value='any';
  $('boards').replaceChildren(...groups.map((g,i)=>{
    const el=button(g,()=>activate(data.phases.find(a=>a.group===g).id),g===p.group,'board-tab');el.dataset.board=i+1;return el
  }));
  $('battle-label').textContent='BATTLE '+String(groups.indexOf(p.group)+1).padStart(2,'0');
  $('board-title').textContent=p.group;
  const list=data.phases.filter(a=>a.group===p.group);
  option($('phase'),list.map(a=>[a.id,a.label]),p.id); $('phase').disabled=list.length===1;
  $('objective').textContent=p.objective;$('phase-tip').textContent=p.tip||p.objective;
  $('steps').replaceChildren(...p.steps.map(s=>make('li',s)));
  links('references',p.links||[]);
  $('controls').replaceChildren(...[...(data.controls||[]),...(p.controls||[])].map(c=>{
    const label=make('label',c.label),s=make('select');s.id='setting-'+c.key;
    option(s,c.options,c.persist?prev[c.key]:undefined);values[c.key]=s.value;
    s.onchange=()=>{values[c.key]=s.value;calculate()};label.append(s);return label
  }));
  // Move the existing control so keyboard and touch input share a single value.
  const strip=$('shot-strip'),shot=$('controls').querySelector('#setting-shot');
  strip.replaceChildren($('shot-tip'));
  strip.hidden=!shot||typeof model.shotHint!=='function';
  if(!strip.hidden){
    shot.setAttribute('aria-describedby','shot-tip');
    strip.prepend(shot.parentElement);
  }
  $('live-list').replaceChildren(...p.entities.map(e=>{
    const l=make('label',null,'live-option'),i=make('input');i.type='checkbox';i.checked=shown.has(e.id);i.value=e.id;
    i.onchange=()=>{if(i.checked)shown.add(e.id);else shown.delete(e.id);drawBase();calculate()};
    l.append(i,e.name);return l
  }));
  $('presence').hidden=!p.entities.length;
  $('playfield').style.aspectRatio=p.width+'/'+p.height;
  $('image-message').hidden=false;$('image-message').textContent='載入盤面中';image.hidden=true;
  $('fallback').hidden=false;drawBase();
  image.onload=()=>{if(phase!==p)return;image.hidden=false;$('fallback').hidden=true;$('image-message').hidden=true};
  image.onerror=()=>{image.hidden=true;$('fallback').hidden=false;$('image-message').hidden=false;$('image-message').textContent='原圖無法載入，顯示估計位置圖';drawBase()};
  image.alt=p.group+' · '+p.label+' 攻略盤面';image.src=p.image;$('image-link').href=p.image;
  if(image.complete&&image.naturalWidth)image.onload();
  buildBounds();calculate();
}
function limits(b){const [l,t,r,d]=bounds;return {x:Math.max(l,Math.min(r,b.x)),y:Math.max(t,Math.min(d,b.y))}}
function buildBounds(){
  $('bounds-message').textContent='';
  $('bounds-fields').replaceChildren(...bounds.map((v,j)=>{
    const l=make('label',['左','上','右','下'][j]),i=make('input');i.type='number';i.min=0;i.max=j%2?phase.height:phase.width;i.value=v;
    i.onchange=()=>{
      const b=bounds.slice();b[j]=i.valueAsNumber;
      if(!Number.isFinite(b[j])||!i.checkValidity()||b[2]-b[0]<phase.width*.5||b[3]-b[1]<phase.height*.5){
        $('bounds-message').textContent='請檢查反彈線的位置，已保留原設定。';i.value=bounds[j];return
      }
      $('bounds-message').textContent='';bounds=b;if(ball)ball=limits(ball);calculate()
    };l.append(i);return l
  }))
}
function calculate(){
  if(!$('shot-strip').hidden)$('shot-tip').textContent=model.shotHint(phase,values,shown);
  index=0;focus=null;notice='';drawBase();
  const entry=$('entry').value,sec=$('sector').value;
  $('clear-filters').disabled=entry==='any'&&sec==='any';
  $('position-label').textContent=ball?'X '+Math.round(ball.x)+' · Y '+Math.round(ball.y):'尚未放置彈珠';
  $('mode-hint').textContent=ball?'再點一下可移動彈珠':'點一下彈珠現在的位置';
  if(ball){
    const answer=model.recommend(phase,{ball,bounds,entry,sector:sec,shown:[...shown],values:{...values}});
    routes=answer.routes;notice=answer.notice||''
  }else routes=[];
  const choices=$('route-choices');choices.hidden=!routes.length;
  choices.replaceChildren(...routes.map((r,i)=>{
    const btn=button('',()=>{index=i;present()},i===0,'choice');btn.dataset.kind=r.ok?'match':'partial';
    btn.append(make('span',arrow(r.angle),'vector'),make('strong',r.angle+'° '+r.title),make('small',r.detail));
    btn.setAttribute('aria-label','路線 '+(i+1)+' '+r.angle+'° '+r.title+' '+r.detail);
    return btn
  }));
  present()
}
function present(){
  const r=routes[index],res=$('result'),status=$('status');res.replaceChildren();key.replaceChildren();key.hidden=true;
  quick.hidden=!ball;quick.dataset.kind=r?.ok?'match':'partial';quick.replaceChildren();
  [...$('route-choices').children].forEach((e,i)=>e.setAttribute('aria-pressed',String(i===index)));
  if(!r){
    status.textContent=ball?'沒有合適路線':'等你點位置';status.dataset.kind=ball?'partial':'idle';
    if(ball)quick.textContent=notice||'目前沒有候選，請調整篩選或盤面。';
    res.append(make('p',ball?(notice||'目前篩選和盤面沒有可用候選。請核對在場物件或放寬篩選。'):phase.objective,'intro'));
    if(!ball)res.append(make('p','點擊盤面上的角色中心，或先按「試用起點」。','direction-line'));
    draw();return
  }
  if(layer>=r.layers.length)layer=-1;
  if(r.layers.length>1){
    key.hidden=false;
    ['全部提示',...r.layers.map(l=>l.name)].forEach((text,i)=>{
      const b=button(text,()=>{layer=i-1;present()},layer===i-1);
      if(i)b.style.borderBottom='3px solid '+r.layers[i-1].color;
      key.append(b)
    })
  }
  status.dataset.kind=r.ok?'match':'partial';status.textContent=r.status;
  quick.append(make('strong',arrow(r.angle)+' '+r.angle+'° · 朝'+dirs[sector(r.angle+180)]+'拉'),make('span',r.status));
  quick.append(make('div',r.ok?r.action:r.summary));
  const lead=make('div',null,'result-lead'),dial=make('div',null,'angle-dial'),ar=make('span','➜','angle-arrow');
  ar.style.transform='rotate('+(-r.angle)+'deg)';dial.append(ar);
  const txt=make('div');txt.append(make('div',r.angle+'°','angle'),make('div',dirs[sector(r.angle)]+'發射 · '+r.title,'angle-label'));
  lead.append(dial,txt);res.append(lead,make('p','手指朝'+dirs[sector(r.angle+180)]+'拉（'+Math.round((r.angle+180)%360*10)/10+'°），再放開。右方為 0°，上方為 90°。','direction-line'));
  res.append(make('p',r.action,'next-line'));
  const goal=make('p',r.summary,'finish-line');goal.dataset.kind=status.dataset.kind;res.append(goal);
  for(const [i,l] of r.layers.entries()){
    if(layer!==-1&&i!==layer)continue;
    const list=make('ol',null,'route-list');
    res.append(make('p',l.name+' · '+l.caption,'direction-line'));
    l.events.forEach((e,n)=>{const item=make('li');item.append(make('span',n+1,'event-id'),make('span',e.text));list.append(item)});
    res.append(list)
  }
  if(r.risk)res.append(make('p',r.risk,'risk-note'));
  res.append(make('p',phase.after,'fine-print'));draw()
}
function context(c){
  const ratio=Math.max(1,window.devicePixelRatio||1),w=phase.width,h=phase.height;
  c.width=Math.ceil((overlay.clientWidth||w)*ratio);c.height=Math.ceil((overlay.clientHeight||h)*ratio);
  const x=c.getContext('2d');x.setTransform(c.width/w,0,0,c.height/h,0,0);x.lineJoin=x.lineCap='round';
  return x
}
function ring(ctx,x,y,r,color,w,fill){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);if(fill){ctx.fillStyle=fill;ctx.fill()}
  ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke()
}
function drawBase(){
  if(!phase||$('fallback').hidden)return;
  const ctx=context($('fallback'));ctx.font='bold 11px sans-serif';ctx.textAlign='center';
  for(const e of entities().filter(e=>shown.has(e.id))){
    ring(ctx,e.x,e.y,e.r,'#d4ad70',1,'#ffffff13');ctx.fillStyle='#fff';
    ctx.fillText(e.name,Math.max(32,Math.min(phase.width-32,e.x)),Math.min(phase.height-5,e.y+4),68)
  }
}
function draw(){
  if(!phase)return;
  const ctx=context(overlay),[left,top,right,bottom]=bounds;
  const poly=(pts,col,w,dash=[])=>{
    if(!pts.length)return;ctx.beginPath();ctx.setLineDash(dash);ctx.strokeStyle=col;ctx.lineWidth=w;
    pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();ctx.setLineDash([])
  };
  ctx.setLineDash([3,5]);ctx.strokeStyle='#fff8dfc4';ctx.strokeRect(left,top,right-left,bottom-top);ctx.setLineDash([]);
  for(const e of entities().filter(e=>shown.has(e.id))){
    if($('geometry').open){ring(ctx,e.x,e.y,e.r,'#ffcb81',1,'#ffd47626');if(e.weak)ring(ctx,e.weak[0],e.weak[1],e.weak[2],'#fff377',1.4)}
    ring(ctx,e.x,e.y,2.4,'#182526',.8,'#ffcd72')
  }
  const r=routes[index];
  if(r){
    r.layers.forEach((l,i)=>{
      if(layer!==-1&&layer!==i)return;
      const dash=l.dashed?[6,5]:[];
      poly(l.points,'#112026b8',4.7,dash);poly(l.points,l.color,2.35,dash);
      let n=0;
      for(const e of l.events){
        n++;if(!e.point||(!e.key&&layer===-1&&l.dashed))continue;
        ring(ctx,e.point.x,e.point.y,6.7,l.color,1.25,'#1c2d34');ctx.fillStyle='white';ctx.textBaseline='middle';ctx.textAlign='center';
        ctx.font='bold 9px monospace';ctx.fillText(String(n),e.point.x,e.point.y)
      }
    });
    const a=-r.angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const pt=(u,v=0)=>({x:ball.x+u*c-v*s,y:ball.y+u*s+v*c});
    const source=[ball,pt(45),pt(36,5),pt(45),pt(36,-5)];poly(source,'#102121',5);poly(source,'#ffad46',3);
    poly([ball,pt(-30)],'#fffbe5',2,[3,4])
  }
  const b=focus||ball;
  if(b){const radius=phase.width*26/360;ring(ctx,b.x,b.y,radius,'#14202dce',4.4);ring(ctx,b.x,b.y,radius,'#52fff2',2.15,'#36f6de28');ring(ctx,b.x,b.y,2.85,'#102332',1.4,'#fffdb4')}
}
function place(b){ball=limits(b);calculate()}
overlay.onclick=e=>{const r=overlay.getBoundingClientRect();place({x:(e.clientX-r.left)*phase.width/r.width,y:(e.clientY-r.top)*phase.height/r.height})};
overlay.onkeydown=e=>{
  if(e.key==='Enter'){place(focus||ball||{x:phase.start[0],y:phase.start[1]});return}
  const v={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];if(!v)return;
  e.preventDefault();const b=focus||ball||{x:phase.start[0],y:phase.start[1]},step=e.shiftKey?5:1;
  focus=limits({x:b.x+step*v[0],y:b.y+step*v[1]});draw()
};
overlay.onblur=()=>{focus=null;draw()};
$('try-position').onclick=()=>place({x:phase.start[0],y:phase.start[1]});
$('phase').onchange=e=>activate(e.target.value);
$('opacity').oninput=()=>{overlay.style.opacity=Number($('opacity').value)/100;$('opacity-value').textContent=$('opacity').value+'%'};
$('opacity').oninput();$('geometry').ontoggle=draw;
$('reset-geometry').onclick=()=>{bounds=phase.bounds.slice();if(ball)ball=limits(ball);buildBounds();calculate()};
$('entry').onchange=$('sector').onchange=calculate;
$('clear-filters').onclick=()=>{$('entry').value=$('sector').value='any';calculate()};
new ResizeObserver(()=>{drawBase();draw()}).observe($('playfield'));
activate(data.phases[0].id)
})();
