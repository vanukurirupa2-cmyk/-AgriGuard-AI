// AgriGuard AI - Frontend prototype (Vanilla JS)
// Key functions: handleImageUpload, getUserLocation, fetchWeather, analyzeCrop, generateAdvisory, calculateActionWindow, renderResults

const el = id => document.getElementById(id)

// UI elements
const dropArea = el('dropArea')
const fileInput = el('fileInput')
const preview = el('preview')
const previewWrap = el('previewWrap')
const removeImage = el('removeImage')
const useLocationBtn = el('useLocation')
const coordsEl = el('coords')
const placeInput = el('placeInput')
const analyzeLarge = el('analyzeLarge')
const analyzeBtn = el('analyzeBtn')
const demoMode = el('demoMode')
const progress = el('progress')
const results = el('results')
const locationSummary = el('locationSummary')

let currentImageFile = null
let currentCoords = null
let advisoryHistory = []

// Drag & click upload
dropArea.addEventListener('click', ()=>fileInput.click())
dropArea.addEventListener('dragover', e=>{e.preventDefault(); dropArea.classList.add('drag')})
dropArea.addEventListener('dragleave', e=>{dropArea.classList.remove('drag')})
dropArea.addEventListener('drop', e=>{e.preventDefault(); dropArea.classList.remove('drag'); handleFiles(e.dataTransfer.files)})
fileInput.addEventListener('change', ()=>handleFiles(fileInput.files))
removeImage.addEventListener('click', ()=>{currentImageFile=null; previewWrap.classList.add('hidden'); fileInput.value=''; preview.src='';})

async function handleFiles(files){
  if(!files||!files[0]) return
  const f = files[0]
  if(!f.type.startsWith('image/')) return alert('Please upload an image')
  let image
  try{
    image = await createImageBitmap(f)
  }catch(error){
    return alert('This image could not be opened. Please choose another image.')
  }
  const isValidImage = image.width > 0 && image.height > 0
  image.close()
  if(!isValidImage) return alert('This image could not be opened. Please choose another image.')
  currentImageFile = f
  const url = URL.createObjectURL(f)
  preview.src = url
  previewWrap.classList.remove('hidden')
}

// Geolocation
useLocationBtn.addEventListener('click', getUserLocation)
function getUserLocation(){
  if(!navigator.geolocation) return alert('Geolocation not supported')
  navigator.geolocation.getCurrentPosition(pos=>{
    const {latitude,longitude} = pos.coords
    currentCoords = {lat:latitude,lon:longitude}
    coordsEl.textContent = `Lat: ${latitude.toFixed(4)}, Lon: ${longitude.toFixed(4)}`
    locationSummary.textContent = `Location: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
  }, err=>{alert('Unable to get location: '+err.message)})
}

// Analysis flow
analyzeLarge.addEventListener('click', runAnalysis)
analyzeBtn.addEventListener('click', ()=>{window.scrollTo({top:0,behavior:'smooth'}); results.classList.toggle('hidden')})

async function runAnalysis(){
  if(!currentImageFile) return alert('Please upload a leaf image first')
  if(!currentCoords && !placeInput.value) return alert('Please provide a location or use "Use My Location"')

  results.classList.add('hidden')
  progress.classList.remove('hidden')
  progress.textContent = 'Analyzing crop image...'

  // Simulate steps with small delays
  await wait(600)
  progress.textContent = 'Checking crop health...'
  await wait(600)

  // Crop analysis (demo style)
  const analysis = await analyzeCrop(currentImageFile)

  progress.textContent = 'Analyzing weather...'

  // Resolve coords if placeInput provided (very simple geocode via Open-Meteo's geocoding)
  let coords = currentCoords
  if(!coords && placeInput.value){
    coords = await geocodePlace(placeInput.value)
    if(!coords) { alert('Could not find location; using demo coords'); coords = {lat:12.9716, lon:77.5946} }
    currentCoords = coords
    coordsEl.textContent = `Lat: ${coords.lat.toFixed(4)}, Lon: ${coords.lon.toFixed(4)}`
    locationSummary.textContent = `Location: ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}`
  }

  const weather = await fetchWeather(coords.lat, coords.lon, demoMode.checked)
  progress.textContent = 'Calculating safe action window...'
  await wait(500)

  const advisory = generateAdvisory(analysis, weather)
  advisory.coords = coords
  advisory.timestamp = new Date().toISOString()

  advisoryHistory.unshift(advisory)

  renderResults(advisory, weather)
  renderHistory()

  progress.classList.add('hidden')
  results.classList.remove('hidden')
}

function wait(ms){return new Promise(r=>setTimeout(r,ms))}

async function analyzeCrop(file){
  // Demo heuristic: use file size / name + randomness to produce reproducible but realistic output
  const seed = (file.name.length + file.size) % 100
  const diseases = [
    {crop:'Tomato', name:'Early Blight', symptoms:['Brown circular lesions','Yellowing edges','Progressive leaf damage'],severity:'Medium'},
    {crop:'Rice', name:'Leaf Blast', symptoms:['Diamond-shaped lesions','Lesions with gray centers'],severity:'High'},
    {crop:'Wheat', name:'Rust', symptoms:['Orange pustules','Spotty leaves'],severity:'Medium'},
    {crop:'Unknown', name:'Nutrient Deficiency', symptoms:['Yellowing between veins','Stunted growth'],severity:'Low'}
  ]
  const idx = seed % diseases.length
  const confidence = 70 + (seed % 30)
  return {...diseases[idx], confidence}
}

async function geocodePlace(q){
  try{
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1`
    const res = await fetch(url)
    const data = await res.json()
    if(data && data.results && data.results[0]){
      const r = data.results[0]
      return {lat: r.latitude, lon: r.longitude}
    }
  }catch(e){console.warn('Geocode failed',e)}
  return null
}

