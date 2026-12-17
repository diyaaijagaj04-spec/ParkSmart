import express from 'express';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = 3000;

// Setup static file serving
app.use('/static', express.static(path.join(process.cwd(), 'static')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Built-in lightweight cookie parsing middleware
app.use((req: any, res: any, next: any) => {
  const cookieHeader = req.headers.cookie || '';
  const cookies: Record<string, string> = {};
  cookieHeader.split(';').forEach((cookie: string) => {
    const parts = cookie.split('=');
    if (parts.length === 2) {
      cookies[parts[0].trim()] = parts[1].trim();
    }
  });
  req.cookies = cookies;
  next();
});

// Simulated session store
interface SessionData {
  user_id?: number;
  user_name?: string;
  user_email?: string;
  admin_id?: number;
  admin_username?: string;
  admin_name?: string;
  flash?: { category: string; message: string }[];
}
const sessions: Record<string, SessionData> = {};

// Helper to get or create session
function getSession(req: any, res: any): SessionData {
  let sessionId = req.cookies.ps_session;
  if (!sessionId || !sessions[sessionId]) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 15);
    res.cookie('ps_session', sessionId, { httpOnly: true, sameSite: 'none', secure: true });
    sessions[sessionId] = { flash: [] };
  }
  return sessions[sessionId];
}

// Flash helper
function flash(req: any, res: any, message: string, category: string = 'info') {
  const session = getSession(req, res);
  if (!session.flash) session.flash = [];
  session.flash.push({ category, message });
}

// -----------------------------------------------------
// DATABASE ENGINE
// -----------------------------------------------------
interface User {
  user_id: number;
  name: string;
  email: string;
  phone: string;
  password?: string;
  created_at: string;
}

interface Admin {
  admin_id: number;
  username: string;
  password?: string;
}

interface ParkingLocation {
  location_id: number;
  parking_name: string;
  address: string;
  latitude: number;
  longitude: number;
}

interface ParkingSlot {
  slot_id: number;
  slot_number: string;
  vehicle_type: 'Car' | 'Bike';
  status: 'Available' | 'Occupied';
  location_id: number;
}

interface Booking {
  booking_id: number;
  user_id: number;
  slot_id: number;
  vehicle_number: string;
  vehicle_type: 'Car' | 'Bike';
  booking_date: string;
  entry_time: string;
  exit_time: string | null;
  status: 'Active' | 'Completed' | 'Cancelled';
}

interface Database {
  users: User[];
  admins: Admin[];
  parking_locations: ParkingLocation[];
  parking_slots: ParkingSlot[];
  bookings: Booking[];
}

const dbPath = path.join(process.cwd(), 'database.json');

