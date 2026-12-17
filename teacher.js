/* VLSI Using Verilog — teacher results dashboard */
(function () {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  const ICONS = {
    warning: '<svg viewBox="0 0 24 24"><path d="M12 3 2.8 19a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L12 3Z"/><path d="M12 9v4.5M12 17h.01"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>'
  };
  const ROW_ICONS = {
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const state = {
    config: {},
    results: [],
    answerKey: [],
    shareUrl: '',
    sort: 'newest',
    search: '',
    loading: false,
    loaded: false,
    refreshTimer: null,
    toastTimer: null,
    modalOpen: false,
    modalDismissible: true,
    modalBusy: false,
    modalCancel: null,
    modalLastFocus: null
  };

  const els = {
    loginView: $('loginView'),
    loginForm: $('loginForm'),
    teacherPassword: $('teacherPassword'),
    loginError: $('loginError'),
    loginBtn: $('loginBtn'),
    logoutBtn: $('logoutBtn'),
    dashFootnote: $('dashFootnote'),
    dashView: $('dashView'),
    dashHeaderActions: $('dashHeaderActions'),
    studentQuizLink: $('studentQuizLink'),
    refreshBtn: $('refreshBtn'),
    exportBtn: $('exportBtn'),
    dashSubtitle: $('dashSubtitle'),
    studentLink: $('studentLink'),
    copyLinkBtn: $('copyLinkBtn'),
    statSubmissions: $('statSubmissions'),
    statSubmissionsNote: $('statSubmissionsNote'),
    statAverage: $('statAverage'),
    statAverageNote: $('statAverageNote'),
    statHighest: $('statHighest'),
    statHighestNote: $('statHighestNote'),
    statPassRate: $('statPassRate'),
    statPassNote: $('statPassNote'),
    searchInput: $('searchInput'),
    sortSelect: $('sortSelect'),
    resultsTable: document.querySelector('.results-table'),
    resultsBody: $('resultsBody'),
    emptyState: $('emptyState'),
    emptyTitle: $('emptyTitle'),
    emptyText: $('emptyText'),
    resultsMeta: $('resultsMeta'),
    lastUpdated: $('lastUpdated'),
    clearAllBtn: $('clearAllBtn'),
    tModalLayer: $('tModalLayer'),
    tModal: $('tModal'),
    tModalIcon: $('tModalIcon'),
    tModalTitle: $('tModalTitle'),
    tModalBody: $('tModalBody'),
    tModalActions: $('tModalActions'),
    tModalClose: $('tModalClose'),
    toast: $('toast')
  };

  /* ------------------------------ Helpers ------------------------------ */

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatPercent(value) {
    const rounded = Math.round((Number(value) || 0) * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function formatRawAverage(value) {
    const rounded = Math.round((Number(value) || 0) * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  function formatDateTime(iso) {
    const date = new Date(iso);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatTime(date) {
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function getInitials(name) {
    return String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'S';
  }

  function totalQuestions() {
    return Number(state.config.totalQuestions) || 30;
  }

  function maxScore() {
    return Number(state.config.maxScore) || totalQuestions();
  }

  function passMark() {
    return Number(state.config.passMark) || Math.ceil(totalQuestions() / 2);
  }

  function showToast(message, isError) {
    window.clearTimeout(state.toastTimer);
    els.toast.textContent = message;
    els.toast.classList.toggle('is-error', Boolean(isError));
    els.toast.hidden = false;
    state.toastTimer = window.setTimeout(function () {
      els.toast.hidden = true;
    }, 3200);
  }

  async function requestJson(path, method) {
    return window.QuizBackend.request(path, method);
  }

  function fetchResults() {
    return requestJson('/api/results', 'GET');
  }

  function api(path, method) {
    return requestJson(path, method);
  }

  /* ------------------------------ Data ------------------------------ */

  function applyData(data) {
    if (!data) return;
    if (data.config) state.config = data.config;
    state.results = Array.isArray(data.results) ? data.results : [];
    state.answerKey = Array.isArray(data.answerKey) ? data.answerKey : [];
    if (typeof data.shareUrl === 'string' && data.shareUrl) {
      state.shareUrl = data.shareUrl;
    } else if (!state.shareUrl) {
      state.shareUrl = window.QuizBackend.getShareUrl();
    }
    state.loaded = true;
  }

  function renderLoadError(message) {
    els.dashHeaderActions.hidden = false;
    els.dashView.hidden = false;
    els.resultsTable.hidden = true;
    els.emptyState.hidden = false;
    els.emptyTitle.textContent = 'Could not load results';
    els.emptyText.textContent = (message || 'Could not load results.') + ' Press Refresh to try again.';
    els.resultsMeta.textContent = 'Not connected';
    els.lastUpdated.textContent = 'Not connected';
    els.exportBtn.disabled = true;
    els.clearAllBtn.hidden = true;
    els.resultsBody.replaceChildren();
  }

  /* ------------------------------ Summary ------------------------------ */

  function updateDashboard() {
    const total = totalQuestions();
    const marks = Number(state.config.marksPerQuestion) || 1;
    els.dashSubtitle.textContent =
      (state.config.title || 'VLSI Using Verilog') + ' · ' + total + ' questions · ' + marks + ' mark' + (marks === 1 ? '' : 's') + ' each';
    renderSummary();
    renderTable();

    const link = state.shareUrl || window.QuizBackend.getShareUrl();
    els.studentLink.textContent = link;
    els.studentQuizLink.href = link;
    els.statPassNote.textContent = 'Pass mark: ' + passMark() + ' / ' + total;
    els.lastUpdated.textContent = 'Last updated: ' + formatTime(new Date());
  }

  function renderSummary() {
    const results = state.results;
    const count = results.length;
    const max = maxScore();
    const total = totalQuestions();

    els.statSubmissions.textContent = String(count);
    els.statSubmissionsNote.textContent =
      count === 1 ? 'student has completed the test' : 'students have completed the test';

    if (count === 0) {
      els.statAverage.innerHTML = '0 <em>/ ' + max + '</em>';
      els.statAverageNote.textContent = 'No submissions yet';
      els.statHighest.innerHTML = '0 <em>/ ' + max + '</em>';
      els.statHighestNote.textContent = 'No submissions yet';
      els.statPassRate.textContent = '0%';
      els.statPassNote.textContent = 'Pass mark: ' + passMark() + ' / ' + total;
      return;
    }

    const totalScore = results.reduce(function (sum, item) { return sum + (Number(item.score) || 0); }, 0);
    const average = totalScore / count;
    const highest = Math.max.apply(null, results.map(function (item) { return Number(item.score) || 0; }));
    const toppers = results.filter(function (item) { return (Number(item.score) || 0) === highest; });
    const passCount = results.filter(function (item) { return Boolean(item.passed); }).length;
    const passRate = (passCount / count) * 100;

    els.statAverage.innerHTML = formatRawAverage(average) + ' <em>/ ' + max + '</em>';
    els.statAverageNote.textContent = formatPercent((average / max) * 100) + '% average score';

    els.statHighest.innerHTML = highest + ' <em>/ ' + max + '</em>';
    const topperNames = toppers.map(function (item) { return item.name; });
    els.statHighestNote.textContent =
      topperNames.length === 1
        ? topperNames[0]
        : topperNames.length > 1
          ? topperNames[0] + ' + ' + (topperNames.length - 1) + ' more'
          : '—';

    els.statPassRate.textContent = formatPercent(passRate) + '%';
    els.statPassNote.textContent = 'Pass mark: ' + passMark() + ' / ' + total + ' · ' + passCount + ' of ' + count + ' passed';
  }

  /* ------------------------------ Table ------------------------------ */

  function getFilteredResults() {
    const query = state.search.trim().toLowerCase();
    let list = state.results.filter(function (item) {
      if (!query) return true;
      const name = String(item.name || '').toLowerCase();
      const reg = String(item.registerNumber || '').toLowerCase();
      return name.indexOf(query) !== -1 || reg.indexOf(query) !== -1;
    });

    list = list.slice();
    const time = function (item) {
      const value = new Date(item.submittedAt).getTime();
      return isNaN(value) ? 0 : value;
    };

    switch (state.sort) {
      case 'highest':
        list.sort(function (a, b) { return (Number(b.score) || 0) - (Number(a.score) || 0) || time(b) - time(a); });
        break;
      case 'lowest':
        list.sort(function (a, b) { return (Number(a.score) || 0) - (Number(b.score) || 0) || time(b) - time(a); });
        break;
      case 'name':
        list.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }); });
        break;
      case 'register':
        list.sort(function (a, b) { return String(a.registerNumber || '').localeCompare(String(b.registerNumber || ''), undefined, { numeric: true }); });
        break;
      case 'newest':
      default:
        list.sort(function (a, b) { return time(b) - time(a); });
        break;
    }
    return list;
  }

  function renderTable() {
    const filtered = getFilteredResults();
    const total = totalQuestions();
    const count = state.results.length;

    if (count === 0) {
      els.resultsMeta.textContent = 'No submissions yet';
    } else if (filtered.length !== count) {
      els.resultsMeta.textContent = count + ' submission' + (count === 1 ? '' : 's') + ' · showing ' + filtered.length + ' match' + (filtered.length === 1 ? '' : 'es');
    } else {
      els.resultsMeta.textContent = count + ' submission' + (count === 1 ? '' : 's') + ' recorded';
    }

    els.clearAllBtn.hidden = count === 0;
    els.exportBtn.disabled = filtered.length === 0;

    if (filtered.length === 0) {
      els.resultsTable.hidden = true;
      els.emptyState.hidden = false;
      els.resultsBody.replaceChildren();
      if (count === 0) {
        els.emptyTitle.textContent = 'No submissions yet';
        els.emptyText.textContent = 'Share the student quiz link above. Marks will appear here automatically as students submit their tests.';
      } else {
        els.emptyTitle.textContent = 'No matching students';
        els.emptyText.textContent = 'Try a different name or register number, or clear the search box to see all results.';
      }
      return;
    }

    els.resultsTable.hidden = false;
    els.emptyState.hidden = true;

    els.resultsBody.innerHTML = filtered.map(function (item) {
      const score = Number(item.score) || 0;
      const percentage = Number(item.percentage) || 0;
      const passed = Boolean(item.passed);
      const name = escapeHtml(item.name || '');
      const reg = escapeHtml(item.registerNumber || '');
      const id = escapeHtml(item.id || '');
      const initials = escapeHtml(getInitials(item.name));
      return (
        '<tr>' +
          '<td><div class="student-cell"><span class="table-avatar" aria-hidden="true">' + initials + '</span>' +
            '<div><strong>' + name + '</strong></div></div></td>' +
          '<td><span class="reg-code">' + reg + '</span></td>' +
          '<td class="score-cell"><strong>' + score + '</strong> <span>/ ' + total + '</span></td>' +
          '<td class="pct-cell">' + formatPercent(percentage) + '%</td>' +
          '<td><span class="result-badge' + (passed ? '' : ' is-fail') + '">' + (passed ? 'Pass' : 'Fail') + '</span></td>' +
          '<td class="date-cell">' + escapeHtml(formatDateTime(item.submittedAt)) + '</td>' +
          '<td><div class="row-actions">' +
            '<button type="button" class="icon-btn is-view" data-action="view" data-id="' + id + '" title="View answer details" aria-label="View answer details for ' + name + '">' + ROW_ICONS.eye + '</button>' +
            '<button type="button" class="icon-btn is-delete" data-action="delete" data-id="' + id + '" title="Delete result" aria-label="Delete result for ' + name + '">' + ROW_ICONS.trash + '</button>' +
          '</div></td>' +
        '</tr>'
      );
    }).join('');
  }

  /* ------------------------------ Modal ------------------------------ */

  function openModal(options) {
    const opts = options || {};
    if (!state.modalOpen) state.modalLastFocus = document.activeElement;
    state.modalOpen = true;
    state.modalDismissible = opts.dismissible !== false;
    state.modalCancel = opts.onCancel || null;
    state.modalBusy = false;

    els.tModal.classList.toggle('modal-wide', Boolean(opts.wide));
    els.tModalIcon.className = 'modal-icon' + (opts.tone ? ' ' + opts.tone : '');
    els.tModalIcon.innerHTML = opts.icon || '';
    els.tModalTitle.textContent = opts.title || '';
    els.tModalBody.replaceChildren();
    if (opts.body instanceof Node) els.tModalBody.appendChild(opts.body);
    else if (typeof opts.body === 'string') els.tModalBody.innerHTML = opts.body;

    els.tModalActions.replaceChildren();
    (opts.actions || []).forEach(function (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn ' + (action.className || 'btn-outline');
      if (action.id) button.id = action.id;
      button.innerHTML = action.labelHtml || escapeHtml(action.label || 'OK');
      button.addEventListener('click', async function () {
        if (state.modalBusy) return;
        try {
          if (action.onClick) await action.onClick(button);
        } catch (error) {
          console.error(error);
        }
      });
      els.tModalActions.appendChild(button);
    });
    els.tModalClose.hidden = !state.modalDismissible;
    els.tModalLayer.hidden = false;
    document.body.style.overflow = 'hidden';
    window.requestAnimationFrame(function () {
      const target = els.tModalActions.querySelector('.btn') || els.tModal.querySelector('.modal-close');
      if (target) target.focus();
    });
  }

  function closeModal(force) {
    if (!state.modalOpen) return;
    if (state.modalBusy && !force) return;
    state.modalOpen = false;
    state.modalBusy = false;
    state.modalDismissible = true;
    state.modalCancel = null;
    els.tModalLayer.hidden = true;
    els.tModal.classList.remove('modal-wide');
    document.body.style.overflow = '';
    if (state.modalLastFocus && typeof state.modalLastFocus.focus === 'function') {
      state.modalLastFocus.focus();
    }
    state.modalLastFocus = null;
  }

  function cancelModal() {
    if (!state.modalOpen || state.modalBusy || !state.modalDismissible) return;
    const callback = state.modalCancel;
    state.modalBusy = false;
    state.modalOpen = false;
    state.modalCancel = null;
    els.tModalLayer.hidden = true;
    els.tModal.classList.remove('modal-wide');
    document.body.style.overflow = '';
    if (state.modalLastFocus && typeof state.modalLastFocus.focus === 'function') {
      state.modalLastFocus.focus();
    }
    state.modalLastFocus = null;
    if (callback) callback();
  }

  function trapModalFocus(event) {
    const focusable = Array.from(
      els.tModal.querySelectorAll('button:not([disabled]):not([hidden]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter(function (element) { return element.offsetParent !== null; });
    if (!focusable.length) {
      event.preventDefault();
      els.tModal.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setModalBusy(busy, button, loadingLabel) {
    state.modalBusy = busy;
    state.modalDismissible = !busy;
    els.tModalClose.disabled = busy;
    els.tModalActions.querySelectorAll('button').forEach(function (btn) { btn.disabled = busy; });
    if (button) {
      if (busy) {
        button.dataset.originalHtml = button.innerHTML;
        button.innerHTML = '<span class="spinner"></span><span>' + escapeHtml(loadingLabel || 'Working…') + '</span>';
      } else if (button.dataset.originalHtml) {
        button.innerHTML = button.dataset.originalHtml;
        delete button.dataset.originalHtml;
        button.disabled = false;
      }
    }
  }

  /* ------------------------------ Details ------------------------------ */

  function openDetails(result) {
    const total = totalQuestions();
    const key = Array.isArray(state.answerKey) ? state.answerKey : [];
    const answers = Array.isArray(result.answers) ? result.answers : [];
    const parts = [];

    parts.push(
      '<div class="detail-summary">' +
        '<span class="detail-pill">Student: <strong>' + escapeHtml(result.name) + '</strong></span>' +
        '<span class="detail-pill">Reg. No: <strong>' + escapeHtml(result.registerNumber) + '</strong></span>' +
        '<span class="detail-pill">Score: <strong>' + (Number(result.score) || 0) + ' / ' + total + '</strong></span>' +
        '<span class="detail-pill">Percentage: <strong>' + formatPercent(result.percentage) + '%</strong></span>' +
      '</div>'
    );
    parts.push('<div class="detail-grid">');

    for (let index = 0; index < total; index += 1) {
      const selected = Number.isInteger(answers[index]) && answers[index] >= 0 && answers[index] < 4 ? answers[index] : null;
      const correct = Number.isInteger(key[index]) && key[index] >= 0 && key[index] < 4 ? key[index] : null;
      const correctLetter = correct !== null ? LETTERS[correct] : '—';
      let itemClass = 'is-skipped';
      let mark = '–';
      if (selected !== null) {
        if (selected === correct) {
          itemClass = 'is-correct';
          mark = '✓';
        } else {
          itemClass = 'is-wrong';
          mark = '✕';
        }
      }
      const answerLine = selected !== null ? 'Your answer: ' + LETTERS[selected] : 'Not answered';
      parts.push(
        '<div class="detail-item ' + itemClass + '">' +
          '<span class="detail-q">Q' + (index + 1) + '</span>' +
          '<div class="detail-info"><strong>' + answerLine + '</strong><span>Correct answer: ' + correctLetter + '</span></div>' +
          '<span class="detail-mark" aria-label="' + (itemClass === 'is-correct' ? 'Correct' : itemClass === 'is-wrong' ? 'Incorrect' : 'Not answered') + '">' + mark + '</span>' +
        '</div>'
      );
    }
    parts.push('</div>');

    openModal({
      icon: ICONS.info,
      tone: '',
      wide: true,
      title: 'Answer Details',
      body: parts.join(''),
      actions: [{ label: 'Close', className: 'btn-outline', onClick: function () { closeModal(); } }]
    });
  }

  /* ------------------------------ Delete / Clear ------------------------------ */

  function openDeleteConfirm(result) {
    const total = totalQuestions();
    openModal({
      icon: ICONS.trash,
      tone: 'is-danger',
      title: 'Delete this result?',
      body:
        '<p>This will permanently delete the result for <strong>' + escapeHtml(result.name) + '</strong> (' +
        escapeHtml(result.registerNumber) + ') — ' + (Number(result.score) || 0) + ' / ' + total + '.</p>' +
        '<p>The student will be allowed to take the test again with this register number. This cannot be undone.</p>',
      actions: [
        { label: 'Cancel', className: 'btn-outline', onClick: function () { closeModal(); } },
        {
          label: 'Delete Result',
          className: 'btn-danger',
          onClick: async function (button) {
            setModalBusy(true, button, 'Deleting…');
            try {
              await api('/api/results/' + encodeURIComponent(result.id), 'DELETE');
              state.results = state.results.filter(function (item) { return item.id !== result.id; });
              setModalBusy(false);
              closeModal(true);
              renderSummary();
              renderTable();
              els.lastUpdated.textContent = 'Last updated: ' + formatTime(new Date());
              showToast('Result deleted. The student can now reattempt the test.');
            } catch (error) {
              setModalBusy(false, button);
              showToast(error.message || 'Could not delete the result.', true);
            }
          }
        }
      ]
    });
  }

  function openClearAllConfirm() {
    const count = state.results.length;
    openModal({
      icon: ICONS.trash,
      tone: 'is-danger',
      title: 'Clear all results?',
      body:
        '<p>This will permanently delete all <strong>' + count + '</strong> saved result' + (count === 1 ? '' : 's') + '.</p>' +
        '<p>Students will be able to retake the test with their register numbers again. This action cannot be undone.</p>',
      actions: [
        { label: 'Cancel', className: 'btn-outline', onClick: function () { closeModal(); } },
        {
          label: 'Clear All Results',
          className: 'btn-danger',
          onClick: async function (button) {
            setModalBusy(true, button, 'Clearing…');
            try {
              await api('/api/results', 'DELETE');
              state.results = [];
              setModalBusy(false);
              closeModal(true);
              renderSummary();
              renderTable();
              els.lastUpdated.textContent = 'Last updated: ' + formatTime(new Date());
              showToast('All results cleared.');
            } catch (error) {
              setModalBusy(false, button);
              showToast(error.message || 'Could not clear results.', true);
            }
          }
        }
      ]
    });
  }

  /* ------------------------------ Refresh / Export ------------------------------ */

  async function refreshResults(manual) {
    if (state.loading) return;
    state.loading = true;
    if (manual) {
      els.refreshBtn.classList.add('is-loading');
      els.refreshBtn.disabled = true;
    }
    try {
      const data = await fetchResults();
      applyData(data);
      updateDashboard();
      if (manual) showToast('Results refreshed.');
    } catch (error) {
      if (isAuthError(error)) {
        showLogin('Your session has ended. Please enter the teacher password again.');
      } else if (manual) {
        showToast(error.message || 'Could not refresh results.', true);
      } else if (!els.dashView.hidden) {
        els.lastUpdated.textContent = 'Connection lost — retrying…';
      }
    } finally {
      state.loading = false;
      els.refreshBtn.classList.remove('is-loading');
      els.refreshBtn.disabled = false;
    }
  }

  function startAutoRefresh() {
    stopAutoRefresh();
    state.refreshTimer = window.setInterval(function () {
      if (document.visibilityState === 'visible' && !state.modalOpen && !state.loading && !els.dashView.hidden) {
        refreshResults(false);
      }
    }, 15000);
  }

  function stopAutoRefresh() {
    if (state.refreshTimer) {
      window.clearInterval(state.refreshTimer);
      state.refreshTimer = null;
    }
  }

  function csvCell(value) {
    let text = String(value == null ? '' : value);
    if (/^[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    const rows = getFilteredResults();
    if (!rows.length) {
      showToast('There are no results to export.', true);
      return;
    }
    const total = totalQuestions();
    const header = [
      'Student Name', 'Register Number', 'Score', 'Total Marks', 'Percentage (%)',
      'Result', 'Correct', 'Incorrect', 'Unanswered', 'Submitted At'
    ];
    const lines = [header.map(csvCell).join(',')];
    rows.forEach(function (item) {
      lines.push([
        item.name || '',
        item.registerNumber || '',
        Number(item.score) || 0,
        total,
        formatPercent(item.percentage),
        item.passed ? 'Pass' : 'Fail',
        Number(item.correct) || 0,
        Number(item.incorrect) || 0,
        Number(item.unanswered) || 0,
        formatDateTime(item.submittedAt)
      ].map(csvCell).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vlsi_verilog_results_' + stamp + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Exported ' + rows.length + ' result' + (rows.length === 1 ? '' : 's') + ' to CSV.');
  }

  async function copyStudentLink() {
    const link = els.studentLink.textContent;
    if (!link || link === '—') return;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(link);
        copied = true;
      }
    } catch (error) {
      copied = false;
    }
    if (!copied) {
      try {
        const area = document.createElement('textarea');
        area.value = link;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        copied = document.execCommand('copy');
        area.remove();
      } catch (error) {
        copied = false;
      }
    }
    if (copied) {
      const label = els.copyLinkBtn.querySelector('span');
      const original = label.textContent;
      label.textContent = 'Copied!';
      window.setTimeout(function () { label.textContent = original; }, 1600);
      showToast('Student quiz link copied.');
    } else {
      showToast('Could not copy automatically. Select and copy the link manually.', true);
    }
  }

  /* ------------------------------ Teacher sign in ------------------------------ */

  function isAuthError(error) {
    return Boolean(error) && (
      error.status === 401 ||
      error.status === 403 ||
      /teacher password/i.test(error.message || '')
    );
  }

  function showLoginError(message) {
    els.loginError.textContent = message || '';
    els.loginError.hidden = !message;
  }

  function setLoginLoading(loading) {
    els.loginBtn.disabled = loading;
    const label = els.loginBtn.querySelector('span');
    if (!label) return;
    if (loading) {
      if (!els.loginBtn.dataset.originalLabel) els.loginBtn.dataset.originalLabel = label.textContent;
      label.textContent = 'Checking…';
    } else if (els.loginBtn.dataset.originalLabel) {
      label.textContent = els.loginBtn.dataset.originalLabel;
    }
  }

  function showLogin(message) {
    stopAutoRefresh();
    state.loading = false;
    state.loaded = false;
    state.results = [];
    window.QuizBackend.setTeacherKey('');
    els.dashHeaderActions.hidden = true;
    els.dashView.hidden = true;
    els.loginView.hidden = false;
    showLoginError(message || '');
    window.setTimeout(function () { els.teacherPassword.focus(); }, 40);
  }

  function showDashboardView() {
    els.loginView.hidden = true;
    els.dashHeaderActions.hidden = false;
    els.dashView.hidden = false;
  }

  async function loadDashboard() {
    showDashboardView();
    try {
      const data = await fetchResults();
      applyData(data);
      updateDashboard();
      startAutoRefresh();
    } catch (error) {
      if (isAuthError(error)) {
        showLogin('Please enter the teacher password.');
        return;
      }
      renderLoadError(error.message);
      startAutoRefresh();
    }
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    const key = els.teacherPassword.value;
    if (!key) {
      showLoginError('Please enter the teacher password.');
      els.teacherPassword.focus();
      return;
    }
    showLoginError('');
    setLoginLoading(true);
    try {
      const data = await window.QuizBackend.rpc('teacher_results', { p_key: key });
      window.QuizBackend.setTeacherKey(key);
      els.teacherPassword.value = '';
      showDashboardView();
      applyData(data);
      updateDashboard();
      startAutoRefresh();
    } catch (error) {
      if (isAuthError(error)) {
        showLoginError('Incorrect teacher password. Please try again.');
      } else {
        showLoginError(error.message || 'Could not sign in. Please try again.');
      }
    } finally {
      setLoginLoading(false);
    }
  }

  function lockDashboard() {
    showLogin('');
    showToast('Dashboard locked.');
  }

  /* ------------------------------ Events ------------------------------ */

  function bindEvents() {
    els.loginForm.addEventListener('submit', handleLoginSubmit);
    els.teacherPassword.addEventListener('input', function () { showLoginError(''); });
    els.logoutBtn.addEventListener('click', lockDashboard);
    els.refreshBtn.addEventListener('click', function () { refreshResults(true); });
    els.exportBtn.addEventListener('click', exportCsv);
    els.copyLinkBtn.addEventListener('click', copyStudentLink);
    els.clearAllBtn.addEventListener('click', openClearAllConfirm);

    els.searchInput.addEventListener('input', function () {
      state.search = els.searchInput.value;
      renderTable();
    });
    els.sortSelect.addEventListener('change', function () {
      state.sort = els.sortSelect.value;
      renderTable();
    });

    els.resultsBody.addEventListener('click', function (event) {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const id = button.dataset.id;
      const item = state.results.find(function (entry) { return entry.id === id; });
      if (!item) return;
      if (button.dataset.action === 'view') openDetails(item);
      if (button.dataset.action === 'delete') openDeleteConfirm(item);
    });

    els.tModalClose.addEventListener('click', cancelModal);
    els.tModalLayer.addEventListener('click', function (event) {
      if (event.target.closest('[data-t-modal-cancel]')) cancelModal();
    });

    document.addEventListener('keydown', function (event) {
      if (!state.modalOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelModal();
      } else if (event.key === 'Tab') {
        trapModalFocus(event);
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !els.dashView.hidden && !state.modalOpen) {
        refreshResults(false);
      }
    });
  }

  async function init() {
    bindEvents();
    els.logoutBtn.hidden = !window.QuizBackend.cloud;
    if (els.dashFootnote) {
      els.dashFootnote.textContent = window.QuizBackend.cloud
        ? 'Results are stored online in Supabase and stay available 24/7 — no computer needs to stay on.'
        : 'Results are saved on the quiz server in data/results.json. Keep the server window open while students are taking the test.';
    }
    if (window.QuizBackend.cloud && !window.QuizBackend.getTeacherKey()) {
      showLogin('');
      return;
    }
    await loadDashboard();
  }

  init();
})();
