/**
 * PARKSMART - Global JavaScript Controller
 * Handles Theme Toggling, Toast Notifications, Alert Closures, and UI Utilities
 */

// 1. Toast Notification Helper
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) {
        // Create container dynamically if it does not exist
        const div = document.createElement('div');
        div.id = 'toastContainer';
        div.className = 'toast-container';
        document.body.appendChild(div);
    }
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let icon = 'info';
    if (type === 'success') icon = 'check-circle';
    if (type === 'error') icon = 'alert-triangle';
    
    toast.innerHTML = `
        <i data-lucide="${icon}"></i>
        <span>${message}</span>
    `;
    
    document.getElementById('toastContainer').appendChild(toast);
    
    // Initialize icons for newly appended node
    if (window.lucide) {
        window.lucide.createIcons();
    }
    
    // Remove toast after 4 seconds
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        toast.style.transition = 'opacity 0.3s, transform 0.3s';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Global script startup
document.addEventListener('DOMContentLoaded', () => {
    // 2. Initialize Lucide Icons if available
    if (window.lucide) {
        window.lucide.createIcons();
    }

    // 3. Persistent Dark/Light Mode Theme Selection
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    if (themeToggleBtn) {
        // Check local storage or system preference
        const savedTheme = localStorage.getItem('theme');
        if (savedTheme === 'dark' || (!savedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            document.body.classList.add('dark-mode');
            updateThemeIcon(true);
        } else {
            document.body.classList.remove('dark-mode');
            updateThemeIcon(false);
        }

        themeToggleBtn.addEventListener('click', () => {
            const isDark = document.body.classList.toggle('dark-mode');
            localStorage.setItem('theme', isDark ? 'dark' : 'light');
            updateThemeIcon(isDark);
            
            // Re-render map tiles if Leaflet maps are instantiated on the page
            if (window.mapInstance) {
                // Remove map and recreate to load standard light/dark base layers correctly
                if (typeof window.reinitMapTheme === 'function') {
                    window.reinitMapTheme(isDark);
                }
            }
        });
    }

    function updateThemeIcon(isDark) {
        if (!themeToggleBtn) return;
        const icon = themeToggleBtn.querySelector('i');
        if (icon) {
            if (isDark) {
                icon.setAttribute('data-lucide', 'sun');
                themeToggleBtn.title = "Switch to Light Mode";
            } else {
                icon.setAttribute('data-lucide', 'moon');
                themeToggleBtn.title = "Switch to Dark Mode";
            }
            if (window.lucide) window.lucide.createIcons();
        }
    }

    // 4. Password Field Toggle Visibility
    const passwordToggles = document.querySelectorAll('.password-toggle-icon');
    passwordToggles.forEach(toggle => {
        toggle.addEventListener('click', () => {
            const inputId = toggle.getAttribute('data-target');
            const passInput = document.getElementById(inputId);
            if (passInput) {
                const isPassword = passInput.type === 'password';
                passInput.type = isPassword ? 'text' : 'password';
                
                const icon = toggle.querySelector('i') || toggle;
                if (isPassword) {
                    icon.setAttribute('data-lucide', 'eye-off');
                } else {
                    icon.setAttribute('data-lucide', 'eye');
                }
                if (window.lucide) window.lucide.createIcons();
            }
        });
    });

    // 5. Alert Banner Dimissal Action
    const alertCloses = document.querySelectorAll('.alert-close');
    alertCloses.forEach(btn => {
        btn.addEventListener('click', () => {
            const alertBox = btn.closest('.alert');
            if (alertBox) {
                alertBox.style.opacity = '0';
                alertBox.style.transform = 'translateY(-10px)';
                alertBox.style.transition = 'opacity 0.2s, transform 0.2s';
                setTimeout(() => alertBox.remove(), 200);
            }
        });
    });
});