function loadDB(): Database {
  try {
    const data = fs.readFileSync(dbPath, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error("Database file missing, loading defaults.", err);
    return { users: [], admins: [], parking_locations: [], parking_slots: [], bookings: [] };
  }
}

function saveDB(db: Database) {
  try {
    fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error("Failed to write to database.json", err);
  }
}

// -----------------------------------------------------
// JINJA TEMPLATE ENGINE (EXPRESS ENGINE)
// -----------------------------------------------------
function renderJinjaTemplate(filePath: string, context: any, session: SessionData): string {
  let templateContent = fs.readFileSync(filePath, 'utf-8');

  // Check if it extends base.html
  if (templateContent.includes('{% extends "base.html" %}')) {
    const baseFilePath = path.join(process.cwd(), 'templates', 'base.html');
    let baseContent = fs.readFileSync(baseFilePath, 'utf-8');

    // Extract block content
    const blocks = ['title', 'content', 'extra_scripts', 'extra_head'];
    blocks.forEach(blockName => {
      const blockRegex = new RegExp(`{% block ${blockName} %}([\\s\\S]*?){% endblock %}`, 'g');
      const match = blockRegex.exec(templateContent);
      const replacement = match ? match[1] : '';

      // Replace in base.html
      const baseBlockRegex = new RegExp(`{% block ${blockName} %}[\\s\\S]*?{% endblock %}`, 'g');
      baseContent = baseContent.replace(baseBlockRegex, replacement);
    });

    templateContent = baseContent;
  }

  // Compile loops, conditionals, and variables
  return compileTemplate(templateContent, context, session);
}

function compileTemplate(content: string, context: any, session: SessionData): string {
  let processed = content;

  // Preprocess static url_for: {{ url_for('static', filename='css/style.css') }} -> /static/css/style.css
  processed = processed.replace(/\{\{\s*url_for\('static',\s*filename='(.*?)'\)\s*\}\}/g, '/static/$1');

  // Preprocess other url_for: {{ url_for('index') }} -> /, {{ url_for('login') }} -> /login, etc.
  processed = processed.replace(/\{\{\s*url_for\('(.*?)'\)\s*\}\}/g, (match, route) => {
    switch (route) {
      case 'index': return '/';
      case 'login': return '/login';
      case 'register': return '/register';
      case 'logout': return '/logout';
      case 'dashboard': return '/dashboard';
      case 'book_slot': return '/book-slot';
      case 'booking_history': return '/booking-history';
      case 'profile': return '/profile';
      case 'parking_locations': return '/parking-locations';
      case 'admin_login': return '/admin/login';
      case 'admin_logout': return '/admin/logout';
      case 'admin_dashboard': return '/admin/dashboard';
      case 'manage_users': return '/admin/users';
      case 'manage_slots': return '/admin/slots';
      case 'manage_locations': return '/admin/locations';
      case 'manage_bookings': return '/admin/bookings';
      default: return '/' + route;
    }
  });

  // Now parse and evaluate
  const ast = parseTemplate(processed);
  const evalContext = {
    ...context,
    stats: context.stats || {}
  };
  return evaluateAST(ast, evalContext, session);
}

interface ASTNode {
  type: 'text' | 'variable' | 'if' | 'for' | 'with';
  content?: string;
  expression?: string;
  condition?: string;
  ifTrue?: ASTNode[];
  ifFalse?: ASTNode[];
  itemName?: string;
  listName?: string;
  body?: ASTNode[];
  varName?: string;
}

function parseTemplate(content: string): ASTNode[] {
  const nodes: ASTNode[] = [];
  const stack: { node: ASTNode, parent: ASTNode[] }[] = [];
  let currentList = nodes;

  // Regex to split by tags: {{ ... }} and {% ... %}
  const regex = /(\{\{[\s\S]*?\}\}|\{%\s*[\s\S]*?%\})/g;
  const parts = content.split(regex);

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;

    if (part.startsWith('{{') && part.endsWith('}}')) {
      const expr = part.slice(2, -2).trim();
      currentList.push({ type: 'variable', expression: expr });
    } else if (part.startsWith('{%') && part.endsWith('%}')) {
      const tagContent = part.slice(2, -2).trim();
      
      if (tagContent.startsWith('if ')) {
        const condition = tagContent.slice(3).trim();
        const ifNode: ASTNode = { type: 'if', condition, ifTrue: [], ifFalse: [] };
        currentList.push(ifNode);
        stack.push({ node: ifNode, parent: currentList });
        currentList = ifNode.ifTrue!;
      } else if (tagContent === 'else') {
        const top = stack[stack.length - 1];
        if (top && top.node.type === 'if') {
          currentList = top.node.ifFalse!;
        } else {
          currentList.push({ type: 'text', content: part });
        }
      } else if (tagContent === 'endif') {
        const top = stack.pop();
        if (top && top.node.type === 'if') {
          currentList = top.parent;
        } else {
          currentList.push({ type: 'text', content: part });
        }
      } else if (tagContent.startsWith('with ')) {
        const match = tagContent.match(/^with\s+([a-zA-Z0-9_]+)\s*=\s*(.*?)$/);
        if (match) {
          const varName = match[1];
          const expression = match[2];
          const withNode: ASTNode = { type: 'with', varName, expression, body: [] };
          currentList.push(withNode);
          stack.push({ node: withNode, parent: currentList });
          currentList = withNode.body!;
        } else {
          currentList.push({ type: 'text', content: part });
        }
      } else if (tagContent === 'endwith') {
        const top = stack.pop();
        if (top && top.node.type === 'with') {
          currentList = top.parent;
        } else {
          currentList.push({ type: 'text', content: part });
        }
      } else if (tagContent.startsWith('for ')) {
        const match = tagContent.match(/^for\s+([\s\S]+?)\s+in\s+([\s\S]+?)$/);
        if (match) {
          const itemName = match[1].trim();
          const listName = match[2].trim();
          const forNode: ASTNode = { type: 'for', itemName, listName, body: [] };
          currentList.push(forNode);
          stack.push({ node: forNode, parent: currentList });
          currentList = forNode.body!;
        } else {
          currentList.push({ type: 'text', content: part });
        }
      } else if (tagContent === 'endfor') {
        const top = stack.pop();
        if (top && top.node.type === 'for') {
          currentList = top.parent;
        } else {
          currentList.push({ type: 'text', content: part });
        }
      } else {
        currentList.push({ type: 'text', content: part });
      }
    } else {
      currentList.push({ type: 'text', content: part });
    }
  }

  return nodes;
}

function evaluateExpression(expr: string, context: any, session: SessionData): any {
  let jsExpr = expr.trim();
  
  if (jsExpr.includes('| tojson')) {
    const varPath = jsExpr.split('|')[0].trim();
    const val = getNestedValue(context, varPath);
    return JSON.stringify(val);
  }

  // Translate Python inline "A if B else C" to "(B) ? (A) : (C)"
  const ifElseRegex = /^(.*?)\s+if\s+(.*?)\s+else\s+(.*)$/;
  const match = jsExpr.match(ifElseRegex);
  if (match) {
    const expr1 = match[1].trim();
    const cond = match[2].trim();
    const expr2 = match[3].trim();
    jsExpr = `(${cond}) ? (${expr1}) : (${expr2})`;
  }

  // Replace Python .lower() with JS .toLowerCase()
  jsExpr = jsExpr.replace(/\.lower\(\)/g, '.toLowerCase()');

  // Replace session.get(...) with direct evaluation using a session helper in dynamic Function
  jsExpr = jsExpr.replace(/session\.get\('(.*?)'(?:,\s*'(.*?)')?\)/g, (m, key, defVal) => {
    const val = (session as any)[key];
    return val !== undefined ? JSON.stringify(val) : (defVal !== undefined ? defVal : '""');
  });

  try {
    const keys = Object.keys(context);
    const vals = Object.values(context);
    keys.push('session');
    
    const sessionWrapper = {
      get: (key: string, defaultValue: any = '') => {
        const val = (session as any)[key];
        return val !== undefined ? val : defaultValue;
      },
      ...session
    };
    vals.push(sessionWrapper);

    const fn = new Function(...keys, `try { return (${jsExpr}); } catch(e) { return ""; }`);
    return fn(...vals);
  } catch (e) {
    return getNestedValue(context, expr) || '';
  }
}

