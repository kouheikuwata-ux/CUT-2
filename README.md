# 🎬 VideoQualityCutter

動画の不要部分（ブレ・雑音）を自動検出・削除するWebアプリ

![Next.js](https://img.shields.io/badge/Next.js-14-black)
![Vercel](https://img.shields.io/badge/Vercel-Deploy-blue)
![License](https://img.shields.io/badge/License-MIT-green)

## ✨ 特徴

- 🌐 **ブラウザ完結** - サーバーに動画を送信しません
- ⚡ **高速分析** - Canvas APIによるリアルタイム解析
- 🎯 **自動判定** - ブレ検知で品質を自動評価
- 📦 **即ダウンロード** - FFmpeg.wasmで動画を処理

## 🚀 Vercelへのデプロイ（3ステップ）

### Step 1: GitHubにリポジトリ作成

1. [github.com/new](https://github.com/new) にアクセス
2. Repository name: `video-quality-cutter`
3. **Create repository** をクリック

### Step 2: ファイルをアップロード

「uploading an existing file」をクリックして、以下のファイル・フォルダをすべてドラッグ&ドロップ：

```
video-quality-cutter/
├── pages/
│   ├── _app.js
│   └── index.js
├── lib/
│   └── videoAnalyzer.js
├── styles/
│   └── globals.css
├── public/
├── .gitignore
├── jsconfig.json
├── next.config.js
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── vercel.json
└── README.md
```

**Commit changes** をクリック

### Step 3: Vercelでデプロイ

1. [vercel.com/new](https://vercel.com/new) にアクセス
2. **Import Git Repository** でGitHubを連携
3. 作成したリポジトリ `video-quality-cutter` を選択
4. **Deploy** をクリック

✅ **完了！** 数分でURLが発行されます

---

## 💻 ローカル開発

```bash
# 依存パッケージインストール
npm install

# 開発サーバー起動
npm run dev

# ブラウザで開く
open http://localhost:3000
```

## 🛠 技術スタック

| 技術 | 用途 |
|------|------|
| Next.js 14 | フレームワーク |
| Tailwind CSS | スタイリング |
| FFmpeg.wasm | 動画処理（ブラウザ内） |
| Canvas API | フレーム分析 |

## 📊 分析アルゴリズム

### ブレ検知
- **ラプラシアン分散法** - エッジの鮮明さを測定
- **Sobel風エッジ検出** - 高周波成分を分析

### 判定基準
| スコア | 判定 |
|--------|------|
| 60-100 | ✅ 保持 |
| 35-59 | ⚠️ 要確認 |
| 0-34 | ❌ 削除 |

## 📁 ファイル構成

```
├── pages/
│   ├── _app.js          # アプリラッパー
│   └── index.js         # メインページ
├── lib/
│   └── videoAnalyzer.js # 分析エンジン
├── styles/
│   └── globals.css      # グローバルスタイル
├── next.config.js       # Next.js設定
├── vercel.json          # Vercel設定（CORS）
└── package.json         # 依存パッケージ
```

## ⚠️ 注意事項

- **ブラウザ要件**: Chrome/Edge/Firefox最新版推奨
- **動画サイズ**: 大きな動画はメモリを消費します（500MB以下推奨）
- **処理時間**: 動画の長さに比例します

## 📝 ライセンス

MIT License

---

Made with ❤️ for video creators
