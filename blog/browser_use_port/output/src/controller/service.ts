import { BrowserContext } from '../browser/context';
import { ActionResult } from '../agent/views';
import { Registry } from './registry/service';
import { BaseChatModel } from '../agent/views';

/**
 * Controller manages action execution and registry
 * TypeScript port of the Python controller
 */
export class Controller<Context = any> {
  public registry: Registry<Context>;

  constructor() {
    this.registry = new Registry<Context>();
  }

  /**
   * Execute an action in the browser context
   */
  async act(
    action: any,
    browserContext: BrowserContext,
    llm?: BaseChatModel,
    sensitiveData?: Record<string, string>,
    availableFilePaths?: string[],
    context?: Context
  ): Promise<ActionResult> {
    try {
      const result = await this.registry.executeAction(
        action,
        browserContext,
        llm,
        sensitiveData,
        availableFilePaths,
        context
      );

      return result;
    } catch (error) {
      console.error(`Action execution failed: ${error}`);
      return {
        isDone: false,
        error: String(error),
        extractedContent: '',
        includeInMemory: true,
      };
    }
  }

  /**
   * Get available actions for the current context
   */
  getAvailableActions(page?: any): string[] {
    return this.registry.getAvailableActions(page);
  }

  /**
   * Register a new action
   */
  registerAction(name: string, action: Function, description?: string): void {
    this.registry.registerAction(name, action, description);
  }
}