let currentLandlord = JSON.parse(localStorage.getItem('kejapayLandlord')) || null;
let isRegisterMode = false;
let appData = { units: [], payments: [] };
let plotHouses = [];

function switchMode(mode) {
  document.getElementById('tenantPortal').style.display = mode === 'tenant' ? 'flex' : 'none';
  document.getElementById('landlordPortal').style.display = mode === 'landlord' ? 'flex' : 'none';
  if (mode === 'tenant') loadPublicPlots();
}

function openLandlordAuth() {
  if (currentLandlord) {
    switchMode('landlord');
    loadDashboard();
  } else {
    document.getElementById('landlordAuthModal').style.display = 'flex';
  }
}

function toggleLandlordAuthMode() {
  isRegisterMode = !isRegisterMode;
  document.getElementById('authModalTitle').textContent = isRegisterMode ? '🏢 Register New Landlord & Plot' : '🏢 Landlord Sign In';
  document.getElementById('authSubmitBtn').textContent = isRegisterMode ? 'Register Plot' : 'Sign In';
  document.getElementById('toggleAuthBtn').textContent = isRegisterMode ? 'Already registered? Sign In' : 'New Landlord? Register Your Plot Here';
  document.getElementById('regFullName').style.display = isRegisterMode ? 'block' : 'none';
  document.getElementById('regPlotName').style.display = isRegisterMode ? 'block' : 'none';
}

async function submitLandlordAuth() {
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value.trim();
  const fullName = document.getElementById('regFullName').value.trim();
  const plotName = document.getElementById('regPlotName').value.trim();

  const url = isRegisterMode ? '/api/landlord/register' : '/api/landlord/login';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName, email, password, plotName })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);

  currentLandlord = data;
  localStorage.setItem('kejapayLandlord', JSON.stringify(currentLandlord));
  document.getElementById('landlordAuthModal').style.display = 'none';
  document.getElementById('navAdminBtn').textContent = `🏢 ${currentLandlord.plotName}`;
  switchMode('landlord');
  loadDashboard();
  loadPublicPlots();
}

function logoutLandlord() {
  localStorage.removeItem('kejapayLandlord');
  currentLandlord = null;
  document.getElementById('navAdminBtn').textContent = '🏢 Landlord Sign Up / Login';
  switchMode('tenant');
}
function sharePlotWhatsApp() {
  if (!currentLandlord) return;
  const payLink = `${window.location.origin}/?plot=${currentLandlord.id}`;
  const msg = `Hello Tenant, pay your monthly house rent for *${currentLandlord.plotName}* easily via M-Pesa using this link:\n${payLink}`;
  window.open(`https://wa.me{encodeURIComponent(msg)}`, '_blank');
}

function remindTenantWhatsApp(roomNo, tenantName, phone, balance) {
  let cleanPhone = phone.replace(/\s+/g, '');
  if (cleanPhone.startsWith('0')) cleanPhone = '254' + cleanPhone.slice(1);
  if (cleanPhone.startsWith('+')) cleanPhone = cleanPhone.slice(1);

  const payLink = `${window.location.origin}/?plot=${currentLandlord.id}`;
  const msg = balance > 0
    ? `Hello ${tenantName}, friendly reminder from *${currentLandlord.plotName}* (House ${roomNo}): Your pending rent balance is *KES ${balance.toLocaleString()}*. Pay online here: ${payLink}`
    : `Hello ${tenantName}, thank you! Your rent for *${currentLandlord.plotName}* (House ${roomNo}) is paid in full.`;

  window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
}
// TENANT PORTAL: Load All Plots -> Load Houses for Selected Plot
async function loadPublicPlots() {
  const res = await fetch('/api/public/plots');
  const plots = await res.json();
  const select = document.getElementById('tenantPlotSelect');

  select.innerHTML = plots.length
    ? plots.map(p => `<option value="${p.id}">${p.plot_name} (Owner: ${p.full_name})</option>`).join('')
    : '<option value="">No plots registered yet</option>';
const urlParams = new URLSearchParams(window.location.search);
  const sharedPlotId = urlParams.get('plot');
  if (sharedPlotId && plots.some(p => String(p.id) === sharedPlotId)) {
    select.value = sharedPlotId;
  }
  loadHousesForPlot();
}

async function loadHousesForPlot() {
  const plotId = document.getElementById('tenantPlotSelect').value;
  const houseSelect = document.getElementById('tenantHouseSelect');
  if (!plotId) return;

  const res = await fetch(`/api/public/houses/${plotId}`);
  plotHouses = await res.json();

  houseSelect.innerHTML = plotHouses.length
    ? plotHouses.map(u => `<option value="${u.id}">House ${u.roomNo} — ${u.tenantName}</option>`).join('')
    : '<option value="">No occupied houses in this plot yet</option>';

  updateTenantHouseInfo();
}

