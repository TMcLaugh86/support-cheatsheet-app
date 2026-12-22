/* Support Cheatsheet v1.2.0 — Offline-First Accessible UI Logic (DOM-only, Strict CSP) */
(function () {
  'use strict';

  const DATA = window.CHEATSHEET_DATA;
  const STORAGE_KEY = 'support_cheatsheet_state_v1';

  const state = {
    tab: 'triage',
    subFilter: 'all',
    osFilter: 'all',
    query: '',
    bookmarksOnly: false,
    bookmarks: [],
    theme: 'dark',
    triageChecks: {},
    readableFont: false,
    fontScale: 1,
    escalateTemplate: 'l1_to_l2',
    escalateDraft: {
      ticketId: '',
      priority: 'P2',
      category: 'Network/DNS',
      scope: 'Single user',
      userReported: '',
      observedState: '',
      blastRadius: '',
      proof1: '',
      proof2: '',
      proof3: '',
      ruledOut: '',
      whyEscalate: '',
      requestedAct: '',
      userComms: ''
    },
    speechSupported: false,
    secureContext: false,
    persisted: false
  };

  let toastTimer = null;

  // ---------- Safe DOM Helpers ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.add('hidden');
    }, 2400);
  }

  // ---------- Persistence ----------
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.bookmarks)) state.bookmarks = parsed.bookmarks;
      if (parsed.theme === 'dark' || parsed.theme === 'light' || parsed.theme === 'contrast') {
        state.theme = parsed.theme;
      } else if (parsed.highContrast === true) {
        state.theme = 'contrast';
      }
      if (parsed.triageChecks && typeof parsed.triageChecks === 'object') {
        state.triageChecks = parsed.triageChecks;
      }
      if (typeof parsed.readableFont === 'boolean') state.readableFont = parsed.readableFont;
      if (typeof parsed.fontScale === 'number' && parsed.fontScale >= 0.85 && parsed.fontScale <= 1.45) {
        state.fontScale = parsed.fontScale;
      }
      if (parsed.escalateDraft && typeof parsed.escalateDraft === 'object') {
        Object.keys(state.escalateDraft).forEach(function (k) {
          if (typeof parsed.escalateDraft[k] === 'string') {
            state.escalateDraft[k] = parsed.escalateDraft[k];
          }
        });
      }
    } catch (_) {
      // Safe default on corrupt storage
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        bookmarks: state.bookmarks,
        theme: state.theme,
        triageChecks: state.triageChecks,
        readableFont: state.readableFont,
        fontScale: state.fontScale,
        escalateDraft: state.escalateDraft
      }));
    } catch (_) {
      showToast('Local storage full — export backup');
    }
  }

  // ---------- Clipboard (Android Native Bridge -> Clipboard API -> Safe Fallback) ----------
  function copyText(text, label) {
    const str = String(text || '');
    if (!str) return;
    if (window.AndroidBridge && typeof window.AndroidBridge.copyText === 'function') {
      try {
        window.AndroidBridge.copyText(str);
        showToast((label || 'Copied') + ' to clipboard');
        return;
      } catch (_) {
        // Fall through
      }
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(str).then(function () {
        showToast((label || 'Copied') + ' to clipboard');
      }).catch(function () {
        fallbackCopy(str, label);
      });
    } else {
      fallbackCopy(str, label);
    }
  }

  function fallbackCopy(str, label) {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast((label || 'Copied') + ' to clipboard');
    } catch (_) {
      showToast('Select text manually to copy');
    }
    document.body.removeChild(ta);
  }

  // ---------- Read Aloud (Gated by speechSynthesis check) ----------
  function speakText(text) {
    if (!state.speechSupported) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.0;
      window.speechSynthesis.speak(u);
      showToast('Reading aloud — tap again to stop');
    } catch (_) {
      showToast('Read aloud unavailable');
    }
  }

  // ---------- 3-Gate Boot Check (@frontend-build-team) ----------
  async function runBootGates() {
    const badge = document.getElementById('storage-badge');
    const summary = document.getElementById('boot-gates-status');

    // Gate A: Storage persistence
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      try {
        state.persisted = await navigator.storage.persist();
      } catch (_) {
        state.persisted = false;
      }
    }
    if (!state.persisted) {
      badge.textContent = 'Temporary Cache — Export Backup';
      badge.classList.remove('hidden');
    }

    // Gate B: speechSynthesis capability
    state.speechSupported = ('speechSynthesis' in window) && typeof SpeechSynthesisUtterance === 'function';

    // Gate C: WebCrypto & Secure Context
    state.secureContext = Boolean(window.crypto && window.crypto.subtle && window.isSecureContext);

    summary.textContent =
      'Boot Gates: Storage=' + (state.persisted ? 'Persistent' : 'Temp Cache') +
      ' | Speech=' + (state.speechSupported ? 'Ready' : 'Off') +
      ' | SecureContext=' + (state.secureContext ? 'Yes' : 'Fallback');
  }

  // ---------- Reusable UI Components ----------
  function makeCommandBlock(label, cmd, note) {
    const box = el('div', 'cmd-block');
    const hdr = el('div', 'cmd-header');
    hdr.appendChild(el('span', '', label));
    const btn = el('button', 'copy-btn', 'Copy');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Copy command: ' + label);
    btn.addEventListener('click', function () {
      copyText(cmd, 'Command copied');
    });
    hdr.appendChild(btn);
    box.appendChild(hdr);
    box.appendChild(el('pre', 'cmd-pre', cmd));
    if (note) {
      box.appendChild(el('div', 'cmd-note', note));
    }
    return box;
  }

  function toggleBookmark(id) {
    const idx = state.bookmarks.indexOf(id);
    if (idx >= 0) {
      state.bookmarks.splice(idx, 1);
      showToast('Removed bookmark');
    } else {
      state.bookmarks.push(id);
      showToast('Saved to bookmarks');
    }
    saveState();
    updateBookmarkBadge();
    render();
  }

  function updateBookmarkBadge() {
    document.getElementById('bookmark-count').textContent = String(state.bookmarks.length);
  }

  function makeCardActions(id, speakSummary) {
    const wrap = el('div', 'card-actions');
    if (state.speechSupported && speakSummary) {
      const spk = el('button', 'mini-btn', 'Read');
      spk.type = 'button';
      spk.setAttribute('aria-label', 'Read card aloud');
      spk.addEventListener('click', function () {
        if (window.speechSynthesis.speaking) {
          window.speechSynthesis.cancel();
          showToast('Stopped reading');
        } else {
          speakText(speakSummary);
        }
      });
      wrap.appendChild(spk);
    }
    const isSaved = state.bookmarks.indexOf(id) >= 0;
    const star = el('button', 'mini-btn' + (isSaved ? ' saved' : ''), isSaved ? '★' : '☆');
    star.type = 'button';
    star.setAttribute('aria-pressed', String(isSaved));
    star.setAttribute('aria-label', isSaved ? 'Remove bookmark' : 'Bookmark item');
    star.addEventListener('click', function () {
      toggleBookmark(id);
    });
    wrap.appendChild(star);
    return wrap;
  }

  function matchesQuery(text) {
    if (!state.query) return true;
    const tokens = state.query.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = text.toLowerCase();
    return tokens.every(function (t) { return hay.indexOf(t) >= 0; });
  }

  function matchesOS(osList) {
    if (state.osFilter === 'all') return true;
    if (!osList || !osList.length) return true;
    return osList.indexOf(state.osFilter) >= 0;
  }

  // ---------- Views ----------
  function renderTriage(container) {
    const stack = el('div', 'card-stack');
    let shown = 0;

    // 1. Golden 5-Minute Triage Loop
    const loopCard = el('article', 'card');
    const lh = el('div', 'card-head');
    const lt = el('div');
    lt.appendChild(el('h2', 'card-title', '5-Minute Golden Rule Triage Loop'));
    const ltags = el('div', 'tag-row');
    ltags.appendChild(el('span', 'pill pill-green', 'First Response'));
    ltags.appendChild(el('span', 'pill pill-sky', 'Linux & Windows'));
    lt.appendChild(ltags);
    lh.appendChild(lt);
    loopCard.appendChild(lh);

    let loopMatches = 0;
    DATA.goldenLoop.forEach(function (row) {
      const hay = row.step + ' ' + row.objective + ' ' + row.linux + ' ' + row.windows;
      if (!matchesQuery(hay)) return;
      loopMatches++;
      const stepWrap = el('div', 'decoder-row');
      stepWrap.appendChild(el('div', 'decoder-cause', row.step + ' — ' + row.objective));
      if (state.osFilter === 'all' || state.osFilter === 'linux') {
        stepWrap.appendChild(makeCommandBlock('Linux', row.linux));
      }
      if (state.osFilter === 'all' || state.osFilter === 'windows') {
        stepWrap.appendChild(makeCommandBlock('Windows', row.windows));
      }
      loopCard.appendChild(stepWrap);
    });
    if (loopMatches > 0 && !state.bookmarksOnly) {
      stack.appendChild(loopCard);
      shown += loopMatches;
    }

    // 2. Top 5 Masquerade Traps
    const trapsCard = el('article', 'card');
    const th = el('div', 'card-head');
    const tt = el('div');
    tt.appendChild(el('h2', 'card-title', 'Top 5 Linux & Cloud "Masquerade" Traps'));
    tt.appendChild(el('span', 'pill pill-pink', '10-Second CLI Tells'));
    th.appendChild(tt);
    trapsCard.appendChild(th);

    let trapMatches = 0;
    DATA.masqueradeTraps.forEach(function (trap) {
      const hay = trap.looksLike + ' ' + trap.actuallyIs + ' ' + trap.cliTell + ' ' + trap.note;
      if (!matchesQuery(hay)) return;
      trapMatches++;
      const row = el('div', 'decoder-row');
      row.appendChild(el('div', 'decoder-ticket', 'Looks like: ' + trap.looksLike));
      row.appendChild(el('div', 'decoder-cause', 'Actually is: ' + trap.actuallyIs));
      row.appendChild(makeCommandBlock('10-Second Tell', trap.cliTell, trap.note));
      trapsCard.appendChild(row);
    });
    if (trapMatches > 0 && !state.bookmarksOnly) {
      stack.appendChild(trapsCard);
      shown += trapMatches;
    }

    // 3. Golden Rules + Read-Only Snapshot
    const rulesCard = el('article', 'card');
    rulesCard.appendChild(el('h2', 'card-title', 'Section 0: Golden Triage Rules & Read-Only Snapshot'));
    const ul = el('ul', 'bullet-list');
    let ruleMatches = 0;
    DATA.goldenRules.forEach(function (r) {
      if (!matchesQuery(r.title + ' ' + r.detail)) return;
      ruleMatches++;
      const li = el('li');
      const strong = el('strong', '', r.title + ': ');
      li.appendChild(strong);
      li.appendChild(document.createTextNode(r.detail));
      ul.appendChild(li);
    });
    if (ruleMatches > 0) rulesCard.appendChild(ul);

    let snapMatches = 0;
    DATA.readOnlySnapshot.forEach(function (s) {
      if (!matchesQuery(s.objective + ' ' + s.command + ' ' + (s.proves || ''))) return;
      snapMatches++;
      rulesCard.appendChild(makeCommandBlock(s.objective, s.command, s.proves));
    });
    if ((ruleMatches > 0 || snapMatches > 0) && !state.bookmarksOnly) {
      stack.appendChild(rulesCard);
      shown += ruleMatches + snapMatches;
    }

    // 4. Severity Matrix (P1-P4)
    const slaCard = el('article', 'card');
    slaCard.appendChild(el('h2', 'card-title', 'Incident Severity & SLA Matrix'));
    const slaGrid = el('div', 'sla-grid');
    let slaMatches = 0;
    DATA.severityMatrix.forEach(function (s) {
      if (!matchesQuery(s.level + ' ' + s.definition + ' ' + s.response + ' ' + s.cadence)) return;
      slaMatches++;
      const sc = el('div', 'sla-card');
      const pillClass = s.level === 'P1' ? 'pill-danger' : (s.level === 'P2' ? 'pill-amber' : (s.level === 'P3' ? 'pill-sky' : 'pill-green'));
      sc.appendChild(el('span', 'pill ' + pillClass, s.level + ' • Target ' + s.response));
      sc.appendChild(el('p', 'symptom-text', s.definition));
      sc.appendChild(el('div', 'decoder-tell', 'Updates: ' + s.cadence));
      slaGrid.appendChild(sc);
    });
    if (slaMatches > 0 && !state.bookmarksOnly) {
      slaCard.appendChild(slaGrid);
      stack.appendChild(slaCard);
      shown += slaMatches;
    }

    // 5. A1 Persistent Interactive Triage Checklists
    const checklists = Array.isArray(DATA.triageChecklists) ? DATA.triageChecklists : [];
    if (checklists.length > 0 && !state.bookmarksOnly) {
      const chkCard = el('article', 'card');
      const chHead = el('div', 'card-head');
      const chLeft = el('div');
      chLeft.appendChild(el('h2', 'card-title', 'A1 Escalation & Gate Checklists (Auto-Saved)'));
      chLeft.appendChild(el('span', 'pill pill-purple', 'Tap to Tick Off'));
      chHead.appendChild(chLeft);
      const resetInline = el('button', 'mini-btn', 'Reset');
      resetInline.type = 'button';
      resetInline.setAttribute('aria-label', 'Reset triage checklists');
      resetInline.addEventListener('click', function () {
        state.triageChecks = {};
        saveState();
        showToast('Triage checklists cleared');
        render();
      });
      chHead.appendChild(resetInline);
      chkCard.appendChild(chHead);

      let chkMatches = 0;
      checklists.forEach(function (grp) {
        const matchingItems = grp.items.filter(function (it) {
          return matchesQuery(grp.title + ' ' + it.lead + ' ' + it.text);
        });
        if (!matchingItems.length) return;
        chkCard.appendChild(el('h3', 'checklist-group-title ' + (grp.accent || ''), grp.title));
        matchingItems.forEach(function (it) {
          chkMatches++;
          const isChecked = Boolean(state.triageChecks[it.id]);
          const row = el('label', 'audit-item' + (isChecked ? ' checked' : ''));
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = isChecked;
          cb.addEventListener('change', function () {
            state.triageChecks[it.id] = cb.checked;
            row.classList.toggle('checked', cb.checked);
            saveState();
          });
          const txtWrap = el('span');
          txtWrap.appendChild(el('strong', '', it.lead + ' '));
          txtWrap.appendChild(document.createTextNode(it.text));
          row.appendChild(cb);
          row.appendChild(txtWrap);
          chkCard.appendChild(row);
        });
      });

      if (chkMatches > 0) {
        stack.appendChild(chkCard);
        shown += chkMatches;
      }
    }

    container.appendChild(stack);
    return shown;
  }

  function renderSubTabs(container, categories) {
    const bar = el('div', 'sub-tabs');
    bar.setAttribute('role', 'tablist');
    const allCats = ['all'].concat(categories);
    allCats.forEach(function (cat) {
      const btn = el('button', 'sub-tab' + (state.subFilter === cat ? ' active' : ''), cat === 'all' ? 'All Categories' : cat);
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(state.subFilter === cat));
      btn.addEventListener('click', function () {
        state.subFilter = cat;
        render();
      });
      bar.appendChild(btn);
    });
    container.appendChild(bar);
  }

  function renderPlaybooks(container) {
    const cats = Array.from(new Set(DATA.playbooks.map(function (p) { return p.category; })));
    renderSubTabs(container, cats);

    const stack = el('div', 'card-stack');
    let shown = 0;

    DATA.playbooks.forEach(function (pb) {
      if (state.subFilter !== 'all' && pb.category !== state.subFilter) return;
      if (!matchesOS(pb.os)) return;
      if (state.bookmarksOnly && state.bookmarks.indexOf(pb.id) < 0) return;

      const allText = [pb.code, pb.category, pb.title, pb.symptom]
        .concat(pb.triage.map(function (c) { return c.label + ' ' + c.cmd + ' ' + (c.note || ''); }))
        .concat(pb.fix.map(function (c) { return c.label + ' ' + c.cmd + ' ' + (c.note || ''); }))
        .concat(pb.verify.map(function (c) { return c.label + ' ' + c.cmd + ' ' + (c.note || ''); }))
        .join(' ');
      if (!matchesQuery(allText)) return;

      shown++;
      const card = el('article', 'card');
      const head = el('div', 'card-head');
      const left = el('div');
      left.appendChild(el('h2', 'card-title', 'Issue ' + pb.code + ': ' + pb.title));
      const tags = el('div', 'tag-row');
      tags.appendChild(el('span', 'pill pill-purple', pb.category));
      pb.os.forEach(function (o) {
        tags.appendChild(el('span', 'pill ' + (o === 'linux' ? 'pill-green' : 'pill-sky'), o));
      });
      left.appendChild(tags);
      head.appendChild(left);
      head.appendChild(makeCardActions(pb.id, pb.title + '. Symptom: ' + pb.symptom));
      card.appendChild(head);

      card.appendChild(el('p', 'symptom-text', pb.symptom));

      card.appendChild(el('h3', 'step-heading', 'Step 1 — Triage & Investigate'));
      pb.triage.forEach(function (c) {
        if (state.osFilter !== 'all' && c.os !== state.osFilter) return;
        card.appendChild(makeCommandBlock(c.label, c.cmd, c.note));
      });

      card.appendChild(el('h3', 'step-heading warn', 'Step 2 — Resolution (Fix)'));
      pb.fix.forEach(function (c) {
        if (state.osFilter !== 'all' && c.os !== state.osFilter) return;
        card.appendChild(makeCommandBlock(c.label, c.cmd, c.note));
      });

      card.appendChild(el('h3', 'step-heading verify', 'Step 3 — Verify & Prevent'));
      pb.verify.forEach(function (c) {
        if (state.osFilter !== 'all' && c.os !== state.osFilter) return;
        card.appendChild(makeCommandBlock(c.label, c.cmd, c.note));
      });

      stack.appendChild(card);
    });

    container.appendChild(stack);
    return shown;
  }

  function renderDecisions(container) {
    const sections = Array.from(new Set(DATA.decisionTrees.map(function (d) { return d.section; })));
    renderSubTabs(container, sections);

    const stack = el('div', 'card-stack');
    let shown = 0;

    DATA.decisionTrees.forEach(function (dt) {
      if (state.subFilter !== 'all' && dt.section !== state.subFilter) return;
      if (!matchesOS(dt.os)) return;
      if (state.bookmarksOnly && state.bookmarks.indexOf(dt.id) < 0) return;

      const hay = [dt.section, dt.ifTitle, dt.triage, dt.blast, dt.fix, dt.verify, dt.rollback].join(' ');
      if (!matchesQuery(hay)) return;

      shown++;
      const card = el('article', 'card');
      const head = el('div', 'card-head');
      const left = el('div');
      left.appendChild(el('h2', 'card-title', dt.ifTitle));
      const tags = el('div', 'tag-row');
      tags.appendChild(el('span', 'pill ' + (dt.section === 'Stack Runbooks' ? 'pill-pink' : 'pill-purple'), dt.section));
      dt.os.forEach(function (o) {
        tags.appendChild(el('span', 'pill ' + (o === 'linux' ? 'pill-green' : 'pill-sky'), o));
      });
      left.appendChild(tags);
      head.appendChild(left);
      head.appendChild(makeCardActions(dt.id, dt.ifTitle + '. Blast radius: ' + dt.blast));
      card.appendChild(head);

      card.appendChild(el('div', 'blast-banner', 'Blast Radius: ' + dt.blast));
      card.appendChild(el('h3', 'step-heading', '1. Read-Only Diagnostics'));
      card.appendChild(makeCommandBlock('Triage', dt.triage));

      card.appendChild(el('h3', 'step-heading warn', '2. Resolution (Fix)'));
      card.appendChild(makeCommandBlock('Fix', dt.fix));

      card.appendChild(el('h3', 'step-heading verify', '3. Verify'));
      card.appendChild(makeCommandBlock('Verify', dt.verify));

      card.appendChild(el('h3', 'step-heading rollback', 'Rollback'));
      card.appendChild(makeCommandBlock('Rollback', dt.rollback));

      stack.appendChild(card);
    });

    container.appendChild(stack);
    return shown;
  }

  function renderDecoder(container) {
    const tiers = Array.from(new Set(DATA.symptomDecoders.map(function (s) { return s.tier; })));
    renderSubTabs(container, tiers);

    const stack = el('div', 'card-stack');
    let shown = 0;

    DATA.symptomDecoders.forEach(function (sd) {
      if (state.subFilter !== 'all' && sd.tier !== state.subFilter) return;
      if (state.bookmarksOnly && state.bookmarks.indexOf(sd.id) < 0) return;

      const hay = [sd.tier, sd.domain]
        .concat(sd.rows.map(function (r) { return r.cause + ' ' + r.ticket + ' ' + r.tell; }))
        .concat(sd.questions)
        .concat(sd.cli.map(function (c) { return c.os + ' ' + c.cmd + ' ' + c.desc; }))
        .concat(sd.escalate)
        .join(' ');
      if (!matchesQuery(hay)) return;

      shown++;
      const card = el('article', 'card');
      const head = el('div', 'card-head');
      const left = el('div');
      left.appendChild(el('h2', 'card-title', sd.domain));
      const tags = el('div', 'tag-row');
      tags.appendChild(el('span', 'pill ' + (sd.tier === '2nd Line Deep-Dive' ? 'pill-pink' : 'pill-green'), sd.tier));
      left.appendChild(tags);
      head.appendChild(left);
      head.appendChild(makeCardActions(sd.id, sd.domain));
      card.appendChild(head);

      card.appendChild(el('h3', 'step-heading', 'Symptom -> Root Cause -> Masquerade Tell'));
      sd.rows.forEach(function (r) {
        const box = el('div', 'decoder-row');
        box.appendChild(el('div', 'decoder-ticket', 'Ticket: ' + r.ticket));
        box.appendChild(el('div', 'decoder-cause', 'Root Cause: ' + r.cause));
        box.appendChild(el('div', 'decoder-tell', 'Tell: ' + r.tell));
        card.appendChild(box);
      });

      if (sd.questions && sd.questions.length) {
        card.appendChild(el('h3', 'step-heading verify', 'Questions to Ask'));
        const qList = el('ul', 'bullet-list');
        sd.questions.forEach(function (q) { qList.appendChild(el('li', '', q)); });
        card.appendChild(qList);
      }

      card.appendChild(el('h3', 'step-heading warn', 'Exact CLI Checks'));
      sd.cli.forEach(function (c) {
        if (state.osFilter !== 'all' && c.os !== state.osFilter) return;
        card.appendChild(makeCommandBlock(c.os.toUpperCase() + ' — ' + c.desc, c.cmd));
      });

      card.appendChild(el('h3', 'step-heading rollback', 'Escalate 1st -> 2nd Line When'));
      const eList = el('ul', 'bullet-list');
      sd.escalate.forEach(function (e) { eList.appendChild(el('li', '', e)); });
      card.appendChild(eList);

      stack.appendChild(card);
    });

    container.appendChild(stack);
    return shown;
  }

  function buildEscalationOutput() {
    const d = state.escalateDraft;
    const v = function (val, fallback) { return (val && val.trim()) ? val.trim() : fallback; };

    if (state.escalateTemplate === 'tier3') {
      return [
        '============================== TIER 3 ESCALATION TICKET ==============================',
        'INCIDENT ID:         ' + v(d.ticketId, 'INC-2026-XXXXX'),
        'PRIMARY SYMPTOM:     ' + v(d.userReported, '[Exact failure statement]'),
        'BLAST RADIUS:        ' + v(d.blastRadius, '[Single User / Host / Zone / Critical Path]'),
        'BUSINESS IMPACT:     ' + v(d.scope, '[Impact summary]'),
        '',
        '1. TRIAGE STEPS EXECUTED',
        '- Check 1 (Repro):   ' + v(d.proof1, '[Uptime / CPU / Mem / Disk]'),
        '- Check 2 (Check A): ' + v(d.proof2, '[Network / Port / Ping]'),
        '- Check 3 (Check B): ' + v(d.proof3, '[Log path / Event IDs]'),
        '',
        '2. EXACT COMMAND OUTPUTS ATTACHED',
        '- Observed State:    ' + v(d.observedState, '[Raw error / journalctl snippet]'),
        '',
        '3. ACTIONS TAKEN & ROLLBACK STATE',
        '- Ruled Out / Safe:  ' + v(d.ruledOut, '[Safe actions run + backups verified]'),
        '',
        '4. HYPOTHESIS & REQUIRED TIER 3 ACTION',
        '- Engineer Analysis: ' + v(d.whyEscalate, '[Suspected root cause]'),
        '- Requested Action:  ' + v(d.requestedAct, '[Required engineering fix]'),
        '======================================================================================'
      ].join('\n');
    }

    if (state.escalateTemplate === 'bundle6') {
      const utcNow = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
      return [
        '============================ INCIDENT ESCALATION BUNDLE ============================',
        '1. INCIDENT OVERVIEW',
        '   - Severity Level: ' + v(d.priority, 'P2'),
        '   - Impacted Service(s): ' + v(d.category, '[service-name]'),
        '   - Blast Radius / Scope: ' + v(d.blastRadius || d.scope, '[Affected users/hosts]'),
        '',
        '2. EXACT TIMELINE (UTC)',
        '   - Escalation Initiated: ' + utcNow,
        '',
        '3. SYMPTOM DESCRIPTION & OBSERVATIONS',
        '   - Reported: ' + v(d.userReported, '[Expected vs actual]'),
        '   - Observed: ' + v(d.observedState, '[Raw error / HTTP status]'),
        '',
        '4. READ-ONLY DIAGNOSTIC EVIDENCE COLLECTED',
        '   - Proof 1: ' + v(d.proof1, '[ss / ps / df output]'),
        '   - Proof 2: ' + v(d.proof2, '[journalctl / logs]'),
        '   - Proof 3: ' + v(d.proof3, '[isolated check]'),
        '',
        '5. ATTEMPTED MITIGATIONS & RESULTS',
        '   - Ruled Out / Mitigations: ' + v(d.ruledOut, '[Commands run & results]'),
        '',
        '6. HYPOTHESIS & RECOMMENDED NEXT ACTIONS',
        '   - Suspected Root Cause: ' + v(d.whyEscalate, '[Hypothesis]'),
        '   - Requested Action: ' + v(d.requestedAct, '[Pending decision/fix]'),
        '===================================================================================='
      ].join('\n');
    }

    // Default: 1st-to-2nd Line Escalation Handoff
    return [
      '=== 1ST-TO-2ND LINE ESCALATION HANDOFF ===',
      'Ticket ID:       ' + v(d.ticketId, '[INC/SR Number]'),
      'Priority / SLA:  ' + v(d.priority, '[P1/P2/P3/P4 | SLA Target]'),
      'Category:        ' + v(d.category, '[Identity/Auth | Network/DNS | Endpoint/OS | App/SaaS | Cloud/Email | Security]'),
      'Affected Scope:  ' + v(d.scope, '[Single user | Team/site | Multiple users]'),
      '',
      '1. SYMPTOM & IMPACT (What the user raised)',
      '- User reported:  ' + v(d.userReported, '["Exact quote or symptom in plain words"]'),
      '- Observed state: ' + v(d.observedState, '[Error code, HTTP status, UI message]'),
      '- Blast radius:   ' + v(d.blastRadius, '[Who/what is blocked; active workaround]'),
      '',
      '2. 3-PROOF TRIAGE EVIDENCE (What 1st line verified)',
      '- Proof 1 (Reproduced/Confirmed): ' + v(d.proof1, '[Where/how reproduced]'),
      '- Proof 2 (Isolated Check A):     ' + v(d.proof2, '[Command/check 1 -> exact result]'),
      '- Proof 3 (Isolated Check B):     ' + v(d.proof3, '[Command/check 2 -> exact result]'),
      '- Ruled out:      ' + v(d.ruledOut, '[Layers/causes tested and eliminated]'),
      '',
      '3. ESCALATION REASON & REQUEST',
      '- Why 2nd line:   ' + v(d.whyEscalate, '[Privileged access, firewall/IAM/DB change, time-box hit]'),
      '- Requested act:  ' + v(d.requestedAct, '[Exact diagnostic or fix needed]'),
      '- User comms:     ' + v(d.userComms, '[Last update sent + next callback expectation]'),
      '=========================================='
    ].join('\n');
  }

  function renderEscalate(container) {
    const stack = el('div', 'card-stack');

    // Interactive Ticket Builder Card
    const builder = el('article', 'card');
    builder.appendChild(el('h2', 'card-title', 'Interactive Escalation Ticket Builder'));
    builder.appendChild(el('p', 'symptom-text', 'Fill what you have on your phone, check the 3-point audit, and copy a clean handoff. Draft auto-saves offline.'));

    const tplTabs = el('div', 'sub-tabs');
    [
      { id: 'l1_to_l2', label: '1st -> 2nd Line' },
      { id: 'tier3', label: 'Tier 3 / Eng' },
      { id: 'bundle6', label: '6-Point Bundle' }
    ].forEach(function (t) {
      const btn = el('button', 'sub-tab' + (state.escalateTemplate === t.id ? ' active' : ''), t.label);
      btn.type = 'button';
      btn.addEventListener('click', function () {
        state.escalateTemplate = t.id;
        render();
      });
      tplTabs.appendChild(btn);
    });
    builder.appendChild(tplTabs);

    const previewPre = el('pre', 'cmd-pre', buildEscalationOutput());
    function refreshPreview() {
      previewPre.textContent = buildEscalationOutput();
      saveState();
    }

    function addField(key, label, placeholder, multiline) {
      const g = el('div', 'form-group');
      const id = 'esc-' + key;
      const lbl = el('label', 'form-label', label);
      lbl.setAttribute('for', id);
      g.appendChild(lbl);
      const input = document.createElement(multiline ? 'textarea' : 'input');
      input.id = id;
      input.className = multiline ? 'form-textarea' : 'form-input';
      if (!multiline) input.type = 'text';
      input.placeholder = placeholder;
      input.value = state.escalateDraft[key] || '';
      input.addEventListener('input', function () {
        state.escalateDraft[key] = input.value;
        refreshPreview();
      });
      g.appendChild(input);
      builder.appendChild(g);
    }

    addField('ticketId', 'Ticket ID', 'e.g. INC-2026-0412', false);
    addField('priority', 'Priority / SLA', 'e.g. P2 | Breach 16:30 UTC', false);
    addField('category', 'Category / Service', 'e.g. Network/DNS or auth-service', false);
    addField('scope', 'Affected Scope', 'e.g. Single user / 14 users at Manchester site', false);
    addField('userReported', 'User Reported Symptom', 'Exact quote or symptom in plain words', true);
    addField('observedState', 'Observed State / Error Code', 'e.g. HTTP 502 / EADDRINUSE / ERR_NAME_NOT_RESOLVED', true);
    addField('blastRadius', 'Blast Radius & Workaround', 'Who/what is blocked right now', false);
    addField('proof1', 'Proof 1 (Reproduced / Confirmed)', 'How reproduced + timestamp', false);
    addField('proof2', 'Proof 2 (Isolated Check A)', 'Command -> exact output', true);
    addField('proof3', 'Proof 3 (Isolated Check B)', 'Command -> exact output', true);
    addField('ruledOut', 'Ruled Out (Avoid Ping-Pong)', 'What layers/causes were tested and eliminated', false);
    addField('whyEscalate', 'Why 2nd / 3rd Line', 'Privileged access, firewall/IAM/DB change, or 5-min time-box', false);
    addField('requestedAct', 'Requested Action', 'Exact diagnostic or fix needed', false);
    addField('userComms', 'User Comms', 'Last update sent + next callback expectation', false);

    // Pre-Escalate Quick Audit Checkboxes
    builder.appendChild(el('h3', 'step-heading verify', 'Quick Audit Before Clicking "Escalate"'));
    DATA.escalationGuide.auditChecks.forEach(function (chk, idx) {
      const row = el('label', 'audit-item');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = 'audit-cb-' + idx;
      row.appendChild(cb);
      row.appendChild(el('span', '', chk));
      builder.appendChild(row);
    });

    // Live Preview + Copy / Clear buttons
    builder.appendChild(el('h3', 'step-heading', 'Live Copy-Paste Preview'));
    const previewBox = el('div', 'cmd-block');
    previewBox.appendChild(previewPre);
    builder.appendChild(previewBox);

    const actions = el('div', 'action-row');
    const copyBtn = el('button', 'ctrl-btn ctrl-accent', 'Copy Formatted Ticket');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', function () {
      copyText(buildEscalationOutput(), 'Ticket handoff copied');
    });
    const clearBtn = el('button', 'ctrl-btn', 'Clear Draft');
    clearBtn.type = 'button';
    clearBtn.addEventListener('click', function () {
      Object.keys(state.escalateDraft).forEach(function (k) {
        state.escalateDraft[k] = (k === 'priority') ? 'P2' : '';
      });
      saveState();
      showToast('Escalation draft cleared');
      render();
    });
    actions.appendChild(copyBtn);
    actions.appendChild(clearBtn);
    builder.appendChild(actions);
    stack.appendChild(builder);

    // 60-Second Fast-Track Bypass
    const ftCard = el('article', 'card');
    ftCard.appendChild(el('h2', 'card-title', '60-Second Fast-Track Bypass'));
    ftCard.appendChild(el('p', 'symptom-text', 'When NOT to fill every field so the 3-proof gate never delays urgent incidents:'));
    const ftList = el('ul', 'bullet-list');
    DATA.escalationGuide.fastTrack.forEach(function (f) {
      const li = el('li');
      li.appendChild(el('strong', '', f.title + ': '));
      li.appendChild(document.createTextNode(f.detail));
      ftList.appendChild(li);
    });
    ftCard.appendChild(ftList);
    stack.appendChild(ftCard);

    // Anti-Ping-Pong Bounce-Back Rulebook
    const bbCard = el('article', 'card');
    bbCard.appendChild(el('h2', 'card-title', 'Two-Way Bounce-Back Rulebook (Anti-Ping-Pong)'));
    bbCard.appendChild(el('h3', 'step-heading', 'Rules for 1st Line (Before Escalating)'));
    const r1 = el('ul', 'bullet-list');
    DATA.escalationGuide.rules1stLine.forEach(function (x) { r1.appendChild(el('li', '', x)); });
    bbCard.appendChild(r1);

    bbCard.appendChild(el('h3', 'step-heading warn', 'Rules for 2nd Line (Before Bouncing Back)'));
    const r2 = el('ul', 'bullet-list');
    DATA.escalationGuide.rules2ndLine.forEach(function (x) { r2.appendChild(el('li', '', x)); });
    bbCard.appendChild(r2);
    stack.appendChild(bbCard);

    container.appendChild(stack);
    return 3;
  }


  function countMatchesInPack(item) {
    if (!matchesOS(item.os)) return false;
    if (state.bookmarksOnly && state.bookmarks.indexOf(item.id) < 0) return false;
    const hay = [
      item.pack, item.category, item.title, item.symptom, item.masquerade || '',
      item.diagCmd, item.diagNote, item.blast, item.fixCmd,
      item.verifyCmd || '', item.rollbackCmd || '', item.verify, item.escalate, item.keywords || ''
    ].join(' ');
    return matchesQuery(hay);
  }

  function renderWorkPacks(container) {
    const list = Array.isArray(DATA.workPacks) ? DATA.workPacks : [];
    const packs = Array.from(new Set(list.map(function (w) { return w.pack; })));
    renderSubTabs(container, packs);

    const stack = el('div', 'card-stack');
    let shown = 0;

    list.forEach(function (wp) {
      if (state.subFilter !== 'all' && wp.pack !== state.subFilter) return;
      if (!countMatchesInPack(wp)) return;

      shown++;
      const card = el('article', 'card');
      const head = el('div', 'card-head');
      const left = el('div');
      left.appendChild(el('h2', 'card-title', wp.title));
      const tags = el('div', 'tag-row');

      const packClass = wp.pack === 'Windows & M365' ? 'pill-sky'
        : (wp.pack === 'GCP & GCS' || wp.pack === 'A4: Linux & Bash' ? 'pill-green'
        : (wp.pack === 'AWS' || wp.pack === 'A3: Net & TLS' ? 'pill-amber'
        : (wp.pack === 'Azure' || wp.pack === 'A2: Auth & Sec' ? 'pill-purple' : 'pill-pink')));
      tags.appendChild(el('span', 'pill ' + packClass, wp.pack));
      tags.appendChild(el('span', 'pill pill-purple', wp.category));
      left.appendChild(tags);
      head.appendChild(left);
      head.appendChild(makeCardActions(wp.id, wp.title + '. Symptom: ' + wp.symptom));
      card.appendChild(head);

      card.appendChild(el('p', 'symptom-text', 'Symptom: ' + wp.symptom));
      if (wp.masquerade) {
        card.appendChild(el('div', 'masquerade-banner', 'Masquerade Tell: ' + wp.masquerade));
      }

      card.appendChild(el('h3', 'step-heading', '1. Read-Only Diagnostics'));
      card.appendChild(makeCommandBlock('Diagnostics (' + wp.pack + ')', wp.diagCmd, wp.diagNote));

      card.appendChild(el('div', 'blast-banner', 'Blast Radius: ' + wp.blast));

      card.appendChild(el('h3', 'step-heading warn', '2. Targeted Fix'));
      card.appendChild(makeCommandBlock('Resolution', wp.fixCmd));

      card.appendChild(el('h3', 'step-heading verify', '3. Verify & Rollback'));
      if (wp.verifyCmd) {
        card.appendChild(makeCommandBlock('Verify', wp.verifyCmd));
      }
      if (wp.rollbackCmd) {
        card.appendChild(makeCommandBlock('Rollback', wp.rollbackCmd));
      }
      card.appendChild(el('div', 'verify-box', wp.verify));

      card.appendChild(el('div', 'escalate-box', 'Escalate When: ' + wp.escalate));

      stack.appendChild(card);
    });

    container.appendChild(stack);
    return shown;
  }

  function computeCrossTabCounts() {
    if (!state.query) return [];
    const tabs = [
      { id: 'workpacks', label: 'Packs', count: 0 },
      { id: 'playbooks', label: 'Core', count: 0 },
      { id: 'decisions', label: 'IF-Trees', count: 0 },
      { id: 'decoder', label: 'Decoder', count: 0 }
    ];
    (DATA.workPacks || []).forEach(function (w) {
      if (countMatchesInPack(w)) tabs[0].count++;
    });
    (DATA.playbooks || []).forEach(function (pb) {
      if (!matchesOS(pb.os)) return;
      if (state.bookmarksOnly && state.bookmarks.indexOf(pb.id) < 0) return;
      const hay = [pb.code, pb.category, pb.title, pb.symptom]
        .concat(pb.triage.map(function (c) { return c.label + ' ' + c.cmd + ' ' + (c.note || ''); }))
        .concat(pb.fix.map(function (c) { return c.label + ' ' + c.cmd + ' ' + (c.note || ''); }))
        .concat(pb.verify.map(function (c) { return c.label + ' ' + c.cmd + ' ' + (c.note || ''); }))
        .join(' ');
      if (matchesQuery(hay)) tabs[1].count++;
    });
    (DATA.decisionTrees || []).forEach(function (dt) {
      if (!matchesOS(dt.os)) return;
      if (state.bookmarksOnly && state.bookmarks.indexOf(dt.id) < 0) return;
      const hay = [dt.section, dt.ifTitle, dt.triage, dt.blast, dt.fix, dt.verify, dt.rollback].join(' ');
      if (matchesQuery(hay)) tabs[2].count++;
    });
    (DATA.symptomDecoders || []).forEach(function (sd) {
      if (state.bookmarksOnly && state.bookmarks.indexOf(sd.id) < 0) return;
      const hay = [sd.tier, sd.domain]
        .concat(sd.rows.map(function (r) { return r.cause + ' ' + r.ticket + ' ' + r.tell; }))
        .concat(sd.questions)
        .concat(sd.cli.map(function (c) { return c.os + ' ' + c.cmd + ' ' + c.desc; }))
        .concat(sd.escalate)
        .join(' ');
      if (matchesQuery(hay)) tabs[3].count++;
    });
    return tabs.filter(function (t) { return t.id !== state.tab && t.count > 0; });
  }

  function switchTab(nextTab) {
    state.tab = nextTab;
    state.subFilter = 'all';
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (b) {
      const active = b.getAttribute('data-tab') === nextTab;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
    render();
  }

  // ---------- Main Render ----------
  function render() {
    const container = document.getElementById('view-container');
    const meta = document.getElementById('result-meta');
    clearNode(container);

    let count = 0;
    if (state.tab === 'triage') {
      count = renderTriage(container);
    } else if (state.tab === 'workpacks') {
      count = renderWorkPacks(container);
    } else if (state.tab === 'playbooks') {
      count = renderPlaybooks(container);
    } else if (state.tab === 'decisions') {
      count = renderDecisions(container);
    } else if (state.tab === 'decoder') {
      count = renderDecoder(container);
    } else if (state.tab === 'escalate') {
      count = renderEscalate(container);
    }

    const crossBar = document.getElementById('cross-tab-bar');
    clearNode(crossBar);
    const otherHits = computeCrossTabCounts();
    if (otherHits.length > 0) {
      crossBar.appendChild(el('span', '', 'Also matched in:'));
      otherHits.forEach(function (hit) {
        const jb = el('button', 'jump-btn', hit.label + ' (' + hit.count + ')');
        jb.type = 'button';
        jb.addEventListener('click', function () { switchTab(hit.id); });
        crossBar.appendChild(jb);
      });
      crossBar.classList.remove('hidden');
    } else {
      crossBar.classList.add('hidden');
    }

    if (count === 0) {
      const empty = el('div', 'empty-state');
      empty.appendChild(el('p', '', 'No matching entries in this tab. Use the jump pills above or clear your filter.'));
      container.appendChild(empty);
    }

    const parts = [];
    if (state.query) parts.push('Filter: "' + state.query + '"');
    if (state.osFilter !== 'all') parts.push('OS: ' + state.osFilter.toUpperCase());
    if (state.bookmarksOnly) parts.push('Bookmarks only');
    meta.textContent = count + ' item(s) shown' + (parts.length ? ' • ' + parts.join(' • ') : '');
  }

  function applyAccessibility() {
    document.body.classList.toggle('theme-light', state.theme === 'light');
    document.body.classList.toggle('high-contrast', state.theme === 'contrast');
    document.body.classList.toggle('readable-font', state.readableFont);
    document.documentElement.style.setProperty('--font-scale', String(state.fontScale));
    const themeLabel = state.theme === 'light' ? 'Light' : (state.theme === 'contrast' ? 'High Contrast' : 'Dark');
    document.getElementById('toggle-theme').textContent = 'Theme: ' + themeLabel;
    document.getElementById('toggle-font').setAttribute('aria-pressed', String(state.readableFont));
    document.getElementById('font-reset').textContent = Math.round(state.fontScale * 100) + '%';
  }

  // ---------- Export / Import JSON Backup ----------
  function exportBackup() {
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      version: DATA.meta.version,
      bookmarks: state.bookmarks,
      triageChecks: state.triageChecks,
      escalateDraft: state.escalateDraft,
      preferences: {
        theme: state.theme,
        readableFont: state.readableFont,
        fontScale: state.fontScale
      }
    }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'support-cheatsheet-backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Backup JSON exported');
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.bookmarks)) state.bookmarks = parsed.bookmarks;
        if (parsed.escalateDraft && typeof parsed.escalateDraft === 'object') {
          Object.keys(state.escalateDraft).forEach(function (k) {
            if (typeof parsed.escalateDraft[k] === 'string') {
              state.escalateDraft[k] = parsed.escalateDraft[k];
            }
          });
        }
        if (parsed.triageChecks && typeof parsed.triageChecks === 'object') {
          state.triageChecks = parsed.triageChecks;
        }
        if (parsed.preferences) {
          if (parsed.preferences.theme === 'dark' || parsed.preferences.theme === 'light' || parsed.preferences.theme === 'contrast') {
            state.theme = parsed.preferences.theme;
          } else if (parsed.preferences.highContrast === true) {
            state.theme = 'contrast';
          }
          if (typeof parsed.preferences.readableFont === 'boolean') state.readableFont = parsed.preferences.readableFont;
          if (typeof parsed.preferences.fontScale === 'number') state.fontScale = parsed.preferences.fontScale;
        }
        saveState();
        applyAccessibility();
        updateBookmarkBadge();
        render();
        showToast('Backup restored');
      } catch (_) {
        showToast('Invalid JSON backup file');
      }
    };
    reader.readAsText(file);
  }

  // ---------- Wire Events & Boot ----------
  function init() {
    loadState();
    applyAccessibility();
    updateBookmarkBadge();
    runBootGates();

    const searchInput = document.getElementById('search-input');
    const clearSearch = document.getElementById('btn-clear-search');
    let searchTimer = null;

    searchInput.addEventListener('input', function () {
      clearSearch.classList.toggle('hidden', !searchInput.value);
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        state.query = searchInput.value.trim();
        render();
      }, 120);
    });

    clearSearch.addEventListener('click', function () {
      searchInput.value = '';
      state.query = '';
      clearSearch.classList.add('hidden');
      searchInput.focus();
      render();
    });

    document.querySelectorAll('.chip[data-os]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        state.osFilter = chip.getAttribute('data-os') || 'all';
        document.querySelectorAll('.chip[data-os]').forEach(function (c) {
          const active = c === chip;
          c.classList.toggle('active', active);
          c.setAttribute('aria-pressed', String(active));
        });
        render();
      });
    });

    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nextTab = btn.getAttribute('data-tab') || 'triage';
        state.tab = nextTab;
        state.subFilter = 'all';
        document.querySelectorAll('.nav-btn[data-tab]').forEach(function (b) {
          const active = b === btn;
          b.classList.toggle('active', active);
          if (active) b.setAttribute('aria-current', 'page');
          else b.removeAttribute('aria-current');
        });
        window.scrollTo({ top: 0, behavior: 'auto' });
        render();
      });
    });

    const btnBookmarks = document.getElementById('btn-bookmarks');
    btnBookmarks.addEventListener('click', function () {
      state.bookmarksOnly = !state.bookmarksOnly;
      btnBookmarks.setAttribute('aria-pressed', String(state.bookmarksOnly));
      if (state.bookmarksOnly && state.tab === 'triage') {
        state.tab = 'playbooks';
        document.querySelectorAll('.nav-btn[data-tab]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-tab') === 'playbooks');
        });
      }
      render();
    });

    const btnA11y = document.getElementById('btn-a11y');
    const drawer = document.getElementById('a11y-drawer');
    btnA11y.addEventListener('click', function () {
      const open = drawer.classList.toggle('hidden');
      btnA11y.setAttribute('aria-expanded', String(!open));
    });

    document.getElementById('toggle-theme').addEventListener('click', function () {
      const order = ['dark', 'light', 'contrast'];
      const nextIdx = (order.indexOf(state.theme) + 1) % order.length;
      state.theme = order[nextIdx];
      applyAccessibility();
      saveState();
      showToast('Theme: ' + state.theme.toUpperCase());
    });

    document.getElementById('btn-reset-checks').addEventListener('click', function () {
      state.triageChecks = {};
      saveState();
      showToast('Triage checklists cleared');
      render();
    });

    document.getElementById('toggle-font').addEventListener('click', function () {
      state.readableFont = !state.readableFont;
      applyAccessibility();
      saveState();
    });

    document.getElementById('font-dec').addEventListener('click', function () {
      state.fontScale = Math.max(0.85, Number((state.fontScale - 0.1).toFixed(2)));
      applyAccessibility();
      saveState();
    });
    document.getElementById('font-reset').addEventListener('click', function () {
      state.fontScale = 1;
      applyAccessibility();
      saveState();
    });
    document.getElementById('font-inc').addEventListener('click', function () {
      state.fontScale = Math.min(1.4, Number((state.fontScale + 0.1).toFixed(2)));
      applyAccessibility();
      saveState();
    });

    document.getElementById('btn-export').addEventListener('click', exportBackup);
    document.getElementById('input-import').addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) {
        importBackup(e.target.files[0]);
        e.target.value = '';
      }
    });

    // Hardware Android Back Button Hook from MainActivity.java
    window.handleAndroidBack = function () {
      if (!drawer.classList.contains('hidden')) {
        drawer.classList.add('hidden');
        btnA11y.setAttribute('aria-expanded', 'false');
        return true;
      }
      if (state.query) {
        searchInput.value = '';
        state.query = '';
        clearSearch.classList.add('hidden');
        render();
        return true;
      }
      if (state.tab !== 'triage') {
        state.tab = 'triage';
        state.subFilter = 'all';
        document.querySelectorAll('.nav-btn[data-tab]').forEach(function (b) {
          b.classList.toggle('active', b.getAttribute('data-tab') === 'triage');
        });
        render();
        return true;
      }
      return false;
    };

    // Register Service Worker when hosted as HTTPS PWA (skipped gracefully inside WebViewAssetLoader)
    if ('serviceWorker' in navigator && window.location.protocol === 'https:' && window.location.hostname !== 'appassets.androidplatform.net') {
      let swReloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        if (!swReloaded) {
          swReloaded = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        reg.update().catch(function () {});
      }).catch(function () {});
    }

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
