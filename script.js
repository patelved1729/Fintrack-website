const API = 'api.php';
let expenseChart = null;
let plannerChart = null;
let allTransactions = []; // Cache transactions
let allGoals = []; // Cache goals

let currentPage = 1;
const transactionsPerPage = 10;
let currentFilter = 'all'; // To keep track of the current filter
let currentSort = 'date_desc'; // To keep track of the current sort order
let currentSearchTerm = ''; // To keep track of the search input
let currentChartType = 'bar'; // To keep track of the selected chart type
let showForecast = false; // To keep track of the forecast toggle
let dateFrom = '';
let dateTo = '';
// Immediately check for session on script load

const categoryKeywords = {
  'Food': ['restaurant', 'cafe', 'food', 'grocery', 'lunch', 'dinner', 'snack', 'coffee'],
  'Transport': ['uber', 'taxi', 'bus', 'train', 'fuel', 'gas', 'parking', 'flight'],
  'Shopping': ['clothes', 'amazon', 'flipkart', 'mall', 'store', 'market'],
  'Utilities': ['bill', 'electricity', 'water', 'internet', 'phone', 'rent'],
  'Entertainment': ['movie', 'concert', 'tickets', 'netflix', 'spotify', 'game'],
  'Health': ['pharmacy', 'doctor', 'hospital', 'medicine'],
  'Salary': ['salary', 'paycheck', 'wages'],
  'Investment': ['stocks', 'mutual fund', 'investment', 'crypto'],
};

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
    initializeApp(); // User is logged in, start the app
    initializeGoals();
  }
})();

async function apiCall(endpoint, method, body) {
  const res = await fetch(endpoint, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
  return res.json();
}

async function fetchTx() {
  const res = await fetch(`${API}?action=transactions`);
  return res.json();
}

function fmt(v) {
  return `₹${Number(v).toFixed(2)}`;
}

function updateSummary(transactions) {
  let income = 0, expense = 0;
  const expenseByCategory = {};

  transactions.forEach(tx => {
    if (tx.type === 'income') {
      income += Number(tx.amount);
    } else if (tx.type === 'expense') {
      expense += Number(tx.amount);
    }
  });

  document.getElementById('income').textContent = fmt(income);
  document.getElementById('expense').textContent = fmt(expense);
  document.getElementById('balance').textContent = fmt(income - expense);
}

function renderList(data) {
  const list = document.getElementById('tx-list');
  const paginationControls = document.getElementById('pagination-controls');
  const pageInfo = document.getElementById('page-info');
  const prevBtn = document.getElementById('prev-page-btn');
  const nextBtn = document.getElementById('next-page-btn');
  list.innerHTML = '';
  const fragment = document.createDocumentFragment();

  // Data is now pre-filtered and sorted before being passed to this function
  const paginatedData = paginate(data);

  if (data.length === 0) {
    document.getElementById('empty-state').style.display = 'block';
    list.style.display = 'none';
    paginationControls.style.display = 'none';
  } else {
    document.getElementById('empty-state').style.display = 'none';
    list.parentElement.parentElement.style.display = 'block'; // Show table container
    paginationControls.style.display = 'flex';
  }

  const totalPages = Math.ceil(data.length / transactionsPerPage);
  document.getElementById('select-all-tx').checked = false; // Uncheck "select all" on re-render
  paginatedData.forEach(tx => {
    const li = createTxElement(tx);
    fragment.appendChild(li);
  });
  list.appendChild(fragment);

  // Update pagination UI
  if (totalPages > 1) {
    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    prevBtn.disabled = currentPage === 1;
    nextBtn.disabled = currentPage === totalPages;
    paginationControls.style.display = 'flex';
  } else {
    paginationControls.style.display = 'none';
  }
}

function paginate(data) {
    const startIndex = (currentPage - 1) * transactionsPerPage;
    const endIndex = startIndex + transactionsPerPage;
    return data.slice(startIndex, endIndex);
}

function updateSelectedTotal() {
  const checkboxes = document.querySelectorAll('.tx-select-checkbox:checked');
  const calculatorDisplay = document.getElementById('calculator-display');
  const selectedTotalEl = document.getElementById('selected-total');
  const selectedCountEl = document.getElementById('selected-count');

  let total = 0;
  checkboxes.forEach(cb => {
    const amount = parseFloat(cb.dataset.amount);
    const type = cb.dataset.type;
    total += (type === 'income' ? amount : -amount);
  });

  selectedCountEl.textContent = checkboxes.length;
  selectedTotalEl.textContent = fmt(total);
  selectedTotalEl.style.color = total >= 0 ? 'var(--income-color)' : 'var(--expense-color)';

  if (checkboxes.length > 0) {
    calculatorDisplay.style.display = 'block';
  } else {
    calculatorDisplay.style.display = 'none';
  }
}

function createTxElement(tx) {
  const tr = document.createElement('tr');
  tr.dataset.id = tx.id;

  // Format date to be more readable e.g., "Mon, 25 Dec 2023"
  const date = new Date(tx.date + 'T00:00:00'); // Avoid timezone issues
  const formattedDate = date.toLocaleDateString('en-GB', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });

  const sign = tx.type === 'income' ? '+' : '-';
  const amountClass = tx.type;

  tr.innerHTML = `
    <td class="text-center">
      <input type="checkbox" class="tx-select-checkbox" data-amount="${tx.amount}" data-type="${tx.type}">
    </td>
    <td>
      <span class="tx-description">${tx.description}</span>
      <span class="tx-category">${tx.category || 'Uncategorized'}</span>
    </td>
    <td>${formattedDate}</td>
    <td><span class="${amountClass}">${tx.type}</span></td>
    <td class="text-right ${amountClass}">${sign}${fmt(tx.amount)}</td>
    <td class="text-center">
      <button class="edit-btn" title="Edit">&#9998;</button>
      <button class="delete-btn" title="Delete">✕</button>
    </td>
  `;

  tr.querySelector('.edit-btn').addEventListener('click', () => startEdit(tx));
  tr.querySelector('.delete-btn').addEventListener('click', () => delTx(tx.id));

  return tr;
}

