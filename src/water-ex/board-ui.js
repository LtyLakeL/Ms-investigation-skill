// Manual board controls. No connection to the game.
const countText=range=>range[0]===range[1]?String(range[0]):range.join('–');
function activeEntity(e){return shown.has(e.id)&&(e.kind!=='mine'||values.ground==='on')}
function refreshMines(){
 const options=phase.controls.find(c=>c.key==='mines').options;
 const list=phase.entities.filter(e=>e.kind==='mine');
 const enabled=values.ground==='on',count=enabled?list.filter(activeEntity).length:0;
 const strip=$('mine-keys');
 if(strip.dataset.phase!==phase.id){
  strip.dataset.phase=phase.id;
  strip.replaceChildren(...options.map(([id,label])=>{
   const b=button(label,()=>{
    const sel=$('setting-mines');sel.value=id;sel.dispatchEvent(new Event('change'));
   },false,'mine-key');
   b.dataset.value=id;b.setAttribute('aria-label',id==='unknown'?'起手持雷未知':'起手持雷 '+label+' 顆');return b;
  }));
 }
 for(const b of strip.children)b.setAttribute('aria-pressed',String(b.dataset.value===values.mines));
 $('ground-toggle').textContent=(phase.lateMines?'後續雷點':'場上雷點')+'　'+count+' / '+list.length;
 $('mine-points').replaceChildren(...list.map((e,i)=>{
  const b=button((i+1)+' '+e.name.split(' · ')[1],()=>{
    const box=$('live-list').querySelector('input[value="'+e.id+'"]');
    if(!enabled){
      for(const x of list){
       shown.delete(x.id);$('live-list').querySelector('input[value="'+x.id+'"]').checked=false
      }
      $('setting-ground').value=values.ground='on';
    }
    box.click()
  },activeEntity(e),'mine-point');
  b.setAttribute('aria-label',e.name);return b
 }));
 for(const e of list){
  const input=$('live-list').querySelector('input[value="'+e.id+'"]');
  input.closest('label').hidden=true;
 }
 $('mine-description').textContent=phase.lateMines?'後續雷點按影片估計，請選取還在場上的雷。':'深色代表在場，點一下可移除地雷。';
 $('mine-note').textContent=phase.mineNote;
}
function switchGround(all){
 const sel=$('setting-ground');sel.value=values.ground=all?'on':'off';
 for(const e of phase.entities.filter(e=>e.kind==='mine')){
   if(all)shown.add(e.id);else shown.delete(e.id);
   $('live-list').querySelector('input[value="'+e.id+'"]').checked=all
 }
 calculate()
}
function resourcePanel(r){
 const inv=r.inventory;
 const box=make('div',null,'resource-box');
 const target=phase.entities.find(e=>e.id===inv.target);
 const row=make('div',null,'reserve');
 const hits=r.layers[0].events.filter(e=>e.facts?.id);
 for(const [name,val] of [['起手',countText(inv.initial)],[(target?.name||'目標')+'前',inv.atTarget?countText(inv.atTarget):'調整'],['此段結束',countText(inv.remaining)]]){
  const cell=make('div');cell.append(make('small',name),make('strong',val));row.append(cell)
 }
 box.append(row);
 if(inv.marginal||inv.pickups||hits.length){
  const facts=[hits.length+' 次碰敵',inv.pickups+' 顆估計拾取'];
  if(inv.marginal)facts.push(inv.marginal+' 顆擦邊未確定');
  box.append(make('p',facts.join(' · '),'mine-info'))
 }
 const a=r.assessment;
 const detail=make('div',null,'tests');
 const goals=[['接觸',a.contact],['機制',a.mechanics],['傷害',a.damage],['擊殺',a.kill]];
 for(const [n,result] of goals){
  const valid=result===true;
  const label=result===null?'待證':valid?'符合':'不足';
  const t=make('span',n+' '+label,valid?'yes':result===false?'no':'pending');detail.append(t)
 }
 box.append(detail);
 return box;
}
$('mine-drawer').addEventListener('toggle',()=>draw());
$('ground-all').onclick=()=>switchGround(true);
$('ground-none').onclick=()=>switchGround(false);
