from flask import Flask, render_template, request, jsonify, session, redirect, url_for, send_from_directory
import sqlite3
import os
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
app.secret_key = "change-this-secret-key"
DB_PATH = "codequest.db"


@app.route("/assets/<path:filename>")
def assets(filename):
    return send_from_directory("assets", filename)


LEVELS = [
    {
        "id": 1,
        "title": "The Variables Cave",
        "desc": "Learn Python variables & types. Defeat: Goblin of Confusion.",
        "enemy": {"name": "Goblin of Confusion", "hp": 100},
        "rewards": {"xp": 60, "coins": 20, "skill": "Variable Sight"},
        "challenges": [
            {
                "id": "MCQ1",
                "type": "mcq",
                "title": "MCQ: Valid variable name?",
                "prompt": "Which is a valid Python variable name?",
                "options": ["2name", "user-name", "_score", "class"],
                "answerIndex": 2,
                "xp": 20,
                "coins": 6,
            },
            {
                "id": "OUT1",
                "type": "predict",
                "title": "Predict Output",
                "prompt": "What is the output?\n\nx = 5\ny = '5'\nprint(x == int(y))",
                "answer": "True",
                "xp": 20,
                "coins": 7,
            },
            {
                "id": "RUN1",
                "type": "run",
                "title": "Mini Code Check",
                "prompt": "Write code that prints: Hello CodeQuest",
                "starter": 'print("Hello CodeQuest")',
                "expected_output": "Hello CodeQuest",
                "xp": 20,
                "coins": 7,
            },
        ],
    },
    {
        "id": 2,
        "title": "Loop Forest",
        "desc": "Loops & counters. Defeat: The Infinite Slime.",
        "enemy": {"name": "The Infinite Slime", "hp": 140},
        "rewards": {"xp": 80, "coins": 30, "skill": "Iteration Strike"},
        "challenges": [
            {
                "id": "MCQ1",
                "type": "mcq",
                "title": "MCQ: for-loop",
                "prompt": "Which loop runs exactly 5 times?",
                "options": [
                    "for i in range(1, 6)",
                    "for i in range(0, 5)",
                    "for i in range(5)",
                    "All of these",
                ],
                "answerIndex": 3,
                "xp": 25,
                "coins": 9,
            },
            {
                "id": "OUT1",
                "type": "predict",
                "title": "Predict Output",
                "prompt": "What is the output?\n\ns = 0\nfor i in range(1, 5):\n    s += i\nprint(s)",
                "answer": "10",
                "xp": 25,
                "coins": 10,
            },
            {
                "id": "RUN1",
                "type": "run",
                "title": "Mini Code Check",
                "prompt": "Write a loop that prints numbers 1 to 3 (each on new line).",
                "starter": 'for i in range(1, 4):\n    print(i)',
                "expected_output": "1\n2\n3",
                "xp": 25,
                "coins": 11,
            },
            {
                "id": "RUN2",
                "type": "run",
                "title": "Mini Code Check",
                "prompt": "Create a list [2,4,6] and print its length.",
                "starter": "arr = [2, 4, 6]\nprint(len(arr))",
                "expected_output": "3",
                "xp": 5,
                "coins": 0,
            },
        ],
    },
    {
        "id": 3,
        "title": "Functions Keep",
        "desc": "Functions & return values. Defeat: The Null Wraith.",
        "enemy": {"name": "The Null Wraith", "hp": 170},
        "rewards": {"xp": 110, "coins": 45, "skill": "Return Rune"},
        "challenges": [
            {
                "id": "MCQ1",
                "type": "mcq",
                "title": "MCQ: return",
                "prompt": "What does return do inside a function?",
                "options": [
                    "Prints output",
                    "Stops function and sends value back",
                    "Creates a loop",
                    "Declares a variable",
                ],
                "answerIndex": 1,
                "xp": 30,
                "coins": 12,
            },
            {
                "id": "OUT1",
                "type": "predict",
                "title": "Predict Output",
                "prompt": "What is the output?\n\ndef add(a, b):\n    return a + b\n\nprint(add(2, 3))",
                "answer": "5",
                "xp": 35,
                "coins": 15,
            },
            {
                "id": "RUN1",
                "type": "run",
                "title": "Mini Code Check",
                "prompt": "Write a function square(n) that returns n*n, then print square(4).",
                "starter": "def square(n):\n    return n * n\n\nprint(square(4))",
                "expected_output": "16",
                "xp": 45,
                "coins": 18,
            },
        ],
    },
]


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT,
            password_hash TEXT NOT NULL
        )
        """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS progress (
            user_id INTEGER PRIMARY KEY,
            xp INTEGER DEFAULT 0,
            coins INTEGER DEFAULT 0,
            power INTEGER DEFAULT 50,
            unlocked_level INTEGER DEFAULT 1,
            completed TEXT DEFAULT '',
            daily_challenge_done TEXT DEFAULT '',
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
        """
    )

    conn.commit()
    conn.close()