async function initializeApp() {
  const loader = document.getElementById('list-loader');
  const list = document.getElementById('tx-list');
  const emptyState = document.getElementById('empty-state');

  // Show loader, hide list
  loader.style.display = 'flex';
  list.parentElement.parentElement.style.display = 'none';
  emptyState.style.display = 'none';

  allTransactions = await fetchTx();

  currentPage = 1; // Reset to first page on full render
  updateSelectedTotal(); // Reset calculator on full render
  // Hide loader, show list or empty state
  loader.style.display = 'none';
  if (allTransactions.length > 0) {
    updateDisplay();
  } else {
    emptyState.style.display = 'block';
    updateDisplay(); // To ensure summary and chart are zeroed out
  }
}

function getFilteredData() {
    let filtered = allTransactions;

    // Date range filter
    if (dateFrom) filtered = filtered.filter(tx => tx.date >= dateFrom);
    if (dateTo) filtered = filtered.filter(tx => tx.date <= dateTo);

    // Type filter
    if (currentFilter !== 'all') {
        filtered = filtered.filter(tx => tx.type === currentFilter);
    }

    // Search filter
    if (currentSearchTerm) {
        filtered = filtered.filter(tx => tx.description.toLowerCase().includes(currentSearchTerm));
    }

    // Sort
    return filtered.sort((a, b) => {
        switch (currentSort) {
            case 'date_desc': return new Date(b.date) - new Date(a.date);
            case 'amount_desc': return Number(b.amount) - Number(a.amount);
            case 'amount_asc': return Number(a.amount) - Number(b.amount);
            case 'date_asc': default: return new Date(a.date) - new Date(b.date);
        }
    });
}

