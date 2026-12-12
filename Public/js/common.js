// Shared UI helpers used by every page: the sidebar navigation, toast
// notifications, and small date utilities.
// NOTE: common.js must be loaded after js/auth.js on pages that use logout().

const NAV_LINKS = [
  { href: 'homepage.html', label: 'Dashboard' },
  { href: 'pokedex.html', label: 'Pokédex' },
  { href: 'dmgCalcWeb.html', label: 'Calculator' },
  { href: 'map.html', label: 'Map Viewer' },
  { href: 'gymTracker.html', label: 'Gym Tracker' },
  { href: 'team-builder.html', label: 'Team Builder' },
  { href: 'admin.html', label: 'Admin' },
];

// Render the shared sidebar into any `<aside class="sidebar">` element.
// The last entry is the login/logout link, driven by the auth state.
(function renderSidebar() {
  const aside = document.querySelector('aside.sidebar');
  if (!aside) return;
  const loggedIn = !!localStorage.getItem('accessToken');
  const authLink = loggedIn
    ? '<a href="#" id="authLink">Logout</a>'
    : '<a href="login.html" id="authLink">Login</a>';
  aside.innerHTML =
    '<h2 class="logo">Menu</h2>' +
    NAV_LINKS.map((link) => `<a href="${link.href}">${link.label}</a>`).join('') +
    authLink;

  const link = document.getElementById('authLink');
  if (loggedIn) {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (typeof logout === 'function') logout();
      else window.location.href = 'login.html';
    });
  }
})();

// Toast notifications (singleton container).
function showToast(message, type = 'info', duration = 3000) {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || icons.info}</span><span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// Today's date in the user's timezone, as YYYY-MM-DD (the format the
// progress-tracking endpoints accept for end_date).
function localISODate() {
  const today = new Date();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${today.getFullYear()}-${mm}-${dd}`;
}
