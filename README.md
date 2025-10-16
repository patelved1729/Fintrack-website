# FINTRACK — Financial Tracker

FINTRACK is a simple, clean, and modern web application for tracking personal income and expenses. It provides a clear overview of your financial health with an easy-to-use interface and visual data analysis.

## Features

- **Add Transactions**: Quickly add income or expense records with details like description, amount, category, and date.
- **Edit & Delete**: Easily correct or remove any transaction.
- **Financial Summary**: See your total income, total expenses, and current balance at a glance.
- **Expense Analysis**: A dynamic pie chart visualizes your spending by category, showing percentages for better insights.
- **Animated Interface**: Smooth animations for adding/deleting transactions and loading data provide a great user experience.
- **Responsive Design**: The interface is designed to work on both desktop and mobile devices.

## Tech Stack

- **Frontend**:
  - HTML5
  - CSS3 (with CSS Variables for theming)
  - JavaScript (ES6+)
  - [Chart.js](https://www.chartjs.org/) for data visualization.
  - [chartjs-plugin-datalabels](https://chartjs-plugin-datalabels.netlify.app/) for chart percentages.

- **Backend**:
  - PHP
  - MySQL

## Setup and Installation

To run this project locally, you will need a local server environment like [XAMPP](https://www.apachefriends.org/index.html) or WAMP.

1.  **Clone the Repository**:
    Place the project files inside your local server's web directory (e.g., `c:/xampp/htdocs/fintrack`).

2.  **Database Setup**:
    -   Open a database management tool like phpMyAdmin.
    -   Create a new database named `finance_db`.
    -   Import the `database/database.sql` file into the `finance_db` database. This will create the necessary `transactions` table.

3.  **Database Connection**:
    -   Verify that the database credentials in `db.php` match your local MySQL setup (the default is usually correct for XAMPP).

4.  **Run the Application**:
    -   Start your Apache and MySQL services from the XAMPP control panel.
    -   Open your web browser and navigate to `http://localhost/fintrack/` (or the folder name you used).

---

*This project is for demonstration purposes.*