function updateDisplay() {
    const filteredData = getFilteredData();
    updateSummary(filteredData);
    renderChart(filteredData);
    renderList(filteredData);
}

function updateCategorySuggestions() {
    const categorySuggestions = document.getElementById('category-suggestions');
    if (!categorySuggestions) return;

    // Get unique, non-empty categories from all transactions
    const uniqueCategories = [...new Set(allTransactions
        .map(tx => tx.category)
        .filter(cat => cat) // Filter out null/empty categories
    )];
    categorySuggestions.innerHTML = uniqueCategories.map(cat => `<option value="${cat}"></option>`).join('');
}

async function initializeGoals() {
    allGoals = await apiCall(`${API}?action=goals`, 'GET');
    renderGoals();
    document.getElementById('goal-form').addEventListener('submit', handleGoalFormSubmit);
    document.getElementById('cancel-goal-edit-btn').addEventListener('click', resetGoalForm);
}

function renderGoals() {
    const container = document.getElementById('goals-list-container');
    container.innerHTML = '';
    if (allGoals.length === 0) {
        container.innerHTML = '<p>No goals set yet. Add one to get started!</p>';
        return;
    }

    allGoals.forEach(goal => {
        const progress = (goal.current_amount / goal.target_amount) * 100;
        const item = document.createElement('div');
        item.className = 'goal-item';
        item.dataset.id = goal.id;
        item.innerHTML = `
            <div class="goal-item-header">
                <h4>${goal.goal_name}</h4>
                <div class="goal-item-actions">
                    <button class="edit-goal-btn" title="Edit">✏️</button>
                    <button class="delete-goal-btn" title="Delete">🗑️</button>
                </div>
            </div>
            <div class="goal-progress-bar">
                <div class="goal-progress-fill" style="width: ${Math.min(progress, 100)}%;"></div>
            </div>
            <div class="goal-item-details">
                <span>${fmt(goal.current_amount)} / ${fmt(goal.target_amount)}</span>
                <span>${progress.toFixed(1)}%</span>
            </div>
        `;
        container.appendChild(item);
    });

    container.querySelectorAll('.edit-goal-btn').forEach(btn => btn.addEventListener('click', startGoalEdit));
    container.querySelectorAll('.add-contribution-btn').forEach(btn => btn.addEventListener('click', addContribution));
    container.querySelectorAll('.delete-goal-btn').forEach(btn => btn.addEventListener('click', deleteGoal));
}

async function handleGoalFormSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('goal-id').value;
    const goalData = {
        goal_name: document.getElementById('goal-name').value,
        target_amount: parseFloat(document.getElementById('goal-target-amount').value),
        current_amount: parseFloat(document.getElementById('goal-current-amount').value),
        target_date: document.getElementById('goal-target-date').value || null,
    };

    if (id) { // Update
        const updatedGoal = await apiCall(`${API}?action=goals&id=${id}`, 'PUT', goalData);
        const index = allGoals.findIndex(g => g.id == id);
        if (index > -1) allGoals[index] = updatedGoal;
    } else { // Add
        const newGoal = await apiCall(`${API}?action=goals`, 'POST', goalData);
        allGoals.push(newGoal);
    }
    resetGoalForm();
    renderGoals();
}

function startGoalEdit(e) {
    const item = e.target.closest('.goal-item');
    const id = item.dataset.id;
    const goal = allGoals.find(g => g.id == id);

    document.getElementById('goal-id').value = goal.id;
    document.getElementById('goal-name').value = goal.goal_name;
    document.getElementById('goal-target-amount').value = goal.target_amount;
    document.getElementById('goal-current-amount').value = goal.current_amount;
    document.getElementById('goal-target-date').value = goal.target_date;

    document.getElementById('goal-form-title').textContent = 'Edit Goal';
    document.getElementById('cancel-goal-edit-btn').style.display = 'inline-block';
}

