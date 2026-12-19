import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';

const toy=process.argv.includes('--toy');
const read=p=>readFile(p,'utf8');
const [out,html,css,license,toyCss]=await Promise.all([
  build({entryPoints:['src/main.js'],bundle:true,write:false,format:'iife',target:'es2020',minify:true,
    define:{__BILI_TOY__:String(toy)},
    loader:{'.mp3':'dataurl'},legalComments:'inline'}),
  read('src/view.html'),read('src/style.css'),read('node_modules/three/LICENSE'),
  toy?read('src/toy.css'):''
]);
const sdk='<script async id="toy-sdk" src="//s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>';
const slot='<script>/*GAME*/</script>';
if(!html.includes('/*STYLE*/')||!html.includes(slot)||!html.includes('</head>')){
  throw Error('Missing HTML build marker');
}
const game=out.outputFiles[0].text;
const template=html.replace('/*STYLE*/',()=>toy?css+'\n'+toyCss:css);
if(toy){
  // Toy CLI limits the uncompressed HTML entry to 1 MB. Keep the bundled
  // models and sound in a sibling script, resolved under the Toy's path.
  const page=template.replace('</head>',sdk+'\n</head>').replace(slot,'<script src="./game.js"></script>');
  const bundle=game+'\n/*! Three.js\n'+license+'*/\n';
  await mkdir('dist/toy',{recursive:true});
  await Promise.all([
    writeFile('dist/toy/index.html',page),writeFile('dist/toy/game.js',bundle),
    copyFile('src/sounds/toy-compat.mp3','dist/toy/toy-compat.mp3')
  ]);
  console.log('Toy index.html',Buffer.byteLength(page),'bytes, game.js',Buffer.byteLength(bundle),'bytes');
  execFileSync('python3',['scripts/pack-toy.py','dist/toy','dist/leyuan-toy-v1.0.zip'],{stdio:'inherit'});
}else{
  const data=template.replace('/*GAME*/',()=>game.replace(/<\/script/gi,'<\\/script'));
  if(/toy-sdk\.js|getContainerState|setContainerMode|getQrCode/.test(data)){
    throw Error('Unexpected Toy SDK in offline bundle');
  }
  await writeFile('index.html',data+'\n<!-- Three.js\n'+license+'-->\n');
  console.log('Offline index.html',Math.round(Buffer.byteLength(data)/1024),'KiB');
}
