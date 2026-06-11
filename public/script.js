const form = document.getElementById("cleaningForm");
let photoObjectURLs = [];
const submitButton = document.getElementById("submitButton");
const statusMessage = document.getElementById("statusMessage");
const photoInput = document.getElementById("fotos");
const photoList = document.getElementById("photoList");

const FORM_ENDPOINT = "/api/send-report";
const MAX_PHOTO_COUNT = 5;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

/* ── Translations ── */

const translations = {
  de: {
    pageTitle: "Reinigungsnachweis",
    sectionCleaner: "Reinigungskraft",
    labelName: "Name der Reinigungskraft",
    placeholderName: "Name eingeben",
    labelApartment: "Wohneinheit",
    optionSelect: "Bitte auswählen",
    optionApt1: "Wohneinheit 1",
    optionApt2: "Wohneinheit 2",
    optionAptAll: "Gesamte Wohneinheit",
    sectionTime: "Zeitraum",
    labelStart: "Beginn",
    labelEnd: "Ende",
    timeSep: "bis",
    sectionCode: "Zugangscode",
    labelCode: "Reinigungscode",
    placeholderCode: "Code eingeben",
    sectionNotes: "Anmerkungen & Fotos",
    labelNotes: "Beobachtungen, Schäden oder Hinweise",
    placeholderNotes: "Optional: z. B. Schaden, fehlende Gegenstände, besondere Vorkommnisse",
    labelPhotos: "Fotos anhängen",
    photoDropTitle: "Fotos auswählen oder aufnehmen",
    photoDropSub: "Bis zu 5 Bilder · max. 5 MB pro Foto",
    submitBtn: "Reinigung bestätigen und senden",
    sending: "Wird gesendet…",
    errRequired: "Bitte alle Pflichtfelder ausfüllen.",
    errTimeRange: "Bitte eine gültige Zeitspanne eintragen. Ende muss nach Beginn liegen.",
    errMaxPhotos: "Bitte maximal 5 Fotos auswählen.",
    errPhotoType: "Bitte nur Bilddateien auswählen.",
    errPhotoSize: " ist größer als 5 MB.",
    errSend: "Formular konnte nicht gesendet werden.",
  },
  en: {
    pageTitle: "Cleaning Report",
    sectionCleaner: "Cleaner",
    labelName: "Cleaner's Name",
    placeholderName: "Enter name",
    labelApartment: "Apartment",
    optionSelect: "Please select",
    optionApt1: "Apartment 1",
    optionApt2: "Apartment 2",
    optionAptAll: "Entire Apartment",
    sectionTime: "Time Period",
    labelStart: "Start",
    labelEnd: "End",
    timeSep: "to",
    sectionCode: "Access Code",
    labelCode: "Cleaning Code",
    placeholderCode: "Enter code",
    sectionNotes: "Notes & Photos",
    labelNotes: "Observations, damage or remarks",
    placeholderNotes: "Optional: e.g. damage, missing items, special incidents",
    labelPhotos: "Attach photos",
    photoDropTitle: "Select or take photos",
    photoDropSub: "Up to 5 images · max. 5 MB per photo",
    submitBtn: "Confirm and send cleaning report",
    sending: "Sending…",
    errRequired: "Please fill in all required fields.",
    errTimeRange: "Please enter a valid time range. End time must be after start time.",
    errMaxPhotos: "Please select a maximum of 5 photos.",
    errPhotoType: "Please select image files only.",
    errPhotoSize: " is larger than 5 MB.",
    errSend: "Failed to send the form.",
  },
};

let currentLang = localStorage.getItem("lang") || "de";

function applyLanguage(lang) {
  currentLang = lang;
  localStorage.setItem("lang", lang);
  const t = translations[lang];

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (key in t) el.textContent = t[key];
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key in t) el.placeholder = t[key];
  });

  document.querySelectorAll(".lang-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lang === lang);
  });
}

document.querySelectorAll(".lang-btn").forEach((btn) => {
  btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
});

applyLanguage(currentLang);

/* ── Photo handling ── */