function resetGoalForm() {
    document.getElementById('goal-form').reset();
    document.getElementById('goal-id').value = '';
    document.getElementById('goal-form-title').textContent = 'Add a New Goal';
    document.getElementById('cancel-goal-edit-btn').style.display = 'none';
}

async function deleteGoal(e) {
    const item = e.target.closest('.goal-item');
    const id = item.dataset.id;
    if (confirm('Are you sure you want to delete this goal?')) {
        await apiCall(`${API}?action=goals&id=${id}`, 'DELETE');
        allGoals = allGoals.filter(g => g.id != id);
        renderGoals();
    }
}

function addContribution(e) {
    const item = e.target.closest('.goal-item');
    const id = item.dataset.id;
    const goal = allGoals.find(g => g.id == id);

    // Pre-fill the transaction form
    document.getElementById('description').value = `Contribution to ${goal.goal_name}`;
    document.getElementById('category').value = goal.goal_name;
    document.getElementById('type').value = 'expense'; // Saving is typically an expense from cash flow
    document.getElementById('type').dispatchEvent(new Event('change'));
    document.getElementById('amount').focus();
    document.querySelector('.form-card').scrollIntoView({ behavior: 'smooth' });
}

function renderChart(transactions) {
  const ctx = document.getElementById('expense-chart').getContext('2d');
  const styles = getComputedStyle(document.documentElement);
  const textColor = styles.getPropertyValue('--text-primary').trim();
  const incomeColor = styles.getPropertyValue('--income-color').trim();
  const expenseColor = styles.getPropertyValue('--expense-color').trim();
  const gridColor = 'rgba(123, 79, 75, 0.1)'; // var(--text-secondary) with alpha

  if (expenseChart) {
    expenseChart.destroy();
  }

  if (transactions.length === 0) {
    return;
  }

  // Group transactions by month (e.g., "2023-01")
  const monthlyData = {};
  transactions.forEach(tx => {
    const month = tx.date.substring(0, 7); // "YYYY-MM"
    if (!monthlyData[month]) {
      monthlyData[month] = { income: 0, expense: 0 };
    }
    monthlyData[month][tx.type] += Number(tx.amount);
  });

  // Sort months chronologically and prepare chart data
  const sortedMonths = Object.keys(monthlyData).sort();
  const labels = sortedMonths.map(month => {
    const [year, monthNum] = month.split('-');
    return new Date(year, monthNum - 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  });
  const incomeData = sortedMonths.map(month => monthlyData[month].income);
  const expenseData = sortedMonths.map(month => monthlyData[month].expense);

  const datasets = [{
    label: 'Income',
    data: incomeData,
    backgroundColor: incomeColor,
    borderColor: incomeColor,
    borderWidth: 1,
    tension: 0.1,
    fill: currentChartType === 'line' ? { target: 'origin', above: 'rgba(22, 163, 74, 0.1)' } : false,
  }, {
    label: 'Expense',
    data: expenseData,
    backgroundColor: expenseColor,
    borderColor: expenseColor,
    borderWidth: 1,
    tension: 0.1,
    fill: currentChartType === 'line' ? { target: 'origin', above: 'rgba(239, 68, 68, 0.1)' } : false,
  }];

  // --- Forecasting Logic ---
  if (showForecast && sortedMonths.length > 0) {
    const avgMonthlyIncome = incomeData.reduce((sum, val) => sum + val, 0) / sortedMonths.length;
    const avgMonthlyExpense = expenseData.reduce((sum, val) => sum + val, 0) / sortedMonths.length;

    const lastDate = new Date(sortedMonths[sortedMonths.length - 1] + '-01T00:00:00');
    for (let i = 1; i <= 6; i++) { // Forecast for the next 6 months
      const futureDate = new Date(lastDate);
      futureDate.setMonth(lastDate.getMonth() + i);
      labels.push(futureDate.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }));
    }

    // Add forecast data as new datasets with a distinct style
    const forecastIncomeData = new Array(incomeData.length).fill(null).concat(new Array(6).fill(avgMonthlyIncome));
    const forecastExpenseData = new Array(expenseData.length).fill(null).concat(new Array(6).fill(avgMonthlyExpense));

    datasets.push({ label: 'Income Forecast', data: forecastIncomeData, borderColor: incomeColor, borderDash: [5, 5], borderWidth: 2, tension: 0.1, type: 'line', pointRadius: 0 });
    datasets.push({ label: 'Expense Forecast', data: forecastExpenseData, borderColor: expenseColor, borderDash: [5, 5], borderWidth: 2, tension: 0.1, type: 'line', pointRadius: 0 });
  }

  expenseChart = new Chart(ctx, {
    type: currentChartType,
    data: {
      labels: labels,
      datasets: datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: textColor } },
        datalabels: { display: false } // Datalabels not needed for line chart
      },
      scales: {
        y: {
          ticks: { color: textColor },
          grid: { color: gridColor }
        },
        x: {
          ticks: { color: textColor },
          grid: { display: false }
        }
      }
    }
  });
}

