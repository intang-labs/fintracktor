/* A backup of the trip that carries its documents too: booking PDFs and
   photos are read out of IndexedDB and written into the JSON as base64, so
   one file moves everything to another phone. Trips and Bookings both use
   it, and either restores what the other saved. */
'use strict';

window.TripBackup = (() => {
  const HOLDERS = ['legs', 'stays', 'travellers', 'activities'];
  const fileRefs = doc => HOLDERS.flatMap(k => (doc[k] || []).flatMap(r => r.files || []));

  const toData = blob => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob);
  });
  const fromData = async url => (await fetch(url)).blob();

  // → { text, count, missing }
  async function pack(store, doc) {
    const files = {}; let missing = 0;
    for (const f of fileRefs(doc)) {
      const blob = await store.getFile(f.id).catch(() => null);
      if (blob) files[f.id] = { name: f.name, type: f.type || blob.type, data: await toData(blob) };
      else missing++;
    }
    const text = JSON.stringify({ app: 'trips', v: 2, exportedAt: new Date().toISOString(), doc, files });
    return { text, count: Object.keys(files).length, missing };
  }

  // → { doc, count }. Throws if the file is not a trip backup.
  async function unpack(store, text) {
    const j = JSON.parse(text);
    const doc = j.doc || j;
    if (!doc || !doc.trip || !Array.isArray(doc.days)) throw new Error('shape');
    let count = 0;
    for (const [id, f] of Object.entries(j.files || {})) {
      if (!f || typeof f.data !== 'string' || !f.data.startsWith('data:')) continue;
      await store.putFile(id, await fromData(f.data)); count++;
    }
    return { doc, count };
  }

  // Deletes the stored documents the old doc had and the new one does not, so
  // a restore or a reset does not leave unreachable files taking up space.
  async function prune(store, before, after) {
    const keep = new Set(fileRefs(after || {}).map(f => f.id));
    for (const f of fileRefs(before || {})) if (!keep.has(f.id)) await store.deleteFile(f.id);
  }

  return { pack, unpack, prune, fileRefs };
})();
