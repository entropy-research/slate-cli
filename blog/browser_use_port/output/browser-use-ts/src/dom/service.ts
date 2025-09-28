import { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import { URL } from 'url';
import { timeExecutionAsyncWrapper } from '../utils';
import {
  DOMBaseNode,
  DOMElementNode,
  DOMElementNodeImpl,
  DOMState,
  DOMTextNode,
  SelectorMap,
  ViewportInfo,
} from './views';

// Logger interface - will be replaced with actual logger when available
interface Logger {
  debug(message: string): void;
  error(message: string): void;
  getEffectiveLevel(): number;
}

// Simple console logger for now
const logger: Logger = {
  debug: (message: string) => console.debug(message),
  error: (message: string) => console.error(message),
  getEffectiveLevel: () => 10, // DEBUG level
};

const DEBUG_LEVEL = 10;

export class DomService {
  private page: Page;
  private xpathCache: Record<string, any> = {};
  private jsCode: string;

  constructor(page: Page) {
    this.page = page;
    // Load the JavaScript code for DOM tree building
    this.jsCode = this.loadBuildDomTreeScript();
  }

  private loadBuildDomTreeScript(): string {
    try {
      // Try to load from the same directory as this TypeScript file
      const scriptPath = path.join(__dirname, 'buildDomTree.js');
      return fs.readFileSync(scriptPath, 'utf8');
    } catch (error) {
      // Fallback: return a basic DOM tree building script
      console.warn('Could not load buildDomTree.js, using fallback implementation');
      return this.getFallbackDomScript();
    }
  }

  private getFallbackDomScript(): string {
    // A basic fallback implementation
    return `
      (function(args) {
        // Basic DOM tree building implementation
        // This should be replaced with the actual buildDomTree.js content
        return {
          map: {},
          rootId: 'body',
          perfMetrics: { message: 'Using fallback DOM script' }
        };
      })
    `;
  }

  /**
   * Get clickable elements from the page
   */
  async getClickableElements(
    highlightElements = true,
    focusElement = -1,
    viewportExpansion = 0
  ): Promise<DOMState> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this._getClickableElementsImpl.bind(this),
      '--get_clickable_elements'
    );
    return wrappedMethod(highlightElements, focusElement, viewportExpansion);
  }

  private async _getClickableElementsImpl(
    highlightElements: boolean,
    focusElement: number,
    viewportExpansion: number
  ): Promise<DOMState> {
    const [elementTree, selectorMap] = await this.buildDomTree(
      highlightElements,
      focusElement,
      viewportExpansion
    );
    return { elementTree, selectorMap };
  }

  /**
   * Get cross-origin iframes from the page
   */
  async getCrossOriginIframes(): Promise<string[]> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this._getCrossOriginIframesImpl.bind(this),
      '--get_cross_origin_iframes'
    );
    return wrappedMethod();
  }

  private async _getCrossOriginIframesImpl(): Promise<string[]> {
    // Get hidden frame URLs (for ads and tracking detection)
    const hiddenFrameUrls = await this.page
      .locator('iframe')
      .filter({ hasNot: this.page.locator(':visible') })
      .evaluateAll((elements: HTMLIFrameElement[]) => elements.map(e => e.src));

    const isAdUrl = (url: string): boolean => {
      try {
        const parsedUrl = new URL(url);
        const adDomains = ['doubleclick.net', 'adroll.com', 'googletagmanager.com'];
        return adDomains.some(domain => parsedUrl.hostname.includes(domain));
      } catch {
        return false;
      }
    };

    const pageUrl = new URL(this.page.url());
    const frames = this.page.frames();

    return frames
      .map(frame => frame.url())
      .filter(frameUrl => {
        try {
          const parsedFrameUrl = new URL(frameUrl);
          return (
            parsedFrameUrl.hostname && // exclude data:urls and about:blank
            parsedFrameUrl.hostname !== pageUrl.hostname && // exclude same-origin iframes
            !hiddenFrameUrls.includes(frameUrl) && // exclude hidden frames
            !isAdUrl(frameUrl) // exclude ad network tracker frames
          );
        } catch {
          return false;
        }
      });
  }

  /**
   * Build DOM tree from the page
   */
  private async buildDomTree(
    highlightElements: boolean,
    focusElement: number,
    viewportExpansion: number
  ): Promise<[DOMElementNode, SelectorMap]> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this._buildDomTreeImpl.bind(this),
      '--build_dom_tree'
    );
    return wrappedMethod(highlightElements, focusElement, viewportExpansion);
  }

  private async _buildDomTreeImpl(
    highlightElements: boolean,
    focusElement: number,
    viewportExpansion: number
  ): Promise<[DOMElementNode, SelectorMap]> {
    // Check if page can evaluate JavaScript
    try {
      const testResult = await this.page.evaluate('1+1');
      if (testResult !== 2) {
        throw new Error('The page cannot evaluate javascript code properly');
      }
    } catch (error) {
      throw new Error('The page cannot evaluate javascript code properly');
    }

    if (this.page.url() === 'about:blank') {
      // Short-circuit if the page is a new empty tab for speed
      const emptyElement = new DOMElementNodeImpl({
        tagName: 'body',
        xpath: '',
        attributes: {},
        children: [],
        isVisible: false,
      });
      return [emptyElement, {}];
    }

    const debugMode = logger.getEffectiveLevel() === DEBUG_LEVEL;
    const args = {
      doHighlightElements: highlightElements,
      focusHighlightIndex: focusElement,
      viewportExpansion: viewportExpansion,
      debugMode: debugMode,
    };

    let evalPage: any;
    try {
      evalPage = await this.page.evaluate(this.jsCode, args);
    } catch (error) {
      logger.error(`Error evaluating JavaScript: ${error}`);
      throw error;
    }

    // Log performance metrics in debug mode
    if (debugMode && evalPage.perfMetrics) {
      logger.debug(
        `DOM Tree Building Performance Metrics for: ${this.page.url()}\n${JSON.stringify(
          evalPage.perfMetrics,
          null,
          2
        )}`
      );
    }

    return this.constructDomTree(evalPage);
  }

  /**
   * Construct DOM tree from JavaScript evaluation result
   */
  private async constructDomTree(evalPage: any): Promise<[DOMElementNode, SelectorMap]> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this._constructDomTreeImpl.bind(this),
      '--construct_dom_tree'
    );
    return wrappedMethod(evalPage);
  }

  private async _constructDomTreeImpl(evalPage: any): Promise<[DOMElementNode, SelectorMap]> {
    const jsNodeMap = evalPage.map;
    const jsRootId = evalPage.rootId;

    const selectorMap: SelectorMap = {};
    const nodeMap: Record<string, DOMBaseNode> = {};

    // Build nodes bottom-up
    for (const [id, nodeData] of Object.entries(jsNodeMap)) {
      const [node, childrenIds] = this.parseNode(nodeData as any);
      if (!node) {
        continue;
      }

      nodeMap[id] = node;

      if (node instanceof DOMElementNodeImpl && node.highlightIndex !== undefined) {
        selectorMap[node.highlightIndex] = node;
      }

      // Build tree by connecting children to parents
      if (node instanceof DOMElementNodeImpl) {
        for (const childId of childrenIds) {
          if (!(childId in nodeMap)) {
            continue;
          }

          const childNode = nodeMap[childId];
          childNode.parent = node;
          node.children.push(childNode);
        }
      }
    }

    const htmlToDict = nodeMap[String(jsRootId)];

    if (!htmlToDict || !(htmlToDict instanceof DOMElementNodeImpl)) {
      throw new Error('Failed to parse HTML to dictionary');
    }

    return [htmlToDict, selectorMap];
  }

  /**
   * Parse a single node from JavaScript data
   */
  private parseNode(nodeData: any): [DOMBaseNode | null, number[]] {
    if (!nodeData) {
      return [null, []];
    }

    // Process text nodes
    if (nodeData.type === 'TEXT_NODE') {
      const textNode = new DOMTextNode(
        nodeData.text,
        nodeData.isVisible
      );
      return [textNode, []];
    }

    // Process viewport info if available
    let viewportInfo: ViewportInfo | undefined;
    if (nodeData.viewport) {
      viewportInfo = {
        width: nodeData.viewport.width,
        height: nodeData.viewport.height,
      };
    }

    // Process element nodes
    const elementNode = new DOMElementNodeImpl({
      tagName: nodeData.tagName,
      xpath: nodeData.xpath,
      attributes: nodeData.attributes || {},
      children: [],
      isVisible: nodeData.isVisible || false,
      isInteractive: nodeData.isInteractive || false,
      isTopElement: nodeData.isTopElement || false,
      isInViewport: nodeData.isInViewport || false,
      highlightIndex: nodeData.highlightIndex,
      shadowRoot: nodeData.shadowRoot || false,
      viewportInfo: viewportInfo,
    });

    const childrenIds: number[] = nodeData.children || [];

    return [elementNode, childrenIds];
  }
}