export const STEP=1000;
export const MIN_KM=1.5,MAX_KM=30;
export function normalizeKm(v){let n=Number(v);if(!Number.isFinite(n))return MIN_KM;return Math.min(MAX_KM,Math.max(MIN_KM,Math.round(n*2)/2))}
export function tileAt(x,z){return [Math.round(x/STEP),Math.round(z/STEP)]}
export function tileOffset(ix,iz){return [ix*STEP,iz*STEP]}
export function withinWorld(x,z,r){return Math.abs(x)<=r-1&&Math.abs(z)<=r-1}
export function tileKey(ix,iz){return ix+':'+iz}
export function worldLabel(radius){let n=radius*2/1000;return n.toLocaleString('tr-TR')+' × '+n.toLocaleString('tr-TR')+' km'}
export function tileElevationOffset(root,area){const a=root.elevation?.[40],b=area.elevation?.[40];return Number.isFinite(a)&&Number.isFinite(b)?b-a:0}
