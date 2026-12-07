/* ITBS GPS Stamp
 * 1. Take or upload a photo.
 * 2. Fill in the banner details (pick a saved location, set date and time).
 * 3. The app draws the banner on the photo (portrait or landscape) and you save it.
 *
 * Everything stays on the phone for now (no server yet):
 *   - saved locations       -> localStorage
 *   - recent stamped photos -> IndexedDB
 */
{
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');
  const store = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} },
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  // ---------- state ----------
  let photo = null;            // the loaded <img> of the chosen photo
  let punch = 'IN';            // only used in the file name: "11-10-26 IN"
  let result = null;           // { blob, name } of the latest preview
  let locations = store.get('itbs.locations', []);

  // ---------- read the form ----------
  function readForm() {
    const [y, mo, d] = ($('inDate').value || '').split('-').map(Number);
    const [h, mi] = ($('inTime').value || '').split(':').map(Number);
    const when = new Date(y, (mo || 1) - 1, d || 1, h || 0, mi || 0);
    return {
      when, valid: !!(y && mo && d && $('inTime').value),
      place: $('inPlace').value.trim(),
      address: $('inAddr').value.trim(),
      lat: $('inLat').value.trim(),
      lon: $('inLon').value.trim(),
    };
  }
  // "11-10-26 IN" — matches the HR folder naming
  const fileBase = (d) => `${d.getMonth() + 1}-${d.getDate()}-${String(d.getFullYear()).slice(2)} ${punch}`;

  // ---------- the banner ----------
  const FONT = 'Nunito, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  function fitFont(c, text, weight, size, minSize, maxW) {
    let sz = size;
    c.font = `${weight} ${sz}px ${FONT}`;
    while (c.measureText(text).width > maxW && sz > minSize) { sz -= 0.5; c.font = `${weight} ${sz}px ${FONT}`; }
    if (c.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length && c.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  function rr(c, x, y, w, h, r) { // rounded rect; r can be [tl, tr, br, bl]
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
  }
  function drawPhFlag(c, x, y, w, h) {
    c.save();
    rr(c, x, y, w, h, h * 0.12); c.clip();
    c.fillStyle = '#0038a8'; c.fillRect(x, y, w, h / 2);
    c.fillStyle = '#ce1126'; c.fillRect(x, y + h / 2, w, h / 2);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + h * 0.866, y + h / 2); c.lineTo(x, y + h); c.fill();
    c.fillStyle = '#fcd116'; c.beginPath(); c.arc(x + h * 0.3, y + h / 2, h * 0.11, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  async function renderStamp(img, f) {
    try { await document.fonts.load(`600 40px Nunito`); } catch {}
    const MAX = 2400; // keeps memory safe on iPhones
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
    const cv = $('work'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    c.drawImage(img, 0, 0, W, H);

    // Sizes are taken from the sample stamps (measured on a 941px-wide photo)
    const s = Math.min(W, H) / 941;
    const panelW = W > H ? Math.min(W - 30 * s, 830 * s) : W - 30 * s; // landscape: centred box; portrait: full width
    const panelH = 200 * s;
    const px = (W - panelW) / 2, py = H - 15 * s - panelH;
    const bg = 'rgba(48,48,48,0.62)';

    // main panel
    c.fillStyle = bg; rr(c, px, py, panelW, panelH, 10 * s); c.fill();
    c.textBaseline = 'middle';

    // time + yellow divider + date / weekday
    const d = f.when;
    let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12;
    const time = `${pad(h)}:${pad(d.getMinutes())} ${ap}`;
    c.fillStyle = '#fff';
    c.font = `500 ${49 * s}px ${FONT}`;
    c.fillText(time, px + 10 * s, py + 50 * s);
    const divX = px + 10 * s + c.measureText(time).width + 46 * s;
    c.fillStyle = '#f4c20d'; c.fillRect(divX, py + 14 * s, 3 * s, 76 * s);
    c.fillStyle = '#fff'; c.font = `500 ${31 * s}px ${FONT}`;
    c.fillText(`${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`, divX + 14 * s, py + 32 * s);
    c.fillText(DAYS[d.getDay()], divX + 14 * s, py + 74 * s);

    // city line (+ flag), address, lat/long
    const left = px + 20 * s, maxW = panelW - 36 * s;
    const isPH = /philippines/i.test(f.place);
    const fw = 36 * s, fh = 24 * s;
    const place = fitFont(c, f.place, 500, 30 * s, 20 * s, maxW - (isPH ? fw + 12 * s : 0));
    c.fillText(place, left, py + 121 * s);
    if (isPH) drawPhFlag(c, left + c.measureText(place).width + 12 * s, py + 121 * s - fh / 2, fw, fh);
    c.fillText(fitFont(c, f.address, 500, 17.5 * s, 11 * s, maxW), left, py + 155 * s);
    if (f.lat || f.lon) { c.font = `500 ${17.5 * s}px ${FONT}`; c.fillText(`Lat ${f.lat}, Long ${f.lon}`, left, py + 180 * s); }

    return new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
  }

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not read that photo'));
      img.src = url;
    });
  }

  // ---------- live preview ----------
  let timer = null, previewUrl = null;
  function schedulePreview() { clearTimeout(timer); timer = setTimeout(updatePreview, 250); }
  async function updatePreview() {
    if (!photo) return;
    const f = readForm();
    $('previewCard').hidden = false;
    if (!f.valid) { $('fileName').textContent = 'Set a date and time'; return; }
    const blob = await renderStamp(photo, f);
    result = { blob, name: fileBase(f.when) };
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(blob);
    $('previewImg').src = previewUrl;
    $('fileName').textContent = result.name + '.jpg';
  }
  ['inDate', 'inTime', 'inPlace', 'inAddr', 'inLat', 'inLon'].forEach((id) => $(id).addEventListener('input', schedulePreview));

  async function onPhoto(e) {
    const file = e.target.files && e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      photo = await loadImage(file);
      const orient = photo.naturalWidth >= photo.naturalHeight ? 'landscape' : 'portrait';
      $('photoInfo').textContent = `${file.name || 'Photo'} · ${photo.naturalWidth}×${photo.naturalHeight} · ${orient}`;
      await updatePreview();
      $('previewCard').scrollIntoView({ behavior: 'smooth' });
    } catch (err) { $('photoInfo').textContent = err.message; }
  }
  $('fileCamera').onchange = onPhoto; $('fileLibrary').onchange = onPhoto;

  // ---------- IN / OUT (file name only) ----------
  function setPunch(p) { punch = p; $('tabIn').classList.toggle('on', p === 'IN'); $('tabOut').classList.toggle('on', p === 'OUT'); schedulePreview(); }
  $('tabIn').onclick = () => setPunch('IN'); $('tabOut').onclick = () => setPunch('OUT');
  setPunch(new Date().getHours() < 12 ? 'IN' : 'OUT');

  // default date/time = now
  { const d = new Date(); $('inDate').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; $('inTime').value = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

  // ---------- save / share ----------
  async function shareFile(blob, name) {
    const file = new File([blob], name + '.jpg', { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.append(a); a.click(); a.remove();
  }
  $('btnSave').onclick = async () => {
    if (!result) return;
    shareFile(result.blob, result.name);
    try { await addRecent(result); renderRecent(); } catch {}
  };

  // ---------- recent photos (IndexedDB) ----------
  const dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open('itbs-stamp', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
  async function tx(rw, fn) {
    const db = await dbp;
    return new Promise((resolve, reject) => {
      const t = db.transaction('photos', rw); const r = fn(t.objectStore('photos'));
      t.oncomplete = () => resolve(r && r.result); t.onerror = () => reject(t.error);
    });
  }
  const allRecent = async () => ((await tx('readonly', (st) => st.getAll())) || []).sort((a, b) => b.createdAt - a.createdAt);
  async function addRecent(r) {
    const cv = $('work'); const tc = document.createElement('canvas'); const tk = 240 / Math.max(cv.width, cv.height);
    tc.width = cv.width * tk; tc.height = cv.height * tk; tc.getContext('2d').drawImage(cv, 0, 0, tc.width, tc.height);
    await tx('readwrite', (st) => st.put({ id: uid(), createdAt: Date.now(), name: r.name, blob: r.blob, thumb: tc.toDataURL('image/jpeg', 0.7) }));
    const list = await allRecent(); // keep the newest 40
    for (const old of list.slice(40)) await tx('readwrite', (st) => st.delete(old.id));
  }
  let viewing = null;
  async function renderRecent() {
    const list = await allRecent().catch(() => []);
    $('logCount').textContent = list.length ? `${list.length} on this phone` : '';
    const box = $('history'); box.innerHTML = list.length ? '' : '<p class="muted small">Photos you save will show here.</p>';
    for (const p of list) {
      const b = document.createElement('button'); b.type = 'button';
      const im = document.createElement('img'); im.src = p.thumb; im.alt = p.name;
      const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = p.name;
      b.append(im, tag);
      b.onclick = () => { viewing = p; $('viewImg').src = URL.createObjectURL(p.blob); $('viewMeta').textContent = p.name + '.jpg'; $('dlgView').showModal(); };
      box.append(b);
    }
  }
  $('btnViewShare').onclick = () => viewing && shareFile(viewing.blob, viewing.name);
  $('btnViewDelete').onclick = async () => {
    if (!viewing || !confirm(`Delete ${viewing.name}?`)) return;
    await tx('readwrite', (st) => st.delete(viewing.id)); $('dlgView').close(); renderRecent();
  };

  // ---------- GPS + address lookup (OpenStreetMap, free) ----------
  async function reverseGeocode(lat, lon) {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=${lat}&lon=${lon}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error('lookup ' + res.status);
    const a = (await res.json()).address || {};
    const city = a.city || a.town || a.municipality || a.village || a.county || '';
    const region = a.state || a.region || '';
    return {
      place: [city, region, a.country].filter(Boolean).join(','),                     // "Quezon City,Metro Manila,Philippines"
      address: [a.road, a.quarter || a.suburb || a.neighbourhood, city,
        [region, a.postcode].filter(Boolean).join(' '), a.country].filter(Boolean).join(', '), // "Harvard Street, E. Rodriguez, Quezon City, Metro Manila 1102, Philippines"
    };
  }
  $('btnGps').onclick = () => {
    const msg = (t) => { $('gpsMsg').textContent = t; };
    if (!navigator.geolocation) return msg('This browser has no GPS access.');
    msg('Getting your location…');
    navigator.geolocation.getCurrentPosition(async (p) => {
      $('inLat').value = p.coords.latitude.toFixed(6); $('inLon').value = p.coords.longitude.toFixed(6);
      $('selLocation').value = '';
      try { const r = await reverseGeocode(p.coords.latitude, p.coords.longitude); $('inPlace').value = r.place; $('inAddr').value = r.address; msg(`Filled from GPS (±${Math.round(p.coords.accuracy)} m). Edit anything you need.`); }
      catch { msg('Got coordinates, but the address lookup failed. Type the address.'); }
      schedulePreview();
    }, (err) => msg(err.code === 1 ? 'Location is blocked. Allow it in Settings › Privacy › Location Services › Safari.' : 'Could not get a GPS signal.'),
    { enableHighAccuracy: true, timeout: 20000 });
  };

  // ---------- place search with suggestions (Photon, built on OpenStreetMap, free) ----------
  // Suggests real places as you type. Results are nudged toward where you are
  // (or Metro Manila if GPS isn't allowed).
  let searchTimer = null, searchCtl = null, suggestions = [], active = -1;
  let bias = { lat: 14.5995, lon: 120.9842 };
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => { bias = { lat: p.coords.latitude, lon: p.coords.longitude }; }, () => {}, { maximumAge: 600000, timeout: 15000 });

  function photonToFields(pr, lat, lon) {
    const city = pr.city || pr.town || pr.village || pr.county || '';
    const region = pr.state || '';
    const street = [pr.housenumber, pr.street].filter(Boolean).join(' ');
    const name = pr.name && pr.name !== street && pr.name !== city ? pr.name : '';
    const parts = [name, street, pr.locality || pr.district, city, [region, pr.postcode].filter(Boolean).join(' '), pr.country];
    return {
      title: name || street || city || pr.country || 'Place',
      place: [city, region, pr.country].filter(Boolean).join(','),
      address: parts.filter((x, i) => x && parts.indexOf(x) === i).join(', '),
      lat: lat.toFixed(6), lon: lon.toFixed(6),
    };
  }
  function showSuggestions(items, note) {
    const ul = $('searchList'); ul.innerHTML = ''; active = -1;
    items.forEach((it, i) => {
      const li = document.createElement('li'); li.setAttribute('role', 'option'); li.id = 'sg' + i;
      const b = document.createElement('b'); b.textContent = it.title;
      const sp = document.createElement('span'); sp.textContent = it.address;
      li.append(b, sp);
      li.addEventListener('mousedown', (e) => { e.preventDefault(); pickSuggestion(i); });
      ul.append(li);
    });
    if (note) { const li = document.createElement('li'); li.className = 'note'; li.textContent = note; ul.append(li); }
    ul.hidden = !items.length && !note;
  }
  function pickSuggestion(i) {
    const it = suggestions[i]; if (!it) return;
    $('inPlace').value = it.place; $('inAddr').value = it.address; $('inLat').value = it.lat; $('inLon').value = it.lon;
    $('inSearch').value = it.title; $('selLocation').value = ''; $('searchList').hidden = true;
    $('gpsMsg').textContent = 'Filled from search. Edit anything you need, or save it as a location in ⚙︎ Settings.';
    schedulePreview();
  }
  async function runSearch(q) {
    if (searchCtl) searchCtl.abort();
    searchCtl = new AbortController();
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en&lat=${bias.lat}&lon=${bias.lon}`;
    try {
      const res = await fetch(url, { signal: searchCtl.signal });
      const j = await res.json();
      suggestions = (j.features || []).map((f) => photonToFields(f.properties || {}, f.geometry.coordinates[1], f.geometry.coordinates[0]));
      showSuggestions(suggestions, suggestions.length ? '' : 'No places found. Try adding the city.');
    } catch (e) { if (e.name !== 'AbortError') showSuggestions([], 'Search unavailable (offline?)'); }
  }
  $('inSearch').addEventListener('input', () => {
    const q = $('inSearch').value.trim(); clearTimeout(searchTimer);
    if (q.length < 3) { showSuggestions([]); return; }
    searchTimer = setTimeout(() => runSearch(q), 350);
  });
  $('inSearch').addEventListener('keydown', (e) => {
    const n = suggestions.length; if ($('searchList').hidden || !n) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      [...$('searchList').children].forEach((li, i) => li.setAttribute('aria-selected', i === active));
      $('inSearch').setAttribute('aria-activedescendant', 'sg' + active);
    } else if (e.key === 'Enter') { e.preventDefault(); pickSuggestion(active < 0 ? 0 : active); }
    else if (e.key === 'Escape') $('searchList').hidden = true;
  });
  $('inSearch').addEventListener('blur', () => setTimeout(() => { $('searchList').hidden = true; }, 150));

  // ---------- saved locations ----------
  function saveLocations() { store.set('itbs.locations', locations); renderLocations(); }
  function renderLocations() {
    const sel = $('selLocation'); const keep = sel.value || store.get('itbs.lastLoc', '');
    sel.innerHTML = '';
    sel.add(new Option(locations.length ? '— Choose a location —' : 'No saved locations yet (add in ⚙︎ Settings)', ''));
    for (const l of locations) sel.add(new Option(l.name, l.id));
    if (locations.some((l) => l.id === keep)) sel.value = keep;
    const list = $('locList'); list.innerHTML = locations.length ? '' : '<p class="muted small">None yet.</p>';
    locations.forEach((l, i) => {
      const row = document.createElement('div'); row.className = 'loc';
      const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = l.name;
      const sp = document.createElement('span'); sp.className = 'muted small'; sp.textContent = l.address;
      d.append(b, sp);
      const del = document.createElement('button'); del.type = 'button'; del.textContent = 'Remove';
      del.onclick = () => { if (confirm(`Remove "${l.name}"?`)) { locations.splice(i, 1); saveLocations(); } };
      row.append(d, del); list.append(row);
    });
  }
  function applyLocation(id) {
    const l = locations.find((x) => x.id === id); if (!l) return;
    $('inPlace').value = l.place; $('inAddr').value = l.address; $('inLat').value = l.lat; $('inLon').value = l.lon;
    store.set('itbs.lastLoc', id); schedulePreview();
  }
  $('selLocation').onchange = () => applyLocation($('selLocation').value);

  const locMsg = (t) => { $('locMsg').textContent = t; };
  $('btnLocSave').onclick = () => {
    const f = readForm(); const name = $('locName').value.trim();
    if (!name) return locMsg('Give it a name for the dropdown.');
    if (!f.place || !f.address) return locMsg('Fill in the city line and address on the main screen first.');
    locations.push({ id: uid(), name, place: f.place, address: f.address, lat: f.lat, lon: f.lon });
    $('locName').value = ''; saveLocations();
    $('selLocation').value = locations[locations.length - 1].id; store.set('itbs.lastLoc', $('selLocation').value);
    locMsg(`Saved "${name}".`);
  };
  // Share the list with staff until there's a server: copy here, paste on their phone.
  $('btnExportLocs').onclick = async () => {
    const text = JSON.stringify(locations);
    try { await navigator.clipboard.writeText(text); locMsg(`Copied ${locations.length} locations. Send the text to staff; they tap “Paste locations”.`); }
    catch { prompt('Copy this text:', text); }
  };
  $('btnImportLocs').onclick = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch { text = prompt('Paste the locations text here:') || ''; }
    try {
      const arr = JSON.parse(text);
      const ok = arr.filter((l) => l && l.name && l.place && l.address);
      if (!ok.length) throw 0;
      let added = 0;
      for (const l of ok) if (!locations.some((x) => x.name === l.name)) { locations.push({ name: l.name, place: l.place, address: l.address, lat: String(l.lat ?? ''), lon: String(l.lon ?? ''), id: uid() }); added++; }
      saveLocations(); locMsg(`Added ${added} new locations.`);
    } catch { locMsg('That text is not a locations list.'); }
  };
  $('btnSettings').onclick = () => $('dlgSettings').showModal();

  // ---------- start ----------
  renderLocations();
  if ($('selLocation').value) applyLocation($('selLocation').value);
  renderRecent();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