function updateTenantHouseInfo() {
  const unitId = Number(document.getElementById('tenantHouseSelect').value);
  const unit = plotHouses.find(u => u.id === unitId);
  const box = document.getElementById('houseSummaryBox');

  if (!unit) {
    box.innerHTML = 'No active house selected.';
    return;
  }

  const balance = Math.max(0, unit.rent - unit.paid);
  document.getElementById('tenantPayPhone').value = unit.phone;
  document.getElementById('tenantPayAmount').value = balance > 0 ? balance : '';

  box.innerHTML = `
    <div><strong>Tenant:</strong> ${unit.tenantName}</div>
    <div><strong>House Type:</strong> ${unit.type}</div>
    <div><strong>Monthly Rent:</strong> KES ${unit.rent.toLocaleString()}</div>
    <div><strong>Paid This Month:</strong> KES ${unit.paid.toLocaleString()}</div>
    <div style="margin-top:6px; font-size:16px; color:${balance > 0 ? '#dc2626' : '#16a34a'};">
      <strong>Balance Due: KES ${balance.toLocaleString()}</strong>
    </div>
  `;
}

async function submitTenantPayment() {
  const unitId = document.getElementById('tenantHouseSelect').value;
  const phone = document.getElementById('tenantPayPhone').value.trim();
  const amount = document.getElementById('tenantPayAmount').value;

  if (!unitId || !amount || Number(amount) <= 0) return alert('Select a house and enter a valid amount.');
  const res = await fetch('/api/pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ unitId, phone, amount, method: 'M-Pesa' })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);
if (data.stkSent) {
    alert(data.message);
  } else {
    alert(`Payment Confirmed!\nReceipt: ${data.payment.receipt}\nRemaining Balance: KES ${data.payment.balance.toLocaleString()}`);
    printReceipt(data.payment.receipt, data.payment.roomNo, data.payment.tenantName, data.payment.amount, data.payment.date);
  }
  printReceipt(data.payment.receipt, data.payment.roomNo, data.payment.tenantName, data.payment.amount, data.payment.date);
  loadHousesForPlot();
  if (currentLandlord) loadDashboard();
}

// LANDLORD DASHBOARD
async function loadDashboard() {
  if (!currentLandlord) return;
  document.getElementById('landlordPlotHeading').textContent = `🏢 ${currentLandlord.plotName}`;
  document.getElementById('landlordOwnerSub').textContent = `Landlord: ${currentLandlord.fullName} (${currentLandlord.email})`;
  document.getElementById('btnExportBalances').href = `/api/export-csv/${currentLandlord.id}`;
  document.getElementById('btnExportReceipts').href = `/api/export-receipts/${currentLandlord.id}`;

  const res = await fetch(`/api/dashboard/${currentLandlord.id}`);
  appData = await res.json();

  const occupiedUnits = appData.units.filter(u => u.tenantName);
  const expected = occupiedUnits.reduce((sum, u) => sum + u.rent, 0);
  const collected = occupiedUnits.reduce((sum, u) => sum + u.paid, 0);
  const arrears = occupiedUnits.reduce((sum, u) => sum + Math.max(0, u.rent - u.paid), 0);

  document.getElementById('kpiExpected').textContent = `KES ${expected.toLocaleString()}`;
  document.getElementById('kpiCollected').textContent = `KES ${collected.toLocaleString()}`;
  document.getElementById('kpiArrears').textContent = `KES ${arrears.toLocaleString()}`;
  document.getElementById('kpiOccupancy').textContent = `${occupiedUnits.length} / ${appData.units.length} Houses`;

  document.getElementById('payRoomSelect').innerHTML = occupiedUnits.map(u =>
    `<option value="${u.id}">House ${u.roomNo} — ${u.tenantName}</option>`
  ).join('');

  renderUnits();
  renderPayments();
}

function renderUnits() {
  const q = document.getElementById('searchUnit').value.toLowerCase();
  const filtered = appData.units.filter(u =>
    u.roomNo.toLowerCase().includes(q) || u.tenantName.toLowerCase().includes(q)
  );

  document.getElementById('unitsTable').innerHTML = filtered.map(u => {
    const balance = Math.max(0, u.rent - u.paid);
    let statusBadge = `<span class="badge badge-vacant">Vacant</span>`;
    if (u.tenantName) {
      statusBadge = balance === 0
        ? `<span class="badge badge-paid">Paid in Full</span>`
        : `<span class="badge badge-arrears">Arrears</span>`;
    }

    return `
      <tr>
        <td><strong>${u.roomNo}</strong></td>
        <td>${u.type}</td>
        <td>${u.tenantName || '<em>Empty</em>'}</td>
        <td>${u.phone || '-'}</td>
        <td>KES ${u.rent.toLocaleString()}</td>
        <td>KES ${u.paid.toLocaleString()}</td>
        <td><strong>KES ${balance.toLocaleString()}</strong></td>
        <td>${statusBadge}</td>
        <td style="display:flex; gap:6px;">
          ${u.tenantName && u.phone ? `<button class="btn-sm" style="background:#dcfce7; color:#166534;" onclick="remindTenantWhatsApp('${u.roomNo}', '${u.tenantName}', '${u.phone}', ${balance})">WhatsApp</button>` : ''}
          <button class="btn-sm" onclick="openTenantModal(${u.id})">Tenant</button>

          <button class="btn-sm" style="background:#fee2e2; color:#991b1b;" onclick="deleteUnit(${u.id}, '${u.roomNo}')">Delete</button>
        </td>
      </tr>
    `;
  }).join('');
}

function renderPayments() {
  const q = document.getElementById('searchReceipt').value.toLowerCase();
  const filtered = appData.payments.filter(p =>
    p.receipt.toLowerCase().includes(q) ||
    p.roomNo.toLowerCase().includes(q) ||
    p.tenantName.toLowerCase().includes(q)
  );

  document.getElementById('paymentsTable').innerHTML = filtered.map(p => `
    <tr>
      <td><strong>${p.receipt}</strong></td>
      <td>${p.date}</td>
      <td>${p.roomNo}</td>
      <td>${p.tenantName}</td>
      <td>${p.phone}</td>
      <td>${p.method}</td>
      <td><strong>KES ${p.amount.toLocaleString()}</strong></td>
      <td><button class="btn-sm" onclick="printReceipt('${p.receipt}', '${p.roomNo}', '${p.tenantName}', ${p.amount}, '${p.date}')">🖨️ Print</button></td>
    </tr>
  `).join('');
}

async function addUnit() {
  const roomNo = document.getElementById('newRoomNo').value.trim();
  const type = document.getElementById('newRoomType').value;
  const rent = document.getElementById('newRoomRent').value;
  if (!roomNo || !rent) return alert('Enter House Number and Monthly Rent');

  const res = await fetch('/api/units', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ landlordId: currentLandlord.id, roomNo, type, rent })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);

  document.getElementById('newRoomNo').value = '';
  document.getElementById('newRoomRent').value = '';
  loadDashboard();
  loadHousesForPlot();
}

