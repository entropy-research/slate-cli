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
}