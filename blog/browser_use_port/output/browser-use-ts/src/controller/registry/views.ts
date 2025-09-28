import { z } from 'zod';
import { Page } from 'playwright';

// Base types
export type ActionFunction = (...args: any[]) => Promise<any>;
export type PageFilter = (page: Page) => boolean;

export interface RegisteredAction {
  name: string;
  description: string;
  function: ActionFunction;
  paramSchema: z.ZodSchema<any>;
  domains?: string[];
  pageFilter?: PageFilter;
}

export interface ActionModelData {
  [actionName: string]: any;
}

export class ActionModel {
  private data: ActionModelData;

  constructor(data: ActionModelData = {}) {
    console.log('[DEBUG] ActionModel constructor called with data:', JSON.stringify(data));
    this.data = data;
    console.log('[DEBUG] ActionModel this.data after assignment:', JSON.stringify(this.data));
  }

  getIndex(): number | null {
    // Find any action parameter that has an 'index' property
    for (const params of Object.values(this.data)) {
      if (params && typeof params === 'object' && 'index' in params) {
        return params.index;
      }
    }
    return null;
  }

  setIndex(index: number): void {
    // Find the action with an index parameter and update it
    for (const [actionName, params] of Object.entries(this.data)) {
      if (params && typeof params === 'object' && 'index' in params) {
        this.data[actionName] = { ...params, index };
        break;
      }
    }
  }

  getData(): ActionModelData {
    return this.data;
  }

  getActionName(): string | null {
    console.log('[DEBUG] ActionModel.getActionName() called');
    console.log('[DEBUG] this.data:', JSON.stringify(this.data));
    console.log('[DEBUG] Object.keys(this.data):', Object.keys(this.data));
    const actionNames = Object.keys(this.data).filter(key => {
      const value = this.data[key];
      console.log(`[DEBUG] Checking key "${key}" with value:`, value, 'not null/undefined:', value !== null && value !== undefined);
      return value !== null && value !== undefined;
    });
    console.log('[DEBUG] Filtered actionNames:', actionNames);
    const result = actionNames.length > 0 ? actionNames[0] : null;
    console.log('[DEBUG] getActionName() returning:', result);
    return result;
  }

  getActionParams(): any {
    const actionName = this.getActionName();
    return actionName ? this.data[actionName] : null;
  }
}

export class ActionRegistry {
  private actions: Map<string, RegisteredAction> = new Map();

  addAction(action: RegisteredAction): void {
    this.actions.set(action.name, action);
  }

  getAction(name: string): RegisteredAction | undefined {
    return this.actions.get(name);
  }

  getAllActions(): RegisteredAction[] {
    return Array.from(this.actions.values());
  }

  private matchDomains(domains: string[] | undefined, url: string): boolean {
    if (!domains || domains.length === 0) {
      return true;
    }

    try {
      const urlObj = new URL(url);
      let domain = urlObj.hostname;

      // Remove port if present
      if (domain.includes(':')) {
        domain = domain.split(':')[0];
      }

      // Simple glob matching for domain patterns
      return domains.some(pattern => {
        // Convert glob pattern to regex
        const regexPattern = pattern
          .replace(/\./g, '\\.')
          .replace(/\*/g, '.*');
        const regex = new RegExp(`^${regexPattern}$`, 'i');
        return regex.test(domain);
      });
    } catch {
      return false;
    }
  }

  private matchPageFilter(pageFilter: PageFilter | undefined, page: Page): boolean {
    if (!pageFilter) {
      return true;
    }
    try {
      return pageFilter(page);
    } catch {
      return false;
    }
  }

  getPromptDescription(page?: Page): string {
    if (!page) {
      // For system prompt (no page provided), include only actions with no filters
      return this.getAllActions()
        .filter(action => !action.pageFilter && !action.domains)
        .map(action => this.formatActionDescription(action))
        .join('\n');
    }

    // Only include filtered actions for the current page
    return this.getAllActions()
      .filter(action => {
        // Skip actions with no filters as they're in the system prompt
        if (!action.domains && !action.pageFilter) {
          return false;
        }

        const domainAllowed = this.matchDomains(action.domains, page.url());
        const pageAllowed = this.matchPageFilter(action.pageFilter, page);

        return domainAllowed && pageAllowed;
      })
      .map(action => this.formatActionDescription(action))
      .join('\n');
  }

  private formatActionDescription(action: RegisteredAction): string {
    // Format similar to Python version
    let description = `${action.description}:\n`;
    description += `{${action.name}: `;
    
    // Get schema properties for display
    try {
      if (action.paramSchema && '_def' in action.paramSchema) {
        const schema = action.paramSchema as any;
        if (schema._def && schema._def.shape) {
          const properties: Record<string, any> = {};
          for (const [key, value] of Object.entries(schema._def.shape())) {
            const fieldSchema = value as any;
            properties[key] = {
              type: this.getZodTypeString(fieldSchema),
              description: fieldSchema.description || '',
            };
          }
          description += JSON.stringify(properties);
        }
      }
    } catch {
      description += '{}';
    }
    
    description += '}';
    return description;
  }

  private getZodTypeString(schema: any): string {
    if (!schema._def) return 'unknown';
    
    const typeName = schema._def.typeName;
    switch (typeName) {
      case 'ZodString': return 'string';
      case 'ZodNumber': return 'number';
      case 'ZodBoolean': return 'boolean';
      case 'ZodArray': return 'array';
      case 'ZodObject': return 'object';
      case 'ZodOptional': return this.getZodTypeString(schema._def.innerType);
      default: return 'unknown';
    }
  }

  getAvailableActions(page?: Page): RegisteredAction[] {
    if (!page) {
      return this.getAllActions().filter(action => !action.pageFilter && !action.domains);
    }

    return this.getAllActions().filter(action => {
      const domainAllowed = this.matchDomains(action.domains, page.url());
      const pageAllowed = this.matchPageFilter(action.pageFilter, page);
      return domainAllowed && pageAllowed;
    });
  }
}