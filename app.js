/* ================================================================
   LavadaSmart — app.js
   All simulated state logic for the Customer & Admin views
================================================================ */

/* ────────────────────────────────────────────────────────────
   GLOBAL STATE
──────────────────────────────────────────────────────────── */

/** Order progress: 0 = Awaiting, 1–5 = step index */
let currentStep = 0;

/** Occupancy level: 0 = Green, 1 = Yellow, 2 = Red */
let occupancyLevel = 0;

/** Active queue data */
const queueData = [
  { id: 'LS9024', customer: 'Juan Dela Cruz', machine: 3,  status: 'washing' },
  { id: 'LS9025', customer: 'Maria Santos',   machine: 1,  status: 'intake'  },
  { id: 'LS9026', customer: 'Ben Reyes',      machine: 7,  status: 'drying'  },
  { id: 'LS9027', customer: 'Ana Lim',        machine: 2,  status: 'folding' },
  { id: 'LS9028', customer: 'Carlo Cruz',     machine: 5,  status: 'ready'   },
];

/** Inventory items */
const inventory = [
  { name: 'Detergent',       icon: 'bi-droplet-half', level: 68, color: '#13B6EC' },
  { name: 'Fabric Softener', icon: 'bi-stars',        level: 42, color: '#a78bfa' },
  { name: 'Bleach',          icon: 'bi-bucket-fill',  level: 85, color: '#f59e0b' },
  { name: 'Dryer Sheets',    icon: 'bi-layers-fill',  level: 20, color: '#ef4444' },
];

/** Machines */
const machines = [
  { num: 1, status: 'busy'    },
  { num: 2, status: 'busy'    },
  { num: 3, status: 'busy'    },
  { num: 4, status: 'free'    },
  { num: 5, status: 'busy'    },
  { num: 6, status: 'free'    },
  { num: 7, status: 'busy'    },
  { num: 8, status: 'offline' },
  { num: 9, status: 'free'    },
];

/** Stepper config */
const STEPS = [
  { label: 'Intake',   eta: '~2h 30m', icon: 'bi-inbox-fill'   },
  { label: 'Washing',  eta: '~1h 50m', icon: 'bi-droplet-fill' },
  { label: 'Drying',   eta: '~1h 10m', icon: 'bi-wind'         },
  { label: 'Folding',  eta: '~25m',    icon: 'bi-layers-fill'  },
  { label: 'Ready',    eta: 'Ready! 🎉', icon: 'bi-check2-all'  },
];

/** Occupancy config */
const OCCUPANCY = [
  { label: 'Low Traffic',    desc: 'Shop is not busy. Great time to visit!', capacity: '3 / 12',  pct: 25,  color: '#22c55e', bulb: 'green'  },
  { label: 'Moderate Traffic', desc: 'Moderate occupancy. Short wait expected.', capacity: '7 / 12', pct: 58, color: '#f59e0b', bulb: 'yellow' },
  { label: 'High Traffic',   desc: 'Very busy! Consider visiting later.',   capacity: '11 / 12', pct: 92, color: '#ef4444', bulb: 'red'    },
];

/* ────────────────────────────────────────────────────────────
   ON DOM READY
──────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initClock();
  renderQueueTable();
  renderInventory();
  renderMachineGrid();
  updateStepper();
  updateOccupancy();
});

/* ────────────────────────────────────────────────────────────
   CLOCK
──────────────────────────────────────────────────────────── */
function initClock() {
  function tick() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    const el = document.getElementById('liveClock');
    if (el) el.textContent = `${h}:${m}:${s}`;
  }
  tick();
  setInterval(tick, 1000);
}

/* ────────────────────────────────────────────────────────────
   VIEW SWITCHER
──────────────────────────────────────────────────────────── */
/**
 * Toggle between 'customer' and 'admin' views.
 * @param {string} view - 'customer' | 'admin'
 */
