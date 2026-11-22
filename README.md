# Prep404 Admin Studio

The administrative studio and question banking platform for **Prep404 • Failure Not Found**.

## Features
- **Question Bank Studio**: Search, edit, inspect, and approve admission test questions with KaTeX mathematical typography.
- **University Blueprint Engine**: Track admission patterns and exam blueprints for BRACU, NSU, IBA, BUP, and leading private universities.
- **Live Model Test Manager**: Create, schedule, and publish live admission tests with automated negative marking and time windows.
- **Candidate Exam Simulator**: Test the candidate exam view directly (`/m/:slug`).
- **Telemetry & Quality Hub**: Monitor question report submissions and learner performance.

## Tech Stack
- **Framework**: Next.js 15 (App Router, React 19)
- **Styling**: Tailwind CSS v3/v4, Radix UI Primitives, Lucide Icons
- **Language**: TypeScript

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Variables
Copy `.env.local.example` to `.env.local`:
```bash
cp .env.local.example .env.local
```
Fill in your Supabase connection URL, Service Role Key, and Fastify Server endpoint (`http://localhost:4040`).

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:3001](http://localhost:3001) in your browser.