function runWhatIfAnalysis() {
    const plannerIncome = parseFloat(document.getElementById('planner-income').value) || 0;
    const plannerExpense = parseFloat(document.getElementById('planner-expense').value) || 0;
    const plannerChartContainer = document.getElementById('planner-chart-container');

    if (plannerIncome === 0 && plannerExpense === 0) {
        plannerChartContainer.style.display = 'none';
        return;
    }

    plannerChartContainer.style.display = 'block';
    const ctx = document.getElementById('planner-chart').getContext('2d');
    const styles = getComputedStyle(document.documentElement);
    const textColor = styles.getPropertyValue('--text-primary').trim();
    const accentColor = styles.getPropertyValue('--accent-color').trim();
    const gridColor = 'rgba(123, 79, 75, 0.1)';

    if (plannerChart) {
        plannerChart.destroy();
    }

    const labels = [];
    const data = [];
    let currentBalance = allTransactions.reduce((bal, tx) => bal + (tx.type === 'income' ? Number(tx.amount) : -Number(tx.amount)), 0);
    const monthlyNet = plannerIncome - plannerExpense;

    const today = new Date();
    labels.push(today.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }));
    data.push(currentBalance);

    for (let i = 1; i <= 12; i++) { // Project for 12 months
        const futureDate = new Date(today);
        futureDate.setMonth(today.getMonth() + i);
        labels.push(futureDate.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }));
        currentBalance += monthlyNet;
        data.push(currentBalance);
    }

    plannerChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Projected Balance',
                data: data,
                borderColor: accentColor,
                backgroundColor: 'rgba(255, 140, 0, 0.1)',
                fill: true,
                tension: 0.1,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, datalabels: { display: false } },
            scales: {
                y: { ticks: { color: textColor }, grid: { color: gridColor } },
                x: { ticks: { color: textColor }, grid: { display: false } }
            }
        }
    });

    plannerChartContainer.scrollIntoView({ behavior: 'smooth' });
}

function startEdit(tx) {
  document.getElementById('tx-id').value = tx.id;
  document.getElementById('description').value = tx.description;
  document.getElementById('amount').value = tx.amount;
  document.getElementById('type').value = tx.type;
  document.getElementById('category').value = tx.category;
  document.getElementById('date').value = tx.date;

  document.querySelector('#tx-form button[type="submit"]').textContent = 'Update Transaction';
  document.getElementById('cancel-edit-btn').style.display = 'inline-block';
  document.querySelector('.form-card').scrollIntoView({ behavior: 'smooth' });

  // Trigger change event to update amount color
  document.getElementById('type').dispatchEvent(new Event('change'));
}

