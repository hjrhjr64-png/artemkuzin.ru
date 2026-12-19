const monthName = new Intl.DateTimeFormat('ru', {month: 'long'});
const fullDay = new Intl.DateTimeFormat('ru', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});

function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + month + '-' + day;
}

function dateFromDay(key) {
  return new Date(key + 'T12:00:00');
}

function weekIndex(date) {
  return (date.getDay() + 6) % 7;
}

export function connectCalendar(calendar) {
  const grid = calendar.querySelector('.calendar-grid');
  const body = grid.tBodies[0];
  const heading = calendar.querySelector('#calendar-month');
  let activeDay, selectedDay;

  function renderMonth() {
    const active = dateFromDay(activeDay);
    const year = active.getFullYear();
    const month = active.getMonth();
    const first = new Date(year, month, 1, 12);
    const offset = weekIndex(first);
    const count = new Date(year, month + 1, 0, 12).getDate();
    const weeks = Math.ceil((offset + count) / 7);
    const today = dayKey(new Date());
    const rows = document.createDocumentFragment();
    heading.textContent = monthName.format(first) + ' ' + year;

    for (let week = 0; week < weeks; week++) {
      const row = rows.appendChild(document.createElement('tr'));
      for (let column = 0; column < 7; column++) {
        const cell = row.insertCell();
        const number = week * 7 + column - offset + 1;
        if (number < 1 || number > count) continue;
        const date = new Date(year, month, number, 12);
        const key = dayKey(date);
        const button = cell.appendChild(document.createElement('button'));
        button.type = 'button';
        button.dataset.calendarDay = key;
        button.textContent = number;
        button.tabIndex = key === activeDay ? 0 : -1;
        button.setAttribute('aria-label', fullDay.format(date));
        cell.setAttribute('aria-selected', String(key === selectedDay));
        if (key === today) button.setAttribute('aria-current', 'date');
      }
    }
    body.replaceChildren(rows);
  }

  calendar.querySelectorAll('[data-calendar-month]').forEach(button => {
    button.addEventListener('click', () => {
      const current = dateFromDay(activeDay);
      activeDay = dayKey(new Date(current.getFullYear(), current.getMonth() + Number(button.dataset.calendarMonth), 1, 12));
      renderMonth();
    });
  });

  function focusDay() {
    body.querySelector('[data-calendar-day="' + activeDay + '"]').focus({preventScroll: true});
  }

  grid.addEventListener('click', event => {
    const day = event.target.closest('[data-calendar-day]');
    if (!day) return;
    selectedDay = activeDay = day.dataset.calendarDay;
    renderMonth();
    focusDay();
  });

  grid.addEventListener('keydown', event => {
    const button = event.target.closest('[data-calendar-day]');
    if (!button) return;
    const date = dateFromDay(button.dataset.calendarDay);
    const offsets = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -weekIndex(date), End: 6 - weekIndex(date),
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    date.setDate(date.getDate() + offset);
    activeDay = dayKey(date);
    renderMonth();
    focusDay();
  });

  return () => {
    selectedDay = activeDay = dayKey(new Date());
    renderMonth();
    focusDay();
  };
}
