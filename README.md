# PARKSMART - Parking Slot Registration System

A premium, full-stack Parking Slot Registration and Management System designed with a modern glassmorphic, responsive user interface. 

PARKSMART allows registered users to discover parking plazas, verify real-time space availability, reserve designated spaces (for cars or motorcycles) with custom entry-time windows, generate printable receipt vouchers, and review reservation history. An administrative panel allows operators to perform secure CRUD management on users, parking garages, and slot configurations, with overrule cancellation capabilities.

---

## 🎨 Design Philosophy & Features

- **Glassmorphic Theme**: Dark/light ambient colors using a slate, white, and primary blue palette, with glowing indicators.
- **Dynamic Slot States**: Color-coded space statuses: **Green** (Available) and **Red** (Occupied).
- **Interactive Leaflet Map**: Uses OpenStreetMap with Leaflet.js (zero API keys needed) to plot coordinates and fly-to markers.
- **Visual Slot selection Map**: Displays a clickable grid in the booking form that dynamically loads available spots, with hidden form sync.
- **Zero-Dependency Print Receipts**: A native, custom-rendered modal ticket styled with bar codes and print triggers.
- **Administrative Override Console**: Full CRUD oversight over users, locations, slots, and bookings.
- **SQL Injection Defense**: Uses parameterized queries and secure password hashing.

---

## 📁 Key File Structure

```text
/
├── app.py                     # Secure Python 3 Flask Backend Controller
├── config.py                  # Environment-based Flask Configuration
├── database.sql               # MySQL database schema and pre-seeded mock records
├── database.json              # Local JSON Database file for immediate Node preview
├── server.ts                  # Node.js/TypeScript Express & Jinja Template Engine preview
├── static/
│   ├── css/
│   │   ├── style.css          # Core variables, master layout, buttons, and alert styling
│   │   ├── login.css          # Auth card visual layouts
│   │   ├── dashboard.css      # User console, bento grid layout, slots grid, ticket styling
│   │   └── admin.css          # Operator cards, custom form panels
│   └── js/
│       ├── script.js          # Password toggles, global toast alerts
│       ├── validation.js      # Full client-side form rules and validation
│       └── dashboard.js       # Leaflet maps and interactive slot grids
└── templates/
    ├── base.html              # Master layout containing CSS, JS, and Google Fonts pairing
    ├── index.html             # Landing showcase
    ├── login.html             # User Sign In
    ├── register.html          # User Sign Up
    ├── dashboard.html         # User Bento Dashboard
    ├── book_slot.html         # Live Interactive booking slot grid
    ├── booking_history.html   # Searchable, filterable booking history with receipt printers
    ├── profile.html           # Change names, phone, and security passwords
    ├── parking_locations.html # Interactive OSM plaza finder map
    ├── admin_login.html       # Operator Access Authentication
    ├── admin_dashboard.html   # Operations panel with system stats
    ├── manage_users.html      # User audit and deletion logs
    ├── manage_slots.html      # Create, edit, and delete parking slot spaces
    ├── manage_locations.html  # Click-to-fill map manager to capture plaza coordinates
    └── manage_bookings.html   # Force-cancel active registrations or clear history logs
```

---

## 🚀 Getting Started (Python Flask + MySQL)

### Prerequisites
- Python 3.8+
- MySQL Server

### 1. Database Installation
Log into your MySQL server and source the schema to seed initial locations and slots:
```bash
mysql -u root -p < database.sql
```

### 2. Environment Configuration
Create a `.env` file in the root folder with your database credentials:
```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=parksmart_db
SECRET_KEY=generate_a_secure_flask_random_key_here
```

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Boot the Server
```bash
python app.py
```
Open [http://localhost:5000](http://localhost:5000) in your web browser.

---

## ⚡ Developer Node.js Preview Engine

To make testing as frictionless as possible within our cloud sandbox workspace, a complete **custom Jinja compiler and Express router** is pre-configured in `server.ts`. This acts as a replica of the Flask server, saving persistent actions directly to `database.json`.

To run the local developer sandbox server:
1. Initialize dependencies:
   ```bash
   npm install
   ```
2. Start the dev server:
   ```bash
   npm run dev
   ```
3. Open the browser at [http://localhost:3000](http://localhost:3000).

---

## 🔒 Security Assertions
- All SQL transactions are fully parameterized via `pymysql` cursor executions to completely mitigate SQL injection vectors.
- User accounts use salted password hashing algorithms.
- Complete route authorization is handled via back-end session verification, keeping admin routing isolated.