async function deleteUnit(id, roomNo) {
  if (!confirm(`Delete House ${roomNo}?`)) return;
  await fetch(`/api/units/${id}`, { method: 'DELETE' });
  loadDashboard();
  loadHousesForPlot();
}

async function recordPayment() {
  const unitId = document.getElementById('payRoomSelect').value;
  const phone = document.getElementById('payPhone').value.trim();
  const amount = document.getElementById('payAmount').value;
  if (!unitId || !amount) return alert('Select a house and enter amount');

  const res = await fetch('/api/pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ unitId, phone, amount, method: 'Manual' })
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error);

  alert(`Payment Recorded! Receipt: ${data.payment.receipt}`);
  document.getElementById('payAmount').value = '';
  loadDashboard();
  loadHousesForPlot();
}

function openTenantModal(id) {
  const unit = appData.units.find(u => u.id === id);
  document.getElementById('editUnitId').value = id;
  document.getElementById('modalTitle').textContent = `Manage Tenant — House ${unit.roomNo}`;
  document.getElementById('editTenantName').value = unit.tenantName;
  document.getElementById('editTenantPhone').value = unit.phone;
  document.getElementById('tenantModal').style.display = 'flex';
}

function closeModal() {
  document.getElementById('tenantModal').style.display = 'none';
}

async function saveTenant() {
  const id = document.getElementById('editUnitId').value;
  const tenantName = document.getElementById('editTenantName').value.trim();
  const phone = document.getElementById('editTenantPhone').value.trim();

  await fetch(`/api/units/${id}/tenant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenantName, phone })
  });
  closeModal();
  loadDashboard();
  loadHousesForPlot();
}

async function resetMonth() {
  if (!confirm('Start a new month? This resets paid balances to 0 for your plot while keeping all past receipts.')) return;
  await fetch(`/api/reset-month/${currentLandlord.id}`, { method: 'POST' });
  loadDashboard();
  loadHousesForPlot();
}

function printReceipt(receipt, room, tenant, amount, date) {
  const win = window.open('', '', 'width=420,height=520');
  win.document.write(
    '<div style="font-family:sans-serif; padding:24px; border:2px solid #0f172a; max-width:360px;">' +
    '<h2 style="margin-bottom:4px;">OFFICIAL HOUSE RENT RECEIPT</h2>' +
    '<p style="color:#64748b; font-size:12px; margin-bottom:14px;">Verified Payment Confirmation</p>' +
    '<p><strong>Receipt No:</strong> ' + receipt + '</p>' +
    '<p><strong>Date:</strong> ' + date + '</p>' +
    '<p><strong>House No:</strong> ' + room + '</p>' +
    '<p><strong>Tenant:</strong> ' + tenant + '</p>' +
    '<hr style="margin:12px 0;">' +
    '<h3>Amount Paid: KES ' + Number(amount).toLocaleString() + '</h3>' +
    '<p style="font-size:12px; color:#64748b; margin-top:12px;">Thank you for your timely house payment.</p>' +
    '</div>'
  );
  win.print();
}

if (currentLandlord) {
  document.getElementById('navAdminBtn').textContent = `🏢 ${currentLandlord.plotName}`;
}
loadPublicPlots();