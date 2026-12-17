// =========================================================================
// CareShield Medicare & Health - Firebase Modular App Logic (app.js)
// Uses Firebase v13.5.1 (Auth + Cloud Firestore) with real-time listeners
// =========================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

const BASE_TIME_SLOTS = [
  "09:00 AM", "10:00 AM", "11:00 AM",
  "01:00 PM", "02:00 PM", "03:00 PM", "04:00 PM"
];

const DEFAULT_PLANS = [
  {
    id: "plan-part-ab",
    category: "medicare",
    badge: "Original Medicare",
    title: "Medicare Parts A & B",
    subtitle: "Hospital & Medical Foundation",
    description: "Federal health coverage for inpatient hospital care, skilled nursing, outpatient doctor visits, and preventive screenings.",
    highlights: ["Nationwide access to any Medicare doctor", "Part A hospital coverage ($0 premium for most)", "Baseline required for Supplement or Advantage"],
    active: true
  },
  {
    id: "plan-part-c",
    category: "medicare",
    badge: "All-in-One Plans",
    title: "Medicare Advantage (Part C)",
    subtitle: "Bundled Medical, Drug & Extras",
    description: "Private Medicare-approved plans that combine Parts A & B and usually include Part D prescription drugs plus extra benefits.",
    highlights: ["$0 monthly premium options in many ZIP codes", "Includes Dental, Vision, Hearing & fitness perks", "Annual out-of-pocket maximum protection"],
    active: true
  },
  {
    id: "plan-medigap",
    category: "supplemental",
    badge: "Predictable Costs",
    title: "Medicare Supplement (Medigap)",
    subtitle: "Plans G, N & High-Deductible G",
    description: "Pairs with Original Medicare to pay deductibles, coinsurance, and copayments so you face minimal surprise medical bills.",
    highlights: ["See any specialist nationwide—no referrals", "Standardized benefits across carriers", "Ideal for frequent travelers"],
    active: true
  },
  {
    id: "plan-part-d",
    category: "supplemental",
    badge: "Prescription Coverage",
    title: "Medicare Part D Drug Plans",
    subtitle: "Standalone Medication Protection",
    description: "Covers retail and mail-order generic and brand-name medications alongside Original Medicare or Medigap.",
    highlights: ["Formulary check for your exact prescriptions", "Preferred pharmacy copay savings", "Protection against late-enrollment penalties"],
    active: true
  },
  {
    id: "plan-aca",
    category: "individual",
    badge: "Under Age 65",
    title: "Individual & Family Health (ACA)",
    subtitle: "Marketplace & Off-Exchange Plans",
    description: "Comprehensive medical coverage for early retirees, self-employed professionals, and families not yet eligible for Medicare.",
    highlights: ["Income-based premium tax credit screening", "100% covered preventive care & checkups", "Bronze, Silver, and Gold deductible tiers"],
    active: true
  },
  {
    id: "plan-ancillary",
    category: "individual",
    badge: "Extra Protection",
    title: "Dental, Vision & Hospital Indemnity",
    subtitle: "Standalone Ancillary Coverage",
    description: "Affordable add-on policies designed to cover routine dental cleanings, eyewear, hearing aids, and hospital stay cash benefits.",
    highlights: ["No waiting periods on preventive dental", "Covers Medicare Advantage copay gaps", "Year-round enrollment available"],
    active: true
  }
];

const DEFAULT_SERVICES = [
  {
    id: "srv-1",
    title: "New to Medicare (Turning 65)",
    duration: "45 mins",
    fee: "$0 Free",
    active: true,
    description: "Step-by-step guidance on when to enroll in Parts A & B, avoiding lifetime penalties, and comparing Medigap vs. Advantage."
  },
  {
    id: "srv-2",
    title: "Annual Medicare Plan Review",
    duration: "30 mins",
    fee: "$0 Free",
    active: true,
    description: "Side-by-step audit of your current doctors, hospital networks, and prescription formulary to spot lower-cost plans."
  },
  {
    id: "srv-3",
    title: "Part D Prescription Cost Analysis",
    duration: "30 mins",
    fee: "$0 Free",
    active: true,
    description: "Detailed medication lookup across local and mail-order pharmacies to minimize annual out-of-pocket drug spending."
  },
  {
    id: "srv-4",
    title: "Individual / Family ACA Health Plan",
    duration: "45 mins",
    fee: "$0 Free",
    active: true,
    description: "Subsidy eligibility check and plan comparison for early retirees under 65, spouses, and self-employed individuals."
  },
  {
    id: "srv-5",
    title: "Dental, Vision & Hearing Enrollment",
    duration: "25 mins",
    fee: "$0 Free",
    active: true,
    description: "Compare standalone dental and vision policies with large PPO provider networks and immediate preventive benefits."
  },
  {
    id: "srv-6",
    title: "Retiring Past 65 Employer Transition",
    duration: "45 mins",
    fee: "$0 Free",
    active: true,
    description: "Special Enrollment Period (SEP) paperwork assistance when leaving employer group health coverage after age 65."
  }
];

