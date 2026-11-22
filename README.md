# Vio — WhatsApp CRM

Self-hostable CRM for WhatsApp built on Next.js and Supabase — shared inbox, contacts, sales pipelines, broadcasts, and no-code automations.

## Quick Start

### 1. Install Dependencies
```bash
npm install --omit=dev
```

### 2. Configure Environment
Copy `.env.example` to `.env.local` and add your Supabase and application keys:
```bash
cp .env.example .env.local
```

### 3. Run the Server
```bash
node server.js
```
The application will be available at [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Tech Stack
- **Framework:** Next.js (Standalone Runtime)
- **Database & Auth:** Supabase
- **Styling:** Tailwind CSS
