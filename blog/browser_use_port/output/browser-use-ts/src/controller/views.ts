import { z } from 'zod';

// Action Input Models using Zod schemas

export const SearchGoogleActionSchema = z.object({
  query: z.string(),
});

export const GoToUrlActionSchema = z.object({
  url: z.string(),
});

export const ClickElementActionSchema = z.object({
  index: z.number(),
  xpath: z.string().optional(),
});

export const InputTextActionSchema = z.object({
  index: z.number(),
  text: z.string(),
  xpath: z.string().optional(),
});

export const DoneActionSchema = z.object({
  text: z.string(),
  success: z.boolean(),
});

export const SwitchTabActionSchema = z.object({
  pageId: z.number(),
});

export const OpenTabActionSchema = z.object({
  url: z.string(),
});

export const CloseTabActionSchema = z.object({
  pageId: z.number(),
});

export const ScrollActionSchema = z.object({
  amount: z.number().optional(), // The number of pixels to scroll. If undefined, scroll down/up one page
});

export const SendKeysActionSchema = z.object({
  keys: z.string(),
});

export const GroupTabsActionSchema = z.object({
  tabIds: z.array(z.number()).describe('List of tab IDs to group'),
  title: z.string().describe('Name for the tab group'),
  color: z.string().optional().default('blue').describe('Color for the group (grey/blue/red/yellow/green/pink/purple/cyan)'),
});

export const UngroupTabsActionSchema = z.object({
  tabIds: z.array(z.number()).describe('List of tab IDs to ungroup'),
});

export const ExtractPageContentActionSchema = z.object({
  value: z.string(),
});

export const NoParamsActionSchema = z.object({}).passthrough(); // Accepts any additional properties and discards them

export const PositionSchema = z.object({
  x: z.number(),
  y: z.number(),
});

export const DragDropActionSchema = z.object({
  // Element-based approach
  elementSource: z.string().optional().describe('CSS selector or XPath of the element to drag from'),
  elementTarget: z.string().optional().describe('CSS selector or XPath of the element to drop onto'),
  elementSourceOffset: PositionSchema.optional().describe('Precise position within the source element to start drag (in pixels from top-left corner)'),
  elementTargetOffset: PositionSchema.optional().describe('Precise position within the target element to drop (in pixels from top-left corner)'),

  // Coordinate-based approach (used if selectors not provided)
  coordSourceX: z.number().optional().describe('Absolute X coordinate on page to start drag from (in pixels)'),
  coordSourceY: z.number().optional().describe('Absolute Y coordinate on page to start drag from (in pixels)'),
  coordTargetX: z.number().optional().describe('Absolute X coordinate on page to drop at (in pixels)'),
  coordTargetY: z.number().optional().describe('Absolute Y coordinate on page to drop at (in pixels)'),

  // Common options
  steps: z.number().optional().default(10).describe('Number of intermediate points for smoother movement (5-20 recommended)'),
  delayMs: z.number().optional().default(5).describe('Delay in milliseconds between steps (0 for fastest, 10-20 for more natural)'),
});

// TypeScript types derived from schemas
export type SearchGoogleAction = z.infer<typeof SearchGoogleActionSchema>;
export type GoToUrlAction = z.infer<typeof GoToUrlActionSchema>;
export type ClickElementAction = z.infer<typeof ClickElementActionSchema>;
export type InputTextAction = z.infer<typeof InputTextActionSchema>;
export type DoneAction = z.infer<typeof DoneActionSchema>;
export type SwitchTabAction = z.infer<typeof SwitchTabActionSchema>;
export type OpenTabAction = z.infer<typeof OpenTabActionSchema>;
export type CloseTabAction = z.infer<typeof CloseTabActionSchema>;
export type ScrollAction = z.infer<typeof ScrollActionSchema>;
export type SendKeysAction = z.infer<typeof SendKeysActionSchema>;
export type GroupTabsAction = z.infer<typeof GroupTabsActionSchema>;
export type UngroupTabsAction = z.infer<typeof UngroupTabsActionSchema>;
export type ExtractPageContentAction = z.infer<typeof ExtractPageContentActionSchema>;
export type NoParamsAction = z.infer<typeof NoParamsActionSchema>;
export type Position = z.infer<typeof PositionSchema>;
export type DragDropAction = z.infer<typeof DragDropActionSchema>;

// Union type for all actions
export type ActionData = 
  | SearchGoogleAction
  | GoToUrlAction
  | ClickElementAction
  | InputTextAction
  | DoneAction
  | SwitchTabAction
  | OpenTabAction
  | CloseTabAction
  | ScrollAction
  | SendKeysAction
  | GroupTabsAction
  | UngroupTabsAction
  | ExtractPageContentAction
  | NoParamsAction
  | DragDropAction;

// Action schema map for runtime validation
export const ActionSchemaMap = {
  searchGoogle: SearchGoogleActionSchema,
  goToUrl: GoToUrlActionSchema,
  clickElement: ClickElementActionSchema,
  inputText: InputTextActionSchema,
  done: DoneActionSchema,
  switchTab: SwitchTabActionSchema,
  openTab: OpenTabActionSchema,
  closeTab: CloseTabActionSchema,
  scroll: ScrollActionSchema,
  sendKeys: SendKeysActionSchema,
  groupTabs: GroupTabsActionSchema,
  ungroupTabs: UngroupTabsActionSchema,
  extractPageContent: ExtractPageContentActionSchema,
  noParams: NoParamsActionSchema,
  dragDrop: DragDropActionSchema,
} as const;

export type ActionName = keyof typeof ActionSchemaMap;