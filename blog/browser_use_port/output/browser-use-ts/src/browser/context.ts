import { z } from 'zod';
import { Browser as PlaywrightBrowser, BrowserContext as PlaywrightBrowserContext, Page, ElementHandle, FrameLocator } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { URL } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { timeExecutionAsyncWrapper } from '../utils';
import { BrowserError, BrowserState, TabInfo, URLNotAllowedError } from './views';
import { DomService } from '../dom/service';
import { DOMElementNode, SelectorMap } from '../dom/views';

// Logger interface - will be replaced with actual logger when available
interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warning(message: string): void;
  error(message: string): void;
}

const logger: Logger = {
  debug: (message: string) => console.debug(message),
  info: (message: string) => console.info(message),
  warning: (message: string) => console.warn(message),
  error: (message: string) => console.error(message),
};

const BROWSER_NAVBAR_HEIGHT: Record<string, number> = {
  windows: 85,
  darwin: 80,
  linux: 90,
};

const getBrowserNavbarHeight = (): number => {
  const platform = os.platform();
  return BROWSER_NAVBAR_HEIGHT[platform] || 85;
};

// Zod schemas for configuration validation
export const BrowserContextWindowSizeSchema = z.object({
  width: z.number(),
  height: z.number(),
});

export const BrowserContextConfigSchema = z.object({
  cookiesFile: z.string().optional(),
  minimumWaitPageLoadTime: z.number().default(0.25),
  waitForNetworkIdlePageLoadTime: z.number().default(0.5),
  maximumWaitPageLoadTime: z.number().default(5),
  waitBetweenActions: z.number().default(0.5),
  disableSecurity: z.boolean().default(false),
  browserWindowSize: BrowserContextWindowSizeSchema.default({ width: 1280, height: 1100 }),
  noViewport: z.boolean().optional(),
  saveRecordingPath: z.string().optional(),
  saveDownloadsPath: z.string().optional(),
  saveHarPath: z.string().optional(),
  tracePath: z.string().optional(),
  locale: z.string().optional(),
  userAgent: z.string().optional(),
  highlightElements: z.boolean().default(true),
  viewportExpansion: z.number().default(0),
  allowedDomains: z.array(z.string()).optional(),
  includeDynamicAttributes: z.boolean().default(true),
  httpCredentials: z.record(z.string()).optional(),
  keepAlive: z.boolean().default(false),
  isMobile: z.boolean().optional(),
  hasTouch: z.boolean().optional(),
  geolocation: z.record(z.any()).optional(),
  permissions: z.array(z.string()).optional(),
  timezoneId: z.string().optional(),
  forceNewContext: z.boolean().default(false),
});

// TypeScript types
export type BrowserContextWindowSize = z.infer<typeof BrowserContextWindowSizeSchema>;
export type BrowserContextConfig = z.infer<typeof BrowserContextConfigSchema>;

export interface CachedStateClickableElementsHashes {
  url: string;
  hashes: Set<string>;
}

export class BrowserSession {
  activeTab?: Page;
  context: PlaywrightBrowserContext;
  cachedState?: BrowserState;
  cachedStateClickableElementsHashes?: CachedStateClickableElementsHashes;

  constructor(
    context: PlaywrightBrowserContext,
    cachedState?: BrowserState
  ) {
    this.context = context;
    this.cachedState = cachedState;
    this.addInitScript();
  }

  private addInitScript(): void {
    const initScript = `
      (() => {
        if (!window.getEventListeners) {
          window.getEventListeners = function (node) {
            return node.__listeners || {};
          };

          // Save the original addEventListener
          const originalAddEventListener = Element.prototype.addEventListener;

          const eventProxy = {
            addEventListener: function (type, listener, options = {}) {
              // Initialize __listeners if not exists
              const defaultOptions = { once: false, passive: false, capture: false };
              if(typeof options === 'boolean') {
                options = { capture: options };
              }
              options = { ...defaultOptions, ...options };
              if (!this.__listeners) {
                this.__listeners = {};
              }

              // Initialize array for this event type if not exists
              if (!this.__listeners[type]) {
                this.__listeners[type] = [];
              }

              // Add the listener to __listeners
              this.__listeners[type].push({
                listener: listener,
                type: type,
                ...options
              });

              // Call original addEventListener using the saved reference
              return originalAddEventListener.call(this, type, listener, options);
            }
          };

          Element.prototype.addEventListener = eventProxy.addEventListener;
        }
      })()
    `;

    this.context.addInitScript(initScript);
  }
}

