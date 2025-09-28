import { timeExecutionSyncWrapper } from '../utils';

// Forward declaration to avoid circular reference issues
export interface DOMElementNode extends DOMBaseNode {
  tagName: string;
  xpath: string;
  attributes: Record<string, string>;
  children: DOMBaseNode[];
  isInteractive: boolean;
  isTopElement: boolean;
  isInViewport: boolean;
  shadowRoot: boolean;
  highlightIndex?: number;
  viewportCoordinates?: CoordinateSet;
  pageCoordinates?: CoordinateSet;
  viewportInfo?: ViewportInfo;
  isNew?: boolean;
}

export interface CoordinateSet {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportInfo {
  width: number;
  height: number;
}

export interface HashedDomElement {
  tagName: string;
  attributes: Record<string, string>;
  text?: string;
}

export abstract class DOMBaseNode {
  isVisible: boolean;
  parent?: DOMElementNode;

  constructor(isVisible: boolean, parent?: DOMElementNode) {
    this.isVisible = isVisible;
    this.parent = parent;
  }

  abstract toJSON(): any;
}

export class DOMTextNode extends DOMBaseNode {
  text: string;
  type = 'TEXT_NODE';

  constructor(text: string, isVisible: boolean, parent?: DOMElementNode) {
    super(isVisible, parent);
    this.text = text;
  }

  hasParentWithHighlightIndex(): boolean {
    let current = this.parent;
    while (current) {
      // Stop if the element has a highlight index (will be handled separately)
      if (current.highlightIndex !== undefined) {
        return true;
      }
      current = current.parent;
    }
    return false;
  }

  isParentInViewport(): boolean {
    return this.parent?.isInViewport ?? false;
  }

  isParentTopElement(): boolean {
    return this.parent?.isTopElement ?? false;
  }

  toJSON(): any {
    return {
      text: this.text,
      type: this.type,
    };
  }
}

export class DOMElementNodeImpl extends DOMBaseNode implements DOMElementNode {
  tagName: string;
  xpath: string;
  attributes: Record<string, string>;
  children: DOMBaseNode[];
  isInteractive: boolean;
  isTopElement: boolean;
  isInViewport: boolean;
  shadowRoot: boolean;
  highlightIndex?: number;
  viewportCoordinates?: CoordinateSet;
  pageCoordinates?: CoordinateSet;
  viewportInfo?: ViewportInfo;
  isNew?: boolean;

  private _hash?: HashedDomElement;

  constructor(params: {
    tagName: string;
    xpath: string;
    attributes: Record<string, string>;
    children?: DOMBaseNode[];
    isVisible: boolean;
    isInteractive?: boolean;
    isTopElement?: boolean;
    isInViewport?: boolean;
    shadowRoot?: boolean;
    highlightIndex?: number;
    viewportCoordinates?: CoordinateSet;
    pageCoordinates?: CoordinateSet;
    viewportInfo?: ViewportInfo;
    isNew?: boolean;
    parent?: DOMElementNode;
  }) {
    super(params.isVisible, params.parent);
    this.tagName = params.tagName;
    this.xpath = params.xpath;
    this.attributes = params.attributes;
    this.children = params.children ?? [];
    this.isInteractive = params.isInteractive ?? false;
    this.isTopElement = params.isTopElement ?? false;
    this.isInViewport = params.isInViewport ?? false;
    this.shadowRoot = params.shadowRoot ?? false;
    this.highlightIndex = params.highlightIndex;
    this.viewportCoordinates = params.viewportCoordinates;
    this.pageCoordinates = params.pageCoordinates;
    this.viewportInfo = params.viewportInfo;
    this.isNew = params.isNew;
  }

  get hash(): HashedDomElement {
    if (!this._hash) {
      this._hash = this.computeHash();
    }
    return this._hash;
  }

  private computeHash(): HashedDomElement {
    // Basic hash implementation - can be enhanced later
    return {
      tagName: this.tagName,
      attributes: { ...this.attributes },
      text: this.getAllTextTillNextClickableElement(),
    };
  }

  getAllTextTillNextClickableElement(maxDepth = -1): string {
    const textParts: string[] = [];

    const collectText = (node: DOMBaseNode, currentDepth: number): void => {
      if (maxDepth !== -1 && currentDepth > maxDepth) {
        return;
      }

      // Skip this branch if we hit a highlighted element (except for the current node)
      if (node instanceof DOMElementNodeImpl && node !== this && node.highlightIndex !== undefined) {
        return;
      }

      if (node instanceof DOMTextNode) {
        textParts.push(node.text);
      } else if (node instanceof DOMElementNodeImpl) {
        for (const child of node.children) {
          collectText(child, currentDepth + 1);
        }
      }
    };

    collectText(this, 0);
    return textParts.join('\n').trim();
  }

  clickableElementsToString(includeAttributes?: string[]): string {
    const wrappedMethod = timeExecutionSyncWrapper(
      this._clickableElementsToStringImpl.bind(this),
      '--clickable_elements_to_string'
    );
    return wrappedMethod(includeAttributes);
  }