def get_user_by_email(email):
    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    conn.close()
    return user


def get_user_progress(user_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM progress WHERE user_id = ?", (user_id,)).fetchone()
    conn.close()

    if not row:
        return {
            "xp": 0,
            "coins": 0,
            "power": 50,
            "unlocked_level": 1,
            "completed": [],
            "daily_challenge_done": "",
        }

    completed = row["completed"].split(",") if row["completed"] else []
    daily_done = row["daily_challenge_done"] if "daily_challenge_done" in row.keys() else ""
    
    return {
        "xp": row["xp"],
        "coins": row["coins"],
        "power": row["power"],
        "unlocked_level": row["unlocked_level"],
        "completed": completed,
        "daily_challenge_done": daily_done,
    }


def save_user_progress(user_id, progress):
    conn = get_db()
    completed_str = ",".join(progress.get("completed", []))
    daily_done = progress.get("daily_challenge_done", "")

    existing = conn.execute("SELECT user_id FROM progress WHERE user_id = ?", (user_id,)).fetchone()
    if existing:
        conn.execute(
            """
            UPDATE progress
            SET xp = ?, coins = ?, power = ?, unlocked_level = ?, completed = ?, daily_challenge_done = ?
            WHERE user_id = ?
            """,
            (
                progress["xp"],
                progress["coins"],
                progress["power"],
                progress["unlocked_level"],
                completed_str,
                daily_done,
                user_id,
            ),
        )
    else:
        conn.execute(
            """
            INSERT INTO progress (user_id, xp, coins, power, unlocked_level, completed, daily_challenge_done)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                progress["xp"],
                progress["coins"],
                progress["power"],
                progress["unlocked_level"],
                completed_str,
                daily_done,
            ),
        )

    conn.commit()
    conn.close()


def current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None

    conn = get_db()
    user = conn.execute("SELECT id, name, email, phone FROM users WHERE id = ?", (user_id,)).fetchone()
    conn.close()
    return user


def guest_progress():
    if "guest_progress" not in session:
        session["guest_progress"] = {
            "xp": 0,
            "coins": 0,
            "power": 50,
            "unlocked_level": 1,
            "completed": [],
        }
    return session["guest_progress"]


@app.route("/")
def landing():
    return render_template("landing.html")


@app.route("/game")
def index():
    return render_template("index.html")

    
@app.route("/knowledge")
def knowledge():
    return render_template("knowledge.html")


@app.route("/api/game-data")
def api_game_data():
    user = current_user()
    if user:
        progress = get_user_progress(user["id"])
        profile = {
            "name": user["name"],
            "email": user["email"],
            "phone": user["phone"] or "",
        }
        return jsonify(
            {
                "is_guest": False,
                "profile": profile,
                "progress": progress,
                "levels": LEVELS,
            }
        )

    return jsonify(
        {
            "is_guest": True,
            "profile": {"name": "Guest", "email": "", "phone": ""},
            "progress": guest_progress(),
            "levels": LEVELS,
        }
    )


@app.route("/api/bootstrap")
def api_bootstrap():
    user = current_user()
    if user:
        progress = get_user_progress(user["id"])
        return jsonify(
            {
                "user": {
                    "logged_in": True,
                    "profile": {
                        "name": user["name"],
                        "email": user["email"],
                        "phone": user["phone"] or "",
                    },
                    "xp": progress["xp"],
                    "coins": progress["coins"],
                    "power": progress["power"],
                    "unlocked_level": progress["unlocked_level"],
                    "completed": progress["completed"],
                    "daily_challenge_done": progress.get("daily_challenge_done", ""),
                },
                "levels": LEVELS,
            }
        )

    return jsonify(
        {
            "user": {
                "logged_in": False,
                "profile": {"name": "Guest", "email": "", "phone": ""},
                "xp": 0,
                "coins": 0,
                "power": 50,
                "unlocked_level": 1,
                "completed": [],
                "daily_challenge_done": "",
            },
            "levels": LEVELS,
        }
    )


@app.route("/api/register", methods=["POST"])
def api_register():
    data = request.get_json()
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = (data.get("password") or "").strip()

    if not name or not email or not password:
        return jsonify({"ok": False, "message": "Missing required fields."}), 400

    if len(password) < 6:
        return jsonify({"ok": False, "message": "Password must be at least 6 characters."}), 400

    if get_user_by_email(email):
        return jsonify({"ok": False, "message": "Email already registered."}), 400

    conn = get_db()
    cur = conn.cursor()
    cur.execute(
        "INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)",
        (name, email, phone, generate_password_hash(password)),
    )
    user_id = cur.lastrowid

    cur.execute(
        "INSERT INTO progress (user_id, xp, coins, power, unlocked_level, completed) VALUES (?, ?, ?, ?, ?, ?)",
        (user_id, 0, 0, 50, 1, ""),
    )

    conn.commit()
    conn.close()

    session["user_id"] = user_id

    return jsonify({"ok": True, "message": "Account created and logged in."})


@app.route("/api/login", methods=["POST"])
def api_login():
    data = request.get_json()
    email = (data.get("email") or "").strip().lower()
    password = (data.get("password") or "").strip()

    user = get_user_by_email(email)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"ok": False, "message": "Invalid email or password."}), 400

    session["user_id"] = user["id"]
    return jsonify({"ok": True, "message": "Logged in successfully."})


@app.route("/api/logout", methods=["POST"])
def api_logout():
    session.pop("user_id", None)
    return jsonify({"ok": True, "message": "Logged out."})


@app.route("/api/reset-password", methods=["POST"])
def api_reset_password():
    data = request.get_json()
    email = (data.get("email") or "").strip().lower()

    if not email:
        return jsonify({"ok": False, "message": "Email is required."}), 400

    user = get_user_by_email(email)
    if not user:
        return jsonify({"ok": False, "message": "Email not found."}), 404

    return jsonify(
        {
            "ok": True,
            "message": "Demo mode: password reset link would be sent here.",
        }
    )


@app.route("/api/profile", methods=["POST"])
def api_profile():
    user = current_user()
    if not user:
        return jsonify({"ok": False, "message": "Login required."}), 401

    data = request.get_json()
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()

    if not name:
        return jsonify({"ok": False, "message": "Name is required."}), 400

    conn = get_db()
    conn.execute(
        "UPDATE users SET name = ?, phone = ? WHERE id = ?",
        (name, phone, user["id"]),
    )
    conn.commit()
    conn.close()

    return jsonify({"ok": True, "message": "Profile updated."})


@app.route("/api/save-progress", methods=["POST"])
def api_save_progress():
    data = request.get_json()
    progress = data.get("progress", {})

    user = current_user()
    if user:
        save_user_progress(user["id"], progress)
        return jsonify({"ok": True, "message": "Progress saved."})

    # guest: force level 1 only
    progress["unlocked_level"] = 1
    completed = [c for c in progress.get("completed", []) if c.startswith("L1:")]
    progress["completed"] = completed
    session["guest_progress"] = progress
    session.modified = True

    return jsonify({"ok": True, "message": "Guest progress saved in session."})


@app.route("/api/leaderboard")
def api_leaderboard():
    conn = get_db()
    rows = conn.execute(
        """
        SELECT u.name, p.xp, p.coins, p.unlocked_level
        FROM progress p
        JOIN users u ON u.id = p.user_id
        ORDER BY p.xp DESC, p.coins DESC
        LIMIT 10
        """
    ).fetchall()
    conn.close()

    data = [
        {
            "name": row["name"],
            "xp": row["xp"],
            "coins": row["coins"],
            "level": row["unlocked_level"],
        }
        for row in rows
    ]
    return jsonify(data)


if __name__ == "__main__":
    init_db()
    app.run(debug=True)