function getTomorrowISO(offsetDays = 1) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split("T")[0];
}

// Live in-memory cache synced with Firestore
let state = {
  plans: [...DEFAULT_PLANS],
  services: [...DEFAULT_SERVICES],
  appointments: [],
  bookedSlots: [],      // [{ id, date, time, status }] - no PII, readable publicly
  availabilityMap: {}   // { "YYYY-MM-DD": { closedDay: bool, blockedSlots: [] } }
};

let currentPlanFilter = "all";
let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

// =========================================================================
// REAL-TIME FIRESTORE LISTENERS
// =========================================================================
function startPublicListeners() {
  if (!db) {
    renderPlans(currentPlanFilter);
    renderPublicServices();
    renderAvailableSlots();
    return;
  }

  onSnapshot(collection(db, "plans"), (snapshot) => {
    if (!snapshot.empty) {
      state.plans = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    } else {
      state.plans = [...DEFAULT_PLANS];
    }
    renderPlans(currentPlanFilter);
  });

  onSnapshot(collection(db, "services"), (snapshot) => {
    if (!snapshot.empty) {
      state.services = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    } else {
      state.services = [...DEFAULT_SERVICES];
    }
    renderPublicServices();
  });

  onSnapshot(collection(db, "availability"), (snapshot) => {
    const map = {};
    snapshot.docs.forEach(d => {
      map[d.id] = d.data();
    });
    state.availabilityMap = map;
    renderAvailableSlots();
  });

  onSnapshot(collection(db, "booked_slots"), (snapshot) => {
    state.bookedSlots = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderAvailableSlots();
  });
}

function startOwnerListeners() {
  if (!db) return;

  onSnapshot(collection(db, "plans"), (snapshot) => {
    if (!snapshot.empty) {
      state.plans = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    refreshOwnerDashboard();
  });

  onSnapshot(collection(db, "services"), (snapshot) => {
    if (!snapshot.empty) {
      state.services = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    }
    syncServiceDropdowns();
    refreshOwnerDashboard();
  });

  const aptQuery = query(collection(db, "appointments"), orderBy("createdAt", "desc"));
  onSnapshot(aptQuery, (snapshot) => {
    state.appointments = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    refreshOwnerDashboard();
  });

  onSnapshot(collection(db, "availability"), (snapshot) => {
    const map = {};
    snapshot.docs.forEach(d => {
      map[d.id] = d.data();
    });
    state.availabilityMap = map;
    renderOwnerAvailability();
  });

  onSnapshot(collection(db, "booked_slots"), (snapshot) => {
    state.bookedSlots = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderOwnerAvailability();
  });
}

// =========================================================================
// CLIENT WEBSITE FUNCTIONS (index.html)
// =========================================================================
function syncServiceDropdowns() {
  const activeServices = state.services.filter(s => s.active !== false);
  const selectEls = [document.getElementById("bookService"), document.getElementById("walkInService")];
  selectEls.forEach(sel => {
    if (!sel) return;
    sel.innerHTML = activeServices
      .map(s => `<option value="${s.title}">${s.title} (${s.duration})</option>`)
      .join("");
  });
}

window.renderPlans = function(filter = "all") {
  currentPlanFilter = filter;
  const grid = document.getElementById("plansGrid");
  if (!grid) return;

  const visiblePlans = state.plans.filter(p => p.active !== false);
  const filtered = filter === "all"
    ? visiblePlans
    : visiblePlans.filter(p => p.category === filter);

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-8 text-slate-500">No plans listed in this category yet.</div>`;
    return;
  }

  grid.innerHTML = filtered.map(plan => `
    <div class="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between">
      <div>
        <span class="inline-block px-3 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-bold uppercase tracking-wide">
          ${plan.badge}
        </span>
        <h3 class="text-xl font-extrabold text-slate-900 mt-3">${plan.title}</h3>
        <p class="text-sm font-semibold text-teal-700">${plan.subtitle}</p>
        <p class="text-slate-600 text-sm mt-3 leading-relaxed">${plan.description}</p>
        <ul class="mt-4 space-y-2 border-t border-slate-100 pt-4">
          ${(plan.highlights || []).map(item => `
            <li class="flex items-start gap-2 text-sm text-slate-700">
              <span class="text-teal-600 font-bold mt-0.5">✓</span>
              <span>${item}</span>
            </li>
          `).join("")}
        </ul>
      </div>
      <div class="mt-6 pt-4 border-t border-slate-100">
        <a href="#book" onclick="prefillPlanNote('${plan.title.replace(/'/g, "\'")}')" class="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-teal-700 transition">
          Compare ${plan.title}
        </a>
      </div>
    </div>
  `).join("");
};