function evaluateCondition(condExpr: string, context: any, session: SessionData): boolean {
  try {
    let jsExpr = condExpr.trim();
    
    // Support "is not none" / "is not null"
    if (jsExpr.includes(' is not none') || jsExpr.includes(' is not null')) {
      const varName = jsExpr.split(/\s+/)[0];
      const val = getNestedValue(context, varName);
      return val !== undefined && val !== null;
    }
    
    jsExpr = jsExpr.replace(/session\.get\('(.*?)'\)/gi, (m, key) => {
      const val = (session as any)[key];
      return val !== undefined ? JSON.stringify(val) : 'undefined';
    });

    const keys = Object.keys(context);
    const vals = Object.values(context);
    keys.push('session');
    
    const sessionWrapper = {
      get: (key: string, defaultValue: any = '') => {
        const val = (session as any)[key];
        return val !== undefined ? val : defaultValue;
      },
      ...session
    };
    vals.push(sessionWrapper);

    const fn = new Function(...keys, `try { return !!(${jsExpr}); } catch(e) { return false; }`);
    return fn(...vals);
  } catch (e) {
    return false;
  }
}

function evaluateAST(nodes: ASTNode[], context: any, session: SessionData): string {
  let result = '';

  for (const node of nodes) {
    if (node.type === 'text') {
      result += node.content!;
    } else if (node.type === 'variable') {
      const val = evaluateExpression(node.expression!, context, session);
      result += val !== undefined && val !== null ? String(val) : '';
    } else if (node.type === 'if') {
      const condValue = evaluateCondition(node.condition!, context, session);
      if (condValue) {
        result += evaluateAST(node.ifTrue!, context, session);
      } else {
        result += evaluateAST(node.ifFalse!, context, session);
      }
    } else if (node.type === 'with') {
      const val = evaluateExpression(node.expression!, context, session);
      const withContext = { ...context, [node.varName!]: val };
      result += evaluateAST(node.body!, withContext, session);
    } else if (node.type === 'for') {
      const list = evaluateExpression(node.listName!, context, session);
      if (Array.isArray(list) && list.length > 0) {
        result += list.map(item => {
          const itemContext = { ...context };
          const itemNames = node.itemName!.split(',').map(s => s.trim());
          if (itemNames.length > 1) {
            itemNames.forEach((name, idx) => {
              itemContext[name] = Array.isArray(item) ? item[idx] : undefined;
            });
          } else {
            itemContext[itemNames[0]] = item;
          }
          return evaluateAST(node.body!, itemContext, session);
        }).join('');
      }
    }
  }

  return result;
}

function getNestedValue(obj: any, pathStr: string): any {
  if (!pathStr) return undefined;
  if (pathStr.includes('.')) {
    return pathStr.split('.').reduce((acc, part) => {
      if (acc && typeof acc === 'object') {
        return acc[part];
      }
      return undefined;
    }, obj);
  }
  return obj[pathStr];
}

// -----------------------------------------------------
// APP ROUTES
// -----------------------------------------------------

// Render middleware helper
function render(res: express.Response, templateName: string, context: any, session: SessionData) {
  const filePath = path.join(process.cwd(), 'templates', templateName);
  
  // Flash notifications injector
  const alerts = session.flash || [];
  session.flash = []; // clear flash after consuming

  // Pre-seed alerts into context
  const fullContext = {
    ...context,
    get_flashed_messages: (opts: any) => alerts.map(a => [a.category, a.message])
  };

  const html = renderJinjaTemplate(filePath, fullContext, session);
  res.send(html);
}

// -----------------------------------------------------
// DATABASE SEEDER, DISTANCE HELPERS & SEARCH API
// -----------------------------------------------------

const seedLocations: ParkingLocation[] = [
  {
    location_id: 1,
    parking_name: "Shivaji Nagar Pune Central Parking",
    address: "Shivaji Nagar, Pune, Maharashtra 411005",
    latitude: 18.530821,
    longitude: 73.847464
  },
  {
    location_id: 2,
    parking_name: "Deccan Gymkhana Parking Plaza",
    address: "Deccan Gymkhana, Pune, Maharashtra 411004",
    latitude: 18.517375,
    longitude: 73.841344
  },
  {
    location_id: 3,
    parking_name: "Swargate Multilevel Parking",
    address: "Swargate, Pune, Maharashtra 411042",
    latitude: 18.501831,
    longitude: 73.863591
  },
  {
    location_id: 4,
    parking_name: "Sangli Bus Stand Multi-Level Parking",
    address: "Opp. Sangli Bus Stand, Maruti Road, Sangli 416416",
    latitude: 16.852412,
    longitude: 74.581534
  },
  {
    location_id: 5,
    parking_name: "Miraj Railway Station Parking",
    address: "Miraj Junction, Miraj, Maharashtra 416410",
    latitude: 16.822501,
    longitude: 74.643321
  },
  {
    location_id: 6,
    parking_name: "Kolhapur Station Plaza",
    address: "Near Kolhapur Railway Station, Shahupuri, Kolhapur 416001",
    latitude: 16.704981,
    longitude: 74.243289
  },
  {
    location_id: 7,
    parking_name: "Mahalakshmi Temple Parking",
    address: "Bhavani Mandap Road, Kolhapur, Maharashtra 416012",
    latitude: 16.694403,
    longitude: 74.224812
  }
];

