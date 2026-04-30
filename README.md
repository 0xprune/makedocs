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

| Tool | What it does | Status |
| --- | --- | --- |
| Merge File | Gabungkan PDF atau DOCX ke satu dokumen akhir. | Ready |
| Split PDF | Pecah semua halaman PDF jadi file terpisah. | Ready |
| Remove pages | Buang halaman yang tidak dibutuhkan. | Ready |
| Extract pages | Ambil halaman tertentu ke file baru. | Ready |
| Organize PDF | Atur ulang urutan halaman secara manual. | Ready |
| Scan to PDF | Jadikan hasil scan atau foto ke PDF. | Ready |
| Compress File | Kecilkan ukuran PDF, Office, dan gambar. | Ready |
| Repair PDF | Rebuild PDF bermasalah agar lebih aman dipakai lagi. | Ready |
| OCR PDF | Bikin PDF scan lebih searchable. | Ready |

### 🔄 Convert Files

| Tool | What it does | Status |
| --- | --- | --- |
| JPG to PDF | Gabungkan gambar jadi satu PDF. | Ready |
| Word to PDF | Ubah DOCX ke PDF. | Ready |
| PowerPoint to PDF | Ubah slide ke PDF. | Ready |
| Excel to PDF | Ubah spreadsheet ke PDF. | Ready |
| HTML to PDF | Render file HTML lokal ke PDF. | Ready |
| PDF to JPG | Ubah setiap halaman PDF jadi gambar. | Ready |
| PDF to Word | Ambil isi teks PDF digital ke DOCX. | Ready |
| PDF to PowerPoint | Konversi PDF ke slide PowerPoint. | Ready |
| PDF to Excel | Ekstrak tabel PDF ke spreadsheet. | Ready |
| PDF to PDF/A | Ubah PDF ke mode arsip PDF/A. | Ready |

### ✍️ Edit & Review

| Tool | What it does | Status |
| --- | --- | --- |
| Rotate PDF | Putar semua halaman PDF. | Ready |
| Add page numbers | Tambahkan nomor halaman otomatis. | Ready |
| Add watermark | Tambahkan watermark dengan pengaturan posisi, warna, opacity, dan sudut. | Ready |
| Crop PDF | Potong margin atau area luar PDF. | Ready |
| Sign PDF | Tambahkan tanda tangan dengan preview posisi. | Ready |
| Redact PDF | Tutup area sensitif di PDF. | Soon |
| Edit PDF | Edit isi PDF secara lebih bebas. | Soon |

### 🔐 Secure Files

| Tool | What it does | Status |
| --- | --- | --- |
| Unlock PDF | Buka proteksi PDF dengan password. | Ready |
| Protect PDF | Tambahkan password ke PDF. | Ready |
| Sign PDF | Tambahkan alur tanda tangan dokumen. | Ready |
| Compare PDF | Bandingkan dua PDF dan lihat perbedaannya. | Ready |

### 🤖 AI Workspace

| Tool | What it does | Status |
| --- | --- | --- |
| AI Summarizer | Ringkas isi dokumen jadi lebih cepat dibaca. | Ready |
| Translate File | Terjemahkan isi dokumen ke bahasa lain. | Ready |
| Compare PDF with AI | Bandingkan dokumen dan bantu jelaskan perubahannya. | Ready |
| Follow-up document chat | Tanya lanjutan soal isi file yang sama. | Ready |
| Quick actions | Ambil poin penting, rapikan, atau ubah gaya jawaban lebih cepat. | Ready |
| Source citation | Tunjukkan sumber halaman atau potongan yang dipakai AI. | Ready |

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

### 1. Clone from GitHub

```bash
git clone https://github.com/0xprune/makedocs.git
cd makedocs
```

### 2. Install dependencies

```bash
npm install
```

### 3. Start development server

```bash
npm run dev
```

Open:

```bash
http://localhost:3000
```

### 4. Production build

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
