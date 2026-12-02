// ===== วาง Web App URL จาก Google Apps Script ตรงนี้ =====
const GAS_API_URL = 'https://script.google.com/macros/s/AKfycbwRU_ZHqpPMIFuZ9CBHoV5WiOm04mzh871NT0aa4cEAfoCeJvhs_0WDklqtdn4g7HaX/exec';

window.bgWarpMode = 'normal';

// =========================================================
// ระบบเสียงเอฟเฟกต์ไซไฟ (Web Audio Synth)
// =========================================================
const SoundFX = (() => {
  let ctx = null;
  let enabled = true;

  function getCtx() {
    if (!enabled) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    } catch (e) { return null; }
  }

  function playTone(freqStart, freqEnd, duration, type = 'sine', vol = 0.08) {
    const c = getCtx();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), c.currentTime + duration);
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + duration);
  }

  return {
    click: () => playTone(680, 920, 0.07, 'sine', 0.05),
    suck: () => playTone(440, 95, 0.45, 'sawtooth', 0.07),
    warp: () => playTone(110, 880, 0.85, 'triangle', 0.09),
    arrive: () => {
      playTone(523, 784, 0.25, 'sine', 0.08);
      setTimeout(() => playTone(784, 1046, 0.35, 'sine', 0.08), 110);
    },
    success: () => playTone(620, 1180, 0.18, 'sine', 0.07),
    error: () => playTone(240, 120, 0.22, 'sawtooth', 0.07),
    toggle: () => {
      enabled = !enabled;
      return enabled;
    }
  };
})();

