(function () {
  'use strict';

  var OPEN_HOUR = 10, CLOSE_HOUR = 19, CLOSED_DAY = 1; // 1 = จันทร์
  var DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

  // เวลาตามกรุงเทพ ไม่ว่าเครื่องผู้ดูอยู่โซนไหน
  function bangkokNow() {
    var parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Bangkok', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false
    }).formatToParts(new Date());
    var map = {};
    parts.forEach(function (p) { map[p.type] = p.value; });
    var idx = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(map.weekday);
    return { day: idx, hour: parseInt(map.hour, 10) % 24, minute: parseInt(map.minute, 10) };
  }

  function updateStatus() {
    var el = document.getElementById('status');
    var text = document.getElementById('status-text');
    var n;
    try { n = bangkokNow(); } catch (e) { return; }

    var openToday = n.day !== CLOSED_DAY;
    var isOpen = openToday && n.hour >= OPEN_HOUR && n.hour < CLOSE_HOUR;

    el.classList.toggle('open', isOpen);
    el.classList.toggle('closed', !isOpen);

    if (isOpen) {
      text.textContent = 'ตอนนี้ร้านเปิดอยู่ ถึง 19:00 น.';
    } else if (openToday && n.hour < OPEN_HOUR) {
      text.textContent = 'ร้านยังปิดอยู่ เปิดวันนี้ 10:00 น.';
    } else {
      var next = (n.day + 1) % 7;
      if (next === CLOSED_DAY) next = (next + 1) % 7;
      text.textContent = 'ร้านปิดแล้ว เปิดอีกทีวัน' + DAYS[next] + ' 10:00 น.';
    }

    var today = document.querySelector('#week li[data-d="' + n.day + '"]');
    if (today) today.classList.add('today');
  }

  // เลือกบริการ
  var cards = document.querySelectorAll('.card');
  var pick = document.getElementById('pick');
  var chosen = document.getElementById('chosen');

  function choose(card) {
    cards.forEach(function (c) { c.setAttribute('aria-pressed', c === card ? 'true' : 'false'); });
    var name = card.querySelector('h3').textContent;
    var price = card.querySelector('.price b').textContent;
    var time = card.querySelector('.time').textContent;
    var line = 'เลือกไว้: ' + name + ' ' + price + ' บาท ' + time;
    pick.textContent = line;
    pick.hidden = false;
    chosen.textContent = line;
    chosen.hidden = false;
  }

  cards.forEach(function (card) {
    card.setAttribute('role', 'button');
    card.setAttribute('aria-pressed', 'false');
    card.addEventListener('click', function () { choose(card); });
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(card); }
    });
  });

  // ปุ่มจองลอยบนมือถือ ขึ้นหลังพ้นหน้าจอแรก และหายเมื่อถึงส่วนจอง
  var sticky = document.getElementById('sticky');
  var hero = document.querySelector('.hero');
  var booking = document.getElementById('booking');
  if ('IntersectionObserver' in window) {
    var heroGone = false, atBooking = false;
    var refresh = function () { sticky.classList.toggle('show', heroGone && !atBooking); };
    new IntersectionObserver(function (e) { heroGone = !e[0].isIntersecting; refresh(); }, { threshold: 0.05 }).observe(hero);
    new IntersectionObserver(function (e) { atBooking = e[0].isIntersecting; refresh(); }, { threshold: 0.2 }).observe(booking);
  }

  updateStatus();
  setInterval(updateStatus, 60000);
})();
