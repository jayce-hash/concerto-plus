// Concerto+ Clean Fix build
const COHERE_MODEL = "command";
const COHERE_T = 0.6;
const GOOGLE_MAPS_API_KEY = "AlzaSyAEl3Mjr2zQPJySBCD0JJZEVS5xcJPB-2w";
const TICKETMASTER_KEY = "oMkciJfNTvAuK1N4O1XXe49pdPEeJQuh";

// Screens & elements
const screens = {
  welcome: document.getElementById('screen-welcome'),
  form: document.getElementById('screen-form'),
  loading: document.getElementById('screen-loading'),
  results: document.getElementById('screen-results'),
};
const startBtn = document.getElementById('btn-start');
const prevBtn = document.getElementById('btn-prev');
const nextBtn = document.getElementById('btn-next');
const stepWrapper = document.getElementById('step-wrapper');
const progressBar = document.getElementById('progress-bar');
const loadingLine = document.getElementById('loading-line');
const resultsContext = document.getElementById('results-context');
const itineraryEl = document.getElementById('itinerary');
const editBtn = document.getElementById('btn-edit');
const newBtn = document.getElementById('btn-new');
const refineBtn = document.getElementById('btn-refine');
const drawer = document.getElementById('refine-drawer');
const drawerClose = document.getElementById('drawer-close');
const applyRefineBtn = document.getElementById('btn-apply-refine');
const shareBtn = document.getElementById('btn-share');
const pdfBtn = document.getElementById('btn-pdf');

const inputRefine = {
  budget: document.getElementById('refine-budget'),
  food: document.getElementById('refine-food'),
  drink: document.getElementById('refine-drink'),
  distance: document.getElementById('refine-distance'),
  crowd: document.getElementById('refine-crowd'),
};

// Steps
const steps = [
  { key:'show', title:'Which show are you attending?', help:'We’ll tailor recommendations to the artist’s crowd and vibe.',
    fields:[
      {type:'text', name:'artist', label:'Artist / Band', required:true, placeholder:'e.g., Taylor Swift'},
      {type:'text', name:'date', label:'Show Date', required:true, placeholder:'MM-DD-YYYY'},
      {type:'text', name:'venue', label:'Venue', required:true, placeholder:'e.g., SoFi Stadium'},
      {type:'text', name:'city', label:'City, State', required:true, placeholder:'e.g., Inglewood, CA'},
    ]},
  { key:'timing', title:'When are you arriving?', help:'We’ll plan pre-show and post-show accordingly.',
    fields:[
      {type:'radio', name:'arrival', label:'Arrival Window', options:['Early (2+ hrs before)','Normal (60–120 mins)','Tight (under 60 mins)'], required:true},
      {type:'radio', name:'postshow', label:'After the show, do you want…', options:['Head home','Quick bite/drink','Make a night of it'], required:true},
    ]},
  { key:'dining', title:'Dining & Drink Preferences', help:'We’ll pick spots that match your taste and budget.',
    fields:[
      {type:'text', name:'food', label:'Cuisine vibes', placeholder:'e.g., tacos, sushi, pizza, vegan'},
      {type:'radio', name:'budget', label:'Budget', options:['$', '$$', '$$$'], required:true},
      {type:'radio', name:'drink', label:'Drink Preferences', options:['Cocktails','Wine','Beer','Mocktails','No preference'], required:true},
      {type:'text', name:'diet', label:'Dietary Needs', placeholder:'e.g., gluten-free, halal, nut-free'},
    ]},
  { key:'transport', title:'Transportation', help:'We’ll optimize travel and pick-up/drop-off around the venue.',
    fields:[
      {type:'radio', name:'transport', label:'How are you getting there?', options:['Rideshare','Drive & park','Public transit','Walk'], required:true},
      {type:'text', name:'notes', label:'Anything else we should know?', placeholder:'e.g., celebrating a birthday, prefer quiet spots'},
    ]},
];

let answers = {}; let current = 0;
let venueCoords = null;

