import { z } from 'zod';
import { DOMState } from '../dom/views';

// Zod schemas for validation (equivalent to Pydantic models)
export const TabInfoSchema = z.object({
  pageId: z.number(),
  url: z.string(),
  title: z.string(),
  parentPageId: z.number().optional(),
});

export const GroupTabsActionSchema = z.object({
  tabIds: z.array(z.number()),
  title: z.string(),
  color: z.string().optional().default('blue'),
});

export const UngroupTabsActionSchema = z.object({
  tabIds: z.array(z.number()),
});

// TypeScript types derived from schemas
export type TabInfo = z.infer<typeof TabInfoSchema>;
export type GroupTabsAction = z.infer<typeof GroupTabsActionSchema>;
export type UngroupTabsAction = z.infer<typeof UngroupTabsActionSchema>;

// DOMHistoryElement interface (forward declaration)
export interface DOMHistoryElement {
  toDict(): Record<string, any>;
}

export interface BrowserState extends DOMState {
  url: string;
  title: string;
  tabs: TabInfo[];
  screenshot?: string;
  pixelsAbove: number;
  pixelsBelow: number;
  browserErrors: string[];
}

export interface BrowserStateHistory {
  url: string;
  title: string;
  tabs: TabInfo[];
  interactedElement: (DOMHistoryElement | null)[];
  screenshot?: string;
}

export class BrowserStateHistoryImpl implements BrowserStateHistory {
  url: string;
  title: string;
  tabs: TabInfo[];
  interactedElement: (DOMHistoryElement | null)[];
  screenshot?: string;

  constructor(params: {
    url: string;
    title: string;
    tabs: TabInfo[];
    interactedElement: (DOMHistoryElement | null)[];
    screenshot?: string;
  }) {
    this.url = params.url;
    this.title = params.title;
    this.tabs = params.tabs;
    this.interactedElement = params.interactedElement;
    this.screenshot = params.screenshot;
  }

  toDict(): Record<string, any> {
    return {
      tabs: this.tabs,
      screenshot: this.screenshot,
      interactedElement: this.interactedElement.map(el => el?.toDict() ?? null),
      url: this.url,
      title: this.title,
    };
  }
}

// Browser configuration interfaces
export interface BrowserConfig {
  headless?: boolean;
  disableSecurity?: boolean;
  extraBrowserArgs?: string[];
  keepAlive?: boolean;
  newContextConfig?: BrowserContextConfig;
}

export interface BrowserContextConfig {
  browserWindowSize?: { width: number; height: number };
  viewport?: { width: number; height: number };
  disableSecurity?: boolean;
  [key: string]: any;
}

// Custom Error classes
export class BrowserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BrowserError';
  }
}

export class URLNotAllowedError extends BrowserError {
  constructor(message: string) {
    super(message);
    this.name = 'URLNotAllowedError';
  }
}