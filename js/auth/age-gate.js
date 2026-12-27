// CanvArt copy. Age band gate, 16 plus, guardian under 18.
const ENDPOINT =
  "https://bujgkxwnskdewpaxmupa.supabase.co/functions/v1/age-consent";
const BAND_KEY = "scybud_age_band";
const PENDING_KEY = "canvart_age_consent_pending";

// Dialog carries its own styles, works on every page.
function ageGateStyles() {
  if (document.getElementById("ageGateStyles")) return;
  const style = document.createElement("style");
  style.id = "ageGateStyles";
  style.textContent = `
    .age-gate-overlay{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:1rem;background:rgb(0 0 0 / 0.55)}
    .age-gate-card{width:min(26rem,100%);padding:1.5rem;border-radius:var(--radius-lg,16px);background:var(--card-bg,#111);border:1px solid var(--border-primary,#333);color:var(--text-primary,#fff);font:inherit}
    .age-gate-card h2{margin:0 0 var(--space-sm,8px)}
    .age-gate-card p{color:var(--muted,#aaa)}
    .age-gate-card input{width:100%;box-sizing:border-box;padding:0.75rem 1rem;margin-bottom:0.5rem;border:1px solid var(--border-primary,#333);border-radius:var(--radius-md,12px);background:transparent;color:inherit;font:inherit}
    .age-gate-options{display:grid;gap:0.5rem;margin-top:1rem}
    .age-gate-options button{padding:0.75rem 1rem;border:1px solid var(--border-primary,#333);border-radius:var(--radius-md,12px);background:transparent;color:inherit;font:inherit;cursor:pointer}
    .age-gate-options button:hover{border-color:var(--primary,#358cff)}`;
  document.head.appendChild(style);
}

function storedBand() {
  try {
    const saved = JSON.parse(localStorage.getItem(BAND_KEY) || "null");
    if (!saved || !saved.band) return null;
    const days = (Date.now() - saved.at) / 86400000;
    // Re-ask so turning 13, 16 or 18 is never locked out.
    if (saved.band === "under_13" && days > 30) return null;
    if ((saved.band === "13_15" || saved.band === "16_17") && days > 365)
      return null;
    return saved.band;
  } catch {
    return null;
  }
}

function saveBand(band) {
  localStorage.setItem(BAND_KEY, JSON.stringify({ band, at: Date.now() }));
}

// Ask the age band once, neutral wording, no date of birth.
function askAgeBand() {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "age-gate-overlay";
    ageGateStyles();
    overlay.innerHTML = `
      <div class="age-gate-card" role="dialog" aria-modal="true" aria-label="Your age">
        <h2>How old are you?</h2>
        <p>We ask so we can follow the rules for younger users.</p>
        <div class="age-gate-options">
          <button type="button" data-band="under_13">Under 13</button>
          <button type="button" data-band="13_15">13 to 15</button>
          <button type="button" data-band="16_17">16 or 17</button>
          <button type="button" data-band="18_plus">18 or older</button>
        </div>
      </div>`;
    overlay.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-band]");
      if (!btn) return;
      saveBand(btn.dataset.band);
      overlay.remove();
      resolve(btn.dataset.band);
    });
    document.body.appendChild(overlay);
  });
}

// Ask for the guardian email.
function askGuardianEmail(needSubjectEmail = false) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "age-gate-overlay";
    ageGateStyles();
    overlay.innerHTML = `
      <div class="age-gate-card" role="dialog" aria-modal="true" aria-label="Parent or guardian consent">
        <h2>Parent or guardian consent</h2>
        <p>Because you are under 18, a parent or guardian must agree before your account is created. Enter their email and we will send them a confirmation link.</p>
        ${needSubjectEmail ? '<input type="email" id="ageSubjectEmail" placeholder="Your email" autocomplete="email">' : ""}
        <input type="email" id="ageGuardianEmail" placeholder="Parent or guardian email" autocomplete="email">
        <div class="age-gate-options">
          <button type="button" id="ageGuardianSend">Send confirmation email</button>
          <button type="button" id="ageGuardianCancel">Cancel</button>
        </div>
      </div>`;
    const close = (value) => {
      overlay.remove();
      resolve(value);
    };
    overlay.querySelector("#ageGuardianSend").addEventListener("click", () => {
      const guardian = overlay.querySelector("#ageGuardianEmail").value.trim();
      const subject = needSubjectEmail
        ? overlay.querySelector("#ageSubjectEmail").value.trim()
        : "";
      close(needSubjectEmail ? { guardian, subject } : guardian);
    });
    overlay
      .querySelector("#ageGuardianCancel")
      .addEventListener("click", () => close(""));
    document.body.appendChild(overlay);
    overlay.querySelector("#ageGuardianEmail").focus();
  });
}

async function post(body) {
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await res.json();
  } catch {
    return { error: "Network error." };
  }
}

// Only the consent id and purpose are stored, never an email.
function pendingRecord() {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
    if (!pending || !pending.id) {
      if (pending) localStorage.removeItem(PENDING_KEY);
      return null;
    }
    const clean = pending.purpose
      ? { id: pending.id, purpose: pending.purpose }
      : { id: pending.id };
    if (pending.email) localStorage.setItem(PENDING_KEY, JSON.stringify(clean));
    return clean;
  } catch {
    return null;
  }
}