window.filterPlans = function(category, btnEl) {
  document.querySelectorAll(".plan-filter-btn").forEach(b => {
    b.className = "plan-filter-btn px-4 py-2 rounded-lg text-sm font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100";
  });
  btnEl.className = "plan-filter-btn px-4 py-2 rounded-lg text-sm font-semibold bg-teal-700 text-white";
  window.renderPlans(category);
};

function renderPublicServices() {
  const grid = document.getElementById("publicServicesGrid");
  if (!grid) return;

  const activeServices = state.services.filter(s => s.active !== false);

  grid.innerHTML = activeServices.map(srv => `
    <div class="p-6 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <span class="px-2.5 py-1 rounded-md bg-teal-100 text-teal-900 text-xs font-bold">${srv.fee || "$0 Free"}</span>
          <span class="text-xs font-semibold text-slate-500">⏱ ${srv.duration}</span>
        </div>
        <h3 class="text-lg font-bold text-slate-900">${srv.title}</h3>
        <p class="text-sm text-slate-600 mt-2 leading-relaxed">${srv.description}</p>
      </div>
      <button onclick="quickSelectTopic('${srv.title.replace(/'/g, "\'")}')" class="mt-5 text-left text-sm font-bold text-teal-700 hover:text-teal-900">
        Schedule This Service &rarr;
      </button>
    </div>
  `).join("");

  syncServiceDropdowns();
}

window.quickSelectTopic = function(serviceTitle) {
  const sel = document.getElementById("bookService");
  if (!sel) return;
  for (let opt of sel.options) {
    if (opt.value === serviceTitle) {
      sel.value = serviceTitle;
      break;
    }
  }
  document.getElementById("book").scrollIntoView({ behavior: "smooth" });
};

window.prefillPlanNote = function(planTitle) {
  const notes = document.getElementById("clientNotes");
  if (notes) {
    notes.value = `Interested in comparing ${planTitle} options in my ZIP code.`;
  }
};

function getBookedTimesForDate(dateStr) {
  return state.bookedSlots
    .filter(s => s.date === dateStr && s.status === "Active")
    .map(s => s.time);
}

window.renderAvailableSlots = function() {
  const dateInput = document.getElementById("bookDate");
  const container = document.getElementById("timeSlotsContainer");
  const statusNote = document.getElementById("dateStatusNote");
  const hiddenInput = document.getElementById("selectedTimeSlot");

  if (!dateInput || !container || !statusNote || !hiddenInput) return;

  const dateStr = dateInput.value;
  hiddenInput.value = "";
  if (!dateStr) return;

  const dayConfig = state.availabilityMap[dateStr] || { closedDay: false, blockedSlots: [] };

  if (dayConfig.closedDay) {
    statusNote.textContent = "Office is closed on this date. Please choose another day.";
    statusNote.className = "text-xs text-rose-600 font-semibold mt-2";
    container.innerHTML = `<div class="col-span-full p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">No appointments available on ${dateStr}.</div>`;
    return;
  }

  const booked = getBookedTimesForDate(dateStr);
  const ownerBlocked = dayConfig.blockedSlots || [];
  let availableCount = 0;

  container.innerHTML = BASE_TIME_SLOTS.map(slot => {
    const isTaken = booked.includes(slot) || ownerBlocked.includes(slot);
    if (!isTaken) availableCount++;
    return `
      <button
        type="button"
        ${isTaken ? "disabled" : `onclick="selectTimeSlot('${slot}', this)"`}
        class="slot-btn py-2.5 px-3 rounded-xl border text-sm font-semibold transition ${
          isTaken
            ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed line-through"
            : "bg-white border-slate-300 text-slate-800 hover:border-teal-600 hover:bg-teal-50"
        }"
      >
        ${slot}
      </button>
    `;
  }).join("");

  statusNote.textContent = `${availableCount} time slot(s) open on this date.`;
  statusNote.className = "text-xs text-teal-700 font-medium mt-2";
};

