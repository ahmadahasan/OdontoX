const doctorSelect = document.getElementById("doctor-select");
const dateInput = document.getElementById("appointment-date");
const slotsGrid = document.getElementById("slots-grid");
const selectedSlotText = document.getElementById("selected-slot");
const bookingResult = document.getElementById("booking-result");
const doctorInfo = document.getElementById("doctor-info");
const patientNameInput = document.getElementById("patient-name");
const patientPhoneInput = document.getElementById("patient-phone");
const bookBtn = document.getElementById("book-btn");

const lookupPhoneInput = document.getElementById("lookup-phone");
const loadBookingsBtn = document.getElementById("load-bookings-btn");
const bookingsList = document.getElementById("my-bookings-list");

const chatWindow = document.getElementById("chat-window");
const chatInput = document.getElementById("chat-input");
const sendChatBtn = document.getElementById("send-chat-btn");
const chatStatus = document.getElementById("chat-status");

const chatBookingWidget = document.getElementById("chat-booking-widget");
const chatClinicSelect = document.getElementById("chat-clinic-select");
const chatDoctorSelect = document.getElementById("chat-doctor-select");
const chatDateInput = document.getElementById("chat-appointment-date");
const chatSlotsGrid = document.getElementById("chat-slots-grid");
const chatSelectedSlotText = document.getElementById("chat-selected-slot");
const chatBookBtn = document.getElementById("chat-book-btn");
const chatBookingResult = document.getElementById("chat-booking-result");
const chatPatientNameInput = document.getElementById("chat-patient-name");
const chatPatientPhoneInput = document.getElementById("chat-patient-phone");

let selectedSlot = null;
let selectedChatSlot = null;

function isBookingIntent(text) {
  const normalized = text.trim().toLowerCase();
  const patterns = [
    "احجز",
    "حجز",
    "موعد",
    "book",
    "booking",
    "appointment",
    "reserve",
  ];
  return patterns.some((term) => normalized.includes(term));
}

function showChatBookingWidget() {
  chatBookingWidget.classList.remove("hidden");
  if (!chatPatientNameInput.value.trim() && patientNameInput.value.trim()) {
    chatPatientNameInput.value = patientNameInput.value.trim();
  }
  if (!chatPatientPhoneInput.value.trim() && patientPhoneInput.value.trim()) {
    chatPatientPhoneInput.value = patientPhoneInput.value.trim();
  }
}

function setTodayAsMinDate() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const minDate = `${yyyy}-${mm}-${dd}`;
  dateInput.min = minDate;
  chatDateInput.min = minDate;
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  const payload = await response.json();
  if (!response.ok) {
    const err = payload.detail || payload.message || "حدث خطأ";
    throw new Error(err);
  }
  return payload;
}

function renderDoctorInfo(doctor) {
  if (!doctor) {
    doctorInfo.classList.add("muted");
    doctorInfo.innerHTML = "اختر طبيبًا لعرض السيرة الذاتية والتخصص والجدول الأسبوعي.";
    return;
  }

  doctorInfo.classList.remove("muted");
  const rows = doctor.weekly_schedule
    .map((item) => {
      const scheduleText = item.is_working_day
        ? `${item.start_time} - ${item.end_time} (كل ${item.slot_minutes} دقيقة)`
        : "عطلة";
      return `<li><strong>${item.weekday_ar}:</strong> ${scheduleText} - ${item.clinic.name}</li>`;
    })
    .join("");

  doctorInfo.innerHTML = `
    <strong>${doctor.full_name}</strong><br>
    <strong>التخصص:</strong> ${doctor.specialty}<br>
    <strong>السيرة الذاتية:</strong> ${doctor.biography}<br>
    <strong>الجدول الأسبوعي:</strong>
    <ul>${rows}</ul>
  `;
}

