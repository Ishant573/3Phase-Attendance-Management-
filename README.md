# 3Phase Attendance Management

## Deploy on Vercel's free Hobby plan

Vercel Functions use temporary storage, so production deployments require a
persistent PostgreSQL database. A free Neon PostgreSQL database can be used
for small projects; provider usage limits apply.

1. Import this repository into Vercel and select the free Hobby plan.
2. Create a PostgreSQL database with a provider such as [Neon](https://neon.tech/).
   Use its pooled connection string when available.
3. In Vercel Project Settings → Environment Variables, set these for every
   deployment environment you use (Production and Preview):
   - `DATABASE_URL`: the provider's pooled PostgreSQL connection string.
     Include `sslmode=require` if the provider requires it.
   - `SECRET_KEY`: generate a new Django secret locally with
     `python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"`
     and paste it into Vercel. Do not commit the value.
4. Redeploy. The build collects static files and applies migrations. It fails
   with an explicit error if a required variable or build command is missing.
5. Create the first admin account using `python manage.py createsuperuser`
   with `DATABASE_URL` set to the same database.

SQLite remains available for local development. It is intentionally rejected
on Vercel because serverless function storage is not persistent.
