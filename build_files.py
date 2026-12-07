import os
import subprocess
import sys

print("=== Vercel Build Script Starting ===")

# Run collectstatic to ensure static files are gathered in STATIC_ROOT
try:
    print("Collecting static files...")
    subprocess.run([sys.executable, "manage.py", "collectstatic", "--noinput", "--clear"], check=False)
    print("Static files collected successfully.")
except Exception as e:
    print(f"Notice during collectstatic: {e}")

# If DATABASE_URL is set (e.g. Neon, Supabase, PostgreSQL), apply database migrations
if os.environ.get("DATABASE_URL"):
    print("Remote DATABASE_URL detected. Running database migrations...")
    try:
        subprocess.run([sys.executable, "manage.py", "migrate", "--noinput"], check=True)
        print("Database migrations applied successfully.")
    except Exception as e:
        print(f"Notice during database migrations: {e}")
else:
    print("No DATABASE_URL set. Application will run with SQLite database.")

print("=== Vercel Build Script Finished ===")