window.selectTimeSlot = function(slot, btnEl) {
  document.querySelectorAll(".slot-btn:not([disabled])").forEach(b => {
    b.className = "slot-btn py-2.5 px-3 rounded-xl border text-sm font-semibold transition bg-white border-slate-300 text-slate-800 hover:border-teal-600 hover:bg-teal-50";
  });
  btnEl.className = "slot-btn py-2.5 px-3 rounded-xl border-2 border-teal-700 bg-teal-700 text-white text-sm font-bold shadow-sm";
  document.getElementById("selectedTimeSlot").value = slot;
};

window.submitAppointment = async function(e) {
  e.preventDefault();
  if (!db) {
    alert("Firebase is not configured yet. Please add your keys in firebase-config.js.");
    return;
  }

  const time = document.getElementById("selectedTimeSlot").value;
  if (!time) {
    alert("Please click an available time slot before confirming.");
    return;
  }

  const btn = document.getElementById("submitBookingBtn");
  btn.disabled = true;
  btn.textContent = "Saving Appointment...";

  const aptId = "APT-" + Math.floor(1000 + Math.random() * 9000);
  const dateStr = document.getElementById("bookDate").value;

  const newApt = {
    id: aptId,
    clientName: document.getElementById("clientName").value.trim(),
    clientPhone: document.getElementById("clientPhone").value.trim(),
    clientEmail: document.getElementById("clientEmail").value.trim(),
    clientZip: document.getElementById("clientZip").value.trim(),
    service: document.getElementById("bookService").value,
    format: document.getElementById("bookFormat").value,
    date: dateStr,
    time: time,
    notes: document.getElementById("clientNotes").value.trim() || "—",
    status: "Pending",
    createdAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, "appointments", aptId), newApt);
    await setDoc(doc(db, "booked_slots", aptId), {
      date: dateStr,
      time: time,
      status: "Active"
    });

    document.getElementById("bookingForm").classList.add("hidden");
    document.getElementById("bookingConfirmation").classList.remove("hidden");
    document.getElementById("confirmationSummary").innerHTML = `
      Thank you, <strong>${newApt.clientName}</strong>. Your <strong>${newApt.format}</strong> for <strong>${newApt.service}</strong> is scheduled for <strong>${newApt.date} at ${newApt.time}</strong> (Ref: <span class="font-mono font-bold">${newApt.id}</span>).
    `;
  } catch (err) {
    console.error("Booking error:", err);
    alert("Could not complete booking: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Confirm Appointment";
  }
};

window.resetBookingForm = function() {
  document.getElementById("bookingForm").reset();
  document.getElementById("bookDate").value = getTomorrowISO(1);
  window.renderAvailableSlots();
  document.getElementById("bookingConfirmation").classList.add("hidden");
  document.getElementById("bookingForm").classList.remove("hidden");
};

// =========================================================================
// OWNER AUTHENTICATION & MANAGEMENT FUNCTIONS (admin.html)
// =========================================================================
window.ownerLogin = async function(e) {
  e.preventDefault();
  if (!auth) {
    alert("Configure firebase-config.js first.");
    return;
  }

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  const errEl = document.getElementById("loginErrorMsg");
  const btn = document.getElementById("loginSubmitBtn");

  errEl.classList.add("hidden");
  btn.disabled = true;
  btn.textContent = "Signing In...";

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (err) {
    errEl.textContent = "Sign-in failed: " + err.message;
    errEl.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Sign In to Owner Portal";
  }
};

window.ownerLogout = async function() {
  if (auth) await signOut(auth);
};

window.switchOwnerTab = function(tabName, btnEl) {
  document.querySelectorAll(".owner-tab-btn").forEach(b => {
    b.className = "owner-tab-btn px-5 py-2.5 rounded-lg font-bold text-sm bg-white text-slate-700 hover:bg-slate-200";
  });
  btnEl.className = "owner-tab-btn px-5 py-2.5 rounded-lg font-bold text-sm tab-active";

  document.getElementById("ownerTabAppointments").classList.add("hidden");
  document.getElementById("ownerTabAvailability").classList.add("hidden");
  document.getElementById("ownerTabPlans").classList.add("hidden");
  document.getElementById("ownerTabServices").classList.add("hidden");

  if (tabName === "appointments") document.getElementById("ownerTabAppointments").classList.remove("hidden");
  if (tabName === "availability") {
    document.getElementById("ownerTabAvailability").classList.remove("hidden");
    window.renderOwnerAvailability();
  }
  if (tabName === "plans") {
    document.getElementById("ownerTabPlans").classList.remove("hidden");
    renderOwnerPlans();
  }
  if (tabName === "services") {
    document.getElementById("ownerTabServices").classList.remove("hidden");
    renderOwnerServices();
  }
};