// Helpers
function showScreen(name){ Object.values(screens).forEach(s=>s.classList.remove('active')); screens[name].classList.add('active'); }
function escapeHtml(s){ return (s||'').replace(/[&<>\"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#039;' }[c])); }
function normalizeDateMMDDYYYY(s){
  if (!s) return '';
  const t = s.replace(/\//g,'-').trim();
  const m = t.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (!m) return s;
  const mm = String(m[1]).padStart(2,'0');
  const dd = String(m[2]).padStart(2,'0');
  const yyyy = m[3];
  return `${yyyy}-${mm}-${dd}`;
}
function computeContext(a){ return `${a.artist||'Your Show'} · ${a.venue||''} · ${a.city||''} (${a.date||''})`.replace(/\s·\s\(\)/,'').trim(); }
function cycleLoadingLines(){
  const lines=['Finding top picks near your venue…','Checking rideshare and parking options…','Picking a perfect pre-show spot…','Scanning post-show late-night options…','Applying your cuisine and budget…'];
  let i=0; loadingLine.textContent = lines[0];
  const iv = setInterval(()=>{ i=(i+1)%lines.length; if(!screens.loading.classList.contains('active')){ clearInterval(iv); return; } loadingLine.textContent = lines[i]; }, 1200);
}
function cardNode(c){
  const el=document.createElement('article'); el.className='card card-itin';
  const imgStyle = c.image ? `style="background-image:url('${c.image}')" `: '';
  const distance = (c.distance_mi!=null) ? `<span> • ${Number(c.distance_mi).toFixed(1)} mi</span>` : '';
  const times = (c.drive_time_min||c.walk_time_min) ? `<span> • ${c.drive_time_min? c.drive_time_min+' min drive' : ''}${c.drive_time_min&&c.walk_time_min?' / ':''}${c.walk_time_min? c.walk_time_min+' min walk' : ''}</span>` : '';
  el.innerHTML=`
    <div class="img" ${imgStyle}></div>
    <header><h3>${c.title||''}</h3></header>
    <div class="meta">${(c.meta||'')}${distance}${times}</div>
    <div class="body">${Array.isArray(c.items)? '<ul>'+c.items.map(i=>`<li>${typeof i==='string'? i : [i.name,i.address].filter(Boolean).join(' — ')}${(i.notes||i.tip)? ' <span class="muted">(' + [i.notes,i.tip].filter(Boolean).join(' · ') + ')</span>' : ''}</li>`).join('')+'</ul>' : (c.body||'')}</div>
    <div class="actions">
      ${c.map? `<a class="btn btn-ghost" href="${c.map}" target="_blank" rel="noopener">Maps</a>`:''}
      ${c.link? `<a class="btn btn-ghost" href="${c.link}" target="_blank" rel="noopener">Website</a>`:''}
    </div>`;
  return el;
}

// Steps rendering
function renderField(f){
  const val = answers[f.name] ?? '';
  if (f.type==='text'){
    return `<div><label>${f.label}${f.required?' *':''}</label><input type="text" name="${f.name}" placeholder="${f.placeholder||''}" ${f.required?'required':''} value="${escapeHtml(val)}"/></div>`;
  }
  if (f.type==='radio'){
    const opts = f.options.map(opt=>{
      const active = val===opt ? 'active':'';
      return `<span class="pill ${active}" data-name="${f.name}" data-value="${escapeHtml(opt)}">${opt}</span>`;
    }).join('');
    return `<div><label>${f.label}${f.required?' *':''}</label><div class="radio-group" data-name="${f.name}">${opts}</div></div>`;
  }
  return '';
}
function restoreValue(f){
  if (f.type==='text'){ const el = stepWrapper.querySelector(`input[name="${f.name}"]`); if(el && answers[f.name]) el.value = answers[f.name]; }
  else if (f.type==='radio'){ const pills = stepWrapper.querySelectorAll(`.radio-group[data-name="${f.name}"] .pill`); pills.forEach(p=>p.classList.toggle('active', p.dataset.value===answers[f.name])); }
}
function renderStep(){
  const step = steps[current];
  stepWrapper.innerHTML = `
    <h3 class="step-title">${step.title}</h3>
    ${step.key==='show' ? '<div class="muted" style="margin:6px 0 8px;">Prefer to pick from live listings? <button id="btn-browse" class="btn btn-ghost">Browse concerts</button></div>' : ''}
    <div class="form-grid ${step.fields.length>2 ? 'two':''}">
      ${step.fields.map(renderField).join('')}
    </div>`;
  step.fields.forEach(f=>restoreValue(f));
  progressBar.style.width = `${((current+1)/steps.length)*100}%`;
  prevBtn.disabled = current===0;
  nextBtn.textContent = current===steps.length-1 ? 'Generate My Itinerary' : 'Next';

  // Attach browse concerts open
  const browse = document.getElementById('btn-browse');
  if (browse){ browse.addEventListener('click', ()=> document.getElementById('concerts-modal').classList.remove('hidden')); }
}

// Inputs behavior
stepWrapper.addEventListener('click', (e)=>{
  const pill = e.target.closest('.pill'); if(!pill) return;
  const name = pill.dataset.name;
  stepWrapper.querySelectorAll(`.radio-group[data-name="${name}"] .pill`).forEach(p=>p.classList.remove('active'));
  pill.classList.add('active');
});

// Navigation
startBtn.addEventListener('click', ()=>{ showScreen('form'); renderStep(); });
prevBtn.addEventListener('click', ()=>{ if(current>0){ current--; renderStep(); } });
nextBtn.addEventListener('click', async ()=>{
  if (!collectStep()){ nextBtn.blur(); return; }
  if (current < steps.length-1){ current++; renderStep(); return; }
  await generateItinerary(answers);
});
editBtn?.addEventListener('click', ()=>{ showScreen('form'); renderStep(); });
newBtn?.addEventListener('click', ()=>{ answers={}; current=0; showScreen('welcome'); });
refineBtn?.addEventListener('click', ()=> drawer.classList.add('open'));
drawerClose?.addEventListener('click', ()=> drawer.classList.remove('open'));
applyRefineBtn?.addEventListener('click', async ()=>{
  if (inputRefine.budget.value) answers.budget = inputRefine.budget.value;
  if (inputRefine.food.value) answers.food = inputRefine.food.value;
  if (inputRefine.drink.value) answers.drink = inputRefine.drink.value;
  answers.crowd = !!inputRefine.crowd.checked;
  answers.distanceLimit = parseFloat(inputRefine.distance.value || "999");
  await generateItinerary(answers);
});
shareBtn?.addEventListener('click', ()=>{
  const q = btoa(encodeURIComponent(JSON.stringify(answers)));
  const url = `${location.origin}${location.pathname}?a=${q}`;
  if (navigator.share){ navigator.share({ title:'Concerto+ — Your Night Out', url }).catch(()=>copy(url)); }
  else { copy(url); alert('Share link copied to clipboard!'); }
});
pdfBtn?.addEventListener('click', ()=> window.print());

function collectStep(){
  const step = steps[current]; let valid = true;
  step.fields.forEach(f=>{
    if (f.type==='text'){ const el = stepWrapper.querySelector(`input[name="${f.name}"]`); answers[f.name] = el.value.trim(); if(f.required && !answers[f.name]) valid=false; }
    else if (f.type==='radio'){ const active = stepWrapper.querySelector(`.radio-group[data-name="${f.name}"] .pill.active`); answers[f.name] = active ? active.dataset.value : ''; if(f.required && !answers[f.name]) valid=false; }
  });
  return valid;
}

// Concerts modal logic
const modal = document.getElementById('concerts-modal');
const modalClose = document.getElementById('concerts-close');
const modalSearch = document.getElementById('concerts-search');
const modalCity = document.getElementById('concerts-city');
const modalDate = document.getElementById('concerts-date');
const modalResults = document.getElementById('concerts-results');
modalClose?.addEventListener('click', ()=> modal.classList.add('hidden'));
modal?.addEventListener('click', (e)=>{ if (e.target === modal) modal.classList.add('hidden'); });
modalSearch?.addEventListener('click', ticketmasterSearch);

async function ticketmasterSearch(){
  const city = (modalCity?.value||'').trim();
  const dateStr = (modalDate?.value||'').trim();
  const iso = normalizeDateMMDDYYYY(dateStr);
  const startDateTime = iso ? `${iso}T00:00:00Z` : '';
  const endDateTime   = iso ? `${iso}T23:59:59Z` : '';
  if (!TICKETMASTER_KEY){
    modalResults.innerHTML = '<div class="muted">Add your Ticketmaster API key to enable live listings.</div>'; return;
  }
  const params = new URLSearchParams();
  params.set('apikey', TICKETMASTER_KEY);
  params.set('classificationName', 'Music');
  if (city) params.set('city', city);
  if (startDateTime) params.set('startDateTime', startDateTime);
  if (endDateTime) params.set('endDateTime', endDateTime);
  params.set('size', '20');
  const url = `https://app.ticketmaster.com/discovery/v2/events.json?${params.toString()}`;
  modalResults.innerHTML = '<div class="muted">Searching…</div>';
  try{
    const r = await fetch(url); const j = await r.json();
    const evs = j?._embedded?.events || [];
    if (!evs.length){ modalResults.innerHTML = '<div class="muted">No concerts found for that date/city.</div>'; return; }
    modalResults.innerHTML = evs.map(ev=>{
      const name = ev.name || 'Concert';
      const venue = ev._embedded?.venues?.[0]?.name || '';
      const loc = [ev._embedded?.venues?.[0]?.city?.name, ev._embedded?.venues?.[0]?.state?.stateCode].filter(Boolean).join(', ');
      const dateIso = ev.dates?.start?.localDate || '';
      const mmddyyyy = dateIso ? `${dateIso.slice(5,7)}-${dateIso.slice(8,10)}-${dateIso.slice(0,4)}` : '';
      return `<div class="list-item">
        <div><div>${name}</div><div class="meta">${venue}${loc? ' • '+loc : ''}${mmddyyyy? ' • '+mmddyyyy : ''}</div></div>
        <button class="btn btn-primary btn-pick" data-artist="${name.replace(/"/g,'&quot;')}" data-venue="${venue.replace(/"/g,'&quot;')}" data-city="${loc.replace(/"/g,'&quot;')}" data-date="${mmddyyyy}">Use</button>
      </div>`;
    }).join('');
    modalResults.querySelectorAll('.btn-pick').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        answers.artist = btn.dataset.artist || '';
        answers.venue = btn.dataset.venue || '';
        answers.city = btn.dataset.city || '';
        answers.date = btn.dataset.date || '';
        renderStep(); modal.classList.add('hidden');
      });
    });
  }catch{ modalResults.innerHTML = '<div class="muted">Could not load concerts. Try again.</div>'; }
}

