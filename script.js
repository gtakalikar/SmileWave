// --- Global Variables ---
let notes = []; // store text notes
let mediaFiles = { images: [], audio: [], video: [] }; // store uploaded files
let selectedTheme = "light"; // default theme
window.__smileWaveUrls = [];

// --- IDB Helpers ---
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("smilewave", 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("media")) {
        db.createObjectStore("media");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key, blob) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("media", "readwrite");
    const store = tx.objectStore("media");
    const req = store.put(blob, key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("media", "readonly");
    const store = tx.objectStore("media");
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

// --- 1. Add Navigation ---
function addNavigation() {
  // simple nav bar
  let navHTML = `
    <nav>
      <ul>
        <li><a href="index.html">Home</a></li>
        <li><a href="customization.html">Create</a></li>
        <li><a href="profile.html">Profile</a></li>
        <li><a href="explore.html">Explore</a></li>
        <li><a href="learnmore.html">Learn More</a></li> 
        <li><a href="about.html">About Me</a></li>
      </ul>
    </nav>
  `;
  document.body.insertAdjacentHTML("afterbegin", navHTML);
}

// --- 2. Theme Handling ---
function applyTheme(theme) {
  document.body.className = theme; // set body class
  selectedTheme = theme;
  localStorage.setItem("smileWaveTheme", theme); // save theme
}

// --- 3. Add Note Dynamically ---
function addNote() {
  let notesSection = document.getElementById("notes-section");
  let addButton = notesSection.querySelector("button");
  let noteCount = notesSection.querySelectorAll("textarea").length + 1;

  // create new textarea
  let textarea = document.createElement("textarea");
  textarea.name = "note" + noteCount;
  textarea.rows = 4;
  textarea.placeholder = "Write note " + noteCount + " here...";

  // insert before button
  notesSection.insertBefore(textarea, addButton);
}

// --- 4. Handle Form Submit ---
async function handleFormSubmit(event) {
  event.preventDefault(); // stop page reload
  let formData = new FormData(event.target);

  // collect notes
  notes = [];
  for (let pair of formData.entries()) {
    if (pair[0].startsWith("note") && pair[1].trim() !== "") {
      notes.push(pair[1]);
    }
  }

  let imageInput = document.getElementById("imageupload");
  let audioInput = document.getElementById("audioupload");
  let videoInput = document.getElementById("videoupload");

  let imageFile = imageInput && imageInput.files ? imageInput.files[0] : null;
  let audioFiles = audioInput && audioInput.files ? Array.from(audioInput.files) : [];
  let videoFile = videoInput && videoInput.files ? videoInput.files[0] : null;

  selectedTheme = formData.get("theme") || "light";

  if (imageFile) await idbPut("image", imageFile);
  await Promise.all(
    audioFiles.map((f, i) => idbPut("audio-" + i, f))
  );
  if (videoFile) await idbPut("video", videoFile);

  mediaFiles.images = imageFile ? [imageFile.name] : [];
  mediaFiles.audio = audioFiles.map((f) => f.name);
  mediaFiles.video = videoFile ? [videoFile.name] : [];
  mediaFiles.imageKey = imageFile ? "image" : null;
  mediaFiles.audioKeys = audioFiles.map((_, i) => "audio-" + i);
  mediaFiles.videoKey = videoFile ? "video" : null;

  applyTheme(selectedTheme);

  localStorage.setItem(
    "smileWaveData",
    JSON.stringify({
      notes,
      mediaFiles,
      selectedTheme,
    })
  );

  window.location.href = "preview.html";
}

// --- 5. Show Preview ---
async function populatePreview() {
  let data = JSON.parse(localStorage.getItem("smileWaveData"));
  if (!data) return;

  applyTheme(data.selectedTheme);

  let cardContainer = document.getElementById("final-card-container");

  // image
  let imageHTML = "";
  let imageUrl = null;
  if (data.mediaFiles.imageKey) {
    try {
      const blob = await idbGet(data.mediaFiles.imageKey);
      if (blob) {
        imageUrl = URL.createObjectURL(blob);
        window.__smileWaveUrls.push(imageUrl);
      }
    } catch (e) {}
  }
  if (imageUrl) {
    imageHTML = `<div class="card-image-container"><img src="${imageUrl}" class="preview-hero-image"></div>`;
  } else if (data.mediaFiles.imageContent) {
    imageHTML = `<div class="card-image-container"><img src="${data.mediaFiles.imageContent}" class="preview-hero-image"></div>`;
  }

  // notes
  let notesHTML = "";
  let combinedText = "";
  data.notes.forEach((note) => {
    combinedText += note.toLowerCase() + " ";
    notesHTML += `<p>"${note}"</p>`;
  });

  let videoHTML = "";
  if (data.mediaFiles.videoKey) {
    try {
      const blob = await idbGet(data.mediaFiles.videoKey);
      if (blob) {
        const u = URL.createObjectURL(blob);
        window.__smileWaveUrls.push(u);
        videoHTML = `<div style="margin:20px 0"><video controls src="${u}" style="width:100%;max-height:360px;border-radius:12px;box-shadow:0 5px 15px rgba(0,0,0,0.15)"></video></div>`;
      }
    } catch (e) {}
  } else if (data.mediaFiles.videoContent) {
    videoHTML = `<div style="margin:20px 0"><video controls src="${data.mediaFiles.videoContent}" style="width:100%;max-height:360px;border-radius:12px;box-shadow:0 5px 15px rgba(0,0,0,0.15)"></video></div>`;
  }

  let audioHTML = "";
  if (Array.isArray(data.mediaFiles.audioKeys) && data.mediaFiles.audioKeys.length) {
    let urls = [];
    for (let k of data.mediaFiles.audioKeys) {
      try {
        const blob = await idbGet(k);
        if (blob) {
          const u = URL.createObjectURL(blob);
          window.__smileWaveUrls.push(u);
          urls.push(u);
        }
      } catch (e) {}
    }
    audioHTML = urls
      .map(
        (src) =>
          `<div style="margin:10px 0"><audio controls src="${src}" style="width:100%"></audio></div>`
      )
      .join("");
  } else if (
    Array.isArray(data.mediaFiles.audioContents) &&
    data.mediaFiles.audioContents.length
  ) {
    audioHTML = data.mediaFiles.audioContents
      .map(
        (src) =>
          `<div style="margin:10px 0"><audio controls src="${src}" style="width:100%"></audio></div>`
      )
      .join("");
  }

  cardContainer.innerHTML = `
    <div class="smilewave-final-card">
      <h2>Written with Love</h2>
      ${imageHTML}
      ${notesHTML}
      ${videoHTML}
      ${audioHTML}
      ${(() => {
        const imgCount = (data.mediaFiles.images && data.mediaFiles.images.length) || (data.mediaFiles.imageKey ? 1 : 0) || (data.mediaFiles.imageContent ? 1 : 0);
        const audCount = (Array.isArray(data.mediaFiles.audioKeys) ? data.mediaFiles.audioKeys.length : 0) || (Array.isArray(data.mediaFiles.audio) ? data.mediaFiles.audio.length : 0) || (Array.isArray(data.mediaFiles.audioContents) ? data.mediaFiles.audioContents.length : 0);
        const vidCount = (data.mediaFiles.videoKey ? 1 : 0) || (Array.isArray(data.mediaFiles.video) && data.mediaFiles.video.length ? 1 : 0) || (data.mediaFiles.videoContent ? 1 : 0);
        const badges = [];
        if (imgCount) badges.push(`<span class="media-badge">${imgCount} image${imgCount > 1 ? "s" : ""}</span>`);
        if (audCount) badges.push(`<span class="media-badge">${audCount} audio</span>`);
        if (vidCount) badges.push(`<span class="media-badge">${vidCount} video</span>`);
        return badges.length ? `<div class="card-media-footer">${badges.join(" ")}</div>` : "";
      })()}
    </div>
  `;

  localStorage.setItem("smileWaveTextAnalysis", combinedText);

  // Show only the themed gift overlay initially
  const overlay = document.getElementById("gift-overlay");
  if (overlay) overlay.style.display = "flex";

  const previewArea = document.querySelector(".preview-wrapper");
  if (previewArea) previewArea.style.display = "none";

  const actions = document.getElementById("action-buttons");
  if (actions) actions.style.display = "none";

  const heading = document.querySelector("h1");
  if (heading) heading.style.display = "none";

  const subtext = document.querySelector("body > p");
  if (subtext) subtext.style.display = "none";
}

// --- 6. Share Button ---
function finalizeShare() {
  document.getElementById("action-buttons").style.display = "none";
  const overlay = document.getElementById("gift-overlay");
  if (overlay) overlay.style.display = "flex";
}

// --- 7. Profile Name ---
function updateName(newName) {
  if (newName) {
    localStorage.setItem("smileWaveUser", newName);
    document.getElementById("display-username").innerText = newName;
  }
}

// --- Gift Open ---
function openGift() {
  document.getElementById("gift-overlay").style.display = "none";
  const previewArea = document.querySelector(".preview-wrapper");
  if (previewArea) previewArea.style.display = "flex";
  document.querySelector(".smilewave-final-card").classList.add("show-card");
  triggerSmartEffects();
}

// --- Smart Effects ---
function triggerSmartEffects() {
  let text = localStorage.getItem("smileWaveTextAnalysis") || "";
  let type = "confetti";
  if (text.includes("birthday")) type = "balloons";
  else if (text.includes("love")) type = "hearts";
  else if (text.includes("diwali")) type = "lights";
  startParticleShow(type, 300000);
}

// --- Particle Effect ---
function createParticles(type, count = 24, lifetime = 9000) {
  let symbols = {
    balloons: ["🎈", "🎉", "🎊", "🎂"],
    hearts: ["❤️", "💖", "🥰", "💕"],
    lights: ["🪔", "✨", "🌟", "🎇"],
    confetti: ["🎊", "✨", "🌸", "🍂"],
  };
  let chosen = symbols[type] || symbols.confetti;
  for (let i = 0; i < count; i++) {
    let span = document.createElement("span");
    span.innerText = chosen[Math.floor(Math.random() * chosen.length)];
    span.className = "particle";
    span.style.left = Math.floor(Math.random() * 100) + "vw";
    span.style.fontSize = (0.8 + Math.random() * 1.2) + "rem";
    span.style.animationDuration = (5 + Math.random() * 4) + "s";
    span.style.animationDelay = (Math.random() * 1.5) + "s";
    document.body.appendChild(span);
    setTimeout(() => span.remove(), lifetime);
  }
}

function startParticleShow(type, durationMs) {
  let end = Date.now() + durationMs;
  function tick() {
    if (Date.now() >= end) return;
    createParticles(type, 8, 8000);
    setTimeout(tick, 800);
  }
  tick();
}

// --- Initialization ---
document.addEventListener("DOMContentLoaded", function () {
  addNavigation();

  let savedTheme = localStorage.getItem("smileWaveTheme");
  if (savedTheme) applyTheme(savedTheme);

  // form handling
  let form = document.querySelector('form[action="preview.html"]');
  if (form) form.addEventListener("submit", handleFormSubmit);

  // preview page
  if (window.location.pathname.includes("preview.html")) {
    populatePreview();
  }

  // about page
  if (window.location.pathname.includes("about.html")) {
    let contactForm = document.getElementById("contactForm");
    if (contactForm) {
      contactForm.addEventListener("submit", function (e) {
        e.preventDefault();
        document.getElementById("contact-container").innerHTML =
          "<h3>Message Sent!</h3><p>Thanks for reaching out.</p>";
      });
    }
  }

  // profile page
  if (window.location.pathname.includes("profile.html")) {
    let savedName = localStorage.getItem("smileWaveUser");
    if (savedName)
      document.getElementById("display-username").innerText = savedName;
  }
});

// Clean up Blob URLs to avoid memory leaks when leaving preview
window.addEventListener("beforeunload", function () {
  try {
    (window.__smileWaveUrls || []).forEach((u) => URL.revokeObjectURL(u));
  } catch (e) {}
});
