/* =====================================================================
   CivicEye – JavaScript for all four phases
   ---------------------------------------------------------------------
   Each phase has its own function (init1 … init4). The "router" at the
   bottom of this file calls the right one every time a phase is shown.
   The report is passed between phases using the browser's localStorage
   under the key "civicEyeReport".
   ===================================================================== */


/* ---------- PHASE 1: Home page (nothing to run) ---------- */
function init1() {

}


/* ---------- PHASE 2: "Tell us what you noticed" form ---------- */
function init2() {
  // Find the page elements we will work with
  const input       = document.querySelector('#photoInput'),
        preview     = document.querySelector('#preview'),
        prompt      = document.querySelector('#uploadPrompt'),
        change      = document.querySelector('#changePhoto'),
        form        = document.querySelector('#reportForm'),
        error       = document.querySelector('#error'),
        description = document.querySelector('#description'),
        counter     = document.querySelector('#counter');

  // The resized photo (stored as text) that will be saved with the report
  let compressedImage = '';

  // Shrinks the chosen photo (max 1200px wide/tall, JPEG) so it fits in browser storage
  function compress(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('The image could not be read.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('Please choose a valid image.'));
        image.onload = () => {
          // Work out the smaller size and draw the photo onto a canvas
          let scale = Math.min(1, 1200 / Math.max(image.width, image.height)),
              w = Math.round(image.width * scale),
              h = Math.round(image.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0, w, h);

          // Lower the JPEG quality step by step until the image is small enough
          let quality = .76,
              data = canvas.toDataURL('image/jpeg', quality);
          while (data.length > 850000 && quality > .35) {
            quality -= .1;
            data = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(data);
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // When a photo is chosen: shrink it, then show the preview instead of the upload prompt
  input.addEventListener('change', async () => {
    if (!input.files[0]) return;
    error.textContent = 'Optimizing image…';
    try {
      compressedImage = await compress(input.files[0]);
      preview.src = compressedImage;
      preview.style.display = 'block';
      prompt.style.display = 'none';
      change.style.display = 'inline-flex';
      error.textContent = '';
    } catch (e) {
      compressedImage = '';
      error.textContent = e.message;
    }
  });

  // "Change photo" button re-opens the file picker
  change.addEventListener('click', () => input.click());

  // Live character counter for the description box
  description.addEventListener('input', () => counter.textContent = `${description.value.length} / 500`);

  // "Use my location" button: fills the location field with GPS coordinates
  document.querySelector('#locate').addEventListener('click', () => {
    if (!navigator.geolocation) {
      error.textContent = 'Location is not supported in this browser.';
      return;
    }
    error.textContent = 'Finding your location…';
    navigator.geolocation.getCurrentPosition(
      p => {
        document.querySelector('#location').value = `Current location (${p.coords.latitude.toFixed(5)}, ${p.coords.longitude.toFixed(5)})`;
        error.textContent = '';
      },
      () => error.textContent = 'Could not get location. Please enter it manually.',
      { timeout: 10000 }
    );
  });

  // Submitting the form: build the report, save it, and go to the review page (phase 3)
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (!compressedImage) {
      error.textContent = 'Please wait for the photo to finish optimizing, or choose another photo.';
      return;
    }
    const now = new Date(),
          id = `CE-${now.getFullYear()}-${String(Date.now()).slice(-6)}`,   // e.g. CE-2026-123456
          report = {
            id,
            photo: compressedImage,
            category: document.querySelector('#category').value,
            location: document.querySelector('#location').value.trim(),
            description: description.value.trim(),
            submittedAt: now.toISOString(),
            status: 'Submitted'
          };
    try {
      localStorage.setItem('civicEyeReport', JSON.stringify(report));
      location.hash = '#/3';
    } catch (err) {
      error.textContent = 'This photo is still too large for browser storage. Please choose a smaller image.';
    }
  });
}


/* ---------- PHASE 3: "Everything looks right?" review page ---------- */
function init3() {
  // Load the saved report (if any)
  let report;
  try {
    report = JSON.parse(localStorage.getItem('civicEyeReport') || 'null');
  } catch (e) {}

  // Only show the review if a complete report exists; otherwise the "No report" message stays visible
  if (report && report.photo && report.category && report.location && report.description) {
    document.querySelector('#content').hidden = false;
    document.querySelector('#empty').hidden = true;

    // Fill the page with the report details
    document.querySelector('#photo').src = report.photo;
    document.querySelector('#category').textContent = report.category;
    document.querySelector('#location').textContent = report.location;
    document.querySelector('#description').textContent = report.description;
    document.querySelector('#summary').textContent = `${report.category} reported at ${report.location}.`;

    // "Submit report" button: mark the report as confirmed and go to phase 4
    document.querySelector('#submit').onclick = () => {
      report.status = 'Submitted';
      report.confirmedAt = new Date().toISOString();
      localStorage.setItem('civicEyeReport', JSON.stringify(report));
      window.location.hash = '#/4';
    };
  }
}


/* ---------- PHASE 4: "Thank you" confirmation page ---------- */
function init4() {
  // Load the saved report (if any)
  let report;
  try {
    report = JSON.parse(localStorage.getItem('civicEyeReport') || 'null');
  } catch (e) {}

  // Only show the confirmation if a report exists; otherwise the "No submitted report" message stays visible
  if (report && report.photo) {
    document.querySelector('#content').hidden = false;
    document.querySelector('#empty').hidden = true;

    // Fill the page with the report details
    document.querySelector('#photo').src = report.photo;
    document.querySelector('#id').textContent = report.id;
    document.querySelector('#category').textContent = report.category;
    document.querySelector('#location').textContent = report.location;
    document.querySelector('#description').textContent = report.description;
    document.querySelector('#submitted').textContent =
      `Submitted ${new Date(report.confirmedAt || report.submittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;

    // "Copy" button: copies the complaint number to the clipboard
    const copyButton = document.querySelector('#copy');
    copyButton.onclick = async () => {
      try {
        await navigator.clipboard.writeText(report.id);
        copyButton.textContent = 'Copied';
      } catch (e) {
        copyButton.textContent = 'Copy failed';
      }
      setTimeout(() => copyButton.textContent = 'Copy', 1600);   // reset the label after 1.6s
    };
  }
}


/* =====================================================================
   ROUTER – shows one phase at a time, based on the address (#/1 … #/4)
   ===================================================================== */
const inits = { 1: init1, 2: init2, 3: init3, 4: init4 };
let current = 0;   // which phase is on screen (0 = none yet)

function render() {
  // Read the phase number from the address, e.g. "#/3" → 3
  const m = location.hash.match(/^#\/([1-4])(?:\?.*)?$/);
  let n;
  if (m) n = +m[1];                // a valid phase address
  else if (current) return;        // other "#" links (like #how, #about) just scroll the page
  else n = 1;                      // first visit → show the home page

  // Put a fresh copy of that phase's HTML on screen, then run its script
  const tpl = document.getElementById('tpl-' + n),
        app = document.getElementById('app');
  app.innerHTML = '';
  app.appendChild(tpl.content.cloneNode(true));
  document.title = tpl.dataset.title;
  current = n;
  window.scrollTo(0, 0);
  inits[n]();

  // If the address was a plain "#section" link, scroll to that section
  const id = location.hash.slice(1),
        el = id && document.getElementById(id);
  if (el && !m) el.scrollIntoView();
}

window.addEventListener('hashchange', render);   // run when the address changes…
render();                                        // …and once when the site first opens
