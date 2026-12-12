const API_URL = window.location.origin;

const errorEl = document.getElementById('errorMsg');
const successEl = document.getElementById('successMsg');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');

// Toggle forms
document.getElementById('showRegister')?.addEventListener('click', (e) => {
  e.preventDefault();
  loginForm.style.display = 'none';
  registerForm.style.display = 'block';
  clearMessages();
});

document.getElementById('showLogin')?.addEventListener('click', (e) => {
  e.preventDefault();
  registerForm.style.display = 'none';
  loginForm.style.display = 'block';
  clearMessages();
});

function clearMessages() {
  errorEl.textContent = '';
  successEl.textContent = '';
}

// Register
document.getElementById('registerBtn')?.addEventListener('click', async () => {
  clearMessages();
  const name = document.getElementById('registerName').value.trim();
  const email = document.getElementById('registerEmail').value.trim();
  const password = document.getElementById('registerPassword').value;

  if (!name || !email || !password) {
    errorEl.textContent = 'All fields required';
    return;
  }

  if (name.length > 20) {
    errorEl.textContent = 'Name must be 20 characters or less';
    return;
  }

  try {
    const res = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      errorEl.textContent = data.error || 'Registration failed';
      return;
    }

    successEl.textContent = 'Registration successful! Please login.';
    setTimeout(() => {
      registerForm.style.display = 'none';
      loginForm.style.display = 'block';
      clearMessages();
    }, 1500);
  } catch (err) {
    errorEl.textContent = 'Network error';
    console.error(err);
  }
});

// Login
document.getElementById('loginBtn')?.addEventListener('click', async () => {
  clearMessages();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  if (!email || !password) {
    errorEl.textContent = 'Email and password required';
    return;
  }

  try {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });

    const data = await res.json();

    if (!res.ok) {
      errorEl.textContent = data.error || 'Login failed';
      return;
    }

    // Store tokens and user info
    localStorage.setItem('accessToken', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    localStorage.setItem('user', JSON.stringify(data.user));

    successEl.textContent = 'Login successful! Redirecting...';
    setTimeout(() => {
      window.location.href = 'homepage.html';
    }, 1000);
  } catch (err) {
    errorEl.textContent = 'Network error';
    console.error(err);
  }
});

// Logout function (call from other pages)
function logout() {
  const refreshToken = localStorage.getItem('refreshToken');
  if (refreshToken) {
    fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken })
    }).catch(err => console.error('Logout error', err));
  }
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  window.location.href = 'login.html';
}

// Check if logged in
function isLoggedIn() {
  return !!localStorage.getItem('accessToken');
}

// Get current user
function getCurrentUser() {
  const userStr = localStorage.getItem('user');
  return userStr ? JSON.parse(userStr) : null;
}

// Exchange the refresh token for a new token pair. Only one refresh runs at a
// time: because the server rotates (deletes) refresh tokens on use, parallel
// refreshes would invalidate each other and spuriously log the user out.
let refreshPromise = null;

function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = localStorage.getItem('refreshToken');
      if (!refreshToken) throw new Error('Session expired');

      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken })
      });
      if (!res.ok) throw new Error('Session expired');

      const data = await res.json();
      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      return data.accessToken;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

// Helper to make authenticated requests. On a 401 the access token is
// refreshed once (sharing any in-flight refresh) and the request retried.
async function authFetch(url, options = {}) {
  const doFetch = (token) => fetch(url, {
    ...options,
    headers: { ...options.headers, 'Authorization': `Bearer ${token}` }
  });

  let res = await doFetch(localStorage.getItem('accessToken'));

  if (res.status === 401) {
    try {
      res = await doFetch(await refreshAccessToken());
    } catch (e) {
      logout();
      throw new Error('Session expired');
    }
    if (res.status === 401) {
      logout();
      throw new Error('Session expired');
    }
  }

  return res;
}
