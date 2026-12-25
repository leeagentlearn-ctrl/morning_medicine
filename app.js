(() => {
  'use strict';

  const STORAGE_KEY = 'morning_med_app_v1';
  const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

  const DEFAULT_DATA = {
    settings: {
      medName: '아침 식사 후 약',
      medNote: '식사 후 물과 함께 복용하세요',
      alarmTime: '08:30',
      repeatMinutes: 15,
      soundEnabled: true
    },
    records: {}, // { 'YYYY-MM-DD': { takenAt: ISOString } }
    meta: {
      lastNotifiedDate: '',
      lastNotifiedAt: 0,
      snoozeUntil: 0
    }
  };

  let state = loadState();
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth();
  let selectedDateKey = toDateKey(new Date());
  let deferredInstallPrompt = null;
  let toastTimer = null;

  // DOM refs
  const el = {
    todayDateLabel: document.getElementById('todayDateLabel'),
    headerGreeting: document.getElementById('headerGreeting'),
    notifQuickBtn: document.getElementById('notifQuickBtn'),
    notifStatusDot: document.getElementById('notifStatusDot'),
    installBanner: document.getElementById('installBanner'),
    installBtn: document.getElementById('installBtn'),

    overdueBanner: document.getElementById('overdueBanner'),
    overdueTitle: document.getElementById('overdueTitle'),
    overdueDesc: document.getElementById('overdueDesc'),
    snoozeBtn: document.getElementById('snoozeBtn'),
    snoozeActiveBanner: document.getElementById('snoozeActiveBanner'),
    snoozeCountdownText: document.getElementById('snoozeCountdownText'),
    cancelSnoozeBtn: document.getElementById('cancelSnoozeBtn'),

    heroCard: document.getElementById('heroCard'),
    medTimeChip: document.getElementById('medTimeChip'),
    stateChip: document.getElementById('stateChip'),
    medNameDisplay: document.getElementById('medNameDisplay'),
    medNoteDisplay: document.getElementById('medNoteDisplay'),
    mainCheckBtn: document.getElementById('mainCheckBtn'),
    mainCheckLabel: document.getElementById('mainCheckLabel'),
    mainCheckSub: document.getElementById('mainCheckSub'),
    doneActions: document.getElementById('doneActions'),
    doneTimeText: document.getElementById('doneTimeText'),
    undoTodayBtn: document.getElementById('undoTodayBtn'),

    streakValue: document.getElementById('streakValue'),
    monthRateValue: document.getElementById('monthRateValue'),
    nextAlarmValue: document.getElementById('nextAlarmValue'),
    weekStrip: document.getElementById('weekStrip'),
    goHistoryBtn: document.getElementById('goHistoryBtn'),

    prevMonthBtn: document.getElementById('prevMonthBtn'),
    nextMonthBtn: document.getElementById('nextMonthBtn'),
    calendarMonthLabel: document.getElementById('calendarMonthLabel'),
    calendarGrid: document.getElementById('calendarGrid'),
    selectedDayTitle: document.getElementById('selectedDayTitle'),
    selectedDayStatus: document.getElementById('selectedDayStatus'),
    toggleSelectedDayBtn: document.getElementById('toggleSelectedDayBtn'),
    historyMonthCount: document.getElementById('historyMonthCount'),
    bestStreakValue: document.getElementById('bestStreakValue'),

    inputMedName: document.getElementById('inputMedName'),
    inputMedNote: document.getElementById('inputMedNote'),
    inputAlarmTime: document.getElementById('inputAlarmTime'),
    inputRepeatMinutes: document.getElementById('inputRepeatMinutes'),
    inputSoundEnabled: document.getElementById('inputSoundEnabled'),
    notifPermissionText: document.getElementById('notifPermissionText'),
    enableNotifBtn: document.getElementById('enableNotifBtn'),
    testNotifBtn: document.getElementById('testNotifBtn'),
    exportDataBtn: document.getElementById('exportDataBtn'),
    resetDataBtn: document.getElementById('resetDataBtn'),

    toast: document.getElementById('toast')
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_DATA);
      const parsed = JSON.parse(raw);
      return {
        settings: { ...DEFAULT_DATA.settings, ...(parsed.settings || {}) },
        records: parsed.records && typeof parsed.records === 'object' ? parsed.records : {},
        meta: { ...DEFAULT_DATA.meta, ...(parsed.meta || {}) }
      };
    } catch {
      return structuredClone(DEFAULT_DATA);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast('저장 공간에 기록하지 못했습니다.');
    }
  }

  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  function toDateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatKoreanDate(date) {
    return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 (${WEEKDAYS[date.getDay()]})`;
  }

  function formatTime(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function formatKoreanTime(isoString) {
    const d = new Date(isoString);
    const h = d.getHours();
    const m = pad2(d.getMinutes());
    const period = h < 12 ? '오전' : '오후';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${period} ${hour12}:${m}`;
  }

  function formatAlarmDisplay(hhmm) {
    const [h, m] = (hhmm || '08:30').split(':').map(Number);
    const period = h < 12 ? '오전' : '오후';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${period} ${hour12}:${pad2(m)}`;
  }

  function getTodayAlarmDate(now = new Date()) {
    const [h, m] = (state.settings.alarmTime || '08:30').split(':').map(Number);
    const target = new Date(now);
    target.setHours(h, m, 0, 0);
    return target;
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
    }, 2400);
  }

  function playChime() {
    if (!state.settings.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.14;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.34);
      });
    } catch {
      // Ignore audio autoplay blocks silently
    }
  }

  async function sendBrowserNotification(title, body) {
    playChime();
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      showToast(`${title} — ${body}`);
      return false;
    }

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, {
            body,
            icon: './icon.svg',
            badge: './icon.svg',
            tag: 'morning-med-reminder',
            renotify: true
          });
          return true;
        }
      }
      new Notification(title, { body, icon: './icon.svg' });
      return true;
    } catch {
      try {
        new Notification(title, { body, icon: './icon.svg' });
        return true;
      } catch {
        showToast(`${title} — ${body}`);
        return false;
      }
    }
  }

  function calculateStreak() {
    const today = new Date();
    const todayKey = toDateKey(today);
    let streak = 0;
    const cursor = new Date(today);
    cursor.setHours(0, 0, 0, 0);

    // If today isn't taken yet, allow streak to count from yesterday so it doesn't look broken in the morning
    if (!state.records[todayKey]) {
      cursor.setDate(cursor.getDate() - 1);
    }

    while (state.records[toDateKey(cursor)]) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function calculateBestStreak() {
    const keys = Object.keys(state.records).sort();
    if (keys.length === 0) return 0;
    let best = 1;
    let current = 1;
    for (let i = 1; i < keys.length; i++) {
      const prev = parseDateKey(keys[i - 1]);
      const curr = parseDateKey(keys[i]);
      const diffDays = Math.round((curr - prev) / 86400000);
      if (diffDays === 1) {
        current += 1;
        if (current > best) best = current;
      } else if (diffDays > 1) {
        current = 1;
      }
    }
    return best;
  }

  function getMonthStats(year, month) {
    const today = new Date();
    const isCurrentMonth = year === today.getFullYear() && month === today.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const denominator = isCurrentMonth ? today.getDate() : daysInMonth;
    let count = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${pad2(month + 1)}-${pad2(d)}`;
      if (state.records[key]) count += 1;
    }
    const rate = denominator > 0 ? Math.min(100, Math.round((count / denominator) * 100)) : 0;
    return { count, rate };
  }

  function getGreeting(now = new Date()) {
    const hour = now.getHours();
    const todayKey = toDateKey(now);
    if (state.records[todayKey]) return '오늘도 잘 챙겨 드셨어요';
    if (hour < 11) return '좋은 아침이에요';
    if (hour < 18) return '오늘 약 드셨나요?';
    return '오늘 복약을 확인해 주세요';
  }

  function renderHeader(now = new Date()) {
    el.todayDateLabel.textContent = formatKoreanDate(now);
    el.headerGreeting.textContent = getGreeting(now);

    if (!('Notification' in window)) {
      el.notifStatusDot.className = 'status-dot warn';
    } else if (Notification.permission === 'granted') {
      el.notifStatusDot.className = 'status-dot on';
    } else {
      el.notifStatusDot.className = 'status-dot warn';
    }
  }

  function renderToday(now = new Date()) {
    const todayKey = toDateKey(now);
    const record = state.records[todayKey];
    const isDone = Boolean(record);
    const alarmDate = getTodayAlarmDate(now);
    const isOverdue = !isDone && now >= alarmDate;
    const isSnoozed = !isDone && state.meta.snoozeUntil > now.getTime();

    el.medNameDisplay.textContent = state.settings.medName || '아침 식사 후 약';
    el.medNoteDisplay.textContent = state.settings.medNote || '식사 후 물과 함께 복용하세요';
    el.medTimeChip.textContent = `매일 ${formatAlarmDisplay(state.settings.alarmTime)}`;

    el.heroCard.classList.toggle('done', isDone);
    el.mainCheckBtn.classList.toggle('is-done', isDone);

    if (isDone) {
      el.stateChip.textContent = '복약 완료';
      el.mainCheckLabel.textContent = '복약 완료!';
      el.mainCheckSub.textContent = '오늘도 건강 챙기기 성공';
      el.doneActions.classList.remove('hidden');
      el.doneTimeText.textContent = `오늘 ${formatKoreanTime(record.takenAt)}에 복약을 완료했어요`;
    } else {
      el.stateChip.textContent = isOverdue ? '복약 필요' : '복약 대기';
      el.mainCheckLabel.textContent = '복약 완료하기';
      el.mainCheckSub.textContent = '눌러서 오늘 복약을 기록하세요';
      el.doneActions.classList.add('hidden');
    }

    el.overdueBanner.classList.toggle('hidden', !isOverdue || isSnoozed);
    if (isOverdue && !isSnoozed) {
      const diffMin = Math.floor((now - alarmDate) / 60000);
      el.overdueTitle.textContent = diffMin >= 60
        ? `알림 시각이 ${Math.floor(diffMin / 60)}시간 지났어요`
        : diffMin > 0
          ? `알림 시각이 ${diffMin}분 지났어요`
          : '지금 약을 드실 시간이에요!';
      el.overdueDesc.textContent = `${state.settings.medName} 복용 후 완료 버튼을 눌러 주세요.`;
    }

    el.snoozeActiveBanner.classList.toggle('hidden', !isSnoozed);
    if (isSnoozed) {
      const remainMin = Math.max(1, Math.ceil((state.meta.snoozeUntil - now.getTime()) / 60000));
      const untilTime = formatTime(new Date(state.meta.snoozeUntil));
      el.snoozeCountdownText.textContent = `재알림 예정: ${untilTime} (약 ${remainMin}분 후)`;
    }

    // Stats
    const streak = calculateStreak();
    const monthStats = getMonthStats(now.getFullYear(), now.getMonth());
    el.streakValue.textContent = String(streak);
    el.monthRateValue.textContent = String(monthStats.rate);

    if (isDone) {
      el.nextAlarmValue.textContent = `내일 ${state.settings.alarmTime}`;
    } else if (isSnoozed) {
      el.nextAlarmValue.textContent = formatTime(new Date(state.meta.snoozeUntil));
    } else if (now < alarmDate) {
      el.nextAlarmValue.textContent = state.settings.alarmTime;
    } else {
      el.nextAlarmValue.textContent = '지금';
    }

    renderWeekStrip(now);
  }

  function renderWeekStrip(now = new Date()) {
    const todayKey = toDateKey(now);
    const frag = document.createDocumentFragment();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = toDateKey(d);
      const isToday = key === todayKey;
      const isDone = Boolean(state.records[key]);

      const item = document.createElement('div');
      item.className = `week-day${isToday ? ' today' : ''}`;

      const label = document.createElement('span');
      label.textContent = isToday ? '오늘' : WEEKDAYS[d.getDay()];

      const dot = document.createElement('span');
      if (isDone) {
        dot.className = 'week-dot done';
        dot.textContent = '✓';
      } else if (isToday) {
        dot.className = 'week-dot today-pending';
        dot.textContent = String(d.getDate());
      } else {
        dot.className = 'week-dot';
        dot.textContent = String(d.getDate());
      }

      item.append(label, dot);
      frag.appendChild(item);
    }
    el.weekStrip.innerHTML = '';
    el.weekStrip.appendChild(frag);
  }

  function renderCalendar() {
    const today = new Date();
    const todayKey = toDateKey(today);
    el.calendarMonthLabel.textContent = `${viewYear}년 ${viewMonth + 1}월`;

    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const frag = document.createDocumentFragment();

    for (let i = 0; i < firstDay; i++) {
      const empty = document.createElement('div');
      empty.className = 'cal-cell empty';
      frag.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`;
      const isToday = key === todayKey;
      const isFuture = key > todayKey;
      const isDone = Boolean(state.records[key]);
      const isSelected = key === selectedDateKey;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-cell';
      if (isDone) btn.classList.add('done');
      else if (isFuture) btn.classList.add('future');
      else if (!isToday) btn.classList.add('missed');
      if (isToday) btn.classList.add('today');
      if (isSelected) btn.classList.add('selected');

      const num = document.createElement('span');
      num.textContent = String(day);
      btn.appendChild(num);

      if (isDone) {
        const mark = document.createElement('span');
        mark.className = 'cal-cell-mark';
        mark.textContent = '✓';
        btn.appendChild(mark);
      }

      btn.addEventListener('click', () => {
        selectedDateKey = key;
        renderCalendar();
      });

      frag.appendChild(btn);
    }

    el.calendarGrid.innerHTML = '';
    el.calendarGrid.appendChild(frag);

    renderSelectedDay();
    const monthStats = getMonthStats(viewYear, viewMonth);
    el.historyMonthCount.textContent = String(monthStats.count);
    el.bestStreakValue.textContent = String(calculateBestStreak());
  }

  function renderSelectedDay() {
    const todayKey = toDateKey(new Date());
    const dateObj = parseDateKey(selectedDateKey);
    const record = state.records[selectedDateKey];
    const isFuture = selectedDateKey > todayKey;

    el.selectedDayTitle.textContent = formatKoreanDate(dateObj);
    if (record) {
      el.selectedDayStatus.textContent = `${formatKoreanTime(record.takenAt)}에 복약 완료`;
      el.toggleSelectedDayBtn.textContent = '기록 취소';
      el.toggleSelectedDayBtn.disabled = false;
    } else if (isFuture) {
      el.selectedDayStatus.textContent = '아직 다가오지 않은 날짜입니다.';
      el.toggleSelectedDayBtn.textContent = '기록 불가';
      el.toggleSelectedDayBtn.disabled = true;
    } else {
      el.selectedDayStatus.textContent = '복약 기록이 없습니다.';
      el.toggleSelectedDayBtn.textContent = '완료로 기록';
      el.toggleSelectedDayBtn.disabled = false;
    }
  }

  function renderSettings() {
    el.inputMedName.value = state.settings.medName;
    el.inputMedNote.value = state.settings.medNote;
    el.inputAlarmTime.value = state.settings.alarmTime;
    el.inputRepeatMinutes.value = String(state.settings.repeatMinutes);
    el.inputSoundEnabled.checked = Boolean(state.settings.soundEnabled);

    if (!('Notification' in window)) {
      el.notifPermissionText.textContent = '이 브라우저는 시스템 알림을 지원하지 않습니다. (화면 내 알림 및 소리로 안내합니다)';
      el.enableNotifBtn.disabled = true;
    } else if (Notification.permission === 'granted') {
      el.notifPermissionText.textContent = '알림이 켜져 있습니다. 매일 설정한 시각에 알려드려요.';
      el.enableNotifBtn.textContent = '알림 켜짐';
      el.enableNotifBtn.disabled = true;
    } else if (Notification.permission === 'denied') {
      el.notifPermissionText.textContent = '알림이 차단되어 있습니다. 브라우저 사이트 설정에서 알림을 허용해 주세요.';
      el.enableNotifBtn.textContent = '차단됨';
      el.enableNotifBtn.disabled = true;
    } else {
      el.notifPermissionText.textContent = '아직 알림 권한이 꺼져 있습니다. 아래 버튼을 눌러 켜세요.';
      el.enableNotifBtn.textContent = '알림 허용';
      el.enableNotifBtn.disabled = false;
    }
  }

  function renderAll() {
    const now = new Date();
    renderHeader(now);
    renderToday(now);
    renderCalendar();
    renderSettings();
  }

  function switchTab(tabId) {
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === tabId);
    });
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    if (tabId === 'tabHistory') {
      renderCalendar();
    } else if (tabId === 'tabSettings') {
      renderSettings();
    }
  }

  function markTodayTaken() {
    const now = new Date();
    const todayKey = toDateKey(now);
    if (state.records[todayKey]) {
      showToast('오늘 복약은 이미 완료되었습니다.');
      return;
    }
    state.records[todayKey] = { takenAt: now.toISOString() };
    state.meta.snoozeUntil = 0;
    selectedDateKey = todayKey;
    saveState();
    playChime();
    renderAll();
    showToast('복약 완료! 오늘도 잘 챙겨 드셨어요.');
  }

  function undoTodayTaken() {
    const todayKey = toDateKey(new Date());
    if (!state.records[todayKey]) return;
    delete state.records[todayKey];
    saveState();
    renderAll();
    showToast('오늘 복약 기록을 취소했습니다.');
  }

  function checkReminders() {
    const now = new Date();
    const todayKey = toDateKey(now);

    if (state.records[todayKey]) {
      state.meta.snoozeUntil = 0;
      renderToday(now);
      renderHeader(now);
      return;
    }

    const alarmDate = getTodayAlarmDate(now);
    const nowMs = now.getTime();

    // 1) Handle active snooze trigger
    if (state.meta.snoozeUntil > 0 && nowMs >= state.meta.snoozeUntil) {
      state.meta.snoozeUntil = 0;
      state.meta.lastNotifiedDate = todayKey;
      state.meta.lastNotifiedAt = nowMs;
      saveState();
      sendBrowserNotification(
        '다시 알려드려요 · 복약 시간',
        `${state.settings.medName} — 잊지 말고 복용 후 완료 버튼을 눌러 주세요.`
      );
      renderToday(now);
      return;
    }

    // 2) Initial daily alarm trigger
    if (now >= alarmDate && state.meta.lastNotifiedDate !== todayKey && state.meta.snoozeUntil === 0) {
      state.meta.lastNotifiedDate = todayKey;
      state.meta.lastNotifiedAt = nowMs;
      saveState();
      sendBrowserNotification(
        `복약 시간이에요 (${state.settings.alarmTime})`,
        `${state.settings.medName} — ${state.settings.medNote}`
      );
      renderToday(now);
      return;
    }

    // 3) Auto repeat reminder while not taken
    const repeatMin = Number(state.settings.repeatMinutes) || 0;
    if (
      repeatMin > 0 &&
      now >= alarmDate &&
      state.meta.snoozeUntil === 0 &&
      state.meta.lastNotifiedDate === todayKey &&
      nowMs - state.meta.lastNotifiedAt >= repeatMin * 60000
    ) {
      state.meta.lastNotifiedAt = nowMs;
      saveState();
      sendBrowserNotification(
        '아직 복약 완료 전이에요',
        `${state.settings.medName} — 식사 후 약을 드셨다면 체크해 주세요.`
      );
    }

    renderToday(now);
    renderHeader(now);
  }

  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    el.notifQuickBtn.addEventListener('click', () => switchTab('tabSettings'));
    el.goHistoryBtn.addEventListener('click', () => switchTab('tabHistory'));

    el.mainCheckBtn.addEventListener('click', () => {
      const todayKey = toDateKey(new Date());
      if (state.records[todayKey]) {
        showToast(`오늘 ${formatKoreanTime(state.records[todayKey].takenAt)}에 복약을 완료했어요.`);
      } else {
        markTodayTaken();
      }
    });

    el.undoTodayBtn.addEventListener('click', undoTodayTaken);

    el.snoozeBtn.addEventListener('click', () => {
      state.meta.snoozeUntil = Date.now() + 10 * 60 * 1000;
      saveState();
      renderToday();
      showToast('10분 뒤에 다시 알려드릴게요.');
    });

    el.cancelSnoozeBtn.addEventListener('click', () => {
      state.meta.snoozeUntil = 0;
      saveState();
      renderToday();
      showToast('재알림을 취소했습니다.');
    });

    el.prevMonthBtn.addEventListener('click', () => {
      viewMonth -= 1;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear -= 1;
      }
      renderCalendar();
    });

    el.nextMonthBtn.addEventListener('click', () => {
      viewMonth += 1;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear += 1;
      }
      renderCalendar();
    });

    el.toggleSelectedDayBtn.addEventListener('click', () => {
      const todayKey = toDateKey(new Date());
      if (selectedDateKey > todayKey) return;
      if (state.records[selectedDateKey]) {
        delete state.records[selectedDateKey];
        showToast('선택한 날짜의 기록을 취소했습니다.');
      } else {
        const d = parseDateKey(selectedDateKey);
        const now = new Date();
        d.setHours(now.getHours(), now.getMinutes(), 0, 0);
        state.records[selectedDateKey] = { takenAt: d.toISOString() };
        if (selectedDateKey === todayKey) state.meta.snoozeUntil = 0;
        showToast('복약 완료로 기록했습니다.');
      }
      saveState();
      renderAll();
    });

    // Settings auto-save
    el.inputMedName.addEventListener('change', () => {
      state.settings.medName = el.inputMedName.value.trim() || DEFAULT_DATA.settings.medName;
      saveState();
      renderToday();
      showToast('약 이름을 저장했습니다.');
    });

    el.inputMedNote.addEventListener('change', () => {
      state.settings.medNote = el.inputMedNote.value.trim() || DEFAULT_DATA.settings.medNote;
      saveState();
      renderToday();
      showToast('복용 메모를 저장했습니다.');
    });

    el.inputAlarmTime.addEventListener('change', () => {
      if (!el.inputAlarmTime.value) return;
      state.settings.alarmTime = el.inputAlarmTime.value;
      // Reset today's notification flag so newly chosen future time can fire today
      if (getTodayAlarmDate(new Date()) > new Date()) {
        state.meta.lastNotifiedDate = '';
      }
      saveState();
      renderToday();
      showToast(`알림 시각을 ${state.settings.alarmTime}로 변경했습니다.`);
    });

    el.inputRepeatMinutes.addEventListener('change', () => {
      state.settings.repeatMinutes = Number(el.inputRepeatMinutes.value);
      saveState();
      showToast('재알림 간격을 저장했습니다.');
    });

    el.inputSoundEnabled.addEventListener('change', () => {
      state.settings.soundEnabled = el.inputSoundEnabled.checked;
      saveState();
      if (state.settings.soundEnabled) playChime();
    });

    el.enableNotifBtn.addEventListener('click', async () => {
      if (!('Notification' in window)) return;
      try {
        const permission = await Notification.requestPermission();
        renderHeader();
        renderSettings();
        if (permission === 'granted') {
          showToast('알림이 허용되었습니다!');
          sendBrowserNotification('아침 복약 체크 알림 켜짐', '매일 설정하신 아침 시각에 알려드릴게요.');
        } else {
          showToast('알림 권한이 허용되지 않았습니다.');
        }
      } catch {
        showToast('알림 요청 중 문제가 발생했습니다.');
      }
    });

    el.testNotifBtn.addEventListener('click', () => {
      sendBrowserNotification(
        '테스트 알림 · 아침 복약 체크',
        `${state.settings.medName} — 매일 ${formatAlarmDisplay(state.settings.alarmTime)}에 알려드려요.`
      );
    });

    el.exportDataBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `아침복약기록_${toDateKey(new Date())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('기록 파일을 내려받았습니다.');
    });

    el.resetDataBtn.addEventListener('click', () => {
      if (!confirm('저장된 모든 복약 기록을 삭제할까요? 이 작업은 되돌릴 수 없습니다.')) return;
      state.records = {};
      state.meta.snoozeUntil = 0;
      saveState();
      renderAll();
      showToast('복약 기록을 초기화했습니다.');
    });

    // PWA install prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      el.installBanner.classList.remove('hidden');
    });

    el.installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      el.installBanner.classList.add('hidden');
    });

    window.addEventListener('appinstalled', () => {
      el.installBanner.classList.add('hidden');
      showToast('홈 화면에 앱이 설치되었습니다!');
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkReminders();
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent fallback if SW registration is unavailable
      });
    }
  }

  // Init
  bindEvents();
  renderAll();
  registerServiceWorker();
  setInterval(checkReminders, 15000);
})();