function ensureSeededDB() {
  const db = loadDB();
  if (db.parking_locations.length < 5 || !db.parking_locations.find(l => l.parking_name.includes("Pune"))) {
    db.parking_locations = seedLocations;
    
    const slots: ParkingSlot[] = [];
    let slotId = 1;
    db.parking_locations.forEach(loc => {
      const code = loc.parking_name.split(' ').map(w => w[0]).join('').substring(0, 3).toUpperCase();
      slots.push({ slot_id: slotId++, slot_number: `${code}-C01`, vehicle_type: 'Car', status: 'Available', location_id: loc.location_id });
      slots.push({ slot_id: slotId++, slot_number: `${code}-C02`, vehicle_type: 'Car', status: 'Available', location_id: loc.location_id });
      slots.push({ slot_id: slotId++, slot_number: `${code}-C03`, vehicle_type: 'Car', status: 'Occupied', location_id: loc.location_id });
      slots.push({ slot_id: slotId++, slot_number: `${code}-B01`, vehicle_type: 'Bike', status: 'Available', location_id: loc.location_id });
      slots.push({ slot_id: slotId++, slot_number: `${code}-B02`, vehicle_type: 'Bike', status: 'Available', location_id: loc.location_id });
    });
    db.parking_slots = slots;
    
    if (!db.admins.find(a => a.username === 'admin')) {
      db.admins.push({ admin_id: 1, username: 'admin', password: 'admin123' });
    }
    if (!db.users.find(u => u.email === 'abc@gmail.com')) {
      db.users.push({
        user_id: 1,
        name: "abc",
        email: "abc@gmail.com",
        phone: "1234567890",
        password: "abc12345",
        created_at: "7/18/2026"
      });
    }
    saveDB(db);
    console.log("Database seeded with Maharashtra local data.");
  }
}

// Invoke on boot
ensureSeededDB();

const LOCAL_GEOCODE_DB: Record<string, { lat: number, lng: number }> = {
  "shivaji nagar pune": { lat: 18.530821, lng: 73.847464 },
  "shivajinagar pune": { lat: 18.530821, lng: 73.847464 },
  "pune": { lat: 18.520430, lng: 73.856743 },
  "deccan gymkhana pune": { lat: 18.517375, lng: 73.841344 },
  "swargate pune": { lat: 18.501831, lng: 73.863591 },
  "sangli bus stand": { lat: 16.852412, lng: 74.581534 },
  "sangli": { lat: 16.852412, lng: 74.581534 },
  "miraj railway station": { lat: 16.822501, lng: 74.643321 },
  "miraj": { lat: 16.822501, lng: 74.643321 },
  "kolhapur railway station": { lat: 16.704981, lng: 74.243289 },
  "kolhapur station": { lat: 16.704981, lng: 74.243289 },
  "kolhapur": { lat: 16.7050, lng: 74.2433 },
  "mahalakshmi temple kolhapur": { lat: 16.694403, lng: 74.224812 },
  "san francisco": { lat: 37.774929, lng: -122.419416 },
  "sf": { lat: 37.774929, lng: -122.419416 }
};

function getDistanceKM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(2));
}

app.get('/api/search-parking', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) {
    return res.json({ success: false, message: "Query is empty" });
  }

  let lat = 18.520430; // Default Pune
  let lng = 73.856743;
  let locationName = "Pune, Maharashtra";

  let foundInLocalGeocode = false;
  for (const key of Object.keys(LOCAL_GEOCODE_DB)) {
    if (q.includes(key) || key.includes(q)) {
      lat = LOCAL_GEOCODE_DB[key].lat;
      lng = LOCAL_GEOCODE_DB[key].lng;
      locationName = key.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      foundInLocalGeocode = true;
      break;
    }
  }

  const db = loadDB();

  if (!foundInLocalGeocode) {
    const matchedLoc = db.parking_locations.find(l => 
      l.parking_name.toLowerCase().includes(q) || 
      l.address.toLowerCase().includes(q)
    );
    if (matchedLoc) {
      lat = matchedLoc.latitude;
      lng = matchedLoc.longitude;
      locationName = matchedLoc.parking_name;
    }
  }

  const results = db.parking_locations.map(loc => {
    const distance = getDistanceKM(lat, lng, loc.latitude, loc.longitude);
    const locSlots = db.parking_slots.filter(s => s.location_id === loc.location_id);
    const total_slots = locSlots.length;
    const available_slots = locSlots.filter(s => s.status === 'Available').length;

    return {
      ...loc,
      distance,
      total_slots,
      available_slots
    };
  });

  results.sort((a, b) => a.distance - b.distance);

  res.json({
    success: true,
    searched_location: { lat, lng, name: locationName },
    results
  });
});

// 1. LANDING PAGE
app.get('/', (req, res) => {
  const session = getSession(req, res);
  render(res, 'index.html', {}, session);
});

// 2. USER REGISTRATION
app.get('/register', (req, res) => {
  const session = getSession(req, res);
  if (session.user_id) return res.redirect('/dashboard');
  if (session.admin_id) return res.redirect('/admin/dashboard');
  render(res, 'register.html', {}, session);
});