function resetForm() {
  const form = document.getElementById('tx-form');
  form.reset();
  document.getElementById('tx-id').value = '';
  form.querySelector('button[type="submit"]').textContent = 'Add Transaction';
  document.getElementById('cancel-edit-btn').style.display = 'none';
  document.getElementById('amount').classList.remove('income', 'expense');
  document.getElementById('date').value = new Date().toISOString().split('T')[0];
}

async function handleFormSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('tx-id').value;
  if (id) {
    await updateTx(id);
  } else {
    await addTx();
  }
  resetForm();
}

document.getElementById('clear-btn').addEventListener('click', async () => {
  if (confirm('Delete all transactions?')) {
    const res = await apiCall(`${API}?action=transactions`, 'DELETE');
    if (res.success) {
      initializeApp();
    }
  }
});

async function delTx(id) {
  const tr = document.querySelector(`tr[data-id='${id}']`);
  if (tr) {
    tr.style.animation = 'fadeOut 0.5s forwards';
    tr.addEventListener('animationend', async () => { // Wait for animation to finish
      const res = await apiCall(`${API}?action=transactions&id=${id}`, 'DELETE');
      if (res.success) {
        // Remove from local cache and DOM
        allTransactions = allTransactions.filter(tx => tx.id !== id);
        tr.remove();
        updateDisplay();
      }
    }, { once: true }); // Run listener only once
  }
}

document.getElementById('cancel-edit-btn').addEventListener('click', resetForm);

document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch(`${API}?action=logout`);
  window.location.href = 'login.html';
});


async function addTx() {
  const description = document.getElementById('description').value;
  const amount = parseFloat(document.getElementById('amount').value);
  const type = document.getElementById('type').value;
  const category = document.getElementById('category').value;
  const date = document.getElementById('date').value || new Date().toISOString().split('T')[0];
  const newTx = await apiCall(`${API}?action=transactions`, 'POST', { description, amount, type, category, date }); // API now returns the new transaction
  if (newTx && newTx.id) {
    allTransactions.push(newTx); // Add to the end of our cached array
    currentPage = 1; // Go to first page to see the new item
    updateDisplay();
    updateCategorySuggestions();
  }
}

async function updateTx(id) {
  const data = {
    description: document.getElementById('description').value,
    amount: parseFloat(document.getElementById('amount').value),
    type: document.getElementById('type').value,
    category: document.getElementById('category').value,
    date: document.getElementById('date').value
  };
  const updatedTx = await apiCall(`${API}?action=transactions&id=${id}`, 'PUT', data);
  if (updatedTx && updatedTx.id) {
    // Instead of full re-render, just update the data and UI
    const index = allTransactions.findIndex(tx => tx.id == updatedTx.id);
    if (index > -1) allTransactions[index] = updatedTx;
    // Re-sort, re-render list, and update summary from local data
    updateDisplay();
    updateCategorySuggestions();
  }
}