function showView(view) {
  // Hide all views
  document.querySelectorAll('.ls-view').forEach(v => v.classList.remove('active'));
  // Deactivate all nav buttons
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  // Activate selected view
  if (view === 'customer') {
    document.getElementById('viewCustomer').classList.add('active');
    document.getElementById('btnCustomer').classList.add('active');
  } else {
    document.getElementById('viewAdmin').classList.add('active');
    document.getElementById('btnAdmin').classList.add('active');
  }
}

/* ────────────────────────────────────────────────────────────
   TOAST HELPER
──────────────────────────────────────────────────────────── */
/**
 * Show a Bootstrap toast with a custom message.
 * @param {string} message
 * @param {string} bg - Bootstrap background class (e.g. 'bg-success')
 */
function showToast(message, bg = '') {
  const toastEl = document.getElementById('lsToast');
  const msgEl   = document.getElementById('toastMessage');

  // Remove previous bg classes
  toastEl.classList.remove('bg-success', 'bg-danger', 'bg-warning', 'bg-info');
  if (bg) toastEl.classList.add(bg);

  msgEl.innerHTML = message;
  const toast = new bootstrap.Toast(toastEl, { delay: 4000 });
  toast.show();
}

/* ────────────────────────────────────────────────────────────
   CUSTOMER: ORDER STATUS STEPPER
──────────────────────────────────────────────────────────── */

/**
 * Update the visual state of all stepper steps and the progress bar.
 */
function updateStepper() {
  const steps      = document.querySelectorAll('.stepper-step');
  const lines      = document.querySelectorAll('.stepper-line');
  const progressEl = document.getElementById('orderProgressFill');
  const labelEl    = document.getElementById('stageLabelText');
  const etaEl      = document.getElementById('etaLabel');

  steps.forEach((el, i) => {
    el.classList.remove('completed', 'active');
    if (i < currentStep)      el.classList.add('completed');
    else if (i === currentStep && currentStep > 0) el.classList.add('active');
  });

  lines.forEach((el, i) => {
    el.classList.toggle('filled', i < currentStep);
  });

  // Progress bar: 5 steps, evenly spaced
  const pct = currentStep === 0 ? 0 : (currentStep / (STEPS.length)) * 100;
  if (progressEl) progressEl.style.width = pct + '%';

  // Labels
  if (currentStep === 0) {
    if (labelEl) labelEl.innerHTML = `<i class="bi bi-hourglass-split me-1"></i>Stage: <strong>Awaiting</strong>`;
    if (etaEl)   etaEl.textContent = 'ETA: ~2h 30m';
  } else {
    const s = STEPS[currentStep - 1];
    if (labelEl) labelEl.innerHTML = `<i class="bi bi-arrow-right-circle-fill me-1"></i>Stage: <strong>${s.label}</strong>`;
    if (etaEl)   etaEl.textContent = `ETA: ${s.eta}`;
  }
}

/**
 * Advance the order status by one step (called by 'Simulate Update' button).
 */
function simulateProgress() {
  if (currentStep >= STEPS.length) {
    showToast('<i class="bi bi-check-circle-fill me-2"></i>Order is already Ready for pickup!', 'bg-success');
    return;
  }

  currentStep++;
  updateStepper();

  const s = STEPS[currentStep - 1];
  if (currentStep === STEPS.length) {
    showToast(`<i class="bi bi-bell-fill me-2"></i>Your laundry is <strong>Ready for pickup!</strong> 🎉`, 'bg-success');
  } else {
    showToast(`<i class="bi bi-arrow-right-circle-fill me-2"></i>Status updated to: <strong>${s.label}</strong>`);
  }
}

/* ────────────────────────────────────────────────────────────
   CUSTOMER: OCCUPANCY TRACKER
──────────────────────────────────────────────────────────── */

/**
 * Render the traffic light and occupancy info based on current level.
 */
