/**
 * PARKSMART - Dashboard Interactive Script
 * Leaflet maps, dynamic filtering, interactive slot selection, receipts, admin edit modals
 */

// Global maps registry
let mainMap = null;
let mapMarkers = [];

// Initialize OpenStreetMap Leaflet Map
function initParkingMap(locationsData, enableClickToCoordinate = false, targetLatInputId = 'latInput', targetLngInputId = 'lngInput') {
    const mapElement = document.getElementById('leafletMap');
    if (!mapElement) return;

    // Default center of San Francisco, CA
    const defaultCenter = [37.774929, -122.419416];
    const defaultZoom = 13;

    // Determine tiles style based on current theme (standard vs. dark slate tiles)
    const isDark = document.body.classList.contains('dark-mode');
    const tileUrl = isDark 
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' 
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const attribution = isDark 
        ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

    // Create Map
    mainMap = L.map('leafletMap').setView(defaultCenter, defaultZoom);
    window.mapInstance = mainMap;

    const baseTileLayer = L.tileLayer(tileUrl, { attribution: attribution }).addTo(mainMap);

    // Dynamic map theme reinitializer
    window.reinitMapTheme = function(darkThemeOn) {
        baseTileLayer.setUrl(darkThemeOn 
            ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' 
            : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
        );
    };

    // Plot Markers if available
    if (locationsData && locationsData.length > 0) {
        const bounds = [];
        locationsData.forEach(loc => {
            const lat = parseFloat(loc.latitude);
            const lng = parseFloat(loc.longitude);
            if (!isNaN(lat) && !isNaN(lng)) {
                bounds.push([lat, lng]);
                
                // Customize marker color or details
                const available = loc.available_slots !== undefined ? loc.available_slots : 'N/A';
                const total = loc.total_slots !== undefined ? loc.total_slots : 'N/A';
                
                const popupContent = `
                    <div style="font-family: sans-serif; padding: 5px;">
                        <h4 style="margin: 0 0 5px 0; color: #1a73e8; font-weight:700;">${loc.parking_name}</h4>
                        <p style="margin: 0 0 8px 0; font-size: 12px; color: #64748b;">${loc.address}</p>
                        <div style="display: flex; gap: 10px; font-size: 11px; font-weight:600;">
                            <span style="color:#10b981;">Available: ${available}</span>
                            <span style="color:#64748b;">Total: ${total}</span>
                        </div>
                    </div>
                `;

                const marker = L.marker([lat, lng]).addTo(mainMap).bindPopup(popupContent);
                mapMarkers.push(marker);
            }
        });

        // Autofit map to show all plotted markers
        if (bounds.length > 0) {
            mainMap.fitBounds(bounds, { padding: [50, 50] });
        }
    }

    // Admin Click to Coordinate Setup
    if (enableClickToCoordinate) {
        let selectionMarker = null;
        mainMap.on('click', function(e) {
            const lat = e.latlng.lat.toFixed(6);
            const lng = e.latlng.lng.toFixed(6);

            const latInput = document.getElementById(targetLatInputId);
            const lngInput = document.getElementById(targetLngInputId);
            if (latInput && lngInput) {
                latInput.value = lat;
                lngInput.value = lng;
                showToast(`Coordinates selected: ${lat}, ${lng}`, 'success');

                // Plot a temp marker on the clicked spot
                if (selectionMarker) {
                    mainMap.removeLayer(selectionMarker);
                }
                selectionMarker = L.marker([lat, lng]).addTo(mainMap)
                    .bindPopup("Selected Coordinates")
                    .openPopup();
            }
        });
    }
}