// AI
async function generateItinerary(a){
  showScreen('loading'); cycleLoadingLines();
  let payload = null;
  try{
    const res = await fetch("/.netlify/functions/itinerary", {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ model: COHERE_MODEL, temperature: COHERE_T, prompt: buildPrompt(a) })
    });
    const data = await res.json();
    const text = data.text || (Array.isArray(data.generations) ? data.generations[0]?.text : '') || '';
    const plan = safeExtractJson(text) || null;
    if (!plan) throw new Error('Bad JSON');
    const enriched = await enrichPlanWithPlaces(plan, a);
    payload = { context: computeContext(a), plan: enriched };
  }catch(e){
    console.error(e); payload = { context:'Sample layout', plan: sampleFallbackPlan(a) };
  }finally{
    if (!payload) payload = { context:'Sample layout', plan: sampleFallbackPlan(a) };
    renderResults(payload); showScreen('results');
  }
}

function buildPrompt(a){
  return `You are Concerto+, an expert concierge that plans premium concert itineraries.
Return a STRICT JSON object with keys exactly: show, preshow, dining, postshow, transport, tips.
Each key should be an object with:
- title (short)
- meta (short context line)
- items: an array of 3-6 recommendation objects. Each item must be an OBJECT with fields:
  - name (string)
  - address (short)
  - notes (optional)
  - tip (optional)
  - link (optional)
  - maps_query (optional)
- image (optional URL)
- link (optional URL for the card main CTA)
- map (optional Google Maps link)

User inputs:
Artist: ${a.artist||''}
Date: ${normalizeDateMMDDYYYY(a.date)||''}
Venue: ${a.venue||''}
City: ${a.city||''}
Arrival: ${a.arrival||''}
Postshow: ${a.postshow||''}
Cuisine: ${a.food||''}
Budget: ${a.budget||''}
Drinks: ${a.drink||''}
Diet: ${a.diet||''}
Transport: ${a.transport||''}
Notes: ${a.notes||''}
Crowd-avoidance: ${a.crowd ? 'yes' : 'no'}
Distance limit (mi): ${a.distanceLimit||'any'}

Constraints:
- Prefer options within 15 minutes of the venue and within distance limit.
- Consider budget and drink prefs.
- If arrival is "Tight", prefer quick-service options.
- If postshow is "Head home", keep late-night short and safe.
- Provide at least one insider tip in "tips".
- JSON only.`;
}