function refreshOwnerDashboard() {
  const totalEl = document.getElementById("statTotal");
  if (!totalEl) return;

  totalEl.textContent = state.appointments.length;
  document.getElementById("statPending").textContent = state.appointments.filter(a => a.status === "Pending").length;
  document.getElementById("statConfirmed").textContent = state.appointments.filter(a => a.status === "Confirmed").length;

  const activePlansCount = state.plans.filter(p => p.active !== false).length;
  const activeServicesCount = state.services.filter(s => s.active !== false).length;
  document.getElementById("statPlansServices").textContent = `${activePlansCount} / ${activeServicesCount}`;

  window.renderOwnerAppointments();
  renderOwnerPlans();
  renderOwnerServices();
}

window.renderOwnerAppointments = function() {
  const filter = document.getElementById("adminStatusFilter").value;
  const tbody = document.getElementById("ownerAppointmentsTable");

  const list = filter === "all"
    ? state.appointments
    : state.appointments.filter(a => a.status === filter);

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-500">No appointments match this filter.</td></tr>`;
    return;
  }

  const badgeStyles = {
    Pending: "bg-amber-100 text-amber-800",
    Confirmed: "bg-teal-100 text-teal-800",
    Completed: "bg-slate-200 text-slate-800",
    Cancelled: "bg-rose-100 text-rose-800"
  };

  tbody.innerHTML = list.map(apt => `
    <tr class="hover:bg-slate-50">
      <td class="py-4 px-4 whitespace-nowrap">
        <span class="font-bold text-slate-900 block">${apt.date}</span>
        <span class="text-xs font-semibold text-teal-700">${apt.time}</span>
        <span class="block text-[11px] text-slate-400 font-mono mt-0.5">${apt.id}</span>
      </td>
      <td class="py-4 px-4">
        <span class="font-bold text-slate-900 block">${apt.clientName}</span>
        <span class="text-xs text-slate-600 block">${apt.clientPhone} &bull; ZIP ${apt.clientZip}</span>
        <span class="text-xs text-slate-500">${apt.clientEmail}</span>
      </td>
      <td class="py-4 px-4">
        <span class="font-semibold text-slate-900 block">${apt.service}</span>
        <span class="text-xs text-slate-500">${apt.format}</span>
      </td>
      <td class="py-4 px-4 max-w-xs">
        <p class="text-xs text-slate-600 line-clamp-2">${apt.notes}</p>
      </td>
      <td class="py-4 px-4 whitespace-nowrap">
        <span class="px-2.5 py-1 rounded-full text-xs font-bold ${badgeStyles[apt.status] || "bg-slate-100"}">
          ${apt.status}
        </span>
      </td>
      <td class="py-4 px-4 text-right whitespace-nowrap space-x-1">
        ${apt.status === "Pending" ? `
          <button onclick="updateAptStatus('${apt.id}', 'Confirmed')" class="px-2.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800">Confirm</button>
        ` : ""}
        ${apt.status === "Confirmed" ? `
          <button onclick="updateAptStatus('${apt.id}', 'Completed')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900">Complete</button>
        ` : ""}
        ${apt.status !== "Cancelled" ? `
          <button onclick="updateAptStatus('${apt.id}', 'Cancelled')" class="px-2.5 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50">Cancel</button>
        ` : ""}
      </td>
    </tr>
  `).join("");
};

window.updateAptStatus = async function(id, newStatus) {
  if (!db) return;
  try {
    await updateDoc(doc(db, "appointments", id), { status: newStatus });
    if (newStatus === "Cancelled") {
      await updateDoc(doc(db, "booked_slots", id), { status: "Cancelled" });
    }
  } catch (err) {
    alert("Error updating status: " + err.message);
  }
};