// =========================================================
// ส่วนที่ 1: พื้นหลัง Canvas (Adaptive Performance สำหรับมือถือ & คอม)
// =========================================================
(function initEpicBackground() {
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const mouseGlow = document.getElementById('mouse-glow');

  const isMobile = () => window.innerWidth < 768 || window.matchMedia('(pointer: coarse)').matches;
  const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  let width = window.innerWidth;
  let height = window.innerHeight;
  const mouse = { x: null, y: null, radius: 165 };
  const colors = ['#38bdf8', '#818cf8', '#c084fc', '#2dd4bf', '#ffffff'];

  function setupCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    // มือถือใช้ dpr = 1 เพื่อไม่ให้เรนเดอร์พิกเซล 3 เท่าจนกระตุก
    const dpr = isMobile() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', () => {
    setupCanvas();
    createParticles();
  });

  // ทำงานเฉพาะคอมพิวเตอร์ที่มีเมาส์ (มือถือไม่ต้องคำนวณ Tilt/Spotlight)
  if (hasFinePointer) {
    let mouseRaf = null;
    window.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (mouseRaf) return;
      mouseRaf = requestAnimationFrame(() => {
        mouseRaf = null;
        mouseGlow.style.left = `${mouse.x}px`;
        mouseGlow.style.top = `${mouse.y}px`;
        mouseGlow.style.opacity = '1';

        document.querySelectorAll('.spotlight-card').forEach(card => {
          const rect = card.getBoundingClientRect();
          card.style.setProperty('--mouse-x', `${mouse.x - rect.left}px`);
          card.style.setProperty('--mouse-y', `${mouse.y - rect.top}px`);
        });

        if (window.bgWarpMode === 'normal') {
          document.querySelectorAll('.tilt-card').forEach(card => {
            const rect = card.getBoundingClientRect();
            if (mouse.x >= rect.left && mouse.x <= rect.right && mouse.y >= rect.top && mouse.y <= rect.bottom) {
              const x = (mouse.x - rect.left) / rect.width - 0.5;
              const y = (mouse.y - rect.top) / rect.height - 0.5;
              card.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateY(-2px)`;
            } else {
              card.style.transform = '';
            }
          });
        }
      });
    });

    window.addEventListener('mouseleave', () => {
      mouse.x = null; mouse.y = null;
      mouseGlow.style.opacity = '0';
    });
  }

  let ripples = [];
  window.addEventListener('pointerdown', (e) => {
    ripples.push({ x: e.clientX, y: e.clientY, r: 5, maxR: isMobile() ? 110 : 165, opacity: 0.7 });
  });

  let particles = [];
  function createParticles() {
    particles = [];
    // มือถือจำกัด 34 จุด / คอมสูงสุด 100 จุด (ลื่นทุกเครื่อง!)
    const maxP = isMobile() ? 34 : 100;
    const count = Math.min(maxP, Math.floor((width * height) / (isMobile() ? 9000 : 12500)));
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.65,
        vy: (Math.random() - 0.5) * 0.65,
        size: Math.random() * 2 + 0.9,
        color: colors[Math.floor(Math.random() * colors.length)]
      });
    }
  }
  window.resetBgParticles = createParticles;

  let shootingStars = [];
  function spawnShootingStar() {
    if (window.bgWarpMode !== 'normal' || document.hidden) return;
    shootingStars.push({
      x: Math.random() * width * 0.8 + width * 0.1,
      y: Math.random() * height * 0.35,
      len: Math.random() * 100 + 70,
      speed: Math.random() * 8 + 10,
      angle: Math.PI / 4 + (Math.random() * 0.2 - 0.1),
      opacity: 1
    });
  }
  setInterval(() => { if (Math.random() < 0.75) spawnShootingStar(); }, 2300);

  function animate() {
    if (document.hidden) {
      requestAnimationFrame(animate);
      return;
    }

    const cx = width / 2;
    const cy = height / 2;
    const linkDist = isMobile() ? 95 : 120;

    if (window.bgWarpMode === 'warp') {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
      ctx.fillRect(0, 0, width, height);
    } else if (window.bgWarpMode === 'suck') {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (window.bgWarpMode === 'suck') {
        const dx = cx - p.x;
        const dy = cy - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const prevX = p.x, prevY = p.y;

        p.x += (dx / dist) * 15 + (-dy / dist) * 11;
        p.y += (dy / dist) * 15 + (dx / dist) * 11;

        ctx.beginPath();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 1.3;
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        if (dist < 22) {
          const angle = Math.random() * Math.PI * 2;
          p.x = cx + Math.cos(angle) * (Math.max(width, height) * 0.65);
          p.y = cy + Math.sin(angle) * (Math.max(width, height) * 0.65);
        }
        continue;
      }

      if (window.bgWarpMode === 'warp') {
        const dx = p.x - cx;
        const dy = p.y - cy;
        let dist = Math.hypot(dx, dy);
        if (dist < 4) {
          const a = Math.random() * Math.PI * 2;
          p.x = cx + Math.cos(a) * 16;
          p.y = cy + Math.sin(a) * 16;
        }
        const angle = Math.atan2(p.y - cy, p.x - cx);
        const speed = dist * 0.22 + 16;
        const prevX = p.x, prevY = p.y;

        p.x += Math.cos(angle) * speed;
        p.y += Math.sin(angle) * speed;

        ctx.beginPath();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.min(3.5, 1 + dist / 150);
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        if (p.x < -50 || p.x > width + 50 || p.y < -50 || p.y > height + 50) {
          const a = Math.random() * Math.PI * 2;
          const r = Math.random() * 40 + 6;
          p.x = cx + Math.cos(a) * r;
          p.y = cy + Math.sin(a) * r;
        }
        continue;
      }

      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > width) p.vx *= -1;
      if (p.y < 0 || p.y > height) p.vy *= -1;

      // วาดจุดแสงโดยไม่ใช้ shadowBlur (แก้กระตุกบนมือถือ!)
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();

      for (let j = i + 1; j < particles.length; j++) {
        const p2 = particles[j];
        const dx = p.x - p2.x;
        const dy = p.y - p2.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < linkDist * linkDist) {
          const alpha = (1 - Math.sqrt(distSq) / linkDist) * 0.22;
          ctx.beginPath();
          ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
          ctx.lineWidth = 0.8;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }

      if (hasFinePointer && mouse.x !== null) {
        const distMouse = Math.hypot(p.x - mouse.x, p.y - mouse.y);
        if (distMouse < mouse.radius) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(168, 85, 247, ${(1 - distMouse / mouse.radius) * 0.65})`;
          ctx.lineWidth = 1.2;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }
    }

    if (window.bgWarpMode === 'normal') {
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const s = shootingStars[i];
        const endX = s.x - Math.cos(s.angle) * s.len;
        const endY = s.y - Math.sin(s.angle) * s.len;

        const grad = ctx.createLinearGradient(s.x, s.y, endX, endY);
        grad.addColorStop(0, `rgba(255, 255, 255, ${s.opacity})`);
        grad.addColorStop(0.4, `rgba(56, 189, 248, ${s.opacity * 0.75})`);
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');

        ctx.beginPath();
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2;
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        s.x += Math.cos(s.angle) * s.speed;
        s.y += Math.sin(s.angle) * s.speed;
        s.opacity -= 0.018;
        if (s.opacity <= 0 || s.x > width + 150 || s.y > height + 150) shootingStars.splice(i, 1);
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${rp.opacity})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        rp.r += 4.5; rp.opacity -= 0.024;
        if (rp.opacity <= 0 || rp.r >= rp.maxR) ripples.splice(i, 1);
      }
    }

    requestAnimationFrame(animate);
  }

  setupCanvas();
  createParticles();
  animate();
})();

