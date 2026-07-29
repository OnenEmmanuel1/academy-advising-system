# AdvisePro — Online Academic Advising System

AdvisePro is a production-ready, full-stack Academic Advising System designed for the Computer Science Department of the University of Cross River State (UNICROSS). 

It implements a robust three-tier architecture (MySQL Database → Node.js/Express.js Engine → EJS Templates) with comprehensive rules validating course prerequisites, credits limits, login lockout, and graduation eligibility checks.

---

## 🔑 Default Credentials

All seed accounts share the same default password: **`Password@1`**

| Role | Email | Name / Notes |
| :--- | :--- | :--- |
| **Administrator** | `admin@unicross.edu.ng` | Dr. Emeka Okafor |
| **Advisor** | `ngozi.adeyemi@unicross.edu.ng` | Prof. Ngozi Adeyemi |
| **Advisor** | `chukwuma.eze@unicross.edu.ng` | Dr. Chukwuma Eze |
| **Student (400L)** | `amara.obi@student.unicross.edu.ng` | Amara Obi (Eligible for graduation: 112 CU, 3.75 CGPA) |
| **Student (300L)** | `ifeanyi.nwosu@student.unicross.edu.ng` | Ifeanyi Nwosu (72 CU, 2.90 CGPA) |
| **Student (200L)** | `blessing.adesanya@student.unicross.edu.ng` | Blessing Adesanya (39 CU, 3.40 CGPA) |
| **Student (300L)** | `tunde.fashola@student.unicross.edu.ng` | Tunde Fashola (On probation: 60 CU, 1.35 CGPA, 1 fail) |
| **Student (100L)** | `kemi.balogun@student.unicross.edu.ng` | Kemi Balogun (6 CU, 3.50 CGPA) |

---

## 🚀 Quick Setup & Installation

### Option A: Run via Docker Compose (Recommended)
This will set up both the MySQL database and the Node.js application, automatically running database initialization (`schema.sql` and `seed.sql`) and health check procedures.

1. Ensure Docker Desktop is installed and running on your system.
2. In the project directory, run:
   ```bash
   docker-compose up --build
   ```
3. Open your browser and navigate to: `http://localhost:3000`

---

### Option B: Manual Local Setup
1. **Initialize Database**:
   - Install MySQL Server on your system.
   - Run the script located in `database/schema.sql` to initialize the database structure.
   - Run the script located in `database/seed.sql` to seed default test data.

2. **Install Node.js dependencies**:
   Ensure you have Node.js (version 18 or above) installed.
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Copy `.env.example` into a new file called `.env` and fill out your local credentials:
   ```env
   DB_HOST=localhost
   DB_USER=advisepro_user
   DB_PASSWORD=AdvisePro_Secure_2024!
   DB_NAME=advisepro_db
   PORT=3000
   ```

4. **Start Web Server**:
   ```bash
   npm start
   ```
   Open your browser and navigate to: `http://localhost:3000`

---

## 📂 Project Architecture

```
├── app.js                        # Express web server entry
├── package.json                  # Dependencies configuration
├── Dockerfile                    # Containerization setup
├── docker-compose.yml            # Docker orchestration configuration
├── config/
│   └── db.js                     # Database Connection Pool (mysql2)
├── database/
│   ├── schema.sql                # Normalized MySQL Tables
│   └── seed.sql                  # Initial Academic Records
├── engine/
│   └── advsEngine.js             # Core Engine (GPA, Prereqs & Graduation Audit)
├── middleware/
│   ├── auth.js                   # Session verification guards
│   └── lockout.js                # Lockout logic for failed attempts
├── routes/
│   ├── api/                      # Separated JSON API endpoints
│   │   ├── auth.js
│   │   ├── courses.js
│   │   ├── enrollment.js
│   │   ├── advising.js
│   │   ├── audit.js
│   │   ├── reports.js
│   │   ├── users.js
│   │   └── policies.js
│   └── pages/                    # Web-page rendering endpoints
│       ├── auth.js
│       ├── student.js
│       ├── advisor.js
│       └── admin.js
└── views/                        # EJS HTML Template Views
    ├── partials/                 # Header, Sidebar & Footers
    ├── auth/                     # Sign In screen
    ├── student/                  # Student portal screens
    ├── advisor/                  # Academic Advisor dashboards
    └── admin/                    # System Admin dashboards
```
