# Railway UAT deployment

Use a dedicated Railway project and a fresh PostgreSQL service. Keep test data separate from production.

1. Connect GitHub repository service-desk-intraedge/MARS, branch gpms-uat. Set the app root to /gpms-app and the Railway config file to /gpms-app/railway.toml (repository-relative). Use the Dockerfile without a start command override.
2. Add one app volume at /app/uploads and use one replica. The entrypoint sets ownership on the mounted directory before switching to the node user. Keep the database private.
3. Set the following app variables in Railway before first startup. Use Reference Variable to select the database connection. Do not commit secrets.

| Variable | Value |
| --- | --- |
| DATABASE_URL | ${{Postgres.DATABASE_URL}} if the service is named Postgres |
| JWT_SECRET | A unique random secret with at least 32 random bytes |
| ADMIN_EMAIL | First administrator's email |
| ADMIN_PASSWORD | Unique password with 16+ characters, including a letter and digit, at most 72 UTF-8 bytes |

4. Generate an HTTPS domain targeting the app port (4000 by default). Railway supplies RAILWAY_PUBLIC_DOMAIN. Redeploy after assigning the domain. Set APP_URL explicitly for a custom domain. CORS_ORIGIN defaults to that origin. The image sets NODE_ENV=production and honors PORT.
5. On Railway the server migrates the database, then initializes reference data and a single admin only if users is empty. No demo accounts are created. After login, remove ADMIN_EMAIL and ADMIN_PASSWORD together and redeploy. Existing installations skip initialization. Changing these variables cannot reset a password.
6. Verify /api/health, login after redeploy, role permissions, gate approval and an attachment download after another deploy. Create separate tester accounts. Back up both database and uploads before further releases. A mounted volume can cause downtime during redeploys.

SMTP is optional. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM if the plan supports outbound SMTP. Without SMTP, email delivery and emailed reset links are unavailable. Leave AI provider credentials unset unless outbound analytics data is approved.

For local checks run npm ci in backend and frontend, npm run build in frontend, then npm test in backend. Set FRONTEND_DIST to the absolute frontend/dist path to include static serving in the deployment test. Build the image from gpms-app with docker build -t gpms-uat . and test it against a disposable database before client handover.