// Availability Management (Firestore)
window.renderOwnerAvailability = function() {
  const dateInput = document.getElementById("ownerManageDate");
  if (!dateInput) return;

  const dateStr = dateInput.value;
  const dayConfig = state.availabilityMap[dateStr] || { closedDay: false, blockedSlots: [] };
  const isClosed = Boolean(dayConfig.closedDay);
  const toggleBtn = document.getElementById("toggleFullDayBtn");

  if (isClosed) {
    toggleBtn.textContent = "Reopen This Day";
    toggleBtn.className = "px-4 py-2 rounded-lg font-semibold text-sm bg-teal-700 text-white hover:bg-teal-800";
  } else {
    toggleBtn.textContent = "Close Full Day";
    toggleBtn.className = "px-4 py-2 rounded-lg font-semibold text-sm bg-rose-600 text-white hover:bg-rose-700";
  }

  const booked = getBookedTimesForDate(dateStr);
  const blocked = dayConfig.blockedSlots || [];
  const grid = document.getElementById("ownerSlotsGrid");

  grid.innerHTML = BASE_TIME_SLOTS.map(slot => {
    const isBooked = booked.includes(slot);
    const isBlocked = blocked.includes(slot) || isClosed;

    if (isBooked) {
      return `
        <div class="p-3 rounded-xl bg-teal-50 border border-teal-300 text-teal-900 text-sm">
          <span class="font-bold block">${slot}</span>
          <span class="text-xs font-semibold">Booked by Client</span>
        </div>
      `;
    }

    return `
      <button
        type="button"
        ${isClosed ? "disabled" : `onclick="toggleSlotBlock('${dateStr}', '${slot}')"`}
        class="p-3 rounded-xl border text-left text-sm transition ${
          isBlocked
            ? "bg-rose-50 border-rose-300 text-rose-800"
            : "bg-white border-slate-300 text-slate-800 hover:border-teal-600"
        }"
      >
        <span class="font-bold block">${slot}</span>
        <span class="text-xs font-semibold">${isBlocked ? "Blocked by Owner" : "Open for Booking"}</span>
      </button>
    `;
  }).join("");
};

window.toggleFullDayBlock = async function() {
  if (!db) return;
  const dateStr = document.getElementById("ownerManageDate").value;
  const current = state.availabilityMap[dateStr] || { closedDay: false, blockedSlots: [] };
  await setDoc(doc(db, "availability", dateStr), {
    closedDay: !current.closedDay,
    blockedSlots: current.blockedSlots || []
  });
};

window.toggleSlotBlock = async function(dateStr, slot) {
  if (!db) return;
  const current = state.availabilityMap[dateStr] || { closedDay: false, blockedSlots: [] };
  const updatedSlots = [...(current.blockedSlots || [])];
  const idx = updatedSlots.indexOf(slot);
  if (idx > -1) {
    updatedSlots.splice(idx, 1);
  } else {
    updatedSlots.push(slot);
  }
  await setDoc(doc(db, "availability", dateStr), {
    closedDay: Boolean(current.closedDay),
    blockedSlots: updatedSlots
  });
};

// Plans Management (Firestore)
function renderOwnerPlans() {
  const list = document.getElementById("ownerPlansList");
  if (!list) return;

  list.innerHTML = state.plans.map(plan => `
    <div class="bg-white p-5 rounded-2xl border ${plan.active !== false ? "border-slate-200" : "border-slate-200 opacity-60"} shadow-sm flex flex-col justify-between gap-4">
      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${plan.active !== false ? "bg-teal-100 text-teal-800" : "bg-slate-200 text-slate-600"}">
            ${plan.active !== false ? "Published" : "Hidden"}
          </span>
          <span class="text-xs font-semibold uppercase text-slate-400">${plan.category}</span>
        </div>
        <h3 class="text-lg font-bold text-slate-900 mt-2">${plan.title}</h3>
        <p class="text-xs font-semibold text-teal-700">${plan.subtitle}</p>
        <p class="text-sm text-slate-600 mt-1">${plan.description}</p>
      </div>
      <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
        <button onclick="editPlanItem('${plan.id}')" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">Edit</button>
        <button onclick="togglePlanVisibility('${plan.id}')" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">
          ${plan.active !== false ? "Hide" : "Publish"}
        </button>
        <button onclick="deletePlanItem('${plan.id}')" class="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50">Delete</button>
      </div>
    </div>
  `).join("");
}

