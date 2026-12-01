# MongoDB Atlas setup for Tathastu Jyotishalaya

Vercel's filesystem is ephemeral. Configure MongoDB Atlas so prescriptions and admin configuration persist across deployments and serverless instances.

1. Create a free MongoDB Atlas cluster at https://www.mongodb.com/atlas.
2. Create a database user and password in **Database Access**.
3. Add network access for your Vercel deployment (for initial setup, `0.0.0.0/0` is the usual Atlas option for serverless deployments; use strong database credentials).
4. In **Database → Connect → Drivers**, copy the connection string.
5. In Vercel → Project → Settings → Environment Variables, add:

```env
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@YOUR-CLUSTER.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB=tathastu_prescriptions
ADMIN_USERNAME=admin
ADMIN_PASSWORD=choose-a-long-unique-password
ADMIN_SECRET=use-a-long-random-secret
```

URL-encode special characters in the MongoDB username/password. After saving variables, redeploy the project.

## Data layout

The application uses the `content` collection in the `tathastu_prescriptions` database. It stores prescription consultations and the admin-configured pad collections. Use a separate database from any other client.

## Security

Never commit `.env.local` or expose MongoDB credentials in browser code. Do not enable `MONGODB_TLS_INSECURE` in production. Set a unique strong admin password and random `ADMIN_SECRET` before sharing the URL with the client.
