PRAGMA foreign_keys = ON;

-- ==========================================
-- USERS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT NOT NULL,
    password TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- ADMINS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS admins (
    admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
);

-- ==========================================
-- PARKING LOCATIONS
-- ==========================================
CREATE TABLE IF NOT EXISTS parking_locations (
    location_id INTEGER PRIMARY KEY AUTOINCREMENT,
    parking_name TEXT NOT NULL,
    address TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL
);

-- ==========================================
-- PARKING SLOTS
-- ==========================================
CREATE TABLE IF NOT EXISTS parking_slots (
    slot_id INTEGER PRIMARY KEY AUTOINCREMENT,
    slot_number TEXT NOT NULL,
    vehicle_type TEXT NOT NULL CHECK(vehicle_type IN ('Car','Bike')),
    status TEXT NOT NULL DEFAULT 'Available'
        CHECK(status IN ('Available','Occupied')),
    location_id INTEGER NOT NULL,
    FOREIGN KEY (location_id)
        REFERENCES parking_locations(location_id)
        ON DELETE CASCADE
);

-- ==========================================
-- BOOKINGS TABLE
-- ==========================================
CREATE TABLE IF NOT EXISTS bookings (
    booking_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    slot_id INTEGER NOT NULL,
    vehicle_number TEXT NOT NULL,
    vehicle_type TEXT NOT NULL
        CHECK(vehicle_type IN ('Car','Bike')),
    booking_date DATE NOT NULL,
    entry_time TIME NOT NULL,
    exit_time TIME,
    status TEXT NOT NULL DEFAULT 'Active'
        CHECK(status IN ('Active','Completed','Cancelled')),
    FOREIGN KEY (user_id)
        REFERENCES users(user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (slot_id)
        REFERENCES parking_slots(slot_id)
        ON DELETE CASCADE
);

-- ==========================================
-- DEFAULT ADMIN
-- ==========================================
INSERT OR IGNORE INTO admins
(admin_id, username, password)
VALUES
(
    1,
    'admin',
    'pbkdf2:sha256:260000$admin123pbkdf2key$9e6e3ca7bc8c2ef4081c7e997a3ff954e7a8dbdc49df1cfdf9dfd51f7bb9e001'
);

-- ==========================================
-- PARKING LOCATIONS
-- ==========================================
INSERT INTO parking_locations
(location_id, parking_name, address, latitude, longitude)
VALUES
(1,'Mumbai Smart Parking','Andheri East, Mumbai',19.1136,72.8697),
(2,'Mumbai Central Parking','Dadar West, Mumbai',19.0180,72.8422),

(3,'Pune Smart Parking','Shivaji Nagar, Pune',18.5308,73.8475),
(4,'Pune City Parking','Kothrud, Pune',18.5074,73.8077),

(5,'Sangli Smart Parking','Sangli Bus Stand',16.8524,74.5815),
(6,'Sangli Central Parking','Vishrambag, Sangli',16.8583,74.5672),

(7,'Kolhapur Smart Parking','Mahalaxmi Temple, Kolhapur',16.7050,74.2433),
(8,'Kolhapur City Parking','Shahupuri, Kolhapur',16.7008,74.2433),

(9,'Nagpur Smart Parking','Sitabuldi, Nagpur',21.1458,79.0882),
(10,'Nagpur Central Parking','Dharampeth, Nagpur',21.1281,79.0726),

(11,'Nashik Smart Parking','CBS, Nashik',19.9975,73.7898),
(12,'Nashik City Parking','Gangapur Road, Nashik',20.0112,73.7537),

(13,'Aurangabad Smart Parking','CIDCO, Aurangabad',19.8762,75.3433),
(14,'Aurangabad Central Parking','Kranti Chowk, Aurangabad',19.8760,75.3428),

(15,'Delhi Smart Parking','Connaught Place, Delhi',28.6315,77.2167),
(16,'Delhi Metro Parking','Karol Bagh, Delhi',28.6519,77.1909),

(17,'Bengaluru Smart Parking','MG Road, Bengaluru',12.9758,77.6055),
(18,'Bengaluru Tech Park Parking','Whitefield, Bengaluru',12.9698,77.7499),

(19,'Hyderabad Smart Parking','Hitech City, Hyderabad',17.4435,78.3772),
(20,'Hyderabad Central Parking','Banjara Hills, Hyderabad',17.4126,78.4482),

(21,'Chennai Smart Parking','T Nagar, Chennai',13.0418,80.2341),
(22,'Chennai Marina Parking','Marina Beach, Chennai',13.0500,80.2824),

(23,'Ahmedabad Smart Parking','Navrangpura, Ahmedabad',23.0375,72.5660),
(24,'Ahmedabad City Parking','CG Road, Ahmedabad',23.0272,72.5597),

(25,'Surat Smart Parking','Athwa Gate, Surat',21.1702,72.8311),
(26,'Surat Textile Parking','Ring Road, Surat',21.1959,72.8194),

(27,'Jaipur Smart Parking','MI Road, Jaipur',26.9124,75.7873),
(28,'Jaipur Heritage Parking','Bapu Bazaar, Jaipur',26.9196,75.8246),

(29,'Lucknow Smart Parking','Hazratganj, Lucknow',26.8467,80.9462),
(30,'Lucknow Metro Parking','Alambagh, Lucknow',26.8128,80.9035),

(31,'Bhopal Smart Parking','New Market, Bhopal',23.2330,77.4320),
(32,'Bhopal Lake View Parking','MP Nagar, Bhopal',23.2310,77.4360),

(33,'Indore Smart Parking','Vijay Nagar, Indore',22.7533,75.8937),
(34,'Indore Central Parking','Rajwada, Indore',22.7196,75.8577),

(35,'Goa Smart Parking','Panaji',15.4909,73.8278),
(36,'Goa Beach Parking','Calangute',15.5439,73.7553),

(37,'Kochi Smart Parking','MG Road, Kochi',9.9816,76.2999),
(38,'Kochi Marine Parking','Marine Drive, Kochi',9.9772,76.2773),

(39,'Mysuru Smart Parking','Mysore Palace',12.3052,76.6552),
(40,'Mysuru City Parking','Railway Station, Mysuru',12.3133,76.6432);

-- ==========================================
-- PARKING SLOTS
-- ==========================================
INSERT OR IGNORE INTO parking_slots
(slot_id, slot_number, vehicle_type, status, location_id)
VALUES

-- Mumbai
(1,'MUM-C01','Car','Available',1),
(2,'MUM-B01','Bike','Available',1),
(3,'MUM-C02','Car','Available',2),
(4,'MUM-B02','Bike','Available',2),

-- Pune
(5,'PUN-C01','Car','Available',3),
(6,'PUN-B01','Bike','Available',3),
(7,'PUN-C02','Car','Available',4),
(8,'PUN-B02','Bike','Available',4),

-- Sangli
(9,'SAN-C01','Car','Available',5),
(10,'SAN-B01','Bike','Available',5),
(11,'SAN-C02','Car','Available',6),
(12,'SAN-B02','Bike','Available',6),

-- Kolhapur
(13,'KOL-C01','Car','Available',7),
(14,'KOL-B01','Bike','Available',7),
(15,'KOL-C02','Car','Available',8),
(16,'KOL-B02','Bike','Available',8),

-- Nagpur
(17,'NAG-C01','Car','Available',9),
(18,'NAG-B01','Bike','Available',9),
(19,'NAG-C02','Car','Available',10),
(20,'NAG-B02','Bike','Available',10),

-- Nashik
(21,'NAS-C01','Car','Available',11),
(22,'NAS-B01','Bike','Available',11),
(23,'NAS-C02','Car','Available',12),
(24,'NAS-B02','Bike','Available',12),

-- Aurangabad
(25,'AUR-C01','Car','Available',13),
(26,'AUR-B01','Bike','Available',13),
(27,'AUR-C02','Car','Available',14),
(28,'AUR-B02','Bike','Available',14),

-- Delhi
(29,'DEL-C01','Car','Available',15),
(30,'DEL-B01','Bike','Available',15),
(31,'DEL-C02','Car','Available',16),
(32,'DEL-B02','Bike','Available',16),

-- Bengaluru
(33,'BEN-C01','Car','Available',17),
(34,'BEN-B01','Bike','Available',17),
(35,'BEN-C02','Car','Available',18),
(36,'BEN-B02','Bike','Available',18),

-- Hyderabad
(37,'HYD-C01','Car','Available',19),
(38,'HYD-B01','Bike','Available',19),
(39,'HYD-C02','Car','Available',20),
(40,'HYD-B02','Bike','Available',20),

-- Chennai
(41,'CHE-C01','Car','Available',21),
(42,'CHE-B01','Bike','Available',21),
(43,'CHE-C02','Car','Available',22),
(44,'CHE-B02','Bike','Available',22),

-- Ahmedabad
(45,'AHM-C01','Car','Available',23),
(46,'AHM-B01','Bike','Available',23),
(47,'AHM-C02','Car','Available',24),
(48,'AHM-B02','Bike','Available',24),

-- Surat
(49,'SUR-C01','Car','Available',25),
(50,'SUR-B01','Bike','Available',25),
(51,'SUR-C02','Car','Available',26),
(52,'SUR-B02','Bike','Available',26),

-- Jaipur
(53,'JAI-C01','Car','Available',27),
(54,'JAI-B01','Bike','Available',27),
(55,'JAI-C02','Car','Available',28),
(56,'JAI-B02','Bike','Available',28),

-- Lucknow
(57,'LUC-C01','Car','Available',29),
(58,'LUC-B01','Bike','Available',29),
(59,'LUC-C02','Car','Available',30),
(60,'LUC-B02','Bike','Available',30),

-- Bhopal
(61,'BHO-C01','Car','Available',31),
(62,'BHO-B01','Bike','Available',31),
(63,'BHO-C02','Car','Available',32),
(64,'BHO-B02','Bike','Available',32),

-- Indore
(65,'IND-C01','Car','Available',33),
(66,'IND-B01','Bike','Available',33),
(67,'IND-C02','Car','Available',34),
(68,'IND-B02','Bike','Available',34),

-- Goa
(69,'GOA-C01','Car','Available',35),
(70,'GOA-B01','Bike','Available',35),
(71,'GOA-C02','Car','Available',36),
(72,'GOA-B02','Bike','Available',36),

-- Kochi
(73,'KOC-C01','Car','Available',37),
(74,'KOC-B01','Bike','Available',37),
(75,'KOC-C02','Car','Available',38),
(76,'KOC-B02','Bike','Available',38),

-- Mysuru
(77,'MYS-C01','Car','Available',39),
(78,'MYS-B01','Bike','Available',39),
(79,'MYS-C02','Car','Available',40),
(80,'MYS-B02','Bike','Available',40);