function renderSlots(availability) {
  slotsGrid.innerHTML = "";
  selectedSlot = null;
  selectedSlotText.textContent = "لم يتم اختيار موعد بعد";

  if (!availability || !availability.slots || availability.slots.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = availability?.message || "لا يوجد مواعيد متاحة";
    slotsGrid.appendChild(empty);
    return;
  }

  availability.slots.forEach((slot) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slot-btn ${slot.status}`;
    btn.textContent = slot.time;

    if (slot.status === "booked") {
      btn.disabled = true;
      btn.title = "محجوز";
    } else {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".slot-btn.selected").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        selectedSlot = slot.time;
        selectedSlotText.textContent = `الموعد المختار: ${slot.time}`;
      });
    }

    slotsGrid.appendChild(btn);
  });
}

async function loadDoctors() {
  const data = await fetchJson("/api/doctors");
  doctorSelect.innerHTML = '<option value="">-- اختر الطبيب --</option>';
  data.items.forEach((doctor) => {
    const option = document.createElement("option");
    option.value = doctor.id;
    option.textContent = `${doctor.full_name} - ${doctor.specialty}`;
    doctorSelect.appendChild(option);
  });
}

async function loadClinicsForChatBooking() {
  const data = await fetchJson("/api/clinics");
  chatClinicSelect.innerHTML = '<option value="">-- اختر العيادة --</option>';
  data.items.forEach((clinic) => {
    const option = document.createElement("option");
    option.value = clinic.id;
    option.textContent = `${clinic.name} - ${clinic.address}`;
    chatClinicSelect.appendChild(option);
  });
}

async function loadDoctorsForSelectedClinic() {
  const clinicId = chatClinicSelect.value;
  chatDoctorSelect.innerHTML = '<option value="">-- اختر الطبيب --</option>';
  chatSlotsGrid.innerHTML = "";
  chatSelectedSlotText.textContent = "لم يتم اختيار موعد بعد";
  selectedChatSlot = null;

  if (!clinicId) {
    return;
  }

  const data = await fetchJson(`/api/clinics/${clinicId}/doctors`);
  data.items.forEach((doctor) => {
    const option = document.createElement("option");
    option.value = doctor.id;
    option.textContent = `${doctor.full_name} - ${doctor.specialty}`;
    chatDoctorSelect.appendChild(option);
  });
}

async function loadDoctorProfile() {
  const doctorId = doctorSelect.value;
  if (!doctorId) {
    renderDoctorInfo(null);
    return;
  }

  const data = await fetchJson(`/api/doctors/${doctorId}`);
  renderDoctorInfo(data.doctor);
}

async function loadAvailability() {
  const doctorId = doctorSelect.value;
  const appointmentDate = dateInput.value;

  if (!doctorId || !appointmentDate) {
    slotsGrid.innerHTML = "";
    selectedSlotText.textContent = "اختر طبيبًا وتاريخًا لعرض المواعيد";
    return;
  }

  const data = await fetchJson(`/api/doctors/${doctorId}/availability?target_date=${appointmentDate}`);
  renderSlots(data);
}

function renderChatSlots(availability) {
  chatSlotsGrid.innerHTML = "";
  selectedChatSlot = null;
  chatSelectedSlotText.textContent = "لم يتم اختيار موعد بعد";

  if (!availability || !availability.slots || availability.slots.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = availability?.message || "لا يوجد مواعيد متاحة";
    chatSlotsGrid.appendChild(empty);
    return;
  }

  availability.slots.forEach((slot) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slot-btn ${slot.status}`;
    btn.textContent = slot.time;

    if (slot.status === "booked") {
      btn.disabled = true;
      btn.title = "محجوز";
    } else {
      btn.addEventListener("click", () => {
        chatSlotsGrid.querySelectorAll(".slot-btn.selected").forEach((el) => el.classList.remove("selected"));
        btn.classList.add("selected");
        selectedChatSlot = slot.time;
        chatSelectedSlotText.textContent = `الموعد المختار: ${slot.time}`;
      });
    }

    chatSlotsGrid.appendChild(btn);
  });
}

async function loadChatAvailability() {
  const doctorId = chatDoctorSelect.value;
  const appointmentDate = chatDateInput.value;

  if (!doctorId || !appointmentDate) {
    chatSlotsGrid.innerHTML = "";
    chatSelectedSlotText.textContent = "اختر طبيبًا وتاريخًا لعرض المواعيد";
    return;
  }

  const data = await fetchJson(`/api/doctors/${doctorId}/availability?target_date=${appointmentDate}`);
  renderChatSlots(data);
}

