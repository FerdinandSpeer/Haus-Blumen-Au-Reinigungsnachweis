require("dotenv").config();

const express = require("express");
const multer = require("multer");
const nodemailer = require("nodemailer");
const path = require("path");

const app = express();

const requiredMailSettings = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"];
const maxPhotoCount = 5;
const maxPhotoSizeMb = 5;

app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: maxPhotoCount,
    fileSize: maxPhotoSizeMb * 1024 * 1024
  },
  fileFilter(req, file, callback) {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new Error("Nur Bilddateien sind erlaubt."));
    }

    callback(null, true);
  }
});

function getBerlinTimestamp() {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    dateStyle: "full",
    timeStyle: "medium"
  }).format(new Date());
}

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === "true",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

function normalizeText(value, maxLength = 500) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, maxLength);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function hasMailConfiguration() {
  return requiredMailSettings.every((setting) => Boolean(process.env[setting]));
}

function parseTimeToMinutes(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);

  if (!match) {
    return null;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;

  if (hours === 0) {
    return `${restMinutes} Minuten`;
  }

  if (restMinutes === 0) {
    return `${hours} Stunde${hours === 1 ? "" : "n"}`;
  }

  return `${hours} Stunde${hours === 1 ? "" : "n"} ${restMinutes} Minuten`;
}

function buildPhotoAttachments(files = []) {
  return files.map((file, index) => ({
    filename: file.originalname || `reinigungsfoto-${index + 1}.jpg`,
    content: file.buffer,
    contentType: file.mimetype
  }));
}

const sendReportMiddleware = [upload.array("fotos", maxPhotoCount), async (req, res) => {
  try {
    const name = normalizeText(req.body.name, 120);
    const objekt = normalizeText(req.body.objekt, 120);
    const pin = normalizeText(req.body.pin, 80);
    const bemerkung = normalizeText(req.body.bemerkung, 1500);
    const beginn = normalizeText(req.body.beginn, 5);
    const ende = normalizeText(req.body.ende, 5);
    const startMinutes = parseTimeToMinutes(beginn);
    const endMinutes = parseTimeToMinutes(ende);
    const fotoAnzahl = req.files?.length || 0;

    if (!name || !objekt || startMinutes === null || endMinutes === null || endMinutes <= startMinutes) {
      return res.status(400).json({
        success: false,
        message: "Bitte Name, Wohneinheit sowie gültigen Beginn und gültiges Ende angeben."
      });
    }

    if (process.env.CLEANING_PIN && pin !== process.env.CLEANING_PIN) {
      return res.status(403).json({
        success: false,
        message: "Der Reinigungscode ist falsch."
      });
    }

    if (!hasMailConfiguration()) {
      console.error("Unvollständige E-Mail-Konfiguration:", requiredMailSettings.filter((setting) => !process.env[setting]));

      return res.status(500).json({
        success: false,
        message: "E-Mail-Konfiguration ist unvollständig."
      });
    }

    const zeitstempel = getBerlinTimestamp();
    const dauerText = formatDuration(endMinutes - startMinutes);

    const mailText = `
Reinigungsnachweis Ferienhaus Blumenau

Zeitpunkt:
${zeitstempel}

Objekt:
${objekt}

Reinigungskraft:
${name}

Beginn:
${beginn} Uhr

Ende:
${ende} Uhr

Dauer:
${dauerText}

Fotos:
${fotoAnzahl > 0 ? `${fotoAnzahl} Foto(s) im Anhang` : "Keine Fotos angehängt"}

Bemerkung:
${bemerkung || "Keine besonderen Beobachtungen"}
`;

    const safeZeitstempel = escapeHtml(zeitstempel);
    const safeObjekt = escapeHtml(objekt);
    const safeName = escapeHtml(name);
    const safeBemerkung = escapeHtml(bemerkung || "Keine besonderen Beobachtungen");

    const mailHtml = `
      <h2>Reinigungsnachweis Ferienhaus Blumenau</h2>

      <p><strong>Zeitpunkt:</strong><br>${safeZeitstempel}</p>
      <p><strong>Wohneinheit:</strong><br>${safeObjekt}</p>
      <p><strong>Reinigungskraft:</strong><br>${safeName}</p>
      <p><strong>Beginn:</strong><br>${beginn} Uhr</p>
      <p><strong>Ende:</strong><br>${ende} Uhr</p>
      <p><strong>Dauer:</strong><br>${dauerText}</p>
      <p><strong>Fotos:</strong><br>${fotoAnzahl > 0 ? `${fotoAnzahl} Foto(s) im Anhang` : "Keine Fotos angehängt"}</p>

      <p><strong>Bemerkung:</strong><br>
      ${safeBemerkung}</p>
    `;

    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: process.env.MAIL_TO,
      subject: `Reinigung abgeschlossen - ${objekt}`,
      text: mailText,
      html: mailHtml,
      attachments: buildPhotoAttachments(req.files)
    });

    res.json({
      success: true,
      message: "Reinigungsnachweis wurde erfolgreich gesendet."
    });
  } catch (error) {
    console.error("Fehler beim Mailversand:", error);

    res.status(500).json({
      success: false,
      message: "E-Mail konnte nicht gesendet werden."
    });
  }
}];

app.post("/api/send-report", ...sendReportMiddleware);
app.post("/send-report", ...sendReportMiddleware);

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE"
      ? `Ein Foto ist zu groß. Maximal ${maxPhotoSizeMb} MB pro Foto sind erlaubt.`
      : `Es sind maximal ${maxPhotoCount} Fotos erlaubt.`;

    return res.status(400).json({
      success: false,
      message
    });
  }

  if (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Foto-Upload konnte nicht verarbeitet werden."
    });
  }

  next();
});

if (require.main === module) {
  app.listen(process.env.PORT || 3000, () => {
    console.log(`Server läuft auf http://localhost:${process.env.PORT || 3000}`);
  });
}

module.exports = app;
