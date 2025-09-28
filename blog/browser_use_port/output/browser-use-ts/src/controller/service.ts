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
      // Extract action name and parameters from ActionModel object
      let actionName: string;
      let actionParams: any;
      
      if (action && typeof action === 'object' && 'getActionName' in action && 'getActionParams' in action) {
        // This is an ActionModel object
        actionName = action.getActionName();
        actionParams = action.getActionParams();
        
        if (!actionName) {
          throw new Error('ActionModel has no valid action name');
        }
      } else if (typeof action === 'string') {
        // This is a direct action name
        actionName = action;
        actionParams = {};
      } else if (action && typeof action === 'object') {
        // This is a plain object, extract first key as action name
        const keys = Object.keys(action);
        if (keys.length === 0) {
          throw new Error('Action object is empty');
        }
        actionName = keys[0];
        actionParams = action[actionName];
      } else {
        throw new Error(`Invalid action format: ${action}`);
      }

      console.log(`[DEBUG] Executing action: ${actionName} with params:`, actionParams);

      const result = await this.registry.executeAction(
        actionName,
        actionParams,
        {
          browser: browserContext,
          pageExtractionLlm: llm,
          sensitiveData,
          availableFilePaths,
          context
        }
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