// JSON parsing
function safeExtractJson(text){
  if (!text) return null;
  let t = text.replace(/```(json)?/g,'').replace(/[\\u201C\\u201D]/g,'\"').replace(/[\\u2018\\u2019]/g,"'").trim();
  const start = t.indexOf('{'); const end = t.lastIndexOf('}');
  if (start !== -1 && end !== -1 && end > start){ try { return JSON.parse(t.slice(start, end+1)); } catch {} }
  const m = t.match(/\\{[\\s\\S]*\\}/); if (m){ try { return JSON.parse(m[0]); } catch {} }
  try {
    const cleaned = t.replace(/^[^\\{]*\\{/, '{').replace(/\\}[^\\}]*$/, '}').replace(/,\\s*\\}/g, '}').replace(/,\\s*\\]/g, ']');
    return JSON.parse(cleaned);
  } catch { return null; }
}

// Places + distance/time
async function enrichPlanWithPlaces(plan, a){
  if (!GOOGLE_MAPS_API_KEY) return plan;
  try { venueCoords = await geocode(`${a.venue}, ${a.city}`); } catch { venueCoords = null; }
  const keys = ['preshow','dining','postshow'];
  for (const k of keys){
    if (!plan[k]) continue;
    const items = Array.isArray(plan[k].items) ? plan[k].items : [];
    const out = [];
    for (const it of items){
      const norm = typeof it==='object' ? it : { name: String(it||'').trim(), address:'' };
      if (!norm.name){ out.push(it); continue; }
      const place = await findPlace(norm, a.city);
      if (place){
        const dest = place.geometry?.location || null;
        const dmi = (venueCoords && dest) ? distanceMiles(venueCoords, dest) : null;
        const photoUrl = place.photos?.[0] ? placesPhoto(place.photos[0].photo_reference, 800) : null;
        const enriched = { ...norm,
          name: place.name || norm.name,
          address: place.formatted_address || norm.address || '',
          link: norm.link || place.website || '',
          map: `https://www.google.com/maps/place/?q=place_id:${place.place_id}`,
          distance_mi: dmi || undefined,
          image: photoUrl || plan[k].image || null,
          lat: dest?.lat ?? null, lng: dest?.lng ?? null
        };
        out.push(enriched);
        if (!plan[k].image && photoUrl) plan[k].image = photoUrl;
      } else out.push(norm);
      await sleep(120);
    }
    plan[k].items = await addTravelTimesFromVenue(out);
  }
  return plan;
}
async function geocode(query){
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${GOOGLE_MAPS_API_KEY}`;
  const r = await fetch(url); const j = await r.json();
  if (j.status!=='OK' || !j.results?.length) throw new Error('geocode fail');
  return j.results[0].geometry.location;
}
async function findPlace(item, city){
  const q = item.maps_query || `${item.name} ${city||''}`;
  const url = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(q)}&key=${GOOGLE_MAPS_API_KEY}`;
  const r = await fetch(url); const j = await r.json();
  if (j.status!=='OK' || !j.results?.length) return null;
  const first = j.results[0];
  try{
    const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${first.place_id}&fields=website,photo,geometry&key=${GOOGLE_MAPS_API_KEY}`;
    const dr = await fetch(detailsUrl); const dj = await dr.json();
    first.website = dj.result?.website || '';
    first.photos = dj.result?.photos || first.photos;
    first.geometry = dj.result?.geometry || first.geometry;
  }catch{}
  return first;
}
function placesPhoto(photoRef, maxWidth){ return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=${maxWidth}&photo_reference=${photoRef}&key=${GOOGLE_MAPS_API_KEY}`; }
function distanceMiles(a, b){ const R=3958.7613, toRad=d=>d*Math.PI/180; const dLat=toRad(b.lat-a.lat), dLng=toRad(b.lng-a.lng); const lat1=toRad(a.lat), lat2=toRad(b.lat); const h=Math.sin(dLat/2)**2 + Math.cos(lat1)*Math.cos(lat2)*Math.sin(dLng/2)**2; return 2*R*Math.asin(Math.sqrt(h)); }
async function addTravelTimesFromVenue(items){
  if (!GOOGLE_MAPS_API_KEY || !venueCoords) return items;
  const dests = items.map((it,i)=>({i,it})).filter(x=>x.it.lat!=null && x.it.lng!=null);
  if (!dests.length) return items;
  const originStr = `${venueCoords.lat},${venueCoords.lng}`;
  const destStr = dests.map(x=>`${x.it.lat},${x.it.lng}`).join('|');
  const drive = await dmQuery(originStr, destStr, 'driving');
  const walk  = await dmQuery(originStr, destStr, 'walking');
  dests.forEach(({i}, idx)=>{
    const d=drive?.rows?.[0]?.elements?.[idx]; const w=walk?.rows?.[0]?.elements?.[idx];
    if (d?.status==='OK') items[i].drive_time_min = Math.round((d.duration.value||0)/60);
    if (w?.status==='OK') items[i].walk_time_min  = Math.round((w.duration.value||0)/60);
  });
  return items;
}
async function dmQuery(originStr, destStr, mode){
  const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(originStr)}&destinations=${encodeURIComponent(destStr)}&mode=${mode}&units=imperial&key=${GOOGLE_MAPS_API_KEY}`;
  try{ const r = await fetch(url); return await r.json(); } catch{ return null; }
}
function sleep(ms){ return new Promise(r=>setTimeout(r, ms)); }
function copy(text){ const ta=document.createElement('textarea'); ta.value=text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); }

// Init
showScreen('welcome');
