const V='expenses-v4';
const FILES=['./','index.html','app.js','manifest.json','icon.png','tesseract.min.js','worker.min.js','tesseract-core-simd-lstm.wasm.js','eng.traineddata.gz','pdf.min.mjs','pdf.worker.min.mjs','jspdf.umd.min.js'];
self.oninstall=e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('expenses-')&&n!==V).map(n=>caches.delete(n)))));
self.onfetch=e=>e.respondWith(caches.open(V).then(c=>c.match(e.request)).then(h=>h||fetch(e.request)));
