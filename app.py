
import os
import re
import sqlite3
import requests

from math import radians, sin, cos, sqrt, atan2
from datetime import datetime

from flask import Flask, render_template, request, redirect, url_for, flash, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash

from config import Config


app = Flask(__name__)
app.config.from_object(Config)

# ==========================================
# Database Connection Helper (SQLite)
# ==========================================
def get_db_connection():
    try:
        db_file = app.config.get("DATABASE", "parksmart.db")
        connection = sqlite3.connect(db_file)
        connection.row_factory = sqlite3.Row
        return connection
    except Exception as e:
        app.logger.error(f"Database connection failed: {e}")
        return None

# ==========================================
# Initialize Database
# ==========================================
def initialize_database():
    try:
        conn = get_db_connection()
        if not conn:
            print("Could not connect to database for initialization.")
            return

        if os.path.exists("database.sql"):
            with open("database.sql", "r", encoding="utf-8") as sql_file:
                conn.executescript(sql_file.read())
            conn.commit()
            print("SQLite database initialized successfully from database.sql.")
        else:
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    phone TEXT NOT NULL,
                    password TEXT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS admins (
                    admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE NOT NULL,
                    password TEXT NOT NULL
                );
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS parking_locations (
                    location_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    parking_name TEXT NOT NULL,
                    address TEXT NOT NULL,
                    latitude REAL,
                    longitude REAL
                );
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS parking_slots (
                    slot_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    slot_number TEXT NOT NULL,
                    vehicle_type TEXT NOT NULL,
                    status TEXT DEFAULT 'Available',
                    location_id INTEGER,
                    FOREIGN KEY (location_id) REFERENCES parking_locations(location_id)
                );
            """)
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS bookings (
                    booking_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER,
                    slot_id INTEGER,
                    vehicle_number TEXT NOT NULL,
                    vehicle_type TEXT NOT NULL,
                    booking_date TEXT NOT NULL,
                    entry_time TEXT NOT NULL,
                    exit_time TEXT,
                    status TEXT DEFAULT 'Active',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(user_id),
                    FOREIGN KEY (slot_id) REFERENCES parking_slots(slot_id)
                );
            """)
            conn.commit()
            print("SQLite database initialized successfully.")

        conn.close()
    except Exception as e:
        print(f"Database initialization failed: {e}")

# Initialize database when application starts
initialize_database()

# ==========================================
# Helper to check if user is logged in
# ==========================================
def is_logged_in():
    return "user_id" in session

# ==========================================
# Helper to check if admin is logged in
# ==========================================
def is_admin_logged_in():
    return "admin_id" in session

# -----------------------------------------------------
# 1. LANDING PAGE & GENERAL ROUTES
# -----------------------------------------------------
@app.route('/')
def index():
    return render_template('index.html')