app.post('/register', (req, res) => {
  const session = getSession(req, res);
  const { 
    role, name, email, phone, password, confirm_password,
    admin_name, username, admin_email, admin_password, admin_confirm_password 
  } = req.body;

  const db = loadDB();

  if (role === 'admin') {
    const adminUser = String(username || '').trim().toLowerCase();
    if (!adminUser) {
      flash(req, res, "Username is required for Admin registration.", "danger");
      return res.redirect('/register');
    }

    const adminEmail = String(admin_email || '').trim().toLowerCase();
    if (!adminEmail) {
      flash(req, res, "Email is required.", "danger");
      return res.redirect('/register');
    }

    const existing = db.admins.find(a => a.username === adminUser);
    if (existing) {
      flash(req, res, "An admin account with this username already exists.", "danger");
      return res.redirect('/register');
    }

    if (!admin_password || String(admin_password).length < 8) {
      flash(req, res, "Admin password must be at least 8 characters long.", "danger");
      return res.redirect('/register');
    }

    if (admin_password !== admin_confirm_password) {
      flash(req, res, "Passwords do not match.", "danger");
      return res.redirect('/register');
    }

    const newAdmin = {
      admin_id: db.admins.length > 0 ? Math.max(...db.admins.map(a => a.admin_id)) + 1 : 1,
      username: adminUser,
      admin_name: String(admin_name || adminUser).trim(),
      email: adminEmail,
      password: String(admin_password)
    };

    db.admins.push(newAdmin);
    saveDB(db);

    flash(req, res, "Account created successfully", "success");
    return res.redirect('/login');
  } else {
    const userEmail = String(email || '').trim().toLowerCase();
    if (!userEmail) {
      flash(req, res, "Email is required.", "danger");
      return res.redirect('/register');
    }

    const userPhone = String(phone || '').trim();
    if (!/^\d{10}$/.test(userPhone)) {
      flash(req, res, "Phone number must contain exactly 10 digits.", "danger");
      return res.redirect('/register');
    }

    const existing = db.users.find(u => u.email === userEmail);
    if (existing) {
      flash(req, res, "An account with this email already exists.", "danger");
      return res.redirect('/register');
    }

    if (!password || String(password).length < 8) {
      flash(req, res, "Password must be at least 8 characters long.", "danger");
      return res.redirect('/register');
    }

    if (password !== confirm_password) {
      flash(req, res, "Passwords do not match.", "danger");
      return res.redirect('/register');
    }

    const newUser: User = {
      user_id: db.users.length > 0 ? Math.max(...db.users.map(u => u.user_id)) + 1 : 1,
      name: String(name || '').trim(),
      email: userEmail,
      phone: userPhone,
      password: String(password),
      created_at: new Date().toLocaleDateString()
    };

    db.users.push(newUser);
    saveDB(db);

    flash(req, res, "Account created successfully", "success");
    return res.redirect('/login');
  }
});

// 3. USER LOGIN
app.get('/login', (req, res) => {
  const session = getSession(req, res);
  if (session.user_id) return res.redirect('/dashboard');
  if (session.admin_id) return res.redirect('/admin/dashboard');
  render(res, 'login.html', {}, session);
});

app.post('/login', (req, res) => {
  const session = getSession(req, res);
  const { role, email, username, password } = req.body;

  const db = loadDB();

  if (role === 'admin') {
    const adminUser = String(username || '').trim().toLowerCase();
    const admin = db.admins.find(a => a.username === adminUser && a.password === password);

    if (admin || (adminUser === 'admin' && password === 'admin123')) {
      session.admin_id = admin ? admin.admin_id : 1;
      session.admin_username = admin ? admin.username : 'admin';
      session.admin_name = admin ? (admin as any).admin_name || admin.username : 'Default Admin';

      // Clear any user session to avoid mixing roles
      delete session.user_id;
      delete session.user_name;
      delete session.user_email;

      flash(req, res, `Welcome Operator, ${session.admin_name}!`, "success");
      return res.redirect('/admin/dashboard');
    } else {
      flash(req, res, "Invalid administrator credentials.", "danger");
      return res.redirect('/login');
    }
  } else {
    const userEmail = String(email || '').trim().toLowerCase();
    const user = db.users.find(u => u.email === userEmail && u.password === password);

    if (user) {
      session.user_id = user.user_id;
      session.user_name = user.name;
      session.user_email = user.email;

      // Clear any admin session to avoid mixing roles
      delete session.admin_id;
      delete session.admin_username;

      flash(req, res, `Welcome back, ${user.name}!`, "success");
      return res.redirect('/dashboard');
    } else {
      flash(req, res, "Invalid email or password.", "danger");
      return res.redirect('/login');
    }
  }
});

app.get('/logout', (req, res) => {
  const session = getSession(req, res);
  delete session.user_id;
  delete session.user_name;
  delete session.user_email;
  delete session.admin_id;
  delete session.admin_username;
  flash(req, res, "You have been logged out successfully.", "info");
  res.redirect('/');
});

app.get('/user/dashboard', (req, res) => {
  res.redirect('/dashboard');
});

// 4. USER DASHBOARD
app.get('/dashboard', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) {
    flash(req, res, "Please log in to access your dashboard.", "warning");
    return res.redirect('/login');
  }

  const db = loadDB();
  
  // Counts
  const total_slots = db.parking_slots.length;
  const available_slots = db.parking_slots.filter(s => s.status === 'Available').length;
  const occupied_slots = db.parking_slots.filter(s => s.status === 'Occupied').length;

  // Active booking for user
  const active_booking = db.bookings
    .filter(b => b.user_id === session.user_id && b.status === 'Active')
    .map(b => {
      const slot = db.parking_slots.find(s => s.slot_id === b.slot_id);
      const loc = db.parking_locations.find(l => l.location_id === slot?.location_id);
      return {
        ...b,
        slot_number: slot?.slot_number || 'N/A',
        parking_name: loc?.parking_name || 'N/A',
        address: loc?.address || 'N/A'
      };
    })[0] || null;

  const stats = { total_slots, available_slots, occupied_slots, active_booking };
  render(res, 'dashboard.html', { stats }, session);
});