function updateOccupancy() {
  const occ         = OCCUPANCY[occupancyLevel];
  const statusEl    = document.getElementById('occupancyStatusText');
  const descEl      = document.getElementById('occupancyDescText');
  const fillEl      = document.getElementById('occMeterFill');
  const capEl       = document.getElementById('occCapacityText');
  const banner      = document.getElementById('discountBanner');

  // Traffic light bulbs
  document.getElementById('tl-red').classList.remove('active-bulb');
  document.getElementById('tl-yellow').classList.remove('active-bulb');
  document.getElementById('tl-green').classList.remove('active-bulb');
  document.getElementById(`tl-${occ.bulb}`).classList.add('active-bulb');

  // Text & meter
  if (statusEl)  statusEl.textContent = occ.label;
  if (descEl)    descEl.textContent   = occ.desc;
  if (fillEl) {
    fillEl.style.width      = occ.pct + '%';
    fillEl.style.background = occ.color;
  }
  if (capEl) capEl.textContent = `${occ.capacity} slots occupied`;

  // Discount banner only on Green
  if (banner) {
    banner.classList.toggle('hidden', occupancyLevel !== 0);
    if (occupancyLevel === 0) banner.style.display = 'flex';
    else                       banner.style.display = 'none';
  }
}

/**
 * Cycle through occupancy levels (Green → Yellow → Red → Green).
 */
function cycleOccupancy() {
  occupancyLevel = (occupancyLevel + 1) % 3;
  updateOccupancy();

  const labels = ['Low Traffic 🟢', 'Moderate Traffic 🟡', 'High Traffic 🔴'];
  showToast(`<i class="bi bi-people-fill me-2"></i>Occupancy: <strong>${labels[occupancyLevel]}</strong>`);
}

/* ────────────────────────────────────────────────────────────
   ADMIN: QUEUE TABLE
──────────────────────────────────────────────────────────── */

/** Map status key → display pill HTML */
function statusPill(status) {
  const map = {
    intake:  { cls: 'pill-intake',   label: 'Intake'   },
    washing: { cls: 'pill-washing',  label: 'Washing'  },
    drying:  { cls: 'pill-drying',   label: 'Drying'   },
    folding: { cls: 'pill-folding',  label: 'Folding'  },
    ready:   { cls: 'pill-ready',    label: 'Ready ✓'  },
  };
  const s = map[status] || { cls: '', label: status };
  return `<span class="status-pill ${s.cls}">${s.label}</span>`;
}

/**
 * Render the active queue table from queueData[].
 */
function renderQueueTable() {
  const tbody = document.getElementById('queueTableBody');
  if (!tbody) return;

  tbody.innerHTML = queueData.map((row, idx) => `
    <tr id="qrow-${idx}">
      <td>
        <span style="font-family:'Syne',sans-serif;font-weight:700;color:var(--blue)">
          ${row.id}
        </span>
      </td>
      <td>${row.customer}</td>
      <td>
        <span style="font-weight:600">M-${row.machine}</span>
      </td>
      <td>
        <select class="status-select" onchange="updateRowStatus(${idx}, this.value)">
          ${['intake','washing','drying','folding','ready'].map(s =>
            `<option value="${s}" ${s === row.status ? 'selected' : ''}>${capitalize(s)}</option>`
          ).join('')}
        </select>
      </td>
      <td>
        <button class="btn-mark-ready" onclick="markRowReady(${idx})">
          <i class="bi bi-check2-circle"></i> Ready
        </button>
      </td>
    </tr>
  `).join('');

  // Update badge count
  const badge = document.getElementById('queueCountBadge');
  if (badge) badge.textContent = `${queueData.length} Active`;
}

/**
 * Update a row's status from the dropdown.
 * @param {number} idx - Row index in queueData
 * @param {string} status - New status value
 */
function updateRowStatus(idx, status) {
  queueData[idx].status = status;
  renderQueueTable();
  showToast(`<i class="bi bi-pencil-fill me-2"></i><strong>${queueData[idx].id}</strong> updated to: <strong>${capitalize(status)}</strong>`);
}

/**
 * Mark a specific row as ready.
 * @param {number} idx
 */
