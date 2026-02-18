# Twitter to Notion Bookmark Sync 🔖

Automatically scrape your Twitter/X bookmarks and save them to Notion using Playwright browser automation.

## Features

- 🤖 **Automated scraping** using Playwright (no Twitter API needed)
- 📦 **Bulk export** - scrapes all visible bookmarks
- 🔄 **Duplicate detection** - won't re-add existing bookmarks
- 💾 **Local backup** - saves to `bookmarks.json`
- 🧪 **Dry run mode** - test without uploading to Notion

## Setup

### 1. Install Dependencies

```bash
npm install
npx playwright install chromium
```

### 2. Create Notion Integration

1. Go to https://www.notion.so/my-integrations
2. Click **+ New integration**
3. Name: "Twitter Bookmarks"
4. Select workspace → Submit
5. Copy the **Internal Integration Token** (starts with `secret_`)

### 3. Create Notion Database

1. Create a new Notion page
2. Add a **database** (table view)
3. Add these properties:
   - **Title** (Title type) - default
   - **URL** (URL type)
   - **Author** (Text type)
   - **Tweet Text** (Text type)
   - **Date** (Date type)
   - **Scraped At** (Date type)
4. Click **Share** → Add your integration
5. Copy the database ID from URL:
   ```
   https://notion.so/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx?v=...
                  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ (this part)
   ```

### 4. Configure Environment

```bash
cp .env.example .env
nano .env
```

Fill in your credentials:

```bash
TWITTER_USERNAME=rafa_maker
TWITTER_PASSWORD=your_twitter_password
NOTION_API_KEY=secret_xxxxxxxxxxxxxxxxxxxxxxxxxxxxx
NOTION_DATABASE_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
HEADLESS=true
SLOW_MO=0
```

## Usage

### Test (Dry Run)

Scrapes bookmarks without uploading to Notion:

```bash
npm run test
```

This will:
- Login to Twitter
- Scrape all bookmarks
- Save to `bookmarks.json`
- Skip Notion upload

### Full Run

Scrapes and uploads to Notion:

```bash
npm start
```

### Automate with Cron

Run daily at 3 AM:

```bash
crontab -e
```

Add:

```cron
0 3 * * * cd /root/.openclaw/workspace/twitter-to-notion && npm start >> logs.txt 2>&1
```

## Troubleshooting

### Login fails

- Check username/password
- Try with `HEADLESS=false` to see browser
- Twitter might require 2FA - add manual wait

### Missing bookmarks

- Increase `maxScrolls` in `index.js` (default: 50)
- Slow down with `SLOW_MO=100`

### Notion upload fails

- Verify database properties match exactly
- Check integration has access to database
- Test API key with Notion's API playground

## Architecture

1. **Playwright** - Headless Chrome automation
2. **Scraping logic** - Scrolls through bookmarks, extracts data
3. **Notion API** - Uploads via official SDK
4. **Duplicate detection** - Queries Notion before inserting

## License

MIT - Use freely, modify as needed.
