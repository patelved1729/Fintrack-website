const API = 'api.php';
let allTrades = [];

// --- Utility Functions ---
const fmt = (v) => `₹${Number(v).toFixed(2)}`;
const apiCall = async (endpoint, method, body) => {
  const res = await fetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  return res.json();
};

// --- Authentication and Initialization ---
(async () => {
  const res = await fetch(`${API}?action=check_session`);
  if (res.status === 401 || res.status === 403) {
    window.location.href = 'login.html';
    return;
  }
  const data = await res.json();
  if (!data.loggedIn) {
    window.location.href = 'login.html';
  } else {
    document.getElementById('username-display').textContent = data.username;
    render();
  }
})();

document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch(`${API}?action=logout`);
  window.location.href = 'login.html';
});

// --- Core Render and Update Functions ---
async function render() {
  const loader = document.getElementById('list-loader');
  const list = document.getElementById('trade-list');
  const emptyState = document.getElementById('empty-state');

  loader.style.display = 'flex';
  list.parentElement.parentElement.style.display = 'none';
  emptyState.style.display = 'none';

  allTrades = await apiCall(`${API}?action=get_trades`, 'GET');

  loader.style.display = 'none';
  if (allTrades && allTrades.length > 0) {
    list.parentElement.parentElement.style.display = 'block';
    renderList(allTrades);
    updateSummary();
  } else {
    emptyState.style.display = 'block';
    updateSummary(); // Zero out summary
  }
  document.getElementById('trade-date').value = new Date().toISOString().split('T')[0];
}

function renderList(trades) {
  const list = document.getElementById('trade-list');
  list.innerHTML = '';
  const fragment = document.createDocumentFragment();
  trades.forEach(trade => {
    const tr = createTradeElement(trade);
    fragment.appendChild(tr);
  });
  list.appendChild(fragment);
}

function updateSummary() {
  let totalInvested = 0;
  let totalSales = 0;

  // Simple P/L calculation: Total money from sales - total money for buys
  allTrades.forEach(trade => {
    const value = Number(trade.quantity) * Number(trade.price_per_unit);
    if (trade.trade_type === 'buy') {
      totalInvested += value;
    } else {
      totalSales += value;
    }
  });

  const realizedPL = totalSales - totalInvested;

  document.getElementById('total-invested').textContent = fmt(totalInvested);
  document.getElementById('total-sales').textContent = fmt(totalSales);
  const plElement = document.getElementById('realized-pl');
  plElement.textContent = fmt(realizedPL);
  plElement.style.color = realizedPL >= 0 ? 'var(--income-color)' : 'var(--expense-color)';
}

function createTradeElement(trade) {
  const tr = document.createElement('tr');
  tr.dataset.id = trade.id;

  const date = new Date(trade.trade_date + 'T00:00:00');
  const formattedDate = date.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
  const typeClass = trade.trade_type === 'buy' ? 'income' : 'expense';
  const totalValue = Number(trade.quantity) * Number(trade.price_per_unit);

  tr.innerHTML = `
    <td>${trade.asset_name.toUpperCase()}</td>
    <td>${formattedDate}</td>
    <td><span class="${typeClass}">${trade.trade_type}</span></td>
    <td class="text-right">${Number(trade.quantity)}</td>
    <td class="text-right">${fmt(trade.price_per_unit)}</td>
    <td class="text-right">${fmt(totalValue)}</td>
    <td class="text-center">
      <button class="delete-btn" title="Delete">✕</button>
    </td>
  `;

  tr.querySelector('.delete-btn').addEventListener('click', () => deleteTrade(trade.id));
  return tr;
}

// --- Event Handlers and Actions ---
async function handleFormSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const tradeData = {
    asset_name: document.getElementById('asset-name').value,
    quantity: document.getElementById('quantity').value,
    price_per_unit: document.getElementById('price').value,
    trade_type: document.getElementById('trade-type').value,
    trade_date: document.getElementById('trade-date').value,
  };

  const newTrade = await apiCall(`${API}?action=add_trade`, 'POST', tradeData);
  if (newTrade && newTrade.id) {
    allTrades.unshift(newTrade); // Add to the top of the list
    renderList(allTrades);
    updateSummary();
    form.reset();
    document.getElementById('trade-date').value = new Date().toISOString().split('T')[0];
  }
}

async function deleteTrade(id) {
  if (!confirm('Are you sure you want to delete this trade?')) return;

  const tr = document.querySelector(`tr[data-id='${id}']`);
  if (tr) {
    const res = await apiCall(`${API}?action=delete_trade&id=${id}`, 'GET'); // Using GET for simplicity with query param
    if (res.success) {
      allTrades = allTrades.filter(t => t.id != id);
      tr.remove();
      updateSummary();
      if (allTrades.length === 0) {
        document.getElementById('empty-state').style.display = 'block';
      }
    } else {
      alert('Failed to delete trade.');
    }
  }
}

document.getElementById('trade-form').addEventListener('submit', handleFormSubmit);

// Add a class to the price input based on the selected trade type
document.getElementById('trade-type').addEventListener('change', (e) => {
  const priceInput = document.getElementById('price');
  priceInput.classList.remove('income', 'expense');
  // Use 'expense' for buy (money out), 'income' for sell (money in)
  priceInput.classList.add(e.target.value === 'buy' ? 'expense' : 'income');
});