window.savePlanItem = async function(e) {
  e.preventDefault();
  if (!db) return;

  const editId = document.getElementById("editPlanId").value;
  const planId = editId || "plan-" + Date.now();
  const existing = state.plans.find(p => p.id === planId);

  const payload = {
    category: document.getElementById("planCategory").value,
    badge: document.getElementById("planBadge").value.trim(),
    title: document.getElementById("planTitle").value.trim(),
    subtitle: document.getElementById("planSubtitle").value.trim(),
    description: document.getElementById("planDescription").value.trim(),
    highlights: document.getElementById("planHighlights").value.split(",").map(s => s.trim()).filter(Boolean),
    active: existing ? existing.active !== false : true
  };

  await setDoc(doc(db, "plans", planId), payload);
  window.resetPlanForm();
};

window.editPlanItem = function(id) {
  const plan = state.plans.find(p => p.id === id);
  if (!plan) return;
  document.getElementById("editPlanId").value = plan.id;
  document.getElementById("planCategory").value = plan.category;
  document.getElementById("planBadge").value = plan.badge;
  document.getElementById("planTitle").value = plan.title;
  document.getElementById("planSubtitle").value = plan.subtitle;
  document.getElementById("planDescription").value = plan.description;
  document.getElementById("planHighlights").value = (plan.highlights || []).join(", ");
  document.getElementById("savePlanBtn").textContent = "Update Plan";
  document.getElementById("cancelEditPlanBtn").classList.remove("hidden");
};

window.resetPlanForm = function() {
  document.getElementById("editPlanId").value = "";
  document.getElementById("planBadge").value = "";
  document.getElementById("planTitle").value = "";
  document.getElementById("planSubtitle").value = "";
  document.getElementById("planDescription").value = "";
  document.getElementById("planHighlights").value = "";
  document.getElementById("savePlanBtn").textContent = "Save Plan";
  document.getElementById("cancelEditPlanBtn").classList.add("hidden");
};

window.togglePlanVisibility = async function(id) {
  if (!db) return;
  const plan = state.plans.find(p => p.id === id);
  if (plan) {
    await setDoc(doc(db, "plans", id), { ...plan, active: plan.active === false });
  }
};

window.deletePlanItem = async function(id) {
  if (!db || !confirm("Delete this insurance plan from Firestore?")) return;
  await deleteDoc(doc(db, "plans", id));
};

// Services Management (Firestore)
function renderOwnerServices() {
  const list = document.getElementById("ownerServicesList");
  if (!list) return;

  list.innerHTML = state.services.map(srv => `
    <div class="bg-white p-5 rounded-2xl border ${srv.active !== false ? "border-slate-200" : "border-slate-200 opacity-60"} shadow-sm flex flex-col justify-between gap-4">
      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${srv.active !== false ? "bg-teal-100 text-teal-800" : "bg-slate-200 text-slate-600"}">
            ${srv.active !== false ? "Visible on Website" : "Hidden from Website"}
          </span>
          <span class="text-xs font-semibold text-slate-500">${srv.duration}</span>
        </div>
        <h3 class="text-lg font-bold text-slate-900 mt-2">${srv.title}</h3>
        <p class="text-sm text-slate-600 mt-1">${srv.description}</p>
      </div>
      <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
        <button onclick="editServiceItem('${srv.id}')" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">Edit</button>
        <button onclick="toggleServiceVisibility('${srv.id}')" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">
          ${srv.active !== false ? "Hide Service" : "Publish Service"}
        </button>
        <button onclick="deleteService('${srv.id}')" class="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50">
          Delete
        </button>
      </div>
    </div>
  `).join("");
}

window.saveServiceItem = async function(e) {
  e.preventDefault();
  if (!db) return;

  const editId = document.getElementById("editServiceId").value;
  const serviceId = editId || "srv-" + Date.now();
  const existing = state.services.find(s => s.id === serviceId);

  const payload = {
    title: document.getElementById("newServiceTitle").value.trim(),
    duration: document.getElementById("newServiceDuration").value.trim(),
    fee: "$0 Free",
    active: existing ? existing.active !== false : true,
    description: document.getElementById("newServiceDesc").value.trim()
  };

  await setDoc(doc(db, "services", serviceId), payload);
  window.resetServiceForm();
};

window.editServiceItem = function(id) {
  const srv = state.services.find(s => s.id === id);
  if (!srv) return;
  document.getElementById("editServiceId").value = srv.id;
  document.getElementById("newServiceTitle").value = srv.title;
  document.getElementById("newServiceDuration").value = srv.duration;
  document.getElementById("newServiceDesc").value = srv.description;
  document.getElementById("saveServiceBtn").textContent = "Update Service";
  document.getElementById("cancelEditServiceBtn").classList.remove("hidden");
};