// Interactive Booking Form slot filtering & Visual grid plotting
function initInteractiveBooking(slotsDataByLocation) {
    const locSelect = document.getElementById('bookLocationSelect');
    const vehicleSelect = document.getElementById('bookVehicleSelect');
    const visualizerSection = document.getElementById('slotVisualizerSection');
    const slotsGrid = document.getElementById('interactiveSlotsGrid');
    const selectedSlotDisplay = document.getElementById('selectedSlotDisplay');
    const hiddenSlotInput = document.getElementById('hiddenSlotIdInput');

    if (!locSelect || !vehicleSelect || !slotsGrid) return;

    function renderSlots() {
        const locId = locSelect.value;
        const vehicleType = vehicleSelect.value;

        // Clear existing grid
        slotsGrid.innerHTML = '';
        selectedSlotDisplay.textContent = "None Selected (Auto Assigns)";
        hiddenSlotInput.value = '';

        if (!locId || !vehicleType) {
            visualizerSection.style.display = 'none';
            return;
        }

        const slots = slotsDataByLocation[locId] || [];
        // Filter by vehicle type
        const filteredSlots = slots.filter(s => s.vehicle_type.toLowerCase() === vehicleType.toLowerCase());

        if (filteredSlots.length === 0) {
            slotsGrid.innerHTML = `
                <div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: #64748b;">
                    <i data-lucide="alert-circle" style="margin: 0 auto 0.5rem auto; display:block;"></i>
                    No specific slots for ${vehicleType} are configured at this facility.
                </div>
            `;
            if (window.lucide) window.lucide.createIcons();
            visualizerSection.style.display = 'block';
            return;
        }

        filteredSlots.forEach(slot => {
            const box = document.createElement('div');
            box.className = `slot-box ${slot.status.toLowerCase()}`;
            box.setAttribute('data-id', slot.slot_id);
            box.setAttribute('data-number', slot.slot_number);

            const iconName = vehicleType.toLowerCase() === 'car' ? 'car' : 'bike';
            box.innerHTML = `
                <i data-lucide="${iconName}"></i>
                <span>${slot.slot_number}</span>
            `;

            // Selectable click handler (only for Available slots)
            if (slot.status.toLowerCase() === 'available') {
                box.addEventListener('click', () => {
                    // Remove selection from others
                    document.querySelectorAll('.slot-box').forEach(b => b.classList.remove('slot-box-selected'));
                    box.classList.add('slot-box-selected');
                    
                    selectedSlotDisplay.textContent = slot.slot_number;
                    hiddenSlotInput.value = slot.slot_id;
                    showToast(`Slot ${slot.slot_number} selected!`, 'success');
                });
            }

            slotsGrid.appendChild(box);
        });

        if (window.lucide) window.lucide.createIcons();
        visualizerSection.style.display = 'block';
    }

    locSelect.addEventListener('change', renderSlots);
    vehicleSelect.addEventListener('change', renderSlots);
}

// General Search & Filter handler for tables
function setupTableSearchAndFilter(tableId, searchInputId, filterSelectId = null, filterColumnIndex = null) {
    const table = document.getElementById(tableId);
    const searchInput = document.getElementById(searchInputId);
    const filterSelect = filterSelectId ? document.getElementById(filterSelectId) : null;

    if (!table || !searchInput) return;

    const rows = table.querySelectorAll('tbody tr');

    function applyFilters() {
        const query = searchInput.value.toLowerCase().trim();
        const filterVal = filterSelect ? filterSelect.value.toLowerCase() : '';

        rows.forEach(row => {
            let matchesSearch = false;
            let matchesFilter = true;

            // Search row columns
            const cells = row.querySelectorAll('td');
            for (let cell of cells) {
                if (cell.textContent.toLowerCase().includes(query)) {
                    matchesSearch = true;
                    break;
                }
            }

            // Filter row column
            if (filterSelect && filterColumnIndex !== null) {
                const targetCell = cells[filterColumnIndex];
                if (targetCell) {
                    const cellValue = targetCell.textContent.toLowerCase().trim();
                    if (filterVal && cellValue !== filterVal) {
                        matchesFilter = false;
                    }
                }
            }

            if (matchesSearch && matchesFilter) {
                row.style.display = '';
            } else {
                row.style.display = 'none';
            }
        });
    }

    searchInput.addEventListener('input', applyFilters);
    if (filterSelect) {
        filterSelect.addEventListener('change', applyFilters);
    }
}

