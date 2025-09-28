import { Page } from 'playwright';
import { ProcessedDOMElement, ElementTreeState } from '../views';

/**
 * ElementTreeProcessor processes DOM elements into a structured tree format
 * Handles element extraction, processing, and state management
 */
export class ElementTreeProcessor {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Processes the current page and returns the element tree state
   */
  async processElementTree(): Promise<ElementTreeState> {
    try {
      const elements = await this.extractInteractiveElements();
      
      return {
        elements,
        timestamp: Date.now(),
        url: this.page.url(),
        title: await this.page.title(),
      };
    } catch (error) {
      console.error('Error processing element tree:', error);
      return {
        elements: [],
        timestamp: Date.now(),
        url: this.page.url(),
        title: await this.page.title().catch(() => ''),
      };
    }
  }

  /**
   * Extracts interactive elements from the current page
   */
  private async extractInteractiveElements(): Promise<ProcessedDOMElement[]> {
    return await this.page.evaluate(() => {
      const elements: ProcessedDOMElement[] = [];
      const interactiveSelectors = [
        'button',
        'input',
        'select',
        'textarea',
        'a[href]',
        '[onclick]',
        '[role="button"]',
        '[tabindex]'
      ];

      let elementIndex = 0;

      interactiveSelectors.forEach(selector => {
        const nodeList = document.querySelectorAll(selector);
        nodeList.forEach((element: Element) => {
          const rect = element.getBoundingClientRect();
          
          // Only include visible elements
          if (rect.width > 0 && rect.height > 0) {
            const attributes: { [key: string]: string } = {};
            for (let i = 0; i < element.attributes.length; i++) {
              const attr = element.attributes[i];
              attributes[attr.name] = attr.value;
            }

            const processedElement: ProcessedDOMElement = {
              index: elementIndex++,
              tagName: element.tagName.toLowerCase(),
              text: element.textContent?.trim() || '',
              attributes,
              boundingBox: {
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
              },
              isVisible: true,
              selector: selector,
              xpath: generateXPath(element),
            };

            elements.push(processedElement);
          }
        });
      });

      // Helper function to generate XPath
      function generateXPath(element: Element): string {
        if (element.id) {
          return `//*[@id="${element.id}"]`;
        }

        const parts: string[] = [];
        let current: Element | null = element;

        while (current && current.nodeType === Node.ELEMENT_NODE) {
          let index = 0;
          let sibling = current.previousElementSibling;
          
          while (sibling) {
            if (sibling.tagName === current.tagName) {
              index++;
            }
            sibling = sibling.previousElementSibling;
          }

          const tagName = current.tagName.toLowerCase();
          const part = index > 0 ? `${tagName}[${index + 1}]` : tagName;
          parts.unshift(part);

          current = current.parentElement;
        }

        return '/' + parts.join('/');
      }

      return elements;
    });
  }

  /**
   * Gets a specific element by index
   */
  async getElementById(elementIndex: number): Promise<ProcessedDOMElement | null> {
    const state = await this.processElementTree();
    return state.elements.find(el => el.index === elementIndex) || null;
  }

  /**
   * Gets elements by tag name
   */
  async getElementsByTagName(tagName: string): Promise<ProcessedDOMElement[]> {
    const state = await this.processElementTree();
    return state.elements.filter(el => el.tagName === tagName.toLowerCase());
  }

  /**
   * Gets elements by text content
   */
  async getElementsByText(text: string, exact: boolean = false): Promise<ProcessedDOMElement[]> {
    const state = await this.processElementTree();
    return state.elements.filter(el => {
      if (exact) {
        return el.text === text;
      }
      return el.text.toLowerCase().includes(text.toLowerCase());
    });
  }
}