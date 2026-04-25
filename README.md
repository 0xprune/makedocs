# MAKEDOCS

Practical document tools for PDF, Word, Excel, PowerPoint, images, and AI-assisted workflows.

MAKEDOCS dibuat buat bantu kerja dokumen sehari-hari jadi lebih cepat, lebih rapi, dan lebih gampang dicek sebelum file diunduh atau dibagikan.

## ✨ Highlights

- PDF tools yang kepakai sehari-hari
- Convert file lintas format dalam satu workspace
- AI tools buat ringkas, translate, compare, dan tanya jawab isi dokumen
- Signature, watermark, crop, rotate, numbering, dan tools edit praktis lain
- Preview di beberapa workflow penting supaya hasil bisa dicek dulu

## 🧰 Main Features

### 📁 Organize Files

- Merge File
- Split PDF
- Remove pages
- Extract pages
- Organize PDF
- Scan to PDF

### 🔄 Convert Files

- PDF to Word
- Word to PDF
- PDF to Excel
- PDF to PowerPoint
- PDF to JPG
- JPG to PDF
- Excel to PDF
- PowerPoint to PDF
- HTML to PDF

### ✍️ Edit & Review

- Sign PDF
- Add watermark
- Rotate PDF
- Crop PDF
- Add page numbers

### 🔐 Secure Files

- Protect PDF
- Unlock PDF
- Repair PDF
- OCR PDF

### 🤖 AI Workspace

- AI Summarizer
- Translate File
- Compare PDF
- Quick actions
- Document chat
- Source citation

## 💡 Why this project exists

MAKEDOCS bukan dibuat buat jadi kumpulan menu yang bikin capek. Tujuannya simpel:

- bikin kerja dokumen terasa lebih ringan
- kasih workflow yang lebih jelas
- bantu cek hasil sebelum download
- bikin tools yang sering dipakai ada dalam satu tempat

## 🖼️ Product Preview

Dashboard sekarang sudah dibagi ke beberapa area kerja:

- Organize Files
- Convert Files
- Edit & Review
- Secure Files
- AI Workspace

Jadi user tinggal masuk ke kategori yang paling relevan, bukan nyari tool satu-satu dari halaman yang penuh noise.

> Screenshot dashboard bisa langsung aku masukin ke README begitu Screen Recording permission di macOS sudah diaktifkan.

## 🛠️ Tech Stack

- Next.js 16
- React
- TypeScript
- `pdf-lib`
- `docx`
- `xlsx`
- `pptxgenjs`
- `sharp`
- `mammoth`
- `pandoc`
- `pdftotext`
- `pdftohtml`
- `LibreOffice`
- MiniMax API

## 🚀 Local Development

### 1. Install dependencies

```bash
npm install
```

### 2. Run the app

```bash
npm run dev
```

Open:

```bash
http://localhost:3000
```

### 3. Build production

```bash
npm run build
```

## 🔐 Environment Variables

Buat `.env.local` kalau mau pakai AI tools:

```env
MINIMAX_API_KEY=your_key_here
MINIMAX_MODEL=MiniMax-M2.7
MINIMAX_FAST_MODEL=MiniMax-M2.7
```

## ⚙️ Recommended System Tools

Beberapa fitur tetap bisa jalan tanpa semuanya, tapi hasil terbaik biasanya butuh:

- `LibreOffice`
- `pandoc`
- `pdftotext`
- `pdftohtml`
- `qpdf`
- `ghostscript`
- `tesseract`

## 📝 Notes

- `PDF to Word` paling bagus untuk PDF digital yang teksnya selectable
- PDF hasil scan atau layout yang rumit masih bisa beda dari file asli
- `Word to PDF` lebih rapi kalau engine office tersedia
- AI export sekarang diarahkan ke format yang lebih ringkas dan profesional

## 🌱 Roadmap

- Redact PDF
- Edit PDF
- Preview lebih banyak tools sebelum download
- Batch workflow yang lebih luas
- Vercel frontend + VPS backend conversion

## 📦 GitHub Repo Suggestion

Kalau mau upload ke GitHub, saran paling clean menurutku:

```text
makedocs
```

Alternatif lain:

- `makedocs-tools`
- `makedocs-workspace`
- `makedocs-app`

Suggested GitHub description:

```text
Document tools workspace for PDF, Word, Excel, PowerPoint, images, and AI-assisted file tasks.
```

## 🌍 Deploy Direction

Untuk next tahap, setup yang paling masuk akal:

- frontend di Vercel
- heavy conversion di VPS

Karena beberapa workflow dokumen lebih stabil kalau engine sistem seperti LibreOffice, pandoc, qpdf, dan tool sejenis tersedia penuh.

## ❤️ Closing

MAKEDOCS dibuat buat bantu kerja dokumen jadi lebih cepat, lebih jelas, dan lebih nyaman dipakai.