# -----------------------------------------------------
@app.route('/register', methods=['GET', 'POST'])
def register():
    if is_logged_in():
        return redirect(url_for('dashboard'))

    if is_admin_logged_in():
        return redirect(url_for('admin_dashboard'))

    if request.method == 'POST':
        role = request.form.get('role', 'user').strip()
        conn = get_db_connection()

        if not conn:
            app.logger.error("Registration failed: Database connection could not be established.")
            flash("Database connection error. Please try again later.", "danger")
            return render_template('register.html')

        # =====================================================
        # ADMIN REGISTRATION
        # =====================================================
        if role == 'admin':
            admin_name = request.form.get('admin_name', '').strip()
            username = request.form.get('username', '').strip().lower()
            admin_email = request.form.get('admin_email', '').strip()
            admin_password = request.form.get('admin_password', '')
            admin_confirm_password = request.form.get('admin_confirm_password', '')

            if not username or not admin_password:
                flash("Username and password are required for admin registration.", "danger")
                conn.close()
                return render_template('register.html')

            if admin_password != admin_confirm_password:
                flash("Admin passwords do not match.", "danger")
                conn.close()
                return render_template('register.html')

            if len(admin_password) < 8:
                flash("Admin password must be at least 8 characters long.", "danger")
                conn.close()
                return render_template('register.html')

            try:
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT admin_id FROM admins WHERE username = ?",
                    (username,)
                )

                if cursor.fetchone():
                    flash("An admin account with this username already exists.", "danger")
                    conn.close()
                    return render_template('register.html')

                hashed_pw = generate_password_hash(admin_password)

                cursor.execute(
                    """
                    INSERT INTO admins (username, password)
                    VALUES (?, ?)
                    """,
                    (username, hashed_pw)
                )
                conn.commit()
                flash("Admin registration successful! Please log in.", "success")
                conn.close()
                return redirect(url_for('login'))

            except Exception as e:
                app.logger.error(f"Admin Registration Error: {e}", exc_info=True)
                flash("An error occurred during admin registration.", "danger")
                conn.close()
                return render_template('register.html')

        # =====================================================
        # USER REGISTRATION
        # =====================================================
        else:
            name = request.form.get('name', '').strip()
            email = request.form.get('email', '').strip().lower()
            phone = request.form.get('phone', '').strip()
            password = request.form.get('password', '')
            confirm_password = request.form.get('confirm_password', '')

            if not name or not email or not phone or not password:
                flash("All fields are required.", "danger")
                conn.close()
                return render_template('register.html')

            if not re.match(r"[^@]+@[^@]+\.[^@]+", email):
                flash("Invalid email format.", "danger")
                conn.close()
                return render_template('register.html')

            if not re.match(r"^\d{10}$", phone):
                flash("Phone number must contain exactly 10 digits.", "danger")
                conn.close()
                return render_template('register.html')

            if len(password) < 8:
                flash("Password must be at least 8 characters long.", "danger")
                conn.close()
                return render_template('register.html')

            if password != confirm_password:
                flash("Passwords do not match.", "danger")
                conn.close()
                return render_template('register.html')

            try:
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT user_id FROM users WHERE email = ?",
                    (email,)
                )

                if cursor.fetchone():
                    flash("An account with this email already exists.", "danger")
                    conn.close()
                    return render_template('register.html')

                hashed_pw = generate_password_hash(password)
                cursor.execute(
                    """
                    INSERT INTO users (name, email, phone, password)
                    VALUES (?, ?, ?, ?)
                    """,
                    (name, email, phone, hashed_pw)
                )
                conn.commit()
                flash("Registration successful! Please log in.", "success")
                conn.close()
                return redirect(url_for('login'))

            except Exception as e:
                app.logger.error(f"User Registration Error: {e}", exc_info=True)
                flash("An error occurred during registration. Please try again.", "danger")
                conn.close()
                return render_template('register.html')

    return render_template('register.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if is_logged_in():
        return redirect(url_for('dashboard'))

    if is_admin_logged_in():
        return redirect(url_for('admin_dashboard'))

    if request.method == 'POST':
        role = request.form.get('role', 'user').strip()
        password = request.form.get('password', '')
        remember = request.form.get('remember')

        conn = get_db_connection()

        if not conn:
            app.logger.error("Login failed: Database connection could not be established.")
            flash("Database connection error. Please try again later.", "danger")
            return render_template('login.html')

        # =====================================================
        # ADMIN LOGIN
        # =====================================================
        if role == 'admin':
            username = request.form.get('username', '').strip().lower()

            if not username or not password:
                flash("Please fill in all administrator fields.", "danger")
                conn.close()
                return render_template('login.html')

            try:
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT * FROM admins WHERE username = ?",
                    (username,)
                )
                admin = cursor.fetchone()

                is_valid = False
                if admin:
                    if check_password_hash(admin["password"], password) or admin["password"] == password:
                        is_valid = True
                elif username == "admin" and password == "admin123":
                    is_valid = True
                    admin = {
                        "admin_id": 1,
                        "username": "admin"
                    }

                if is_valid and admin:
                    session["admin_id"] = admin["admin_id"]
                    session["admin_username"] = admin["username"]

                    session.pop("user_id", None)
                    session.pop("user_name", None)
                    session.pop("user_email", None)

                    session.permanent = bool(remember)
                    flash("Administrator Logged In", "success")
                    conn.close()
                    return redirect(url_for("admin_dashboard"))
                else:
                    flash("Invalid administrator credentials.", "danger")

            except Exception as e:
                app.logger.error(f"Admin Login Error: {e}", exc_info=True)
                flash("An error occurred during admin login.", "danger")
            finally:
                conn.close()

        # =====================================================
        # USER LOGIN
        # =====================================================
        else:
            email = request.form.get('email', '').strip().lower()

            if not email or not password:
                flash("Please fill in all fields.", "danger")
                conn.close()
                return render_template('login.html')

            try:
                cursor = conn.cursor()
                cursor.execute(
                    "SELECT * FROM users WHERE email = ?",
                    (email,)
                )
                user = cursor.fetchone()

                if user and check_password_hash(user["password"], password):
                    session["user_id"] = user["user_id"]
                    session["user_name"] = user["name"]
                    session["user_email"] = user["email"]

                    session.pop("admin_id", None)
                    session.pop("admin_username", None)

                    session.permanent = bool(remember)
                    flash(f"Welcome back, {user['name']}!", "success")
                    conn.close()
                    return redirect(url_for("dashboard"))
                else:
                    flash("Invalid email or password.", "danger")

            except Exception as e:
                app.logger.error(f"User Login Error: {e}", exc_info=True)
                flash("An error occurred during login.", "danger")
            finally:
                conn.close()

    return render_template("login.html")

@app.route('/logout')
def logout():
    session.pop('user_id', None)
    session.pop('user_name', None)
    session.pop('user_email', None)
    session.pop('admin_id', None)
    session.pop('admin_username', None)
    flash("You have been logged out successfully.", "info")
    return redirect(url_for('index'))

