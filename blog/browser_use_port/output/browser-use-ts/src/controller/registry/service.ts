import { z } from 'zod';
import { Page } from 'playwright';
import { ActionRegistry, ActionFunction, RegisteredAction, ActionModel } from './views';
import { BrowserContext } from '../../browser/context';
import { timeExecutionAsyncWrapper } from '../../utils';

// Logger interface
interface Logger {
  debug(message: string): void;
  error(message: string): void;
}

const logger: Logger = {
  debug: (message: string) => console.debug(message),
  error: (message: string) => console.error(message),
};

export class Registry<Context = any> {
  private registry: ActionRegistry;
  private excludeActions: string[];

  constructor(excludeActions: string[] = []) {
    this.registry = new ActionRegistry();
    this.excludeActions = excludeActions;
  }

  /**
   * Decorator for registering actions
   */
  action(
    description: string,
    options: {
      paramSchema?: z.ZodSchema<any>;
      domains?: string[];
      pageFilter?: (page: Page) => boolean;
    } = {}
  ) {
    return (target: any, propertyName: string, descriptor: PropertyDescriptor) => {
      const func = descriptor.value;
      
      // Skip registration if action is in exclude list
      if (this.excludeActions.includes(func.name || propertyName)) {
        return descriptor;
      }

      // Create parameter schema if not provided
      const paramSchema = options.paramSchema || z.object({});

      // Ensure function is async
      const asyncFunc: ActionFunction = async (...args: any[]) => {
        if (func.constructor.name === 'AsyncFunction') {
          return await func.apply(target, args);
        } else {
          return await new Promise((resolve) => {
            const result = func.apply(target, args);
            resolve(result);
          });
        }
      };

      const action: RegisteredAction = {
        name: func.name || propertyName,
        description,
        function: asyncFunc,
        paramSchema,
        domains: options.domains,
        pageFilter: options.pageFilter,
      };

      this.registry.addAction(action);
      return descriptor;
    };
  }

  /**
   * Execute a registered action
   */
  async executeAction(
    actionName: string,
    params: Record<string, any>,
    options: {
      browser?: BrowserContext;
      pageExtractionLlm?: any; // LLM interface
      sensitiveData?: Record<string, string>;
      availableFilePaths?: string[];
      context?: Context;
    } = {}
  ): Promise<any> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.executeActionImpl.bind(this),
      '--execute_action'
    );
    return wrappedMethod(actionName, params, options);
  }

  private async executeActionImpl(
    actionName: string,
    params: Record<string, any>,
    options: {
      browser?: BrowserContext;
      pageExtractionLlm?: any;
      sensitiveData?: Record<string, string>;
      availableFilePaths?: string[];
      context?: Context;
    }
  ): Promise<any> {
    const action = this.registry.getAction(actionName);
    if (!action) {
      throw new Error(`Action ${actionName} not found`);
    }

    try {
      // Validate parameters using schema
      const validatedParams = action.paramSchema.parse(params);

      // Replace sensitive data if provided
      const processedParams = options.sensitiveData 
        ? this.replaceSensitiveData(validatedParams, options.sensitiveData)
        : validatedParams;

      // Prepare function arguments
      const functionArgs: any[] = [processedParams];

      // Add optional arguments based on what the function expects
      if (options.browser) {
        functionArgs.push(options.browser);
      }
      if (options.pageExtractionLlm) {
        functionArgs.push(options.pageExtractionLlm);
      }
      if (options.availableFilePaths) {
        functionArgs.push(options.availableFilePaths);
      }
      if (options.context) {
        functionArgs.push(options.context);
      }

      // Add sensitive data flag for input_text action
      if (actionName === 'input_text' && options.sensitiveData) {
        functionArgs.push(true); // has_sensitive_data flag
      }

      return await action.function(...functionArgs);

    } catch (error) {
      const errorMessage = `Error executing action ${actionName}: ${error instanceof Error ? error.message : String(error)}`;
      logger.error(errorMessage);
      throw new Error(errorMessage);
    }
  }

  private replaceSensitiveData(params: any, sensitiveData: Record<string, string>): any {
    const secretPattern = /<secret>(.*?)<\/secret>/g;

    const replaceSecrets = (value: any): any => {
      if (typeof value === 'string') {
        return value.replace(secretPattern, (match, placeholder) => {
          return sensitiveData[placeholder] || match;
        });
      } else if (Array.isArray(value)) {
        return value.map(replaceSecrets);
      } else if (value && typeof value === 'object') {
        const result: any = {};
        for (const [key, val] of Object.entries(value)) {
          result[key] = replaceSecrets(val);
        }
        return result;
      }
      return value;
    };

    return replaceSecrets(params);
  }

  /**
   * Create an action model for the given page
   */
  createActionModel(includeActions?: string[], page?: Page): typeof ActionModel {
    const availableActions = this.registry.getAvailableActions(page);
    
    // Filter by included actions if specified
    const filteredActions = includeActions 
      ? availableActions.filter(action => includeActions.includes(action.name))
      : availableActions;

    // Create a schema object for the available actions
    const actionSchemas: Record<string, z.ZodSchema> = {};
    for (const action of filteredActions) {
      actionSchemas[action.name] = action.paramSchema.optional();
    }

    // Create a dynamic action model class
    class DynamicActionModel extends ActionModel {
      constructor(data: Record<string, any> = {}) {
        // Validate the data against available action schemas
        const validatedData: Record<string, any> = {};
        
        for (const [actionName, actionData] of Object.entries(data)) {
          if (actionSchemas[actionName] && actionData !== null && actionData !== undefined) {
            try {
              validatedData[actionName] = actionSchemas[actionName].parse(actionData);
            } catch (error) {
              logger.error(`Validation failed for action ${actionName}: ${error}`);
              throw error;
            }
          }
        }

        super(validatedData);
      }

      static getAvailableActions(): string[] {
        return Object.keys(actionSchemas);
      }

      static getActionSchema(actionName: string): z.ZodSchema | undefined {
        return actionSchemas[actionName];
      }
    }

    return DynamicActionModel;
  }

  /**
   * Get prompt description for available actions
   */
  getPromptDescription(page?: Page): string {
    return this.registry.getPromptDescription(page);
  }

  /**
   * Get all registered actions
   */
  getActions(): RegisteredAction[] {
    return this.registry.getAllActions();
  }

  /**
   * Get actions available for a specific page
   */
  getAvailableActions(page?: Page): RegisteredAction[] {
    return this.registry.getAvailableActions(page);
  }
}