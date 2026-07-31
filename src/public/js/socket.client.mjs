/**
 * socket.client.mjs — Smart Socket Client
 * ════════════════════════════════════════════════════════════════════
 * Bộ xử lý socket realtime phía client — plug-and-play cho mọi page.
 *
 * Cách dùng cơ bản (trong bất kỳ EJS view nào):
 * ─────────────────────────────────────────────
 *   <script type="module">
 *     import { createSocketClient } from '/public/js/socket.client.mjs';
 *
 *     const sc = createSocketClient({
 *       statusEl: '#conn-status',   // element hiển thị trạng thái (tuỳ chọn)
 *       onConnect()    { console.log('connected'); },
 *       onDisconnect() { console.log('disconnected'); },
 *     });
 *
 *     // Lắng nghe event bất kỳ:
 *     sc.on('profile:created', (profile) => { ... });
 *     sc.on('share:joined',    (data)    => { ... });
 *
 *     // Gửi event:
 *     sc.emit('server:ping', Date.now());
 *
 *     // Huỷ đăng ký:
 *     sc.off('profile:created', handler);
 *   </script>
 *
 * Tích hợp với dashboard hiện tại (không cần đổi gì trong dashboard.ejs):
 * ─────────────────────────────────────────────────────────────────────────
 *   Xem phần "LEGACY GLOBAL MODE" ở cuối file.
 *
 * src/public/js/socket.client.mjs
 */

// ── Hằng số ──────────────────────────────────────────────────────────
const RECONNECT_DELAY_MS = 3000;
const PING_INTERVAL_MS   = 30000;

// ── Smart Socket Client factory ──────────────────────────────────────
export function createSocketClient(options = {}) {
  const {
    statusEl      = null,   // CSS selector hoặc DOM element để cập nhật trạng thái
    onConnect     = null,
    onDisconnect  = null,
    autoReconnect = true,
    debug         = false,
  } = options;

  // ── Nội bộ ───────────────────────────────────────────────────────
  const _handlers = new Map();   // event → Set<handler>
  let   _socket   = null;
  let   _pingTimer = null;
  let   _latency   = 0;

  function _log(...args) {
    if (debug) console.log('[SocketClient]', ...args);
  }

  function _getStatusEl() {
    if (!statusEl) return null;
    if (typeof statusEl === 'string') return document.querySelector(statusEl);
    return statusEl;
  }

  function _setStatus(text, connected) {
    const el = _getStatusEl();
    if (!el) return;
    el.textContent = text;
    el.dataset.connected = connected ? '1' : '0';
  }

  function _startPing() {
    _pingTimer = setInterval(() => {
      if (_socket?.connected) {
        const ts = Date.now();
        _socket.emit('server:ping', ts);
      }
    }, PING_INTERVAL_MS);
  }

  function _stopPing() {
    if (_pingTimer) { clearInterval(_pingTimer); _pingTimer = null; }
  }

  function _dispatch(event, data) {
    const handlers = _handlers.get(event);
    if (!handlers) return;
    for (const fn of handlers) {
      try { fn(data); } catch (err) { console.error(`[SocketClient] handler error (${event}):`, err); }
    }
  }

  // ── Khởi tạo kết nối ─────────────────────────────────────────────
  function _init() {
    // Dùng socket.io CDN đã load sẵn trong layout
    if (typeof io === 'undefined') {
      console.error('[SocketClient] socket.io chưa được load. Kiểm tra layout.ejs có thẻ <script src="/socket.io/socket.io.js">?');
      return;
    }

    _socket = io({ autoConnect: true, reconnection: autoReconnect, reconnectionDelay: RECONNECT_DELAY_MS });

    // ── System events ───────────────────────────────────────────
    _socket.on('connect', () => {
      _log('connected', _socket.id);
      _setStatus('Kết nối', true);
      _startPing();
      onConnect?.(_socket);
      _dispatch('connect', { socketId: _socket.id });
    });

    _socket.on('disconnect', (reason) => {
      _log('disconnected', reason);
      _setStatus('Mất kết nối', false);
      _stopPing();
      onDisconnect?.(reason);
      _dispatch('disconnect', { reason });
    });

    _socket.on('connect_error', (err) => {
      _log('connect_error', err.message);
      _setStatus('Lỗi kết nối', false);
      _dispatch('connect_error', { message: err.message });
    });

    // ── Server events tự động forward tới handlers ──────────────
    _socket.onAny((event, data) => {
      _log('←', event, data);
      _dispatch(event, data);
    });

    // ── Pong (đo độ trễ) ────────────────────────────────────────
    _socket.on('server:pong', ({ clientTs }) => {
      _latency = Date.now() - clientTs;
      _log(`latency: ${_latency}ms`);
      _dispatch('server:latency', { latency: _latency });
    });
  }

  // ── Public API ────────────────────────────────────────────────────
  const client = {
    /** Đăng ký handler cho 1 event */
    on(event, handler) {
      if (!_handlers.has(event)) _handlers.set(event, new Set());
      _handlers.get(event).add(handler);
      return client;   // chainable
    },

    /** Huỷ đăng ký handler */
    off(event, handler) {
      if (handler) {
        _handlers.get(event)?.delete(handler);
      } else {
        _handlers.delete(event);
      }
      return client;
    },

    /** Đăng ký handler chỉ chạy 1 lần */
    once(event, handler) {
      const wrapper = (data) => { handler(data); client.off(event, wrapper); };
      return client.on(event, wrapper);
    },

    /** Gửi event lên server */
    emit(event, data) {
      if (!_socket?.connected) {
        console.warn(`[SocketClient] emit '${event}' nhưng chưa kết nối.`);
        return client;
      }
      _log('→', event, data);
      _socket.emit(event, data);
      return client;
    },

    /** Đăng ký theo dõi một session cụ thể (share feature) */
    watchSession(sessionId) {
      return client.emit('share:watch', { sessionId });
    },

    /** Huỷ theo dõi session */
    unwatchSession(sessionId) {
      return client.emit('share:unwatch', { sessionId });
    },

    /** Subscribe session (từ trang /share — phía học sinh) */
    subscribeSession(sessionId) {
      return client.emit('share:session:subscribe', { sessionId });
    },

    /** Lấy độ trễ hiện tại (ms) */
    get latency() { return _latency; },

    /** Trạng thái kết nối */
    get connected() { return _socket?.connected ?? false; },

    /** Socket.IO raw instance (nếu cần dùng API nâng cao) */
    get socket() { return _socket; },
  };

  // Khởi tạo ngay
  _init();
  return client;
}

// ════════════════════════════════════════════════════════════════════
//  LEGACY GLOBAL MODE
//  Tương thích ngược với dashboard.ejs hiện tại — dùng `const socket = io()`
//  Chỉ cần include file này TRƯỚC đoạn socket code trong dashboard.ejs
//  để có thêm feature auto-reconnect status, nhưng KHÔNG bắt buộc.
// ════════════════════════════════════════════════════════════════════
// Không export gì thêm — xem createSocketClient() ở trên.