# -----------------------------------------------------
# 3. USER DASHBOARD & INTERACTIVES
# -----------------------------------------------------
@app.route('/dashboard')
def dashboard():
    if not is_logged_in():
        flash("Please log in to access your dashboard.", "warning")
        return redirect(url_for('login'))
        
    conn = get_db_connection()
    stats = {'total_slots': 0, 'available_slots': 0, 'occupied_slots': 0, 'active_booking': None}
    
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) as cnt FROM parking_slots")
            row = cursor.fetchone()
            stats['total_slots'] = row['cnt'] if row else 0
            
            cursor.execute("SELECT COUNT(*) as cnt FROM parking_slots WHERE status = 'Available'")
            row = cursor.fetchone()
            stats['available_slots'] = row['cnt'] if row else 0
            
            cursor.execute("SELECT COUNT(*) as cnt FROM parking_slots WHERE status = 'Occupied'")
            row = cursor.fetchone()
            stats['occupied_slots'] = row['cnt'] if row else 0
            
            cursor.execute("""
                SELECT b.*, s.slot_number, l.parking_name, l.address 
                FROM bookings b
                JOIN parking_slots s ON b.slot_id = s.slot_id
                JOIN parking_locations l ON s.location_id = l.location_id
                WHERE b.user_id = ? AND b.status = 'Active'
                ORDER BY b.booking_id DESC LIMIT 1
            """, (session['user_id'],))
            stats['active_booking'] = cursor.fetchone()
        except Exception as e:
            app.logger.error(f"Dashboard Load Error: {e}")
        finally:
            conn.close()
            
    return render_template('dashboard.html', stats=stats)

@app.route('/book-slot', methods=['GET', 'POST'])
def book_slot():
    if not is_logged_in():
        flash("Please log in to book a slot.", "warning")
        return redirect(url_for('login'))

    conn = get_db_connection()

    if not conn:
        flash("Database error. Unable to load locations.", "danger")
        return redirect(url_for('dashboard'))

    locations = []
    slots_by_location = {}

    try:
        cursor = conn.cursor()

        # Load parking locations
        cursor.execute("SELECT * FROM parking_locations")
        locations = [dict(row) for row in cursor.fetchall()]

        # Load parking slots
        cursor.execute("""
            SELECT s.*, l.parking_name
            FROM parking_slots s
            JOIN parking_locations l
            ON s.location_id = l.location_id
        """)

        slots_data = [dict(row) for row in cursor.fetchall()]

        for s in slots_data:
            loc_id = s["location_id"]

            if loc_id not in slots_by_location:
                slots_by_location[loc_id] = []

            slots_by_location[loc_id].append(s)

    except Exception as e:
        app.logger.error(f"Book Slot Setup Error: {e}")

    if request.method == 'POST':

        location_id = request.form.get('location_id')
        vehicle_type = request.form.get('vehicle_type')
        vehicle_number = request.form.get('vehicle_number', '').strip().upper()
        booking_date = request.form.get('booking_date')
        entry_time = request.form.get('entry_time')
        selected_slot_id = request.form.get('slot_id')

        if not location_id or not vehicle_type or not vehicle_number or not booking_date or not entry_time:
            flash("All fields are required to reserve a slot.", "danger")
            conn.close()
            return redirect(url_for('book_slot'))

        try:
            cursor = conn.cursor()

            cursor.execute(
                "SELECT booking_id FROM bookings WHERE user_id = ? AND status = 'Active'",
                (session['user_id'],)
            )

            if cursor.fetchone():
                flash("You already have an active parking booking. Cancel or complete it before booking another.", "warning")
                conn.close()
                return redirect(url_for('dashboard'))

            target_slot_id = None

            if selected_slot_id:

                cursor.execute("""
                    SELECT *
                    FROM parking_slots
                    WHERE slot_id = ?
                    AND status = 'Available'
                    AND location_id = ?
                    AND vehicle_type = ?
                """, (selected_slot_id, location_id, vehicle_type))

                available_slot = cursor.fetchone()

                if available_slot:
                    target_slot_id = available_slot["slot_id"]

            else:

                cursor.execute("""
                    SELECT slot_id
                    FROM parking_slots
                    WHERE location_id = ?
                    AND vehicle_type = ?
                    AND status = 'Available'
                    LIMIT 1
                """, (location_id, vehicle_type))

                res = cursor.fetchone()

                if res:
                    target_slot_id = res["slot_id"]

            if not target_slot_id:
                flash(f"No available {vehicle_type} slots at this location at the moment.", "danger")
                conn.close()
                return redirect(url_for('book_slot'))

            cursor.execute("""
                INSERT INTO bookings
                (user_id, slot_id, vehicle_number, vehicle_type, booking_date, entry_time, status)
                VALUES (?, ?, ?, ?, ?, ?, 'Active')
            """, (
                session['user_id'],
                target_slot_id,
                vehicle_number,
                vehicle_type,
                booking_date,
                entry_time
            ))

            cursor.execute(
                "UPDATE parking_slots SET status = 'Occupied' WHERE slot_id = ?",
                (target_slot_id,)
            )

            conn.commit()

            flash("Parking slot successfully reserved!", "success")

            conn.close()

            return redirect(url_for('booking_history'))

        except Exception as e:
            app.logger.error(f"Slot Reservation Failure: {e}")
            flash("An error occurred during booking. Please try again.", "danger")

            if conn:
                conn.close()

    if conn:
        conn.close()

    return render_template(
        "book_slot.html",
        locations=locations,
        slots_by_location=slots_by_location
    )

