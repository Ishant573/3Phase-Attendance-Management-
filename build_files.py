import os
import subprocess
import sys

print("=== Vercel Build Script Starting ===")

if 'VERCEL' in os.environ:
    missing_variables = []
    if not (os.environ.get('SECRET_KEY') or os.environ.get('DJANGO_SECRET_KEY')):
        missing_variables.append('SECRET_KEY')
    if not os.environ.get('DATABASE_URL'):
        missing_variables.append('DATABASE_URL')
    if missing_variables:
        names = ', '.join(missing_variables)
        raise SystemExit(f"Missing required Vercel environment variable(s): {names}")

print("Collecting static files...")
subprocess.run(
    [sys.executable, "manage.py", "collectstatic", "--noinput", "--clear"],
    check=True,
)
print("Static files collected successfully.")

if os.environ.get("DATABASE_URL"):
    print("Applying database migrations...")
    subprocess.run([sys.executable, "manage.py", "migrate", "--noinput"], check=True)
    print("Database migrations applied successfully.")
else:
    print("No DATABASE_URL set. Skipping database migrations for local SQLite development.")

print("=== Vercel Build Script Finished ===")
