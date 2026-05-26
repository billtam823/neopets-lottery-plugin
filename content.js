'use strict';

// ── State ─────────────────────────────────────────────────────────────────────

let stopped   = false;
let buyTimer  = null;
let isBuying  = false;  // guard against concurrent buyNext() calls

// ── Message listener ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.action === 'startAutoBuy') {
    stopped = false;
    if (buyTimer) { clearTimeout(buyTimer); buyTimer = null; }
    buyNext();
    sendResponse({ ok: true });
  } else if (msg.action === 'stopAutoBuy') {
    stopped = true;
    if (buyTimer) { clearTimeout(buyTimer); buyTimer = null; }
    sendResponse({ ok: true });
  }
  return true;
});

// On every page load, resume an in-progress auto-buy session.
// Reset any ticket stuck at 'buying' (interrupted by a previous reload) back
// to 'pending' so it gets retried, then schedule the next buy.
chrome.storage.local.get(['autoBuyActive', 'nextBuyAt', 'tickets'], async data => {
  if (!data.autoBuyActive || stopped) return;

  const tickets = data.tickets || [];
  // 'buying' means the page reloaded mid-purchase — reset to pending so it retries
  const stuckIdx = tickets.findIndex(t => t.status === 'buying');
  if (stuckIdx !== -1) {
    tickets[stuckIdx].status = 'pending';
    await setStorage({ tickets });
  }


  const waitMs = Math.max(0, (data.nextBuyAt || 0) - Date.now());
  buyTimer = setTimeout(buyNext, waitMs);
});

// ── Core buy loop ─────────────────────────────────────────────────────────────

async function buyNext() {
  if (stopped || isBuying) return;
  isBuying = true;
  try {
    await _buyNext();
  } finally {
    isBuying = false;
  }
}

async function _buyNext() {
  if (stopped) return;

  const data = await getStorage(['tickets', 'settings', 'autoBuyActive']);
  if (!data.autoBuyActive) return;

  const tickets    = data.tickets || [];
  const minSecs    = (data.settings && data.settings.intervalMin) || 3;
  const maxSecs    = (data.settings && data.settings.intervalMax) || 7;
  const intervalMs = (Math.floor(Math.random() * (maxSecs - minSecs + 1)) + minSecs) * 1000;
  const pendingIdx = tickets.findIndex(t => t.status === 'pending');

  if (pendingIdx === -1) {
    // All tickets processed
    await setStorage({ autoBuyActive: false });
    chrome.runtime.sendMessage({ action: 'allDone' }).catch(() => {});
    return;
  }

  // Mark current ticket as buying
  tickets[pendingIdx].status = 'buying';
  await setStorage({ tickets });

  // Find the lottery form's CSRF token
  const csrfInput = document.querySelector("input[name='_ref_ck']");
  if (!csrfInput) {
    tickets[pendingIdx].status = 'failed';
    await setStorage({ tickets, autoBuyActive: false, lastError: 'Lottery form not found on page.' });
    chrome.runtime.sendMessage({
      action:  'ticketResult',
      index:   pendingIdx,
      status:  'failed',
      stopped: true,
    }).catch(() => {});
    return;
  }

  const numbers   = tickets[pendingIdx].numbers;
  const csrfToken = csrfInput.value;

  // POST to the lottery processing endpoint (same-origin fetch; cookies included automatically)
  const postUrl = new URL('process_lottery.phtml', window.location.href).href;
  let success = false;
  let failReason = '';

  try {
    const body = new URLSearchParams({
      '_ref_ck': csrfToken,
      one:   String(numbers[0]),
      two:   String(numbers[1]),
      three: String(numbers[2]),
      four:  String(numbers[3]),
      five:  String(numbers[4]),
      six:   String(numbers[5]),
    });

    const response = await fetch(postUrl, {
      method:      'POST',
      headers:     { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:        body.toString(),
      credentials: 'include',
    });

    // If the server redirected back to the lottery page that counts as success
    if (response.ok && response.url && !response.url.includes('process_lottery')) {
      success = true;
    } else {
      const html = await response.text();
      const result = parseSuccess(html, numbers);
      success    = result.success;
      failReason = result.reason;
    }
  } catch (err) {
    success    = false;
    failReason = `Network error: ${err.message}`;
  }

  if (!success) {
    tickets[pendingIdx].status = 'failed';
    await setStorage({ tickets, autoBuyActive: false, lastError: failReason });
    chrome.runtime.sendMessage({
      action:  'ticketResult',
      index:   pendingIdx,
      status:  'failed',
      stopped: true,
    }).catch(() => {});
    return;
  }

  tickets[pendingIdx].status = 'bought';
  await setStorage({ tickets });

  chrome.runtime.sendMessage({
    action: 'ticketResult',
    index:  pendingIdx,
    status: 'bought',
  }).catch(() => {});

  if (stopped) return;

  // Store when the next buy should happen, then reload immediately so the
  // Neopets page shows the purchased ticket right away and gets a fresh CSRF token.
  await setStorage({ nextBuyAt: Date.now() + intervalMs });
  location.reload();
}

// ── Success detection ─────────────────────────────────────────────────────────

function parseSuccess(html, numbers) {
  // Parse the response as a document so we can read Neopets' error page structure
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // Neopets error pages use <div class="errorMessage"> — extract the message directly
  const errorEl = doc.querySelector('div.errorMessage');
  if (errorEl) {
    // Remove the bold "Error: " prefix if present
    const bold = errorEl.querySelector('b');
    if (bold) bold.remove();
    const reason = errorEl.textContent.trim();
    return { success: false, reason: reason || 'Neopets returned an error.' };
  }

  // Positive confirmation: ticket numbers appear in the response ticket list
  const sorted = [...numbers].sort((a, b) => a - b);
  if (html.includes(sorted.join(' '))) return { success: true, reason: '' };
  if (html.includes(numbers.join(' '))) return { success: true, reason: '' };

  // Fallback: no error element and no number confirmation — assume success
  const lower = html.toLowerCase();
  if (lower.includes('error')) return { success: false, reason: 'Server returned an error.' };
  return { success: true, reason: '' };
}

// ── Utilities ─────────────────────────────────────────────────────────────────

function getStorage(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}

function setStorage(data) {
  return new Promise(resolve => chrome.storage.local.set(data, resolve));
}