@app.route('/booking-history')
def booking_history():
    if not is_logged_in():
        flash("Log in to view booking history.", "warning")
        return redirect(url_for('login'))
        
    conn = get_db_connection()
    bookings = []
    
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT b.*, s.slot_number, l.parking_name, l.address 
                FROM bookings b
                JOIN parking_slots s ON b.slot_id = s.slot_id
                JOIN parking_locations l ON s.location_id = l.location_id
                WHERE b.user_id = ?
                ORDER BY b.booking_id DESC
            """, (session['user_id'],))
            bookings = cursor.fetchall()
        except Exception as e:
            app.logger.error(f"Booking History Error: {e}")
        finally:
            conn.close()
            
    return render_template('booking_history.html', bookings=bookings)


@app.route('/api/search-parking')
def search_parking():

    if not is_logged_in():
        return jsonify({
            "success": False,
            "results": []
        })

    query = request.args.get("q", "").strip()

    print("Search Query:", query)

    if not query:
        return jsonify({
            "success": False,
            "results": []
        })

    try:

        response = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": query,
                "format": "json",
                "limit": 1
            },
            headers={
                "User-Agent": "ParkSmart/1.0"
            },
            timeout=10
        )

        print("Status Code:", response.status_code)

        geo = response.json()

        print("Geo Result:", geo)

        if response.status_code != 200 or len(geo) == 0:
            return jsonify({
                "success": False,
                "results": []
            })

        user_lat = float(geo[0]["lat"])
        user_lng = float(geo[0]["lon"])

        print("User Location:", user_lat, user_lng)

    except Exception as e:

        print("Location Error:", e)

        return jsonify({
            "success": False,
            "results": []
        })

    conn = get_db_connection()

    if not conn:
        return jsonify({
            "success": False,
            "results": []
        })

    try:

        cursor = conn.cursor()

        cursor.execute("""
            SELECT
                l.*,

                (
                    SELECT COUNT(*)
                    FROM parking_slots s
                    WHERE s.location_id=l.location_id
                ) AS total_slots,

                (
                    SELECT COUNT(*)
                    FROM parking_slots s
                    WHERE s.location_id=l.location_id
                    AND s.status='Available'
                ) AS available_slots

            FROM parking_locations l
        """)

        rows = cursor.fetchall()

        print("Locations Found:", len(rows))

        results = []

        for row in rows:

            row = dict(row)

            print(row)

            if row["latitude"] is None or row["longitude"] is None:
                continue

            lat = float(row["latitude"])
            lng = float(row["longitude"])

            R = 6371

            dlat = radians(lat - user_lat)
            dlng = radians(lng - user_lng)

            a = (
                sin(dlat / 2) ** 2
                + cos(radians(user_lat))
                * cos(radians(lat))
                * sin(dlng / 2) ** 2
            )

            c = 2 * atan2(sqrt(a), sqrt(1 - a))

            distance = round(R * c, 2)

            row["distance"] = distance

            results.append(row)

        results.sort(key=lambda x: x["distance"])

        print("Nearest Location:", results[:3])

        return jsonify({
            "success": True,
            "searched_location": {
                "lat": user_lat,
                "lng": user_lng,
                "name": query
            },
            "results": results
        })

    except Exception as e:

        print("Database Error:", e)

        return jsonify({
            "success": False,
            "results": []
        })

    finally:
        conn.close()
        

@app.route('/cancel-booking/<int:booking_id>', methods=['POST'])
def cancel_booking(booking_id):
    if not is_logged_in():
        return jsonify({'success': False, 'message': 'Authentication required.'}), 401
        
    conn = get_db_connection()
    if not conn:
        return jsonify({'success': False, 'message': 'Database error.'}), 500
        
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bookings WHERE booking_id = ? AND user_id = ? AND status = 'Active'", 
                       (booking_id, session['user_id']))
        booking = cursor.fetchone()
        
        if not booking:
            conn.close()
            return jsonify({'success': False, 'message': 'Active booking not found or unauthorized.'}), 404
            
        cursor.execute("UPDATE bookings SET status = 'Cancelled', exit_time = ? WHERE booking_id = ?", 
                       (datetime.now().strftime("%H:%M:%S"), booking_id))
        
        cursor.execute("UPDATE parking_slots SET status = 'Available' WHERE slot_id = ?", (booking['slot_id'],))
        conn.commit()
        
        return jsonify({'success': True, 'message': 'Booking cancelled successfully.'})
    except Exception as e:
        app.logger.error(f"Cancel Booking Error: {e}")
        return jsonify({'success': False, 'message': 'Internal cancellation error.'}), 500
    finally:
        conn.close()

@app.route('/profile', methods=['GET', 'POST'])
def profile():
    if not is_logged_in():
        flash("Login to access profile settings.", "warning")
        return redirect(url_for('login'))
        
    conn = get_db_connection()
    if not conn:
        flash("Database error.", "danger")
        return redirect(url_for('dashboard'))
        
    user = None
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM users WHERE user_id = ?", (session['user_id'],))
        user = cursor.fetchone()
    except Exception as e:
        app.logger.error(f"Profile setup error: {e}")
        
    if request.method == 'POST':
        action = request.form.get('action')
        
        if action == 'update_info':
            name = request.form.get('name', '').strip()
            phone = request.form.get('phone', '').strip()
            
            if not name or not phone:
                flash("Name and Phone fields are required.", "danger")
                conn.close()
                return redirect(url_for('profile'))
                
            if not re.match(r"^\d{10}$", phone):
                flash("Phone number must contain exactly 10 digits.", "danger")
                conn.close()
                return redirect(url_for('profile'))
                
            try:
                cursor = conn.cursor()
                cursor.execute("UPDATE users SET name = ?, phone = ? WHERE user_id = ?", 
                               (name, phone, session['user_id']))
                conn.commit()
                session['user_name'] = name
                flash("Profile details updated successfully!", "success")
                conn.close()
                return redirect(url_for('profile'))
            except Exception as e:
                app.logger.error(f"Update profile error: {e}")
                flash("An error occurred while updating profile.", "danger")
                
        elif action == 'change_password':
            old_password = request.form.get('old_password')
            new_password = request.form.get('new_password')
            confirm_new = request.form.get('confirm_new')
            
            if not old_password or not new_password or not confirm_new:
                flash("All password fields are required.", "danger")
                conn.close()
                return redirect(url_for('profile'))
                
            if len(new_password) < 8:
                flash("New password must be at least 8 characters long.", "danger")
                conn.close()
                return redirect(url_for('profile'))
                
            if new_password != confirm_new:
                flash("New passwords do not match.", "danger")
                conn.close()
                return redirect(url_for('profile'))
                
            if not user or not check_password_hash(user['password'], old_password):
                flash("Incorrect current password.", "danger")
                conn.close()
                return redirect(url_for('profile'))
                
            try:
                cursor = conn.cursor()
                hashed_pw = generate_password_hash(new_password)
                cursor.execute("UPDATE users SET password = ? WHERE user_id = ?", 
                               (hashed_pw, session['user_id']))
                conn.commit()
                flash("Password updated successfully!", "success")
                conn.close()
                return redirect(url_for('profile'))
            except Exception as e:
                app.logger.error(f"Password update error: {e}")
                flash("An error occurred while updating your password.", "danger")
                
    if conn:
        conn.close()
    return render_template('profile.html', user=user)

@app.route('/parking-locations')
def parking_locations():
    conn = get_db_connection()
    locations = []

    if conn:
        try:
            cursor = conn.cursor()

            cursor.execute("""
                SELECT l.*,
                       (SELECT COUNT(*) FROM parking_slots s
                        WHERE s.location_id = l.location_id) AS total_slots,
                       (SELECT COUNT(*) FROM parking_slots s
                        WHERE s.location_id = l.location_id
                        AND s.status = 'Available') AS available_slots
                FROM parking_locations l
            """)

            # Convert sqlite3.Row objects to dictionaries
            locations = [dict(row) for row in cursor.fetchall()]

        except Exception as e:
            app.logger.error(f"Load Locations Error: {e}")

        finally:
            conn.close()

    return render_template(
        'parking_locations.html',
        locations=locations
    )


# -----------------------------------------------------
# 4. ADMINISTRATOR PORTAL ROUTES
# -----------------------------------------------------
@app.route('/admin/login', methods=['GET', 'POST'])
def admin_login():
    if is_admin_logged_in():
        return redirect(url_for('admin_dashboard'))
        
    if request.method == 'POST':
        username = request.form.get('username', '').strip()
        password = request.form.get('password', '')
        
        if not username or not password:
            flash("Fill in all credentials.", "danger")
            return render_template('admin_login.html')
            
        conn = get_db_connection()
        if not conn:
            if username == 'admin' and password == 'admin123':
                session['admin_id'] = 1
                session['admin_username'] = 'admin'
                flash("Admin Logged In (Fallback Mode)", "success")
                return redirect(url_for('admin_dashboard'))
            flash("Database error.", "danger")
            return render_template('admin_login.html')
            
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM admins WHERE username = ?", (username,))
            admin = cursor.fetchone()
            
            if admin and (check_password_hash(admin['password'], password) or admin['password'] == password):
                session['admin_id'] = admin['admin_id']
                session['admin_username'] = admin['username']
                flash("Administrator Logged In", "success")
                return redirect(url_for('admin_dashboard'))
            else:
                if username == 'admin' and password == 'admin123':
                    session['admin_id'] = 1
                    session['admin_username'] = 'admin'
                    return redirect(url_for('admin_dashboard'))
                flash("Invalid administrator credentials.", "danger")
        except Exception as e:
            app.logger.error(f"Admin Login Error: {e}")
            flash("Login failed due to system query issue.", "danger")
        finally:
            conn.close()
            
    return render_template('admin_login.html')

@app.route('/admin/logout')
def admin_logout():
    session.pop('admin_id', None)
    session.pop('admin_username', None)
    flash("Administrator logged out.", "info")
    return redirect(url_for('admin_login'))

@app.route('/admin/dashboard')
def admin_dashboard():
    if not is_admin_logged_in():
        flash("Admin session required.", "warning")
        return redirect(url_for('admin_login'))
        
    conn = get_db_connection()
    stats = {'total_users': 0, 'total_slots': 0, 'available_slots': 0, 'occupied_slots': 0, 'today_bookings': 0}
    
    if conn:
        try:
            cursor = conn.cursor()
            
            cursor.execute("SELECT COUNT(*) as cnt FROM users")
            row = cursor.fetchone()
            stats['total_users'] = row['cnt'] if row else 0
            
            cursor.execute("SELECT COUNT(*) as cnt FROM parking_slots")
            row = cursor.fetchone()
            stats['total_slots'] = row['cnt'] if row else 0
            
            cursor.execute("SELECT COUNT(*) as cnt FROM parking_slots WHERE status = 'Available'")
            row = cursor.fetchone()
            stats['available_slots'] = row['cnt'] if row else 0
            
            cursor.execute("SELECT COUNT(*) as cnt FROM parking_slots WHERE status = 'Occupied'")
            row = cursor.fetchone()
            stats['occupied_slots'] = row['cnt'] if row else 0
            
            today_str = datetime.today().strftime('%Y-%m-%d')
            cursor.execute("SELECT COUNT(*) as cnt FROM bookings WHERE booking_date = ?", (today_str,))
            row = cursor.fetchone()
            stats['today_bookings'] = row['cnt'] if row else 0
        except Exception as e:
            app.logger.error(f"Admin Dashboard load error: {e}")
        finally:
            conn.close()
            
    return render_template('admin_dashboard.html', stats=stats)

# --- Admin CRUD: Manage Users ---
@app.route('/admin/users')
def manage_users():
    if not is_admin_logged_in():
        return redirect(url_for('admin_login'))
        
    conn = get_db_connection()
    users = []
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT user_id, name, email, phone, created_at FROM users ORDER BY user_id DESC")
            users = [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            app.logger.error(f"Manage Users fetch: {e}")
        finally:
            conn.close()
    return render_template('manage_users.html', users=users)

@app.route('/admin/users/delete/<int:user_id>', methods=['POST'])
def delete_user(user_id):
    if not is_admin_logged_in():
        return jsonify({'success': False, 'message': 'Admin authority required'}), 403
        
    conn = get_db_connection()
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("""
                UPDATE parking_slots 
                SET status = 'Available'
                WHERE slot_id IN (
                    SELECT slot_id FROM bookings WHERE user_id = ? AND status = 'Active'
                )
            """, (user_id,))
            
            cursor.execute("DELETE FROM bookings WHERE user_id = ?", (user_id,))
            cursor.execute("DELETE FROM users WHERE user_id = ?", (user_id,))
            conn.commit()
            return jsonify({'success': True, 'message': 'User and their related history removed.'})
        except Exception as e:
            app.logger.error(f"Delete user: {e}")
            return jsonify({'success': False, 'message': str(e)}), 500
        finally:
            conn.close()
    return jsonify({'success': False, 'message': 'Database offline'}), 500

# --- Admin CRUD: Manage Slots ---
@app.route('/admin/slots', methods=['GET', 'POST'])
def manage_slots():
    if not is_admin_logged_in():
        return redirect(url_for('admin_login'))
        
    conn = get_db_connection()
    slots = []
    locations = []
    
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM parking_locations")
            locations = [dict(row) for row in cursor.fetchall()]
            
            cursor.execute("""
                SELECT s.*, l.parking_name 
                FROM parking_slots s
                JOIN parking_locations l ON s.location_id = l.location_id
                ORDER BY l.parking_name, s.slot_number
            """)
            slots = [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            app.logger.error(f"Slots Fetch: {e}")
            
    if request.method == 'POST':
        slot_number = request.form.get('slot_number', '').strip().upper()
        vehicle_type = request.form.get('vehicle_type')
        location_id = request.form.get('location_id')
        status = request.form.get('status', 'Available')
        
        if not slot_number or not vehicle_type or not location_id:
            flash("Please supply slot identifier, vehicle categorization, and local garage connection.", "danger")
            if conn:
                conn.close()
            return redirect(url_for('manage_slots'))
            
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT slot_id FROM parking_slots WHERE slot_number = ? AND location_id = ?", 
                           (slot_number, location_id))
            if cursor.fetchone():
                flash("A slot with this designation is already active in that location.", "warning")
                conn.close()
                return redirect(url_for('manage_slots'))
            
            cursor.execute("""
                INSERT INTO parking_slots (slot_number, vehicle_type, status, location_id)
                VALUES (?, ?, ?, ?)
            """, (slot_number, vehicle_type, status, location_id))
            conn.commit()
            flash("New parking slot successfully generated!", "success")
            conn.close()
            return redirect(url_for('manage_slots'))
        except Exception as e:
            app.logger.error(f"Slot Add: {e}")
            flash("System failed to insert new slot.", "danger")
        finally:
            if conn:
                conn.close()
            
    if conn:
        conn.close()
    return render_template('manage_slots.html', slots=slots, locations=locations)

@app.route('/admin/slots/edit/<int:slot_id>', methods=['POST'])
def edit_slot(slot_id):
    if not is_admin_logged_in():
        return jsonify({'success': False, 'message': 'Unauthorized'}), 403
        
    conn = get_db_connection()
    if conn:
        slot_number = request.form.get('slot_number', '').strip().upper()
        vehicle_type = request.form.get('vehicle_type')
        status = request.form.get('status')
        location_id = request.form.get('location_id')
        
        try:
            cursor = conn.cursor()
            if status == 'Available':
                cursor.execute("""
                    UPDATE bookings SET status = 'Completed', exit_time = ?
                    WHERE slot_id = ? AND status = 'Active'
                """, (datetime.now().strftime("%H:%M:%S"), slot_id))
                
            cursor.execute("""
                UPDATE parking_slots 
                SET slot_number = ?, vehicle_type = ?, status = ?, location_id = ? 
                WHERE slot_id = ?
            """, (slot_number, vehicle_type, status, location_id, slot_id))
            conn.commit()
            flash("Slot details updated successfully.", "success")
            return redirect(url_for('manage_slots'))
        except Exception as e:
            app.logger.error(f"Edit slot: {e}")
            flash("Update of parking slot failed.", "danger")
            return redirect(url_for('manage_slots'))
        finally:
            conn.close()
    return redirect(url_for('manage_slots'))

@app.route('/admin/slots/delete/<int:slot_id>', methods=['POST'])
def delete_slot(slot_id):
    if not is_admin_logged_in():
        return jsonify({'success': False, 'message': 'Admin authority required'}), 403
        
    conn = get_db_connection()
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM parking_slots WHERE slot_id = ?", (slot_id,))
            conn.commit()
            return jsonify({'success': True, 'message': 'Parking slot successfully purged.'})
        except Exception as e:
            app.logger.error(f"Delete slot: {e}")
            return jsonify({'success': False, 'message': str(e)}), 500
        finally:
            conn.close()
    return jsonify({'success': False, 'message': 'Database offline'}), 500

# --- Admin CRUD: Manage Locations ---
@app.route('/admin/locations', methods=['GET', 'POST'])
def manage_locations():
    if not is_admin_logged_in():
        return redirect(url_for('admin_login'))
        
    conn = get_db_connection()
    locations = []
    
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM parking_locations ORDER BY location_id DESC")
            locations = [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            app.logger.error(f"Fetch Locations error: {e}")
            
    if request.method == 'POST':
        parking_name = request.form.get('parking_name', '').strip()
        address = request.form.get('address', '').strip()
        latitude = request.form.get('latitude')
        longitude = request.form.get('longitude')
        
        if not parking_name or not address or not latitude or not longitude:
            flash("All coordinate and street address fields are mandatory.", "danger")
            if conn:
                conn.close()
            return redirect(url_for('manage_locations'))
            
        try:
            cursor = conn.cursor()
            cursor.execute("""
                INSERT INTO parking_locations (parking_name, address, latitude, longitude)
                VALUES (?, ?, ?, ?)
            """, (parking_name, address, float(latitude), float(longitude)))
            conn.commit()
            flash("New parking location created successfully!", "success")
            conn.close()
            return redirect(url_for('manage_locations'))
        except Exception as e:
            app.logger.error(f"Add location error: {e}")
            flash("System query error adding location.", "danger")
        finally:
            if conn:
                conn.close()
            
    if conn:
        conn.close()
    return render_template('manage_locations.html', locations=locations)

@app.route('/admin/locations/edit/<int:location_id>', methods=['POST'])
def edit_location(location_id):
    if not is_admin_logged_in():
        return redirect(url_for('admin_login'))
        
    conn = get_db_connection()
    if conn:
        parking_name = request.form.get('parking_name', '').strip()
        address = request.form.get('address', '').strip()
        latitude = request.form.get('latitude')
        longitude = request.form.get('longitude')
        
        try:
            cursor = conn.cursor()
            cursor.execute("""
                UPDATE parking_locations 
                SET parking_name = ?, address = ?, latitude = ?, longitude = ?
                WHERE location_id = ?
            """, (parking_name, address, float(latitude), float(longitude), location_id))
            conn.commit()
            flash("Location details updated successfully.", "success")
        except Exception as e:
            app.logger.error(f"Edit location error: {e}")
            flash("Updating coordinates or location details failed.", "danger")
        finally:
            conn.close()
            
    return redirect(url_for('manage_locations'))

@app.route('/admin/locations/delete/<int:location_id>', methods=['POST'])
def delete_location(location_id):
    if not is_admin_logged_in():
        return jsonify({'success': False, 'message': 'Admin authority required'}), 403
        
    conn = get_db_connection()
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM parking_locations WHERE location_id = ?", (location_id,))
            conn.commit()
            return jsonify({'success': True, 'message': 'Parking facility deleted.'})
        except Exception as e:
            app.logger.error(f"Delete location: {e}")
            return jsonify({'success': False, 'message': str(e)}), 500
        finally:
            conn.close()
    return jsonify({'success': False, 'message': 'Database offline'}), 500

# --- Admin CRUD: Manage Bookings ---
@app.route('/admin/bookings')
def manage_bookings():
    if not is_admin_logged_in():
        return redirect(url_for('admin_login'))
        
    conn = get_db_connection()
    bookings = []
    
    if conn:
        try:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT b.*, u.name as user_name, u.email as user_email, s.slot_number, l.parking_name 
                FROM bookings b
                JOIN users u ON b.user_id = u.user_id
                JOIN parking_slots s ON b.slot_id = s.slot_id
                JOIN parking_locations l ON s.location_id = l.location_id
                ORDER BY b.booking_id DESC
            """)
            bookings = [dict(row) for row in cursor.fetchall()]
        except Exception as e:
            app.logger.error(f"Fetch Manage Bookings Error: {e}")
        finally:
            conn.close()
            
    return render_template('manage_bookings.html', bookings=bookings)

