/* VLSI Using Verilog — student quiz */
(function () {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  const KEYS = {
    pending: 'vlsi_quiz_pending_v1',
    sessionResult: 'vlsi_quiz_session_result_v1',
    lastResult: 'vlsi_quiz_last_result_v1'
  };
  const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'\-]{1,59}$/u;
  const REGISTER_PATTERN = /^[A-Z0-9][A-Z0-9._\/-]{1,19}$/;
  const ICONS = {
    warning: '<svg viewBox="0 0 24 24"><path d="M12 3 2.8 19a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L12 3Z"/><path d="M12 9v4.5M12 17h.01"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/></svg>',
    submit: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>'
  };

  const $ = (id) => document.getElementById(id);
  const views = {
    landing: $('landingView'),
    quiz: $('quizView'),
    result: $('resultView')
  };

  const state = {
    config: null,
    questions: [],
    student: null,
    answers: [],
    current: 0,
    startedAt: null,
    submitting: false,
    serverReady: false,
    modalOpen: false,
    modalDismissible: true,
    modalCancel: null,
    modalBusy: false,
    modalLastFocus: null,
    lastResult: null
  };

  const els = {
    registerForm: $('registerForm'),
    studentName: $('studentName'),
    registerNumber: $('registerNumber'),
    startBtn: $('startBtn'),
    serverAlert: $('serverAlert'),
    formError: $('formError'),
    nameError: $('nameError'),
    regError: $('regError'),
    lastResultBanner: $('lastResultBanner'),
    lastResultText: $('lastResultText'),
    viewLastResult: $('viewLastResult'),
    headerStudentName: $('headerStudentName'),
    headerRegisterNumber: $('headerRegisterNumber'),
    studentAvatar: $('studentAvatar'),
    topProgressBar: $('topProgressBar'),
    questionCounter: $('questionCounter'),
    savedState: $('savedState'),
    questionText: $('questionText'),
    questionCode: $('questionCode'),
    questionCodeText: $('questionCodeText'),
    optionsList: $('optionsList'),
    prevBtn: $('prevBtn'),
    nextBtn: $('nextBtn'),
    nextBtnLabel: document.querySelector('#nextBtn span'),
    questionPalette: $('questionPalette'),
    answeredCount: $('answeredCount'),
    totalCount: $('totalCount'),
    submitSideBtn: $('submitSideBtn'),
    printResultBtn: $('printResultBtn'),
    finishBtn: $('finishBtn'),
    modalLayer: $('modalLayer'),
    modal: document.querySelector('#modalLayer .modal'),
    modalIcon: $('modalIcon'),
    modalTitle: $('modalTitle'),
    modalBody: $('modalBody'),
    modalActions: $('modalActions'),
    modalCloseBtn: $('modalCloseBtn')
  };

  function totalQuestions() {
    return state.questions.length || (state.config && state.config.totalQuestions) || 30;
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function showView(name) {
    Object.keys(views).forEach((key) => {
      views[key].hidden = key !== name;
    });
    window.scrollTo(0, 0);
  }

  function activeView() {
    return Object.keys(views).find((key) => !views[key].hidden) || 'landing';
  }

  function normalizeName(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function normalizeRegister(value) {
    return String(value || '').trim().toUpperCase();
  }

  function storageGet(storage, key) {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function storageSet(storage, key, value) {
    try {
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function storageRemove(storage, key) {
    try {
      storage.removeItem(key);
    } catch (error) {
      /* ignore */
    }
  }

  function showToastLabel(message) {
    els.savedState.textContent = message || '';
    els.savedState.classList.toggle('is-visible', Boolean(message));
  }

  async function api(path, options) {
    const opts = Object.assign({}, options || {});
    const method = opts.method || 'GET';
    let body;
    if (opts.body !== undefined && opts.body !== null) {
      if (typeof opts.body === 'string') {
        try {
          body = JSON.parse(opts.body);
        } catch (error) {
          body = opts.body;
        }
      } else {
        body = opts.body;
      }
    }
    return window.QuizBackend.request(path, method, body);
  }

  /* ------------------------------ Exam data ------------------------------ */

  async function loadExamData() {
    const results = await Promise.all([api('/api/config'), api('/api/questions')]);
    const config = results[0];
    const questionData = results[1];
    if (!config || !questionData || !Array.isArray(questionData.questions)) {
      throw new Error('Unexpected response from the quiz service.');
    }
    state.config = config;
    state.questions = questionData.questions;
    state.serverReady = true;

    const total = totalQuestions();
    $('factQuestions').textContent = String(total);
    $('factMarks').textContent = String(config.maxScore || total);
    els.totalCount.textContent = String(total);
    document.title = (config.title || 'VLSI Using Verilog') + ' — Class Test';
    els.serverAlert.hidden = true;
    els.startBtn.disabled = false;
  }

  /* ------------------------------ Landing ------------------------------ */

  function markFieldError(input, errorEl, message) {
    input.classList.toggle('has-error', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    errorEl.textContent = message || '';
    errorEl.hidden = !message;
  }

  function clearFormMessages() {
    els.formError.hidden = true;
    els.formError.textContent = '';
    markFieldError(els.studentName, els.nameError, '');
    markFieldError(els.registerNumber, els.regError, '');
  }

  function validateStudentForm() {
    const name = normalizeName(els.studentName.value);
    const registerNumber = normalizeRegister(els.registerNumber.value);
    let valid = true;

    if (!name) {
      markFieldError(els.studentName, els.nameError, 'Please enter your full name.');
      valid = false;
    } else if (!NAME_PATTERN.test(name)) {
      markFieldError(
        els.studentName,
        els.nameError,
        'Enter a valid name using letters, spaces, dots or hyphens (2–60 characters).'
      );
      valid = false;
    } else {
      markFieldError(els.studentName, els.nameError, '');
    }

    if (!registerNumber) {
      markFieldError(els.registerNumber, els.regError, 'Please enter your register number.');
      valid = false;
    } else if (!REGISTER_PATTERN.test(registerNumber)) {
      markFieldError(
        els.registerNumber,
        els.regError,
        'Enter a valid register number (2–20 letters/numbers, no spaces).'
      );
      valid = false;
    } else {
      markFieldError(els.registerNumber, els.regError, '');
    }

    if (!valid) {
      const firstInvalid = els.registerForm.querySelector('.has-error');
      if (firstInvalid) firstInvalid.focus();
      return null;
    }

    return { name: name, registerNumber: registerNumber };
  }

  function setStartLoading(loading) {
    els.startBtn.classList.toggle('is-loading', loading);
    els.startBtn.disabled = loading || !state.serverReady;
    els.startBtn.replaceChildren();
    const label = document.createElement('span');
    label.className = 'btn-label';
    if (loading) {
      const spinner = document.createElement('span');
      spinner.className = 'spinner';
      spinner.setAttribute('aria-hidden', 'true');
      label.textContent = 'Checking details…';
      els.startBtn.appendChild(spinner);
      els.startBtn.appendChild(label);
    } else {
      label.textContent = 'Start Test';
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('viewBox', '0 0 24 24');
      arrow.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M5 12h14M13 6l6 6-6 6');
      arrow.appendChild(path);
      els.startBtn.appendChild(label);
      els.startBtn.appendChild(arrow);
    }
  }

  function readPending() {
    const pending = storageGet(localStorage, KEYS.pending);
    if (!pending || !pending.student || !Array.isArray(pending.answers)) return null;
    return pending;
  }

  async function handleRegisterSubmit(event) {
    event.preventDefault();
    if (!state.serverReady) {
      els.serverAlert.hidden = false;
      return;
    }

    clearFormMessages();
    const details = validateStudentForm();
    if (!details) return;

    setStartLoading(true);
    try {
      const check = await api('/api/check-register', {
        method: 'POST',
        body: JSON.stringify({ registerNumber: details.registerNumber })
      });
      if (!check.available) {
        storageRemove(localStorage, KEYS.pending);
        els.formError.textContent =
          'This register number has already submitted the test. Please contact your teacher if you need to reattempt.';
        els.formError.hidden = false;
        els.registerNumber.focus();
        return;
      }

      const total = totalQuestions();
      const pending = readPending();
      const canResume =
        pending &&
        pending.student &&
        normalizeRegister(pending.student.registerNumber) === details.registerNumber &&
        normalizeName(pending.student.name).toLowerCase() === details.name.toLowerCase();

      let resumed = false;
      if (canResume) {
        state.answers = Array.from({ length: total }, (_, index) => {
          const value = pending.answers[index];
          return Number.isInteger(value) && value >= 0 && value < 4 ? value : null;
        });
        state.current = Math.min(Math.max(parseInt(pending.current, 10) || 0, 0), total - 1);
        state.startedAt = typeof pending.startedAt === 'string' ? pending.startedAt : new Date().toISOString();
        resumed = state.answers.some((value) => value !== null);
      } else {
        state.answers = new Array(total).fill(null);
        state.current = 0;
        state.startedAt = new Date().toISOString();
      }

      state.student = details;
      beginQuiz(resumed);
    } catch (error) {
      if (error.isNetwork) {
        els.serverAlert.hidden = false;
      } else {
        els.formError.textContent = error.message || 'Could not verify your register number. Please try again.';
        els.formError.hidden = false;
      }
    } finally {
      setStartLoading(false);
    }
  }

  function beginQuiz(resumed) {
    els.headerStudentName.textContent = state.student.name;
    els.headerRegisterNumber.textContent = state.student.registerNumber;
    const initials = state.student.name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('');
    els.studentAvatar.textContent = initials || 'S';
    savePending();
    buildPalette();
    showView('quiz');
    renderQuestion();
    showToastLabel(resumed ? 'Previous progress restored' : '');
  }

  function savePending() {
    if (!state.student) return;
    storageSet(localStorage, KEYS.pending, {
      student: state.student,
      answers: state.answers,
      current: state.current,
      startedAt: state.startedAt
    });
  }

  function updateLastResultBanner() {
    const last = state.lastResult || storageGet(localStorage, KEYS.lastResult);
    if (!last || !last.name || typeof last.score !== 'number') {
      els.lastResultBanner.hidden = true;
      return;
    }
    state.lastResult = last;
    els.lastResultText.textContent = last.name + ' — ' + last.score + ' / ' + last.total + ' (' + formatPercent(last.percentage) + '%)';
    els.lastResultBanner.hidden = false;
  }

  /* ------------------------------ Quiz UI ------------------------------ */

  function buildPalette() {
    const total = totalQuestions();
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < total; index += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'palette-btn';
      button.dataset.index = String(index);
      button.textContent = String(index + 1);
      fragment.appendChild(button);
    }
    els.questionPalette.replaceChildren(fragment);
  }

  function updatePalette() {
    const buttons = els.questionPalette.querySelectorAll('.palette-btn');
    buttons.forEach((button, index) => {
      const answered = state.answers[index] !== null && state.answers[index] !== undefined;
      const current = index === state.current;
      button.classList.toggle('is-answered', answered);
      button.classList.toggle('is-current', current);
      if (current) {
        button.setAttribute('aria-current', 'true');
      } else {
        button.removeAttribute('aria-current');
      }
      const label = 'Question ' + (index + 1) + (answered ? ', answered' : ', not answered') + (current ? ', current' : '');
      button.setAttribute('aria-label', label);
    });
  }

  function updateProgress() {
    const total = totalQuestions();
    const answered = state.answers.filter((value) => value !== null && value !== undefined).length;
    els.answeredCount.textContent = String(answered);
    els.totalCount.textContent = String(total);
    els.topProgressBar.style.width = (total ? (answered / total) * 100 : 0) + '%';
  }

  function optionMarkup(letter, optionText, selected) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option' + (selected ? ' is-selected' : '');
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-checked', selected ? 'true' : 'false');
    button.dataset.index = letter.index;

    const badge = document.createElement('span');
    badge.className = 'option-letter';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = LETTERS[letter.index];

    const text = document.createElement('span');
    text.className = 'option-text';
    text.textContent = optionText;

    const indicator = document.createElement('span');
    indicator.className = 'option-indicator';
    indicator.setAttribute('aria-hidden', 'true');
    const check = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    check.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M4 12l5 5 11-11');
    check.appendChild(path);
    indicator.appendChild(check);

    button.appendChild(badge);
    button.appendChild(text);
    button.appendChild(indicator);
    return button;
  }

  function renderQuestion() {
    const total = totalQuestions();
    const question = state.questions[state.current];
    if (!question) return;

    els.questionCounter.textContent = 'Question ' + (state.current + 1) + ' of ' + total;
    els.questionText.textContent = question.question;

    if (question.code) {
      els.questionCodeText.textContent = question.code;
      els.questionCode.hidden = false;
    } else {
      els.questionCode.hidden = true;
      els.questionCodeText.textContent = '';
    }

    const fragment = document.createDocumentFragment();
    question.options.forEach((optionText, index) => {
      fragment.appendChild(optionMarkup({ index: index }, optionText, state.answers[state.current] === index));
    });
    els.optionsList.replaceChildren(fragment);

    const isLast = state.current === total - 1;
    els.prevBtn.disabled = state.current === 0;
    els.nextBtnLabel.textContent = isLast ? 'Review & Submit' : 'Next Question';

    const answered = state.answers[state.current] !== null && state.answers[state.current] !== undefined;
    if (answered) {
      showToastLabel('Answer saved');
    } else {
      showToastLabel('');
    }

    updatePalette();
    updateProgress();

    if (!prefersReducedMotion() && els.optionsList.animate) {
      els.optionsList.animate(
        [
          { opacity: 0.2, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ],
        { duration: 180, easing: 'ease-out' }
      );
    }
  }

  function selectOption(index) {
    if (state.submitting || state.current < 0) return;
    const question = state.questions[state.current];
    if (!question || index < 0 || index >= question.options.length) return;

    state.answers[state.current] = index;
    const optionButtons = els.optionsList.querySelectorAll('.option');
    optionButtons.forEach((button, buttonIndex) => {
      const selected = buttonIndex === index;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-checked', selected ? 'true' : 'false');
    });

    savePending();
    showToastLabel('Answer saved');
    updatePalette();
    updateProgress();
  }

  function goToQuestion(index) {
    if (state.submitting) return;
    const total = totalQuestions();
    const target = Math.min(Math.max(index, 0), total - 1);
    if (target === state.current) return;
    state.current = target;
    savePending();
    renderQuestion();
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function handleOptionKeys(event) {
    const key = event.key;
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(key)) return;
    const buttons = Array.from(els.optionsList.querySelectorAll('.option'));
    if (!buttons.length) return;
    const currentIndex = buttons.indexOf(document.activeElement);
    if (currentIndex === -1) return;
    event.preventDefault();
    let nextIndex = currentIndex;
    if (key === 'ArrowDown' || key === 'ArrowRight') nextIndex = (currentIndex + 1) % buttons.length;
    if (key === 'ArrowUp' || key === 'ArrowLeft') nextIndex = (currentIndex - 1 + buttons.length) % buttons.length;
    if (key === 'Home') nextIndex = 0;
    if (key === 'End') nextIndex = buttons.length - 1;
    selectOption(nextIndex);
    const updated = els.optionsList.querySelectorAll('.option')[nextIndex];
    if (updated) updated.focus();
  }

  /* ------------------------------ Modal ------------------------------ */

  function makeActionButton(action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn ' + (action.className || 'btn-outline');
    if (action.id) button.id = action.id;
    button.textContent = action.label;
    button.addEventListener('click', () => {
      if (action.onClick) action.onClick(button);
    });
    return button;
  }

  function openModal(options) {
    const opts = options || {};
    state.modalLastFocus = document.activeElement;
    state.modalDismissible = opts.dismissible !== false;
    state.modalCancel = opts.onCancel || null;
    state.modalBusy = false;

    els.modalIcon.className = 'modal-icon' + (opts.tone ? ' ' + opts.tone : '');
    els.modalIcon.innerHTML = opts.icon || '';
    els.modalTitle.textContent = opts.title || '';
    els.modalBody.replaceChildren();
    if (opts.body instanceof Node) {
      els.modalBody.appendChild(opts.body);
    } else if (typeof opts.body === 'string') {
      els.modalBody.innerHTML = opts.body;
    }
    els.modalActions.replaceChildren();
    (opts.actions || []).forEach((action) => {
      els.modalActions.appendChild(makeActionButton(action));
    });
    els.modalCloseBtn.hidden = !state.modalDismissible;

    state.modalOpen = true;
    els.modalLayer.hidden = false;
    document.body.style.overflow = 'hidden';
    window.requestAnimationFrame(() => {
      const focusTarget = els.modalActions.querySelector('.btn') || els.modal.querySelector('.modal-close');
      if (focusTarget) focusTarget.focus();
    });
  }

  function closeModal(force) {
    if (!state.modalOpen) return;
    if (state.modalBusy && !force) return;
    state.modalOpen = false;
    state.modalBusy = false;
    state.modalDismissible = true;
    state.modalCancel = null;
    els.modalLayer.hidden = true;
    document.body.style.overflow = '';
    if (state.modalLastFocus && typeof state.modalLastFocus.focus === 'function') {
      state.modalLastFocus.focus();
    }
    state.modalLastFocus = null;
  }

  function cancelModal() {
    if (!state.modalOpen || !state.modalDismissible) return;
    if (state.modalBusy) return;
    const callback = state.modalCancel;
    closeModal();
    if (callback) callback();
  }

  function trapModalFocus(event) {
    const focusable = Array.from(
      els.modal.querySelectorAll('button:not([disabled]):not([hidden]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((element) => element.offsetParent !== null);
    if (!focusable.length) {
      event.preventDefault();
      els.modal.focus();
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

  function addSummaryRow(container, label, value) {
    const row = document.createElement('div');
    row.className = 'summary-row';
    const left = document.createElement('span');
    left.textContent = label;
    const right = document.createElement('strong');
    right.textContent = value;
    row.appendChild(left);
    row.appendChild(right);
    container.appendChild(row);
  }

  function buildSubmitSummary(unanswered, answeredCount) {
    const total = totalQuestions();
    const fragment = document.createDocumentFragment();

    const intro = document.createElement('p');
    intro.textContent =
      unanswered.length === 0
        ? 'You have answered all questions. Check your details below before submitting.'
        : 'Some questions are still unanswered. Unanswered questions are marked as incorrect and score zero.';
    fragment.appendChild(intro);

    const box = document.createElement('div');
    box.className = 'summary-box';
    addSummaryRow(box, 'Student name', state.student.name);
    addSummaryRow(box, 'Register number', state.student.registerNumber);
    addSummaryRow(box, 'Answered', answeredCount + ' of ' + total);
    addSummaryRow(box, 'Unanswered', String(unanswered.length));
    fragment.appendChild(box);

    if (unanswered.length > 0) {
      const warning = document.createElement('div');
      warning.className = 'unanswered-box';
      const heading = document.createElement('strong');
      heading.textContent = 'Questions without an answer';
      warning.appendChild(heading);
      const list = document.createElement('div');
      list.className = 'unanswered-list';
      unanswered.forEach((questionIndex) => {
        const item = document.createElement('span');
        item.textContent = String(questionIndex + 1);
        list.appendChild(item);
      });
      warning.appendChild(list);
      fragment.appendChild(warning);
    }

    return fragment;
  }

  function requestSubmit() {
    if (state.submitting) return;
    const unanswered = [];
    state.answers.forEach((value, index) => {
      if (value === null || value === undefined) unanswered.push(index);
    });
    const answeredCount = state.answers.length - unanswered.length;

    if (answeredCount === 0) {
      openModal({
        icon: ICONS.info,
        tone: 'is-info',
        title: 'No answers selected yet',
        body: '<p>Please answer at least one question before submitting your test.</p>',
        actions: [{ label: 'Continue Test', className: 'btn-primary', onClick: function () { closeModal(); } }]
      });
      return;
    }

    const allAnswered = unanswered.length === 0;
    openModal({
      icon: allAnswered ? ICONS.submit : ICONS.warning,
      tone: allAnswered ? '' : 'is-warning',
      title: allAnswered ? 'Submit your test?' : 'You have unanswered questions',
      body: buildSubmitSummary(unanswered, answeredCount),
      actions: [
        {
          label: 'Keep Reviewing',
          className: 'btn-outline',
          onClick: function () {
            closeModal();
          }
        },
        {
          label: allAnswered ? 'Submit Test' : 'Submit Anyway',
          className: allAnswered ? 'btn-primary' : 'btn-warning',
          id: 'confirmSubmitBtn',
          onClick: function () {
            submitQuiz();
          }
        }
      ]
    });
  }

  function setModalButtonsDisabled(disabled) {
    els.modalActions.querySelectorAll('button').forEach((button) => {
      button.disabled = disabled;
    });
    els.modalCloseBtn.disabled = disabled;
  }

  async function submitQuiz() {
    if (state.submitting) return;
    state.submitting = true;
    state.modalBusy = true;
    setModalButtonsDisabled(true);
    els.modalDismissible = false;

    const confirmBtn = $('confirmSubmitBtn');
    if (confirmBtn) {
      confirmBtn.replaceChildren();
      const spinner = document.createElement('span');
      spinner.className = 'spinner';
      spinner.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.textContent = 'Submitting…';
      confirmBtn.appendChild(spinner);
      confirmBtn.appendChild(text);
    }

    try {
      const data = await api('/api/submit', {
        method: 'POST',
        body: JSON.stringify({
          name: state.student.name,
          registerNumber: state.student.registerNumber,
          answers: state.answers,
          startedAt: state.startedAt
        })
      });
      if (!data || !data.result) throw new Error('Unexpected response from the quiz service.');

      const result = data.result;
      storageRemove(localStorage, KEYS.pending);
      storageSet(sessionStorage, KEYS.sessionResult, result);
      storageSet(localStorage, KEYS.lastResult, result);
      state.lastResult = result;

      state.submitting = false;
      state.modalBusy = false;
      closeModal(true);
      renderResult(result);
    } catch (error) {
      state.submitting = false;
      state.modalBusy = false;
      state.modalDismissible = true;

      if (error.status === 409) {
        storageRemove(localStorage, KEYS.pending);
        openModal({
          icon: ICONS.warning,
          tone: 'is-warning',
          title: 'Already submitted',
          body: '<p>' + escapeHtml(error.message || 'This register number has already submitted the test.') + '</p><p>If you think this is a mistake, please contact your teacher so they can reset your attempt.</p>',
          actions: [
            {
              label: 'Back to Registration',
              className: 'btn-primary',
              onClick: function () {
                closeModal();
                returnToLanding(true);
              }
            }
          ]
        });
        return;
      }

      const networkIssue = Boolean(error.isNetwork);
      openModal({
        icon: ICONS.warning,
        tone: 'is-danger',
        title: 'Could not submit your test',
        body:
          '<p>' +
          escapeHtml(error.message || 'Something went wrong while submitting your answers.') +
          '</p><p>' +
          (networkIssue
            ? 'Your answers are still saved on this device. Check your internet connection, then try again.'
            : 'Your answers are still saved on this device. You can try again.') +
          '</p>',
        actions: [
          {
            label: 'Back to Test',
            className: 'btn-outline',
            onClick: function () {
              closeModal();
            }
          },
          {
            label: 'Try Again',
            className: 'btn-primary',
            onClick: function () {
              submitQuiz();
            }
          }
        ]
      });
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ------------------------------ Result ------------------------------ */

  function formatPercent(value) {
    const number = Number(value) || 0;
    return Number.isInteger(number) ? String(number) : number.toFixed(1).replace(/\.0$/, '');
  }

  function formatDuration(seconds) {
    const safe = Math.max(0, Math.round(Number(seconds) || 0));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const secs = safe % 60;
    if (hours > 0) return hours + 'h ' + minutes + 'm';
    if (minutes > 0) return minutes + 'm ' + String(secs).padStart(2, '0') + 's';
    return secs + 's';
  }

  function renderResult(result) {
    if (!result) return;
    const total = Number(result.total) || totalQuestions();
    const score = Number(result.score) || 0;
    const percentage = Math.max(0, Math.min(100, Number(result.percentage) || 0));
    const passMark = Number(result.passMark) || (state.config && state.config.passMark) || Math.ceil(total / 2);
    const passed = Boolean(result.passed);
    const firstName = normalizeName(result.name).split(' ')[0] || 'Student';

    let greeting;
    if (percentage >= 80) greeting = 'Outstanding, ' + firstName + '!';
    else if (percentage >= 60) greeting = 'Well done, ' + firstName + '!';
    else if (passed) greeting = 'Good effort, ' + firstName + '!';
    else greeting = 'Test completed, ' + firstName;

    $('resGreeting').textContent = greeting;
    $('resName').textContent = result.name;
    $('resReg').textContent = result.registerNumber;
    $('resScore').textContent = String(score);
    $('resTotal').textContent = String(total);
    $('resPercent').textContent = formatPercent(percentage) + '%';
    const statusEl = $('resStatus');
    statusEl.textContent = passed ? 'Pass' : 'Below Pass Mark';
    statusEl.classList.toggle('is-fail', !passed);
    $('resOutOf').textContent = 'Pass mark: ' + passMark + ' / ' + total;

    let message;
    if (percentage >= 90) message = 'Outstanding! Your understanding of VLSI and Verilog concepts is excellent.';
    else if (percentage >= 75) message = 'Great work! You have a strong grasp of the concepts. Keep it up.';
    else if (percentage >= 60) message = 'Good job! Review the topics you missed to make your understanding even stronger.';
    else if (passed) message = 'You have passed the test. A little more revision will make your concepts even stronger.';
    else message = 'Keep practising. Review CMOS logic, VLSI design flow, and Verilog modeling, then consult your teacher for guidance.';
    $('resMessage').textContent = message;

    $('resCorrect').textContent = String(Number(result.correct) || 0);
    $('resWrong').textContent = String(Number(result.incorrect) || 0);
    $('resSkipped').textContent = String(Number(result.unanswered) || 0);
    $('resTime').textContent = formatDuration(result.durationSeconds);

    const donut = $('scoreDonut');
    const colorEnd = passed ? 'var(--teal-400)' : '#f59e0b';
    const colorStart = passed ? 'var(--teal-700)' : '#d97706';
    donut.style.background =
      'conic-gradient(' + colorStart + ' 0%, ' + colorEnd + ' ' + percentage + '%, var(--slate-200) ' + percentage + '%)';
    donut.setAttribute(
      'aria-label',
      (result.name || 'Student') + ' scored ' + score + ' out of ' + total + ', ' + formatPercent(percentage) + ' percent'
    );

    showView('result');
  }

  function finishSession() {
    storageRemove(sessionStorage, KEYS.sessionResult);
    state.student = null;
    state.answers = [];
    state.current = 0;
    state.startedAt = null;
    state.submitting = false;
    els.registerForm.reset();
    clearFormMessages();
    updateLastResultBanner();
    showView('landing');
    window.setTimeout(function () {
      els.studentName.focus();
    }, 60);
  }

  function returnToLanding(clearPending) {
    if (clearPending) storageRemove(localStorage, KEYS.pending);
    storageRemove(sessionStorage, KEYS.sessionResult);
    state.student = null;
    state.answers = [];
    state.current = 0;
    state.startedAt = null;
    state.submitting = false;
    clearFormMessages();
    updateLastResultBanner();
    showView('landing');
  }

  /* ------------------------------ Events ------------------------------ */

  function bindEvents() {
    els.registerForm.addEventListener('submit', handleRegisterSubmit);

    els.studentName.addEventListener('input', function () {
      markFieldError(els.studentName, els.nameError, '');
      els.formError.hidden = true;
    });

    els.registerNumber.addEventListener('input', function () {
      const upper = els.registerNumber.value.toUpperCase();
      if (upper !== els.registerNumber.value) els.registerNumber.value = upper;
      markFieldError(els.registerNumber, els.regError, '');
      els.formError.hidden = true;
    });

    els.optionsList.addEventListener('click', function (event) {
      const button = event.target.closest('.option');
      if (!button) return;
      selectOption(parseInt(button.dataset.index, 10));
    });
    els.optionsList.addEventListener('keydown', handleOptionKeys);

    els.prevBtn.addEventListener('click', function () {
      goToQuestion(state.current - 1);
    });

    els.nextBtn.addEventListener('click', function () {
      if (state.current === totalQuestions() - 1) requestSubmit();
      else goToQuestion(state.current + 1);
    });

    els.questionPalette.addEventListener('click', function (event) {
      const button = event.target.closest('.palette-btn');
      if (!button) return;
      goToQuestion(parseInt(button.dataset.index, 10));
    });

    els.submitSideBtn.addEventListener('click', requestSubmit);

    els.modalCloseBtn.addEventListener('click', cancelModal);
    els.modalLayer.addEventListener('click', function (event) {
      if (event.target.closest('[data-modal-cancel]')) cancelModal();
    });

    document.addEventListener('keydown', function (event) {
      if (state.modalOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelModal();
        } else if (event.key === 'Tab') {
          trapModalFocus(event);
        }
        return;
      }

      if (activeView() !== 'quiz' || state.submitting) return;
      const target = event.target;
      const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key.toLowerCase();
      let index = -1;
      if (key === '1' || key === 'a') index = 0;
      if (key === '2' || key === 'b') index = 1;
      if (key === '3' || key === 'c') index = 2;
      if (key === '4' || key === 'd') index = 3;
      if (index >= 0) {
        event.preventDefault();
        selectOption(index);
      }
    });

    els.printResultBtn.addEventListener('click', function () {
      window.print();
    });

    els.finishBtn.addEventListener('click', finishSession);

    els.viewLastResult.addEventListener('click', function () {
      const last = state.lastResult || storageGet(localStorage, KEYS.lastResult);
      if (!last) {
        updateLastResultBanner();
        return;
      }
      renderResult(last);
    });
  }

  async function init() {
    bindEvents();
    updateLastResultBanner();

    const sessionResult = storageGet(sessionStorage, KEYS.sessionResult);
    if (sessionResult) {
      renderResult(sessionResult);
    }

    const pending = readPending();
    if (pending && pending.student) {
      els.studentName.value = normalizeName(pending.student.name);
      els.registerNumber.value = normalizeRegister(pending.student.registerNumber);
    }

    els.startBtn.disabled = true;
    try {
      await loadExamData();
    } catch (error) {
      state.serverReady = false;
      els.serverAlert.hidden = false;
      els.startBtn.disabled = true;
      setStartLoading(false);
      els.startBtn.disabled = true;
    }
  }

  init();
})();