// 5. BOOK SLOT
app.get('/book-slot', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) {
    flash(req, res, "Please log in to book a slot.", "warning");
    return res.redirect('/login');
  }

  const db = loadDB();
  const locations = db.parking_locations;
  
  // Slots grouped by location_id
  const slots_by_location: Record<number, ParkingSlot[]> = {};
  db.parking_slots.forEach(slot => {
    if (!slots_by_location[slot.location_id]) {
      slots_by_location[slot.location_id] = [];
    }
    slots_by_location[slot.location_id].push(slot);
  });

  render(res, 'book_slot.html', { locations, slots_by_location }, session);
});

app.post('/book-slot', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) return res.redirect('/login');

  const { location_id, vehicle_type, vehicle_number, booking_date, entry_time, slot_id } = req.body;
  const db = loadDB();

  // Prevent multiple active bookings
  const existingActive = db.bookings.find(b => b.user_id === session.user_id && b.status === 'Active');
  if (existingActive) {
    flash(req, res, "You already have an active parking booking. Cancel or complete it before booking another.", "warning");
    return res.redirect('/dashboard');
  }

  let target_slot_id: number | null = null;
  if (slot_id) {
    const chosen = db.parking_slots.find(s => s.slot_id === parseInt(slot_id) && s.status === 'Available');
    if (chosen) target_slot_id = chosen.slot_id;
  } else {
    // Auto-allocate first available
    const available = db.parking_slots.find(s => s.location_id === parseInt(location_id) && s.vehicle_type === vehicle_type && s.status === 'Available');
    if (available) target_slot_id = available.slot_id;
  }

  if (!target_slot_id) {
    flash(req, res, `No available ${vehicle_type} slots at this location at the moment.`, "danger");
    return res.redirect('/book-slot');
  }

  // Create booking
  const newBooking: Booking = {
    booking_id: db.bookings.length > 0 ? Math.max(...db.bookings.map(b => b.booking_id)) + 1 : 101,
    user_id: session.user_id,
    slot_id: target_slot_id,
    vehicle_number: String(vehicle_number).toUpperCase(),
    vehicle_type: vehicle_type as any,
    booking_date: booking_date,
    entry_time: entry_time,
    exit_time: null,
    status: 'Active'
  };

  db.bookings.push(newBooking);

  // Set slot Occupied
  const slotIndex = db.parking_slots.findIndex(s => s.slot_id === target_slot_id);
  if (slotIndex !== -1) {
    db.parking_slots[slotIndex].status = 'Occupied';
  }

  saveDB(db);
  flash(req, res, "Parking slot successfully reserved!", "success");
  res.redirect('/booking-history');
});

// 6. BOOKING HISTORY
app.get('/booking-history', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) return res.redirect('/login');

  const db = loadDB();
  const bookings = db.bookings
    .filter(b => b.user_id === session.user_id)
    .map(b => {
      const slot = db.parking_slots.find(s => s.slot_id === b.slot_id);
      const loc = db.parking_locations.find(l => l.location_id === slot?.location_id);
      return {
        ...b,
        slot_number: slot?.slot_number || 'N/A',
        parking_name: loc?.parking_name || 'N/A',
        address: loc?.address || 'N/A'
      };
    })
    .sort((a, b) => b.booking_id - a.booking_id);

  render(res, 'booking_history.html', { bookings }, session);
});

// 7. CANCEL BOOKING (POST AJAX)
app.post('/cancel-booking/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) return res.status(401).json({ success: false, message: "Unauthenticated" });

  const bookingId = parseInt(req.params.id);
  const db = loadDB();

  const bookingIndex = db.bookings.findIndex(b => b.booking_id === bookingId && b.user_id === session.user_id && b.status === 'Active');
  if (bookingIndex === -1) {
    return res.status(404).json({ success: false, message: "Active booking not found" });
  }

  db.bookings[bookingIndex].status = 'Cancelled';
  db.bookings[bookingIndex].exit_time = new Date().toLocaleTimeString();

  // Free Slot
  const slotId = db.bookings[bookingIndex].slot_id;
  const slotIndex = db.parking_slots.findIndex(s => s.slot_id === slotId);
  if (slotIndex !== -1) {
    db.parking_slots[slotIndex].status = 'Available';
  }

  saveDB(db);
  res.json({ success: true, message: "Booking cancelled successfully." });
});

// 8. PROFILE
app.get('/profile', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) return res.redirect('/login');

  const db = loadDB();
  const user = db.users.find(u => u.user_id === session.user_id);
  render(res, 'profile.html', { user }, session);
});

app.post('/profile', (req, res) => {
  const session = getSession(req, res);
  if (!session.user_id) return res.redirect('/login');

  const { action, name, phone, old_password, new_password, confirm_new } = req.body;
  const db = loadDB();
  const userIndex = db.users.findIndex(u => u.user_id === session.user_id);

  if (userIndex === -1) return res.redirect('/login');

  if (action === 'update_info') {
    db.users[userIndex].name = name;
    db.users[userIndex].phone = phone;
    session.user_name = name;

    saveDB(db);
    flash(req, res, "Profile details updated successfully!", "success");
  } else if (action === 'change_password') {
    const user = db.users[userIndex];
    if (user.password !== old_password) {
      flash(req, res, "Incorrect current password.", "danger");
    } else if (new_password !== confirm_new) {
      flash(req, res, "New passwords do not match.", "danger");
    } else {
      db.users[userIndex].password = new_password;
      saveDB(db);
      flash(req, res, "Password updated successfully!", "success");
    }
  }

  res.redirect('/profile');
});

