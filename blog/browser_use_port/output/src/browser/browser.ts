import { BrowserConfig, BrowserContextConfig } from './views';
import { BrowserContext } from './context';
import { chromium, Browser as PlaywrightBrowser, Playwright } from 'playwright';

/**
 * Playwright browser on steroids - TypeScript port of the Python version.
 * 
 * This is persistent browser factory that can spawn multiple browser contexts.
 * It is recommended to use only one instance of Browser per your application.
 */
export class Browser {
  public config: BrowserConfig;
  private playwright: Playwright | null = null;
  private playwrightBrowser: PlaywrightBrowser | null = null;

  constructor(config?: BrowserConfig) {
    console.debug('🌎 Initializing new browser');
    this.config = config || {
      headless: false,
      disableSecurity: false,
      extraBrowserArgs: [],
      keepAlive: false,
      newContextConfig: {},
    };
  }

  /**
   * Create a browser context
   */
  async newContext(config?: BrowserContextConfig): Promise<BrowserContext> {
    const mergedConfig = {
      ...this.config.newContextConfig,
      ...config,
    };
    return new BrowserContext(this, mergedConfig);
  }

  /**
   * Get a browser context
   */
  async getPlaywrightBrowser(): Promise<PlaywrightBrowser> {
    if (this.playwrightBrowser === null) {
      return await this.init();
    }
    return this.playwrightBrowser;
  }

  /**
   * Initialize the browser session
   */
  private async init(): Promise<PlaywrightBrowser> {
    const { chromium } = await import('playwright');
    
    if (this.config.headless) {
      console.warn('⚠️ Headless mode is not recommended. Many sites will detect and block all headless browsers.');
    }

    const browser = await this.setupBrowser();
    this.playwrightBrowser = browser;
    return this.playwrightBrowser;
  }

  /**
   * Sets up and returns a Playwright Browser instance
   */
  private async setupBrowser(): Promise<PlaywrightBrowser> {
    try {
      // Default screen size for headless mode
      const screenSize = this.config.headless 
        ? { width: 1920, height: 1080 }
        : { width: 1280, height: 720 };

      const args = [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        `--window-size=${screenSize.width},${screenSize.height}`,
        ...(this.config.disableSecurity ? [
          '--disable-web-security',
          '--disable-site-isolation-trials',
        ] : []),
        ...this.config.extraBrowserArgs,
      ];

      const browser = await chromium.launch({
        headless: this.config.headless,
        args,
      });

      return browser;
    } catch (error) {
      console.error(`Failed to initialize Playwright browser: ${error}`);
      throw error;
    }
  }

  /**
   * Close the browser instance
   */
  async close(): Promise<void> {
    if (this.config.keepAlive) {
      return;
    }

    try {
      if (this.playwrightBrowser) {
        await this.playwrightBrowser.close();
        this.playwrightBrowser = null;
      }
    } catch (error) {
      if (!String(error).includes('OpenAI error')) {
        console.debug(`Failed to close browser properly: ${error}`);
      }
    }
  }

  /**
   * Cleanup when object is destroyed
   */
  async cleanup(): Promise<void> {
    try {
      await this.close();
    } catch (error) {
      console.debug(`Failed to cleanup browser: ${error}`);
    }
  }
}