window.resetServiceForm = function() {
  document.getElementById("editServiceId").value = "";
  document.getElementById("newServiceTitle").value = "";
  document.getElementById("newServiceDuration").value = "";
  document.getElementById("newServiceDesc").value = "";
  document.getElementById("saveServiceBtn").textContent = "Save Service";
  document.getElementById("cancelEditServiceBtn").classList.add("hidden");
};

window.toggleServiceVisibility = async function(id) {
  if (!db) return;
  const srv = state.services.find(s => s.id === id);
  if (srv) {
    await setDoc(doc(db, "services", id), { ...srv, active: srv.active === false });
  }
};

window.deleteService = async function(id) {
  if (!db || !confirm("Remove this service from Firestore?")) return;
  await deleteDoc(doc(db, "services", id));
};

// Walk-in Modal
window.openWalkInModal = function() {
  syncServiceDropdowns();
  document.getElementById("walkInDate").value = getTomorrowISO(1);
  document.getElementById("walkInTime").innerHTML = BASE_TIME_SLOTS.map(t => `<option value="${t}">${t}</option>`).join("");
  document.getElementById("walkInModal").classList.remove("hidden");
};

window.closeWalkInModal = function() {
  document.getElementById("walkInModal").classList.add("hidden");
};

window.saveWalkInBooking = async function(e) {
  e.preventDefault();
  if (!db) return;

  const aptId = "APT-" + Math.floor(1000 + Math.random() * 9000);
  const dateStr = document.getElementById("walkInDate").value;
  const timeStr = document.getElementById("walkInTime").value;

  await setDoc(doc(db, "appointments", aptId), {
    id: aptId,
    clientName: document.getElementById("walkInName").value.trim(),
    clientPhone: document.getElementById("walkInPhone").value.trim(),
    clientEmail: "Walk-In / Phone Client",
    clientZip: document.getElementById("walkInZip").value.trim(),
    service: document.getElementById("walkInService").value,
    format: "In-Office / Phone (Owner Added)",
    date: dateStr,
    time: timeStr,
    notes: "Added directly by agency owner.",
    status: "Confirmed",
    createdAt: serverTimestamp()
  });

  await setDoc(doc(db, "booked_slots", aptId), {
    date: dateStr,
    time: timeStr,
    status: "Active"
  });

  window.closeWalkInModal();
};

// One-click Firestore Seed for Initial Plans & Services
window.seedDefaultDataToFirestore = async function() {
  if (!db) return;
  if (!confirm("Upload the default 6 insurance plans and 6 services to your Firestore database?")) return;

  for (const plan of DEFAULT_PLANS) {
    await setDoc(doc(db, "plans", plan.id), plan);
  }
  for (const srv of DEFAULT_SERVICES) {
    await setDoc(doc(db, "services", srv.id), srv);
  }
  alert("Default plans and services uploaded to Firestore!");
};

// =========================================================================
// INITIALIZE ON PAGE LOAD
// =========================================================================
window.addEventListener("DOMContentLoaded", () => {
  const tomorrow = getTomorrowISO(1);
  const isOwnerPage = document.body.dataset.portal === "owner";

  if (isOwnerPage) {
    const ownerDateInput = document.getElementById("ownerManageDate");
    if (ownerDateInput) ownerDateInput.value = tomorrow;

    if (!isFirebaseConfigured()) {
      document.getElementById("configWarningBanner").classList.remove("hidden");
      return;
    }

    onAuthStateChanged(auth, (user) => {
      const loginGate = document.getElementById("ownerLoginGate");
      const ownerView = document.getElementById("ownerView");
      const logoutBtn = document.getElementById("logoutBtn");
      const userLabel = document.getElementById("signedInUserLabel");

      if (user) {
        loginGate.classList.add("hidden");
        ownerView.classList.remove("hidden");
        logoutBtn.classList.remove("hidden");
        userLabel.textContent = `Signed in as ${user.email}`;
        startOwnerListeners();
      } else {
        ownerView.classList.add("hidden");
        logoutBtn.classList.add("hidden");
        loginGate.classList.remove("hidden");
      }
    });
  } else {
    const bookDateInput = document.getElementById("bookDate");
    if (bookDateInput) {
      bookDateInput.min = getTomorrowISO(0);
      bookDateInput.value = tomorrow;
    }
    startPublicListeners();
  }
});