function updateLiveClock() {
  const el = document.getElementById('live-clock');
  if (el) el.textContent = new Date().toLocaleTimeString('th-TH', { hour12: false });
}
setInterval(updateLiveClock, 1000);
updateLiveClock();

// =========================================================
// ส่วนที่ 2: ระบบเข้าสู่ระบบ + เอฟเฟกต์วาร์ป + Dashboard
// =========================================================
let tickets = [];
let currentUser = JSON.parse(localStorage.getItem('ticket_user') || 'null');
let authToken = localStorage.getItem('ticket_token') || '';

const authSection = document.getElementById('auth-section');
const authCard = document.getElementById('auth-card');
const appSection = document.getElementById('app-section');
const warpOverlay = document.getElementById('warp-overlay');
const warpFlash = document.getElementById('warp-flash');
const warpStatusText = document.getElementById('warp-status-text');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const ticketForm = document.getElementById('ticket-form');
const ticketListEl = document.getElementById('ticket-list');
const searchInput = document.getElementById('search-input');
const filterStatus = document.getElementById('filter-status');

const soundToggleBtn = document.getElementById('sound-toggle');
soundToggleBtn.addEventListener('click', () => {
  const isOn = SoundFX.toggle();
  document.getElementById('sound-label').textContent = isOn ? 'SFX: ON' : 'SFX: OFF';
  soundToggleBtn.classList.toggle('muted', !isOn);
  const icon = document.getElementById('sound-icon');
  icon.setAttribute('data-lucide', isOn ? 'volume-2' : 'volume-x');
  if (window.lucide) lucide.createIcons();
  if (isOn) SoundFX.click();
});

