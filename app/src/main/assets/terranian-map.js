(() => {
 if(window.__torkMapAdapter) return;
 const original = window.fetch.bind(window);
 const hosts = ['overpass-api.de','overpass.kumi.systems','overpass.private.coffee'];
 window.fetch = function(input, init) {
  let url;
  try { url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href); }
  catch (_) { return original(input, init); }
  const index = hosts.indexOf(url.hostname);
  if(index < 0 || url.protocol !== 'https:' || url.pathname !== '/api/interpreter' || String(init?.method).toUpperCase() !== 'POST' || typeof init?.body !== 'string') return original(input, init);
  const query = new URLSearchParams(init.body).get('data') || '';
  // Extract only the repeated numeric tile bounds; native side rebuilds a fixed read-only query.
  const number = '([-+]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][-+]?\\d+)?)';
  const match = query.match(new RegExp('\\(\\s*'+[number,number,number,number].join('\\s*,\\s*')+'\\s*\\)'));
  if(!match || !query.includes('[out:json]')) return original(input, init);
  const bbox = match.slice(1).map(Number);
  if(!bbox.every(Number.isFinite) || bbox[2]<=bbox[0] || bbox[3]<=bbox[1] || bbox[2]-bbox[0]>.012 || bbox[3]-bbox[1]>.012) return original(input, init);
  const params = new URLSearchParams({mirror:String(index),bbox:bbox.join(',')});
  // The upstream client's signal is a fixed 20-second deadline. Native socket deadlines
  // and this independent deadline allow slower servers without parallel mirror requests.
  const ctrl = new AbortController();
  const timeout = setTimeout(()=>ctrl.abort(), 55000);
  return original('/terranian/__tork_map?'+params,{signal:ctrl.signal,cache:'no-store',credentials:'omit'}).finally(()=>clearTimeout(timeout));
 };
 window.__torkMapAdapter = true;
})();