@app.route('/admin/bookings/cancel/<int:booking_id>', methods=['POST'])
def admin_cancel_booking(booking_id):
    if not is_admin_logged_in():
        return jsonify({'success': False, 'message': 'Unauthorized'}), 403
        
    conn = get_db_connection()
    if not conn:
        return jsonify({'success': False, 'message': 'Database connection error'}), 500
        
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM bookings WHERE booking_id = ? AND status = 'Active'", (booking_id,))
        booking = cursor.fetchone()
        
        if not booking:
            conn.close()
            return jsonify({'success': False, 'message': 'Active booking not found.'}), 404
            
        cursor.execute("UPDATE bookings SET status = 'Cancelled', exit_time = ? WHERE booking_id = ?", 
                       (datetime.now().strftime("%H:%M:%S"), booking_id))
        
        cursor.execute("UPDATE parking_slots SET status = 'Available' WHERE slot_id = ?", (booking['slot_id'],))
        conn.commit()
        
        return jsonify({'success': True, 'message': 'Booking canceled successfully by administrator.'})
    except Exception as e:
        app.logger.error(f"Admin cancel: {e}")
        return jsonify({'success': False, 'message': str(e)}), 500
    finally:
        conn.close()

@app.route('/admin/bookings/delete/<int:booking_id>', methods=['POST'])
def admin_delete_booking(booking_id):
    if not is_admin_logged_in():
        return jsonify({'success': False, 'message': 'Unauthorized'}), 403
        
    conn = get_db_connection()
    if not conn:
        return jsonify({'success': False, 'message': 'Database connection error'}), 500
        
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT slot_id, status FROM bookings WHERE booking_id = ?", (booking_id,))
        booking = cursor.fetchone()
        if booking and booking['status'] == 'Active':
            cursor.execute("UPDATE parking_slots SET status = 'Available' WHERE slot_id = ?", (booking['slot_id'],))
            
        cursor.execute("DELETE FROM bookings WHERE booking_id = ?", (booking_id,))
        conn.commit()
        return jsonify({'success': True, 'message': 'Booking receipt deleted completely.'})
    except Exception as e:
        app.logger.error(f"Admin delete: {e}")
        return jsonify({'success': False, 'message': str(e)}), 500
    finally:
        conn.close()


if __name__ == '__main__':
    # ParkSmart runs on standard port 3000 inside sandboxed context
    app.run(host='0.0.0.0', port=3000, debug=True)
