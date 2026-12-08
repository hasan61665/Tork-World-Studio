// Decoded build-bundled photos. No network requests in the world renderer.
let images={},count=0;
export async function initPhotos(data,facades){const entries=Object.entries(data);const loaded=await Promise.all(entries.map(([key,url])=>new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve([key,im]);im.onerror=()=>reject(Error('Fotoğraf dokusu okunamadı: '+key));im.src=url})));images=Object.fromEntries(loaded);count=facades;if(!images.asphalt||!images.grass||!images.walk||!images.urban||!images.brick)throw Error('Fotoğraf paketi eksik.');}
export const photoImage=k=>images[k]||null;
export const numberOfFacades=()=>count||5;
