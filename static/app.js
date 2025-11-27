const API_BASE_URL = "";

// ---- State ----
let selectedCrop = "rice";

// ---- DOM ----
const authCard = document.getElementById("auth-card");
const dashboard = document.getElementById("dashboard");
// const weatherChartCanvas = document.getElementById("weather-chart");
// const mspChartCanvas = document.getElementById("msp-chart");
const fertChartCanvas = document.getElementById("fert-chart");
const loginUserInput = document.getElementById("login-username");
const loginPassInput = document.getElementById("login-password");
const loginBtn = document.getElementById("login-btn");
const loginError = document.getElementById("login-error");

const userLabel = document.getElementById("user-label");
const logoutBtn = document.getElementById("logout-btn");

// Farmer profile
const farmerNameInput = document.getElementById("farmer-name");
const farmerAreaInput = document.getElementById("farmer-area");
const farmerCropSelect = document.getElementById("farmer-crop");
const farmerIrrigationSelect = document.getElementById("farmer-irrigation");
const farmerRiskSelect = document.getElementById("farmer-risk");
const saveProfileBtn = document.getElementById("save-profile-btn");
const profileSummary = document.getElementById("profile-summary");

// Prediction controls
const cropButtons = document.querySelectorAll(".seg-btn");
const districtSelect = document.getElementById("district-select");
const areaInput = document.getElementById("area-input");
const yearInput = document.getElementById("year-input");
const predictBtn = document.getElementById("predict-btn");
const predictError = document.getElementById("predict-error");

// Metrics
const metricYield = document.getElementById("metric-yield");
const metricProduction = document.getElementById("metric-production");
const metricYear = document.getElementById("metric-year");
const metricMsp = document.getElementById("metric-msp");
const metricRevenue = document.getElementById("metric-revenue");

// Fertilizer + weather
const fertAssumption = document.getElementById("fert-assumption");
const fertTableBody = document.querySelector("#fert-table tbody");
const weatherCommentary = document.getElementById("weather-commentary");
const weatherTableBody = document.querySelector("#weather-table tbody");
const weatherChartCanvas = document.getElementById("weather-chart");

// MSP trend
const mspCropSelect = document.getElementById("msp-crop-select");
const mspChartCanvas = document.getElementById("msp-chart");

// Weed button
const weedOpenBtn = document.getElementById("weed-open-btn");

// ---- Auth (dummy) ----

function isLoggedIn() {
  return localStorage.getItem("loggedIn") === "true";
}

function setLoggedIn(val) {
  localStorage.setItem("loggedIn", val ? "true" : "false");
}

function updateLayout() {
  if (isLoggedIn()) {
    authCard.classList.add("hidden");
    dashboard.classList.remove("hidden");
    userLabel.textContent = "Console operator: admin";
    userLabel.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
  } else {
    authCard.classList.remove("hidden");
    dashboard.classList.add("hidden");
    userLabel.classList.add("hidden");
    logoutBtn.classList.add("hidden");
  }
}

loginBtn.addEventListener("click", () => {
  loginError.textContent = "";
  const u = loginUserInput.value.trim();
  const p = loginPassInput.value;

  if (u === "admin" && p === "admin123") {
    setLoggedIn(true);
    updateLayout();
    initDashboardData();
  } else {
    loginError.textContent = "Invalid credentials. Use admin / admin123.";
  }
});

logoutBtn.addEventListener("click", () => {
  setLoggedIn(false);
  updateLayout();
});

// ---- Crop toggle ----

cropButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    cropButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    selectedCrop = btn.dataset.crop;
  });
});

// ---- Helpers ----

function formatNumber(n) {
  if (n === null || n === undefined || isNaN(n)) return "–";
  if (Math.abs(n) >= 100000) {
    return (n / 100000).toFixed(2) + " L";
  }
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function resetMetrics() {
  metricYield.textContent = "–";
  metricProduction.textContent = "–";
  metricYear.textContent = "–";
  metricMsp.textContent = "–";
  metricRevenue.textContent = "–";
}

function mapCropToMspKey(crop) {
  if (crop === "rice") return "paddy";
  return crop;
}

// ---- API helpers ----

async function apiGet(path) {
  const res = await fetch(API_BASE_URL + path);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Request failed");
  }
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(API_BASE_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Request failed");
  }
  return res.json();
}

// ---- Farmer profile ----