  private _clickableElementsToStringImpl(includeAttributes?: string[]): string {
    const formattedText: string[] = [];

    const processNode = (node: DOMBaseNode, depth: number): void => {
      let nextDepth = depth;
      const depthStr = '\t'.repeat(depth);

      if (node instanceof DOMElementNodeImpl) {
        // Add element with highlightIndex
        if (node.highlightIndex !== undefined) {
          nextDepth += 1;

          const text = node.getAllTextTillNextClickableElement();
          let attributesHtmlStr = '';

          if (includeAttributes) {
            const attributesToInclude: Record<string, string> = {};
            
            for (const key of includeAttributes) {
              if (key in node.attributes) {
                attributesToInclude[key] = String(node.attributes[key]);
              }
            }

            // LLM optimizations
            // If tag == role attribute, don't include it
            if (node.tagName === attributesToInclude.role) {
              delete attributesToInclude.role;
            }

            // If aria-label == text of the node, don't include it
            if (attributesToInclude['aria-label']?.trim() === text.trim()) {
              delete attributesToInclude['aria-label'];
            }

            // If placeholder == text of the node, don't include it
            if (attributesToInclude.placeholder?.trim() === text.trim()) {
              delete attributesToInclude.placeholder;
            }

            if (Object.keys(attributesToInclude).length > 0) {
              attributesHtmlStr = Object.entries(attributesToInclude)
                .map(([key, value]) => `${key}='${value}'`)
                .join(' ');
            }
          }

          // Build the line
          const highlightIndicator = node.isNew ? `*[${node.highlightIndex}]*` : `[${node.highlightIndex}]`;
          let line = `${depthStr}${highlightIndicator}<${node.tagName}`;

          if (attributesHtmlStr) {
            line += ` ${attributesHtmlStr}`;
          }

          if (text) {
            // Add space before >text only if there were NO attributes added before
            if (!attributesHtmlStr) {
              line += ' ';
            }
            line += `>${text}`;
          } else if (!attributesHtmlStr) {
            // Add space before /> only if neither attributes NOR text were added
            line += ' ';
          }

          line += ' />';
          formattedText.push(line);
        }

        // Process children regardless
        for (const child of node.children) {
          processNode(child, nextDepth);
        }
      } else if (node instanceof DOMTextNode) {
        // Add text only if it doesn't have a highlighted parent
        if (
          !node.hasParentWithHighlightIndex() &&
          node.parent &&
          node.parent.isVisible &&
          node.parent.isTopElement
        ) {
          formattedText.push(`${depthStr}${node.text}`);
        }
      }
    };

    processNode(this, 0);
    return formattedText.join('\n');
  }

  getFileUploadElement(checkSiblings = true): DOMElementNode | null {
    // Check if current element is a file input
    if (this.tagName === 'input' && this.attributes.type === 'file') {
      return this;
    }

    // Check children
    for (const child of this.children) {
      if (child instanceof DOMElementNodeImpl) {
        const result = child.getFileUploadElement(false);
        if (result) {
          return result;
        }
      }
    }

    // Check siblings only for the initial call
    if (checkSiblings && this.parent) {
      for (const sibling of this.parent.children) {
        if (sibling !== this && sibling instanceof DOMElementNodeImpl) {
          const result = sibling.getFileUploadElement(false);
          if (result) {
            return result;
          }
        }
      }
    }

    return null;
  }

  toJSON(): any {
    return {
      tagName: this.tagName,
      xpath: this.xpath,
      attributes: this.attributes,
      isVisible: this.isVisible,
      isInteractive: this.isInteractive,
      isTopElement: this.isTopElement,
      isInViewport: this.isInViewport,
      shadowRoot: this.shadowRoot,
      highlightIndex: this.highlightIndex,
      viewportCoordinates: this.viewportCoordinates,
      pageCoordinates: this.pageCoordinates,
      children: this.children.map(child => child.toJSON()),
    };
  }

  toString(): string {
    let tagStr = `<${this.tagName}`;

    // Add attributes
    for (const [key, value] of Object.entries(this.attributes)) {
      tagStr += ` ${key}="${value}"`;
    }
    tagStr += '>';

    // Add extra info
    const extras: string[] = [];
    if (this.isInteractive) extras.push('interactive');
    if (this.isTopElement) extras.push('top');
    if (this.shadowRoot) extras.push('shadow-root');
    if (this.highlightIndex !== undefined) extras.push(`highlight:${this.highlightIndex}`);
    if (this.isInViewport) extras.push('in-viewport');

    if (extras.length > 0) {
      tagStr += ` [${extras.join(', ')}]`;
    }

    return tagStr;
  }
}

export type SelectorMap = Record<number, DOMElementNode>;

export interface DOMState {
  elementTree: DOMElementNode;
  selectorMap: SelectorMap;
}

// Additional DOM interfaces that index.ts expects
export interface DOMElement {
  tagName: string;
  text: string;
  attributes: Record<string, string>;
  boundingBox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface ProcessedDOMElement extends DOMElement {
  index: number;
  isVisible: boolean;
  selector: string;
  xpath: string;
}

export interface ElementTreeState {
  elements: ProcessedDOMElement[];
  timestamp: number;
  url: string;
  title: string;
}