import { chromium } from 'playwright';
import { Client } from '@notionhq/client';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

const notion = new Client({ auth: process.env.NOTION_API_KEY });
const isDryRun = process.argv.includes('--dry-run');

// Configuration
const config = {
  twitter: {
    username: process.env.TWITTER_USERNAME,
    password: process.env.TWITTER_PASSWORD,
  },
  notion: {
    databaseId: process.env.NOTION_DATABASE_ID,
  },
  browser: {
    headless: process.env.HEADLESS === 'true',
    slowMo: parseInt(process.env.SLOW_MO || '0'),
  },
};

async function scrapeTwitterBookmarks() {
  console.log('🚀 Starting Twitter bookmark scraper...');
  
  const browser = await chromium.launch({
    headless: config.browser.headless,
    slowMo: config.browser.slowMo,
  });
  
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  });
  
  const page = await context.newPage();
  
  try {
    // Step 1: Login to Twitter
    console.log('📱 Logging into Twitter/X...');
    await page.goto('https://twitter.com/i/flow/login', { waitUntil: 'networkidle' });
    
    // Enter username
    await page.fill('input[autocomplete="username"]', config.twitter.username);
    await page.click('button:has-text("Next")');
    await page.waitForTimeout(2000);
    
    // Enter password
    await page.fill('input[name="password"]', config.twitter.password);
    await page.click('button[data-testid="LoginForm_Login_Button"]');
    await page.waitForNavigation({ waitUntil: 'networkidle' });
    
    console.log('✅ Logged in successfully');
    
    // Step 2: Navigate to bookmarks
    console.log('🔖 Navigating to bookmarks...');
    await page.goto('https://twitter.com/i/bookmarks', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);
    
    // Step 3: Scroll and collect bookmarks
    console.log('📜 Scrolling to load all bookmarks...');
    const bookmarks = [];
    let previousHeight = 0;
    let scrollAttempts = 0;
    const maxScrolls = 50; // Limit to prevent infinite loops
    
    while (scrollAttempts < maxScrolls) {
      // Scrape current visible tweets
      const tweets = await page.$$('article[data-testid="tweet"]');
      
      for (const tweet of tweets) {
        try {
          const tweetData = await extractTweetData(page, tweet);
          
          // Avoid duplicates
          if (!bookmarks.find(b => b.url === tweetData.url)) {
            bookmarks.push(tweetData);
            console.log(`  📌 Found: ${tweetData.text.substring(0, 50)}...`);
          }
        } catch (err) {
          console.log('  ⚠️  Skipped malformed tweet');
        }
      }
      
      // Scroll down
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(2000);
      
      const newHeight = await page.evaluate(() => document.body.scrollHeight);
      if (newHeight === previousHeight) {
        console.log('📍 Reached end of bookmarks');
        break;
      }
      
      previousHeight = newHeight;
      scrollAttempts++;
    }
    
    console.log(`\n✅ Scraped ${bookmarks.length} bookmarks`);
    
    // Save to file for inspection
    fs.writeFileSync('bookmarks.json', JSON.stringify(bookmarks, null, 2));
    console.log('💾 Saved to bookmarks.json');
    
    // Step 4: Upload to Notion
    if (!isDryRun) {
      console.log('\n📤 Uploading to Notion...');
      await uploadToNotion(bookmarks);
    } else {
      console.log('\n🧪 Dry run mode - skipping Notion upload');
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    await page.screenshot({ path: 'error-screenshot.png' });
    console.log('📸 Screenshot saved to error-screenshot.png');
  } finally {
    await browser.close();
  }
}

async function extractTweetData(page, tweetElement) {
  // Extract tweet URL
  const link = await tweetElement.$('a[href*="/status/"]');
  const url = link ? await link.getAttribute('href') : null;
  const fullUrl = url ? `https://twitter.com${url}` : null;
  
  // Extract author
  const authorElement = await tweetElement.$('[data-testid="User-Name"]');
  const authorText = authorElement ? await authorElement.innerText() : 'Unknown';
  const author = authorText.split('\n')[0]; // Get name only
  
  // Extract tweet text
  const textElement = await tweetElement.$('[data-testid="tweetText"]');
  const text = textElement ? await textElement.innerText() : '';
  
  // Extract timestamp
  const timeElement = await tweetElement.$('time');
  const timestamp = timeElement ? await timeElement.getAttribute('datetime') : new Date().toISOString();
  
  // Extract media (if any)
  const images = await tweetElement.$$('img[src*="pbs.twimg.com/media"]');
  const mediaUrls = await Promise.all(
    images.map(img => img.getAttribute('src'))
  );
  
  return {
    url: fullUrl,
    author,
    text,
    timestamp,
    mediaUrls: mediaUrls.filter(Boolean),
    scrapedAt: new Date().toISOString(),
  };
}

async function uploadToNotion(bookmarks) {
  let uploaded = 0;
  let skipped = 0;
  
  for (const bookmark of bookmarks) {
    try {
      // Check if already exists
      const existing = await notion.databases.query({
        database_id: config.notion.databaseId,
        filter: {
          property: 'URL',
          url: {
            equals: bookmark.url,
          },
        },
      });
      
      if (existing.results.length > 0) {
        skipped++;
        continue;
      }
      
      // Create new page
      await notion.pages.create({
        parent: { database_id: config.notion.databaseId },
        properties: {
          'Title': {
            title: [
              {
                text: {
                  content: bookmark.text.substring(0, 100) || 'Untitled',
                },
              },
            ],
          },
          'URL': {
            url: bookmark.url,
          },
          'Author': {
            rich_text: [
              {
                text: {
                  content: bookmark.author,
                },
              },
            ],
          },
          'Tweet Text': {
            rich_text: [
              {
                text: {
                  content: bookmark.text.substring(0, 2000), // Notion limit
                },
              },
            ],
          },
          'Date': {
            date: {
              start: bookmark.timestamp,
            },
          },
          'Scraped At': {
            date: {
              start: bookmark.scrapedAt,
            },
          },
        },
      });
      
      uploaded++;
      console.log(`  ✅ Uploaded: ${bookmark.text.substring(0, 50)}...`);
      
      // Rate limiting
      await new Promise(resolve => setTimeout(resolve, 300));
      
    } catch (err) {
      console.error(`  ❌ Failed to upload: ${err.message}`);
    }
  }
  
  console.log(`\n📊 Results: ${uploaded} uploaded, ${skipped} skipped (duplicates)`);
}

// Run the scraper
scrapeTwitterBookmarks().catch(console.error);
