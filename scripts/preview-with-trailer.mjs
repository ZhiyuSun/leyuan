// Single-file, offline giveaway. Never feed this file to the Toy CLI.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const [html,video,poster]=await Promise.all([
  readFile('index.html','utf8'),
  readFile('leyuan-trailer/out/share-720p.mp4','base64'),
  readFile('dist/toy-assets/cover-16x9.jpg','base64')
]);
const css=`<style>
#watch{border:var(--edge-line);background:var(--glass);height:clamp(34px,5.5vmin,50px);padding:0 1em;border-radius:30px;gap:.55em;backdrop-filter:blur(12px);font-weight:650}
#watch svg{fill:var(--amber);stroke:none;width:.86em;height:1em}
#watch time{color:var(--amber);font-size:.85em;font-variant-numeric:tabular-nums;letter-spacing:.05em}
@media(hover:hover){#watch:hover{background:#132636;transform:translateY(-2px)}}
@media(max-height:540px) and (orientation:landscape){#watch{height:31px;bottom:6px}#watch time{display:none}}
@media(max-width:359px){#watch time{display:none}}
#panel.cinema{background:#101821;color:#fff;width:min(95vw,1240px,calc((100dvh - 85px) * 1.777));max-width:100%;max-height:98dvh;padding:0;border-radius:14px;overflow:hidden}
#panel.cinema::backdrop{background:#03080fdb}
#panel.cinema>:not(#reel),#panel:not(.cinema) #reel{display:none!important}
#reel video{display:block;width:100%;aspect-ratio:16/9;background:#01040b;object-fit:contain}
#reel .reelbar{display:flex;align-items:center;justify-content:space-between;padding:0 14px;min-height:52px;gap:8px;font-size:clamp(12px,1.6vmin,17px)}
#reel button{color:var(--amber);font-weight:bold;min-height:38px;gap:4px}
#reel p{margin:0;text-align:left;color:#dddfe4}
#reel a{color:var(--amber)}
@media(max-width:380px){#reel .reelbar{padding:0 9px}}
</style>`;
const watch=`<button type="button" id="watch" class="corner left" aria-haspopup="dialog"><svg viewBox="0 0 16 18"><path d="M2 1 15 9 2 17Z"/></svg>看宣传片<time>00:36</time></button>`;
const reel=`<section id="reel" hidden>
  <video controls playsinline preload="none" aria-label="胆小鬼乐园，36 秒实机宣传片" poster="data:image/jpeg;base64,`+poster+`"></video>
  <div class="reelbar"><p>含快速翻转和突然惊吓</p><a hidden download="胆小鬼乐园.mp4">保存影片</a>
  <button type="button" id="leaveFilm">返回乐园 <svg viewBox="0 0 24 24"><path d="m6 6 12 12m0-12L6 18"/></svg></button></div>
</section>`;
const adapter=`<script id="movie-bytes" type="application/octet-stream">`+video+`</script>
<script>
(()=>{
  const watch=document.querySelector('#watch'),panel=document.querySelector('#panel');
  const reel=document.querySelector('#reel'),player=reel.querySelector('video');
  const close=document.querySelector('#leaveFilm'),save=reel.querySelector('a');
  watch.addEventListener('keydown',e=>{if(e.key===' ')e.stopPropagation()});
  function reset(){
    if(!panel.classList.contains('cinema'))return;
    player.pause();reel.hidden=true;panel.classList.remove('cinema');
    if(!panel.open)watch.focus({preventScroll:true});
  }
  watch.onclick=()=>{
    if(panel.open)return;
    if(!player.src){
      const data=document.getElementById('movie-bytes');
      const encoded=atob(data.textContent),bytes=new Uint8Array(encoded.length);
      for(let i=0;i<bytes.length;i++)bytes[i]=encoded.charCodeAt(i);
      player.src=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
      data.remove();save.href=player.src;
    }
    panel.classList.add('cinema');reel.hidden=false;
    panel.showModal();close.focus({preventScroll:true});
    player.muted=document.querySelector('#sound').title==='开启声音';
    player.volume=.78;player.currentTime=0;
    player.play().catch(()=>{if(player.error)save.hidden=false});
  };
  player.addEventListener('error',()=>{save.hidden=false});
  close.onclick=()=>{panel.close();reset()};
  panel.addEventListener('close',()=>{if(!panel.open)reset()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)player.pause()});
})();
</script>`;
const original='<div class="corner left"><svg><use href="#phones"/></svg>建议佩戴耳机</div>';
for(const s of ['</head>',original,'</dialog>','</body>'])assert(html.includes(s),s);
const result=html.replace('</head>',()=>css+'</head>').replace(original,()=>watch)
  .replace('</dialog>',()=>reel+'</dialog>').replace('</body>',()=>adapter+'</body>');
await mkdir('dist',{recursive:true});
assert(!result.includes('toy-sdk.js')&&!result.includes('/toy/preview/'));
await writeFile('dist/胆小鬼乐园-试玩与宣传片.html',result);
console.log('Offline HTML with trailer:',Buffer.byteLength(result),'bytes');
