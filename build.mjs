import {build} from 'esbuild';
import {readFile, writeFile} from 'node:fs/promises';
const read=p=>readFile(p,'utf8');
const [out,html,css,license]=await Promise.all([
  build({entryPoints:['src/main.js'],bundle:true,write:false,format:'iife',target:'es2020',minify:true,
    loader:{'.mp3':'dataurl'},legalComments:'inline'}),
  read('src/view.html'),read('src/style.css'),read('node_modules/three/LICENSE')
]);
const data=html.replace('/*STYLE*/',()=>css).replace('/*GAME*/',()=>out.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
await writeFile('index.html',data+'\n<!-- Three.js\n'+license+'-->\n');
console.log('Offline index.html',Math.round(Buffer.byteLength(data)/1024),'KiB');