function markRowReady(idx) {
  queueData[idx].status = 'ready';
  renderQueueTable();
  showToast(`<i class="bi bi-check-circle-fill me-2"></i><strong>${queueData[idx].customer}</strong> marked as Ready!`, 'bg-success');
}

/* ────────────────────────────────────────────────────────────
   ADMIN: QR SCAN SIMULATION
──────────────────────────────────────────────────────────── */

/**
 * Simulate a QR code scan. Shows a success toast.
 */
function scanQR() {
  // Animate button briefly
  showToast(
    `<i class="bi bi-qr-code-scan me-2"></i>Customer Recognized: <strong>Juan Dela Cruz</strong> · Order #LS9024`,
    'bg-success'
  );
}

/* ────────────────────────────────────────────────────────────
   ADMIN: SMS TRIGGER
──────────────────────────────────────────────────────────── */

/**
 * Trigger the SMS modal.
 */
function triggerSMS() {
  const modal = new bootstrap.Modal(document.getElementById('smsModal'));
  modal.show();
  showToast(`<i class="bi bi-send-fill me-2"></i>SMS Sent to <strong>Juan Dela Cruz</strong>`, 'bg-success');
}

/**
 * Mark all queue items as ready and show toast.
 */
function markAllReady() {
  queueData.forEach(row => row.status = 'ready');
  renderQueueTable();
  showToast(`<i class="bi bi-bell-fill me-2"></i>All orders marked as <strong>Ready</strong>. Notifications sent!`, 'bg-success');
}

/**
 * Simulate a queue refresh.
 */
function refreshQueue() {
  showToast('<i class="bi bi-arrow-clockwise me-2"></i>Queue refreshed successfully.');
}

/* ────────────────────────────────────────────────────────────
   ADMIN: INVENTORY
──────────────────────────────────────────────────────────── */

/**
 * Render inventory progress bars.
 */
function renderInventory() {
  const list = document.getElementById('inventoryList');
  if (!list) return;

  list.innerHTML = inventory.map((item, idx) => {
    const pct     = item.level;
    const warning = pct < 30 ? '⚠️ ' : '';
    const textCol = pct < 30 ? '#ef4444' : (pct < 60 ? '#f59e0b' : '#22c55e');

    return `
      <div>
        <div class="inv-item-label">
          <span class="inv-name">
            <i class="bi ${item.icon}" style="color:${item.color}"></i>
            ${warning}${item.name}
          </span>
          <span class="inv-pct" style="color:${textCol}">${pct}%</span>
        </div>
        <div class="inv-track">
          <div class="inv-fill" id="inv-fill-${idx}"
               style="width:${pct}%; background:${item.color}"></div>
        </div>
      </div>
    `;
  }).join('');
}

/**
 * Restock all inventory to 100%.
 */
function restockInventory() {
  inventory.forEach(item => item.level = 100);
  renderInventory();
  showToast('<i class="bi bi-box-seam-fill me-2"></i>All supplies restocked to <strong>100%</strong>!', 'bg-success');
}

/* ────────────────────────────────────────────────────────────
   ADMIN: MACHINE GRID
──────────────────────────────────────────────────────────── */

/**
 * Render the machine status grid.
 */
function renderMachineGrid() {
  const grid = document.getElementById('machineGrid');
  if (!grid) return;

  const dotColors = { busy: '#13B6EC', free: '#22c55e', offline: '#94a3b8' };
  const labels    = { busy: 'Busy', free: 'Free', offline: 'Offline' };

  grid.innerHTML = machines.map(m => `
    <div class="machine-tile ${m.status}" title="Machine ${m.num} · ${labels[m.status]}">
      <div class="machine-num">M${m.num}</div>
      <div class="machine-status-dot" style="background:${dotColors[m.status]}"></div>
      <div class="machine-status-label">${labels[m.status]}</div>
    </div>
  `).join('');
}

/* ────────────────────────────────────────────────────────────
   UTILITY
──────────────────────────────────────────────────────────── */

/**
 * Capitalize first letter of a string.
 * @param {string} str
 * @returns {string}
 */
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}