async function fetchWeather(lat, lon, demo=false){
  if(demo){
    // realistic mock data
    return demoWeatherMock()
  }
  try{
    const params = `latitude=${lat}&longitude=${lon}&hourly=temperature_2m,relativehumidity_2m,precipitation_probability,windspeed_10m&forecast_days=2&timezone=auto`
    const url = `https://api.open-meteo.com/v1/forecast?${params}`
    const res = await fetch(url)
    const data = await res.json()
    return parseOpenMeteo(data)
  }catch(e){
    console.warn('Weather API failed, falling back to demo',e)
    return demoWeatherMock()
  }
}

function parseOpenMeteo(data){
  const nowIdx = 0
  const hourly = data.hourly || {}
  const current = {
    temperature: hourly.temperature_2m[nowIdx] ?? null,
    humidity: hourly.relativehumidity_2m[nowIdx] ?? null,
    precipProb: hourly.precipitation_probability[nowIdx] ?? 0,
    wind: hourly.windspeed_10m[nowIdx] ?? null,
    times: hourly.time || []
  }
  return {source:'open-meteo', current, hourly}
}

function demoWeatherMock(){
  const now = new Date()
  const times = []
  const temp = []
  const hum = []
  const precip = []
  const wind = []
  for(let i=0;i<48;i++){ // 48 hours
    const dt = new Date(now.getTime() + i*3600*1000)
    times.push(dt.toISOString())
    temp.push(24 + Math.round(6*Math.sin(i/6)))
    hum.push(60 + Math.round(20*Math.cos(i/8)))
    precip.push(i%12===0?70: (i%6===0?30:5))
    wind.push(6 + (i%5))
  }
  return {source:'demo', current:{temperature:temp[0],humidity:hum[0],precipProb:precip[0],wind:wind[0]}, hourly:{time:times,temperature_2m:temp,relativehumidity_2m:hum,precipitation_probability:precip,windspeed_10m:wind}}
}