function saveProfileToStorage(profile) {
  localStorage.setItem("farmerProfile", JSON.stringify(profile));
}

function loadProfileFromStorage() {
  const raw = localStorage.getItem("farmerProfile");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function updateProfileSummary(profile) {
  if (!profile) {
    profileSummary.textContent = "";
    return;
  }
  const name = profile.name || "Unnamed farmer";
  const area = profile.area ? `${profile.area} ha` : "area NA";
  const crop = profile.primaryCropLabel || profile.primaryCrop;
  const irr = profile.irrigation;
  const risk = profile.risk;

  profileSummary.textContent =
    `${name} · ${area} · ${crop} · ${irr}, risk profile: ${risk}`;
}

saveProfileBtn.addEventListener("click", () => {
  const name = farmerNameInput.value.trim();
  const area = parseFloat(farmerAreaInput.value) || null;
  const primaryCrop = farmerCropSelect.value;
  const primaryCropLabel =
    farmerCropSelect.options[farmerCropSelect.selectedIndex]?.text || primaryCrop;
  const irrigation = farmerIrrigationSelect.value;
  const risk = farmerRiskSelect.value;

  const profile = {
    name,
    area,
    primaryCrop,
    primaryCropLabel,
    irrigation,
    risk,
  };

  saveProfileToStorage(profile);
  updateProfileSummary(profile);
});

// ---- Prediction ----

predictBtn.addEventListener("click", async () => {
  predictError.textContent = "";
  resetMetrics();

  if (!isLoggedIn()) {
    predictError.textContent = "Please login first.";
    return;
  }

  const district = districtSelect.value;
  const area = parseFloat(areaInput.value);
  const yearRaw = yearInput.value.trim();

  if (!district) {
    predictError.textContent = "Select a district.";
    return;
  }
  if (!area || area <= 0) {
    predictError.textContent = "Enter a valid area in hectares.";
    return;
  }

  const payload = {
    district,
    area,
    year: yearRaw ? parseInt(yearRaw, 10) : null,
  };

  try {
    const endpoint =
      selectedCrop === "rice" ? "/predict/rice" : "/predict/wheat";

    const prediction = await apiPost(endpoint, payload);

    metricYield.textContent = formatNumber(prediction.predicted_yield);
    metricProduction.textContent = formatNumber(prediction.total_production);
    metricYear.textContent = prediction.year_used ?? "–";

    const mspKey = mapCropToMspKey(selectedCrop);
    const mspInfo = await apiGet(`/msp/${mspKey}`);
    metricMsp.textContent = `${formatNumber(mspInfo.msp)} (${mspInfo.year})`;

    const totalQuintal = prediction.total_production / 100.0;
    const revenue = totalQuintal * mspInfo.msp;
    metricRevenue.textContent = "₹ " + formatNumber(revenue);

    await loadWeather(district);
  } catch (err) {
    console.error(err);
    predictError.textContent = "Prediction failed. Check console/logs.";
  }
});

// ---- Weather chart ----

function renderWeatherChart(days) {
  if (!weatherChartCanvas) return;
  const ctx = weatherChartCanvas.getContext("2d");
  const width = (weatherChartCanvas.width = weatherChartCanvas.clientWidth || 400);
  const height = (weatherChartCanvas.height = 160);

  ctx.clearRect(0, 0, width, height);
  if (!days || !days.length) return;

  const tmaxs = days.map((d) => d.tmax);
  const tmins = days.map((d) => d.tmin);
  const rains = days.map((d) => d.rain);

  const maxT = Math.max(...tmaxs, ...tmins, 40);
  const minT = Math.min(...tmaxs, ...tmins, 0);

  // Axes
  ctx.strokeStyle = "rgba(148,163,184,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(32, 10);
  ctx.lineTo(32, height - 24);
  ctx.lineTo(width - 10, height - 24);
  ctx.stroke();

  const n = days.length;
  const xStep = (width - 52) / Math.max(n - 1, 1);

  // Rain bars
  const maxRain = Math.max(...rains, 1);
  ctx.fillStyle = "rgba(56,189,248,0.35)";
  rains.forEach((r, i) => {
    const x = 32 + i * xStep;
    const barH = ((height - 40) * r) / maxRain;
    ctx.fillRect(x - 6, height - 24 - barH, 12, barH);
  });

  // Helper: map temp -> y
  const tempToY = (t) =>
    height - 24 - ((height - 44) * (t - minT)) / (maxT - minT || 1);

  // Tmax line + markers
  ctx.strokeStyle = "rgba(34,197,94,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  tmaxs.forEach((t, i) => {
    const x = 32 + i * xStep;
    const y = tempToY(t);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = "rgba(34,197,94,0.9)";
  tmaxs.forEach((t, i) => {
    const x = 32 + i * xStep;
    const y = tempToY(t);
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Tmin line (thinner)
  ctx.strokeStyle = "rgba(148,163,184,0.9)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  tmins.forEach((t, i) => {
    const x = 32 + i * xStep;
    const y = tempToY(t);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // A couple of y-axis ticks so it doesn’t look dumb
  ctx.fillStyle = "rgba(148,163,184,0.9)";
  ctx.font = "10px system-ui";
  const midT = (minT + maxT) / 2;
  [minT, midT, maxT].forEach((t) => {
    const y = tempToY(t);
    ctx.fillText(t.toFixed(0) + "°", 4, y + 3);
  });
}



// ---- MSP chart ----

function renderMspChart(points) {
  if (!mspChartCanvas) return;
  const ctx = mspChartCanvas.getContext("2d");
  const width = (mspChartCanvas.width = mspChartCanvas.clientWidth || 400);
  const height = (mspChartCanvas.height = 160);

  ctx.clearRect(0, 0, width, height);
  if (!points || !points.length) return;

  const values = points.map((p) => p.msp);
  const maxV = Math.max(...values);
  const minV = Math.min(...values);

  const minTick = Math.floor(minV / 100) * 100;
  const maxTick = Math.ceil(maxV / 100) * 100;
  const midTick = (minTick + maxTick) / 2;

  // Axes
  ctx.strokeStyle = "rgba(148,163,184,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(42, 10);
  ctx.lineTo(42, height - 24);
  ctx.lineTo(width - 10, height - 24);
  ctx.stroke();

  const n = points.length;
  const xStep = (width - 64) / Math.max(n - 1, 1);

  const valToY = (v) =>
    height - 24 - ((height - 44) * (v - minTick)) / (maxTick - minTick || 1);

  // MSP line
  ctx.strokeStyle = "rgba(248,250,252,0.9)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((p, i) => {
    const x = 42 + i * xStep;
    const y = valToY(p.msp);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Markers + value labels
  ctx.fillStyle = "rgba(248,250,252,0.9)";
  ctx.font = "10px system-ui";
  points.forEach((p, i) => {
    const x = 42 + i * xStep;
    const y = valToY(p.msp);
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText("₹" + p.msp, x - 14, y - 6);
  });

  // y-axis ticks
  ctx.fillStyle = "rgba(148,163,184,0.9)";
  [minTick, midTick, maxTick].forEach((v) => {
    const y = valToY(v);
    ctx.fillText("₹" + v, 4, y + 3);
  });

  // x-axis (years)
  ctx.fillStyle = "rgba(148,163,184,0.9)";
  points.forEach((p, i) => {
    const x = 42 + i * xStep;
    const label = p.year.split("-")[0];
    ctx.fillText(label, x - 8, height - 8);
  });
}


async function loadMspTrend(cropKey) {
  try {
    const data = await apiGet(`/msp/trend/${encodeURIComponent(cropKey)}`);
    renderMspChart(data.points || []);
  } catch (err) {
    console.error("Failed to load MSP trend:", err);
    renderMspChart([]);
  }
}

// ---- Initial data ----

async function loadDistricts() {
  try {
    const districts = await apiGet("/districts");
    districtSelect.innerHTML = "";
    districts.forEach((d, idx) => {
      const opt = document.createElement("option");
      opt.value = d.district;
      opt.textContent = d.district;
      districtSelect.appendChild(opt);
      if (idx === 0) {
        loadWeather(d.district).catch((e) =>
          console.error("weather init error", e)
        );
      }
    });

    districtSelect.addEventListener("change", () => {
      const d = districtSelect.value;
      if (d) {
        loadWeather(d).catch((e) =>
          console.error("weather change error", e)
        );
      }
    });
  } catch (err) {
    console.error("Failed to load districts:", err);
    districtSelect.innerHTML =
      '<option value="">Error loading districts</option>';
  }
}

async function loadFertTrend() {
  try {
    const data = await apiGet("/fertilizer/trend");
    fertAssumption.textContent = data.assumption || "";
    fertTableBody.innerHTML = "";

    if (!data.points || data.points.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 2;
      td.textContent = "No fertilizer data available.";
      tr.appendChild(td);
      fertTableBody.appendChild(tr);
      renderFertChart([]);
      return;
    }

    data.points.forEach((p) => {
      const tr = document.createElement("tr");
      const tdYear = document.createElement("td");
      const tdVal = document.createElement("td");
      tdYear.textContent = p.year;
      tdVal.textContent = formatNumber(p.value);
      tr.appendChild(tdYear);
      tr.appendChild(tdVal);
      fertTableBody.appendChild(tr);
    });

    renderFertChart(data.points);
  } catch (err) {
    console.error("Failed to load fertilizer trend:", err);
    renderFertChart([]);
  }
}


async function loadWeather(district) {
  try {
    const data = await apiGet(`/weather?district=${encodeURIComponent(district)}`);
    weatherCommentary.textContent = data.commentary || "";
    weatherTableBody.innerHTML = "";

    if (!data.days || data.days.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 7;
      td.textContent = "No short-term weather data.";
      tr.appendChild(td);
      weatherTableBody.appendChild(tr);
      renderWeatherChart([]);
      return;
    }

    data.days.forEach((d) => {
      const tr = document.createElement("tr");
      const tdDate = document.createElement("td");
      const tdTmax = document.createElement("td");
      const tdTmin = document.createElement("td");
      const tdRain = document.createElement("td");
      const tdWind = document.createElement("td");
      const tdEt0 = document.createElement("td");
      const tdFlag = document.createElement("td");

      tdDate.textContent = d.date;
      tdTmax.textContent = d.tmax.toFixed(1);
      tdTmin.textContent = d.tmin.toFixed(1);
      tdRain.textContent = d.rain.toFixed(1);
      tdWind.textContent =
        d.wind_max !== null && d.wind_max !== undefined
          ? d.wind_max.toFixed(1)
          : "–";
      tdEt0.textContent =
        d.et0 !== null && d.et0 !== undefined
          ? d.et0.toFixed(1)
          : "–";
      tdFlag.textContent = d.heat_stress ? "Heat-stress" : "Normal";

      tr.appendChild(tdDate);
      tr.appendChild(tdTmax);
      tr.appendChild(tdTmin);
      tr.appendChild(tdRain);
      tr.appendChild(tdWind);
      tr.appendChild(tdEt0);
      tr.appendChild(tdFlag);
      weatherTableBody.appendChild(tr);
    });

    renderWeatherChart(data.days);
  } catch (err) {
    console.error("Failed to load weather:", err);
    weatherCommentary.textContent = "Weather feed not available right now.";
    renderWeatherChart([]);
  }
}

async function initDashboardData() {
  await Promise.all([loadDistricts(), loadFertTrend(), loadMspTrend("paddy")]);

  const profile = loadProfileFromStorage();
  if (profile) {
    farmerNameInput.value = profile.name || "";
    if (profile.area) farmerAreaInput.value = profile.area;
    if (profile.primaryCrop) farmerCropSelect.value = profile.primaryCrop;
    if (profile.irrigation) farmerIrrigationSelect.value = profile.irrigation;
    if (profile.risk) farmerRiskSelect.value = profile.risk;
    updateProfileSummary(profile);
  }
}

// ---- MSP selector ----

if (mspCropSelect) {
  mspCropSelect.addEventListener("change", () => {
    const val = mspCropSelect.value || "paddy";
    loadMspTrend(val).catch((e) =>
      console.error("MSP selector error", e)
    );
  });
}

// ---- Weed scanner button ----

if (weedOpenBtn) {
  weedOpenBtn.addEventListener("click", () => {
    window.open(
      "https://colab-1kmvh9gx-untitled48-899459589718.us-west1.run.app/",
      "_blank"
    );
  });
}

// ---- Boot ----

document.addEventListener("DOMContentLoaded", () => {
  updateLayout();

  if (isLoggedIn()) {
    initDashboardData();
  } else {
    loadDistricts();
    loadFertTrend();
    loadMspTrend("paddy");
  }

  const storedProfile = loadProfileFromStorage();
  if (storedProfile) {
    updateProfileSummary(storedProfile);
  }
});
