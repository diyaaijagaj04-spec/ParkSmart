/**
 * PARKSMART - Frontend Input Validation Suite
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. User/Admin Registration Form Validation
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', (e) => {
            const roleInput = registerForm.querySelector('input[name="role"]:checked');
            const role = roleInput ? roleInput.value : 'user';

            let isValid = true;
            let errors = [];

            if (role === 'user') {
                const nameInput = document.getElementById('regName');
                const emailInput = document.getElementById('regEmail');
                const phoneInput = document.getElementById('regPhone');
                const passwordInput = document.getElementById('regPassword');
                const confirmInput = document.getElementById('regConfirmPassword');

                // Name validation
                if (!nameInput || !nameInput.value.trim()) {
                    isValid = false;
                    errors.push("Full Name is required.");
                }

                // Email validation
                const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                if (!emailInput || !emailPattern.test(emailInput.value.trim())) {
                    isValid = false;
                    errors.push("Please provide a valid email address.");
                }

                // Phone validation: exactly 10 digits
                const phonePattern = /^\d{10}$/;
                if (!phoneInput || !phonePattern.test(phoneInput.value.trim())) {
                    isValid = false;
                    errors.push("Phone number must contain exactly 10 digits.");
                }

                // Password minimum length
                if (!passwordInput || passwordInput.value.length < 8) {
                    isValid = false;
                    errors.push("Password must be at least 8 characters long.");
                }

                // Match passwords
                if (!passwordInput || !confirmInput || passwordInput.value !== confirmInput.value) {
                    isValid = false;
                    errors.push("Passwords do not match.");
                }
            } else if (role === 'admin') {
                const adminNameInput = document.getElementById('regAdminName');
                const adminUsernameInput = document.getElementById('regAdminUsername');
                const adminEmailInput = document.getElementById('regAdminEmail');
                const adminPasswordInput = document.getElementById('regAdminPassword');
                const adminConfirmInput = document.getElementById('regAdminConfirmPassword');

                // Admin Name
                if (!adminNameInput || !adminNameInput.value.trim()) {
                    isValid = false;
                    errors.push("Admin Name is required.");
                }

                // Username
                if (!adminUsernameInput || !adminUsernameInput.value.trim()) {
                    isValid = false;
                    errors.push("Admin Username is required.");
                }

                // Admin Email (optional or required, let's validate if not blank)
                const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                if (adminEmailInput && adminEmailInput.value.trim() && !emailPattern.test(adminEmailInput.value.trim())) {
                    isValid = false;
                    errors.push("Please provide a valid admin email address.");
                }

                // Password minimum length
                if (!adminPasswordInput || adminPasswordInput.value.length < 8) {
                    isValid = false;
                    errors.push("Admin Password must be at least 8 characters long.");
                }

                // Match passwords
                if (!adminPasswordInput || !adminConfirmInput || adminPasswordInput.value !== adminConfirmInput.value) {
                    isValid = false;
                    errors.push("Admin Passwords do not match.");
                }
            }

            if (!isValid) {
                e.preventDefault();
                showToast(errors[0], 'error');
            }
        });
    }

    // 2. User/Admin Login Form Validation
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', (e) => {
            const roleInput = loginForm.querySelector('input[name="role"]:checked');
            const role = roleInput ? roleInput.value : 'user';
            const passwordInput = document.getElementById('loginPassword');

            if (role === 'user') {
                const emailInput = document.getElementById('loginEmail');
                if (!emailInput || !emailInput.value.trim() || !passwordInput || !passwordInput.value) {
                    e.preventDefault();
                    showToast("Please enter both email and password.", 'error');
                }
            } else if (role === 'admin') {
                const usernameInput = document.getElementById('loginUsername');
                if (!usernameInput || !usernameInput.value.trim() || !passwordInput || !passwordInput.value) {
                    e.preventDefault();
                    showToast("Please enter both username and password.", 'error');
                }
            }
        });
    }

    // 3. Profile Information Form Validation
    const profileInfoForm = document.getElementById('profileInfoForm');
    if (profileInfoForm) {
        profileInfoForm.addEventListener('submit', (e) => {
            const nameInput = document.getElementById('profName');
            const phoneInput = document.getElementById('profPhone');
            
            let isValid = true;
            let errors = [];

            if (!nameInput.value.trim()) {
                isValid = false;
                errors.push("Full Name cannot be blank.");
            }

            const phonePattern = /^\d{10}$/;
            if (!phonePattern.test(phoneInput.value.trim())) {
                isValid = false;
                errors.push("Phone number must contain exactly 10 digits.");
            }

            if (!isValid) {
                e.preventDefault();
                showToast(errors[0], 'error');
            }
        });
    }

    // 4. Change Password Form Validation
    const changePasswordForm = document.getElementById('changePasswordForm');
    if (changePasswordForm) {
        changePasswordForm.addEventListener('submit', (e) => {
            const oldPass = document.getElementById('oldPassword');
            const newPass = document.getElementById('newPassword');
            const confirmNew = document.getElementById('confirmNewPassword');
            
            let isValid = true;
            let errors = [];

            if (!oldPass.value) {
                isValid = false;
                errors.push("Current password is required.");
            }

            if (newPass.value.length < 8) {
                isValid = false;
                errors.push("New password must be at least 8 characters long.");
            }

            if (newPass.value !== confirmNew.value) {
                isValid = false;
                errors.push("Confirm password does not match your new password.");
            }

            if (!isValid) {
                e.preventDefault();
                showToast(errors[0], 'error');
            }
        });
    }
});