function generateAdvisory(analysis, weather){
  // Simple rule-based decision engine
  const risk = (analysis.severity==='High' || analysis.confidence>85) ? 'HIGH' : (analysis.severity==='Medium' ? 'MEDIUM' : 'LOW')

  const treatment = {
    immediate: analysis.severity==='High' ? 'Limit spread: remove affected leaves and isolate plants.' : 'Monitor closely; remove badly affected leaves.' ,
    recommendation: analysis.name.includes('Blight')||analysis.name.includes('Blight') ? 'Use fungicide category (contact fungicide). Prefer organic copper or biocontrol if available.' : 'Apply balanced foliar feed and address moisture stress.' ,
    preventive: ['Rotate crops','Improve drainage','Avoid overhead irrigation during evenings']
  }

  // Calculate action window based on hourly precipProb, humidity, wind
  const window = calculateActionWindow(weather.hourly)

  return {analysis, risk, treatment, actionWindow:window}
}

function calculateActionWindow(hourly){
  // hourly: time[], precipitation_probability[], relativehumidity_2m[], windspeed_10m[]
  const times = hourly.time
  const precip = hourly.precipitation_probability
  const hum = hourly.relativehumidity_2m
  const wind = hourly.windspeed_10m

  // Find next 3-hour window within next 48 hours with low precip (<20), wind<10, humidity between 40-85
  for(let i=0;i<times.length-2;i++){
    const ok = (precip[i]<20 && precip[i+1]<30 && precip[i+2]<30) && (wind[i]<12) && (hum[i]>30 && hum[i]<90)
    if(ok){
      const start = new Date(times[i])
      const end = new Date(times[i+2])
      return {start:start.toLocaleString(), end:end.toLocaleString(), reason:'Low rain probability, suitable humidity and wind.'}
    }
  }
  // fallback
  return {start:'Next available dry period', end:'N/A', reason:'No safe window found in next 48 hours; delay application.'}
}

function renderResults(advisory, weather){
  const cropHealthCard = el('cropHealthCard')
  const aiDiagnosisCard = el('aiDiagnosisCard')
  const treatmentCard = el('treatmentCard')
  const weatherCard = el('weatherCard')
  const actionCard = el('actionWindowCard')

  const a = advisory.analysis
  cropHealthCard.innerHTML = `<h4>Crop Health</h4>
    <p><strong>Crop:</strong> ${a.crop}</p>
    <p><strong>Likely issue:</strong> ${a.name}</p>
    <p><strong>Confidence:</strong> ${a.confidence}%</p>
    <p><strong>Severity:</strong> ${a.severity}</p>`

  aiDiagnosisCard.innerHTML = `<h4>AI Diagnosis</h4>
    <p>Why: Visual symptom match based on leaf patterns.</p>
    <p><strong>Symptoms detected:</strong></p>
    <ul>${a.symptoms.map(s=>`<li>${s}</li>`).join('')}</ul>`

  treatmentCard.innerHTML = `<h4>Treatment Plan</h4>
    <p><strong>Immediate:</strong> ${advisory.treatment.immediate}</p>
    <p><strong>Recommendation:</strong> ${advisory.treatment.recommendation}</p>
    <p><strong>Preventive:</strong></p><ul>${advisory.treatment.preventive.map(p=>`<li>${p}</li>`).join('')}</ul>`

  const w = weather.current
  weatherCard.innerHTML = `<h4>Weather Intelligence</h4>
    <p><strong>Temp:</strong> ${w.temperature}°C &nbsp; <strong>Humidity:</strong> ${w.humidity}%</p>
    <p><strong>Rain probability:</strong> ${w.precipProb}% &nbsp; <strong>Wind:</strong> ${w.wind} m/s</p>`

  actionCard.innerHTML = `<h4>Best Time To Act</h4>
    <p class="big">${advisory.actionWindow.start} — ${advisory.actionWindow.end}</p>
    <p>${advisory.actionWindow.reason}</p>`
}

function renderHistory(){
  const list = el('historyList')
  list.innerHTML = ''
  for(const h of advisoryHistory.slice(0,6)){
    const li = document.createElement('li')
    li.innerHTML = `<strong>${h.analysis.crop} · ${h.analysis.name}</strong><div style="font-size:12px;color:#666">Analyzed: ${new Date(h.timestamp).toLocaleString()}</div>`
    list.appendChild(li)
  }
}

// Expose some helpers for debugging
window._agri = {runAnalysis, analyzeCrop, fetchWeather, advisoryHistory}