async function createBooking() {
  bookingResult.textContent = "";

  const doctorId = Number(doctorSelect.value);
  const patientName = patientNameInput.value.trim();
  const patientPhone = patientPhoneInput.value.trim();
  const appointmentDate = dateInput.value;

  if (!doctorId || !appointmentDate || !selectedSlot || !patientName || !patientPhone) {
    bookingResult.textContent = "الرجاء تعبئة جميع الحقول واختيار موعد.";
    return;
  }

  try {
    const payload = {
      doctor_id: doctorId,
      patient_name: patientName,
      patient_phone: patientPhone,
      appointment_date: appointmentDate,
      start_time: selectedSlot,
    };

    const result = await fetchJson("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    bookingResult.textContent = result.message;
    await loadAvailability();
  } catch (error) {
    bookingResult.textContent = error.message;
  }
}

async function createBookingFromChat() {
  chatBookingResult.textContent = "";

  const doctorId = Number(chatDoctorSelect.value);
  const appointmentDate = chatDateInput.value;
  const patientName = chatPatientNameInput.value.trim() || patientNameInput.value.trim();
  const patientPhone = chatPatientPhoneInput.value.trim() || patientPhoneInput.value.trim();

  if (!doctorId || !appointmentDate || !selectedChatSlot || !patientName || !patientPhone) {
    chatBookingResult.textContent = "الرجاء تعبئة الحقول واختيار عيادة وطبيب وتاريخ ووقت.";
    return;
  }

  try {
    const payload = {
      doctor_id: doctorId,
      patient_name: patientName,
      patient_phone: patientPhone,
      appointment_date: appointmentDate,
      start_time: selectedChatSlot,
    };

    const result = await fetchJson("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const appointment = result.appointment || {};
    const successMessage = `تم الحجز بنجاح عند الطبيب ${appointment.doctor_name} في التاريخ ${appointment.date} في الوقت ${appointment.time}.`;
    chatBookingResult.textContent = successMessage;
    appendChatBubble("agent", successMessage);

    await loadChatAvailability();
    await loadAvailability();
  } catch (error) {
    const err = error.message || "حدث خطأ أثناء الحجز";
    if (err.includes("محجوز")) {
      const busyMessage = "يرجى اختيار تاريخ أو وقت آخر لأنه محجوز.";
      chatBookingResult.textContent = busyMessage;
      appendChatBubble("agent", busyMessage);
      await loadChatAvailability();
      return;
    }

    chatBookingResult.textContent = err;
    appendChatBubble("agent", `تعذر إتمام الحجز: ${err}`);
  }
}

function renderMyBookings(items) {
  bookingsList.innerHTML = "";

  if (!items || items.length === 0) {
    bookingsList.innerHTML = "<p>لا توجد مواعيد محجوزة.</p>";
    return;
  }

  items.forEach((item) => {
    const div = document.createElement("div");
    div.className = "booking-item";
    div.innerHTML = `
      <strong>${item.doctor_name}</strong> - ${item.specialty}<br>
      ${item.date} | ${item.time}<br>
      ${item.clinic_name} - ${item.clinic_address}
    `;
    bookingsList.appendChild(div);
  });
}

async function loadMyBookings() {
  const phone = lookupPhoneInput.value.trim() || patientPhoneInput.value.trim();
  if (!phone) {
    bookingsList.innerHTML = "<p>الرجاء إدخال رقم الهاتف أولًا.</p>";
    return;
  }

  try {
    const data = await fetchJson(`/api/patients/by-phone/${encodeURIComponent(phone)}/bookings`);
    renderMyBookings(data.bookings || []);
  } catch (error) {
    bookingsList.innerHTML = `<p>${error.message}</p>`;
  }
}

function appendChatBubble(role, text) {
  const bubble = document.createElement("div");
  bubble.className = `bubble ${role}`;
  bubble.textContent = text;
  chatWindow.appendChild(bubble);
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

async function sendChatMessage() {
  const message = chatInput.value.trim();
  if (!message) return;

  chatStatus.textContent = "";
  chatInput.value = "";
  appendChatBubble("user", message);

  if (isBookingIntent(message)) {
    showChatBookingWidget();
    appendChatBubble("agent", "أكيد. اختَر العيادة ثم الطبيب ثم التاريخ والوقت، وبعدها اضغط تأكيد الحجز.");
    return;
  }

  const payload = {
    message,
    patient_phone: patientPhoneInput.value.trim() || null,
    patient_name: patientNameInput.value.trim() || null,
  };

  try {
    const data = await fetchJson("/api/agent/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    appendChatBubble("agent", data.reply || "");
  } catch (error) {
    chatStatus.textContent = error.message;
  }
}

function setupTabs() {
  const tabButtons = document.querySelectorAll(".tab-btn");
  const tabContents = document.querySelectorAll(".tab-content");

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      tabButtons.forEach((b) => b.classList.remove("active"));
      tabContents.forEach((content) => content.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });
}

function wireEvents() {
  doctorSelect.addEventListener("change", async () => {
    await loadDoctorProfile();
    await loadAvailability();
  });
  dateInput.addEventListener("change", loadAvailability);
  bookBtn.addEventListener("click", createBooking);
  loadBookingsBtn.addEventListener("click", loadMyBookings);
  sendChatBtn.addEventListener("click", sendChatMessage);
  chatBookBtn.addEventListener("click", createBookingFromChat);

  chatClinicSelect.addEventListener("change", loadDoctorsForSelectedClinic);
  chatDoctorSelect.addEventListener("change", loadChatAvailability);
  chatDateInput.addEventListener("change", loadChatAvailability);

  patientNameInput.addEventListener("input", () => {
    if (!chatPatientNameInput.value.trim()) {
      chatPatientNameInput.value = patientNameInput.value;
    }
  });

  patientPhoneInput.addEventListener("input", () => {
    if (!chatPatientPhoneInput.value.trim()) {
      chatPatientPhoneInput.value = patientPhoneInput.value;
    }
  });

  chatInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      sendChatMessage();
    }
  });
}

async function bootstrap() {
  setTodayAsMinDate();
  setupTabs();
  wireEvents();
  await loadDoctors();
  await loadClinicsForChatBooking();
  appendChatBubble("agent", "أهلًا بك، اسألني عن الأطباء أو المواعيد المتاحة أو مواعيدك المحجوزة.");
}

bootstrap();
