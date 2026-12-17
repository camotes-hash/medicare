// =========================================================================
// CareShield Medicare & Health - Application Logic (app.js)
// =========================================================================

const BASE_TIME_SLOTS = [
  "09:00 AM", "10:00 AM", "11:00 AM",
  "01:00 PM", "02:00 PM", "03:00 PM", "04:00 PM"
];

const INSURANCE_PLANS = [
  {
    id: "part-ab",
    category: "medicare",
    badge: "Original Medicare",
    title: "Medicare Parts A & B",
    subtitle: "Hospital & Medical Foundation",
    description: "Federal health coverage for inpatient hospital care, skilled nursing, outpatient doctor visits, and preventive screenings.",
    highlights: ["Nationwide access to any Medicare doctor", "Part A hospital coverage ($0 premium for most)", "Baseline required for Supplement or Advantage"]
  },
  {
    id: "part-c",
    category: "medicare",
    badge: "All-in-One Plans",
    title: "Medicare Advantage (Part C)",
    subtitle: "Bundled Medical, Drug & Extras",
    description: "Private Medicare-approved plans that combine Parts A & B and usually include Part D prescription drugs plus extra benefits.",
    highlights: ["$0 monthly premium options in many ZIP codes", "Includes Dental, Vision, Hearing & fitness perks", "Annual out-of-pocket maximum protection"]
  },
  {
    id: "medigap",
    category: "supplemental",
    badge: "Predictable Costs",
    title: "Medicare Supplement (Medigap)",
    subtitle: "Plans G, N & High-Deductible G",
    description: "Pairs with Original Medicare to pay deductibles, coinsurance, and copayments so you face minimal surprise medical bills.",
    highlights: ["See any specialist nationwide—no referrals", "Standardized benefits across carriers", "Ideal for frequent travelers"]
  },
  {
    id: "part-d",
    category: "supplemental",
    badge: "Prescription Coverage",
    title: "Medicare Part D Drug Plans",
    subtitle: "Standalone Medication Protection",
    description: "Covers retail and mail-order generic and brand-name medications alongside Original Medicare or Medigap.",
    highlights: ["Formulary check for your exact prescriptions", "Preferred pharmacy copay savings", "Protection against late-enrollment penalties"]
  },
  {
    id: "aca-health",
    category: "individual",
    badge: "Under Age 65",
    title: "Individual & Family Health (ACA)",
    subtitle: "Marketplace & Off-Exchange Plans",
    description: "Comprehensive medical coverage for early retirees, self-employed professionals, and families not yet eligible for Medicare.",
    highlights: ["Income-based premium tax credit screening", "100% covered preventive care & checkups", "Bronze, Silver, and Gold deductible tiers"]
  },
  {
    id: "ancillary",
    category: "individual",
    badge: "Extra Protection",
    title: "Dental, Vision & Hospital Indemnity",
    subtitle: "Standalone Ancillary Coverage",
    description: "Affordable add-on policies designed to cover routine dental cleanings, eyewear, hearing aids, and hospital stay cash benefits.",
    highlights: ["No waiting periods on preventive dental", "Covers Medicare Advantage copay gaps", "Year-round enrollment available"]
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

const DEFAULT_APPOINTMENTS = [
  {
    id: "APT-1001",
    clientName: "Robert & Evelyn Vance",
    clientPhone: "(555) 391-8821",
    clientEmail: "rvance@example.com",
    clientZip: "90210",
    service: "New to Medicare (Turning 65)",
    format: "In-Office Visit",
    date: getTomorrowISO(1),
    time: "10:00 AM",
    notes: "Turning 65 in two months; comparing Plan G vs Advantage.",
    status: "Confirmed"
  },
  {
    id: "APT-1002",
    clientName: "Arthur Pendelton",
    clientPhone: "(555) 842-1904",
    clientEmail: "arthur.p@example.com",
    clientZip: "90212",
    service: "Part D Prescription Cost Analysis",
    format: "Phone Consultation",
    date: getTomorrowISO(1),
    time: "02:00 PM",
    notes: "Takes 4 maintenance medications; wants CVS preferred pricing.",
    status: "Pending"
  },
  {
    id: "APT-1003",
    clientName: "Linda Morales",
    clientPhone: "(555) 619-4430",
    clientEmail: "lmorales@example.com",
    clientZip: "90045",
    service: "Retiring Past 65 Employer Transition",
    format: "Video Call (Zoom/Meet)",
    date: getTomorrowISO(2),
    time: "11:00 AM",
    notes: "Retiring end of next month; needs CMS-L564 form help.",
    status: "Pending"
  }
];

let state = {
  services: JSON.parse(localStorage.getItem("cs_services")) || DEFAULT_SERVICES,
  appointments: JSON.parse(localStorage.getItem("cs_appointments")) || DEFAULT_APPOINTMENTS,
  blockedSlots: JSON.parse(localStorage.getItem("cs_blocked_slots")) || {},
  closedDays: JSON.parse(localStorage.getItem("cs_closed_days")) || []
};

function saveState() {
  localStorage.setItem("cs_services", JSON.stringify(state.services));
  localStorage.setItem("cs_appointments", JSON.stringify(state.appointments));
  localStorage.setItem("cs_blocked_slots", JSON.stringify(state.blockedSlots));
  localStorage.setItem("cs_closed_days", JSON.stringify(state.closedDays));
}

let isOwnerMode = false;

// =========================================================================
// CLIENT VIEW RENDERING
// =========================================================================
function renderPlans(filter = "all") {
  const grid = document.getElementById("plansGrid");
  const filtered = filter === "all"
    ? INSURANCE_PLANS
    : INSURANCE_PLANS.filter(p => p.category === filter);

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
          ${plan.highlights.map(item => `
            <li class="flex items-start gap-2 text-sm text-slate-700">
              <span class="text-teal-600 font-bold mt-0.5">✓</span>
              <span>${item}</span>
            </li>
          `).join("")}
        </ul>
      </div>
      <div class="mt-6 pt-4 border-t border-slate-100">
        <a href="#book" onclick="prefillPlanNote('${plan.title}')" class="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-teal-700 transition">
          Compare ${plan.title}
        </a>
      </div>
    </div>
  `).join("");
}

function filterPlans(category, btnEl) {
  document.querySelectorAll(".plan-filter-btn").forEach(b => {
    b.className = "plan-filter-btn px-4 py-2 rounded-lg text-sm font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100";
  });
  btnEl.className = "plan-filter-btn px-4 py-2 rounded-lg text-sm font-semibold bg-teal-700 text-white";
  renderPlans(category);
}

function renderPublicServices() {
  const grid = document.getElementById("publicServicesGrid");
  const activeServices = state.services.filter(s => s.active);

  grid.innerHTML = activeServices.map(srv => `
    <div class="p-6 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
      <div>
        <div class="flex items-center justify-between gap-2 mb-3">
          <span class="px-2.5 py-1 rounded-md bg-teal-100 text-teal-900 text-xs font-bold">${srv.fee}</span>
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

  const selectEls = [document.getElementById("bookService"), document.getElementById("walkInService")];
  selectEls.forEach(sel => {
    if (!sel) return;
    sel.innerHTML = activeServices.map(s => `<option value="${s.title}">${s.title} (${s.duration})</option>`).join("");
  });
}

function quickSelectTopic(serviceTitle) {
  const sel = document.getElementById("bookService");
  for (let opt of sel.options) {
    if (opt.value === serviceTitle) {
      sel.value = serviceTitle;
      break;
    }
  }
  document.getElementById("book").scrollIntoView({ behavior: "smooth" });
}

function prefillPlanNote(planTitle) {
  const notes = document.getElementById("clientNotes");
  notes.value = `Interested in comparing ${planTitle} options in my ZIP code.`;
}

// =========================================================================
// APPOINTMENT SCHEDULER LOGIC (CLIENT)
// =========================================================================
function getBookedSlotsForDate(dateStr) {
  return state.appointments
    .filter(a => a.date === dateStr && a.status !== "Cancelled")
    .map(a => a.time);
}

function renderAvailableSlots() {
  const dateStr = document.getElementById("bookDate").value;
  const container = document.getElementById("timeSlotsContainer");
  const statusNote = document.getElementById("dateStatusNote");
  const hiddenInput = document.getElementById("selectedTimeSlot");
  hiddenInput.value = "";

  if (!dateStr) return;

  if (state.closedDays.includes(dateStr)) {
    statusNote.textContent = "Office is closed on this date. Please choose another day.";
    statusNote.className = "text-xs text-rose-600 font-semibold mt-2";
    container.innerHTML = `<div class="col-span-full p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">No appointments available on ${dateStr}.</div>`;
    return;
  }

  const booked = getBookedSlotsForDate(dateStr);
  const ownerBlocked = state.blockedSlots[dateStr] || [];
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
}

function selectTimeSlot(slot, btnEl) {
  document.querySelectorAll(".slot-btn:not([disabled])").forEach(b => {
    b.className = "slot-btn py-2.5 px-3 rounded-xl border text-sm font-semibold transition bg-white border-slate-300 text-slate-800 hover:border-teal-600 hover:bg-teal-50";
  });
  btnEl.className = "slot-btn py-2.5 px-3 rounded-xl border-2 border-teal-700 bg-teal-700 text-white text-sm font-bold shadow-sm";
  document.getElementById("selectedTimeSlot").value = slot;
}

function submitAppointment(e) {
  e.preventDefault();
  const time = document.getElementById("selectedTimeSlot").value;
  if (!time) {
    alert("Please click an available time slot before confirming.");
    return;
  }

  const newApt = {
    id: "APT-" + Math.floor(1000 + Math.random() * 9000),
    clientName: document.getElementById("clientName").value.trim(),
    clientPhone: document.getElementById("clientPhone").value.trim(),
    clientEmail: document.getElementById("clientEmail").value.trim(),
    clientZip: document.getElementById("clientZip").value.trim(),
    service: document.getElementById("bookService").value,
    format: document.getElementById("bookFormat").value,
    date: document.getElementById("bookDate").value,
    time: time,
    notes: document.getElementById("clientNotes").value.trim() || "—",
    status: "Pending"
  };

  state.appointments.unshift(newApt);
  saveState();

  document.getElementById("bookingForm").classList.add("hidden");
  document.getElementById("bookingConfirmation").classList.remove("hidden");
  document.getElementById("confirmationSummary").innerHTML = `
    Thank you, <strong>${newApt.clientName}</strong>. Your <strong>${newApt.format}</strong> for <strong>${newApt.service}</strong> is scheduled for <strong>${newApt.date} at ${newApt.time}</strong> (Ref: <span class="font-mono font-bold">${newApt.id}</span>).
  `;
}

function resetBookingForm() {
  document.getElementById("bookingForm").reset();
  document.getElementById("bookDate").value = getTomorrowISO(1);
  renderAvailableSlots();
  document.getElementById("bookingConfirmation").classList.add("hidden");
  document.getElementById("bookingForm").classList.remove("hidden");
}

// =========================================================================
// OWNER PORTAL MANAGEMENT LOGIC
// =========================================================================
function togglePortalMode() {
  isOwnerMode = !isOwnerMode;
  const clientView = document.getElementById("clientView");
  const ownerView = document.getElementById("ownerView");
  const modeLabel = document.getElementById("modeLabel");
  const modeIcon = document.getElementById("modeIcon");
  const clientNavLinks = document.getElementById("clientNavLinks");
  const navBookBtn = document.getElementById("navBookBtn");

  if (isOwnerMode) {
    clientView.classList.add("hidden");
    ownerView.classList.remove("hidden");
    clientNavLinks.classList.add("hidden");
    navBookBtn.classList.add("hidden");
    modeLabel.textContent = "Back to Public Website";
    modeIcon.textContent = "🌐";
    refreshOwnerDashboard();
  } else {
    ownerView.classList.add("hidden");
    clientView.classList.remove("hidden");
    clientNavLinks.classList.remove("hidden");
    navBookBtn.classList.remove("hidden");
    modeLabel.textContent = "Owner Portal";
    modeIcon.textContent = "🔒";
    renderPublicServices();
    renderAvailableSlots();
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function switchOwnerTab(tabName, btnEl) {
  document.querySelectorAll(".owner-tab-btn").forEach(b => {
    b.className = "owner-tab-btn px-5 py-2.5 rounded-lg font-bold text-sm bg-white text-slate-700 hover:bg-slate-200";
  });
  btnEl.className = "owner-tab-btn px-5 py-2.5 rounded-lg font-bold text-sm tab-active";

  document.getElementById("ownerTabAppointments").classList.add("hidden");
  document.getElementById("ownerTabAvailability").classList.add("hidden");
  document.getElementById("ownerTabServices").classList.add("hidden");

  if (tabName === "appointments") document.getElementById("ownerTabAppointments").classList.remove("hidden");
  if (tabName === "availability") {
    document.getElementById("ownerTabAvailability").classList.remove("hidden");
    renderOwnerAvailability();
  }
  if (tabName === "services") {
    document.getElementById("ownerTabServices").classList.remove("hidden");
    renderOwnerServices();
  }
}

function refreshOwnerDashboard() {
  document.getElementById("statTotal").textContent = state.appointments.length;
  document.getElementById("statPending").textContent = state.appointments.filter(a => a.status === "Pending").length;
  document.getElementById("statConfirmed").textContent = state.appointments.filter(a => a.status === "Confirmed").length;
  document.getElementById("statServices").textContent = state.services.filter(s => s.active).length;

  renderOwnerAppointments();
  renderOwnerServices();
}

function renderOwnerAppointments() {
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
}

function updateAptStatus(id, newStatus) {
  const apt = state.appointments.find(a => a.id === id);
  if (apt) {
    apt.status = newStatus;
    saveState();
    refreshOwnerDashboard();
  }
}

function renderOwnerAvailability() {
  const dateStr = document.getElementById("ownerManageDate").value;
  const isClosed = state.closedDays.includes(dateStr);
  const toggleBtn = document.getElementById("toggleFullDayBtn");

  if (isClosed) {
    toggleBtn.textContent = "Reopen This Day";
    toggleBtn.className = "px-4 py-2 rounded-lg font-semibold text-sm bg-teal-700 text-white hover:bg-teal-800";
  } else {
    toggleBtn.textContent = "Close Full Day";
    toggleBtn.className = "px-4 py-2 rounded-lg font-semibold text-sm bg-rose-600 text-white hover:bg-rose-700";
  }

  const booked = getBookedSlotsForDate(dateStr);
  const blocked = state.blockedSlots[dateStr] || [];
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
}

function toggleFullDayBlock() {
  const dateStr = document.getElementById("ownerManageDate").value;
  const idx = state.closedDays.indexOf(dateStr);
  if (idx > -1) {
    state.closedDays.splice(idx, 1);
  } else {
    state.closedDays.push(dateStr);
  }
  saveState();
  renderOwnerAvailability();
}

function toggleSlotBlock(dateStr, slot) {
  if (!state.blockedSlots[dateStr]) state.blockedSlots[dateStr] = [];
  const idx = state.blockedSlots[dateStr].indexOf(slot);
  if (idx > -1) {
    state.blockedSlots[dateStr].splice(idx, 1);
  } else {
    state.blockedSlots[dateStr].push(slot);
  }
  saveState();
  renderOwnerAvailability();
}

function renderOwnerServices() {
  const list = document.getElementById("ownerServicesList");
  list.innerHTML = state.services.map(srv => `
    <div class="bg-white p-5 rounded-2xl border ${srv.active ? "border-slate-200" : "border-slate-200 opacity-60"} shadow-sm flex flex-col justify-between gap-4">
      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${srv.active ? "bg-teal-100 text-teal-800" : "bg-slate-200 text-slate-600"}">
            ${srv.active ? "Visible on Website" : "Hidden from Website"}
          </span>
          <span class="text-xs font-semibold text-slate-500">${srv.duration}</span>
        </div>
        <h3 class="text-lg font-bold text-slate-900 mt-2">${srv.title}</h3>
        <p class="text-sm text-slate-600 mt-1">${srv.description}</p>
      </div>
      <div class="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
        <button onclick="toggleServiceVisibility('${srv.id}')" class="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100">
          ${srv.active ? "Hide Service" : "Publish Service"}
        </button>
        <button onclick="deleteService('${srv.id}')" class="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50">
          Delete
        </button>
      </div>
    </div>
  `).join("");
}

function addNewService(e) {
  e.preventDefault();
  const title = document.getElementById("newServiceTitle").value.trim();
  const duration = document.getElementById("newServiceDuration").value.trim();
  const description = document.getElementById("newServiceDesc").value.trim();

  state.services.push({
    id: "srv-" + Date.now(),
    title,
    duration,
    fee: "$0 Free",
    active: true,
    description
  });
  saveState();
  e.target.reset();
  refreshOwnerDashboard();
}

function toggleServiceVisibility(id) {
  const srv = state.services.find(s => s.id === id);
  if (srv) {
    srv.active = !srv.active;
    saveState();
    refreshOwnerDashboard();
  }
}

function deleteService(id) {
  if (!confirm("Remove this service from your agency list?")) return;
  state.services = state.services.filter(s => s.id !== id);
  saveState();
  refreshOwnerDashboard();
}

function openWalkInModal() {
  renderPublicServices();
  document.getElementById("walkInDate").value = getTomorrowISO(1);
  document.getElementById("walkInTime").innerHTML = BASE_TIME_SLOTS.map(t => `<option value="${t}">${t}</option>`).join("");
  document.getElementById("walkInModal").classList.remove("hidden");
}

function closeWalkInModal() {
  document.getElementById("walkInModal").classList.add("hidden");
}

function saveWalkInBooking(e) {
  e.preventDefault();
  state.appointments.unshift({
    id: "APT-" + Math.floor(1000 + Math.random() * 9000),
    clientName: document.getElementById("walkInName").value.trim(),
    clientPhone: document.getElementById("walkInPhone").value.trim(),
    clientEmail: "Walk-In / Phone Client",
    clientZip: document.getElementById("walkInZip").value.trim(),
    service: document.getElementById("walkInService").value,
    format: "In-Office / Phone (Owner Added)",
    date: document.getElementById("walkInDate").value,
    time: document.getElementById("walkInTime").value,
    notes: "Added directly by agency owner.",
    status: "Confirmed"
  });
  saveState();
  closeWalkInModal();
  refreshOwnerDashboard();
}

function resetDemoData() {
  if (!confirm("Reset appointments, blocked times, and services to default sample data?")) return;
  localStorage.removeItem("cs_services");
  localStorage.removeItem("cs_appointments");
  localStorage.removeItem("cs_blocked_slots");
  localStorage.removeItem("cs_closed_days");
  location.reload();
}

// =========================================================================
// INITIALIZE ON PAGE LOAD
// =========================================================================
window.addEventListener("DOMContentLoaded", () => {
  const tomorrow = getTomorrowISO(1);
  const bookDateInput = document.getElementById("bookDate");
  bookDateInput.min = getTomorrowISO(0);
  bookDateInput.value = tomorrow;

  const ownerDateInput = document.getElementById("ownerManageDate");
  ownerDateInput.value = tomorrow;

  renderPlans("all");
  renderPublicServices();
  renderAvailableSlots();
});
