import C from 'clipper-lib';
// Integer millimetres prevent nearly coincident floating-point intersections.
const S=1000, F=C.PolyFillType.pftNonZero;
function paths(shape){if(!shape?.length)return [];const multi=typeof shape[0]?.[0]?.[0]==='number'?[shape]:shape;let out=[];for(const poly of multi)for(let i=0;i<poly.length;i++){let a=[];for(const q of poly[i]){if(!Number.isFinite(q[0])||!Number.isFinite(q[1]))continue;let p={X:Math.round(q[0]*S),Y:Math.round(q[1]*S)},last=a.at(-1);if(!last||last.X!==p.X||last.Y!==p.Y)a.push(p)}if(a.length>1&&a[0].X===a.at(-1).X&&a[0].Y===a.at(-1).Y)a.pop();if(a.length<3||Math.abs(C.Clipper.Area(a))<1)continue;if(C.Clipper.Orientation(a)!==(i===0))a.reverse();out.push(a)}return out}
function run(type,a,b=[]){if(!a.length)return [];const c=new C.Clipper();c.StrictlySimple=true;c.PreserveCollinear=false;const ok=c.AddPaths(a,C.PolyType.ptSubject,true);if(!ok)return [];if(b.length)c.AddPaths(b,C.PolyType.ptClip,true);const tree=new C.PolyTree();if(!c.Execute(type,tree,F,F))throw Error('Yol poligonu hesaplanamadı.');const out=[];const ring=n=>{let q=n.Contour().map(p=>[p.X/S,p.Y/S]);return [...q,q[0]]};function visit(n){for(const p of n.Childs()){if(!p.IsHole()){out.push([ring(p),...p.Childs().filter(h=>h.IsHole()).map(ring)])}visit(p)}}visit(tree);return out}
export const union=(...shapes)=>run(C.ClipType.ctUnion,shapes.flatMap(paths));
export const difference=(a,b)=>run(C.ClipType.ctDifference,paths(a),paths(b));
export const intersection=(a,b)=>{let q=paths(b);return q.length?run(C.ClipType.ctIntersection,paths(a),q):[]};
