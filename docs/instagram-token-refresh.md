# Instagramトークンの自動更新

## しくみ
- Instagramの長期トークンは60日で切れる。期限内で発行から24時間以上たっていれば、`refresh_access_token` で新しい60日トークンに替えられる。
- 毎日 3:17（日本時間、`vercel.json` の `crons` で UTC 18:17）に `/api/instagram-refresh` が動く。残りが50日を切っていたら更新し、新しいトークンと期限を Vercel の Edge Config（Global Config）の `instagram_token` に保存する。だいたい10日ごとに更新され、失敗しても期限まで毎日やり直す。
- 環境変数は実行中に書き換えられないため、更新後のトークンは Edge Config に置く。`/api/instagram` は Edge Config のトークンを優先し、読めないときは環境変数 `INSTAGRAM_ACCESS_TOKEN` を使う。
- `INSTAGRAM_ACCESS_TOKEN` を新しいトークンに差し替えると、古い系統の保存トークンは自動で無視される（保存時に環境変数トークンの指紋を記録している）。
- トークンやトークン入りURLはログにも応答にも出さない。

## 必要な環境変数（Production）
| 名前 | 中身 | 用意のしかた |
|---|---|---|
| `INSTAGRAM_ACCESS_TOKEN` | Instagramの長期トークン（初回の種） | 下の「初回トークンの発行」 |
| `EDGE_CONFIG` | Edge Configの接続文字列 | Storage で Edge Config を作りプロジェクトに接続すると自動で入る |
| `VERCEL_API_TOKEN` | Edge Configへ書き込むためのVercelトークン | Account Settings → Tokens で作成（スコープは OFFICE K's projects） |
| `VERCEL_TEAM_ID` | `team_nfHmjHmJzzixQOKtejsJoK3F` | そのまま入力 |
| `CRON_SECRET` | 16文字以上のランダム文字列 | Vercelが定期実行時に `Authorization: Bearer` で送る |

## 初回トークンの発行（期限切れのトークンは更新できないため、一度だけ手作業）
1. パソコンのブラウザで developers.facebook.com を開き、アプリを作った Facebook アカウントでログインする。
2. 「マイアプリ」から使っているアプリを開く。
3. 左メニューの「Instagram」→「Instagram APIセットアップ（Instagramログイン）」を開く。
4. 「アクセストークンを生成する」の欄で @yamatonoie の「トークンを生成」を押す。Instagramのログイン画面が出たら @yamatonoie でログインして許可する。
   - アカウントが一覧にない場合は「アカウントを追加」から @yamatonoie を追加する（Instagramアプリ側で招待の承認が必要なことがある：プロフィール → 設定 → ウェブサイトのアクセス許可 → テスター招待）。
5. 表示されたトークンをコピーし、Vercel のプロジェクト yamato-final → Settings → Environment Variables の `INSTAGRAM_ACCESS_TOKEN` に貼って保存する。
6. 再デプロイすると反映される。以後は自動更新に任せる。

## 確認
- Vercel のプロジェクト → Settings → Cron Jobs で `/api/instagram-refresh` の「Run」を押すと、すぐに一度実行できる。ログに `instagram_token_refresh {"refreshed":true,...}` が出れば成功。
- 発行から24時間以内は更新できないため、初日は `refresh` 段階の失敗が出ることがある。翌日以降の実行で成功する。
