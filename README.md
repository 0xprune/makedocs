# MAKEDOCS

<p align="center">
  Smart document workspace for PDF, Word, Excel, PowerPoint, images, and AI-assisted file tasks.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-black?style=flat-square" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-111827?style=flat-square" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-2563eb?style=flat-square" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Workspace-PDF%20%7C%20Office%20%7C%20AI-ef4444?style=flat-square" alt="PDF Office AI Workspace" />
</p>

<p align="center">
  Built for real document work: organize, convert, review, secure, and ask AI without bouncing between five different apps.
</p>

---

## 🚀 What is MAKEDOCS?

MAKEDOCS is a practical document workspace that helps turn messy day-to-day file tasks into a cleaner flow.

Instead of opening separate tools for:

- merging files
- converting Office documents
- compressing PDFs
- signing and watermarking
- summarizing or translating documents with AI

you do it all in one place.

It is designed to feel fast, straightforward, and helpful for real work, not like a noisy toolbox full of dead buttons.

## 🧭 Inside the workspace

MAKEDOCS is grouped into five core areas:

### 📁 Organize Files

- Merge File
- Split PDF
- Remove pages
- Extract pages
- Organize PDF
- Scan to PDF
- Compress File
- Repair PDF
- OCR PDF

### 🔄 Convert Files

- JPG to PDF
- Word to PDF
- PowerPoint to PDF
- Excel to PDF
- HTML to PDF
- PDF to JPG
- PDF to Word
- PDF to PowerPoint
- PDF to Excel
- PDF to PDF/A

### ✍️ Edit & Review

- Rotate PDF
- Add page numbers
- Add watermark
- Crop PDF
- Sign PDF
- Redact PDF `soon`
- Edit PDF `soon`

### 🔐 Secure Files

- Unlock PDF
- Protect PDF
- Sign PDF
- Compare PDF

### 🤖 AI Workspace

- AI Summarizer
- Translate File
- Compare PDF with AI support
- Follow-up document chat
- Quick actions
- Source citation

## ✨ Why this project feels useful

MAKEDOCS is not just a converter collection.

The goal is to make document work feel:

- faster to finish
- easier to review
- less repetitive
- more organized
- more human-friendly

That is why several tools are built with:

- preview before download
- compact setup flows
- AI chat for follow-up questions
- lightweight document review patterns

## 🖼️ Product snapshot

The current dashboard is built around a simple workspace layout:

- Organize Files
- Convert Files
- Edit & Review
- Secure Files
- AI Workspace

That keeps the app easier to scan than a giant flat list of utilities.

> Dashboard screenshot can be added here once the image is saved into the repository.

## 🛠️ Tech stack

### ⚙️ Frontend

- Next.js 16
- React 19
- TypeScript

### 📄 Document tooling

- `pdf-lib`
- `docx`
- `xlsx`
- `pptxgenjs`
- `sharp`
- `mammoth`

### 🧠 AI + extraction layer

- MiniMax API
- `pandoc`
- `pdftotext`
- `pdftohtml`
- `LibreOffice`

## ⚡ Local setup

### 1. Install dependencies

```bash
npm install
```

### 2. Start development server

```bash
npm run dev
```

Open:

```bash
http://localhost:3000
```

### 3. Production build

```bash
npm run build
```

## 🔐 Environment variables

Create `.env.local` for AI features:

```env
MINIMAX_API_KEY=your_key_here
MINIMAX_MODEL=MiniMax-M2.7
MINIMAX_FAST_MODEL=MiniMax-M2.7
```

## 🧩 Recommended system tools

Some features can still run without all of these, but the best results usually need:

- `LibreOffice`
- `pandoc`
- `pdftotext`
- `pdftohtml`
- `qpdf`
- `ghostscript`
- `tesseract`

## 📝 Notes

- `PDF to Word` works best for digital PDFs with selectable text.
- Complex visual layouts may still differ from the original file.
- `Word to PDF` is much cleaner when office conversion tools are available locally.
- AI export is built to stay compact and readable instead of decorative.

## 🗺️ Roadmap

- Redact PDF visual editor
- Edit PDF basics
- More preview-first workflows
- Better batch file flows
- Vercel frontend + VPS backend conversion split

## 🌍 Deployment direction

The most practical production setup for this project is:

- frontend on Vercel
- heavy conversion on a VPS

That keeps the UI easy to deploy while still allowing tools like `LibreOffice`, `pandoc`, `qpdf`, and related system packages to run properly.

## ❤️ Final note

MAKEDOCS is meant to reduce friction around document work.

Less tab-hopping. Less repetitive cleanup. Less guessing before download.

Just open the workspace, pick a tool, and keep moving.