// User-facing Booking Cancellation via fetch API
function cancelBookingAction(bookingId) {
    if (!confirm("Are you sure you want to cancel this parking reservation? The reserved slot will be released immediately.")) {
        return;
    }

    fetch(`/cancel-booking/${bookingId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            showToast(data.message, 'success');
            setTimeout(() => window.location.reload(), 1000);
        } else {
            showToast(data.message, 'error');
        }
    })
    .catch(err => {
        console.error(err);
        showToast("Failed to process cancellation. Try again.", "error");
    });
}

// Print or Download Booking Ticket Receipt
function printBookingReceipt(bookingData) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'receiptModal';
    
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 480px; text-align: left; background: #ffffff; color: #000000;">
            <div class="receipt-box" id="printableReceipt" style="margin: 0; box-shadow:none; border-color:#000000;">
                <div class="receipt-header">
                    <div class="receipt-logo" style="color:#1a73e8; font-weight:800; font-family:'Inter', sans-serif;">PARKSMART</div>
                    <div style="font-size:12px; margin-top:5px; font-family:'Courier New';">PARKING VOUCHER</div>
                </div>
                <div class="receipt-row"><span>Booking ID:</span> <span>#${bookingData.booking_id}</span></div>
                <div class="receipt-row"><span>Customer:</span> <span>${bookingData.customer_name}</span></div>
                <div class="receipt-row"><span>Facility:</span> <span>${bookingData.parking_name}</span></div>
                <div class="receipt-row"><span>Slot Number:</span> <span style="font-weight:bold;">${bookingData.slot_number}</span></div>
                <div class="receipt-row"><span>Vehicle Type:</span> <span>${bookingData.vehicle_type}</span></div>
                <div class="receipt-row"><span>Vehicle No:</span> <span style="font-weight:bold;">${bookingData.vehicle_number}</span></div>
                <div class="receipt-row"><span>Booking Date:</span> <span>${bookingData.booking_date}</span></div>
                <div class="receipt-row"><span>Entry Time:</span> <span>${bookingData.entry_time}</span></div>
                <div class="receipt-row"><span>Status:</span> <span style="color:#10b981; font-weight:bold;">${bookingData.status}</span></div>
                <div class="receipt-footer">
                    <p>Thank you for choosing PARKSMART!</p>
                    <p style="font-size:10px; margin-top:5px; color:#64748b;">Scan barcode or present ticket at gate entrance.</p>
                </div>
            </div>
            <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:1.5rem;">
                <button class="btn btn-secondary" onclick="document.getElementById('receiptModal').remove()">Close</button>
                <button class="btn btn-primary" onclick="window.print()"><i data-lucide="printer"></i> Print Ticket</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    if (window.lucide) window.lucide.createIcons();
}

// Admin: Delete User action
function adminDeleteUser(userId) {
    if (!confirm("Are you sure you want to delete this user? All their active and previous bookings will be permanently deleted.")) {
        return;
    }

    fetch(`/admin/users/delete/${userId}`, {
        method: 'POST'
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            showToast(data.message, 'success');
            setTimeout(() => window.location.reload(), 800);
        } else {
            showToast(data.message, 'error');
        }
    })
    .catch(err => {
        console.error(err);
        showToast("Deletion request failed.", "error");
    });
}

// Admin: Delete Slot action
function adminDeleteSlot(slotId) {
    if (!confirm("Are you sure you want to delete this slot? Related active bookings will release.")) {
        return;
    }

    fetch(`/admin/slots/delete/${slotId}`, {
        method: 'POST'
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            showToast(data.message, 'success');
            setTimeout(() => window.location.reload(), 800);
        } else {
            showToast(data.message, 'error');
        }
    })
    .catch(err => {
        console.error(err);
        showToast("Purge request failed.", "error");
    });
}

// Admin: Delete Location action
function adminDeleteLocation(locationId) {
    if (!confirm("Are you sure you want to delete this facility? All related slots and active bookings will cascade delete.")) {
        return;
    }

    fetch(`/admin/locations/delete/${locationId}`, {
        method: 'POST'
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            showToast(data.message, 'success');
            setTimeout(() => window.location.reload(), 800);
        } else {
            showToast(data.message, 'error');
        }
    })
    .catch(err => {
        console.error(err);
        showToast("Deletion of facility failed.", "error");
    });
}

// Admin: Cancel Booking action
function adminCancelBooking(bookingId) {
    if (!confirm("Admin Overrule: Force cancel this active booking?")) {
        return;
    }

    fetch(`/admin/bookings/cancel/${bookingId}`, {
        method: 'POST'
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            showToast(data.message, 'success');
            setTimeout(() => window.location.reload(), 800);
        } else {
            showToast(data.message, 'error');
        }
    })
    .catch(err => {
        console.error(err);
        showToast("Failed to abort booking.", "error");
    });
}

// Admin: Purge/Delete Booking log
function adminDeleteBookingLog(bookingId) {
    if (!confirm("Are you sure you want to permanently delete this booking transaction record?")) {
        return;
    }

    fetch(`/admin/bookings/delete/${bookingId}`, {
        method: 'POST'
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            showToast(data.message, 'success');
            setTimeout(() => window.location.reload(), 800);
        } else {
            showToast(data.message, 'error');
        }
    })
    .catch(err => {
        console.error(err);
        showToast("Permanent deletion of record failed.", "error");
    });
}

// Admin: Slot Edit Modal Trigger
function openSlotEditModal(slotData) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'editSlotModal';

    // Build location select options
    let locOptionsHtml = '';
    if (window.adminLocationsRegistry) {
        window.adminLocationsRegistry.forEach(loc => {
            const selected = loc.location_id == slotData.location_id ? 'selected' : '';
            locOptionsHtml += `<option value="${loc.location_id}" ${selected}>${loc.parking_name}</option>`;
        });
    }

    modal.innerHTML = `
        <div class="modal-content" style="max-width: 480px;">
            <h3 style="font-size:1.5rem; font-weight:800; margin-bottom:1rem;">Edit Parking Slot #${slotData.slot_number}</h3>
            <form action="/admin/slots/edit/${slotData.slot_id}" method="POST">
                <div class="form-group">
                    <label>Slot Number / Code</label>
                    <input type="text" name="slot_number" value="${slotData.slot_number}" class="form-control" required>
                </div>
                <div class="form-group">
                    <label>Vehicle Type</label>
                    <select name="vehicle_type" class="form-control">
                        <option value="Car" ${slotData.vehicle_type === 'Car' ? 'selected' : ''}>Car</option>
                        <option value="Bike" ${slotData.vehicle_type === 'Bike' ? 'selected' : ''}>Bike</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Facility Location</label>
                    <select name="location_id" class="form-control">
                        ${locOptionsHtml}
                    </select>
                </div>
                <div class="form-group">
                    <label>State Status</label>
                    <select name="status" class="form-control">
                        <option value="Available" ${slotData.status === 'Available' ? 'selected' : ''}>Available (Green)</option>
                        <option value="Occupied" ${slotData.status === 'Occupied' ? 'selected' : ''}>Occupied (Red)</option>
                    </select>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:1.5rem;">
                    <button type="button" class="btn btn-secondary" onclick="document.getElementById('editSlotModal').remove()">Cancel</button>
                    <button type="submit" class="btn btn-primary">Save Changes</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);
}

