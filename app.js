(() => {
  "use strict";

  const STORAGE_KEY = "ev_charges_v1";
  const SETTINGS_KEY = "ev_settings_v1";

  const DEFAULT_SETTINGS = { currency: "$", metric: false, ocmKey: "" };

  // ---------- storage ----------
  function getSettings() {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  function getEntries() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveEntries(entries) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  }

  let settings = getSettings();

  // ---------- helpers ----------
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function fmtMoney(n) {
    if (!isFinite(n)) return "--";
    return settings.currency + n.toFixed(2);
  }

  function fmtRate(n) {
    if (!isFinite(n)) return "--";
    return settings.currency + n.toFixed(3) + "/kWh";
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, 2200);
  }

  function localDatetimeNow() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  // ---------- tabs ----------
  const titles = { log: "Log a charge", history: "History", nearby: "Nearby chargers" };

  function showView(name) {
    document.querySelectorAll(".view").forEach(v => v.hidden = true);
    document.getElementById("view-" + name).hidden = false;
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.view === name));
    document.getElementById("pageTitle").textContent = titles[name];
    if (name === "history") renderHistory();
  }

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => showView(btn.dataset.view));
  });

  // ---------- log form ----------
  const form = document.getElementById("chargeForm");
  const fId = document.getElementById("f-id");
  const fDate = document.getElementById("f-date");
  const fProvider = document.getElementById("f-provider");
  const fLocation = document.getElementById("f-location");
  const fKwh = document.getElementById("f-kwh");
  const fCost = document.getElementById("f-cost");
  const fNotes = document.getElementById("f-notes");
  const ratePreview = document.getElementById("ratePreview");
  const cancelEditBtn = document.getElementById("cancelEditBtn");
  const saveBtn = document.getElementById("saveBtn");

  function updateRatePreview() {
    const kwh = parseFloat(fKwh.value);
    const cost = parseFloat(fCost.value);
    if (kwh > 0 && cost >= 0) {
      ratePreview.textContent = "≈ " + fmtRate(cost / kwh);
    } else {
      ratePreview.textContent = "";
    }
  }
  fKwh.addEventListener("input", updateRatePreview);
  fCost.addEventListener("input", updateRatePreview);

  function resetForm() {
    form.reset();
    fId.value = "";
    fDate.value = localDatetimeNow();
    ratePreview.textContent = "";
    saveBtn.textContent = "Save charge";
    cancelEditBtn.hidden = true;
  }

  function fillProviderList() {
    const providers = [...new Set(getEntries().map(e => e.provider))].sort();
    const dl = document.getElementById("providerList");
    dl.innerHTML = providers.map(p => `<option value="${escapeHtml(p)}">`).join("");
  }

  function beginEdit(entry) {
    fId.value = entry.id;
    fDate.value = entry.date;
    fProvider.value = entry.provider;
    fLocation.value = entry.location || "";
    fKwh.value = entry.kwh;
    fCost.value = entry.cost;
    fNotes.value = entry.notes || "";
    updateRatePreview();
    saveBtn.textContent = "Update charge";
    cancelEditBtn.hidden = false;
    showView("log");
    window.scrollTo(0, 0);
  }

  cancelEditBtn.addEventListener("click", resetForm);

  form.addEventListener("submit", e => {
    e.preventDefault();
    const entries = getEntries();
    const kwh = parseFloat(fKwh.value);
    const cost = parseFloat(fCost.value);
    if (!(kwh > 0) || !(cost >= 0)) {
      toast("Check kWh and cost values");
      return;
    }
    const entry = {
      id: fId.value || uid(),
      date: fDate.value || localDatetimeNow(),
      provider: fProvider.value.trim(),
      location: fLocation.value.trim(),
      kwh,
      cost,
      notes: fNotes.value.trim()
    };
    const idx = entries.findIndex(x => x.id === entry.id);
    if (idx >= 0) entries[idx] = entry; else entries.push(entry);
    saveEntries(entries);
    fillProviderList();
    toast(idx >= 0 ? "Charge updated" : "Charge saved");
    resetForm();
  });

  function deleteEntry(id) {
    if (!confirm("Delete this charge entry?")) return;
    const entries = getEntries().filter(e => e.id !== id);
    saveEntries(entries);
    fillProviderList();
    renderHistory();
    toast("Deleted");
  }

  // ---------- history ----------
  function renderHistory() {
    const entries = getEntries().slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    const summaryEl = document.getElementById("summaryCards");
    const providerEl = document.getElementById("providerTable");
    const listEl = document.getElementById("entryList");

    if (entries.length === 0) {
      summaryEl.innerHTML = "";
      providerEl.innerHTML = "";
      listEl.innerHTML = '<div class="empty-state">No charges logged yet.<br>Add your first one on the Log tab.</div>';
      return;
    }

    const totalKwh = entries.reduce((s, e) => s + e.kwh, 0);
    const totalCost = entries.reduce((s, e) => s + e.cost, 0);
    const avgRate = totalCost / totalKwh;

    summaryEl.innerHTML = `
      <div class="card"><div class="value">${fmtMoney(totalCost)}</div><div class="label">Total spent</div></div>
      <div class="card"><div class="value">${totalKwh.toFixed(1)} kWh</div><div class="label">Total energy</div></div>
      <div class="card"><div class="value">${fmtRate(avgRate)}</div><div class="label">Avg. rate</div></div>
      <div class="card"><div class="value">${entries.length}</div><div class="label">Charges logged</div></div>
    `;

    const byProvider = groupByProvider(entries);
    const ranked = Object.values(byProvider).sort((a, b) => (a.cost / a.kwh) - (b.cost / b.kwh));
    providerEl.innerHTML = ranked.map((p, i) => `
      <div class="provider-row">
        <div class="rank">${i + 1}</div>
        <div>
          <div class="name">${escapeHtml(p.provider)}</div>
          <div class="meta">${p.count} charge${p.count === 1 ? "" : "s"} · ${p.kwh.toFixed(1)} kWh</div>
        </div>
        <div class="rate">${fmtRate(p.cost / p.kwh)}</div>
      </div>
    `).join("");

    listEl.innerHTML = entries.map(e => `
      <div class="entry" data-id="${e.id}">
        <div class="entry-top">
          <div class="entry-provider">${escapeHtml(e.provider)}</div>
          <div class="entry-date">${formatDate(e.date)}</div>
        </div>
        ${e.location ? `<div class="entry-location">📍 ${escapeHtml(e.location)}</div>` : ""}
        <div class="entry-mid">
          <span><strong>${e.kwh.toFixed(1)}</strong> kWh</span>
          <span><strong>${fmtMoney(e.cost)}</strong></span>
          <span>${fmtRate(e.cost / e.kwh)}</span>
        </div>
        ${e.notes ? `<div class="entry-notes">${escapeHtml(e.notes)}</div>` : ""}
        <div class="entry-actions">
          <button data-action="edit">Edit</button>
          <button data-action="delete">Delete</button>
        </div>
      </div>
    `).join("");

    listEl.querySelectorAll(".entry").forEach(card => {
      const id = card.dataset.id;
      card.querySelector('[data-action="edit"]').addEventListener("click", () => {
        const entry = getEntries().find(x => x.id === id);
        if (entry) beginEdit(entry);
      });
      card.querySelector('[data-action="delete"]').addEventListener("click", () => deleteEntry(id));
    });
  }

  function groupByProvider(entries) {
    const map = {};
    for (const e of entries) {
      const key = e.provider || "Unknown";
      if (!map[key]) map[key] = { provider: key, count: 0, kwh: 0, cost: 0 };
      map[key].count++;
      map[key].kwh += e.kwh;
      map[key].cost += e.cost;
    }
    return map;
  }

  function providerAvgRate(providerName) {
    const entries = getEntries().filter(e => e.provider.toLowerCase() === providerName.toLowerCase());
    if (entries.length === 0) return null;
    const kwh = entries.reduce((s, e) => s + e.kwh, 0);
    const cost = entries.reduce((s, e) => s + e.cost, 0);
    return kwh > 0 ? cost / kwh : null;
  }

  function bestMatchingRate(operatorTitle) {
    if (!operatorTitle) return null;
    const entries = getEntries();
    const providers = [...new Set(entries.map(e => e.provider))];
    const opLower = operatorTitle.toLowerCase();
    let match = providers.find(p => p.toLowerCase() === opLower);
    if (!match) match = providers.find(p => opLower.includes(p.toLowerCase()) || p.toLowerCase().includes(opLower));
    return match ? providerAvgRate(match) : null;
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------- open charge map (shared) ----------
  const OCM_KEY_URL = "https://map.openchargemap.io/";

  function fetchOcmPois(lat, lon, distance) {
    if (!settings.ocmKey) return Promise.reject(new Error("no-key"));
    const unit = settings.metric ? "KM" : "Miles";
    const params = new URLSearchParams({
      output: "json",
      latitude: lat,
      longitude: lon,
      distance,
      distanceunit: unit,
      maxresults: "40",
      compact: "true",
      verbose: "false",
      key: settings.ocmKey
    });
    return fetch("https://api.openchargemap.io/v3/poi/?" + params.toString(), {
      headers: { "X-API-Key": settings.ocmKey }
    }).then(r => {
      if (r.status === 401 || r.status === 403) {
        throw new Error("Your Open Charge Map API key was rejected. Check it in Settings ⚙.");
      }
      if (!r.ok) throw new Error("Server responded " + r.status);
      return r.json();
    });
  }

  function enrichPoi(poi) {
    const addr = poi.AddressInfo || {};
    const operator = (poi.OperatorInfo && poi.OperatorInfo.Title) || "";
    const rate = bestMatchingRate(operator);
    const connections = (poi.Connections || []).map(c => c.ConnectionType && c.ConnectionType.Title).filter(Boolean);
    const statuses = new Set((poi.Connections || []).map(c => c.StatusType && c.StatusType.Title).filter(Boolean));
    const status = statuses.size ? [...statuses].join(", ") : ((poi.StatusType && poi.StatusType.Title) || null);
    return {
      title: addr.Title || "Charging station",
      operator,
      distance: addr.Distance,
      lat: addr.Latitude,
      lon: addr.Longitude,
      connections: [...new Set(connections)],
      rate,
      status,
      usageCost: poi.UsageCost || null
    };
  }

  // ---------- nearby tab ----------
  const findNearbyBtn = document.getElementById("findNearbyBtn");
  const nearbyStatus = document.getElementById("nearbyStatus");
  const nearbyList = document.getElementById("nearbyList");
  const radiusSelect = document.getElementById("radiusSelect");
  const radiusUnitLabel = document.getElementById("radiusUnitLabel");

  findNearbyBtn.addEventListener("click", findNearby);

  function findNearby() {
    nearbyList.innerHTML = "";
    if (!settings.ocmKey) {
      nearbyStatus.innerHTML = `Open Charge Map now requires a free API key.<br>Get one at <a href="${OCM_KEY_URL}" target="_blank" rel="noopener">${OCM_KEY_URL}</a> (sign up → Profile → API Key), then paste it into Settings ⚙ → "Open Charge Map API key".`;
      return;
    }
    nearbyStatus.innerHTML = '<div class="spinner"></div>Getting your location…';
    if (!navigator.geolocation) {
      nearbyStatus.textContent = "Geolocation isn't available on this device/browser.";
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => fetchChargers(pos.coords.latitude, pos.coords.longitude),
      err => {
        nearbyStatus.textContent = "Couldn't get your location: " + err.message + ". Check location permissions for this app/site.";
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }

  function fetchChargers(lat, lon) {
    nearbyStatus.innerHTML = '<div class="spinner"></div>Searching for chargers…';
    fetchOcmPois(lat, lon, radiusSelect.value)
      .then(data => renderNearby(data))
      .catch(err => {
        nearbyStatus.textContent = "Couldn't reach Open Charge Map: " + err.message;
      });
  }

  function renderNearby(pois) {
    if (!Array.isArray(pois) || pois.length === 0) {
      nearbyStatus.textContent = "No chargers found nearby. Try a bigger radius.";
      nearbyList.innerHTML = "";
      return;
    }

    const unit = settings.metric ? "km" : "mi";
    const enriched = pois.map(enrichPoi);

    enriched.sort((a, b) => {
      if (a.rate != null && b.rate != null) return a.rate - b.rate;
      if (a.rate != null) return -1;
      if (b.rate != null) return 1;
      return (a.distance ?? 999) - (b.distance ?? 999);
    });

    nearbyStatus.textContent = `Found ${enriched.length} charger${enriched.length === 1 ? "" : "s"}, cheapest first (based on your logged history where known).`;

    nearbyList.innerHTML = enriched.map(c => {
      const mapsUrl = (c.lat && c.lon) ? `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lon}` : null;
      const costLine = c.rate != null
        ? "≈ " + fmtRate(c.rate) + " (from your history)"
        : (c.usageCost ? escapeHtml(c.usageCost) : "No cost data yet");
      return `
        <div class="charger">
          <div class="charger-top">
            <div>
              <div class="charger-name">${escapeHtml(c.title)}</div>
              ${c.operator ? `<div class="charger-op">${escapeHtml(c.operator)}</div>` : ""}
            </div>
            ${c.distance != null ? `<div class="charger-dist">${c.distance.toFixed(1)} ${unit}</div>` : ""}
          </div>
          <div class="charger-cost ${c.rate == null ? "unknown" : ""}">${costLine}</div>
          <div class="badges">
            ${c.status ? `<span class="badge status">${escapeHtml(c.status)}</span>` : ""}
            ${c.connections.map(t => `<span class="badge">${escapeHtml(t)}</span>`).join("")}
          </div>
          <div class="charger-actions">
            ${mapsUrl ? `<a href="${mapsUrl}" target="_blank" rel="noopener">Open in Maps</a>` : ""}
            <button data-provider="${escapeHtml(c.operator || c.title)}" data-location="${escapeHtml(c.title)}">Log a charge here</button>
          </div>
        </div>
      `;
    }).join("");

    nearbyList.querySelectorAll("button[data-provider]").forEach(btn => {
      btn.addEventListener("click", () => {
        resetForm();
        fProvider.value = btn.dataset.provider;
        fLocation.value = btn.dataset.location;
        showView("log");
      });
    });
  }

  // ---------- log-tab nearby picker ----------
  const nearbyPicker = document.getElementById("nearbyPicker");
  const loadNearbyPickerBtn = document.getElementById("loadNearbyPickerBtn");
  let pickerCache = [];

  loadNearbyPickerBtn.addEventListener("click", loadNearbyPicker);

  nearbyPicker.addEventListener("change", () => {
    const c = pickerCache[nearbyPicker.value];
    if (c) {
      fProvider.value = c.operator || c.title;
      fLocation.value = c.title;
    }
  });

  function setPickerBtnState(text, disabled) {
    loadNearbyPickerBtn.textContent = text;
    loadNearbyPickerBtn.disabled = disabled;
  }

  function loadNearbyPicker() {
    if (!settings.ocmKey) {
      toast("Add a free Open Charge Map API key in Settings ⚙ first");
      return;
    }
    if (!navigator.geolocation) {
      toast("Geolocation isn't available on this device/browser");
      return;
    }
    setPickerBtnState("Locating…", true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setPickerBtnState("Searching…", true);
        fetchOcmPois(pos.coords.latitude, pos.coords.longitude, settings.metric ? 3 : 2)
          .then(pois => {
            pickerCache = pois.map(enrichPoi).sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));
            populatePickerOptions();
          })
          .catch(err => toast(err.message))
          .finally(() => setPickerBtnState("📍 Find nearby", false));
      },
      err => {
        toast("Couldn't get location: " + err.message);
        setPickerBtnState("📍 Find nearby", false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }

  function populatePickerOptions() {
    if (pickerCache.length === 0) {
      nearbyPicker.innerHTML = '<option value="">No chargers found nearby</option>';
      nearbyPicker.disabled = true;
      return;
    }
    const unit = settings.metric ? "km" : "mi";
    nearbyPicker.innerHTML = '<option value="">Select a nearby charger…</option>' + pickerCache.map((c, i) => {
      const bits = [];
      if (c.connections.length) bits.push(c.connections.join("/"));
      bits.push(c.status || "status unknown");
      bits.push(c.rate != null ? fmtRate(c.rate) : (c.usageCost || "cost unknown"));
      if (c.distance != null) bits.push(c.distance.toFixed(1) + " " + unit);
      const name = c.operator && c.operator !== c.title ? `${c.title} (${c.operator})` : c.title;
      return `<option value="${i}">${escapeHtml(name)} — ${escapeHtml(bits.join(" · "))}</option>`;
    }).join("");
    nearbyPicker.disabled = false;
  }

  // ---------- settings ----------
  const settingsDrawer = document.getElementById("settingsDrawer");
  const sCurrency = document.getElementById("s-currency");
  const sUnits = document.getElementById("s-units");
  const sOcmKey = document.getElementById("s-ocmkey");

  document.getElementById("settingsBtn").addEventListener("click", () => {
    sCurrency.value = settings.currency;
    sUnits.checked = settings.metric;
    sOcmKey.value = settings.ocmKey;
    settingsDrawer.hidden = false;
  });
  document.getElementById("closeSettingsBtn").addEventListener("click", () => settingsDrawer.hidden = true);
  settingsDrawer.addEventListener("click", e => { if (e.target === settingsDrawer) settingsDrawer.hidden = true; });

  document.getElementById("saveSettingsBtn").addEventListener("click", () => {
    settings = {
      currency: sCurrency.value.trim() || "$",
      metric: sUnits.checked,
      ocmKey: sOcmKey.value.trim()
    };
    saveSettings(settings);
    applySettingsToUI();
    settingsDrawer.hidden = true;
    toast("Settings saved");
  });

  document.getElementById("exportBtn").addEventListener("click", () => {
    const data = { entries: getEntries(), settings, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ev-charge-data.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("clearDataBtn").addEventListener("click", () => {
    if (!confirm("Delete ALL logged charges? This cannot be undone.")) return;
    saveEntries([]);
    fillProviderList();
    renderHistory();
    settingsDrawer.hidden = true;
    toast("All data deleted");
  });

  function applySettingsToUI() {
    document.getElementById("currLabel1").textContent = settings.currency;
    radiusUnitLabel.textContent = settings.metric ? "km" : "mi";
    updateRatePreview();
  }

  // ---------- init ----------
  function init() {
    fDate.value = localDatetimeNow();
    fillProviderList();
    applySettingsToUI();
    showView("log");

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("service-worker.js").catch(() => {});
      });
    }
  }

  init();
})();
