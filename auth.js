const API = 'api.php';

async function apiCall(action, body) {
    const res = await fetch(`${API}?action=${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return res.json();
}

const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const forgotPasswordForm = document.getElementById('forgot-password-form');
const resetPasswordForm = document.getElementById('reset-password-form');
const errorMessage = document.getElementById('error-message');
const authCard = document.querySelector('.auth-card');

if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirm-password').value;

        if (password !== confirmPassword) {
            errorMessage.textContent = 'Passwords do not match.';
            return;
        }

        const res = await apiCall('register', { username, password });

        if (res.success) {
            window.location.href = 'login.html';
        } else {
            errorMessage.textContent = res.message || 'Registration failed.';
            authCard.classList.add('shake');
            // Remove class after animation ends
            setTimeout(() => authCard.classList.remove('shake'), 500);
        }
    });
}

if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;

        const res = await apiCall('login', { username, password });

        if (res.success) {
            window.location.href = 'index.html';
        } else {
            errorMessage.textContent = res.message || 'Invalid username or password.';
            authCard.classList.add('shake');
            // Remove class after animation ends
            setTimeout(() => authCard.classList.remove('shake'), 500);
        }
    });
}

if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('username').value;
        const messageEl = document.getElementById('message');
        messageEl.textContent = 'Processing...';

        const res = await apiCall('forgot_password', { username });

        if (res.success) {
            messageEl.textContent = "If an account with that username exists, a reset link has been generated.";
            // In a real app, this link would be emailed. For this demo, we show it to the user.
            if (res.reset_link) {
                alert(`DEMO ONLY: Password Reset Link:\n\n${res.reset_link}`);
            }
        } else {
            messageEl.textContent = res.message || 'An error occurred.';
        }
    });
}

if (resetPasswordForm) {
    // Get token from URL on page load
    const urlParams = new URLSearchParams(window.location.search);
    const token = urlParams.get('token');
    const tokenInput = document.getElementById('token');
    if (token) {
        tokenInput.value = token;
    } else {
        document.querySelector('.auth-card').innerHTML = '<h1>Invalid or missing token.</h1><p><a href="login.html">Back to Login</a></p>';
    }

    resetPasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirm-password').value;
        const messageEl = document.getElementById('message');

        if (password !== confirmPassword) {
            messageEl.textContent = 'Passwords do not match.';
            return;
        }

        const res = await apiCall('reset_password', { token: tokenInput.value, password });

        if (res.success) {
            messageEl.textContent = 'Password has been reset successfully! Redirecting to login...';
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 3000);
        } else {
            messageEl.textContent = res.message || 'Failed to reset password. The link may be invalid or expired.';
        }
    });
}

// Redirect if already logged in
(async () => {
    const res = await fetch(`${API}?action=check_session`);
    const data = await res.json();
    if (data.loggedIn && (loginForm || registerForm)) {
        window.location.href = 'index.html';
    }
})();