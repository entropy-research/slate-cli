import { z } from 'zod';
import { BrowserContext } from './context';
import { Registry } from '../controller/registry/service';
import { 
  GoToUrlActionSchema, 
  ClickElementActionSchema, 
  InputTextActionSchema,
  ScrollActionSchema,
  SendKeysActionSchema,
  SwitchTabActionSchema,
  OpenTabActionSchema,
  CloseTabActionSchema,
  DoneActionSchema
} from '../controller/views';

/**
 * Browser action implementations
 * These are the actual functions that perform browser operations
 */


/**
 * Register browser actions with the registry
 */
export function registerBrowserActions(registry: Registry) {
  // Create browser action functions directly
  const goToUrl = async (params: z.infer<typeof GoToUrlActionSchema>, browserContext: BrowserContext) => {
    try {
      console.log('[DEBUG] goToUrl action called with params:', params);
      console.log('[DEBUG] browserContext type:', typeof browserContext);
      console.log('[DEBUG] browserContext methods:', Object.getOwnPropertyNames(Object.getPrototypeOf(browserContext)));
      
      await browserContext.navigateTo(params.url);
      await browserContext.waitForPageLoad();
      
      return {
        isDone: false,
        extractedContent: `Navigated to ${params.url}`,
        includeInMemory: true
      };
    } catch (error) {
      console.error('[DEBUG] goToUrl error:', error);
      return {
        isDone: false,
        extractedContent: `Failed to navigate to ${params.url}: ${error.message}`,
        includeInMemory: true,
        error: error.message
      };
    }
  };

  const clickElement = async (params: z.infer<typeof ClickElementActionSchema>, browserContext: BrowserContext) => {
    try {
      const page = await browserContext.getCurrentPage();
      
      if (params.xpath) {
        const element = page.locator(`xpath=${params.xpath}`);
        await element.click();
      } else {
        // Use index-based clicking (would need DOM element mapping)
        const elements = await page.locator('[data-index]').all();
        if (params.index < elements.length) {
          await elements[params.index].click();
        } else {
          throw new Error(`Element with index ${params.index} not found`);
        }
      }
      
      return {
        isDone: false,
        extractedContent: `Clicked element${params.xpath ? ` with xpath ${params.xpath}` : ` at index ${params.index}`}`,
        includeInMemory: true
      };
    } catch (error) {
      return {
        isDone: false,
        extractedContent: `Failed to click element: ${error.message}`,
        includeInMemory: true,
        error: error.message
      };
    }
  };

  const inputText = async (params: z.infer<typeof InputTextActionSchema>, browserContext: BrowserContext) => {
    try {
      const page = await browserContext.getCurrentPage();
      
      if (params.xpath) {
        const element = page.locator(`xpath=${params.xpath}`);
        await element.fill(params.text);
      } else {
        // Use index-based input (would need DOM element mapping)
        const elements = await page.locator('input, textarea, [contenteditable]').all();
        if (params.index < elements.length) {
          await elements[params.index].fill(params.text);
        } else {
          throw new Error(`Input element with index ${params.index} not found`);
        }
      }
      
      return {
        isDone: false,
        extractedContent: `Entered text "${params.text}"${params.xpath ? ` into element with xpath ${params.xpath}` : ` into element at index ${params.index}`}`,
        includeInMemory: true
      };
    } catch (error) {
      return {
        isDone: false,
        extractedContent: `Failed to input text: ${error.message}`,
        includeInMemory: true,
        error: error.message
      };
    }
  };

  const scroll = async (params: z.infer<typeof ScrollActionSchema>, browserContext: BrowserContext) => {
    const page = await browserContext.getCurrentPage();
    const scrollAmount = params.amount || 500; // Default scroll amount
    
    await page.evaluate((amount) => {
      window.scrollBy(0, amount);
    }, scrollAmount);
    
    return {
      isDone: false,
      extractedContent: `Scrolled ${scrollAmount > 0 ? 'down' : 'up'} by ${Math.abs(scrollAmount)} pixels`,
      includeInMemory: true
    };
  };

  const sendKeys = async (params: z.infer<typeof SendKeysActionSchema>, browserContext: BrowserContext) => {
    const page = await browserContext.getCurrentPage();
    await page.keyboard.press(params.keys);
    
    return {
      isDone: false,
      extractedContent: `Sent keys: ${params.keys}`,
      includeInMemory: true
    };
  };

  const switchTab = async (params: z.infer<typeof SwitchTabActionSchema>, browserContext: BrowserContext) => {
    await browserContext.switchToPage(params.pageId);
    
    return {
      isDone: false,
      extractedContent: `Switched to tab ${params.pageId}`,
      includeInMemory: true
    };
  };

  const openTab = async (params: z.infer<typeof OpenTabActionSchema>, browserContext: BrowserContext) => {
    try {
      // If URL is provided, navigate to it, otherwise just open a new tab
      if (params.url) {
        await browserContext.navigateTo(params.url);
        await browserContext.waitForPageLoad();
        return {
          isDone: false,
          extractedContent: `Opened new tab and navigated to: ${params.url}`,
          includeInMemory: true
        };
      } else {
        const page = await browserContext.getCurrentPage();
        const context = page.context();
        const newPage = await context.newPage();
        await newPage.goto('about:blank');
        
        return {
          isDone: false,
          extractedContent: `Opened new blank tab`,
          includeInMemory: true
        };
      }
    } catch (error) {
      return {
        isDone: false,
        extractedContent: `Failed to open new tab: ${error.message}`,
        includeInMemory: true,
        error: error.message
      };
    }
  };

  const closeTab = async (params: z.infer<typeof CloseTabActionSchema>, browserContext: BrowserContext) => {
    await browserContext.closePage(params.pageId);
    
    return {
      isDone: false,
      extractedContent: `Closed tab ${params.pageId}`,
      includeInMemory: true
    };
  };

  const done = async (params: z.infer<typeof DoneActionSchema>, browserContext: BrowserContext) => {
    return {
      isDone: true,
      extractedContent: params.text,
      includeInMemory: true,
      success: params.success
    };
  };

  const reloadPage = async (params: any, browserContext: BrowserContext) => {
    try {
      await browserContext.refreshPage();
      return {
        isDone: false,
        extractedContent: `Page reloaded successfully`,
        includeInMemory: true
      };
    } catch (error) {
      return {
        isDone: false,
        extractedContent: `Failed to reload page: ${error.message}`,
        includeInMemory: true,
        error: error.message
      };
    }
  };

  // Register each action with proper schemas
  const registeredAction = (name: string, func: Function, description: string, schema: z.ZodSchema) => {
    const action = {
      name,
      description,
      function: func,
      paramSchema: schema,
      domains: undefined,
      pageFilter: undefined,
    };
    registry.registry.addAction(action);
  };

  // Register all browser actions with multiple name variations for compatibility
  registeredAction('goToUrl', goToUrl, 'Navigate to a specific URL', GoToUrlActionSchema);
  registeredAction('clickElement', clickElement, 'Click on an element by index or xpath', ClickElementActionSchema);
  registeredAction('inputText', inputText, 'Input text into an element by index or xpath', InputTextActionSchema);
  registeredAction('scroll', scroll, 'Scroll the page up or down', ScrollActionSchema);
  registeredAction('sendKeys', sendKeys, 'Send keyboard keys to the page', SendKeysActionSchema);
  registeredAction('switchTab', switchTab, 'Switch to a different browser tab', SwitchTabActionSchema);
  registeredAction('openTab', openTab, 'Open a new browser tab', OpenTabActionSchema);
  registeredAction('openNewTab', openTab, 'Open a new browser tab', OpenTabActionSchema); // Alias for compatibility
  registeredAction('closeTab', closeTab, 'Close a browser tab', CloseTabActionSchema);
  registeredAction('reloadPage', reloadPage, 'Reload the current page', z.object({})); // Add reload action
  registeredAction('done', done, 'Mark the current task as completed', DoneActionSchema);
}