export interface BrowserContextState {
  targetId?: string;
}

// Forward declaration for Browser interface
export interface Browser {
  config: any;
  getPlaywrightBrowser(): Promise<PlaywrightBrowser>;
}

export class BrowserContext {
  contextId: string;
  config: BrowserContextConfig;
  browser: Browser;
  state: BrowserContextState;
  session?: BrowserSession;
  activeTab?: Page;
  private pageEventHandler?: (page: Page) => Promise<void>;

  constructor(
    browser: Browser,
    config?: Partial<BrowserContextConfig>,
    state?: BrowserContextState
  ) {
    this.contextId = uuidv4();
    this.config = BrowserContextConfigSchema.parse({
      ...browser.config,
      ...config,
    });
    this.browser = browser;
    this.state = state || {};
  }

  async initialize(): Promise<this> {
    await this.initializeSession();
    return this;
  }

  async close(): Promise<void> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.closeImpl.bind(this),
      '--close'
    );
    return wrappedMethod();
  }

  private async closeImpl(): Promise<void> {
    try {
      if (!this.session) {
        return;
      }

      // Remove page event listeners
      if (this.pageEventHandler && this.session.context) {
        try {
          this.session.context.removeListener('page', this.pageEventHandler);
        } catch (error) {
          logger.debug(`Failed to remove page listener: ${error}`);
        }
        this.pageEventHandler = undefined;
      }

      await this.saveCookies();

      if (this.config.tracePath) {
        try {
          await this.session.context.tracing.stop({
            path: path.join(this.config.tracePath, `${this.contextId}.zip`),
          });
        } catch (error) {
          logger.debug(`Failed to stop tracing: ${error}`);
        }
      }

      if (!this.config.keepAlive) {
        logger.debug('Closing browser context');
        try {
          await this.session.context.close();
        } catch (error) {
          logger.debug(`Failed to close context: ${error}`);
        }
      }
    } finally {
      this.activeTab = undefined;
      this.session = undefined;
      this.pageEventHandler = undefined;
    }
  }

  private async initializeSession(): Promise<BrowserSession> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.initializeSessionImpl.bind(this),
      '--initialize_session'
    );
    return wrappedMethod();
  }

  private async initializeSessionImpl(): Promise<BrowserSession> {
    logger.debug(`Initializing new browser context with id: ${this.contextId}`);

    const playwrightBrowser = await this.browser.getPlaywrightBrowser();
    const context = await this.createContext(playwrightBrowser);

    // Get or create a page to use
    const pages = context.pages();
    this.session = new BrowserSession(context);

    let activePage: Page | undefined;

    // Use existing page or create new one
    if (pages.length > 0 && pages[0].url() && 
        !pages[0].url().startsWith('chrome://') && 
        !pages[0].url().startsWith('chrome-extension://')) {
      activePage = pages[0];
      logger.debug(`Using existing page: ${activePage.url()}`);
    } else {
      activePage = await context.newPage();
      await activePage.goto('about:blank');
      logger.debug(`Created new page: ${activePage.url()}`);
    }

    // Bring page to front
    logger.debug(`Bringing tab to front: ${activePage.url()}`);
    await activePage.bringToFront();
    await activePage.waitForLoadState('load');

    // Set viewport size
    try {
      await activePage.setViewportSize(this.config.browserWindowSize);
      logger.debug(
        `Set viewport size to ${this.config.browserWindowSize.width}x${this.config.browserWindowSize.height}`
      );
    } catch (error) {
      logger.debug(`Failed to set viewport size: ${error}`);
    }

    this.activeTab = activePage;
    this.addNewPageListener(context);

    return this.session;
  }

  private addNewPageListener(context: PlaywrightBrowserContext): void {
    const onPage = async (page: Page): Promise<void> => {
      await page.waitForLoadState();
      logger.debug(`New page opened: ${page.url()}`);

      if (!page.url().startsWith('chrome-extension://') && 
          !page.url().startsWith('chrome://')) {
        this.activeTab = page;
      }

      if (this.session) {
        this.state.targetId = undefined;
      }
    };

    this.pageEventHandler = onPage;
    context.on('page', onPage);
  }

  async getSession(): Promise<BrowserSession> {
    if (!this.session) {
      try {
        return await this.initializeSession();
      } catch (error) {
        logger.error(`Failed to create new browser session: ${error}`);
        throw error;
      }
    }
    return this.session;
  }

  async getCurrentPage(): Promise<Page> {
    const session = await this.getSession();
    if (!this.activeTab) {
      throw new BrowserError('No active tab available');
    }
    return this.activeTab;
  }

  async getState(): Promise<BrowserState> {
    const page = await this.getCurrentPage();
    const session = await this.getSession();
    
    // Get basic page information
    const url = page.url();
    const title = await page.title().catch(() => '');
    console.log('[DEBUG] BrowserContext.getState() - URL:', url, 'Title:', title);
    
    // Get tabs information
    const tabs: TabInfo[] = [];
    if (session.context) {
      const pages = session.context.pages();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        try {
          tabs.push({
            pageId: i,
            url: p.url(),
            title: await p.title().catch(() => ''),
          });
        } catch (error) {
          // Skip pages that can't be accessed
        }
      }
    }
    console.log('[DEBUG] BrowserContext.getState() - Tabs:', tabs.length);

    // Use the DomService to get actual DOM elements
    const domService = new DomService(page);
    let domData;
    
    try {
      domData = await domService.getClickableElements(
        this.config.highlightElements,
        -1,
        this.config.viewportExpansion
      );
      console.log('[DEBUG] BrowserContext.getState() - DOM elements found:', domData.elementTree ? 'YES' : 'NO');
      console.log('[DEBUG] BrowserContext.getState() - SelectorMap size:', Object.keys(domData.selectorMap || {}).length);
      console.log('[DEBUG] BrowserContext.getState() - ElementTree type:', typeof domData.elementTree);
      
      if (domData.elementTree) {
        console.log('[DEBUG] BrowserContext.getState() - ElementTree children:', domData.elementTree.children?.length || 0);
      }
    } catch (error) {
      console.error('[DEBUG] BrowserContext.getState() - DOM service error:', error);
      domData = {
        elementTree: [],
        selectorMap: {},
      };
    }

    const state = {
      elements: domData.elementTree ? [domData.elementTree] : [],
      selectorMap: domData.selectorMap || {},
      interactiveElements: Object.values(domData.selectorMap || {}),
      url,
      title,
      tabs,
      pixelsAbove: 0,
      pixelsBelow: 0,
      browserErrors: [],
    };

    console.log('[DEBUG] BrowserContext.getState() - Final state structure:', {
      elementsCount: state.elements.length,
      selectorMapSize: Object.keys(state.selectorMap).length,
      interactiveElementsCount: state.interactiveElements.length,
      url: state.url,
      title: state.title,
      tabsCount: state.tabs.length
    });

    return state;
  }

  private async createContext(browser: PlaywrightBrowser): Promise<PlaywrightBrowserContext> {
    const contexts = browser.contexts();
    
    if (contexts.length > 0 && !this.config.forceNewContext) {
      const context = contexts[0];
      // Set viewport for existing pages
      for (const page of context.pages()) {
        await this.setViewportSizeForPage(page);
      }
      return context;
    }

    const contextOptions: any = {
      javaScriptEnabled: true,
      viewport: this.config.browserWindowSize,
      noViewport: this.config.noViewport ?? true,
    };

    if (this.config.userAgent) {
      contextOptions.userAgent = this.config.userAgent;
    }

    if (this.config.disableSecurity) {
      contextOptions.bypassCSP = true;
      contextOptions.ignoreHTTPSErrors = true;
    }

    if (this.config.saveRecordingPath) {
      contextOptions.recordVideo = {
        dir: this.config.saveRecordingPath,
        size: this.config.browserWindowSize,
      };
    }

    if (this.config.saveHarPath) {
      contextOptions.recordHar = { path: this.config.saveHarPath };
    }

    if (this.config.locale) {
      contextOptions.locale = this.config.locale;
    }

    if (this.config.httpCredentials) {
      contextOptions.httpCredentials = this.config.httpCredentials;
    }

    if (this.config.isMobile !== undefined) {
      contextOptions.isMobile = this.config.isMobile;
    }

    if (this.config.hasTouch !== undefined) {
      contextOptions.hasTouch = this.config.hasTouch;
    }

    if (this.config.geolocation) {
      contextOptions.geolocation = this.config.geolocation;
    }

    if (this.config.permissions) {
      contextOptions.permissions = this.config.permissions;
    }

    if (this.config.timezoneId) {
      contextOptions.timezoneId = this.config.timezoneId;
    }

    const context = await browser.newContext(contextOptions);

    if (this.config.tracePath) {
      await context.tracing.start({
        screenshots: true,
        snapshots: true,
        sources: true,
      });
    }

    // Load cookies if they exist
    await this.loadCookies(context);

    // Add anti-detection scripts
    await this.addAntiDetectionScripts(context);

    return context;
  }

  private async setViewportSizeForPage(page: Page): Promise<void> {
    try {
      await page.setViewportSize(this.config.browserWindowSize);
    } catch (error) {
      logger.debug(`Failed to set viewport size for page: ${error}`);
    }
  }

  private async loadCookies(context: PlaywrightBrowserContext): Promise<void> {
    if (!this.config.cookiesFile) {
      return;
    }

    try {
      const cookiesData = await fs.readFile(this.config.cookiesFile, 'utf-8');
      const cookies = JSON.parse(cookiesData);

      // Validate and fix cookie sameSite values
      const validSameSiteValues = ['Strict', 'Lax', 'None'];
      for (const cookie of cookies) {
        if (cookie.sameSite && !validSameSiteValues.includes(cookie.sameSite)) {
          logger.warning(
            `Fixed invalid sameSite value '${cookie.sameSite}' to 'None' for cookie ${cookie.name}`
          );
          cookie.sameSite = 'None';
        }
      }

      logger.info(`Loaded ${cookies.length} cookies from ${this.config.cookiesFile}`);
      await context.addCookies(cookies);
    } catch (error) {
      if (error instanceof SyntaxError) {
        logger.error(`Failed to parse cookies file: ${error}`);
      } else {
        // File doesn't exist - that's fine
        logger.debug(`Cookies file not found: ${this.config.cookiesFile}`);
      }
    }
  }

  private async addAntiDetectionScripts(context: PlaywrightBrowserContext): Promise<void> {
    await context.addInitScript(`
      // Permissions
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) => (
        parameters.name === 'notifications' ?
          Promise.resolve({ state: Notification.permission }) :
          originalQuery(parameters)
      );
    `);
  }

  private async saveCookies(): Promise<void> {
    if (!this.config.cookiesFile || !this.session) {
      return;
    }

    try {
      const cookies = await this.session.context.cookies();
      await fs.writeFile(this.config.cookiesFile, JSON.stringify(cookies, null, 2));
      logger.debug(`Saved ${cookies.length} cookies to ${this.config.cookiesFile}`);
    } catch (error) {
      logger.error(`Failed to save cookies: ${error}`);
    }
  }

  async navigateTo(url: string): Promise<void> {
    if (!this.isUrlAllowed(url)) {
      throw new URLNotAllowedError(`Navigation to non-allowed URL: ${url}`);
    }

    const page = await this.getCurrentPage();
    await page.goto(url);
    await page.waitForLoadState();
  }

  async refreshPage(): Promise<void> {
    const page = await this.getCurrentPage();
    await page.reload();
    await page.waitForLoadState();
  }

  async goBack(): Promise<void> {
    const page = await this.getCurrentPage();
    await page.goBack();
    await page.waitForLoadState();
  }

  async goForward(): Promise<void> {
    const page = await this.getCurrentPage();
    await page.goForward();
    await page.waitForLoadState();
  }

  private isUrlAllowed(url: string): boolean {
    if (!this.config.allowedDomains) {
      return true;
    }

    try {
      const parsedUrl = new URL(url);
      const domain = parsedUrl.hostname.toLowerCase();

      // Special case: Allow 'about:blank' explicitly
      if (url === 'about:blank') {
        return true;
      }

      // Check if domain matches any allowed domain pattern
      return this.config.allowedDomains.some(allowedDomain => {
        const lowerAllowed = allowedDomain.toLowerCase();
        return domain === lowerAllowed || domain.endsWith('.' + lowerAllowed);
      });
    } catch (error) {
      logger.error(`Error checking URL allowlist: ${error}`);
      return false;
    }
  }

  private async checkAndHandleNavigation(page: Page): Promise<void> {
    if (!this.isUrlAllowed(page.url())) {
      logger.warning(`Navigation to non-allowed URL detected: ${page.url()}`);
      try {
        await this.goBack();
      } catch (error) {
        logger.error(`Failed to go back after detecting non-allowed URL: ${error}`);
      }
      throw new URLNotAllowedError(`Navigation to non-allowed URL: ${page.url()}`);
    }
  }

  async waitForPageLoad(timeoutOverwrite?: number): Promise<void> {
    const startTime = Date.now();

    try {
      await this.waitForStableNetwork();
      const page = await this.getCurrentPage();
      await this.checkAndHandleNavigation(page);
    } catch (error) {
      if (error instanceof URLNotAllowedError) {
        throw error;
      }
      logger.warning('Page load failed, continuing...');
    }

    // Calculate remaining time to meet minimum wait time
    const elapsed = (Date.now() - startTime) / 1000;
    const remaining = Math.max(
      (timeoutOverwrite || this.config.minimumWaitPageLoadTime) - elapsed,
      0
    );

    logger.debug(
      `Page loaded in ${elapsed.toFixed(2)} seconds, waiting for additional ${remaining.toFixed(2)} seconds`
    );

    if (remaining > 0) {
      await new Promise(resolve => setTimeout(resolve, remaining * 1000));
    }
  }

  private async waitForStableNetwork(): Promise<void> {
    const page = await this.getCurrentPage();
    const pendingRequests = new Set<any>();
    let lastActivity = Date.now();

    const RELEVANT_RESOURCE_TYPES = new Set([
      'document',
      'stylesheet',
      'image',
      'font',
      'script',
      'iframe',
    ]);

    const IGNORED_URL_PATTERNS = [
      'analytics',
      'tracking',
      'telemetry',
      'beacon',
      'metrics',
      'doubleclick',
      'adsystem',
      'adserver',
      'advertising',
      'facebook.com/plugins',
      'platform.twitter',
      'linkedin.com/embed',
      'livechat',
      'zendesk',
      'intercom',
      'crisp.chat',
      'hotjar',
      'push-notifications',
      'onesignal',
      'pushwoosh',
      'heartbeat',
      'ping',
      'alive',
      'webrtc',
      'rtmp://',
      'wss://',
      'cloudfront.net',
      'fastly.net',
    ];

    const onRequest = (request: any): void => {
      if (!RELEVANT_RESOURCE_TYPES.has(request.resourceType())) {
        return;
      }

      const url = request.url().toLowerCase();
      if (IGNORED_URL_PATTERNS.some(pattern => url.includes(pattern))) {
        return;
      }

      if (url.startsWith('data:') || url.startsWith('blob:')) {
        return;
      }

      pendingRequests.add(request);
      lastActivity = Date.now();
    };

    const onResponse = (response: any): void => {
      const request = response.request();
      if (!pendingRequests.has(request)) {
        return;
      }

      pendingRequests.delete(request);
      lastActivity = Date.now();
    };

    page.on('request', onRequest);
    page.on('response', onResponse);

    try {
      const startTime = Date.now();
      while (true) {
        await new Promise(resolve => setTimeout(resolve, 100));
        const now = Date.now();
        
        if (
          pendingRequests.size === 0 &&
          now - lastActivity >= this.config.waitForNetworkIdlePageLoadTime * 1000
        ) {
          break;
        }
        
        if (now - startTime > this.config.maximumWaitPageLoadTime * 1000) {
          logger.debug(
            `Network timeout after ${this.config.maximumWaitPageLoadTime}s with ${pendingRequests.size} pending requests`
          );
          break;
        }
      }
    } finally {
      page.removeListener('request', onRequest);
      page.removeListener('response', onResponse);
    }

    logger.debug(
      `Network stabilized for ${this.config.waitForNetworkIdlePageLoadTime} seconds`
    );
  }
}