// Admin: Location Edit Modal Trigger
function openLocationEditModal(locationData) {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay active';
    modal.id = 'editLocModal';

    modal.innerHTML = `
        <div class="modal-content" style="max-width: 500px;">
            <h3 style="font-size:1.5rem; font-weight:800; margin-bottom:1rem;">Edit Facility Coordinates</h3>
            <form action="/admin/locations/edit/${locationData.location_id}" method="POST">
                <div class="form-group">
                    <label>Parking Facility Name</label>
                    <input type="text" name="parking_name" value="${locationData.parking_name}" class="form-control" required>
                </div>
                <div class="form-group">
                    <label>Street Address</label>
                    <input type="text" name="address" value="${locationData.address}" class="form-control" required>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Latitude</label>
                        <input type="number" step="any" name="latitude" id="editLatInput" value="${locationData.latitude}" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Longitude</label>
                        <input type="number" step="any" name="longitude" id="editLngInput" value="${locationData.longitude}" class="form-control" required>
                    </div>
                </div>
                <p style="font-size:11px; color:#64748b; margin-top:-0.5rem; margin-bottom:1rem;">
                    Edit or supply absolute latitude/longitude coordinates manually.
                </p>
                <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:1.5rem;">
                    <button type="button" class="btn btn-secondary" onclick="document.getElementById('editLocModal').remove()">Cancel</button>
                    <button type="submit" class="btn btn-primary">Update Facility</button>
                </div>
            </form>
        </div>
    `;

    document.body.appendChild(modal);
}
