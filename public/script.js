const form = document.getElementById("cleaningForm");
let photoObjectURLs = [];
const submitButton = document.getElementById("submitButton");
const statusMessage = document.getElementById("statusMessage");
const photoInput = document.getElementById("fotos");
const photoList = document.getElementById("photoList");

const FORM_ENDPOINT = "/api/send-report";
const MAX_PHOTO_COUNT = 5;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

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

form.addEventListener("submit", async function (event) {
  event.preventDefault();

  statusMessage.textContent = "";
  statusMessage.className = "status";

  const name = document.getElementById("name").value.trim();
  const objekt = document.getElementById("objekt").value;
  const beginn = document.getElementById("beginn").value.trim();
  const ende = document.getElementById("ende").value.trim();
  const pin = document.getElementById("pin").value.trim();
  const bemerkung = document.getElementById("bemerkung").value.trim();
  const fotos = Array.from(photoInput.files);

  if (!name || !objekt || !beginn || !ende || !pin) {
    showStatus("Bitte alle Pflichtfelder ausfüllen.", "error");
    return;
  }

  if (!isValidTimeRange(beginn, ende)) {
    showStatus("Bitte eine gültige Zeitspanne eintragen. Ende muss nach Beginn liegen.", "error");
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
    submitButton.textContent = "Wird gesendet...";

    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: {
        "Accept": "application/json"
      },
      body: data
    });

    const result = await response.json().catch(() => ({
      message: "Formular konnte nicht gesendet werden."
    }));

    if (!response.ok) {
      throw new Error(result.message || "Formular konnte nicht gesendet werden.");
    }

    showStatus(result.message || "Reinigungsnachweis wurde erfolgreich gesendet.", "success");
    form.reset();
    renderPhotoList([]);

  } catch (error) {
    showStatus(error.message, "error");

  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Reinigung bestätigen und senden";
  }
});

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

  if (!match) {
    return null;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

function validatePhotos(files) {
  if (files.length > MAX_PHOTO_COUNT) {
    return `Bitte maximal ${MAX_PHOTO_COUNT} Fotos auswählen.`;
  }

  const invalidFile = files.find((file) => !file.type.startsWith("image/"));

  if (invalidFile) {
    return "Bitte nur Bilddateien auswählen.";
  }

  const oversizedFile = files.find((file) => file.size > MAX_PHOTO_SIZE);

  if (oversizedFile) {
    return `"${oversizedFile.name}" ist größer als 5 MB.`;
  }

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
