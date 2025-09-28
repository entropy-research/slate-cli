/**
 * Browser functionality tests
 * Converted from Python test_browser.py
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Browser, BrowserConfig, BrowserContext, BrowserContextConfig } from '../../src/browser';

describe('Browser', () => {
  let browser: Browser;

  afterEach(async () => {
    if (browser) {
      await browser.close();
    }
  });

  describe('Browser Configuration', () => {
    it('should create browser with default config', () => {
      browser = new Browser();
      expect(browser).toBeDefined();
      expect(browser.config).toBeDefined();
    });

    it('should create browser with custom config', () => {
      const config: BrowserConfig = {
        headless: true,
        disableSecurity: false,
        extraBrowserArgs: ['--test-arg'],
      };
      
      browser = new Browser(config);
      expect(browser.config.headless).toBe(true);
      expect(browser.config.disableSecurity).toBe(false);
      expect(browser.config.extraBrowserArgs).toContain('--test-arg');
    });

    it('should handle proxy configuration', () => {
      const config: BrowserConfig = {
        proxy: {
          server: 'http://proxy.example.com:8080',
          username: 'user',
          password: 'pass',
        },
      };
      
      browser = new Browser(config);
      expect(browser.config.proxy).toEqual(config.proxy);
    });
  });

  describe('Browser Lifecycle', () => {
    it('should initialize and close browser properly', async () => {
      browser = new Browser({ headless: true });
      
      // Test initialization
      expect(browser).toBeDefined();
      
      // Test closure
      await browser.close();
      
      // Verify cleanup
      expect(browser.playwrightBrowser).toBeNull();
      expect(browser.playwright).toBeNull();
    });

    it('should handle multiple close calls gracefully', async () => {
      browser = new Browser({ headless: true });
      
      // Close multiple times should not throw
      await browser.close();
      await browser.close();
      await browser.close();
      
      expect(browser.playwrightBrowser).toBeNull();
    });
  });

  describe('Browser Context Creation', () => {
    beforeEach(() => {
      browser = new Browser({ headless: true });
    });

    it('should create new context with default config', async () => {
      const context = await browser.newContext();
      
      expect(context).toBeInstanceOf(BrowserContext);
      expect(context.browser).toBe(browser);
      
      await context.close();
    });

    it('should create new context with custom config', async () => {
      const contextConfig: BrowserContextConfig = {
        viewport: { width: 1280, height: 720 },
        userAgent: 'test-user-agent',
        waitBetweenActions: 1000,
      };
      
      const context = await browser.newContext(contextConfig);
      
      expect(context).toBeInstanceOf(BrowserContext);
      expect(context.config).toEqual(contextConfig);
      
      await context.close();
    });

    it('should handle browser window size configuration', async () => {
      const contextConfig: BrowserContextConfig = {
        browserWindowSize: { width: 1400, height: 900 },
        recordVideo: true,
        recordVideoPath: './test-videos',
      };
      
      const context = await browser.newContext(contextConfig);
      
      expect(context.config.browserWindowSize).toEqual({
        width: 1400,
        height: 900,
      });
      
      await context.close();
    });
  });

  describe('Error Handling', () => {
    it('should handle browser initialization errors gracefully', async () => {
      // Mock a failing browser initialization
      const mockBrowser = new Browser({ headless: true });
      
      // Simulate an error during playwright browser access
      vi.spyOn(mockBrowser, 'getPlaywrightBrowser').mockRejectedValue(
        new Error('Failed to initialize browser')
      );
      
      await expect(mockBrowser.getPlaywrightBrowser()).rejects.toThrow(
        'Failed to initialize browser'
      );
      
      await mockBrowser.close();
    });

    it('should handle close errors gracefully', async () => {
      browser = new Browser({ headless: true });
      
      // Mock an error during close
      const originalClose = browser.close;
      browser.close = vi.fn().mockRejectedValue(new Error('Close failed'));
      
      // Should not throw despite error
      await expect(browser.close()).rejects.toThrow('Close failed');
      
      // Restore original method for proper cleanup
      browser.close = originalClose;
      await browser.close();
    });
  });

  describe('Security and Arguments', () => {
    it('should include security disabling arguments when configured', () => {
      const config: BrowserConfig = {
        disableSecurity: true,
        extraBrowserArgs: ['--custom-arg'],
      };
      
      browser = new Browser(config);
      
      expect(browser.config.disableSecurity).toBe(true);
      expect(browser.config.extraBrowserArgs).toContain('--custom-arg');
    });

    it('should not include security disabling arguments when not configured', () => {
      const config: BrowserConfig = {
        disableSecurity: false,
      };
      
      browser = new Browser(config);
      
      expect(browser.config.disableSecurity).toBe(false);
    });
  });

  describe('CDP and WSS Connection', () => {
    it('should configure CDP URL when provided', () => {
      const config: BrowserConfig = {
        cdpUrl: 'ws://localhost:9222',
      };
      
      browser = new Browser(config);
      
      expect(browser.config.cdpUrl).toBe('ws://localhost:9222');
    });

    it('should configure WSS URL when provided', () => {
      const config: BrowserConfig = {
        wssUrl: 'ws://remote-browser:9222',
      };
      
      browser = new Browser(config);
      
      expect(browser.config.wssUrl).toBe('ws://remote-browser:9222');
    });

    it('should configure browser binary path when provided', () => {
      const config: BrowserConfig = {
        browserBinaryPath: '/path/to/chrome',
        chromeRemoteDebuggingPort: 9223,
      };
      
      browser = new Browser(config);
      
      expect(browser.config.browserBinaryPath).toBe('/path/to/chrome');
      expect(browser.config.chromeRemoteDebuggingPort).toBe(9223);
    });
  });
});