// Returns "allowed", "blocked" or "waiting".
export async function checkAccountAge(email) {
  if (storedBand() === "18_plus") return "allowed";
  // Verified once on any Scybud product counts here too.
  const verified = await post({
    action: "confirmed",
    product: "loghue",
    purpose: "account",
    subjectEmail: email,
  });
  if (verified.confirmed) {
    if (verified.ageBand) saveBand(verified.ageBand);
    return "allowed";
  }
  const band = storedBand() || (await askAgeBand());
  if (band === "under_13") return "blocked";
  if (band === "18_plus") return "allowed";

  // Under 18: guardian must confirm first.
  const pending = pendingRecord();
  if (pending && (!pending.purpose || pending.purpose === "account")) {
    // Server matches the email, so another account cannot reuse this consent.
    const data = await post({
      action: "status",
      id: pending.id,
      subjectEmail: email,
    });
    if (data.status === "confirmed") {
      localStorage.removeItem(PENDING_KEY);
      return "allowed";
    }
    if (data.status === "pending") return "waiting";
    if (data.error && data.error !== "Not found.") return "failed";
    localStorage.removeItem(PENDING_KEY);
  }

  const guardianEmail = await askGuardianEmail();
  if (!guardianEmail) return "cancelled";
  if (!guardianEmail.includes("@")) return "invalid";
  if (guardianEmail.toLowerCase() === email.toLowerCase()) return "same";
  const data = await post({
    action: "request",
    product: "loghue",
    purpose: "account",
    ageBand: band,
    subjectEmail: email,
    guardianEmail,
  });
  if (!data.id) return "failed";
  localStorage.setItem(
    PENDING_KEY,
    JSON.stringify({ id: data.id, purpose: "account" }),
  );
  return "waiting";
}

// OAuth has no email yet, so guardian consent cannot start there.
export async function checkOAuthAge() {
  const band = storedBand() || (await askAgeBand());
  if (band === "under_13") return "blocked";
  if (band === "18_plus") return "allowed";
  return "waiting";
}

// Existing account at login. Confirmed consent on record passes.
export async function checkExistingAccount(email) {
  return checkAccountAge(email);
}

// Guardian under 16, blocked under 13, guests give their email.
export async function checkPurpose(product, purpose, email) {
  if (storedBand() === "18_plus") return "allowed";
  if (
    storedBand() === "16_17" &&
    purpose !== "canvart" &&
    purpose !== "paid" &&
    purpose !== "account"
  )
    return "allowed";
  if (email) {
    const verified = await post({
      action: "confirmed",
      product,
      purpose,
      subjectEmail: email,
    });
    if (verified.confirmed) {
      if (verified.ageBand) saveBand(verified.ageBand);
      return "allowed";
    }
  }
  const band = storedBand() || (await askAgeBand());
  if (band === "under_13") return "blocked";
  if (band === "18_plus") return "allowed";
  if (
    band === "16_17" &&
    purpose !== "canvart" &&
    purpose !== "paid" &&
    purpose !== "account"
  )
    return "allowed";

  let subjectEmail = email;
  const pending = pendingRecord();
  if (pending && pending.purpose === purpose) {
    const data = await post({ action: "status", id: pending.id, subjectEmail });
    if (data.status === "confirmed") {
      localStorage.removeItem(PENDING_KEY);
      return "allowed";
    }
    if (data.status === "pending") return "waiting";
    if (data.error && data.error !== "Not found.") return "failed";
    localStorage.removeItem(PENDING_KEY);
  }

  const answer = await askGuardianEmail(!subjectEmail);
  const guardianEmail = typeof answer === "string" ? answer : answer.guardian;
  if (!subjectEmail) subjectEmail = answer.subject;
  if (!guardianEmail && !subjectEmail) return "cancelled";
  if (!guardianEmail.includes("@") || !subjectEmail.includes("@"))
    return "invalid";
  if (guardianEmail.toLowerCase() === subjectEmail.toLowerCase()) return "same";
  const data = await post({
    action: "request",
    product,
    purpose,
    ageBand: band,
    subjectEmail,
    guardianEmail,
  });
  if (!data.id) return "failed";
  localStorage.setItem(PENDING_KEY, JSON.stringify({ id: data.id, purpose }));
  return "waiting";
}

export function checkScanHue(email) {
  return checkPurpose("scanhue", "scanhue", email);
}

// CanvArt: blocked under 16, guardian confirmation at 16 to 17.
export async function checkCanvArt(email) {
  if (storedBand() === "18_plus") return "allowed";
  const verified = await post({
    action: "confirmed",
    product: "canvart",
    purpose: "canvart",
    subjectEmail: email,
  });
  if (verified.confirmed) {
    if (verified.ageBand) saveBand(verified.ageBand);
    return "allowed";
  }
  const band = storedBand() || (await askAgeBand());
  if (band === "under_13" || band === "13_15") return "blocked";
  if (band === "18_plus") return "allowed";
  return checkPurpose("canvart", "canvart", email);
}

export function canvartAgeBand() {
  return storedBand();
}