// 9. FIND PARKING
app.get('/parking-locations', (req, res) => {
  const session = getSession(req, res);
  const db = loadDB();

  // Calculate totals/available slots per location
  const locations = db.parking_locations.map(loc => {
    const locSlots = db.parking_slots.filter(s => s.location_id === loc.location_id);
    const total_slots = locSlots.length;
    const available_slots = locSlots.filter(s => s.status === 'Available').length;
    return { ...loc, total_slots, available_slots };
  });

  render(res, 'parking_locations.html', { locations }, session);
});


// -----------------------------------------------------
// ADMIN PORTAL
// -----------------------------------------------------
app.get('/admin/login', (req, res) => {
  const session = getSession(req, res);
  if (session.admin_id) return res.redirect('/admin/dashboard');
  render(res, 'admin_login.html', {}, session);
});

app.post('/admin/login', (req, res) => {
  const session = getSession(req, res);
  const { username, password } = req.body;

  const db = loadDB();
  const admin = db.admins.find(a => a.username === username && a.password === password);

  if (admin || (username === 'admin' && password === 'admin123')) {
    session.admin_id = 1;
    session.admin_username = username;

    flash(req, res, "Administrator Logged In", "success");
    res.redirect('/admin/dashboard');
  } else {
    flash(req, res, "Invalid administrator credentials.", "danger");
    res.redirect('/admin/login');
  }
});

app.get('/admin/logout', (req, res) => {
  const session = getSession(req, res);
  delete session.admin_id;
  delete session.admin_username;
  flash(req, res, "Administrator logged out.", "info");
  res.redirect('/admin/login');
});

app.get('/admin/dashboard', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) {
    flash(req, res, "Admin session required.", "warning");
    return res.redirect('/admin/login');
  }

  const db = loadDB();
  const total_users = db.users.length;
  const total_slots = db.parking_slots.length;
  const available_slots = db.parking_slots.filter(s => s.status === 'Available').length;
  const occupied_slots = db.parking_slots.filter(s => s.status === 'Occupied').length;
  const today_bookings = db.bookings.length; // simulate count

  const stats = { total_users, total_slots, available_slots, occupied_slots, today_bookings };
  render(res, 'admin_dashboard.html', { stats }, session);
});

// ADMIN CRUD: Users
app.get('/admin/users', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const db = loadDB();
  const users = db.users;
  render(res, 'manage_users.html', { users }, session);
});

app.post('/admin/users/delete/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.status(403).json({ success: false, message: "Unauthorized" });

  const userId = parseInt(req.params.id);
  const db = loadDB();

  // Release slots booked by this user
  const activeBookings = db.bookings.filter(b => b.user_id === userId && b.status === 'Active');
  activeBookings.forEach(ab => {
    const sIdx = db.parking_slots.findIndex(s => s.slot_id === ab.slot_id);
    if (sIdx !== -1) db.parking_slots[sIdx].status = 'Available';
  });

  // Remove bookings & user
  db.bookings = db.bookings.filter(b => b.user_id !== userId);
  db.users = db.users.filter(u => u.user_id !== userId);

  saveDB(db);
  res.json({ success: true, message: "User and related history removed." });
});

// ADMIN CRUD: Slots
app.get('/admin/slots', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const db = loadDB();
  const locations = db.parking_locations;
  const slots = db.parking_slots.map(s => {
    const loc = db.parking_locations.find(l => l.location_id === s.location_id);
    return { ...s, parking_name: loc?.parking_name || 'N/A' };
  });

  render(res, 'manage_slots.html', { slots, locations }, session);
});

app.post('/admin/slots', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const { slot_number, vehicle_type, location_id, status } = req.body;
  const db = loadDB();

  // Check duplicate code in facility
  const existing = db.parking_slots.find(s => s.slot_number === slot_number && s.location_id === parseInt(location_id));
  if (existing) {
    flash(req, res, "A slot with this designation is already active in that location.", "warning");
    return res.redirect('/admin/slots');
  }

  const newSlot: ParkingSlot = {
    slot_id: db.parking_slots.length > 0 ? Math.max(...db.parking_slots.map(s => s.slot_id)) + 1 : 1,
    slot_number: String(slot_number).toUpperCase(),
    vehicle_type: vehicle_type as any,
    status: (status || 'Available') as any,
    location_id: parseInt(location_id)
  };

  db.parking_slots.push(newSlot);
  saveDB(db);

  flash(req, res, "New parking slot successfully generated!", "success");
  res.redirect('/admin/slots');
});

app.post('/admin/slots/edit/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const slotId = parseInt(req.params.id);
  const { slot_number, vehicle_type, status, location_id } = req.body;
  const db = loadDB();

  const idx = db.parking_slots.findIndex(s => s.slot_id === slotId);
  if (idx !== -1) {
    db.parking_slots[idx].slot_number = slot_number;
    db.parking_slots[idx].vehicle_type = vehicle_type as any;
    db.parking_slots[idx].status = status as any;
    db.parking_slots[idx].location_id = parseInt(location_id);

    // If marked available, release active bookings
    if (status === 'Available') {
      const bIdx = db.bookings.findIndex(b => b.slot_id === slotId && b.status === 'Active');
      if (bIdx !== -1) {
        db.bookings[bIdx].status = 'Completed';
        db.bookings[bIdx].exit_time = new Date().toLocaleTimeString();
      }
    }

    saveDB(db);
    flash(req, res, "Slot details updated successfully.", "success");
  } else {
    flash(req, res, "Slot not found.", "danger");
  }

  res.redirect('/admin/slots');
});

