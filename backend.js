/* VLSI Using Verilog — backend adapter.
 *
 * - On GitHub Pages (…github.io): talks to Supabase using the public settings in config.js.
 * - Everywhere else (this PC / LAN): uses the original PowerShell server's /api endpoints.
 */
(function () {
  'use strict';

  const cfg = window.QUIZ_CONFIG || {};
  const TEACHER_KEY_STORAGE = 'vlsi_teacher_key_v1';
  const cloud =
    /\.github\.io$/i.test(window.location.hostname) &&
    typeof cfg.supabaseUrl === 'string' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.supabaseUrl) &&
    typeof cfg.supabaseAnonKey === 'string' && cfg.supabaseAnonKey.length > 20;

  function cleanMessage(message) {
    const text = String(message || '').trim();
    if (!text) return 'Request failed. Please try again.';
    return text.split('\n')[0];
  }

  async function rpc(name, args) {
    const base = String(cfg.supabaseUrl).replace(/\/+$/, '');
    let response;
    try {
      response = await fetch(base + '/rest/v1/rpc/' + name, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          apikey: cfg.supabaseAnonKey,
          Authorization: 'Bearer ' + cfg.supabaseAnonKey
        },
        body: JSON.stringify(args || {})
      });
    } catch (networkError) {
      const error = new Error('Unable to reach the quiz service. Check your internet connection and try again.');
      error.isNetwork = true;
      throw error;
    }

    let data = null;
    try {
      data = await response.json();
    } catch (parseError) {
      data = null;
    }

    if (!response.ok) {
      const raw = data && (data.message || data.error_description || data.hint || data.error);
      const error = new Error(cleanMessage(raw));
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }

  function getTeacherKey() {
    try {
      return sessionStorage.getItem(TEACHER_KEY_STORAGE) || '';
    } catch (error) {
      return '';
    }
  }

  function setTeacherKey(key) {
    try {
      if (key) sessionStorage.setItem(TEACHER_KEY_STORAGE, key);
      else sessionStorage.removeItem(TEACHER_KEY_STORAGE);
    } catch (error) {
      /* ignore storage errors */
    }
  }

  async function requestCloud(path, method, body) {
    const verb = String(method || 'GET').toUpperCase();

    if (path === '/api/config' && verb === 'GET') {
      return rpc('get_exam_config', {});
    }
    if (path === '/api/questions' && verb === 'GET') {
      return rpc('get_exam_questions', {});
    }
    if (path === '/api/check-register' && verb === 'POST') {
      return rpc('check_register', { p_register: body && body.registerNumber });
    }
    if (path === '/api/submit' && verb === 'POST') {
      return rpc('submit_quiz', {
        p_name: body && body.name,
        p_register: body && body.registerNumber,
        p_answers: body && body.answers,
        p_started_at: body && body.startedAt
      });
    }
    if (path === '/api/results' && verb === 'GET') {
      return rpc('teacher_results', { p_key: getTeacherKey() });
    }
    if (path === '/api/results' && verb === 'DELETE') {
      return rpc('teacher_clear_results', { p_key: getTeacherKey() });
    }
    if (path.indexOf('/api/results/') === 0 && verb === 'DELETE') {
      return rpc('teacher_delete_result', {
        p_key: getTeacherKey(),
        p_id: decodeURIComponent(path.slice('/api/results/'.length))
      });
    }

    const notFound = new Error('Unknown request.');
    notFound.status = 404;
    throw notFound;
  }

  async function requestLocal(path, method, body) {
    const opts = {
      method: method || 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    };
    if (body !== undefined && body !== null) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(path, opts);
    } catch (networkError) {
      const error = new Error('Unable to reach the quiz server. Please check that the server is running.');
      error.isNetwork = true;
      throw error;
    }

    let data = null;
    try {
      data = await response.json();
    } catch (parseError) {
      data = null;
    }
    if (!response.ok) {
      const error = new Error((data && data.error) || 'Request failed. Please try again.');
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data || {};
  }

  window.QuizBackend = {
    cloud: cloud,
    request: function (path, method, body) {
      return cloud ? requestCloud(path, method, body) : requestLocal(path, method, body);
    },
    rpc: rpc,
    getTeacherKey: getTeacherKey,
    setTeacherKey: setTeacherKey,
    getShareUrl: function () {
      try {
        return new URL('./', window.location.href).href;
      } catch (error) {
        return window.location.origin + '/';
      }
    }
  };
})();
