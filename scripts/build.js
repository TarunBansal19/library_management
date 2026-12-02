import {cp,mkdir} from 'node:fs/promises';
await mkdir('dist/assets',{recursive:true});
await cp('public','dist',{recursive:true});
await cp('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2','dist/assets/geist.woff2');
for(const [style,name] of [['normal','serif'],['italic','serif-italic']]) {
  await cp('node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-'+style+'.woff2','dist/assets/'+name+'.woff2');
}
const result=await Bun.build({entrypoints:['src/app.jsx'],outdir:'dist/assets',target:'browser',minify:true,define:{'process.env.NODE_ENV':'"production"'}});
if(!result.success){console.error(result.logs);process.exit(1);}
console.log('Built the Reading Room.');