function exportToCSV() {
  // 1. Get the currently sorted and filtered data (without pagination)
  const sortedData = [...allTransactions].sort((a, b) => {
    switch (currentSort) {
      case 'date_desc': return new Date(b.date) - new Date(a.date);
      case 'amount_desc': return Number(b.amount) - Number(a.amount);
      case 'amount_asc': return Number(a.amount) - Number(b.amount);
      case 'date_asc': default: return new Date(a.date) - new Date(b.date);
    }
  });

  if (sortedData.length === 0) {
    alert("No transactions to export.");
    return;
  }

  // 2. Create CSV content
  const headers = ['ID', 'Date', 'Description', 'Category', 'Type', 'Amount'];
  const csvRows = [headers.join(',')];

  for (const tx of sortedData) { // Export all sorted data, ignoring pagination
    const values = [tx.id, tx.date, `"${tx.description.replace(/"/g, '""')}"`, tx.category, tx.type, tx.amount];
    csvRows.push(values.join(','));
  }

  const csvString = csvRows.join('\n');

  // 3. Create and trigger download
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.setAttribute('href', url);
  link.setAttribute('download', `fintrack_export_${new Date().toISOString().split('T')[0]}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// --- Event Listeners ---

// Filter buttons
document.querySelector('.filter-buttons').addEventListener('click', (e) => {
  if (e.target.tagName === 'BUTTON') {
    document.querySelectorAll('.filter-buttons .btn').forEach(btn => btn.classList.remove('active'));
    e.target.classList.add('active');
    currentPage = 1; // Reset to first page when filter changes
    currentFilter = e.target.dataset.filter;
    updateDisplay();
  }
});

document.getElementById('sort-by').addEventListener('change', (e) => {
  currentSort = e.target.value;
  currentPage = 1; // Reset to first page when sorting changes
  updateDisplay();
});

document.getElementById('search-input').addEventListener('input', (e) => {
  currentSearchTerm = e.target.value.toLowerCase().trim();
  currentPage = 1; // Reset to first page on search
  updateDisplay();
});

document.getElementById('date-from').addEventListener('change', (e) => {
    dateFrom = e.target.value;
    currentPage = 1;
    updateDisplay();
});
document.getElementById('date-to').addEventListener('change', (e) => {
    dateTo = e.target.value;
    currentPage = 1;
    updateDisplay();
});
document.getElementById('date-reset-btn').addEventListener('click', () => {
    document.getElementById('date-from').value = '';
    document.getElementById('date-to').value = '';
    dateFrom = '';
    dateTo = '';
    updateDisplay();
});

document.getElementById('description').addEventListener('input', (e) => {
  const description = e.target.value.toLowerCase();
  const categoryInput = document.getElementById('category');
  const typeSelect = document.getElementById('type');

  for (const category in categoryKeywords) {
    for (const keyword of categoryKeywords[category]) {
      if (description.includes(keyword)) {
        categoryInput.value = category;
        // If the category is 'Salary', automatically set type to 'Income'
        if (category === 'Salary') {
          typeSelect.value = 'income';
        } else {
          typeSelect.value = 'expense';
        }
        typeSelect.dispatchEvent(new Event('change')); // Trigger change to update amount color
        return; // Stop after finding the first match
      }
    }
  }
});

document.getElementById('chart-type').addEventListener('change', (e) => {
  currentChartType = e.target.value;
  renderChart(); // Re-render the chart with the new type
});

document.getElementById('forecast-toggle').addEventListener('change', (e) => {
  showForecast = e.target.checked;
  renderChart(); // Re-render the chart with or without the forecast
});

document.getElementById('planner-run-btn').addEventListener('click', runWhatIfAnalysis);

// Add a class to the amount input based on the selected transaction type
document.getElementById('type').addEventListener('change', (e) => {
  const amountInput = document.getElementById('amount');
  amountInput.classList.remove('income', 'expense');
  amountInput.classList.add(e.target.value);
});
document.getElementById('prev-page-btn').addEventListener('click', () => {
  if (currentPage > 1) {
    currentPage--;
    updateDisplay();
  }
});

document.getElementById('next-page-btn').addEventListener('click', () => {
  currentPage++;
  updateDisplay();
});

document.getElementById('export-csv-btn').addEventListener('click', exportToCSV);

document.getElementById('tx-list').addEventListener('change', (e) => {
  if (e.target.classList.contains('tx-select-checkbox')) {
    updateSelectedTotal();
  }
});

document.getElementById('select-all-tx').addEventListener('change', (e) => {
  const isChecked = e.target.checked;
  document.querySelectorAll('#tx-list .tx-select-checkbox').forEach(checkbox => {
    checkbox.checked = isChecked;
  });
  updateSelectedTotal();
});
document.getElementById('tx-form').addEventListener('submit', handleFormSubmit);
