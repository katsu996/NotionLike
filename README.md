# Notion Clone

Notion に似たドキュメント作成アプリです。ログイン・共同編集は不要で、データはブラウザの **LocalStorage** に自動保存されます。

## 機能

- **ブロックエディタ** — 段落、見出し（H1/H2/H3）、箇条書き、番号付きリスト、To-do、引用、コールアウト、コード、区切り線
- **スラッシュコマンド** — `/` でブロックタイプを選択
- **ページ管理** — サイドバーでページの追加・削除・名前変更・ネスト（サブページ）
- **テーマ** — ライト / ダーク切替
- **エクスポート / インポート** — JSON バックアップ
- **レスポンシブ** — Web・スマートフォン両対応

## 技術スタック

- [Next.js 15](https://nextjs.org/)（Static Export）
- React 19 + TypeScript
- Tailwind CSS
- LocalStorage

## ローカル開発

Node.js 26.15.1 と pnpm 12.30.0 を使用します。mise を使う場合は `mise install` で両方を導入できます。

```bash
pnpm install --frozen-lockfile
pnpm run dev
```

http://localhost:3000 で開けます。

### コード品質

- `pnpm lint`: Oxlint（Next.js、React Hooks、アクセシビリティの既存ルールを移行）
- `pnpm format` / `pnpm format:check`: Oxfmt
- `pnpm type-check`: TypeScript
- `pnpm check`: lint・format・型チェック

Oxlint 未実装の Next.js の内部遷移チェックと React の非推奨 API チェックのみ、対応する公式 ESLint 互換プラグインを Oxlint 内で実行します（ESLint CLI と eslint-config-next は削除済み。プラグインの peer 依存は残ります）。React の JSX import 判定は新しい JSX transform、React Compiler の config/gating は Oxlint の固定設定に対応します。既存の Hooks 依存配列警告は無効化していません。ブラウザテストは静的出力を `/NotionLike/` に配信して `pnpm test:browser` で実行できます。

## GitHub Pages へのデプロイ

1. リポジトリの **Settings → Pages → Build and deployment** で **GitHub Actions** を選択
2. `main` ブランチへ push すると `.github/workflows/deploy.yml` が自動デプロイします
3. 公開 URL: `https://<username>.github.io/NotionLike/`

> `next.config.ts` の `basePath` はリポジトリ名 `NotionLike` に合わせています。リポジトリ名を変更した場合は `basePath` も更新してください。

## 使い方

| 操作                       | 説明                     |
| -------------------------- | ------------------------ |
| `Enter`                    | 新しいブロックを追加     |
| `Backspace`（空ブロック）  | ブロックを削除           |
| `/`                        | スラッシュメニューを表示 |
| ページアイコンをクリック   | アイコンを変更           |
| サイドバー「+ 新規ページ」 | ページを追加             |

## ライセンス

MIT