app.post('/admin/slots/delete/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.status(403).json({ success: false, message: "Unauthorized" });

  const slotId = parseInt(req.params.id);
  const db = loadDB();

  db.parking_slots = db.parking_slots.filter(s => s.slot_id !== slotId);
  db.bookings = db.bookings.filter(b => b.slot_id !== slotId);

  saveDB(db);
  res.json({ success: true, message: "Parking slot successfully purged." });
});

// ADMIN CRUD: Locations
app.get('/admin/locations', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const db = loadDB();
  const locations = db.parking_locations;
  render(res, 'manage_locations.html', { locations }, session);
});

app.post('/admin/locations', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const { parking_name, address, latitude, longitude } = req.body;
  const db = loadDB();

  const newLoc: ParkingLocation = {
    location_id: db.parking_locations.length > 0 ? Math.max(...db.parking_locations.map(l => l.location_id)) + 1 : 1,
    parking_name: String(parking_name).trim(),
    address: String(address).trim(),
    latitude: parseFloat(latitude),
    longitude: parseFloat(longitude)
  };

  db.parking_locations.push(newLoc);
  saveDB(db);

  flash(req, res, "New parking location created successfully!", "success");
  res.redirect('/admin/locations');
});

app.post('/admin/locations/edit/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const locId = parseInt(req.params.id);
  const { parking_name, address, latitude, longitude } = req.body;
  const db = loadDB();

  const idx = db.parking_locations.findIndex(l => l.location_id === locId);
  if (idx !== -1) {
    db.parking_locations[idx].parking_name = parking_name;
    db.parking_locations[idx].address = address;
    db.parking_locations[idx].latitude = parseFloat(latitude);
    db.parking_locations[idx].longitude = parseFloat(longitude);

    saveDB(db);
    flash(req, res, "Location details updated successfully.", "success");
  } else {
    flash(req, res, "Location not found.", "danger");
  }

  res.redirect('/admin/locations');
});

app.post('/admin/locations/delete/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.status(403).json({ success: false, message: "Unauthorized" });

  const locId = parseInt(req.params.id);
  const db = loadDB();

  db.parking_locations = db.parking_locations.filter(l => l.location_id !== locId);
  // Cascade delete slots and bookings in that location
  const slotsToRemove = db.parking_slots.filter(s => s.location_id === locId).map(s => s.slot_id);
  db.parking_slots = db.parking_slots.filter(s => s.location_id !== locId);
  db.bookings = db.bookings.filter(b => !slotsToRemove.includes(b.slot_id));

  saveDB(db);
  res.json({ success: true, message: "Parking facility deleted." });
});

// ADMIN CRUD: Bookings
app.get('/admin/bookings', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.redirect('/admin/login');

  const db = loadDB();
  const bookings = db.bookings.map(b => {
    const user = db.users.find(u => u.user_id === b.user_id);
    const slot = db.parking_slots.find(s => s.slot_id === b.slot_id);
    const loc = db.parking_locations.find(l => l.location_id === slot?.location_id);
    return {
      ...b,
      user_name: user?.name || 'Unknown',
      user_email: user?.email || 'N/A',
      slot_number: slot?.slot_number || 'N/A',
      parking_name: loc?.parking_name || 'N/A'
    };
  }).sort((a, b) => b.booking_id - a.booking_id);

  render(res, 'manage_bookings.html', { bookings }, session);
});

app.post('/admin/bookings/cancel/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.status(403).json({ success: false, message: "Unauthorized" });

  const bookingId = parseInt(req.params.id);
  const db = loadDB();

  const idx = db.bookings.findIndex(b => b.booking_id === bookingId && b.status === 'Active');
  if (idx !== -1) {
    db.bookings[idx].status = 'Cancelled';
    db.bookings[idx].exit_time = new Date().toLocaleTimeString();

    // Free Slot
    const slotId = db.bookings[idx].slot_id;
    const sIdx = db.parking_slots.findIndex(s => s.slot_id === slotId);
    if (sIdx !== -1) db.parking_slots[sIdx].status = 'Available';

    saveDB(db);
    res.json({ success: true, message: "Booking canceled successfully by administrator." });
  } else {
    res.status(404).json({ success: false, message: "Active booking not found" });
  }
});

app.post('/admin/bookings/delete/:id', (req, res) => {
  const session = getSession(req, res);
  if (!session.admin_id) return res.status(403).json({ success: false, message: "Unauthorized" });

  const bookingId = parseInt(req.params.id);
  const db = loadDB();

  const booking = db.bookings.find(b => b.booking_id === bookingId);
  if (booking && booking.status === 'Active') {
    // Release slot first
    const sIdx = db.parking_slots.findIndex(s => s.slot_id === booking.slot_id);
    if (sIdx !== -1) db.parking_slots[sIdx].status = 'Available';
  }

  db.bookings = db.bookings.filter(b => b.booking_id !== bookingId);
  saveDB(db);

  res.json({ success: true, message: "Booking receipt deleted completely." });
});


app.listen(PORT, '0.0.0.0', () => {
  console.log(`PARKSMART dev server booted on http://0.0.0.0:${PORT}`);
});