photoInput.addEventListener("change", function () {
  const files = Array.from(photoInput.files);
  const validationMessage = validatePhotos(files);

  renderPhotoList(files);

  if (validationMessage) {
    showStatus(validationMessage, "error");
  } else {
    statusMessage.textContent = "";
    statusMessage.className = "status";
  }
});

/* ── Form submit ── */

form.addEventListener("submit", async function (event) {
  event.preventDefault();

  statusMessage.textContent = "";
  statusMessage.className = "status";

  const t = translations[currentLang];

  const name = document.getElementById("name").value.trim();
  const objekt = document.getElementById("objekt").value;
  const beginn = document.getElementById("beginn").value.trim();
  const ende = document.getElementById("ende").value.trim();
  const pin = document.getElementById("pin").value.trim();
  const bemerkung = document.getElementById("bemerkung").value.trim();
  const fotos = Array.from(photoInput.files);

  if (!name || !objekt || !beginn || !ende || !pin) {
    showStatus(t.errRequired, "error");
    return;
  }

  if (!isValidTimeRange(beginn, ende)) {
    showStatus(t.errTimeRange, "error");
    return;
  }

  const photoError = validatePhotos(fotos);

  if (photoError) {
    showStatus(photoError, "error");
    return;
  }

  const data = new FormData();
  data.append("name", name);
  data.append("objekt", objekt);
  data.append("beginn", beginn);
  data.append("ende", ende);
  data.append("pin", pin);
  data.append("bemerkung", bemerkung);

  fotos.forEach((foto) => {
    data.append("fotos", foto);
  });

  try {
    submitButton.disabled = true;
    const btnLabel = submitButton.querySelector("[data-i18n='submitBtn']");
    if (btnLabel) btnLabel.textContent = t.sending;

    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Accept": "application/json" },
      body: data,
    });

    const result = await response.json().catch(() => ({ message: t.errSend }));

    if (!response.ok) {
      throw new Error(result.message || t.errSend);
    }

    showStatus(result.message || t.submitBtn, "success");
    form.reset();
    renderPhotoList([]);

  } catch (error) {
    showStatus(error.message, "error");

  } finally {
    submitButton.disabled = false;
    const btnLabel = submitButton.querySelector("[data-i18n='submitBtn']");
    if (btnLabel) btnLabel.textContent = translations[currentLang].submitBtn;
  }
});

/* ── Helpers ── */

function showStatus(message, type) {
  statusMessage.textContent = message;
  statusMessage.className = `status ${type}`;
}

function isValidTimeRange(beginn, ende) {
  const startMinutes = parseTimeToMinutes(beginn);
  const endMinutes = parseTimeToMinutes(ende);
  return startMinutes !== null && endMinutes !== null && endMinutes > startMinutes;
}

function parseTimeToMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function validatePhotos(files) {
  const t = translations[currentLang];

  if (files.length > MAX_PHOTO_COUNT) {
    return t.errMaxPhotos;
  }

  const invalidFile = files.find((file) => !file.type.startsWith("image/"));
  if (invalidFile) return t.errPhotoType;

  const oversizedFile = files.find((file) => file.size > MAX_PHOTO_SIZE);
  if (oversizedFile) return `"${oversizedFile.name}"${t.errPhotoSize}`;

  return "";
}

function renderPhotoList(files) {
  photoObjectURLs.forEach((url) => URL.revokeObjectURL(url));
  photoObjectURLs = [];
  photoList.innerHTML = "";

  files.forEach((file) => {
    const url = URL.createObjectURL(file);
    photoObjectURLs.push(url);

    const item = document.createElement("li");

    const thumb = document.createElement("img");
    thumb.className = "thumb";
    thumb.src = url;
    thumb.alt = "";

    const name = document.createElement("span");
    name.className = "file-name";
    name.textContent = file.name;

    const size = document.createElement("span");
    size.className = "file-size";
    size.textContent = formatFileSize(file.size);

    item.append(thumb, name, size);
    photoList.appendChild(item);
  });
}

function formatFileSize(size) {
  if (size < 1024 * 1024) {
    return `${Math.max(1, Math.round(size / 1024))} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}