document.querySelectorAll('.priority-pill').forEach(btn => {
  btn.addEventListener('click', () => {
    SoundFX.click();
    document.querySelectorAll('.priority-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('priority').value = btn.dataset.value;
  });
});

function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const iconName = type === 'danger' ? 'trash-2' : (type === 'info' ? 'info' : 'check-circle-2');
  toast.innerHTML = `<i data-lucide="${iconName}" style="width:18px;height:18px;flex-shrink:0;"></i><span>${escapeHTML(message)}</span>`;
  container.appendChild(toast);
  if (window.lucide) lucide.createIcons();

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

async function postToGAS(payload) {
  const res = await fetch(GAS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return await res.json();
}

tabLogin.addEventListener('click', () => {
  SoundFX.click();
  tabLogin.classList.add('active');
  tabRegister.classList.remove('active');
  loginForm.style.display = 'block';
  registerForm.style.display = 'none';
});

tabRegister.addEventListener('click', () => {
  SoundFX.click();
  tabRegister.classList.add('active');
  tabLogin.classList.remove('active');
  registerForm.style.display = 'block';
  loginForm.style.display = 'none';
});

function showLoginScreen() {
  localStorage.removeItem('ticket_token');
  localStorage.removeItem('ticket_user');
  authToken = '';
  currentUser = null;
  appSection.style.display = 'none';
  appSection.classList.remove('warp-arrive', 'warp-exit');
  authCard.classList.remove('sucking-in', 'scanning');
  authCard.style.transform = '';
  authSection.style.display = 'flex';
  if (window.lucide) lucide.createIcons();
}

function showAppScreen(user, withArriveEffect = false) {
  currentUser = user;
  authSection.style.display = 'none';
  authCard.classList.remove('sucking-in', 'scanning');
  appSection.style.display = 'block';
  if (withArriveEffect) {
    appSection.classList.add('warp-arrive');
    setTimeout(() => appSection.classList.remove('warp-arrive'), 650);
  }

  document.getElementById('user-fullname').textContent = user.fullName;
  const roleBadge = document.getElementById('user-role-badge');
  if (user.role === 'admin') {
    roleBadge.textContent = 'Admin / ช่างซ่อม';
    roleBadge.className = 'role-badge admin';
    document.getElementById('list-heading').textContent = 'รายการแจ้งซ่อมทั้งหมด';
  } else {
    roleBadge.textContent = 'ผู้แจ้งซ่อม';
    roleBadge.className = 'role-badge user';
    document.getElementById('list-heading').textContent = 'รายการแจ้งซ่อมของฉัน';
  }

  document.getElementById('requester').value = user.fullName;
  document.getElementById('department').value = user.department;

  if (window.lucide) lucide.createIcons();
  loadTickets();
}

function playWarpTransition(user) {
  warpStatusText.textContent = `ACCESS GRANTED // WELCOME ${user.fullName.toUpperCase()}`;
  if (window.lucide) lucide.createIcons();

  SoundFX.suck();
  window.bgWarpMode = 'suck';
  authCard.style.transform = '';
  authCard.classList.remove('scanning');
  authCard.classList.add('sucking-in');

  setTimeout(() => {
    SoundFX.warp();
    window.bgWarpMode = 'warp';
    warpOverlay.classList.add('active');
  }, 480);

  setTimeout(() => {
    SoundFX.arrive();
    warpFlash.classList.add('burst');
    showAppScreen(user, true);
    window.bgWarpMode = 'normal';
    window.resetBgParticles();
  }, 1350);

  setTimeout(() => {
    warpOverlay.classList.remove('active');
    warpFlash.classList.remove('burst');
  }, 1850);
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  SoundFX.click();
  const btn = document.getElementById('login-btn');
  btn.disabled = true;
  btn.innerHTML = `<i data-lucide="loader-2" class="icon-sm spin-slow"></i><span>กำลังสแกนยืนยันตัวตน...</span>`;
  authCard.classList.add('scanning');
  if (window.lucide) lucide.createIcons();

  try {
    const result = await postToGAS({
      action: 'login',
      username: document.getElementById('login-username').value.trim(),
      password: document.getElementById('login-password').value
    });

    if (result.status === 'success') {
      authToken = result.token;
      localStorage.setItem('ticket_token', result.token);
      localStorage.setItem('ticket_user', JSON.stringify(result.user));
      loginForm.reset();
      playWarpTransition(result.user);
    } else {
      authCard.classList.remove('scanning');
      SoundFX.error();
      showToast(result.message || 'เข้าสู่ระบบไม่สำเร็จ', 'danger');
    }
  } catch (err) {
    authCard.classList.remove('scanning');
    SoundFX.error();
    showToast('เชื่อมต่อเซิร์ฟเวอร์ล้มเหลว', 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i data-lucide="zap" class="icon-sm"></i><span>เข้าสู่ระบบ (WARP IN)</span>`;
    if (window.lucide) lucide.createIcons();
  }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  SoundFX.click();
  const btn = document.getElementById('register-btn');
  btn.disabled = true;
  btn.innerHTML = `<i data-lucide="loader-2" class="icon-sm spin-slow"></i><span>กำลังลงทะเบียน...</span>`;
  authCard.classList.add('scanning');
  if (window.lucide) lucide.createIcons();

  try {
    const result = await postToGAS({
      action: 'register',
      username: document.getElementById('reg-username').value.trim(),
      password: document.getElementById('reg-password').value,
      fullName: document.getElementById('reg-fullname').value.trim(),
      department: document.getElementById('reg-department').value.trim()
    });

    if (result.status === 'success') {
      SoundFX.success();
      showToast(result.message);
      registerForm.reset();
      tabLogin.click();
    } else {
      SoundFX.error();
      showToast(result.message || 'สมัครสมาชิกไม่สำเร็จ', 'danger');
    }
  } catch (err) {
    SoundFX.error();
    showToast('เชื่อมต่อเซิร์ฟเวอร์ล้มเหลว', 'danger');
  } finally {
    authCard.classList.remove('scanning');
    btn.disabled = false;
    btn.innerHTML = `<i data-lucide="user-plus" class="icon-sm"></i><span>ยืนยันการสมัครสมาชิก</span>`;
    if (window.lucide) lucide.createIcons();
  }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  const tokenToClear = authToken;
  SoundFX.suck();
  window.bgWarpMode = 'suck';
  appSection.classList.add('warp-exit');

  setTimeout(() => {
    window.bgWarpMode = 'normal';
    window.resetBgParticles();
    showLoginScreen();
    showToast('ออกจากระบบเรียบร้อยแล้ว', 'info');
  }, 420);

  if (tokenToClear) {
    try { await postToGAS({ action: 'logout', token: tokenToClear }); } catch (e) {}
  }
});

async function loadTickets() {
  ticketListEl.innerHTML = `
    <div class="empty-state">
      <i data-lucide="loader-2" class="spin-slow"></i>
      <span>กำลังซิงค์ข้อมูลจาก Cloud Database...</span>
    </div>`;
  if (window.lucide) lucide.createIcons();

  try {
    const res = await fetch(`${GAS_API_URL}?action=list&token=${encodeURIComponent(authToken)}&t=${Date.now()}`);
    const result = await res.json();

    if (result.status === 'unauthorized') {
      showToast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'danger');
      showLoginScreen();
      return;
    }

    if (result.status === 'success') {
      tickets = result.data;
      renderTickets();
    } else {
      showToast('โหลดข้อมูลไม่สำเร็จ: ' + result.message, 'danger');
    }
  } catch (err) {
    showToast('ไม่สามารถเชื่อมต่อฐานข้อมูลได้', 'danger');
  }
}

ticketForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  SoundFX.click();
  const submitBtn = document.getElementById('submit-btn');
  submitBtn.disabled = true;
  submitBtn.innerHTML = `<i data-lucide="loader-2" class="icon-sm spin-slow"></i><span>กำลังส่งข้อมูล & แจ้งเตือน...</span>`;
  if (window.lucide) lucide.createIcons();

  try {
    const result = await postToGAS({
      action: 'create',
      token: authToken,
      requester: document.getElementById('requester').value.trim(),
      department: document.getElementById('department').value.trim(),
      category: document.getElementById('category').value,
      priority: document.getElementById('priority').value,
      title: document.getElementById('title').value.trim(),
      description: document.getElementById('description').value.trim() || '-'
    });

    if (result.status === 'unauthorized') {
      showToast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'danger');
      showLoginScreen();
      return;
    }

    if (result.status === 'success') {
      SoundFX.success();
      document.getElementById('title').value = '';
      document.getElementById('description').value = '';
      document.querySelectorAll('.priority-pill').forEach(b => b.classList.toggle('active', b.dataset.value === 'ปานกลาง'));
      document.getElementById('priority').value = 'ปานกลาง';

      await loadTickets();
      showToast(result.line_sent
        ? `บันทึก #${result.id} และส่งแจ้งเตือนเข้า LINE แล้ว!`
        : `บันทึก #${result.id} ลงฐานข้อมูลเรียบร้อยแล้ว`);
    } else {
      SoundFX.error();
      showToast(result.message || 'บันทึกไม่สำเร็จ', 'danger');
    }
  } catch (err) {
    SoundFX.error();
    showToast('เชื่อมต่อฐานข้อมูลล้มเหลว', 'danger');
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<i data-lucide="send" class="icon-sm"></i><span>ส่งแจ้งซ่อม & แจ้งเตือน LINE</span>`;
    if (window.lucide) lucide.createIcons();
  }
});

window.updateStatus = async function (id, newStatus) {
  SoundFX.click();
  showToast(`กำลังอัปเดตสถานะ #${id}...`, 'info');
  try {
    const result = await postToGAS({ action: 'update_status', token: authToken, id, status: newStatus });
    if (result.status === 'success') {
      SoundFX.success();
      await loadTickets();
      showToast(`อัปเดต #${id} เป็น "${newStatus}" แล้ว`);
    } else {
      SoundFX.error();
      showToast(result.message || 'อัปเดตไม่สำเร็จ', 'danger');
    }
  } catch (err) {
    SoundFX.error();
    showToast('อัปเดตสถานะไม่สำเร็จ', 'danger');
  }
};

window.deleteTicket = async function (id) {
  SoundFX.click();
  if (!confirm(`ต้องการลบรายการ ${id} ออกจากฐานข้อมูลใช่หรือไม่?`)) return;
  showToast(`กำลังลบรายการ #${id}...`, 'info');
  try {
    const result = await postToGAS({ action: 'delete', token: authToken, id });
    if (result.status === 'success') {
      SoundFX.success();
      await loadTickets();
      showToast(`ลบรายการ #${id} แล้ว`, 'danger');
    } else {
      SoundFX.error();
      showToast(result.message || 'ลบรายการไม่สำเร็จ', 'danger');
    }
  } catch (err) {
    SoundFX.error();
    showToast('ลบรายการไม่สำเร็จ', 'danger');
  }
};

function getCategoryIcon(category) {
  switch (category) {
    case 'ไอที/คอมพิวเตอร์': return 'cpu';
    case 'ไฟฟ้า/แสงสว่าง': return 'zap';
    case 'แอร์/ประปา': return 'droplets';
    case 'เฟอร์นิเจอร์/อาคาร': return 'armchair';
    default: return 'wrench';
  }
}

function updateStats() {
  const total = tickets.length;
  const pending = tickets.filter(t => t.status === 'รอดำเนินการ').length;
  const progress = tickets.filter(t => t.status === 'กำลังซ่อม').length;
  const done = tickets.filter(t => t.status === 'เสร็จสิ้น').length;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-pending').textContent = pending;
  document.getElementById('stat-progress').textContent = progress;
  document.getElementById('stat-done').textContent = done;

  const circum = 138.23;
  const setRing = (id, count) => {
    const ratio = total === 0 ? 0 : count / total;
    const el = document.getElementById(id);
    if (el) el.style.strokeDashoffset = circum - ratio * circum;
  };
  setRing('ring-pending', pending);
  setRing('ring-progress', progress);
  setRing('ring-done', done);

  const cats = ['ไอที/คอมพิวเตอร์', 'ไฟฟ้า/แสงสว่าง', 'แอร์/ประปา', 'เฟอร์นิเจอร์/อาคาร', 'อื่นๆ'];
  const catBarsEl = document.getElementById('category-bars');
  catBarsEl.innerHTML = cats.map(c => {
    const count = tickets.filter(t => t.category === c).length;
    return `<span class="cat-chip">${escapeHTML(c)} <strong>${count}</strong></span>`;
  }).join('');
}

function renderTickets() {
  updateStats();
  const keyword = searchInput.value.toLowerCase();
  const statusFilter = filterStatus.value;

  const filtered = tickets.filter(t => {
    const matchKeyword =
      t.id.toLowerCase().includes(keyword) ||
      t.title.toLowerCase().includes(keyword) ||
      t.requester.toLowerCase().includes(keyword) ||
      t.department.toLowerCase().includes(keyword);
    const matchStatus = statusFilter === 'ทั้งหมด' || t.status === statusFilter;
    return matchKeyword && matchStatus;
  });

  if (filtered.length === 0) {
    ticketListEl.innerHTML = `<div class="empty-state"><i data-lucide="inbox"></i><span>ยังไม่มีรายการแจ้งซ่อม</span></div>`;
    if (window.lucide) lucide.createIcons();
    return;
  }

  const isAdmin = currentUser && currentUser.role === 'admin';
  const steps = [
    { key: 'รอดำเนินการ', icon: 'clock' },
    { key: 'กำลังซ่อม', icon: 'settings' },
    { key: 'เสร็จสิ้น', icon: 'check-circle-2' }
  ];

  ticketListEl.innerHTML = filtered.map((t, index) => {
    const catIcon = getCategoryIcon(t.category);
    const priorityIcon = t.priority === 'ด่วนมาก' ? 'flame' : 'alert-circle';

    const stepperHtml = steps.map(st => {
      const isActive = t.status === st.key;
      const spinClass = (isActive && st.key === 'กำลังซ่อม') ? 'spin-slow' : '';
      const clickAttr = isAdmin ? `onclick="updateStatus('${t.id}', '${st.key}')"` : '';
      return `
        <button type="button" class="step-btn ${isActive ? 'active' : ''} ${isAdmin ? 'clickable' : ''}" data-step="${st.key}" ${clickAttr} ${isAdmin ? '' : 'disabled'}>
          <i data-lucide="${st.icon}" class="${spinClass}"></i>
          <span>${st.key}</span>
        </button>`;
    }).join('');

    const actionHtml = isAdmin
      ? `<span class="readonly-note"><i data-lucide="mouse-pointer-click"></i> คลิกสถานะด้านบนเพื่ออัปเดต</span>
         <button class="btn-delete" onclick="deleteTicket('${t.id}')">
           <i data-lucide="trash-2"></i> ลบรายการ
         </button>`
      : `<span class="readonly-note"><i data-lucide="shield-check"></i> ติดตามสถานะจากทีมช่างอัตโนมัติ</span>`;

    return `
      <div class="ticket-item" data-priority="${escapeHTML(t.priority)}" data-status="${escapeHTML(t.status)}" style="animation-delay: ${Math.min(index, 6) * 0.04}s">
        <div class="ticket-top">
          <div class="ticket-id-wrap">
            <span class="cat-icon-badge"><i data-lucide="${catIcon}"></i></span>
            <span class="ticket-id">#${escapeHTML(t.id)}</span>
            <span class="ticket-cat">• ${escapeHTML(t.category)}</span>
          </div>
          <div class="badges">
            <span class="badge badge-priority-${t.priority}">
              <i data-lucide="${priorityIcon}"></i> ${escapeHTML(t.priority)}
            </span>
          </div>
        </div>
        <div class="ticket-title">${escapeHTML(t.title)}</div>
        <div class="ticket-desc">${escapeHTML(t.description)}</div>
        <div class="ticket-meta">
          <span class="meta-item"><i data-lucide="user"></i> ${escapeHTML(t.requester)}</span>
          <span class="meta-item"><i data-lucide="building-2"></i> ${escapeHTML(t.department)}</span>
          <span class="meta-item"><i data-lucide="calendar"></i> ${escapeHTML(t.createdAt)}</span>
        </div>
        <div class="status-stepper">${stepperHtml}</div>
        <div class="ticket-actions">${actionHtml}</div>
      </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

searchInput.addEventListener('input', renderTickets);
filterStatus.addEventListener('change', renderTickets);

if (authToken && currentUser) {
  showAppScreen(currentUser, false);
} else {
  showLoginScreen();
}