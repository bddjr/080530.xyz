{
  const DEFAULT_BIRTH = { year: 2008, month: 5, day: 30 };
  const DEFAULT_TZ = 'Asia/Shanghai';
  const BIRTH_KEY = 'birthday-date';
  const TZ_KEY = 'birthday-timezone';

  const pad2 = n => (n > 9 ? '' + n : '0' + n);

  const partsFmtCache = new Map();
  const weekdayFmtCache = new Map();

  const getParts = (date, tz) => {
    let fmt = partsFmtCache.get(tz);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
      partsFmtCache.set(tz, fmt);
    }
    const raw = {};
    for (const p of fmt.formatToParts(date)) {
      if (p.type !== 'literal') raw[p.type] = p.value;
    }
    let hour = parseInt(raw.hour, 10);
    if (hour === 24) hour = 0;
    return {
      year: parseInt(raw.year, 10),
      month: parseInt(raw.month, 10),
      day: parseInt(raw.day, 10),
      hour: hour,
      minute: parseInt(raw.minute, 10),
      second: parseInt(raw.second, 10)
    };
  };
  const getOffsetMinutes = (tz, date) => {
    const p = getParts(date, tz);
    const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const actual = Math.floor(date.getTime() / 1000) * 1000;
    return Math.round((asUTC - actual) / 60000);
  };
  const daysInMonth = (year, month) => {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  };
  const clampedDay = (year, month, day) => {
    return Math.min(day, daysInMonth(year, month));
  };
  const isValidDate = (y, m, d) => {
    if (!Number.isInteger(y) || y < 1 || y > 9999) return false;
    if (!Number.isInteger(m) || m < 1 || m > 12) return false;
    if (!Number.isInteger(d) || d < 1 || d > daysInMonth(y, m)) return false;
    return true;
  };

  /* ---------- 状态 ---------- */
  let BIRTH = { ...DEFAULT_BIRTH };
  let currentTz = DEFAULT_TZ;
  let birthTs = 0;        // 出生时刻（按当前时区），配置变化时重算
  let birthDayIndex = 0;  // 出生日距 1970-01-01 的日历天数
  let targetTs = null;    // 下次生日时刻
  let targetYear = 0;     // 下次生日所在年份

  /* 生日纪念日取当地日历日的第一个时刻。零点可能被夏令时跳过或重复，
     先把附近的偏移都列出来，再选不早于当地零点的最早候选时刻。 */
  const anniversaryCache = new Map();
  const anniversaryTs = (year, tz) => {
    const key = `${year}|${tz}`;
    if (anniversaryCache.has(key)) return anniversaryCache.get(key);
    const day = clampedDay(year, BIRTH.month, BIRTH.day);
    const naive = Date.UTC(year, BIRTH.month - 1, day);
    const offsets = new Set();
    const learn = stamp => offsets.add(getOffsetMinutes(tz, new Date(stamp)));
    for (let hour = -48; hour <= 48; hour += 6) learn(naive + hour * 3600000);
    for (let pass = 0; pass < 3; pass++) {
      for (const offset of Array.from(offsets)) learn(naive - offset * 60000);
    }
    let ts = null;
    for (const offset of offsets) {
      const candidate = naive - offset * 60000;
      if (candidate + getOffsetMinutes(tz, new Date(candidate)) * 60000 >= naive &&
          (ts === null || candidate < ts)) ts = candidate;
    }
    if (ts === null) ts = naive - getOffsetMinutes(tz, new Date(naive)) * 60000;
    anniversaryCache.set(key, ts);
    return ts;
  };

  /* 生日或时区变化后统一失效所有派生锚点 */
  const invalidateAnchors = () => {
    anniversaryCache.clear();
    birthTs = anniversaryTs(BIRTH.year, currentTz);
    birthDayIndex = Date.UTC(BIRTH.year, BIRTH.month - 1,
      clampedDay(BIRTH.year, BIRTH.month, BIRTH.day)) / 86400000;
    targetTs = null;   // 由下一次 render 用同一时刻重算
  };

  const formatDate = p => `${p.year} 年 ${p.month} 月 ${p.day} 日`;
  const weekday = (date, tz) => {
    let wdFmt = weekdayFmtCache.get(tz);
    if (!wdFmt) {
      wdFmt = new Intl.DateTimeFormat('zh-CN', { timeZone: tz, weekday: 'long' });
      weekdayFmtCache.set(tz, wdFmt);
    }
    return wdFmt.format(date);
  };
  const formatFullDateTime = (date, tz, p) =>
    `${p.year}/${pad2(p.month)}/${pad2(p.day)} ${weekday(date, tz)} ` +
    `${pad2(p.hour)}:${pad2(p.minute)}:${pad2(p.second)}`;

  const tzSelect = document.getElementById('tz');
  const themeGroup = document.getElementById('theme');
  const birthdayInput = document.getElementById('birthday');
  const bannerEl = document.getElementById('birthdayBanner');
  const resetBtn = document.getElementById('reset');
  const journeyEl = document.getElementById('journey');

  const setText = (id, value) => {
    const node = document.getElementById(id);
    const s = String(value);
    if (node.textContent !== s) node.textContent = s;
  };
  const updateBirthLabel = () => setText('birthText', formatDate(BIRTH));

  /* 翻月不受年份列表限制，可选日期截至所选时区的今天。 */
  const picker = document.getElementById('datePicker');
  const calendar = document.getElementById('calendar');
  const trigger = document.getElementById('openCalendar');
  const yearList = document.getElementById('calYear');
  const monthList = document.getElementById('calMonth');
  const days = document.getElementById('calDays');
  const prevMonth = document.getElementById('prevMonth');
  const nextMonth = document.getElementById('nextMonth');
  const dateValue = ({year, month, day}) => `${year}-${pad2(month)}-${pad2(day)}`;
  const firstCalendarYear = 1583; // 从公历改革后的第一个完整年份开始翻月。
  let today;
  const allowedYear = year => year === DEFAULT_BIRTH.year ||
    (year >= Math.max(firstCalendarYear, today.year - 200) && year <= today.year);
  trigger.append(document.querySelector('.date .icon').cloneNode(true));
  for (let m = 1; m <= 12; m++) monthList.add(new Option(`${m} 月`, m));

  const calendarGap = 8;
  const positionCalendar = () => {
    if (calendar.hidden) return;
    const rect = picker.getBoundingClientRect();
    const scrollTop = calendar.scrollTop;
    const fieldTop = rect.top + scrollY;
    const fieldBottom = rect.bottom + scrollY;
    const pageHeight = document.body.getBoundingClientRect().bottom + scrollY;
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    // 先清掉上一次的限制，量出日历完整高度。
    calendar.style.maxHeight = '';
    const height = calendar.offsetHeight;
    // 既不超出页面，也不超出当前视口；两侧都放不下时在空间较大的一侧内部滚动。
    const above = Math.max(0, Math.min(rect.top - calendarGap * 2, fieldTop - calendarGap * 2));
    const below = Math.max(0, Math.min(viewportHeight - rect.bottom - calendarGap * 2,
      pageHeight - fieldBottom - calendarGap * 2));
    const fitsAbove = above >= height;
    const fitsBelow = below >= height;
    const placeBelow = !fitsAbove && (fitsBelow || below > above);
    calendar.className = placeBelow ? 'below' : '';
    calendar.style.maxHeight = fitsAbove || fitsBelow ? '' :
      Math.max(0, Math.floor(placeBelow ? below : above)) + 'px';
    calendar.scrollTop = Math.min(scrollTop,
      Math.max(0, calendar.scrollHeight - calendar.clientHeight));
  };
  const drawCalendar = () => {
    const year = +yearList.value, month = +monthList.value;
    prevMonth.disabled = year === firstCalendarYear && month === 1;
    nextMonth.disabled = year === 9999 && month === 12;
    const selectable = allowedYear(year) && year <= today.year;
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const count = daysInMonth(year, month);
    const rows = document.createDocumentFragment();
    // 固定六周，翻月时日历和按钮不跳动。
    for (let week = 0; week < 6; week++) {
      const row = rows.appendChild(document.createElement('tr'));
      for (let col = 0; col < 7; col++) {
        const day = week * 7 + col - first + 1, cell = row.insertCell();
        if (day < 1 || day > count) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = day;
        button.disabled = !selectable || (year === today.year &&
          (month > today.month || (month === today.month && day > today.day)));
        button.title = formatDate({year, month, day});
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', !button.disabled && year === BIRTH.year && month === BIRTH.month && day === BIRTH.day);
        if (year === today.year && month === today.month && day === today.day) button.setAttribute('aria-current', 'date');
        button.addEventListener('click', () => chooseDate({year, month, day}));
        cell.append(button);
      }
    }
    days.replaceChildren(rows);
    positionCalendar();
  };
  // 翻月按日历顺序走。下拉框只临时保留一个超出常规范围的浏览年份。
  let browsingYear;
  const showMonth = (year, month) => {
    if (year < firstCalendarYear || year > 9999) return;
    if (browsingYear && (+browsingYear.value !== year || allowedYear(year))) {
      browsingYear.remove();
      browsingYear = null;
    }
    if (!allowedYear(year) && !browsingYear) {
      browsingYear = new Option(`${year} 年`, year);
      const before = Array.from(yearList.options).find(option => +option.value > year);
      yearList.add(browsingYear, before ?? null);
    }
    yearList.value = year;
    monthList.value = month;
    drawCalendar();
  };
  const syncCalendar = parts => {
    if (today && today.year === parts.year && today.month === parts.month && today.day === parts.day) return;
    const year = +yearList.value, month = +monthList.value;
    if (today?.year !== parts.year) {
      const first = Math.max(firstCalendarYear, parts.year - 200);
      const years = Array.from({length: parts.year - first + 1}, (_, i) => first + i);
      if (!years.includes(DEFAULT_BIRTH.year)) years.unshift(DEFAULT_BIRTH.year);
      browsingYear = null;
      yearList.replaceChildren(...years.map(y => new Option(`${y} 年`, y)));
      birthdayInput.min = `${Math.min(first, DEFAULT_BIRTH.year)}-01-01`;
    }
    birthdayInput.max = dateValue(parts);
    today = parts;
    if (!calendar.hidden) showMonth(year, month);
  };
  const closeCalendar = (focus = false) => {
    calendar.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (focus) trigger.focus({preventScroll: true});
  };
  const chooseDate = date => {
    closeCalendar(true);
    birthdayInput.value = dateValue(date);
    birthdayInput.dispatchEvent(new Event('change', {bubbles: true}));
  };
  const openCalendar = (focusYear = false) => {
    syncCalendar(getParts(new Date(), currentTz));
    calendar.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    showMonth(BIRTH.year, BIRTH.month);
    if (focusYear) yearList.focus({preventScroll: true});
  };
  trigger.addEventListener('click', event => {
    if (calendar.hidden) openCalendar(event.detail === 0 && trigger.matches(':focus-visible'));
    else closeCalendar();
  });
  yearList.addEventListener('change', () => showMonth(+yearList.value, +monthList.value));
  monthList.addEventListener('change', drawCalendar);
  const shiftMonth = delta => {
    const month = +monthList.value - 1 + delta;
    showMonth(+yearList.value + Math.floor(month / 12), (month + 12) % 12 + 1);
  };
  prevMonth.addEventListener('click', () => shiftMonth(-1));
  nextMonth.addEventListener('click', () => shiftMonth(1));
  document.getElementById('todayDate').addEventListener('click', () => chooseDate(getParts(new Date(), currentTz)));
  document.getElementById('cancelDate').addEventListener('click', () => closeCalendar(true));
  document.addEventListener('pointerdown', e => {
    if (!calendar.hidden && !picker.contains(e.target)) closeCalendar();
  });
  picker.addEventListener('focusout', e => {
    if (e.relatedTarget && !picker.contains(e.relatedTarget)) closeCalendar();
  });
  picker.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !calendar.hidden) { e.preventDefault(); closeCalendar(true); }
    if (e.target === birthdayInput && e.altKey && e.key === 'ArrowDown') { e.preventDefault(); openCalendar(true); }
  });
  window.addEventListener('resize', positionCalendar);
  window.addEventListener('scroll', positionCalendar, {passive: true});

  /* 生日快乐：canvas-confetti 两侧齐射铺满屏幕，横幅刚出现或点击时触发 */
  const burstColors = [
    '#ff6b8a', '#ff8fa3', '#ffd06b', '#ffbe3d',
    '#8ed9c5', '#b9a3ff', '#ff9ab8', '#ffffff'
  ];
  const confettiBase = {
    particleCount: 8,
    spread: 10,
    ticks: 220,
    decay: .92,
    colors: burstColors,
    disableForReducedMotion: true,
    zIndex: 10
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const burst = () => {
    if (reducedMotion.matches) return;
    const fire = () => {
      if (!window.confetti) return;
      const duration = 3000;
      let start, nextShot;
      const frame = (ts) => {
        if (reducedMotion.matches) return;
        if (start === undefined) start = nextShot = ts;
        if (ts - start >= duration) return;
        requestAnimationFrame(frame);
        if (ts < nextShot) return;
        // 和 IE 版一样，按视口宽、高分别缩放射程和上升高度，避免宽屏中间留空。
        const sx = document.documentElement.clientWidth / 1440;
        const sy = document.documentElement.clientHeight / 900;
        const scale = Math.sqrt(sx * sy);
        // 小屏少发几束，高刷新率屏幕也不超过每秒 60 轮。
        const rate = Math.max(20, Math.min(60, 60 * scale));
        nextShot = Math.max(ts, nextShot + 1000 / rate);
        for (const x of [0, 1]) {
          // 每束彩纸在 30°–90° 之间随机瞄准，再向两侧各散开 5°。
          const aim = (30 + Math.random() * 60) * Math.PI / 180;
          const vx = Math.cos(aim) * sx, vy = Math.sin(aim) * sy;
          const angle = Math.atan2(vy, vx) * 180 / Math.PI;
          window.confetti({
            ...confettiBase, origin: { x, y: .7 }, angle: x ? 180 - angle : angle,
            startVelocity: 55 * Math.hypot(vx, vy), gravity: sy,
            scalar: Math.max(.65, Math.min(1.6, 1.05 * scale))
          });
        }
      };
      requestAnimationFrame(frame);
    };
    if (window.confetti) fire();
    else {
      // 库仍在加载时等待同一个请求，避免生日首屏重复加载。
      document.getElementById('confettiScript').addEventListener('load', fire, { once: true });
    }
  };
  bannerEl.addEventListener('click', burst);

  // 不按 UTC 偏移合并：即使时差相同，不同地区的历史时间和夏令时规则也可能不同。
  const setTz = (tz) => {
    tzSelect.value = tz;
    if (!tzSelect.value) tzSelect.value = DEFAULT_TZ;
    if (!tzSelect.value) tzSelect.value = 'UTC';
    currentTz = tzSelect.value;
    const label = tzSelect.selectedOptions[0].text;
    setText('zoneName', label);
    tzSelect.title = label;
  };

  /* ---------- 渲染：一帧共用同一个 Date 快照 ---------- */
  const render = (date) => {
    const nowMs = date.getTime();          // 只取快照的数值，不读系统时钟
    /* 本帧唯一一次「当前时刻 → 目标时区分量」换算，后续全部复用 */
    const parts = getParts(date, currentTz);
    syncCalendar(parts);

    /* 跨过目标生日时重算锚点与「下次生日」文本 */
    if (targetTs === null || nowMs >= targetTs) {
      const thisYear = anniversaryTs(parts.year, currentTz);
      targetTs = thisYear <= nowMs ? anniversaryTs(parts.year + 1, currentTz) : thisYear;
      const targetDate = new Date(targetTs);
      const target = getParts(targetDate, currentTz);
      targetYear = target.year;
      const nextDate = document.getElementById('nextDate');
      nextDate.dateTime = targetDate.toISOString();
      nextDate.title = formatFullDateTime(targetDate, currentTz, target);
      nextDate.textContent = `${formatDate(target)} · ${weekday(targetDate, currentTz)}`;
    }

    /* 向上取整：不足 1 秒也按 1 秒计，当前时间走到 59 秒时秒位显示 1 */
    const totalSec = Math.ceil(Math.max(0, targetTs - nowMs) / 1000);
    const dayLeft = Math.floor(totalSec / 86400);
    setText('days', dayLeft);
    setText('hours', pad2(Math.floor((totalSec % 86400) / 3600)));
    setText('minutes', pad2(Math.floor((totalSec % 3600) / 60)));
    setText('seconds', pad2(totalSec % 60));

    setText('nowText', formatFullDateTime(date, currentTz, parts));

    /* 生日旅程：复用已缓存的锚点算进度，不额外读取系统时钟 */
    const prevTs = anniversaryTs(targetYear - 1, currentTz);
    const span = targetTs - prevTs;
    const progress = nowMs >= birthTs && span > 0
      ? Math.min(1, Math.max(0, (nowMs - prevTs) / span)) : 0;
    journeyEl.style.setProperty('--p', progress.toFixed(4));
    setText('journeyText', `${Math.floor(progress * 100)}%`);

    const birthdayDay = clampedDay(parts.year, BIRTH.month, BIRTH.day);
    const isBirthdayToday =
      nowMs >= birthTs &&
      parts.month === BIRTH.month &&
      parts.day === birthdayDay;
    const wasBirthday = bannerEl.classList.contains('show');
    bannerEl.classList.toggle('show', isBirthdayToday);
    if (isBirthdayToday && !wasBirthday) burst();

    /* 生日当天 / 生日周：只切换一次状态，交给 CSS 做氛围加强 */
    const mood = isBirthdayToday ? 'birthday' : dayLeft <= 7 ? 'soon' : 'normal';
    if (document.documentElement.dataset.mood !== mood) {
      document.documentElement.dataset.mood = mood;
    }

    const nextAge = targetYear - BIRTH.year;
    setText('flag', isBirthdayToday || nextAge < 1 ? '下一个' : `${nextAge} 岁`);

    /* 年龄计时只更新年和天 */
    let ageYears = 0, ageDays = 0;
    if (nowMs >= birthTs) {
      let annYear = parts.year;
      let annTs = anniversaryTs(annYear, currentTz);
      if (annTs > nowMs) {
        annYear -= 1;
        annTs = anniversaryTs(annYear, currentTz);
      }
      const totalAgeSec = Math.floor(Math.max(0, nowMs - annTs) / 1000);
      ageYears = Math.max(0, annYear - BIRTH.year);
      ageDays = Math.floor(totalAgeSec / 86400);
    }
    setText('ageYears', ageYears);
    setText('ageDays', ageDays);

    /* 总计天数按日历计算（出生日 → 今天），不受夏令时与当前时刻影响 */
    const totalDays = Math.max(0,
      Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / 86400000) - birthDayIndex);
    setText('ageTotalDays', totalDays);
  };

  /* 配置变化：先失效派生锚点，再用同一个时刻重绘 */
  const update = (date) => {
    invalidateAnchors();
    render(date);
  };

  /* ---------- 定时器：幂等调度 + 后台停表 ---------- */
  let timerId;
  const tick = () => {
    /* 定时触发或页面恢复都先清掉旧 timer，始终只保留一个 */
    if (timerId !== undefined) {
      clearTimeout(timerId);
      timerId = undefined;
    }
    if (document.hidden) return;     // 后台不渲染、不排定时

    const date = new Date();         // 每帧唯一一次读取系统时钟
    timerId = setTimeout(tick, 1001 - date.getMilliseconds());  // 先排下一帧，耗时不影响秒对齐
    render(date);
  };

  themeGroup.querySelector(`input[value="${themeMode}"]`).checked = true;
  themeGroup.addEventListener('change', (event) => {
    themeMode = event.target.value;
    try { localStorage.setItem(THEME_KEY, themeMode); } catch (e) {}
    applyTheme();
  });

  const onPreferenceChange = (query, listener) => {
    if (query.addEventListener) query.addEventListener('change', listener);
    else if (query.addListener) query.addListener(listener);
  };
  onPreferenceChange(themeMql, () => {
    if (themeMode === 'system') applyTheme();
  });
  bannerEl.disabled = reducedMotion.matches;
  onPreferenceChange(reducedMotion, () => {
    bannerEl.disabled = reducedMotion.matches;
  });

  tzSelect.addEventListener('change', () => {
    setTz(tzSelect.value);
    try { localStorage.setItem(TZ_KEY, currentTz); } catch (e) {}
    update(new Date());
  });

  birthdayInput.addEventListener('change', () => {
    const v = birthdayInput.value;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    if (!m) return;
    const y = +m[1], mo = +m[2], d = +m[3];
    if (!isValidDate(y, mo, d) || !allowedYear(y) || !birthdayInput.validity.valid) return;
    BIRTH = { year: y, month: mo, day: d };
    try {
      localStorage.setItem(BIRTH_KEY, `${BIRTH.year}-${pad2(BIRTH.month)}-${pad2(BIRTH.day)}`);
    } catch (e) {}
    updateBirthLabel();
    update(new Date());
  });

  birthdayInput.addEventListener('blur', () => {
    if (!birthdayInput.validity.valid || !allowedYear(+birthdayInput.value.slice(0, 4))) {
      birthdayInput.value = dateValue(BIRTH);
    }
  });

  resetBtn.addEventListener('click', () => {
    BIRTH = { ...DEFAULT_BIRTH };
    try { localStorage.removeItem(BIRTH_KEY); } catch (e) {}
    birthdayInput.value = `${BIRTH.year}-${pad2(BIRTH.month)}-${pad2(BIRTH.day)}`;
    updateBirthLabel();

    setTz(DEFAULT_TZ);
    try { localStorage.removeItem(TZ_KEY); } catch (e) {}

    themeMode = 'system';
    themeGroup.querySelector('input[value="system"]').checked = true;
    try { localStorage.removeItem(THEME_KEY); } catch (e) {}
    applyTheme();

    update(new Date());
  });

  /* ---------- 启动：初始化完成后自己排定时并渲染首帧 ---------- */
  {
    const date = new Date();
    timerId = setTimeout(tick, 1001 - date.getMilliseconds());  // 先排下一帧，初始化耗时不影响对齐

    // 标注本年实行夏令时的地区；括号内仍保留 Windows 列表的标准偏移。
    // 使用时区名称而非偏移变化判断，避免将永久改时区误标为夏令时。
    for (const option of Array.from(tzSelect.options)) {
      try {
        const names = new Intl.DateTimeFormat('en-US', {
          timeZone: option.value, timeZoneName: 'long'
        });
        for (let month = 0; month < 12; month++) {
          const sample = new Date(Date.UTC(date.getUTCFullYear(), month, 15, 12));
          const name = names.formatToParts(sample).find(part => part.type === 'timeZoneName').value;
          if (/\b(?:daylight|summer)\b/i.test(name)) {
            option.textContent = option.textContent.replace(')', ' 夏令时)');
            break;
          }
        }
      } catch (error) {
        // 老浏览器的时区数据库可能不认识较新的地区名称。
        if (!(error instanceof RangeError)) throw error;
        option.remove();
      }
    }
    let savedTz = DEFAULT_TZ;
    try { savedTz = localStorage.getItem(TZ_KEY) || DEFAULT_TZ; } catch (e) {}
    setTz(savedTz);
    syncCalendar(getParts(date, currentTz));
    try {
      const saved = localStorage.getItem(BIRTH_KEY);
      if (/^\d{4}-\d{2}-\d{2}$/.test(saved)) {
        const [year, month, day] = saved.split('-').map(Number);
        const savedDay = Date.UTC(year, month - 1, day);
        const localToday = Date.UTC(today.year, today.month - 1, today.day);
        const earliestYear = Math.max(firstCalendarYear, today.year - 200);
        // A date saved as "today" in another zone can still be tomorrow here.
        if (isValidDate(year, month, day) &&
            (year === DEFAULT_BIRTH.year || year >= earliestYear) &&
            savedDay <= localToday + 86400000) BIRTH = { year, month, day };
      }
    } catch (e) {}
    birthdayInput.value = dateValue(BIRTH);
    updateBirthLabel();
    invalidateAnchors();
    render(date);
  }
  document.addEventListener('visibilitychange', tick);
}
