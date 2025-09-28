import { ElementTreeState, ProcessedDOMElement } from '../views';
import { ElementTreeProcessor } from '../element-tree-processor/service';
import { Page } from 'playwright';

/**
 * HistoryTreeProcessor manages the history of element tree states
 * Tracks changes in the DOM over time and provides history-based functionality
 */
export class HistoryTreeProcessor {
  private elementTreeProcessor: ElementTreeProcessor;
  private history: ElementTreeState[];
  private maxHistoryLength: number;

  constructor(page: Page, maxHistoryLength: number = 50) {
    this.elementTreeProcessor = new ElementTreeProcessor(page);
    this.history = [];
    this.maxHistoryLength = maxHistoryLength;
  }

  /**
   * Processes the current page and adds the state to history
   */
  async processAndAddToHistory(): Promise<ElementTreeState> {
    const currentState = await this.elementTreeProcessor.processElementTree();
    this.addStateToHistory(currentState);
    return currentState;
  }

  /**
   * Adds a state to the history
   */
  private addStateToHistory(state: ElementTreeState): void {
    this.history.push(state);
    
    // Maintain max history length
    if (this.history.length > this.maxHistoryLength) {
      this.history.shift();
    }
  }

  /**
   * Gets the complete history
   */
  getHistory(): ElementTreeState[] {
    return [...this.history];
  }

  /**
   * Gets the most recent state
   */
  getCurrentState(): ElementTreeState | undefined {
    return this.history[this.history.length - 1];
  }

  /**
   * Compares two states and returns differences
   */
  compareStates(state1: ElementTreeState, state2: ElementTreeState): {
    added: ProcessedDOMElement[];
    removed: ProcessedDOMElement[];
    modified: ProcessedDOMElement[];
  } {
    const state1Elements = new Map(state1.elements.map(el => [el.index, el]));
    const state2Elements = new Map(state2.elements.map(el => [el.index, el]));

    const added: ProcessedDOMElement[] = [];
    const removed: ProcessedDOMElement[] = [];
    const modified: ProcessedDOMElement[] = [];

    // Find added elements
    for (const [index, element] of state2Elements) {
      if (!state1Elements.has(index)) {
        added.push(element);
      }
    }

    // Find removed and modified elements
    for (const [index, element] of state1Elements) {
      if (!state2Elements.has(index)) {
        removed.push(element);
      } else {
        const newElement = state2Elements.get(index)!;
        if (this.elementsAreDifferent(element, newElement)) {
          modified.push(newElement);
        }
      }
    }

    return { added, removed, modified };
  }

  /**
   * Checks if two elements are different
   */
  private elementsAreDifferent(element1: ProcessedDOMElement, element2: ProcessedDOMElement): boolean {
    // Compare key properties
    if (element1.text !== element2.text) return true;
    if (element1.tagName !== element2.tagName) return true;
    if (element1.isVisible !== element2.isVisible) return true;
    
    // Compare bounding box
    const box1 = element1.boundingBox;
    const box2 = element2.boundingBox;
    
    if (!box1 || !box2) return !!box1 !== !!box2;
    
    return (
      box1.x !== box2.x ||
      box1.y !== box2.y ||
      box1.width !== box2.width ||
      box1.height !== box2.height
    );
  }

  /**
   * Clears the history
   */
  clearHistory(): void {
    this.history = [];
  }
}